import { describe, expect, it } from 'vitest';
import {
  assignTargets,
  captionPhase,
  createSphereParticles,
  demoSentence,
  stepParticles,
  textTargets,
  type Particle,
} from '../src/shared/particleFace';

function distToTarget(p: Particle): number {
  return Math.hypot(p.x - p.tx, p.y - p.ty, p.z - p.tz);
}

describe('createSphereParticles', () => {
  it('erzeugt die gewünschte Partikelanzahl', () => {
    expect(createSphereParticles(500)).toHaveLength(500);
    expect(createSphereParticles(1)).toHaveLength(1);
  });

  it('legt alle Punkte auf die Kugeloberfläche (Radius ±0,01)', () => {
    for (const p of createSphereParticles(300, 1)) {
      expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(1, 2);
    }
  });

  it('respektiert einen eigenen Radius', () => {
    for (const p of createSphereParticles(100, 2.5)) {
      expect(Math.hypot(p.x, p.y, p.z)).toBeCloseTo(2.5, 2);
    }
  });

  it('ist deterministisch (zwei Aufrufe → gleiche Punkte)', () => {
    expect(createSphereParticles(200)).toEqual(createSphereParticles(200));
  });

  it('gibt für count 0 eine leere Liste zurück', () => {
    expect(createSphereParticles(0)).toEqual([]);
  });

  it('setzt das Ziel anfangs auf die eigene Position', () => {
    for (const p of createSphereParticles(50)) {
      expect([p.tx, p.ty, p.tz]).toEqual([p.x, p.y, p.z]);
    }
  });

  it('vergibt Seeds in [0, 1)', () => {
    for (const p of createSphereParticles(100)) {
      expect(p.seed).toBeGreaterThanOrEqual(0);
      expect(p.seed).toBeLessThan(1);
    }
  });
});

