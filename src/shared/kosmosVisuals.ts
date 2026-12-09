/**
 * Kosmos 2.0 – Live-Visuals (Phase 6, Paket 1) für Habibi Jarvis.
 * Reine Mathematik auf MediaPipe-Hand-Landmarks: Fingerzahl → Form,
 * Pinch → Blüten-Öffnung, Zwei-Hand-Abstand → Zoom, Geschwindigkeit →
 * Trail-Stärke. Keine Three.js-Importe – das Ergebnis sind Shader-
 * Parameter als Daten. Kamera aus = Visuals aus (keine Bildspeicherung).
 */

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

/** Eine Hand = 21 Landmarks (MediaPipe-Standard). */
export type HandLandmarks = Landmark[];

export type KosmosShape = 'tube' | 'cube' | 'torus' | 'sphere' | 'bluetenring' | 'ruhe';

/** Fingerzahl (0–5, stärkere Hand) → Form. */
export function shapeForFingerCount(count: number): KosmosShape {
  switch (Math.max(0, Math.min(5, Math.round(count)))) {
    case 1: return 'tube';
    case 2: return 'cube';
    case 3: return 'torus';
    case 4: return 'sphere';
    case 5: return 'bluetenring';
    default: return 'ruhe';
  }
}

const FINGER_TIPS = [8, 12, 16, 20]; // Zeige-, Mittel-, Ring-, kleiner Finger
const FINGER_PIPS = [6, 10, 14, 18];
const THUMB_TIP = 4;
const THUMB_IP = 3;
const WRIST = 0;

function dist(a: Landmark, b: Landmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
}

/** Zählt gestreckte Finger einer Hand (Spitze weiter vom Handgelenk als Mittelgelenk). */
export function countExtendedFingers(hand: HandLandmarks): number {
  if (hand.length < 21) return 0;
  let count = 0;
  for (let i = 0; i < 4; i++) {
    if (dist(hand[FINGER_TIPS[i]!]!, hand[WRIST]!) > dist(hand[FINGER_PIPS[i]!]!, hand[WRIST]!) * 1.05) count++;
  }
  // Daumen: Abstand zur Handfläche-Mitte (Landmark 9) statt Gelenk-Regel.
  if (dist(hand[THUMB_TIP]!, hand[9]!) > dist(hand[THUMB_IP]!, hand[9]!) * 1.1) count++;
  return count;
}

/** Pinch-Abstand (Daumen–Zeigefinger) → Blüten-Öffnung 0..1 (offen = 1). */
export function pinchToBloom(hand: HandLandmarks): number {
  if (hand.length < 21) return 0;
  const d = dist(hand[THUMB_TIP]!, hand[8]!);
  const scale = dist(hand[WRIST]!, hand[9]!) || 1; // Handgröße als Normierung
  const ratio = d / scale;
  return clamp01((ratio - 0.15) / 0.85);
}

/** Zwei-Hand-Abstand → Zoom-Faktor 0.6..2.2 (Hände auseinander = näher ran). */
export function twoHandZoom(a: HandLandmarks, b: HandLandmarks): number {
  if (a.length < 21 || b.length < 21) return 1;
  const d = dist(a[9]!, b[9]!);
  return 0.6 + clamp01((d - 0.1) / 0.7) * 1.6;
}

/** Handgeschwindigkeit (Landmark-9-Bewegung pro Sekunde) → Trail-Stärke 0..1. */
export function speedToTrail(prev: Landmark | null, now: Landmark, dtSeconds: number): number {
  if (!prev || dtSeconds <= 0) return 0;
  const speed = dist(prev, now) / dtSeconds;
  return clamp01(speed / 1.5);
}

export function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/** Exponentielle Glättung gegen Zittern. alpha 0..1 (klein = ruhiger). */
export function ema(prev: number, next: number, alpha = 0.35): number {
  return prev + alpha * (next - prev);
}

export interface VisualParams {
  active: boolean;
  shape: KosmosShape;
  fingerCount: number;
  bloom: number;
  zoom: number;
  trail: number;
  /** Morph-Fortschritt 0..1 zwischen fromShape und shape. */
  morph: number;
  fromShape: KosmosShape;
  pointCount: number;
  dprCap: number;
  message: string;
}

export interface VisualState {
  shape: KosmosShape;
  fromShape: KosmosShape;
  morph: number;
  bloom: number;
  zoom: number;
  trail: number;
  prevPalm: Landmark | null;
  fpsLevel: number;
}

export function initialVisualState(): VisualState {
  return { shape: 'ruhe', fromShape: 'ruhe', morph: 1, bloom: 0, zoom: 1, trail: 0, prevPalm: null, fpsLevel: 0 };
}

