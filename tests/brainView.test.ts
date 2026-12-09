import { describe, expect, it } from 'vitest';
import {
  brainStateForPhase,
  buildBrainNet,
  fireWave,
} from '../src/shared/brainView';

describe('buildBrainNet', () => {
  it('erzeugt die gewünschte Knotenzahl mit Kanten', () => {
    const net = buildBrainNet(120, 42);
    expect(net.nodes).toHaveLength(120);
    expect(net.edges.length).toBeGreaterThan(120);
    expect(net.distances).toHaveLength(120);
  });

  it('ist deterministisch per Seed', () => {
    expect(buildBrainNet(80, 7)).toEqual(buildBrainNet(80, 7));
    expect(buildBrainNet(80, 7)).not.toEqual(buildBrainNet(80, 8));
  });

  it('hat beide Hemisphären und Knoten im Rahmen', () => {
    const net = buildBrainNet(100, 3);
    expect(net.nodes.some((n) => n.hemisphere === 'links')).toBe(true);
    expect(net.nodes.some((n) => n.hemisphere === 'rechts')).toBe(true);
    for (const node of net.nodes) {
      expect(Math.abs(node.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(node.y)).toBeLessThanOrEqual(1);
    }
  });

  it('Kanten zeigen auf gültige, verschiedene Knoten ohne Duplikate', () => {
    const net = buildBrainNet(60, 5);
    const keys = new Set<string>();
    for (const e of net.edges) {
      expect(e.a).not.toBe(e.b);
      expect(e.a).toBeGreaterThanOrEqual(0);
      expect(e.b).toBeLessThan(net.nodes.length);
      keys.add(`${e.a}-${e.b}`);
    }
    expect(keys.size).toBe(net.edges.length);
  });

  it('alle Knoten sind von Knoten 0 erreichbar (endliche Distanzen)', () => {
    const net = buildBrainNet(150, 11);
    for (const d of net.distances) expect(Number.isFinite(d)).toBe(true);
    expect(net.distances[0]).toBe(0);
    expect(net.maxDistance).toBeGreaterThan(0);
  });

  it('gibt für 0 Knoten ein leeres Netz zurück', () => {
    const net = buildBrainNet(0, 1);
    expect(net.nodes).toEqual([]);
    expect(net.edges).toEqual([]);
  });
});

describe('fireWave', () => {
  const net = buildBrainNet(120, 42);

  it('liefert eine Aktivierung je Knoten, alle in [0, 1]', () => {
    const acts = fireWave(net, 0.9, 1.3, 1.9);
    expect(acts).toHaveLength(net.nodes.length);
    for (const a of acts) {
      expect(a).toBeGreaterThanOrEqual(0);
      expect(a).toBeLessThanOrEqual(1);
    }
  });

  it('Intensität 0 → alles dunkel', () => {
    expect(fireWave(net, 0, 2.0)).toEqual(net.nodes.map(() => 0));
  });

  it('ist deterministisch', () => {
    expect(fireWave(net, 0.8, 0.7)).toEqual(fireWave(net, 0.8, 0.7));
  });

  it('die Welle breitet sich aus: früh nahe der Quelle, später weiter weg', () => {
    const nearIdx = net.distances.findIndex((d) => d === 1);
    const farIdx = net.distances.findIndex((d) => d === net.maxDistance);
    expect(nearIdx).toBeGreaterThanOrEqual(0);
    expect(farIdx).toBeGreaterThanOrEqual(0);
    // Bei t = 0,3 (Speed 1) ist die Front bei Distanz 0,3 → nah > fern.
    const early = fireWave(net, 1, 0.3, 1);
    expect(early[nearIdx]!).toBeGreaterThan(early[farIdx]!);
    // Später erreicht die Front die ferne Seite.
    const late = fireWave(net, 1, net.maxDistance, 1);
    expect(late[farIdx]!).toBeGreaterThan(early[farIdx]!);
  });

  it('höhere Intensität → höhere Aktivierungen', () => {
    const low = fireWave(net, 0.3, 1.0);
    const high = fireWave(net, 0.9, 1.0);
    const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
    expect(sum(high)).toBeGreaterThan(sum(low));
  });
});

describe('brainStateForPhase', () => {
  it('Denken ist intensiver und schneller als Idle', () => {
    const idle = brainStateForPhase('idle');
    const thinking = brainStateForPhase('thinking');
    const speaking = brainStateForPhase('speaking');
    expect(thinking.intensity).toBeGreaterThan(idle.intensity);
    expect(thinking.speed).toBeGreaterThan(idle.speed);
    expect(speaking.intensity).toBeGreaterThan(idle.intensity);
    expect(speaking.intensity).toBeLessThan(thinking.intensity);
  });

  it('alle Parameter liegen in sinnvollen Bereichen', () => {
    for (const phase of ['idle', 'thinking', 'speaking'] as const) {
      const p = brainStateForPhase(phase);
      expect(p.intensity).toBeGreaterThan(0);
      expect(p.intensity).toBeLessThanOrEqual(1);
      expect(p.speed).toBeGreaterThan(0);
    }
  });
});
