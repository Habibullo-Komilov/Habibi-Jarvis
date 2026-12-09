/**
 * Partikel-Gesicht mit Live-Untertiteln (Phase 7, v1.2.0) für Habibi Jarvis.
 * Reine Mathematik und Daten: Kugel-Partikel, Text-zu-Partikel-Morphing
 * über eine 5×7-Punktmatrix-Schrift, Ziel-Zuordnung und Animationsschritte.
 * Keine Three.js-/DOM-Importe – der Renderer zeichnet mit diesen Daten.
 * Alles deterministisch (LCG mit festem Seed statt Math.random).
 */

/** Zustand des Partikel-Gesichts – steuert die Zusatzbewegung. */
export type FaceState = 'idle' | 'listening' | 'thinking' | 'speaking';

/**
 * Ein Partikel als Daten: aktuelle Position (x/y/z), Zielposition
 * (tx/ty/tz) für das Morphing und ein Zufalls-Seed (0..1) für
 * deterministisches, partikel-individuelles Verhalten (Phasen).
 */
export interface Particle {
  x: number;
  y: number;
  z: number;
  tx: number;
  ty: number;
  tz: number;
  seed: number;
}

/** Kleiner linearer Kongruenzgenerator (LCG) mit festem Seed. */
function makeLcg(seed = 123456789): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296; // 2^32 → Ergebnis in [0, 1)
  };
}

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // ca. 2,39996 rad

/**
 * Gleichmäßig verteilte Punkte auf einer Kugel (Fibonacci-Sphäre).
 * Deterministisch: gleicher Aufruf → gleiche Punkte. Ziel = Position.
 */
export function createSphereParticles(count: number, radius = 1): Particle[] {
  const n = Math.floor(count);
  if (n <= 0) return [];
  const rng = makeLcg();
  const particles: Particle[] = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n; // von +1 nach -1
    const ringRadius = Math.sqrt(Math.max(0, 1 - y * y));
    const theta = GOLDEN_ANGLE * i;
    const x = Math.cos(theta) * ringRadius * radius;
    const yy = y * radius;
    const z = Math.sin(theta) * ringRadius * radius;
    particles.push({ x, y: yy, z, tx: x, ty: yy, tz: z, seed: rng() });
  }
  return particles;
}

// ---------------------------------------------------------------------------
// 5×7-Punktmatrix-Schrift: jede Glyphe = 7 Zeilen à 5 Zeichen ('#' = an).
// Abgedeckt: A–Z, a–z, 0–9, ÄÖÜäöüß und . , ! ? ' - :
// Unbekannte Zeichen werden als Leerzeichen behandelt.
// ---------------------------------------------------------------------------

const GLYPH_WIDTH = 5;
const GLYPH_HEIGHT = 7;
const CHAR_SPACING = 1; // Leer-Spalten zwischen Zeichen
const LINE_SPACING = 2; // Leer-Zeilen zwischen Textzeilen

