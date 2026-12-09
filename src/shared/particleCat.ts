/**
 * Lebende Partikel-Katze (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Mathematik: Punkte für eine Katzen-Silhouette (Kopf, Ohren,
 * Körper, Schwanz als Kurven) plus eine kleine Animation (Blinzeln,
 * Schwanz-Winkel, Atem-Heben). Keine DOM-Importe – der Renderer zeichnet.
 * Ehrlich: Das ist eine abstrakte, stilisierte Silhouette aus Partikeln,
 * keine realistische Katze. Koordinaten: x/y in [-1, 1], y nach oben.
 */

import { mulberry32, type ShapePoint } from './particleShapes';

/** Ein Katzen-Punkt; `part` sagt, zu welchem Körperteil er gehört. */
export interface CatPoint extends ShapePoint {
  part: 'kopf' | 'ohr-links' | 'ohr-rechts' | 'koerper' | 'schwanz';
}

/** Animationswerte der Katze zum Zeitpunkt t. */
export interface CatAnimation {
  /** Augenöffnung 0 (zu) .. 1 (offen) – blinzelt periodisch. */
  eyeOpen: number;
  /** Schwanz-Winkel in Radiant (sanftes Wedeln, ca. ±0,35). */
  tailAngle: number;
  /** Atem-Skalierung um 1 (leichtes Heben und Senken). */
  breath: number;
}

/** Punkt auf einer quadratischen Bézier-Kurve. */
function bezier(
  p0: ShapePoint,
  p1: ShapePoint,
  p2: ShapePoint,
  t: number,
): ShapePoint {
  const u = 1 - t;
  return {
    x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
    y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y,
  };
}

/** Punkte in einer Ellipse (gefüllt, gleichmäßig). */
function ellipsePoints(
  rng: () => number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  count: number,
): ShapePoint[] {
  const pts: ShapePoint[] = [];
  for (let i = 0; i < count; i++) {
    const angle = rng() * Math.PI * 2;
    const r = Math.sqrt(rng());
    pts.push({ x: cx + Math.cos(angle) * r * rx, y: cy + Math.sin(angle) * r * ry });
  }
  return pts;
}

/** Punkte in einem Dreieck (Ohr), gleichmäßig verteilt. */
function trianglePoints(
  rng: () => number,
  a: ShapePoint,
  b: ShapePoint,
  c: ShapePoint,
  count: number,
): ShapePoint[] {
  const pts: ShapePoint[] = [];
  for (let i = 0; i < count; i++) {
    let u = rng();
    let v = rng();
    if (u + v > 1) {
      u = 1 - u;
      v = 1 - v;
    }
    pts.push({
      x: a.x + u * (b.x - a.x) + v * (c.x - a.x),
      y: a.y + u * (b.y - a.y) + v * (c.y - a.y),
    });
  }
  return pts;
}

/**
 * Punkte der Katzen-Silhouette. Verteilung: Kopf ~34 %, Körper ~38 %,
 * Schwanz ~16 %, Ohren je ~6 %. Deterministisch (fester Seed).
 * Die Augen sind keine Punkte – der Renderer zeichnet sie über
 * `catAnimation(t).eyeOpen` an den Positionen aus `CAT_EYES`.
 */
export function catPoints(count: number): CatPoint[] {
  const n = Math.floor(count);
  if (n <= 0) return [];
  const rng = mulberry32(20261213);

  const headCount = Math.round(n * 0.34);
  const earCount = Math.round(n * 0.06);
  const tailCount = Math.round(n * 0.16);
  const bodyCount = n - headCount - 2 * earCount - tailCount;

  const points: CatPoint[] = [];

  // Kopf: Kreis um (0 | 0,38), Radius 0,27.
  for (const p of ellipsePoints(rng, 0, 0.38, 0.27, 0.27, headCount)) {
    points.push({ ...p, part: 'kopf' });
  }
  // Ohren: Dreiecke auf dem Kopf.
  const earLeft = trianglePoints(
    rng,
    { x: -0.24, y: 0.52 },
    { x: -0.06, y: 0.6 },
    { x: -0.2, y: 0.78 },
    earCount,
  );
  for (const p of earLeft) points.push({ ...p, part: 'ohr-links' });
  const earRight = trianglePoints(
    rng,
    { x: 0.24, y: 0.52 },
    { x: 0.06, y: 0.6 },
    { x: 0.2, y: 0.78 },
    earCount,
  );
  for (const p of earRight) points.push({ ...p, part: 'ohr-rechts' });
  // Körper: Ellipse um (0 | -0,28).
  for (const p of ellipsePoints(rng, 0, -0.28, 0.4, 0.32, bodyCount)) {
    points.push({ ...p, part: 'koerper' });
  }
  // Schwanz: Bézier-Kurve von der Körperseite nach oben, mit leichter Breite.
  for (let i = 0; i < tailCount; i++) {
    const t = rng();
    const p = bezier({ x: 0.36, y: -0.42 }, { x: 0.78, y: -0.3 }, { x: 0.66, y: 0.22 }, t);
    const jitter = (rng() - 0.5) * 0.05;
    points.push({ x: p.x + jitter, y: p.y + jitter, part: 'schwanz' });
  }
  return points;
}

/** Positionen der Augen (für den Renderer), passend zum Kopf. */
export const CAT_EYES: readonly ShapePoint[] = [
  { x: -0.1, y: 0.42 },
  { x: 0.1, y: 0.42 },
];

/** Blinzel-Periode in Sekunden (ein Blinzeln alle 4 Sekunden). */
export const BLINK_PERIOD_S = 4;

/**
 * Animationswerte zum Zeitpunkt t (Sekunden):
 * - Blinzeln: Augen schließen sich einmal pro Periode für ca. 0,25 s
 *   (sanft über eine Kosinus-Flanke, eyeOpen geht auf 0).
 * - Schwanz wedelt langsam (±0,35 rad).
 * - Atmen hebt die Silhouette um ±2 %.
 */
export function catAnimation(t: number): CatAnimation {
  const cycle = ((t % BLINK_PERIOD_S) + BLINK_PERIOD_S) % BLINK_PERIOD_S;
  // Blinzel-Fenster: die letzten 0,25 s der Periode; Mitte = Augen zu.
  const blinkStart = BLINK_PERIOD_S - 0.25;
  let eyeOpen = 1;
  if (cycle >= blinkStart) {
    const p = (cycle - blinkStart) / 0.25; // 0..1
    eyeOpen = Math.abs(Math.cos(p * Math.PI)); // 1 → 0 → 1
    eyeOpen = Math.min(1, eyeOpen * 1.15);
  }
  return {
    eyeOpen,
    tailAngle: 0.35 * Math.sin(t * 1.4),
    breath: 1 + 0.02 * Math.sin(t * 1.9),
  };
}
