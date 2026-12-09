// 0.94: Gebärden-Erkennung mit Zeitfolgen (DTW) – rein lokal, nur Landmarken-Zahlen, keine Bilder.
// Jede Gebärde wird als Folge normalisierter Handmerkmale (siehe signPose.ts, 132 Werte je Bild)
// gespeichert. Erkennung per Dynamic Time Warping gegen des Nutzers eigene Beispiele – robust bei
// unterschiedlicher Geschwindigkeit. Keine Cloud, kein großes Modell. Reine Logik (testbar).
import { SIGN_POSE_FEATURE_LENGTH } from './signPose';

export const SIGN_SEQ_TARGET_FRAMES = 40;
export const SIGN_SEQ_MIN_FRAMES = 8;
export const SIGN_SEQ_MAX_FRAMES = 80;
export const MAX_SIGN_SEQ_EXAMPLES = 60;
export const MAX_SIGN_SEQ_PER_LABEL = 12;
export const SIGN_SEQ_MAX_DISTANCE = 0.1;
export const SIGN_SEQ_MIN_MARGIN = 0.015;

export interface SignSequenceExample {
  id: string;
  label: string;
  /** Zeitfolge: je Bild SIGN_POSE_FEATURE_LENGTH normalisierte Werte */
  frames: number[][];
  createdAt: number;
}

export interface SignRecognition {
  label: string;
  distance: number;
  secondLabel: string | null;
  secondDistance: number | null;
  accepted: boolean;
  alternatives: { label: string; distance: number }[];
}

function isFrame(v: unknown): v is number[] {
  return Array.isArray(v) && v.length === SIGN_POSE_FEATURE_LENGTH && v.every((n) => typeof n === 'number' && Number.isFinite(n));
}

export function isSignSequenceExample(v: unknown): v is SignSequenceExample {
  if (!v || typeof v !== 'object') return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    c.id.length > 0 &&
    typeof c.label === 'string' &&
    c.label.trim().length > 0 &&
    c.label.length <= 40 &&
    Array.isArray(c.frames) &&
    c.frames.length >= SIGN_SEQ_MIN_FRAMES &&
    c.frames.length <= SIGN_SEQ_MAX_FRAMES &&
    c.frames.every(isFrame) &&
    typeof c.createdAt === 'number' &&
    Number.isFinite(c.createdAt)
  );
}

/** Zahlen auf 3 Nachkommastellen runden – hält die lokale Datei klein, ohne die Erkennung zu verschlechtern. */
export function roundFrames(frames: readonly (readonly number[])[]): number[][] {
  return frames.map((f) => f.map((n) => Math.round(n * 1000) / 1000));
}

/** Abstand zweier Bilder: Wurzel aus dem mittleren quadratischen Fehler aller Merkmale. */
export function frameDistance(a: readonly number[], b: readonly number[]): number {
  const n = Math.min(a.length, b.length);
  if (!n) return Number.POSITIVE_INFINITY;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += (a[i] - b[i]) ** 2;
  return Math.sqrt(sum / n);
}

/** Bewegungsenergie einer Folge: mittlerer Abstand aufeinanderfolgender Bilder. */
export function sequenceEnergy(frames: readonly (readonly number[])[]): number {
  if (frames.length < 2) return 0;
  let sum = 0;
  for (let i = 1; i < frames.length; i++) sum += frameDistance(frames[i - 1], frames[i]);
  return sum / (frames.length - 1);
}

/** Stille Ränder abschneiden (Hand kommt ins Bild / bleibt stehen), damit DTW die Bewegung vergleicht. */
export function trimSequence(frames: readonly (readonly number[])[], eps = 0.004): number[][] {
  if (frames.length < 3) return frames.map((f) => [...f]);
  let start = 0;
  let end = frames.length - 1;
  while (start < end - 1 && frameDistance(frames[start], frames[start + 1]) < eps) start++;
  while (end > start + 1 && frameDistance(frames[end], frames[end - 1]) < eps) end--;
  return frames.slice(start, end + 1).map((f) => [...f]);
}

