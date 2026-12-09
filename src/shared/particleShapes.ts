/**
 * Partikel-Formen (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Mathematik und Daten: Zielpunkte für Herz, Mond, Blume und Wort
 * (eigene 5×7-Pixel-Schrift), Bild-zu-Partikel aus Canvas-Pixeldaten und
 * ein wiederverwendbarer Morph-Schritt mit Easing.
 * Keine DOM-Importe – der Renderer liefert Pixeldaten und zeichnet.
 * Alles deterministisch (mulberry32 mit festem Seed statt Math.random).
 * Koordinaten: Ursprung = Mitte, x/y in [-1, 1], y nach oben positiv.
 */

/** Ein Zielpunkt für ein Partikel. */
export interface ShapePoint {
  x: number;
  y: number;
}

/** Ein Partikelpunkt mit erhaltener Bildfarbe (0–255 je Kanal). */
export interface ColoredPoint extends ShapePoint {
  r: number;
  g: number;
  b: number;
}

/** Die unterstützten Formen des Formen-Modus. */
export type ParticleShape = 'herz' | 'mond' | 'blume' | 'wort';

/** mulberry32: kleiner, schneller PRNG mit Seed – deterministisch. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------
// Herz: parametrische Herz-Kurve, gefüllt durch Skalierung zum Herzmittelpunkt.
// ---------------------------------------------------------------------------

function heartPoints(count: number): ShapePoint[] {
  const rng = mulberry32(20261209);
  const cx = 0;
  const cy = 0.08; // Schwerpunkt der Herzform liegt leicht über der Mitte
  const points: ShapePoint[] = [];
  for (let i = 0; i < count; i++) {
    const t = rng() * Math.PI * 2;
    const sx = 16 * Math.pow(Math.sin(t), 3);
    const sy =
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const curveX = sx / 17;
    const curveY = sy / 17;
    // sqrt(rng) → gleichmäßige Füllung der Fläche statt Häufung in der Mitte.
    const s = Math.sqrt(rng());
    points.push({ x: cx + (curveX - cx) * s, y: cy + (curveY - cy) * s });
  }
  return points;
}

// ---------------------------------------------------------------------------
// Mond: Sichel aus zwei Kreisen – Punkte im großen Kreis, aber außerhalb
// des versetzten kleinen Kreises (Verwerfungs-Stichprobe, deterministisch).
// ---------------------------------------------------------------------------

function moonPoints(count: number): ShapePoint[] {
  const rng = mulberry32(20261210);
  const outerR = 0.85;
  const innerCx = 0.38; // Mittelpunkt des „abgeschnittenen" Kreises
  const innerR = 0.72;
  const points: ShapePoint[] = [];
  let guard = 0;
  while (points.length < count && guard < count * 100 + 1000) {
    guard++;
    const angle = rng() * Math.PI * 2;
    const radius = outerR * Math.sqrt(rng());
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    const dInner = Math.hypot(x - innerCx, y);
    if (dInner < innerR) continue; // im Schattenkreis → kein Mondpunkt
    points.push({ x, y });
  }
  return points;
}

// ---------------------------------------------------------------------------
// Blume: sechs Blütenblätter über eine Polarkurve plus Blütenmitte.
// ---------------------------------------------------------------------------

function flowerPoints(count: number): ShapePoint[] {
  const rng = mulberry32(20261211);
  const points: ShapePoint[] = [];
  const centerCount = Math.round(count * 0.15);
  for (let i = 0; i < count - centerCount; i++) {
    const theta = rng() * Math.PI * 2;
    // |cos(3θ)| erzeugt sechs Blätter; Exponent formt sie spitz aus.
    const outline = 0.3 + 0.62 * Math.pow(Math.abs(Math.cos(3 * theta)), 0.65);
    const s = Math.sqrt(rng());
    const r = outline * s;
    points.push({ x: Math.cos(theta) * r, y: Math.sin(theta) * r });
  }
  for (let i = 0; i < centerCount; i++) {
    const theta = rng() * Math.PI * 2;
    const r = 0.16 * Math.sqrt(rng());
    points.push({ x: Math.cos(theta) * r, y: Math.sin(theta) * r });
  }
  return points;
}

// ---------------------------------------------------------------------------
// Wort: eigene 5×7-Pixel-Schrift (A–Z, a–z, ÄÖÜäöü, ß, Leerzeichen).
// Unbekannte Zeichen werden als Leerzeichen behandelt.
// ---------------------------------------------------------------------------

const GLYPH_WIDTH = 5;
const GLYPH_HEIGHT = 7;
const CHAR_SPACING = 1;

const FONT: Record<string, readonly string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '..#..', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  a: ['.....', '.....', '.####', '....#', '.####', '#...#', '.####'],
  b: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'],
  c: ['.....', '.....', '.####', '#....', '#....', '#....', '.####'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.###.'],
  f: ['..##.', '.#...', '.#...', '####.', '.#...', '.#...', '.#...'],
  g: ['.....', '.####', '#...#', '#...#', '.####', '....#', '.###.'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  i: ['..#..', '.....', '.##..', '..#..', '..#..', '..#..', '.###.'],
  j: ['...#.', '.....', '..##.', '...#.', '...#.', '#..#.', '.##..'],
  k: ['#....', '#....', '#..#.', '#.#..', '##...', '#.#..', '#..#.'],
  l: ['.##..', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  m: ['.....', '.....', '##.#.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  n: ['.....', '.....', '####.', '#...#', '#...#', '#...#', '#...#'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['.....', '.....', '####.', '#...#', '####.', '#....', '#....'],
  q: ['.....', '.....', '.####', '#...#', '.####', '....#', '....#'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  s: ['.....', '.....', '.####', '#....', '.###.', '....#', '####.'],
  t: ['.#...', '.#...', '####.', '.#...', '.#...', '.#...', '..##.'],
  u: ['.....', '.....', '#...#', '#...#', '#...#', '#..##', '.##.#'],
  v: ['.....', '.....', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['.....', '.....', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['.....', '.....', '#...#', '#...#', '.####', '....#', '.###.'],
  z: ['.....', '.....', '#####', '...#.', '..#..', '.#...', '#####'],
  'Ä': ['.#.#.', '.###.', '#...#', '#####', '#...#', '#...#', '#...#'],
  'Ö': ['.#.#.', '.###.', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'Ü': ['.#.#.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'ä': ['.#.#.', '.....', '.####', '....#', '.####', '#...#', '.####'],
  'ö': ['.#.#.', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  'ü': ['.#.#.', '.....', '#...#', '#...#', '#...#', '#..##', '.##.#'],
  'ß': ['.##..', '#..#.', '#..#.', '####.', '#...#', '#...#', '####.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

/** Standardwort, wenn für die Wort-Form kein Wort angegeben ist. */
export const DEFAULT_WORD = 'Sabr';

