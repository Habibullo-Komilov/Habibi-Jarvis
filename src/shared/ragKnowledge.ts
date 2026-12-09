/**
 * Examen-Wissensbasis 2.0 (Phase 6, Paket 3) für Habibi Jarvis.
 * Echtes RAG: Dokumente → Chunks mit Seitenzahlen → lokale Embeddings
 * (multilingual-e5-small, 384 Dim.) → Cosinus-Suche → Antwort NUR aus
 * Treffern mit Quellen-Chips. Ehrlichkeits-Regel: keine Quelle, keine
 * Antwort – unter der Schwelle sagt Jarvis ehrlich „nicht in deinen
 * Unterlagen“, statt zu raten.
 */

export interface PageText {
  page: number;
  text: string;
}

export interface SourceDocument {
  fileName: string;
  /** Injizierbare Seiten-Textquelle (in der App: PDF-Extraktion). */
  pages: PageText[];
}

export interface Chunk {
  id: string;
  fileName: string;
  page: number;
  text: string;
  index: number;
}

export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

/** Zerlegt Seiten in Chunks (Satzgrenzen bevorzugt), Seitenzahl bleibt erhalten. */
export function chunkDocument(doc: SourceDocument, opts: ChunkOptions = {}): Chunk[] {
  const maxChars = opts.maxChars ?? 800;
  const overlap = opts.overlapChars ?? 120;
  const chunks: Chunk[] = [];
  let index = 0;
  for (const page of doc.pages) {
    const clean = page.text.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const sentences = clean.split(/(?<=[.!?])\s+/);
    let current = '';
    const push = (text: string) => {
      const t = text.trim();
      if (t) chunks.push({ id: `${doc.fileName}#s${page.page}#${index}`, fileName: doc.fileName, page: page.page, text: t, index: index++ });
    };
    for (const s of sentences) {
      if ((current + ' ' + s).trim().length > maxChars && current) {
        push(current);
        current = current.slice(Math.max(0, current.length - overlap)) + ' ' + s;
      } else {
        current = current ? `${current} ${s}` : s;
      }
    }
    push(current);
  }
  return chunks;
}

// ---------------------------------------------------------------------------
// Embeddings (multilingual-e5-small: „query:“ / „passage:“ Präfixe, 384 Dim.)
// ---------------------------------------------------------------------------

export const EMBEDDING_MODEL = 'multilingual-e5-small';
export const EMBEDDING_DIM = 384;

/** Injizierbar: in der App Transformers.js (ONNX), in Tests ein Fake. */
export type EmbedFn = (text: string) => Promise<number[]>;

export function e5QueryText(text: string): string {
  return `query: ${text}`;
}
export function e5PassageText(text: string): string {
  return `passage: ${text}`;
}

export interface StoredChunk extends Chunk {
  embedding: number[];
}

/** Injizierbare Persistenz (in der App: sqlite-vec). */
export interface RagStore {
  save(chunks: StoredChunk[]): Promise<void> | void;
  load(): Promise<StoredChunk[]> | StoredChunk[];
}

export class MemoryRagStore implements RagStore {
  private data: StoredChunk[] = [];
  save(chunks: StoredChunk[]): void {
    this.data = structuredClone(chunks);
  }
  load(): StoredChunk[] {
    return structuredClone(this.data);
  }
}