/** Folge linear auf eine feste Bildzahl bringen (Geschwindigkeits-Ausgleich vor dem Speichern). */
export function resampleSequence(frames: readonly (readonly number[])[], target = SIGN_SEQ_TARGET_FRAMES): number[][] {
  if (!frames.length) return [];
  const t = Math.max(2, Math.min(SIGN_SEQ_MAX_FRAMES, Math.round(target)));
  if (frames.length === 1) return Array.from({ length: t }, () => [...frames[0]]);
  const out: number[][] = [];
  for (let i = 0; i < t; i++) {
    const pos = (i / (t - 1)) * (frames.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(frames.length - 1, lo + 1);
    const k = pos - lo;
    out.push(frames[lo].map((v, j) => v + (frames[hi][j] - v) * k));
  }
  return out;
}

/** Aufnahme vorbereiten: trimmen, auf Ziel-Länge bringen, runden. Null = zu kurz oder fast keine Bewegung. */
export function prepareSequence(frames: readonly (readonly number[])[]): number[][] | null {
  const valid = frames.filter(isFrame);
  if (valid.length < SIGN_SEQ_MIN_FRAMES) return null;
  const trimmed = trimSequence(valid);
  if (trimmed.length < SIGN_SEQ_MIN_FRAMES) return null;
  if (sequenceEnergy(trimmed) < 0.002) return null;
  return roundFrames(resampleSequence(trimmed));
}

/**
 * DTW-Abstand zweier Folgen (Sakoe-Chiba-Band gegen Ausreißer), normiert auf die Pfadlänge.
 * Gleiche Gebärde in anderem Tempo → kleiner Abstand; andere Gebärde → großer Abstand.
 */
export function dtwDistance(a: readonly (readonly number[])[], b: readonly (readonly number[])[]): number {
  const n = a.length;
  const m = b.length;
  if (!n || !m) return Number.POSITIVE_INFINITY;
  const band = Math.max(6, Math.abs(n - m) + 6);
  const INF = Number.POSITIVE_INFINITY;
  let prev = new Array<number>(m).fill(INF);
  let curr = new Array<number>(m).fill(INF);
  for (let i = 0; i < n; i++) {
    curr.fill(INF);
    const j0 = Math.max(0, i - band);
    const j1 = Math.min(m - 1, i + band);
    for (let j = j0; j <= j1; j++) {
      const cost = frameDistance(a[i], b[j]);
      if (i === 0 && j === 0) curr[j] = cost;
      else {
        const best = Math.min(prev[j], j > 0 ? prev[j - 1] : INF, j > 0 ? curr[j - 1] : INF);
        curr[j] = best === INF ? INF : best + cost;
      }
    }
    [prev, curr] = [curr, prev];
  }
  const total = prev[m - 1];
  // Auf die längere Folge normiert ≈ mittlerer Bild-Abstand entlang des besten Pfades
  return total === INF ? INF : total / Math.max(n, m);
}

/**
 * Gebärde erkennen: bestes Beispiel je Wort, dann Schwelle + Vorsprung zum zweitbesten Wort.
 * accepted=false heißt: Jarvis ist sich nicht sicher und fragt nach, statt zu raten.
 */
export function recognizeSequence(
  frames: readonly (readonly number[])[],
  examples: readonly SignSequenceExample[],
  opts: { maxDistance?: number; minMargin?: number } = {}
): SignRecognition | null {
  const prepared = prepareSequence(frames);
  if (!prepared) return null;
  const maxDistance = opts.maxDistance ?? SIGN_SEQ_MAX_DISTANCE;
  const minMargin = opts.minMargin ?? SIGN_SEQ_MIN_MARGIN;
  const byLabel = new Map<string, number>();
  for (const ex of examples) {
    if (!isSignSequenceExample(ex)) continue;
    const d = dtwDistance(prepared, ex.frames);
    const cur = byLabel.get(ex.label);
    if (cur === undefined || d < cur) byLabel.set(ex.label, d);
  }
  if (!byLabel.size) return null;
  const sorted = [...byLabel.entries()].map(([label, distance]) => ({ label, distance })).sort((x, y) => x.distance - y.distance);
  const best = sorted[0];
  const second = sorted[1] ?? null;
  const marginOk = !second || second.distance - best.distance >= minMargin;
  return {
    label: best.label,
    distance: best.distance,
    secondLabel: second?.label ?? null,
    secondDistance: second?.distance ?? null,
    accepted: best.distance <= maxDistance && marginOk,
    alternatives: sorted.slice(0, 3)
  };
}

/** Gespeicherte Bibliothek defensiv lesen (Export/Import + localStorage). */
export function parseSignLibrary(raw: unknown): { examples: SignSequenceExample[]; dropped: number } {
  const list = Array.isArray(raw) ? raw : raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).examples) ? ((raw as Record<string, unknown>).examples as unknown[]) : [];
  const examples: SignSequenceExample[] = [];
  const perLabel = new Map<string, number>();
  let dropped = 0;
  for (const item of list) {
    if (!isSignSequenceExample(item)) {
      dropped++;
      continue;
    }
    const count = perLabel.get(item.label) ?? 0;
    if (count >= MAX_SIGN_SEQ_PER_LABEL || examples.length >= MAX_SIGN_SEQ_EXAMPLES) {
      dropped++;
      continue;
    }
    perLabel.set(item.label, count + 1);
    examples.push({ ...item, frames: roundFrames(item.frames) });
  }
  return { examples, dropped };
}

export function serializeSignLibrary(examples: readonly SignSequenceExample[]): string {
  return JSON.stringify({ app: 'habibi-jarvis', kind: 'sign-sequences', version: 1, examples }, null, 2);
}

/** Aus erkannten Wörtern einen einfachen Satz bauen – nur aus erkannten Wörtern, nichts erfunden. */
export function buildSignSentence(words: readonly string[]): string {
  const clean = words.map((w) => w.trim()).filter(Boolean);
  if (!clean.length) return '';
  const joined = clean.join(' ');
  return joined.charAt(0).toUpperCase() + joined.slice(1) + '.';
}

/** Text für das Chat-Eingabefeld (ohne Schlusspunkt) – gesendet wird erst per Klick/Enter, PC-Befehle laufen über die Freigabe-Karte. */
export function signCommandText(words: readonly string[]): string {
  return words.map((w) => w.trim()).filter(Boolean).join(' ');
}