const FONT: Record<string, readonly string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['.###.', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '##..#', '#.#.#', '#..##', '#..##', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '..#..', '..#..', '.#.#.', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  a: ['.....', '.....', '.####', '....#', '.####', '#...#', '.####'],
  b: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '####.'],
  c: ['.....', '.....', '.####', '#....', '#....', '#....', '.####'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####'],
  e: ['.....', '.....', '.###.', '#...#', '#####', '#....', '.###.'],
  f: ['..##.', '.#...', '.#...', '####.', '.#...', '.#...', '.#...'],
  g: ['.....', '.####', '#...#', '#...#', '.####', '....#', '.###.'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  i: ['..#..', '.....', '.##..', '..#..', '..#..', '..#..', '.###.'],
  j: ['...#.', '.....', '..##.', '...#.', '...#.', '#..#.', '.##..'],
  k: ['#....', '#....', '#..#.', '#.#..', '##...', '#.#..', '#..#.'],
  l: ['.##..', '..#..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  m: ['.....', '.....', '##.#.', '#.#.#', '#.#.#', '#.#.#', '#.#.#'],
  n: ['.....', '.....', '####.', '#...#', '#...#', '#...#', '#...#'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  p: ['.....', '.....', '####.', '#...#', '####.', '#....', '#....'],
  q: ['.....', '.....', '.####', '#...#', '.####', '....#', '....#'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  s: ['.....', '.....', '.####', '#....', '.###.', '....#', '####.'],
  t: ['.#...', '.#...', '####.', '.#...', '.#...', '.#...', '..##.'],
  u: ['.....', '.....', '#...#', '#...#', '#...#', '#..##', '.##.#'],
  v: ['.....', '.....', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  w: ['.....', '.....', '#...#', '#.#.#', '#.#.#', '#.#.#', '.#.#.'],
  x: ['.....', '.....', '#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
  y: ['.....', '.....', '#...#', '#...#', '.####', '....#', '.###.'],
  z: ['.....', '.....', '#####', '...#.', '..#..', '.#...', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '#...#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['#####', '...#.', '..#..', '...#.', '....#', '#...#', '.###.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '..#..', '..#..', '..#..'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  'Ä': ['.#.#.', '.###.', '#...#', '#####', '#...#', '#...#', '#...#'],
  'Ö': ['.#.#.', '.###.', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'Ü': ['.#.#.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  'ä': ['.#.#.', '.....', '.####', '....#', '.####', '#...#', '.####'],
  'ö': ['.#.#.', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  'ü': ['.#.#.', '.....', '#...#', '#...#', '#...#', '#..##', '.##.#'],
  'ß': ['.##..', '#..#.', '#..#.', '####.', '#...#', '#...#', '####.'],
  '.': ['.....', '.....', '.....', '.....', '.....', '.##..', '.##..'],
  ',': ['.....', '.....', '.....', '.....', '.##..', '.##..', '.#...'],
  '!': ['..#..', '..#..', '..#..', '..#..', '..#..', '.....', '..#..'],
  '?': ['.###.', '#...#', '....#', '...#.', '..#..', '.....', '..#..'],
  "'": ['..#..', '..#..', '.#...', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  ':': ['.....', '.##..', '.##..', '.....', '.##..', '.##..', '.....'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
};

/** Bricht Text an Wortgrenzen auf max. Zeichen pro Zeile um (zu lange Wörter werden hart getrennt). */
function wrapText(text: string, maxCharsPerLine: number): string[] {
  const limit = Math.max(1, Math.floor(maxCharsPerLine));
  const lines: string[] = [];
  for (const paragraph of text.split('\n')) {
    const words = paragraph.split(/\s+/).filter((w) => w.length > 0);
    let current = '';
    for (const word of words) {
      if (word.length > limit) {
        // Überlanges Wort: aktuelle Zeile abschließen, Wort hart trennen.
        if (current.length > 0) {
          lines.push(current);
          current = '';
        }
        for (let i = 0; i < word.length; i += limit) {
          const chunk = word.slice(i, i + limit);
          if (chunk.length === limit) lines.push(chunk);
          else current = chunk;
        }
      } else if (current.length === 0) {
        current = word;
      } else if (current.length + 1 + word.length <= limit) {
        current += ' ' + word;
      } else {
        lines.push(current);
        current = word;
      }
    }
    if (current.length > 0) lines.push(current);
  }
  return lines;
}

/**
 * Erzeugt Zielpunkte, die den Text als Punktmatrix darstellen.
 * Der Text wird zentriert in width×height gelegt (Ursprung = Mitte,
 * y nach oben positiv). Nur die „an"-Punkte der Glyphen werden zurückgegeben.
 * Mehrzeilig: Wort-Umbruch bei maxCharsPerLine Zeichen pro Zeile.
 */
export function textTargets(
  text: string,
  width: number,
  height: number,
  maxCharsPerLine = 18,
): { x: number; y: number }[] {
  if (width <= 0 || height <= 0) return [];
  const lines = wrapText(text, maxCharsPerLine);
  if (lines.length === 0) return [];

  const charStep = GLYPH_WIDTH + CHAR_SPACING;
  const lineStep = GLYPH_HEIGHT + LINE_SPACING;
  const longest = Math.max(...lines.map((l) => l.length));
  const gridCols = longest * charStep - CHAR_SPACING;
  const gridRows = lines.length * lineStep - LINE_SPACING;
  const scale = Math.min(width / gridCols, height / gridRows);
  const totalW = gridCols * scale;
  const totalH = gridRows * scale;
  const originX = -totalW / 2;
  const originY = totalH / 2; // obere Kante

  const points: { x: number; y: number }[] = [];
  lines.forEach((line, li) => {
    // Jede Zeile für sich zentrieren (kurze Zeilen mittig statt linksbündig).
    const lineCols = line.length * charStep - CHAR_SPACING;
    const lineOffsetX = (totalW - lineCols * scale) / 2;
    for (let ci = 0; ci < line.length; ci++) {
      const glyph = FONT[line[ci]!] ?? FONT[' ']!;
      for (let row = 0; row < GLYPH_HEIGHT; row++) {
        for (let col = 0; col < GLYPH_WIDTH; col++) {
          if (glyph[row]![col] !== '#') continue;
          const gx = ci * charStep + col;
          const gy = li * lineStep + row;
          points.push({
            x: originX + lineOffsetX + (gx + 0.5) * scale,
            y: originY - (gy + 0.5) * scale,
          });
        }
      }
    }
  });
  return points;
}

/**
 * Ordnet jedem Partikel das nächste freie Ziel zu (greedy nach Distanz,
 * deterministisch bei Gleichstand über die Indizes). Partikel ohne Ziel
 * bekommen Ziel = eigene Position (bleiben stehen). Reine Funktion:
 * die Eingaben werden nicht verändert.
 */
export function assignTargets(
  particles: Particle[],
  targets: { x: number; y: number; z?: number }[],
): Particle[] {
  if (particles.length === 0) return [];
  if (targets.length === 0) {
    return particles.map((p) => ({ ...p, tx: p.x, ty: p.y, tz: p.z }));
  }

  const assigned = new Array<number>(particles.length).fill(-1);
  // Koordinaten in flache Arrays ziehen (schnelle Schleifen ohne Objekt-Zugriffe).
  const px = new Float64Array(particles.length);
  const py = new Float64Array(particles.length);
  const pz = new Float64Array(particles.length);
  particles.forEach((p, i) => {
    px[i] = p.x;
    py[i] = p.y;
    pz[i] = p.z;
  });
  const txs = new Float64Array(targets.length);
  const tys = new Float64Array(targets.length);
  const tzs = new Float64Array(targets.length);
  targets.forEach((t, i) => {
    txs[i] = t.x;
    tys[i] = t.y;
    tzs[i] = t.z ?? 0;
  });
  const dist2 = (pi: number, ti: number): number => {
    const dx = px[pi]! - txs[ti]!;
    const dy = py[pi]! - tys[ti]!;
    const dz = pz[pi]! - tzs[ti]!;
    return dx * dx + dy * dy + dz * dz;
  };

  const maxAssign = Math.min(particles.length, targets.length);
  const pairCount = particles.length * targets.length;
  if (pairCount <= 6_000_000) {
    // Global greedy: alle Paare nach Distanz sortieren, freie Paare zuordnen.
    // Distanzen als Float32 + stabile Radix-Sortierung (schnell, deterministisch:
    // Gleichstände behalten die Reihenfolge Partikel-Index, dann Ziel-Index).
    const dists = new Float32Array(pairCount);
    for (let pi = 0; pi < particles.length; pi++) {
      for (let ti = 0; ti < targets.length; ti++) {
        dists[pi * targets.length + ti] = dist2(pi, ti);
      }
    }
    const bits = new Uint32Array(dists.buffer); // nicht-negative Floats: Bit-Ordnung = Wert-Ordnung
    let order = new Uint32Array(pairCount);
    for (let i = 0; i < pairCount; i++) order[i] = i;
    let tmp = new Uint32Array(pairCount);
    const counts = new Uint32Array(65536);
    for (const shift of [0, 16]) {
      counts.fill(0);
      for (let i = 0; i < pairCount; i++) counts[(bits[order[i]!]! >>> shift) & 0xffff]!++;
      let sum = 0;
      for (let c = 0; c < counts.length; c++) {
        const n = counts[c]!;
        counts[c] = sum;
        sum += n;
      }
      for (let i = 0; i < pairCount; i++) {
        const idx = order[i]!;
        tmp[counts[(bits[idx]! >>> shift) & 0xffff]!++] = idx;
      }
      const swap = order;
      order = tmp;
      tmp = swap;
    }
    const usedT = new Array<boolean>(targets.length).fill(false);
    let done = 0;
    for (let i = 0; i < pairCount && done < maxAssign; i++) {
      const idx = order[i]!;
      const pi = Math.floor(idx / targets.length);
      const ti = idx % targets.length;
      if (assigned[pi] !== -1 || usedT[ti]) continue;
      assigned[pi] = ti;
      usedT[ti] = true;
      done++;
    }
  } else {
    // Sehr große Mengen (z. B. Figur-Morphing mit gleich vielen Zielen):
    // sequenziell das nächste freie Ziel wählen (speicherschonend).
    const usedT = new Array<boolean>(targets.length).fill(false);
    for (let pi = 0; pi < particles.length; pi++) {
      let bestTi = -1;
      let bestD = Infinity;
      for (let ti = 0; ti < targets.length; ti++) {
        if (usedT[ti]) continue;
        const d = dist2(pi, ti);
        if (d < bestD) {
          bestD = d;
          bestTi = ti;
        }
      }
      if (bestTi === -1) break;
      assigned[pi] = bestTi;
      usedT[bestTi] = true;
    }
  }

  return particles.map((p, i) => {
    const ti = assigned[i]!;
    if (ti < 0) return { ...p, tx: p.x, ty: p.y, tz: p.z };
    const t = targets[ti]!;
    return { ...p, tx: t.x, ty: t.y, tz: t.z ?? 0 };
  });
}

/** Feder-Steifigkeit pro Zustand (1/s) – höher = snappiger. */
const STIFFNESS: Record<FaceState, number> = {
  idle: 4,
  listening: 6,
  thinking: 7,
  speaking: 10,
};

/**
 * Zustandsabhängiges Wunschziel: das gespeicherte Ziel, transformiert
 * durch die Zusatzbewegung des Zustands (Atmen/Pulsieren/Rotation/Vibration).
 * So bleibt die Bewegung stabil (kein Aufsummieren von Offsets).
 */
function desiredTarget(p: Particle, state: FaceState, time: number): { x: number; y: number; z: number } {
  const phase = p.seed * Math.PI * 2;
  switch (state) {
    case 'idle': {
      // Langsames Atmen: Radius-Skalierung über sin(time).
      const s = 1 + 0.03 * Math.sin(time * 0.9);
      return { x: p.tx * s, y: p.ty * s, z: p.tz * s };
    }
    case 'listening': {
      // Sanftes, etwas schnelleres Pulsieren mit kleiner individueller Welle.
      const s = 1 + 0.045 * Math.sin(time * 2.4) + 0.01 * Math.sin(time * 4 + phase);
      return { x: p.tx * s, y: p.ty * s, z: p.tz * s };
    }
    case 'thinking': {
      // Rotation um die Y-Achse plus Strömen (y-Welle, phasenversetzt).
      const angle = time * 0.7;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const s = 1 + 0.02 * Math.sin(time * 1.5 + phase);
      return {
        x: (p.tx * cos + p.tz * sin) * s,
        y: p.ty * s + 0.03 * Math.sin(time * 2 + phase + p.ty * 2.5),
        z: (-p.tx * sin + p.tz * cos) * s,
      };
    }
    case 'speaking': {
      // Leichte Vibration plus dezentes Sprech-Pulsieren.
      const s = 1 + 0.012 * Math.sin(time * 9);
      return {
        x: p.tx * s + 0.018 * Math.sin(time * 28 + phase),
        y: p.ty * s + 0.014 * Math.cos(time * 24 + phase * 1.3),
        z: p.tz * s + 0.01 * Math.sin(time * 20 + phase * 0.7),
      };
    }
  }
}

/**
 * Ein Animationsschritt (reine Funktion, neue Positionen).
 * Feder-Dämpfung zum Ziel als exponentielle Annäherung (das Partikel
 * speichert keine Geschwindigkeit), plus zustandsabhängige Zusatzbewegung.
 * dt in Sekunden, auf max. 0,05 geclampt.
 */
export function stepParticles(
  particles: Particle[],
  dt: number,
  state: FaceState,
  time: number,
): Particle[] {
  const clampedDt = Math.min(0.05, Math.max(0, dt));
  if (clampedDt === 0) return particles.map((p) => ({ ...p }));
  const alpha = 1 - Math.exp(-STIFFNESS[state] * clampedDt);
  return particles.map((p) => {
    const d = desiredTarget(p, state, time);
    return {
      ...p,
      x: p.x + (d.x - p.x) * alpha,
      y: p.y + (d.y - p.y) * alpha,
      z: p.z + (d.z - p.z) * alpha,
    };
  });
}

/** Ein Live-Untertitel: Text, Anzeigezeitpunkt und Halte-Dauer. */
export interface FaceCaption {
  text: string;
  shownAt: number;
  fadeAfterMs: number;
}

/** Dauer der Formungs-Phase (Partikel formen den Text), in ms. */
export const CAPTION_FORMING_MS = 600;
/** Dauer der Auflösungs-Phase, in ms. */
export const CAPTION_DISSOLVING_MS = 800;

/**
 * Lebensphase eines Untertitels: forming 0–600 ms, holding bis
 * fadeAfterMs, dissolving 800 ms danach, dann gone. Zeiten in ms.
 */
export function captionPhase(
  caption: FaceCaption,
  now: number,
): 'forming' | 'holding' | 'dissolving' | 'gone' {
  const elapsed = now - caption.shownAt;
  if (elapsed < CAPTION_FORMING_MS) return 'forming';
  if (elapsed < caption.fadeAfterMs) return 'holding';
  if (elapsed < caption.fadeAfterMs + CAPTION_DISSOLVING_MS) return 'dissolving';
  return 'gone';
}

/** Fester Demo-Satz für den Button-Test ohne Kamera/Mikrofon. */
export function demoSentence(): string {
  return 'Hallo Alex, ich bin dein Jarvis.';
}