export async function embedChunks(chunks: Chunk[], embed: EmbedFn): Promise<StoredChunk[]> {
  const out: StoredChunk[] = [];
  for (const c of chunks) {
    const embedding = await embed(e5PassageText(c.text));
    if (embedding.length !== EMBEDDING_DIM) {
      throw new Error(`Embedding hat ${embedding.length} statt ${EMBEDDING_DIM} Dimensionen – falsches Modell? Erwartet: ${EMBEDDING_MODEL}.`);
    }
    out.push({ ...c, embedding });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Vektor-Suche
// ---------------------------------------------------------------------------

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export interface SearchHit {
  chunk: StoredChunk;
  score: number;
}

export interface SearchOptions {
  topK?: number;
  minScore?: number;
}

export async function searchKnowledge(question: string, stored: StoredChunk[], embed: EmbedFn, opts: SearchOptions = {}): Promise<SearchHit[]> {
  const topK = opts.topK ?? 5;
  const minScore = opts.minScore ?? 0.55;
  if (!question.trim() || stored.length === 0) return [];
  const q = await embed(e5QueryText(question));
  return stored
    .map((chunk) => ({ chunk, score: cosineSimilarity(q, chunk.embedding) }))
    .filter((h) => h.score >= minScore)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

// ---------------------------------------------------------------------------
// Antwort-Bau: NUR aus Treffern, mit Quellen-Chips
// ---------------------------------------------------------------------------

export interface SourceChip {
  fileName: string;
  page: number;
  label: string;
}

export type KnowledgeAnswer =
  | { found: true; answer: string; sources: SourceChip[]; hits: SearchHit[] }
  | { found: false; answer: string; sources: [] };

export const NO_SOURCE_MESSAGE = 'Das steht nicht in deinen Unterlagen – ich finde dazu keine Stelle mit ausreichender Übereinstimmung. Ich rate nicht. Lade das passende Dokument hoch oder formuliere die Frage anders.';

/**
 * Baut die Antwort ausschließlich aus den Treffer-Texten.
 * Optional darf ein LLM (LlmFn) die Treffer zusammenfassen – der Prompt
 * verbietet ausdrücklich Wissen außerhalb der Treffer.
 */
export type LlmFn = (prompt: string) => Promise<string>;

export async function answerFromKnowledge(question: string, hits: SearchHit[], llm?: LlmFn): Promise<KnowledgeAnswer> {
  if (hits.length === 0) return { found: false, answer: NO_SOURCE_MESSAGE, sources: [] };
  const sources: SourceChip[] = [];
  const seen = new Set<string>();
  for (const h of hits) {
    const key = `${h.chunk.fileName}#${h.chunk.page}`;
    if (!seen.has(key)) {
      seen.add(key);
      sources.push({ fileName: h.chunk.fileName, page: h.chunk.page, label: `${h.chunk.fileName}, S. ${h.chunk.page}` });
    }
  }
  let answer: string;
  if (llm) {
    const context = hits.map((h, i) => `[Quelle ${i + 1}: ${h.chunk.fileName}, Seite ${h.chunk.page}]\n${h.chunk.text}`).join('\n\n');
    const prompt = `Beantworte die Frage NUR mit den folgenden Quellen. Erfinde nichts dazu. Wenn die Quellen die Frage nicht beantworten, antworte exakt: „${NO_SOURCE_MESSAGE}“\n\nFrage: ${question}\n\nQuellen:\n${context}`;
    answer = (await llm(prompt)).trim();
    if (!answer || answer === NO_SOURCE_MESSAGE) return { found: false, answer: NO_SOURCE_MESSAGE, sources: [] };
  } else {
    answer = hits.map((h) => `${h.chunk.text} (${h.chunk.fileName}, S. ${h.chunk.page})`).join('\n\n');
  }
  return { found: true, answer, sources, hits };
}

// ---------------------------------------------------------------------------
// Quiz-Generator & Lernkarten
// ---------------------------------------------------------------------------

export interface QuizQuestion {
  kind: 'luecke' | 'mc';
  question: string;
  /** Bei MC: Optionen; correctIndex zeigt auf die richtige. */
  options?: string[];
  correctIndex?: number;
  /** Bei Lücke: das gesuchte Wort. */
  answer?: string;
  source: SourceChip;
}

function chipOf(chunk: Chunk): SourceChip {
  return { fileName: chunk.fileName, page: chunk.page, label: `${chunk.fileName}, S. ${chunk.page}` };
}

/** Lückentext deterministisch aus einem Chunk (längstes Fachwort wird Lücke). */
export function makeGapQuestion(chunk: Chunk): QuizQuestion | null {
  const words = chunk.text.split(/\s+/);
  const candidates = words.map((w, i) => ({ w: w.replace(/[^\p{L}-]/gu, ''), i })).filter((c) => c.w.length >= 7);
  if (candidates.length === 0) return null;
  const pick = candidates.sort((a, b) => b.w.length - a.w.length)[0]!;
  const questionWords = [...words];
  questionWords[pick.i] = '_____';
  return { kind: 'luecke', question: questionWords.join(' '), answer: pick.w, source: chipOf(chunk) };
}

/** MC-Frage über LlmFn; Antwort wird streng validiert (JSON, 4 Optionen, Index gültig). */
export async function makeMcQuestion(chunk: Chunk, llm: LlmFn): Promise<QuizQuestion | null> {
  const prompt = `Erstelle aus diesem Pflege-Lerntext genau eine Multiple-Choice-Frage auf Deutsch. Antworte NUR mit JSON: {"frage":"...","optionen":["...","...","...","..."],"richtig":0}\n\nText: ${chunk.text}`;
  let raw: string;
  try {
    raw = await llm(prompt);
  } catch {
    return null;
  }
  try {
    const parsed = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1)) as { frage?: unknown; optionen?: unknown; richtig?: unknown };
    if (typeof parsed.frage !== 'string' || !parsed.frage.trim()) return null;
    if (!Array.isArray(parsed.optionen) || parsed.optionen.length !== 4 || !parsed.optionen.every((o) => typeof o === 'string' && o.trim())) return null;
    if (typeof parsed.richtig !== 'number' || parsed.richtig < 0 || parsed.richtig > 3) return null;
    if (new Set(parsed.optionen).size !== 4) return null;
    return { kind: 'mc', question: parsed.frage, options: parsed.optionen as string[], correctIndex: parsed.richtig, source: chipOf(chunk) };
  } catch {
    return null;
  }
}

/** Prüft eine Quiz-Antwort (MC-Index oder Lückenwort, tolerant bei Groß/Klein). */
export function checkQuizAnswer(q: QuizQuestion, given: number | string): { correct: boolean; message: string } {
  if (q.kind === 'mc') {
    const correct = given === q.correctIndex;
    return { correct, message: correct ? 'Richtig! Stark.' : `Leider falsch. Richtig wäre: „${q.options?.[q.correctIndex ?? 0]}“. Quelle: ${q.source.label}` };
  }
  const correct = typeof given === 'string' && given.trim().toLowerCase() === (q.answer ?? '').toLowerCase();
  return { correct, message: correct ? 'Richtig! Stark.' : `Gesucht war: „${q.answer}“. Quelle: ${q.source.label}` };
}

export interface Flashcard {
  front: string;
  back: string;
  source: SourceChip;
}

/** Lernkarte aus einem markierten Abschnitt (Frage = erster Satz als Lücke, Rückseite = Volltext). */
export function makeFlashcard(chunk: Chunk, markedText?: string): Flashcard {
  const back = (markedText ?? chunk.text).trim();
  const firstSentence = back.split(/(?<=[.!?])\s+/)[0] ?? back;
  const gap = makeGapQuestion({ ...chunk, text: firstSentence });
  const front = gap ? `Ergänze: ${gap.question}` : `Was steht hier? (${chunk.fileName}, S. ${chunk.page})`;
  return { front, back, source: chipOf(chunk) };
}
