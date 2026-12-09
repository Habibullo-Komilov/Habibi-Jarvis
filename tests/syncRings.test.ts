import { describe, expect, it } from 'vitest';
import { ringPulse, smoothLevel } from '../src/shared/syncRings';

describe('ringPulse', () => {
  it('liefert die gewünschte Ringzahl', () => {
    expect(ringPulse(0.5, 1, 4)).toHaveLength(4);
    expect(ringPulse(0.5, 1, 1)).toHaveLength(1);
    expect(ringPulse(0.5, 1, 0)).toEqual([]);
  });

  it('bei Lautstärke 0 sind Ringe klein und fast unsichtbar', () => {
    const quiet = ringPulse(0, 1.0, 4);
    const loud = ringPulse(1, 1.0, 4);
    for (let i = 0; i < 4; i++) {
      expect(quiet[i]!.radius).toBeLessThan(loud[i]!.radius);
      expect(quiet[i]!.alpha).toBeLessThan(0.1);
    }
  });

  it('äußere Ringe sind größer und blasser als innere', () => {
    const rings = ringPulse(0.8, 0.5, 5);
    for (let i = 1; i < rings.length; i++) {
      expect(rings[i]!.radius).toBeGreaterThan(rings[i - 1]!.radius);
      expect(rings[i]!.alpha).toBeLessThan(rings[i - 1]!.alpha + 0.2);
    }
    expect(rings[4]!.alpha).toBeLessThan(rings[0]!.alpha);
  });

  it('Radien und Transparenz bleiben in gültigen Bereichen', () => {
    for (const level of [0, 0.5, 1]) {
      for (const t of [0, 1.7, 10]) {
        for (const ring of ringPulse(level, t, 6)) {
          expect(ring.radius).toBeGreaterThan(0);
          expect(ring.radius).toBeLessThan(1.2);
          expect(ring.alpha).toBeGreaterThanOrEqual(0);
          expect(ring.alpha).toBeLessThanOrEqual(1);
        }
      }
    }
  });

  it('pulsiert mit der Zeit (verschiedene t → verschiedene Radien)', () => {
    expect(ringPulse(0.7, 0, 3)).not.toEqual(ringPulse(0.7, 1.2, 3));
  });

  it('begrenzt level auf [0, 1]', () => {
    expect(ringPulse(2, 1, 3)).toEqual(ringPulse(1, 1, 3));
    expect(ringPulse(-1, 1, 3)).toEqual(ringPulse(0, 1, 3));
  });
});

describe('smoothLevel', () => {
  it('bewegt sich um den Faktor Richtung Ziel', () => {
    expect(smoothLevel(0, 1, 0.5)).toBeCloseTo(0.5, 6);
    expect(smoothLevel(0.2, 0.8, 0.25)).toBeCloseTo(0.35, 6);
  });

  it('Faktor 0 → unverändert, Faktor 1 → Zielwert', () => {
    expect(smoothLevel(0.3, 0.9, 0)).toBeCloseTo(0.3, 6);
    expect(smoothLevel(0.3, 0.9, 1)).toBeCloseTo(0.9, 6);
  });

  it('nähert sich dem Ziel über mehrere Schritte', () => {
    let level = 0;
    for (let i = 0; i < 30; i++) level = smoothLevel(level, 1, 0.2);
    expect(level).toBeGreaterThan(0.99);
  });

  it('bleibt immer in [0, 1]', () => {
    expect(smoothLevel(0.9, 5, 1)).toBe(1);
    expect(smoothLevel(0.1, -3, 1)).toBe(0);
    expect(smoothLevel(0.5, 0.5, 3)).toBeCloseTo(0.5, 6);
  });
});
