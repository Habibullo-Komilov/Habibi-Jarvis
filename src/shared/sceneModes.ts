/**
 * Szenen-Modi Schnee / Regen / Sterne (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Mathematik: Startzustände per Seed-PRNG (mulberry32) und
 * Animationsschritte als reine Funktionen – alles deterministisch testbar.
 * Keine DOM-Importe – der Renderer zeichnet die Partikel.
 * Koordinaten: x/y in [-1, 1], y nach oben positiv.
 */

import { mulberry32 } from './particleShapes';

/** Die drei Szenen. */
export type SceneKind = 'schnee' | 'regen' | 'sterne';

/** Ein Szenen-Partikel mit eigenem Bewegungszustand. */
export interface SceneParticle {
  x: number;
  y: number;
  /** Größe (normiert, ca. 0,004–0,02) – der Renderer skaliert sie. */
  size: number;
  /** Phase für Pendeln (Schnee) bzw. Funkeln (Sterne), wächst mit der Zeit. */
  phase: number;
  /** Individuelle Geschwindigkeit (0..1, wird je Szene skaliert). */
  speed: number;
  /** Aktuelle Deckkraft 0..1 (Sterne funkeln darüber). */
  alpha: number;
}

/**
 * Startzustände einer Szene. Gleicher Seed → gleiche Partikel.
 * Schnee: verteilt, langsam. Regen: verteilt, schnell. Sterne: ruhend.
 */
export function sceneParticles(
  scene: SceneKind,
  count: number,
  seed = 7,
): SceneParticle[] {
  const n = Math.floor(count);
  if (n <= 0) return [];
  const rng = mulberry32(seed);
  const particles: SceneParticle[] = [];
  for (let i = 0; i < n; i++) {
    const x = rng() * 2 - 1;
    const y = rng() * 2 - 1;
    const phase = rng() * Math.PI * 2;
    const speed = rng();
    switch (scene) {
      case 'schnee':
        particles.push({ x, y, size: 0.006 + rng() * 0.012, phase, speed, alpha: 0.9 });
        break;
      case 'regen':
        particles.push({ x, y, size: 0.01 + rng() * 0.014, phase, speed, alpha: 0.7 });
        break;
      case 'sterne':
        particles.push({
          x,
          y,
          size: 0.003 + rng() * 0.007,
          phase,
          speed: 0.4 + speed * 1.2, // Funkel-Geschwindigkeit
          alpha: 0.5 + 0.5 * Math.sin(phase),
        });
        break;
    }
  }
  return particles;
}

/** Bringt y wieder in [-1, 1], wenn ein Partikel unten herausfällt. */
function wrapY(y: number): number {
  if (y < -1) return y + 2;
  if (y > 1) return y - 2;
  return y;
}

/** Bringt x wieder in [-1, 1] (Regen-Schräge kann seitlich herauslaufen). */
function wrapX(x: number): number {
  if (x < -1) return x + 2;
  if (x > 1) return x - 2;
  return x;
}

/**
 * Ein Animationsschritt (dt in Sekunden, reine Funktion):
 * - Schnee: langsames Fallen + seitliches Pendeln über die Phase.
 * - Regen: schnelles Fallen + leichte Schräge nach rechts.
 * - Sterne: Position bleibt, die Deckkraft funkelt über die Phase.
 * Partikel, die unten herausfallen, kommen oben wieder herein (Wrap).
 */
export function stepScene(
  particles: SceneParticle[],
  dt: number,
  scene: SceneKind,
): SceneParticle[] {
  const step = Math.max(0, dt);
  return particles.map((p) => {
    switch (scene) {
      case 'schnee': {
        const phase = p.phase + step * (0.8 + p.speed * 0.7);
        const fall = (0.07 + p.speed * 0.08) * step;
        const sway = Math.cos(phase) * 0.05 * step;
        return { ...p, phase, x: wrapX(p.x + sway), y: wrapY(p.y - fall) };
      }
      case 'regen': {
        const fall = (0.85 + p.speed * 0.55) * step;
        const slant = 0.14 * step; // leichte Schräge
        return { ...p, x: wrapX(p.x + slant), y: wrapY(p.y - fall) };
      }
      case 'sterne': {
        const phase = p.phase + step * p.speed * 2.2;
        const alpha = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(phase));
        return { ...p, phase, alpha };
      }
    }
  });
}