/** Basis-Pixelpunkte eines Wortes (Zellmitten), zentriert auf [-1, 1]. */
function wordBasePoints(word: string): { points: ShapePoint[]; cell: number } {
  const text = word.trim().length > 0 ? word : DEFAULT_WORD;
  const cols = text.length * (GLYPH_WIDTH + CHAR_SPACING) - CHAR_SPACING;
  const scale = Math.min(1.9 / cols, 1.1 / GLYPH_HEIGHT);
  const totalW = cols * scale;
  const totalH = GLYPH_HEIGHT * scale;
  const points: ShapePoint[] = [];
  for (let ci = 0; ci < text.length; ci++) {
    const glyph = FONT[text[ci]!] ?? FONT[' ']!;
    for (let row = 0; row < GLYPH_HEIGHT; row++) {
      for (let col = 0; col < GLYPH_WIDTH; col++) {
        if (glyph[row]![col] !== '#') continue;
        const gx = ci * (GLYPH_WIDTH + CHAR_SPACING) + col;
        points.push({
          x: -totalW / 2 + (gx + 0.5) * scale,
          y: totalH / 2 - (row + 0.5) * scale,
        });
      }
    }
  }
  return { points, cell: scale };
}

function wordPoints(word: string | undefined, count: number): ShapePoint[] {
  const { points: base, cell } = wordBasePoints(word ?? '');
  if (base.length === 0 || count <= 0) return [];
  const rng = mulberry32(20261212);
  const result: ShapePoint[] = [];
  if (count <= base.length) {
    // Gleichmäßig ausdünnen, damit die Buchstabenform lesbar bleibt.
    for (let i = 0; i < count; i++) {
      const idx = Math.floor((i * base.length) / count);
      result.push({ ...base[idx]! });
    }
    return result;
  }
  // Mehr Partikel als Pixel: je Pixel mehrere Punkte mit leichtem Versatz
  // innerhalb der Zelle verteilen (deterministisch).
  for (let i = 0; i < count; i++) {
    const p = base[i % base.length]!;
    const jx = (rng() - 0.5) * cell * 0.8;
    const jy = (rng() - 0.5) * cell * 0.8;
    result.push({ x: p.x + jx, y: p.y + jy });
  }
  return result;
}

