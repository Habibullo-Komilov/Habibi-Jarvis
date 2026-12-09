// 0.99 (Phase 4, Punkt 5): Augensteuerung (experimentell) – reine Blick-Mathematik (testbar).
// MediaPipe Face Landmarker liefert 478 Punkte; Iris-Mitten sind 468 (links) und 473 (rechts).
// Aus der Iris-Position relativ zu den Augenwinkeln schätzen wir den Blickpunkt auf dem Bildschirm.
// Ehrlich: ersetzt keine Maus – grobe Schätzung, Verweil-Klick nach 1,2 s.

export interface GazePoint {
  /** 0…1 (links…rechts) */
  x: number;
  /** 0…1 (oben…unten) */
  y: number;
}

export interface GazeCalibration {
  /** Versatz, der zur Schätzung addiert wird (Kalibrierung: Blick in die Mitte) */
  offsetX: number;
  offsetY: number;
  /** Verstärkung: wie weit der Blickpunkt wandert (1 = normal) */
  gainX: number;
  gainY: number;
}

export const GAZE_DEFAULT_CALIB: GazeCalibration = { offsetX: 0, offsetY: 0, gainX: 2.2, gainY: 2.6 };
export const GAZE_DWELL_MS = 1200;
export const GAZE_DWELL_RADIUS = 0.045;

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// Face-Landmarker-Indizes (478 Punkte mit Iris)
export const FACE_IDX = {
  irisLeft: 468,
  irisRight: 473,
  leftOuter: 33,
  leftInner: 133,
  leftTop: 159,
  leftBottom: 145,
  rightInner: 362,
  rightOuter: 263,
  rightTop: 386,
  rightBottom: 374
} as const;

interface Lm {
  x: number;
  y: number;
}

function eyeRatio(lm: Lm[], iris: number, a: number, b: number, top: number, bottom: number): { rx: number; ry: number } | null {
  const I = lm[iris];
  const A = lm[a];
  const B = lm[b];
  const T = lm[top];
  const Bo = lm[bottom];
  if (!I || !A || !B || !T || !Bo) return null;
  const w = Math.abs(B.x - A.x);
  const h = Math.abs(Bo.y - T.y);
  if (w < 0.005 || h < 0.002) return null;
  // 0 = Iris am einen Winkel, 1 = am anderen; 0,5 = Mitte
  const rx = (I.x - Math.min(A.x, B.x)) / w;
  const ry = (I.y - T.y) / h;
  if (!Number.isFinite(rx) || !Number.isFinite(ry)) return null;
  return { rx, ry };
}

/**
 * Blickpunkt schätzen. Frontkamera ist gespiegelt: Blick nach rechts (aus Nutzersicht) =
 * Iris wandert im Bild nach links → x wird gespiegelt. null = kein Gesicht / zu wenige Punkte.
 */
export function gazePoint(landmarks: Lm[] | null | undefined, calib: GazeCalibration = GAZE_DEFAULT_CALIB): GazePoint | null {
  if (!landmarks || landmarks.length < 474) return null;
  const L = eyeRatio(landmarks, FACE_IDX.irisLeft, FACE_IDX.leftOuter, FACE_IDX.leftInner, FACE_IDX.leftTop, FACE_IDX.leftBottom);
  const R = eyeRatio(landmarks, FACE_IDX.irisRight, FACE_IDX.rightInner, FACE_IDX.rightOuter, FACE_IDX.rightTop, FACE_IDX.rightBottom);
  const eyes = [L, R].filter((e): e is { rx: number; ry: number } => !!e);
  if (!eyes.length) return null;
  const rx = eyes.reduce((a, e) => a + e.rx, 0) / eyes.length;
  const ry = eyes.reduce((a, e) => a + e.ry, 0) / eyes.length;
  // Spiegelung: Bild-x umkehren; Mitte 0,5 → Bildschirm-Mitte
  const x = 0.5 + (0.5 - rx) * calib.gainX + calib.offsetX;
  const y = 0.5 + (ry - 0.5) * calib.gainY + calib.offsetY;
  return { x: clamp01(x), y: clamp01(y) };
}

/** Kalibrierung aus einem Blick in die Bildschirm-Mitte: Versatz so wählen, dass Mitte → Mitte */
export function calibrateCenter(landmarks: Lm[] | null | undefined, base: GazeCalibration = GAZE_DEFAULT_CALIB): GazeCalibration {
  const p = gazePoint(landmarks, { ...base, offsetX: 0, offsetY: 0 });
  if (!p) return base;
  return { ...base, offsetX: clamp01(0.5 - p.x + 0.5) - 0.5, offsetY: clamp01(0.5 - p.y + 0.5) - 0.5 };
}

/** Ruhige Glättung (exponentieller Mittelwert) gegen Zittern */
export class GazeSmoother {
  private cur: GazePoint | null = null;
  constructor(private alpha = 0.35) {}
  reset() {
    this.cur = null;
  }
  push(p: GazePoint | null): GazePoint | null {
    if (!p) return this.cur;
    if (!this.cur) this.cur = { ...p };
    else {
      this.cur = {
        x: this.cur.x + (p.x - this.cur.x) * this.alpha,
        y: this.cur.y + (p.y - this.cur.y) * this.alpha
      };
    }
    return this.cur;
  }
}

/**
 * Verweil-Klick: Bleibt der Blickpunkt 1,2 s innerhalb eines kleinen Kreises, wird einmal geklickt.
 * Danach muss der Blick den Kreis verlassen, bevor erneut geklickt werden kann (kein Dauerfeuer).
 */
export class DwellTracker {
  private center: GazePoint | null = null;
  private since = 0;
  private fired = false;
  /** Fortschritt 0…1 für die Anzeige (Ladekreis) */
  progress = 0;
  constructor(
    private dwellMs = GAZE_DWELL_MS,
    private radius = GAZE_DWELL_RADIUS
  ) {}
  reset() {
    this.center = null;
    this.since = 0;
    this.fired = false;
    this.progress = 0;
  }
  /** true = jetzt klicken (genau einmal pro Verweilen) */
  update(t: number, p: GazePoint | null): boolean {
    if (!p) {
      this.reset();
      return false;
    }
    if (!this.center || Math.hypot(p.x - this.center.x, p.y - this.center.y) > this.radius) {
      this.center = { ...p };
      this.since = t;
      this.fired = false;
      this.progress = 0;
      return false;
    }
    this.progress = Math.min(1, (t - this.since) / this.dwellMs);
    if (!this.fired && t - this.since >= this.dwellMs) {
      this.fired = true;
      return true;
    }
    return false;
  }
}
