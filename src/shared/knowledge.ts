// 0.99: Wissensbasis fürs Pflege-Examen – reine Logik (testbar): Texte in Stücke zerlegen, suchen,
// Quiz-Fragen bauen, Antworten bewerten, Lernkarten erzeugen. Dateien verwaltet main/knowledge.ts.

export interface KnowledgeChunk {
  id: string;
  /** Dateiname der Quelle, z. B. „pflege-basis.txt“ */
  source: string;
  page?: number;
  heading?: string;
  text: string;
}

export interface KnowledgeSource {
  name: string;
  chunks: number;
  importedAt: string;
}

export interface QuizQuestion {
  id: string;
  type: 'luecke' | 'mc';
  question: string;
  /** nur bei Multiple-Choice: 4 Antworten zur Auswahl */
  options?: string[];
  source: string;
}

export interface QuizGrade {
  correct: boolean;
  correctAnswer: string;
  explanation: string;
  source: string;
}

export interface KnowledgeCard {
  front: string;
  back: string;
  category: string;
}

/** Interne Frage mit Lösung (bleibt im Hauptprozess, geht nicht an die Oberfläche) */
export interface QuizItem extends QuizQuestion {
  answer: string;
  explanation: string;
}

export const sourceLabel = (c: { source: string; page?: number; heading?: string }) =>
  `Quelle: ${c.source}${c.page ? `, Seite ${c.page}` : c.heading ? `, Abschnitt „${c.heading}“` : ''}`;

const STOP = new Set(
  'der die das den dem des ein eine einen einem einer eines und oder aber ist sind war waren wird werden wurde wurden hat haben hatte im in am an auf aus bei mit nach von zu zur zum vor über unter durch für gegen ohne um als auch noch nur schon sehr mehr wie so da dort hier es er sie wir ihr ich du man sich nicht kein keine dieser diese diesem diesen einem beim vom ins ans aufs dass weil wenn dann als ob ja nein doch mal'.split(' ')
);

export const fold = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