describe('textTargets', () => {
  it('liefert für „HI" mehr als 10 Punkte', () => {
    expect(textTargets('HI', 2, 1).length).toBeGreaterThan(10);
  });

  it('hält alle Punkte im Rahmen width×height (zentriert)', () => {
    for (const pt of textTargets('Hallo Jarvis', 3, 1.5)) {
      expect(Math.abs(pt.x)).toBeLessThanOrEqual(1.5);
      expect(Math.abs(pt.y)).toBeLessThanOrEqual(0.75);
    }
  });

  it('unterstützt Umlaute („Ä" unterscheidet sich von „A")', () => {
    const umlaut = textTargets('Ä', 1, 1);
    const plain = textTargets('A', 1, 1);
    expect(umlaut.length).toBeGreaterThan(0);
    expect(umlaut).not.toEqual(plain);
  });

  it('unterstützt Kleinbuchstaben, Ziffern und Satzzeichen', () => {
    expect(textTargets('hi', 2, 1).length).toBeGreaterThan(0);
    expect(textTargets('42!', 2, 1).length).toBeGreaterThan(0);
    expect(textTargets("Wie geht's?", 4, 1).length).toBeGreaterThan(0);
  });

  it('behandelt unbekannte Zeichen als Leerzeichen', () => {
    expect(textTargets('€', 1, 1)).toEqual([]);
    expect(textTargets('A€B', 3, 1)).toEqual(textTargets('A B', 3, 1));
  });

  it('gibt für leeren Text keine Punkte zurück', () => {
    expect(textTargets('', 2, 1)).toEqual([]);
    expect(textTargets('   ', 2, 1)).toEqual([]);
  });

  it('bricht Worte bei maxCharsPerLine um (mehrzeilig)', () => {
    const wrapped = textTargets('AA AA', 4, 2, 2);
    const single = textTargets('AA AA', 4, 2, 18);
    expect(wrapped.length).toBe(single.length); // gleiche Glyphen
    expect(wrapped).not.toEqual(single); // aber anderes Layout
    // Mehrzeilig → Punkte in zwei deutlich getrennten y-Bändern.
    const ys = wrapped.map((p) => p.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(0.8);
  });

  it('ist deterministisch', () => {
    expect(textTargets('Jarvis', 3, 1)).toEqual(textTargets('Jarvis', 3, 1));
  });
});

describe('assignTargets', () => {
  it('ordnet alle Ziele zu, ohne doppelte Ziele', () => {
    const particles = createSphereParticles(100);
    const targets = textTargets('HI', 2, 1);
    const assigned = assignTargets(particles, targets);
    const keys = assigned
      .filter((p) => targets.some((t) => t.x === p.tx && t.y === p.ty))
      .map((p) => `${p.tx},${p.ty}`);
    expect(keys.length).toBe(targets.length);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gibt Partikeln ohne Ziel ihre eigene Position als Ziel', () => {
    const particles = createSphereParticles(10);
    const assigned = assignTargets(particles, [{ x: 0, y: 0 }]);
    const without = assigned.filter((p) => !(p.tx === 0 && p.ty === 0));
    expect(without).toHaveLength(9);
    for (const p of without) expect([p.tx, p.ty, p.tz]).toEqual([p.x, p.y, p.z]);
  });

  it('ordnet bei weniger Partikeln als Zielen jedem ein eigenes Ziel zu', () => {
    const particles = createSphereParticles(5);
    const targets = textTargets('HELLO', 3, 1);
    const assigned = assignTargets(particles, targets);
    const keys = assigned.map((p) => `${p.tx},${p.ty}`);
    expect(new Set(keys).size).toBe(5);
    for (const p of assigned) {
      expect(targets.some((t) => t.x === p.tx && t.y === p.ty)).toBe(true);
    }
  });

  it('wählt das nächste Ziel', () => {
    const p: Particle = { x: 0.9, y: 0, z: 0, tx: 0.9, ty: 0, tz: 0, seed: 0 };
    const assigned = assignTargets([p], [
      { x: -1, y: 0 },
      { x: 1, y: 0 },
    ]);
    expect(assigned[0]!.tx).toBe(1);
  });

  it('ohne Ziele bleibt alles stehen; Eingabe wird nicht verändert', () => {
    const particles = createSphereParticles(20);
    const snapshot = JSON.parse(JSON.stringify(particles)) as Particle[];
    const assigned = assignTargets(particles, []);
    expect(assigned.map((p) => [p.tx, p.ty, p.tz])).toEqual(
      particles.map((p) => [p.x, p.y, p.z]),
    );
    expect(particles).toEqual(snapshot);
  });
});

describe('stepParticles', () => {
  it('bewegt Partikel Richtung Ziel (Distanz sinkt)', () => {
    const particles = assignTargets(createSphereParticles(200), textTargets('HI', 2, 1));
    const before = particles.reduce((sum, p) => sum + distToTarget(p), 0);
    const after = stepParticles(particles, 0.05, 'idle', 0).reduce(
      (sum, p) => sum + distToTarget(p),
      0,
    );
    expect(after).toBeLessThan(before);
  });

  it('clampt dt auf 0,05 s', () => {
    const particles = assignTargets(createSphereParticles(50), textTargets('HI', 2, 1));
    expect(stepParticles(particles, 10, 'idle', 0)).toEqual(
      stepParticles(particles, 0.05, 'idle', 0),
    );
  });

  it('bewegt bei dt 0 nichts', () => {
    const particles = createSphereParticles(20);
    expect(stepParticles(particles, 0, 'speaking', 5)).toEqual(particles);
  });

  it('ist rein (Eingabe unverändert)', () => {
    const particles = assignTargets(createSphereParticles(30), textTargets('OK', 2, 1));
    const snapshot = JSON.parse(JSON.stringify(particles)) as Particle[];
    stepParticles(particles, 0.05, 'thinking', 2);
    expect(particles).toEqual(snapshot);
  });

  it('thinking rotiert um die Y-Achse', () => {
    const p: Particle = { x: 1, y: 0, z: 0, tx: 1, ty: 0, tz: 0, seed: 0 };
    const [moved] = stepParticles([p], 0.05, 'thinking', 1);
    expect(moved!.z).toBeLessThan(-0.01);
  });

  it('speaking vibriert anders als idle', () => {
    const p: Particle = { x: 0.5, y: 0.2, z: 0, tx: 0.5, ty: 0.2, tz: 0, seed: 0.3 };
    const speaking = stepParticles([p], 0.05, 'speaking', 0.5)[0]!;
    const idle = stepParticles([p], 0.05, 'idle', 0.5)[0]!;
    expect([speaking.x, speaking.y]).not.toEqual([idle.x, idle.y]);
  });

  it('konvergiert über viele Schritte ans Ziel', () => {
    let particles = assignTargets(createSphereParticles(100), textTargets('HI', 2, 1));
    for (let i = 0; i < 200; i++) particles = stepParticles(particles, 0.05, 'idle', 0);
    const maxDist = Math.max(...particles.map(distToTarget));
    expect(maxDist).toBeLessThan(0.05);
  });
});

describe('captionPhase', () => {
  const caption = { text: 'Hallo', shownAt: 1000, fadeAfterMs: 4000 };

  it('forming in den ersten 600 ms', () => {
    expect(captionPhase(caption, 1000)).toBe('forming');
    expect(captionPhase(caption, 1599)).toBe('forming');
  });

  it('holding bis fadeAfterMs', () => {
    expect(captionPhase(caption, 1600)).toBe('holding');
    expect(captionPhase(caption, 4999)).toBe('holding');
  });

  it('dissolving 800 ms nach fadeAfterMs', () => {
    expect(captionPhase(caption, 5000)).toBe('dissolving');
    expect(captionPhase(caption, 5799)).toBe('dissolving');
  });

  it('gone danach', () => {
    expect(captionPhase(caption, 5800)).toBe('gone');
    expect(captionPhase(caption, 100000)).toBe('gone');
  });
});

describe('demoSentence', () => {
  it('gibt den festen Demo-Satz zurück', () => {
    expect(demoSentence()).toBe('Hallo Alex, ich bin dein Jarvis.');
    expect(demoSentence().length).toBeGreaterThan(0);
  });

  it('lässt sich als Punktmatrix darstellen', () => {
    expect(textTargets(demoSentence(), 4, 1.6).length).toBeGreaterThan(100);
  });
});