/**
 * Zielpunkte für eine Form. Liefert genau `count` Punkte (außer count <= 0).
 * `word` wird nur für die Form 'wort' genutzt (Standard: „Sabr").
 */
export function shapePoints(
  shape: ParticleShape,
  word: string | undefined,
  count: number,
): ShapePoint[] {
  const n = Math.floor(count);
  if (n <= 0) return [];
  switch (shape) {
    case 'herz':
      return heartPoints(n);
    case 'mond':
      return moonPoints(n);
    case 'blume':
      return flowerPoints(n);
    case 'wort':
      return wordPoints(word, n);
  }
}

// ---------------------------------------------------------------------------
// Bild zu Partikeln: reine Funktion über Canvas-Pixeldaten (zeilenweise).
// Ein Pixel wird Partikel, wenn Helligkeit × Alpha die Schwelle erreicht –
// helle, deckende Bildstellen leuchten also als Partikel. Die Farbe bleibt
// erhalten. Dunkle Bilder liefern ehrlich wenige/keine Punkte.
// ---------------------------------------------------------------------------

/** Ein Pixel aus Canvas-ImageData, Kanäle 0–255. */
export interface ImagePixel {
  r: number;
  g: number;
  b: number;
  a: number;
}

/**
 * Wandelt Bildpixel in Partikelpunkte um. `pixels` ist zeilenweise
 * (width × height Einträge). `threshold` in [0, 1] (Standard 0,35).
 * Ergebnis: höchstens `count` Punkte, gleichmäßig ausgedünnt.
 * Koordinaten: x/y in [-1, 1], y nach oben (Bild oben = +y).
 */