export function tokens(s: string): string[] {
  return fold(s)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Text → Stücke von etwa 600 Zeichen; Überschriften (# …) werden als Abschnitt gemerkt */
export function chunkText(text: string, source: string, page?: number): KnowledgeChunk[] {
  const out: KnowledgeChunk[] = [];
  let heading: string | undefined;
  let buf: string[] = [];
  let len = 0;
  const slug = fold(source).replace(/[^a-z0-9]+/g, '-').slice(0, 40);
  const flush = () => {
    const t = buf.join('\n').trim();
    if (t.length >= 40) out.push({ id: `${slug}-${page ?? 0}-${out.length}`, source, page, heading, text: t.slice(0, 4000) });
    buf = [];
    len = 0;
  };
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    const h = line.match(/^#{1,3}\s+(.+)/);
    if (h) {
      flush();
      heading = h[1].trim().slice(0, 120);
      continue;
    }
    if (!line) continue;
    // Frage/Antwort-Paare nie auseinanderreißen
    if (/^frage\s*:/i.test(line) && len > 500) flush();
    buf.push(line);
    len += line.length + 1;
    if (len >= 700) flush();
  }
  flush();
  return out;
}

export interface KnowledgeHit {
  chunk: KnowledgeChunk;
  score: number;
  source: string;
}

/** Suche: Wort-Überlappung (Stoppwörter fallen weg), Treffer in der Überschrift zählen dreifach */
export function searchKnowledge(chunks: KnowledgeChunk[], query: string, limit = 5): KnowledgeHit[] {
  const q = [...new Set(tokens(query))];
  if (!q.length) return [];
  const hits: KnowledgeHit[] = [];
  for (const c of chunks) {
    const ct = tokens(c.text);
    const ht = tokens(c.heading ?? '');
    let score = 0;
    for (const w of q) {
      score += ct.filter((t) => t === w || (w.length >= 4 && t.startsWith(w))).length;
      score += 3 * ht.filter((t) => t === w || (w.length >= 4 && t.startsWith(w))).length;
    }
    if (score > 0) hits.push({ chunk: c, score, source: sourceLabel(c) });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, limit);
}

const sentences = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 30 && s.length <= 300);

/** Fachbegriff in einem Satz: großgeschriebenes Wort (nicht am Satzanfang), mindestens 5 Buchstaben */
function termIn(sentence: string): string | null {
  const words = sentence.split(/\s+/);
  for (let i = 1; i < words.length; i++) {
    const w = words[i].replace(/[^A-Za-zÄÖÜäöüß-]/g, '');
    if (/^[A-ZÄÖÜ][a-zäöüß]{4,}$/.test(w) && !STOP.has(fold(w))) return w;
  }
  return null;
}

/** fester Zufall (gleicher Seed → gleiches Quiz, für Tests) */
function rng(seed: number) {
  let a = seed >>> 0 || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffled = <T,>(arr: T[], rand: () => number) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Quiz aus den Stücken: Lückentext + Multiple-Choice (3 Ablenker aus anderen Stücken) */
export function buildQuiz(chunks: KnowledgeChunk[], count = 5, seed = 42): QuizItem[] {
  const rand = rng(seed);
  const pool: { chunk: KnowledgeChunk; sentence: string; term: string }[] = [];
  const allTerms = new Set<string>();
  for (const c of chunks) {
    for (const s of sentences(c.text)) {
      const term = termIn(s);
      if (term) {
        pool.push({ chunk: c, sentence: s, term });
        allTerms.add(term);
      }
    }
  }
  const picked = shuffled(pool, rand).slice(0, Math.max(1, count));
  return picked.map((p, i) => {
    const gap = p.sentence.replace(p.term, '______');
    const base = { id: `q${i + 1}`, source: sourceLabel(p.chunk), answer: p.term, explanation: p.sentence };
    if (i % 2 === 1 && allTerms.size >= 4) {
      const distractors = shuffled([...allTerms].filter((t) => t !== p.term), rand).slice(0, 3);
      return { ...base, type: 'mc' as const, question: `Welcher Begriff fehlt? ${gap}`, options: shuffled([p.term, ...distractors], rand) };
    }
    return { ...base, type: 'luecke' as const, question: `Fülle die Lücke: ${gap}` };
  });
}

const normAnswer = (s: string) => fold(s).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

/** Antwort bewerten: Groß-/Kleinschreibung und Umlaute egal; Erklärung = der Quellensatz */
export function gradeAnswer(q: QuizItem, answer: string): QuizGrade {
  const a = normAnswer(answer);
  const want = normAnswer(q.answer);
  const correct = a === want || (q.type === 'luecke' && a.length >= 3 && (want.includes(a) || a.includes(want)));
  return { correct, correctAnswer: q.answer, explanation: q.explanation, source: q.source };
}

/** Lernkarten: Frage/Antwort-Paare direkt, sonst „Was bedeutet …?“ aus Sätzen mit Fachbegriff */
export function cardsFromChunks(chunks: KnowledgeChunk[], limit = 60): KnowledgeCard[] {
  const out: KnowledgeCard[] = [];
  const seen = new Set<string>();
  const push = (front: string, back: string, category: string) => {
    const k = fold(front);
    if (seen.has(k) || out.length >= limit) return;
    seen.add(k);
    out.push({ front: front.slice(0, 300), back: back.slice(0, 600), category: category.slice(0, 60) || 'Wissen' });
  };
  for (const c of chunks) {
    const cat = c.heading ?? c.source.replace(/\.[^.]+$/, '');
    const qa = [...c.text.matchAll(/frage\s*:\s*(.+?)\n\s*antwort\s*:\s*(.+?)(?=\n\s*frage\s*:|$)/gis)];
    for (const m of qa) push(m[1].trim(), m[2].trim().replace(/\s+/g, ' '), cat);
    if (qa.length) continue;
    for (const s of sentences(c.text)) {
      const term = termIn(s);
      if (term) push(`Was bedeutet „${term}“?`, s, cat);
    }
  }
  return out;
}
