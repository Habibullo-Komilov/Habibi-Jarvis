import { describe, expect, it } from 'vitest';
import {
  sceneParticles,
  stepScene,
  type SceneParticle,
} from '../src/shared/sceneModes';

const one: SceneParticle = {
  x: 0,
  y: 0.5,
  size: 0.01,
  phase: 0,
  speed: 0.5,
  alpha: 0.9,
};

describe('sceneParticles', () => {
  it('erzeugt die gewünschte Anzahl je Szene', () => {
    expect(sceneParticles('schnee', 100)).toHaveLength(100);
    expect(sceneParticles('regen', 100)).toHaveLength(100);
    expect(sceneParticles('sterne', 100)).toHaveLength(100);
    expect(sceneParticles('schnee', 0)).toEqual([]);
  });

  it('ist deterministisch per Seed', () => {
    expect(sceneParticles('schnee', 50, 3)).toEqual(sceneParticles('schnee', 50, 3));
    expect(sceneParticles('schnee', 50, 3)).not.toEqual(sceneParticles('schnee', 50, 4));
  });

  it('alle Startpositionen liegen in [-1, 1]', () => {
    for (const scene of ['schnee', 'regen', 'sterne'] as const) {
      for (const p of sceneParticles(scene, 200, 9)) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
        expect(p.alpha).toBeGreaterThanOrEqual(0);
        expect(p.alpha).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('stepScene – Schnee', () => {
  it('Schnee fällt (y sinkt)', () => {
    const [p] = stepScene([one], 1, 'schnee');
    expect(p!.y).toBeLessThan(one.y);
  });

  it('Schnee pendelt seitlich (x verändert sich über die Zeit)', () => {
    let particles = [one];
    const xs: number[] = [];
    for (let i = 0; i < 20; i++) {
      particles = stepScene(particles, 0.1, 'schnee');
      xs.push(particles[0]!.x);
    }
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.005);
  });

  it('Schnee fällt langsam (weniger als 0,2 pro Sekunde)', () => {
    const [p] = stepScene([one], 1, 'schnee');
    expect(one.y - p!.y).toBeLessThan(0.2);
    expect(one.y - p!.y).toBeGreaterThan(0);
  });

  it('Partikel kommen unten wieder oben herein (Wrap)', () => {
    const low: SceneParticle = { ...one, y: -0.99 };
    const [p] = stepScene([low], 1, 'schnee');
    expect(p!.y).toBeGreaterThan(0.5);
  });
});

describe('stepScene – Regen', () => {
  it('Regen fällt deutlich schneller als Schnee', () => {
    const [rain] = stepScene([one], 0.5, 'regen');
    const [snow] = stepScene([one], 0.5, 'schnee');
    expect(one.y - rain!.y).toBeGreaterThan((one.y - snow!.y) * 5);
  });

  it('Regen hat eine leichte Schräge (x wächst)', () => {
    const [p] = stepScene([one], 0.5, 'regen');
    expect(p!.x).toBeGreaterThan(one.x);
    expect(p!.x - one.x).toBeLessThan(0.2); // leicht, nicht stark
  });
});

describe('stepScene – Sterne', () => {
  it('Sterne bleiben an ihrem Platz, funkeln aber (alpha ändert sich)', () => {
    let particles = [{ ...one, alpha: 0.5 }];
    const alphas: number[] = [];
    for (let i = 0; i < 30; i++) {
      particles = stepScene(particles, 0.1, 'sterne');
      alphas.push(particles[0]!.alpha);
      expect(particles[0]!.x).toBe(one.x);
      expect(particles[0]!.y).toBe(one.y);
    }
    expect(Math.max(...alphas) - Math.min(...alphas)).toBeGreaterThan(0.2);
    for (const a of alphas) {
      expect(a).toBeGreaterThanOrEqual(0.3);
      expect(a).toBeLessThanOrEqual(1);
    }
  });
});

describe('stepScene – Allgemeines', () => {
  it('ist rein (Eingabe unverändert) und deterministisch', () => {
    const input = sceneParticles('regen', 30, 5);
    const snapshot = JSON.parse(JSON.stringify(input));
    const a = stepScene(input, 0.1, 'regen');
    const b = stepScene(input, 0.1, 'regen');
    expect(a).toEqual(b);
    expect(input).toEqual(snapshot);
  });

  it('bleibt über viele Schritte im Rahmen [-1, 1]', () => {
    let particles = sceneParticles('regen', 100, 2);
    for (let i = 0; i < 200; i++) particles = stepScene(particles, 0.05, 'regen');
    for (const p of particles) {
      expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
    }
  });
});