export function imageToParticles(
  pixels: ImagePixel[],
  width: number,
  height: number,
  count: number,
  threshold = 0.35,
): ColoredPoint[] {
  const n = Math.floor(count);
  if (n <= 0 || width <= 0 || height <= 0 || pixels.length === 0) return [];
  const th = Math.min(1, Math.max(0, threshold));
  const kept: ColoredPoint[] = [];
  const total = Math.min(pixels.length, width * height);
  for (let i = 0; i < total; i++) {
    const p = pixels[i]!;
    const luminance = (0.2126 * p.r + 0.7152 * p.g + 0.0722 * p.b) / 255;
    const alpha = p.a / 255;
    if (luminance * alpha < th) continue;
    const col = i % width;
    const row = Math.floor(i / width);
    kept.push({
      x: ((col + 0.5) / width) * 2 - 1,
      y: 1 - ((row + 0.5) / height) * 2,
      r: p.r,
      g: p.g,
      b: p.b,
    });
  }
  if (kept.length <= n) return kept;
  const result: ColoredPoint[] = [];
  for (let i = 0; i < n; i++) {
    result.push(kept[Math.floor((i * kept.length) / n)]!);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Rahmen für das Foto-zu-Partikel-Display: Ring, Herz oder Rechteck.
// Normierte Koordinaten [-1, 1]. Der Rahmen entscheidet, welche Punkte
// sichtbar werden – z. B. lässt der Ring die Mitte leer (für Text oder Kern).
// ---------------------------------------------------------------------------

/** Die wählbaren Rahmen für Bild-Partikel. */
export type FrameKind = 'ring' | 'herz' | 'rechteck';

/** Innenradius des Ringbands (darunter bleibt die Mitte leer). */
export const RING_INNER_RADIUS = 0.5;
/** Außenradius des Ringbands. */
export const RING_OUTER_RADIUS = 0.95;

/** Herz-Umriss als Polygon (gleiche Herz-Kurve wie bei den Formen). */
let heartPolygonCache: ShapePoint[] | null = null;
function heartPolygon(): ShapePoint[] {
  if (heartPolygonCache) return heartPolygonCache;
  const pts: ShapePoint[] = [];
  const steps = 160;
  for (let i = 0; i < steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const sx = 16 * Math.pow(Math.sin(t), 3);
    const sy =
      13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push({ x: (sx / 17) * 0.95, y: (sy / 17) * 0.95 + 0.08 });
  }
  heartPolygonCache = pts;
  return pts;
}

/** Punkt-in-Polygon-Test (Strahlverfahren), deterministisch. */
function pointInPolygon(x: number, y: number, polygon: ShapePoint[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i]!.x;
    const yi = polygon[i]!.y;
    const xj = polygon[j]!.x;
    const yj = polygon[j]!.y;
    const crosses =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

/**
 * Prüft, ob ein Punkt im gewählten Rahmen liegt:
 * - 'ring': nur im Ringband (Mitte und Außenbereich bleiben leer),
 * - 'herz': nur in der Herz-Innenfläche (Ecken bleiben leer),
 * - 'rechteck': alles im normierten Bereich [-1, 1].
 */
export function frameMask(frame: FrameKind, x: number, y: number): boolean {
  switch (frame) {
    case 'rechteck':
      return Math.abs(x) <= 1 && Math.abs(y) <= 1;
    case 'ring': {
      const r = Math.hypot(x, y);
      return r >= RING_INNER_RADIUS && r <= RING_OUTER_RADIUS;
    }
    case 'herz':
      return pointInPolygon(x, y, heartPolygon());
  }
}

/** Wendet einen Rahmen auf Punkte an (behält nur Punkte im Rahmen). */
export function applyFrame<T extends ShapePoint>(points: T[], frame: FrameKind): T[] {
  return points.filter((p) => frameMask(frame, p.x, p.y));
}

/**
 * Bild-Partikel mit Rahmen: erst alle hellen Pixel sammeln, dann den
 * Rahmen anwenden, dann gleichmäßig auf `count` ausdünnen.
 * Farben bleiben erhalten. Kann ehrlich weniger als `count` Punkte
 * liefern, wenn das Bild im Rahmen wenig Helles hat.
 */
export function imageParticleTargets(
  pixels: ImagePixel[],
  width: number,
  height: number,
  count: number,
  frame: FrameKind,
  threshold = 0.3,
): ColoredPoint[] {
  const n = Math.floor(count);
  if (n <= 0) return [];
  const all = imageToParticles(pixels, width, height, pixels.length, threshold);
  const framed = applyFrame(all, frame);
  if (framed.length <= n) return framed;
  const result: ColoredPoint[] = [];
  for (let i = 0; i < n; i++) {
    result.push(framed[Math.floor((i * framed.length) / n)]!);
  }
  return result;
}

// ---------------------------------------------------------------------------
// Geschenk-Modus: ehrlicher Ablauf-Plan als Daten (keine versteckte Logik).
// Partikel fliegen zusammen → Bild steht → Textzeile erscheint → fertig.
// ---------------------------------------------------------------------------

/** Phasen des Geschenk-Ablaufs. */
export type GiftPhaseId = 'sammeln' | 'bild' | 'text' | 'fertig';

/** Eine Phase des Geschenk-Ablaufs mit Start und Dauer in Millisekunden. */
export interface GiftPhase {
  id: GiftPhaseId;
  /** Deutscher Anzeigetext der Phase. */
  label: string;
  startMs: number;
  durationMs: number;
}

/** Der vollständige Geschenk-Plan: Textzeile, Phasen, Gesamtdauer. */
export interface GiftPlan {
  text: string;
  phases: GiftPhase[];
  totalMs: number;
}

/** Standard-Textzeile, wenn keine angegeben ist. */
export const DEFAULT_GIFT_TEXT = 'Für dich';

/**
 * Erstellt den Geschenk-Ablauf als reine Plan-Daten:
 * 1. 'sammeln' (0–1400 ms): Partikel fliegen zusammen,
 * 2. 'bild' (1400–3000 ms): Das Bild steht,
 * 3. 'text' (3000–4200 ms): Die Textzeile erscheint (erst nach dem Bild),
 * 4. 'fertig' (4200–5200 ms): Alles bleibt stehen.
 */
export function giftBuildPlan(text: string): GiftPlan {
  const line = text.trim().length > 0 ? text.trim() : DEFAULT_GIFT_TEXT;
  const phases: GiftPhase[] = [
    { id: 'sammeln', label: 'Partikel fliegen zusammen', startMs: 0, durationMs: 1400 },
    { id: 'bild', label: 'Bild steht', startMs: 1400, durationMs: 1600 },
    { id: 'text', label: 'Textzeile erscheint', startMs: 3000, durationMs: 1200 },
    { id: 'fertig', label: 'Geschenk fertig', startMs: 4200, durationMs: 1000 },
  ];
  const last = phases[phases.length - 1]!;
  return { text: line, phases, totalMs: last.startMs + last.durationMs };
}

/**
 * Aktuelle Phase und Fortschritt (0..1) eines Geschenk-Plans zur
 * verstrichenen Zeit. Nach Ablauf bleibt die letzte Phase bei 1.
 */
export function giftPhaseAt(
  plan: GiftPlan,
  elapsedMs: number,
): { phase: GiftPhase; progress: number } {
  const e = Math.max(0, elapsedMs);
  for (const phase of plan.phases) {
    if (e < phase.startMs + phase.durationMs) {
      const progress =
        phase.durationMs > 0
          ? Math.min(1, Math.max(0, (e - phase.startMs) / phase.durationMs))
          : 1;
      return { phase, progress };
    }
  }
  return { phase: plan.phases[plan.phases.length - 1]!, progress: 1 };
}

// ---------------------------------------------------------------------------
// Morph-Schritt: Interpolation mit Easing (wiederverwendbar für alle Formen).
// ---------------------------------------------------------------------------

/** Sanftes Ein- und Auslaufen (easeInOutCubic), t wird auf [0, 1] begrenzt. */
export function easeInOutCubic(t: number): number {
  const x = Math.min(1, Math.max(0, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

/**
 * Ein Morph-Schritt: Partikel i bewegt sich zu Ziel i (Ziele wiederholen
 * sich zyklisch, wenn es weniger Ziele als Partikel gibt; ohne Ziele bleibt
 * alles stehen). Reine Funktion – die Eingaben werden nicht verändert.
 * t = 0 → aktuelle Positionen, t = 1 → Zielpositionen.
 */
export function morphStep<T extends ShapePoint>(
  current: T[],
  targets: ShapePoint[],
  t: number,
): T[] {
  if (current.length === 0) return [];
  if (targets.length === 0) return current.map((p) => ({ ...p }));
  const e = easeInOutCubic(t);
  return current.map((p, i) => {
    const target = targets[i % targets.length]!;
    return {
      ...p,
      x: p.x + (target.x - p.x) * e,
      y: p.y + (target.y - p.y) * e,
    };
  });
}
