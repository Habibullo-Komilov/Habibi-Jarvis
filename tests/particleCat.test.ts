import { describe, expect, it } from 'vitest';
import {
  BLINK_PERIOD_S,
  CAT_EYES,
  catAnimation,
  catPoints,
} from '../src/shared/particleCat';

describe('catPoints', () => {
  it('liefert genau die gewünschte Punktzahl', () => {
    expect(catPoints(500)).toHaveLength(500);
    expect(catPoints(10)).toHaveLength(10);
    expect(catPoints(0)).toEqual([]);
  });

  it('enthält alle Körperteile (Kopf, beide Ohren, Körper, Schwanz)', () => {
    const parts = new Set(catPoints(1000).map((p) => p.part));
    expect(parts).toEqual(
      new Set(['kopf', 'ohr-links', 'ohr-rechts', 'koerper', 'schwanz']),
    );
  });

  it('Ohren sitzen über dem Kopf, Körper unter dem Kopf', () => {
    const pts = catPoints(1000);
    const ears = pts.filter((p) => p.part.startsWith('ohr'));
    const body = pts.filter((p) => p.part === 'koerper');
    expect(Math.min(...ears.map((p) => p.y))).toBeGreaterThan(0.45);
    expect(Math.max(...body.map((p) => p.y))).toBeLessThan(0.1);
  });

  it('alle Punkte im Rahmen [-1, 1] und deterministisch', () => {
    for (const p of catPoints(800)) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
    expect(catPoints(300)).toEqual(catPoints(300));
  });

  it('die Augenpositionen liegen auf dem Kopf', () => {
    expect(CAT_EYES).toHaveLength(2);
    for (const eye of CAT_EYES) {
      // Kopf: Mitte (0 | 0,38), Radius 0,27
      expect(Math.hypot(eye.x, eye.y - 0.38)).toBeLessThan(0.27);
    }
  });
});

describe('catAnimation', () => {
  it('Augen sind zu Beginn offen', () => {
    expect(catAnimation(0).eyeOpen).toBe(1);
    expect(catAnimation(1).eyeOpen).toBe(1);
  });

  it('die Katze blinzelt periodisch (Augen gehen kurz zu)', () => {
    // In jeder Periode gibt es einen Moment mit fast geschlossenen Augen.
    let minOpen = 1;
    for (let t = 0; t < BLINK_PERIOD_S; t += 0.01) {
      minOpen = Math.min(minOpen, catAnimation(t).eyeOpen);
    }
    expect(minOpen).toBeLessThan(0.2);
  });

  it('Blinzeln ist periodisch (t und t + Periode gleich)', () => {
    for (const t of [0.3, 2.5, 3.9, 3.99]) {
      expect(catAnimation(t).eyeOpen).toBeCloseTo(
        catAnimation(t + BLINK_PERIOD_S).eyeOpen,
        6,
      );
    }
  });

  it('eyeOpen bleibt in [0, 1]', () => {
    for (let t = 0; t < 20; t += 0.05) {
      const { eyeOpen } = catAnimation(t);
      expect(eyeOpen).toBeGreaterThanOrEqual(0);
      expect(eyeOpen).toBeLessThanOrEqual(1);
    }
  });

  it('Schwanz wedelt begrenzt, Atmen bleibt nahe 1', () => {
    for (let t = 0; t < 20; t += 0.1) {
      const anim = catAnimation(t);
      expect(Math.abs(anim.tailAngle)).toBeLessThanOrEqual(0.35);
      expect(anim.breath).toBeGreaterThan(0.97);
      expect(anim.breath).toBeLessThan(1.03);
    }
    // Der Schwanz bewegt sich auch wirklich.
    expect(catAnimation(1).tailAngle).not.toBeCloseTo(catAnimation(2).tailAngle, 3);
  });
});
