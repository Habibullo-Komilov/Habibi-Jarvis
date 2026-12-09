import { describe, expect, it } from 'vitest';
import {
  PARTICLES_PER_PETAL,
  PETALS_PER_FLOWER,
  bloomFlowers,
  demoFingertips,
  fingerColor,
  hudRings,
  type Fingertip,
} from '../src/shared/handHud';

const tips: Fingertip[] = [
  { x: -0.2, y: 0.1, finger: 'zeigefinger' },
  { x: 0.2, y: 0.1, finger: 'mittelfinger' },
];

describe('hudRings', () => {
  it('erzeugt einen Ring je Fingerspitze, genau an der Spitze', () => {
    const rings = hudRings(tips, 1);
    expect(rings).toHaveLength(2);
    expect(rings[0]!.x).toBe(-0.2);
    expect(rings[0]!.y).toBe(0.1);
    expect(rings[1]!.x).toBe(0.2);
  });

  it('Farbe je Finger, Radius pulsiert mit der Zeit', () => {
    const a = hudRings(tips, 0);
    const b = hudRings(tips, 0.5);
    expect(a[0]!.color).toBe(fingerColor('zeigefinger'));
    expect(a[1]!.color).toBe(fingerColor('mittelfinger'));
    expect(a[0]!.color).not.toBe(a[1]!.color);
    expect(a[0]!.radius).not.toBeCloseTo(b[0]!.radius, 4);
  });

  it('Radius und Transparenz bleiben in gültigen Bereichen', () => {
    for (let t = 0; t < 10; t += 0.3) {
      for (const ring of hudRings(tips, t)) {
        expect(ring.radius).toBeGreaterThan(0.02);
        expect(ring.radius).toBeLessThan(0.1);
        expect(ring.alpha).toBeGreaterThanOrEqual(0.3);
        expect(ring.alpha).toBeLessThanOrEqual(1);
      }
    }
  });

  it('ohne Fingerspitzen keine Ringe; unbekannter Finger bekommt Fallback-Farbe', () => {
    expect(hudRings([], 1)).toEqual([]);
    const [ring] = hudRings([{ x: 0, y: 0, finger: 'unbekannt' }], 0);
    expect(ring!.color).toBe('#93c5fd');
  });
});

describe('bloomFlowers', () => {
  it('erzeugt eine Blüte je Fingerspitze mit allen Partikeln', () => {
    const flowers = bloomFlowers(tips, 1);
    expect(flowers).toHaveLength(2);
    for (const flower of flowers) {
      // 4 Mitten-Partikel + Blätter × Partikel je Blatt
      expect(flower.particles).toHaveLength(4 + PETALS_PER_FLOWER * PARTICLES_PER_PETAL);
      expect(flower.x).toBe(tips[flowers.indexOf(flower)]!.x);
    }
  });

  it('Blüten öffnen sich mit t (Öffnungsgrad und Ausdehnung wachsen)', () => {
    const tip = [tips[0]!];
    // Öffnungsgrad schwingt: suche Minimum und Maximum über eine Periode.
    let minFlower = bloomFlowers(tip, 0)[0]!;
    let maxFlower = minFlower;
    for (let t = 0; t < 12; t += 0.1) {
      const f = bloomFlowers(tip, t)[0]!;
      if (f.openness < minFlower.openness) minFlower = f;
      if (f.openness > maxFlower.openness) maxFlower = f;
    }
    expect(minFlower.openness).toBeLessThan(0.1);
    expect(maxFlower.openness).toBeGreaterThan(0.9);
    const spread = (f: typeof minFlower) =>
      Math.max(...f.particles.map((p) => Math.hypot(p.x - f.x, p.y - f.y)));
    expect(spread(maxFlower)).toBeGreaterThan(spread(minFlower));
  });

  it('alle Blüten-Partikel bleiben nahe an der Fingerspitze', () => {
    for (const flower of bloomFlowers(tips, 2.3)) {
      for (const p of flower.particles) {
        expect(Math.hypot(p.x - flower.x, p.y - flower.y)).toBeLessThan(0.2);
      }
    }
  });
});

describe('demoFingertips', () => {
  it('liefert fünf Finger ohne Kamera', () => {
    const demo = demoFingertips(1);
    expect(demo).toHaveLength(5);
    expect(demo.map((d) => d.finger)).toEqual([
      'daumen',
      'zeigefinger',
      'mittelfinger',
      'ringfinger',
      'kleiner',
    ]);
  });

  it('bewegt sich mit der Zeit und bleibt im Rahmen', () => {
    expect(demoFingertips(0)).not.toEqual(demoFingertips(2));
    for (let t = 0; t < 20; t += 0.5) {
      for (const tip of demoFingertips(t)) {
        expect(Math.abs(tip.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(tip.y)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('ist deterministisch und speist HUD-Ringe und Blüten', () => {
    expect(demoFingertips(3.3)).toEqual(demoFingertips(3.3));
    expect(hudRings(demoFingertips(3.3), 3.3)).toHaveLength(5);
    expect(bloomFlowers(demoFingertips(3.3), 3.3)).toHaveLength(5);
  });
});