export interface VisualFrameInput {
  cameraOn: boolean;
  hands: HandLandmarks[];
  dtSeconds: number;
  fps: number;
}

/** FPS-Wächter-Stufen: Punktezahl/DPR senken, wenn die FPS zu niedrig ist. */
export const FPS_STEPS = [
  { minFps: 45, pointCount: 40000, dprCap: 2, label: 'voll' },
  { minFps: 30, pointCount: 24000, dprCap: 1.5, label: 'mittel' },
  { minFps: 20, pointCount: 14000, dprCap: 1.25, label: 'leicht' },
  { minFps: 0, pointCount: 8000, dprCap: 1, label: 'sparsam' },
] as const;

export function fpsStepFor(fps: number): (typeof FPS_STEPS)[number] {
  for (const step of FPS_STEPS) if (fps >= step.minFps) return step;
  return FPS_STEPS[FPS_STEPS.length - 1]!;
}

const MORPH_SPEED = 1.8; // Morph-Dauer ca. 0,55 s

/**
 * Ein Frame: Landmarks → Visual-Parameter (mit Glättung + Morph).
 * Kamera aus → active:false, alles ruht (keine gespeicherten Bilder).
 */
export function computeVisualFrame(state: VisualState, input: VisualFrameInput): { state: VisualState; params: VisualParams } {
  const step = fpsStepFor(input.fps);
  if (!input.cameraOn) {
    const next: VisualState = { ...initialVisualState(), fpsLevel: state.fpsLevel };
    return { state: next, params: { active: false, shape: 'ruhe', fingerCount: 0, bloom: 0, zoom: 1, trail: 0, morph: 1, fromShape: 'ruhe', pointCount: step.pointCount, dprCap: step.dprCap, message: 'Kamera ist aus – Live-Visuals ruhen. Es wird nichts gespeichert.' } };
  }
  const hands = input.hands.filter((h) => h.length >= 21);
  const fingerCount = hands.length ? Math.max(...hands.map(countExtendedFingers)) : 0;
  const targetShape = hands.length ? shapeForFingerCount(fingerCount) : 'ruhe';
  const bloomRaw = hands.length ? pinchToBloom(hands[0]!) : 0;
  const zoomRaw = hands.length >= 2 ? twoHandZoom(hands[0]!, hands[1]!) : 1;
  const palm = hands.length ? hands[0]![9]! : null;
  const trailRaw = palm ? speedToTrail(state.prevPalm, palm, input.dtSeconds) : 0;

  let { shape, fromShape, morph } = state;
  if (targetShape !== shape && morph >= 1) {
    fromShape = shape;
    shape = targetShape;
    morph = 0;
  } else if (targetShape !== shape && morph < 1) {
    shape = targetShape; // Zielwechsel während Morph: Ziel aktualisieren
  }
  morph = Math.min(1, morph + MORPH_SPEED * Math.max(0, input.dtSeconds));

  const next: VisualState = {
    shape, fromShape, morph,
    bloom: ema(state.bloom, bloomRaw),
    zoom: ema(state.zoom, zoomRaw, 0.25),
    trail: ema(state.trail, trailRaw, 0.5),
    prevPalm: palm,
    fpsLevel: FPS_STEPS.indexOf(step),
  };
  const message = hands.length === 0
    ? 'Keine Hand im Bild – Kosmos ruht. Hand zeigen, um die Form zu steuern.'
    : `${fingerCount} Finger → ${shapeLabel(shape)}${hands.length >= 2 ? ' · zwei Hände: Abstand zoomt' : ''}. Pinch öffnet die Blüte.`;
  return { state: next, params: { active: true, shape, fingerCount, bloom: next.bloom, zoom: next.zoom, trail: next.trail, morph, fromShape, pointCount: step.pointCount, dprCap: step.dprCap, message } };
}

export function shapeLabel(shape: KosmosShape): string {
  return { tube: 'Röhre', cube: 'Würfel', torus: 'Ring (Torus)', sphere: 'Kugel', bluetenring: 'Blütenring', ruhe: 'Ruheform' }[shape];
}

/** Shader-Parameter als Daten (für THREE.ShaderMaterial-Uniforms in der App). */
export function toShaderUniforms(p: VisualParams): Record<string, number> {
  const shapeIndex: Record<KosmosShape, number> = { ruhe: 0, tube: 1, cube: 2, torus: 3, sphere: 4, bluetenring: 5 };
  return {
    uShapeFrom: shapeIndex[p.fromShape],
    uShapeTo: shapeIndex[p.shape],
    uMorph: p.morph,
    uBloom: p.bloom,
    uZoom: p.zoom,
    uTrail: p.trail,
    uPointCount: p.pointCount,
  };
}
