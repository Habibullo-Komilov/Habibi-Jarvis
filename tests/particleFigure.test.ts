import { describe, expect, it } from 'vitest';
import { stepParticles, type Particle } from '../src/shared/particleFace';
import {
  createFigureParticles,
  figureBreath,
  figureTargets,
  HEAD_RADIUS,
  HEAD_SHARE,
  mouthGlow,
} from '../src/shared/particleFigure';

describe('createFigureParticles', () => {
  it('erzeugt die gewünschte Partikelanzahl', () => {
    expect(createFigureParticles(1000)).toHaveLength(1000);
    expect(createFigureParticles(0)).toEqual([]);
  });

  it('Kopf-Punkte liegen oben (y > 0,2)', () => {
    const particles = createFigureParticles(1000);
    const head = particles.slice(0, Math.round(1000 * HEAD_SHARE));
    expect(head.length).toBe(450);
    for (const p of head) expect(p.y).toBeGreaterThan(0.2);
  });

  it('Schulter-Punkte liegen unten (y < 0,1)', () => {
    const particles = createFigureParticles(1000);
    const torso = particles.slice(Math.round(1000 * HEAD_SHARE));
    expect(torso.length).toBe(550);
    for (const p of torso) expect(p.y).toBeLessThan(0.1);
  });

  it('Kopf-Punkte liegen auf der Kopf-Kugel (Mitte (0, 0,55, 0), Radius 0,32)', () => {
    const head = createFigureParticles(400).slice(0, Math.round(400 * HEAD_SHARE));
    for (const p of head) {
      expect(Math.hypot(p.x, p.y - 0.55, p.z)).toBeCloseTo(HEAD_RADIUS, 2);
    }
  });

  it('Schultern sind höchstens 1,4 breit und flach (Ellipsoid)', () => {
    const torso = createFigureParticles(1000).slice(Math.round(1000 * HEAD_SHARE));
    for (const p of torso) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(0.7);
      expect(Math.abs(p.z)).toBeLessThanOrEqual(0.17);
      expect(p.y).toBeGreaterThanOrEqual(-0.51);
      expect(p.y).toBeLessThanOrEqual(0.03);
    }
  });

  it('ist deterministisch', () => {
    expect(createFigureParticles(300)).toEqual(createFigureParticles(300));
  });

  it('setzt das Ziel anfangs auf die eigene Position', () => {
    for (const p of createFigureParticles(100)) {
      expect([p.tx, p.ty, p.tz]).toEqual([p.x, p.y, p.z]);
    }
  });
});

describe('figureBreath', () => {
  it('bleibt im Bereich 1 ± 0,02', () => {
    for (let t = 0; t < 20; t += 0.1) {
      expect(figureBreath(t)).toBeGreaterThanOrEqual(0.98);
      expect(figureBreath(t)).toBeLessThanOrEqual(1.02);
    }
  });

  it('hat eine Periode von ca. 4 s und ein Maximum bei 1 s', () => {
    expect(figureBreath(0)).toBeCloseTo(figureBreath(4), 10);
    expect(figureBreath(1)).toBeCloseTo(1.02, 10);
    expect(figureBreath(3)).toBeCloseTo(0.98, 10);
  });
});

describe('mouthGlow', () => {
  it('ist 0, wenn nicht gesprochen wird', () => {
    expect(mouthGlow(false, 0)).toBe(0);
    expect(mouthGlow(false, 3.7)).toBe(0);
  });

  it('ist beim Sprechen > 0 und ≤ 1', () => {
    for (let t = 0; t < 10; t += 0.13) {
      const glow = mouthGlow(true, t);
      expect(glow).toBeGreaterThan(0);
      expect(glow).toBeLessThanOrEqual(1);
    }
  });

  it('pulsiert beim Sprechen (Werte ändern sich)', () => {
    const values = new Set([0, 0.2, 0.4, 0.6].map((t) => mouthGlow(true, t).toFixed(3)));
    expect(values.size).toBeGreaterThan(1);
  });
});

describe('figureTargets', () => {
  it('setzt alle Ziele auf Figur-Positionen', () => {
    const figure = createFigureParticles(200);
    const figureKeys = new Set(figure.map((p) => `${p.x},${p.y},${p.z}`));
    const scattered: Particle[] = figure.map((p) => ({ ...p, x: 5, y: 5, z: 5 }));
    const targeted = figureTargets(scattered);
    for (const p of targeted) {
      expect(figureKeys.has(`${p.tx},${p.ty},${p.tz}`)).toBe(true);
    }
  });

  it('verändert die Positionen nicht', () => {
    const particles = createFigureParticles(100).map((p) => ({ ...p, x: 2, y: 2, z: 2 }));
    const targeted = figureTargets(particles);
    for (const p of targeted) expect([p.x, p.y, p.z]).toEqual([2, 2, 2]);
  });

  it('gibt für leere Eingabe eine leere Liste zurück', () => {
    expect(figureTargets([])).toEqual([]);
  });

  it('Morphing: Schritte nach figureTargets nähern sich der Figur', () => {
    const scattered: Particle[] = createFigureParticles(300).map((p) => ({
      ...p,
      x: p.x * 3,
      y: p.y * 3,
      z: p.z * 3,
    }));
    const avgDist = (ps: Particle[]) =>
      ps.reduce((sum, p) => sum + Math.hypot(p.x - p.tx, p.y - p.ty, p.z - p.tz), 0) / ps.length;
    const targeted = figureTargets(scattered);
    const before = avgDist(targeted);
    const after = avgDist(stepParticles(targeted, 0.05, 'idle', 0));
    expect(after).toBeLessThan(before);
  });
});
