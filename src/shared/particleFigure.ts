/**
 * Humanoide Partikel-Figur (Phase 7, v1.2.0) für Habibi Jarvis.
 * Reine Mathematik und Daten: Kopf (Kugel) + Schultern/Brust
 * (abgeflachte Ellipsoid-Fläche), Atem-Skalierung und Mund-Leuchten.
 * Keine Three.js-/DOM-Importe – der Renderer zeichnet mit diesen Daten.
 */

import { assignTargets, createSphereParticles, type Particle } from './particleFace';

/** Kopf-Mitte und -Radius der Figur. */
export const HEAD_CENTER = { x: 0, y: 0.55, z: 0 } as const;
export const HEAD_RADIUS = 0.32;
/** Anteil der Partikel für den Kopf (Rest = Schultern/Brust). */
export const HEAD_SHARE = 0.45;
/** Ellipsoid-Mitte und -Radien für Schultern/Brust (Breite 1,4). */
export const TORSO_CENTER = { x: 0, y: -0.24, z: 0 } as const;
export const TORSO_RADII = { x: 0.7, y: 0.27, z: 0.17 } as const;

/**
 * Erzeugt Partikel, die Kopf (Kugel, Mitte (0, 0,55, 0), Radius 0,32)
 * plus Schultern/Brust (abgeflachte Ellipsoid-Fläche, y ca. -0,1..-0,5,
 * Breite 1,4) einer abstrakten menschlichen Gestalt bilden.
 * Verteilung: ca. 45 % Kopf, ca. 55 % Schultern/Brust. Deterministisch.
 * Die ersten HEAD_SHARE·count Partikel sind der Kopf, der Rest der Torso.
 */
export function createFigureParticles(count: number): Particle[] {
  const n = Math.floor(count);
  if (n <= 0) return [];
  const headCount = Math.round(n * HEAD_SHARE);
  const torsoCount = n - headCount;

  // Kopf: Fibonacci-Kugel, an die Kopf-Mitte verschoben.
  const head = createSphereParticles(headCount, HEAD_RADIUS).map((p) => ({
    ...p,
    x: p.x + HEAD_CENTER.x,
    y: p.y + HEAD_CENTER.y,
    z: p.z + HEAD_CENTER.z,
    tx: p.tx + HEAD_CENTER.x,
    ty: p.ty + HEAD_CENTER.y,
    tz: p.tz + HEAD_CENTER.z,
  }));

  // Schultern/Brust: Einheitskugel auf das Ellipsoid skaliert.
  // Seed leicht versetzt, damit Kopf- und Torso-Phasen nicht synchron laufen.
  const torso = createSphereParticles(torsoCount, 1).map((p) => {
    const x = p.x * TORSO_RADII.x + TORSO_CENTER.x;
    const y = p.y * TORSO_RADII.y + TORSO_CENTER.y;
    const z = p.z * TORSO_RADII.z + TORSO_CENTER.z;
    return { x, y, z, tx: x, ty: y, tz: z, seed: (p.seed + 0.37) % 1 };
  });

  return [...head, ...torso];
}

/** Atem-Skalierung 1 ± 0,02 (sin, ca. 4 s Periode). */
export function figureBreath(time: number): number {
  return 1 + 0.02 * Math.sin((time * Math.PI * 2) / 4);
}

/**
 * Leuchtstärke des Mund-/Brustbereichs beim Sprechen: 0..1, pulsierend.
 * 0, wenn nicht gesprochen wird. Beim Sprechen immer > 0 (0,3..1,0).
 */
export function mouthGlow(speaking: boolean, time: number): number {
  if (!speaking) return 0;
  return Math.max(0, Math.min(1, 0.65 + 0.35 * Math.sin(time * 8)));
}

/**
 * Setzt die Ziele auf die Figur-Positionen zurück (für Morphing
 * Kugel→Figur). Nutzt createFigureParticles intern und ordnet die
 * Ziele per nächster Distanz zu (kurze Morph-Wege). Positionen bleiben.
 */
export function figureTargets(particles: Particle[]): Particle[] {
  if (particles.length === 0) return [];
  const figure = createFigureParticles(particles.length);
  return assignTargets(
    particles,
    figure.map((p) => ({ x: p.x, y: p.y, z: p.z })),
  );
}
