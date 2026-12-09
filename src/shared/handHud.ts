/**
 * Hand-HUD (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Mathematik: HUD-Ringe und Blüten an Fingerspitzen. Die Fingerspitzen
 * kommen vom bestehenden Hand-Tracking (nur bei eingeschalteter Kamera) –
 * diese Logik selbst braucht keine Kamera und ist über `demoFingertips`
 * vollständig ohne Kamera testbar. Keine DOM-Importe.
 * Koordinaten: x/y in [-1, 1], y nach oben positiv.
 */

import type { ShapePoint } from './particleShapes';

/** Eine Fingerspitze aus dem Hand-Tracking (oder aus der Demo). */
export interface Fingertip {
  x: number;
  y: number;
  /** Fingername, z. B. 'daumen', 'zeigefinger', 'mittelfinger'. */
  finger: string;
}

/** Ein HUD-Ring an einer Fingerspitze. */
export interface HudRing {
  x: number;
  y: number;
  /** Radius (normiert), pulsiert mit der Zeit. */
  radius: number;
  /** Transparenz 0..1. */
  alpha: number;
  /** Farbe je Finger (Hex). */
  color: string;
  finger: string;
}

/** Eine Blüte an einer Fingerspitze mit ihren Partikel-Positionen. */
export interface BloomFlower {
  x: number;
  y: number;
  /** Öffnungsgrad 0 (geschlossen) .. 1 (offen). */
  openness: number;
  /** Farbe je Finger (Hex). */
  color: string;
  finger: string;
  /** Partikel-Positionen der Blüte (absolute Koordinaten). */
  particles: ShapePoint[];
}

/** Feste Farbe je Finger; unbekannte Finger bekommen ein neutrales Blau. */
export const FINGER_COLORS: Record<string, string> = {
  daumen: '#f59e0b',
  zeigefinger: '#38bdf8',
  mittelfinger: '#a78bfa',
  ringfinger: '#34d399',
  kleiner: '#f472b6',
};

const FALLBACK_COLOR = '#93c5fd';

/** Farbe für einen Finger (Fallback für unbekannte Namen). */
export function fingerColor(finger: string): string {
  return FINGER_COLORS[finger.toLowerCase()] ?? FALLBACK_COLOR;
}

/**
 * HUD-Ringe an den Fingerspitzen: Radius und Transparenz pulsieren
 * phasenversetzt mit t (Sekunden). Farbe je Finger.
 */
export function hudRings(fingertips: Fingertip[], t: number): HudRing[] {
  return fingertips.map((tip, i) => {
    const pulse = Math.sin(t * 3 + i * 1.1);
    return {
      x: tip.x,
      y: tip.y,
      radius: 0.055 + 0.018 * pulse,
      alpha: 0.65 + 0.35 * pulse,
      color: fingerColor(tip.finger),
      finger: tip.finger,
    };
  });
}

/** Blütenblätter je Blüte und Partikel je Blatt. */
export const PETALS_PER_FLOWER = 5;
export const PARTICLES_PER_PETAL = 6;

/**
 * Blüten an den Fingerspitzen: Fünf Blätter öffnen sich mit t
 * (Öffnungsgrad schwingt phasenversetzt zwischen 0 und 1).
 * Geschlossen liegen die Partikel eng am Mittelpunkt, offen fächern
 * sie sich als Blätter nach außen auf.
 */
export function bloomFlowers(fingertips: Fingertip[], t: number): BloomFlower[] {
  return fingertips.map((tip, i) => {
    const openness = 0.5 + 0.5 * Math.sin(t * 0.7 + i * 1.3);
    const petalLength = 0.03 + 0.11 * openness;
    const particles: ShapePoint[] = [];
    // Blütenmitte: kleiner Kreis.
    for (let c = 0; c < 4; c++) {
      const a = (c / 4) * Math.PI * 2 + t * 0.4;
      particles.push({ x: tip.x + Math.cos(a) * 0.012, y: tip.y + Math.sin(a) * 0.012 });
    }
    for (let petal = 0; petal < PETALS_PER_FLOWER; petal++) {
      const baseAngle = (petal / PETALS_PER_FLOWER) * Math.PI * 2 + t * 0.25;
      for (let k = 0; k < PARTICLES_PER_PETAL; k++) {
        const s = (k + 1) / PARTICLES_PER_PETAL; // 0..1 entlang des Blatts
        // Blattbreite: in der Mitte am breitesten (Sinus-Profil).
        const width = Math.sin(s * Math.PI) * 0.03 * openness;
        const along = s * petalLength;
        const angle = baseAngle + (k % 2 === 0 ? 1 : -1) * (width / Math.max(along, 0.01)) * 0.4;
        particles.push({
          x: tip.x + Math.cos(angle) * along,
          y: tip.y + Math.sin(angle) * along,
        });
      }
    }
    return {
      x: tip.x,
      y: tip.y,
      openness,
      color: fingerColor(tip.finger),
      finger: tip.finger,
      particles,
    };
  });
}

/** Die fünf Finger in fester Reihenfolge (für die Demo). */
export const DEMO_FINGERS: readonly string[] = [
  'daumen',
  'zeigefinger',
  'mittelfinger',
  'ringfinger',
  'kleiner',
];

/**
 * Demo-Fingerspitzen ohne Kamera: fünf Finger bewegen sich in einer
 * sanften Bogen-Bewegung (wie eine langsam winkende Hand).
 * Deterministisch in t (Sekunden) – zum Testen und Vorführen.
 */
export function demoFingertips(t: number): Fingertip[] {
  const sway = 0.25 * Math.sin(t * 0.6);
  return DEMO_FINGERS.map((finger, i) => {
    const spread = (i - 2) * 0.16;
    const lift = 0.08 * Math.sin(t * 1.1 + i * 0.7);
    return {
      x: spread + sway,
      y: 0.05 + lift + (i === 2 ? 0.1 : 0) - Math.abs(i - 2) * 0.04,
      finger,
    };
  });
}
