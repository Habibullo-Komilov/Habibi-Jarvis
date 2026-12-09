/**
 * Gehirn-Ansicht (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Daten und Mathematik: ein deterministisches Knoten-Kanten-Netz in
 * Gehirn-Silhouette (zwei Hemisphären) und eine Aktivierungswelle, die sich
 * über die Kanten ausbreitet. Keine DOM-Importe – der Renderer zeichnet.
 * Alles deterministisch per Seed (mulberry32, kein Math.random).
 * Ehrlich: Das ist eine stilisierte Visualisierung von Jarvis' Zustand,
 * kein echtes Gehirnmodell.
 */

import { mulberry32 } from './particleShapes';

/** Ein Knoten des Gehirn-Netzes (x/y in [-1, 1], y nach oben). */
export interface BrainNode {
  x: number;
  y: number;
  /** 'links' | 'rechts' – die Hemisphäre, in der der Knoten liegt. */
  hemisphere: 'links' | 'rechts';
}

/** Eine Verbindung zwischen zwei Knoten (Indizes in `nodes`). */
export interface BrainEdge {
  a: number;
  b: number;
}

/** Das vollständige Netz: Knoten, Kanten und vorberechnete Distanzen. */
export interface BrainNet {
  nodes: BrainNode[];
  edges: BrainEdge[];
  /** Graph-Distanz (Kantenschritte) jedes Knotens zur Welle-Quelle (Knoten 0). */
  distances: number[];
  /** Größte Graph-Distanz – bestimmt die Periodendauer der Welle. */
  maxDistance: number;
}

/** Jarvis-Zustand, der die Gehirn-Ansicht steuert. */
export type BrainPhase = 'idle' | 'thinking' | 'speaking';

/** Parameter einer Phase: Wellenstärke und Wellengeschwindigkeit. */
export interface BrainStateParams {
  /** Intensität der Aktivierung, 0..1. */
  intensity: number;
  /** Geschwindigkeit der Welle (Distanz-Einheiten pro Sekunde). */
  speed: number;
}

/**
 * Baut ein deterministisches Gehirn-Netz: Knoten in zwei Ellipsen-Hälften
 * (Hemisphären mit Mittellinie), jeder Knoten mit seinen nächsten Nachbarn
 * verbunden, dazu wenige Fernverbindungen zwischen den Hemisphären.
 * Gleicher Seed → gleiches Netz.
 */
export function buildBrainNet(nodeCount: number, seed = 42): BrainNet {
  const n = Math.floor(nodeCount);
  if (n <= 0) return { nodes: [], edges: [], distances: [], maxDistance: 0 };
  const rng = mulberry32(seed);

  const nodes: BrainNode[] = [];
  for (let i = 0; i < n; i++) {
    const hemisphere: 'links' | 'rechts' = i % 2 === 0 ? 'links' : 'rechts';
    const sign = hemisphere === 'links' ? -1 : 1;
    // Punkt in einer Ellipse um das Hemisphären-Zentrum (±0,42 | 0,05).
    const angle = rng() * Math.PI * 2;
    const radius = Math.sqrt(rng());
    const x = sign * 0.42 + Math.cos(angle) * radius * 0.5;
    const y = 0.05 + Math.sin(angle) * radius * 0.62;
    nodes.push({ x, y, hemisphere });
  }

  // Kanten: jeder Knoten zu seinen 3 nächsten Nachbarn (ohne Duplikate).
  const edgeKeys = new Set<string>();
  const edges: BrainEdge[] = [];
  const addEdge = (a: number, b: number) => {
    if (a === b) return;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    edges.push({ a: Math.min(a, b), b: Math.max(a, b) });
  };
  for (let i = 0; i < n; i++) {
    const byDist = nodes
      .map((node, j) => ({ j, d: Math.hypot(node.x - nodes[i]!.x, node.y - nodes[i]!.y) }))
      .filter((e) => e.j !== i)
      .sort((p, q) => p.d - q.d || p.j - q.j);
    for (let k = 0; k < Math.min(3, byDist.length); k++) addEdge(i, byDist[k]!.j);
  }
  // Fernverbindungen zwischen den Hemisphären (deterministisch gewählt).
  const crossCount = Math.max(1, Math.floor(n / 12));
  for (let c = 0; c < crossCount; c++) {
    const left = nodes.findIndex((node, idx) => node.hemisphere === 'links' && idx >= c * 2);
    const right = nodes.findIndex((node, idx) => node.hemisphere === 'rechts' && idx >= c * 2);
    if (left >= 0 && right >= 0) addEdge(left, right);
  }

  // Breitensuche ab Knoten 0 → Distanzen für die Welle.
  const neighbors: number[][] = nodes.map(() => []);
  for (const e of edges) {
    neighbors[e.a]!.push(e.b);
    neighbors[e.b]!.push(e.a);
  }
  const distances = new Array<number>(n).fill(Number.POSITIVE_INFINITY);
  distances[0] = 0;
  const queue = [0];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const nb of neighbors[cur]!) {
      if (distances[nb] === Number.POSITIVE_INFINITY) {
        distances[nb] = distances[cur]! + 1;
        queue.push(nb);
      }
    }
  }
  // Unverbundene Knoten (sollte nicht vorkommen) bekommen die größte Distanz.
  const finite = distances.filter((d) => Number.isFinite(d));
  const maxDistance = finite.length > 0 ? Math.max(...finite) : 0;
  for (let i = 0; i < n; i++) {
    if (!Number.isFinite(distances[i])) distances[i] = maxDistance;
  }

  return { nodes, edges, distances, maxDistance };
}

/** Parameter je Phase: Denken = starke, schnelle Welle; Idle = ruhig. */
export function brainStateForPhase(phase: BrainPhase): BrainStateParams {
  switch (phase) {
    case 'idle':
      return { intensity: 0.25, speed: 0.6 };
    case 'thinking':
      return { intensity: 0.9, speed: 1.9 };
    case 'speaking':
      return { intensity: 0.6, speed: 1.2 };
  }
}

/**
 * Aktivierungen (0..1) je Knoten zum Zeitpunkt t (Sekunden).
 * Eine Gauß-Welle startet an Knoten 0 und läuft über die Graph-Distanzen
 * nach außen; nach dem Durchlauf beginnt sie von vorn (Periode aus
 * maxDistance und Geschwindigkeit). intensity 0 → alles dunkel.
 * `speed` überschreibt die Standardgeschwindigkeit (Standard 1).
 */
export function fireWave(
  net: BrainNet,
  intensity: number,
  t: number,
  speed = 1,
): number[] {
  const level = Math.min(1, Math.max(0, intensity));
  if (net.nodes.length === 0 || level === 0) {
    return net.nodes.map(() => 0);
  }
  const spd = Math.max(0.01, speed);
  const period = (net.maxDistance + 4) / spd;
  const wavePos = (t % period) * spd; // aktuelle Distanz der Wellenfront
  const width = 1.6; // Breite der Gauß-Welle in Distanz-Einheiten
  return net.nodes.map((_, i) => {
    const d = net.distances[i]!;
    const delta = d - wavePos;
    const pulse = Math.exp(-(delta * delta) / (2 * width * width));
    // Kleines Grundglimmen, damit das Netz nie ganz verschwindet.
    const base = 0.06;
    return Math.min(1, level * (base + pulse));
  });
}
