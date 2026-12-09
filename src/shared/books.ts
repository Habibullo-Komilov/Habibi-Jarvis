// 0.88 „Meine Bücher“ (Wunsch des Inhabers „Jarvis Knowledge Memory“; Ideen aus luumlabs/aula und neuronection/study-assistant – eigener Code,
// nichts geladen): Bücher (PDF) werden mit der Windows-eigenen Texterkennung Seite für Seite gelesen und nur auf diesem Laptop durchsuchbar gemacht.
// Antworten kommen nur aus den gefundenen Stellen, immer mit Buch und Seite. Reine Logik (testbar).
import { hasDosing } from './learn';

export interface BookPage {
  /** Seite im PDF (ab 1) */
  n: number;
  text: string;
}
export type BookStatus = 'reading' | 'paused' | 'ready';
export interface BookMeta {
  id: string;
  title: string;
  /** Pfad der Original-Datei (wird nie verändert) */
  file: string;
  pages: number;
  /** bis zu dieser Seite gelesen */
  done: number;
  addedAt: number;
  status: BookStatus;
  /** Seiten ohne erkannten Text (Bilder, leere Seiten) */
  empty?: number;
}
export interface BookLibrary {
  books: BookMeta[];
  /** Antworten mit der Online-KI (schickt nur die gefundenen Stellen) – Standard aus */
  online: boolean;
}
export interface Passage {
  bookId: string;
  title: string;
  page: number;
  text: string;
}
export interface BookHit extends Passage {
  score: number;
  snippet: string;
}

// ---------- Text aufbereiten ----------
/** Trennstriche am Zeilenende zusammenfügen, Leerraum glätten */
export function cleanPageText(t: string): string {
  return t
    .replace(/\r/g, '')
    .replace(/(\p{L})[-­]\n(\p{Ll})/gu, '$1$2')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Seite → Abschnitte von höchstens `max` Zeichen (an Zeilengrenzen); kurze Reste hängen am letzten Abschnitt */
export function pagePassages(text: string, max = 900): string[] {
  const out: string[] = [];
  let cur = '';
  for (const raw of text.split('\n')) {
    const l = raw.trim();
    if (!l) continue;
    if (cur && cur.length + 1 + l.length > max && cur.length >= 200) {
      out.push(cur);
      cur = l;
    } else cur = cur ? `${cur} ${l}` : l;
  }
  if (cur.length >= 200 || !out.length) {
    if (cur.trim().length >= 15) out.push(cur);
  } else out[out.length - 1] += ` ${cur}`;
  return out;
}

/** „Pflege_heute-7.Auflage.pdf“ → „Pflege heute 7. Auflage“ */
export function titleFromFile(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? name;
  const t = base
    .replace(/\.pdf$/i, '')
    .replace(/[_]+/g, ' ')
    .replace(/\.(?=\p{L})/gu, '. ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
  return t || 'Mein Buch';
}

// ---------- Wörter vergleichbar machen (leichte deutsche Stammformen, nach Savoy) ----------
const STOP = new Set(
  'der die das den dem des und oder ein eine einer eines einem einen ist sind war waren wird werden wurde wurden zu zum zur im in am an auf aus bei mit von vom für über unter nach vor durch bis als auch nicht nur noch schon sehr so wie was wer wo wann warum welche welcher welches sich sie er es ich du wir ihr man kann können soll sollen muss müssen hat haben habe hatte dass daß ob aber denn doch da dann wenn weil um mehr sowie bzw etc mir mich dir dich mein meine meinem meinen meiner bitte jarvis'.split(
    ' '
  )
);
const umlaut = (w: string) => w.replace(/ß/g, 'ss').replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u');
const S_END = 'bdfghklmnrt';
const ST_END = 'bdfghklmnt';

export function stem(word: string): string {
  let s = umlaut(word.toLowerCase());
  const n1 = s.length;
  if (n1 > 5 && s.endsWith('ern')) s = s.slice(0, -3);
  else if (n1 > 4 && /(?:em|en|er|es)$/.test(s)) s = s.slice(0, -2);
  else if (n1 > 3 && s.endsWith('e')) s = s.slice(0, -1);
  else if (n1 > 3 && s.endsWith('s') && S_END.includes(s[n1 - 2])) s = s.slice(0, -1);
  const n2 = s.length;
  if (n2 > 5 && s.endsWith('est')) s = s.slice(0, -3);
  else if (n2 > 4 && /(?:er|en)$/.test(s)) s = s.slice(0, -2);
  else if (n2 > 4 && s.endsWith('st') && ST_END.includes(s[n2 - 3])) s = s.slice(0, -2);
  return s;
}

export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\d]+/gu) ?? []).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
}

// ---------- Pflege-Konzepte als Suchhilfe (verwandte Begriffe finden – der Inhalt kommt immer aus den Büchern) ----------
export const CONCEPTS: { name: string; terms: string[] }[] = [
  { name: 'Bobath-Konzept', terms: ['Bobath'] },
  { name: 'Kinästhetik', terms: ['Kinästhetik', 'Kinaesthetics'] },
  { name: 'Basale Stimulation', terms: ['Basale Stimulation', 'Fröhlich'] },
  { name: 'Validation', terms: ['Validation', 'Feil', 'Integrative Validation'] },
  { name: 'ATL', terms: ['ATL', 'Aktivitäten des täglichen Lebens', 'Juchli', 'Roper'] },
  { name: 'ABEDL', terms: ['ABEDL', 'AEDL', 'Krohwinkel'] },
  { name: 'Pflegeprozess', terms: ['Pflegeprozess', 'Fiechter', 'Meier', 'Pflegeplanung'] },
  { name: 'Expertenstandards', terms: ['Expertenstandard', 'DNQP'] },
  { name: 'Strukturmodell und SIS', terms: ['SIS', 'Strukturierte Informationssammlung', 'Strukturmodell'] },
  { name: 'Biografiearbeit', terms: ['Biografiearbeit', 'Biographiearbeit', 'Biografie'] },
  { name: 'Prophylaxen', terms: ['Prophylaxe', 'Dekubitusprophylaxe', 'Sturzprophylaxe', 'Pneumonieprophylaxe', 'Thromboseprophylaxe', 'Kontrakturenprophylaxe', 'Obstipationsprophylaxe'] },
  { name: 'Dekubitus', terms: ['Dekubitus', 'Druckgeschwür', 'Druckulkus'] }
];
const CONCEPT_STEMS = CONCEPTS.map((c) => ({ ...c, stems: c.terms.map((t) => tokens(t).join(' ')) }));

/** Begriffe aus der Frage um verwandte Begriffe erweitern („ABEDL“ → auch „Krohwinkel“) */
export function expandQuery(q: string): string[] {
  const base = tokens(q);
  const joined = ` ${base.join(' ')} `;
  const extra: string[] = [];
  for (const c of CONCEPT_STEMS) if (c.stems.some((s) => s && joined.includes(` ${s} `))) for (const s of c.stems) extra.push(...s.split(' '));
  return [...new Set([...base, ...extra])];
}

/** Nennt die Frage ein Pflege-Konzept aus der Liste? (dann zuerst in den Büchern suchen) */
export function mentionsConcept(q: string): boolean {
  const joined = ` ${tokens(q).join(' ')} `;
  return CONCEPT_STEMS.some((c) => c.stems.some((s) => s && joined.includes(` ${s} `)));
}

// ---------- Suche (BM25) ----------
export interface BookIndex {
  passages: Passage[];
  post: Map<string, [number, number][]>;
  lens: number[];
  avg: number;
}

export function buildIndex(passages: Passage[]): BookIndex {
  const post = new Map<string, [number, number][]>();
  const lens: number[] = [];
  passages.forEach((p, i) => {
    const tf = new Map<string, number>();
    const ts = tokens(p.text);
    lens.push(ts.length);
    for (const t of ts) tf.set(t, (tf.get(t) ?? 0) + 1);
    for (const [t, c] of tf) {
      let l = post.get(t);
      if (!l) post.set(t, (l = []));
      l.push([i, c]);
    }
  });
  const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 1;
  return { passages, post, lens, avg: avg || 1 };
}

/** Ausschnitt rund um den ersten Treffer (für die Anzeige) */
export function snippet(text: string, terms: string[], len = 240): string {
  const words = text.split(/\s+/);
  let at = words.findIndex((w) => {
    const t = tokens(w)[0];
    return !!t && terms.includes(t);
  });
  if (at < 0) at = 0;
  let start = Math.max(0, at - 12);
  let out = words.slice(start, start + 60).join(' ');
  while (out.length > len && start < at) {
    start++;
    out = words.slice(start, start + 60).join(' ');
  }
  out = out.slice(0, len);
  return `${start > 0 ? '… ' : ''}${out}${start + 60 < words.length || out.length >= len ? ' …' : ''}`;
}

export function searchIndex(idx: BookIndex, query: string | string[], limit = 6): BookHit[] {
  const terms = Array.isArray(query) ? query : expandQuery(query);
  if (!terms.length || !idx.passages.length) return [];
  const N = idx.passages.length;
  const k1 = 1.2;
  const b = 0.75;
  // zusammengesetzte Wörter: „Dekubitus“ findet auch „Dekubitusprophylaxe“, „Prophylaxe“ auch „Sturzprophylaxe“ (etwas schwächer gewichtet)
  const weight = new Map<string, number>();
  const baseOf = new Map<string, string>();
  for (const t of new Set(terms)) {
    weight.set(t, 1);
    baseOf.set(t, t);
  }
  for (const t of new Set(terms)) {
    if (t.length < 5) continue;
    let n = 0;
    for (const k of idx.post.keys()) {
      if (!weight.has(k) && k.length <= t.length + 20 && (k.startsWith(t) || k.endsWith(t))) {
        weight.set(k, 0.6);
        baseOf.set(k, t);
        if (++n >= 30) break;
      }
    }
  }
  const score = new Map<number, number>();
  const hitBases = new Map<number, Set<string>>();
  for (const [t, w] of weight) {
    const l = idx.post.get(t);
    if (!l) continue;
    const idf = Math.log(1 + (N - l.length + 0.5) / (l.length + 0.5));
    for (const [i, tf] of l) {
      const s = (w * idf * tf * (k1 + 1)) / (tf + k1 * (1 - b + (b * idx.lens[i]) / idx.avg));
      score.set(i, (score.get(i) ?? 0) + s);
      const set = hitBases.get(i) ?? new Set<string>();
      set.add(baseOf.get(t) ?? t);
      hitBases.set(i, set);
    }
  }
  // Abschnitte, die mehrere Suchwörter enthalten, nach vorn
  const ranked = [...score.entries()].map(([i, s]) => [i, s * (1 + 0.3 * ((hitBases.get(i)?.size ?? 1) - 1))] as const).sort((a, z) => z[1] - a[1]);
  const out: BookHit[] = [];
  const seen = new Set<string>();
  for (const [i, s] of ranked) {
    const p = idx.passages[i];
    const key = `${p.bookId}:${p.page}`;
    if (seen.has(key)) continue; // pro Seite nur ein Treffer
    seen.add(key);
    out.push({ ...p, score: Math.round(s * 100) / 100, snippet: snippet(p.text, [...weight.keys()]) });
    if (out.length >= limit) break;
  }
  return out;
}

// ---------- Befehle ----------
export type BookCommand =
  | { kind: 'add' }
  | { kind: 'open' }
  | { kind: 'ask'; question: string; query: string; soft?: boolean }
  | { kind: 'learn'; learn: 'quiz' | 'exam' | 'cards'; topic: string };

const strip = (text: string) =>
  text
    .trim()
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/^bitte\s+/i, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

const BOOK = String.raw`(?:mein(?:em|en|er)?|dem|den|diesem|unser(?:em|en)?)\s+(?:[\p{L}-]+\s+)?(?:(?:pflege|fach|lehr|schul)?buch|(?:pflege|fach|lehr|schul)?büchern|unterlagen)`;
const NUM: Record<string, number> = { drei: 3, fünf: 5, sechs: 6, acht: 8, zehn: 10, zwanzig: 20 };

/** Frage ohne Rahmen („Was steht in meinem Buch über …“) → Suchbegriffe */
export function searchQuery(q: string): string {
  return strip(q)
    .replace(new RegExp(String.raw`\b(?:laut|nach|in|aus|mit)\s+` + BOOK, 'giu'), ' ')
    .replace(/^(?:was\s+(?:steht|sagt|schreibt|weißt du)|such(?:e)?|finde?|zeig(?:e)?\s+mir|erklär(?:e)?\s+(?:mir)?|was\s+ist|was\s+sind|wie\s+funktioniert|was\s+bedeutet)\b/i, ' ')
    .replace(/(?<![\p{L}])(?:über|zum thema|zu[mr]?|nach|bitte|eigentlich|genau)(?![\p{L}])/giu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** „Unterschied zwischen Bobath und Kinästhetik“ → ['Bobath', 'Kinästhetik'] */
export function compareTerms(q: string): [string, string] | null {
  const t = strip(q).replace(new RegExp(String.raw`\s+(?:laut|nach|in|aus)\s+` + BOOK + '.*$', 'iu'), '');
  const m =
    t.match(/unterschied(?:e)?\s+(?:gibt es\s+)?zwischen\s+(?:dem\s+|der\s+|den\s+)?(.{2,60}?)\s+und\s+(?:dem\s+|der\s+|den\s+)?(.{2,60})$/i) ??
    t.match(/^vergleich(?:e)?\s+(?:mir\s+)?(?:das\s+|die\s+|den\s+)?(.{2,60}?)\s+(?:und|mit)\s+(?:dem\s+|der\s+|den\s+)?(.{2,60})$/i);
  return m ? [m[1].trim(), m[2].trim()] : null;
}

export function parseBookCommand(text: string): BookCommand | null {
  const t = strip(text);
  if (/^(?:lern(?:e)?|lies|lese|nimm)\s+(?:mein(?:en)?|das|ein|dieses|ein neues|mein neues)\s+(?:[\p{L}-]+\s+)?(?:pflege|fach|lehr|schul)?buch(?:\s+(?:ein|auf))?$/iu.test(t)) return { kind: 'add' };
  if (/^(?:neues\s+)?buch\s+(?:hinzufügen|einlesen|lernen|aufnehmen)$|^füge?\s+(?:ein(?:\s+neues)?\s+)?buch\s+hinzu$/i.test(t)) return { kind: 'add' };
  if (/^(?:zeig(?:e)?\s+(?:mir\s+)?|öffne\s+)?(?:meine\s+)?(?:bücher|bücherregal)$|^meine bücher$/i.test(t)) return { kind: 'open' };
  // Lernen aus dem Buch
  let m = t.match(
    new RegExp(
      String.raw`^(?:frag|prüf|teste?|quiz+e?)\s+mich\s+(?:bitte\s+)?(?:ab\s+)?(?:(\d{1,2}|drei|fünf|sechs|acht|zehn|zwanzig)\s+)?(?:(?:prüfungs|quiz|übungs)?fragen\s+)?(?:zu[mr]?|über)\s+(.{2,60}?)\s+aus\s+` + BOOK + '$',
      'iu'
    )
  );
  if (m) {
    const n = m[1] ? (/^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1].toLowerCase()] ?? 5) : 5;
    return { kind: 'learn', learn: n >= 8 ? 'exam' : 'quiz', topic: m[2].trim() };
  }
  m = t.match(new RegExp(String.raw`^(?:(?:mach|erstell|gib)e?\s+(?:mir\s+)?)?(?:ein\s+)?(quiz|karteikarten|probeprüfung)\s+(?:zu[mr]?|über)\s+(.{2,60}?)\s+aus\s+` + BOOK + '$', 'iu'));
  if (m) return { kind: 'learn', learn: /karte/i.test(m[1]) ? 'cards' : /prüfung/i.test(m[1]) ? 'exam' : 'quiz', topic: m[2].trim() };
  // Fragen an die Bücher
  // 0.89.1: „Öffne mein Pflegebuch und erkläre mir das Thema Dekubitus“
  m = t.match(new RegExp(String.raw`^(?:öffne|nimm|schau in)\s+` + BOOK + String.raw`\s+und\s+(.{3,200})$`, 'iu'));
  if (m && tokens(searchQuery(m[1])).length) return { kind: 'ask', question: m[1], query: searchQuery(m[1]) };
  m = t.match(new RegExp(String.raw`^(?:such(?:e)?|finde?)\s+(?:in\s+)?` + BOOK + String.raw`\s+(?:nach\s+)?(.{2,120})$`, 'iu'));
  if (m) return { kind: 'ask', question: t, query: searchQuery(m[1]) };
  if (new RegExp(String.raw`\b(?:laut|nach|in|aus)\s+` + BOOK + String.raw`\b`, 'iu').test(t) && tokens(searchQuery(t)).length) return { kind: 'ask', question: t, query: searchQuery(t) };
  // Pflege-Konzept als Frage ohne Buch-Wort → zuerst in den Büchern (nur wenn Bücher da sind – entscheidet die Oberfläche)
  if (/^(?:was|wie|welche|warum|wozu|erklär|unterschied|vergleich|nenn)/i.test(t) && mentionsConcept(t)) return { kind: 'ask', question: t, query: searchQuery(t), soft: true };
  return null;
}

// ---------- Antwort aus den Büchern ----------
export const BOOK_SYSTEM =
  'Du beantwortest Fragen einer Pflege-Auszubildenden NUR mit den nummerierten Auszügen aus ihren eigenen Büchern. ' +
  'Schreibe auf Deutsch, einfach und fachlich genau, höchstens 180 Wörter, ohne Einleitung. Setze hinter jede Aussage die Nummer des Auszugs in eckigen Klammern, z. B. [2]. ' +
  'Steht die Antwort nicht in den Auszügen, schreibe nur: NICHT GEFUNDEN. Erfinde nichts dazu. ' +
  'Nenne keine Dosierungen als Anweisung – dafür gilt die ärztliche Anordnung.';
/** 0.89.1: nur bei Vergleichsfragen dazu (sonst kommentiert die kleine KI „keine Unterschiede genannt“) */
export const BOOK_COMPARE = ' Es ist ein Vergleich gefragt: nenne die Unterschiede; eine Gemeinsamkeit nur, wenn sie ausdrücklich in den Auszügen steht.';

/** Auszüge knapp halten (kleine Offline-KI hat ein kleines Kontextfenster) */
export function bookUserText(question: string, hits: Passage[], maxEach = 650): string {
  return (
    `Frage: ${question}\n\nAuszüge:\n` +
    hits.map((h, i) => `[${i + 1}] „${h.title}“, Seite ${h.page}: ${h.text.slice(0, maxEach)}`).join('\n\n') +
    '\n\nAntworte jetzt – nur aus diesen Auszügen, mit den Nummern in eckigen Klammern.'
  );
}

export function parseBookAnswer(raw: string, count: number): { text: string; cited: number[]; notFound: boolean } {
  const text = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/‑/g, '-')
    .replace(/\*\*/g, '')
    .trim();
  if (!text || /^NICHT GEFUNDEN\.?$/i.test(text) || (/NICHT GEFUNDEN/.test(text) && text.length < 60)) return { text: '', cited: [], notFound: true };
  const cited = [...new Set([...text.matchAll(/\[(\d{1,2})(?:\s*[,;]\s*(\d{1,2}))*\]/g)].flatMap((m) => m[0].match(/\d{1,2}/g)!.map(Number)))].filter((n) => n >= 1 && n <= count);
  return { text: text.replace(/NICHT GEFUNDEN\.?/g, '').trim(), cited, notFound: false };
}

/** Zum Vorlesen: ohne [Nummern], Klammern und Aufzählungszeichen, höchstens zwei Sätze */
export function spokenBookAnswer(text: string): string {
  const s = text
    .replace(/\s*\[\d{1,2}(?:\s*[,;]\s*\d{1,2})*\]/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/^[-•*]\s*/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
  const sentences = s.match(/[^.!?]+[.!?]+/g) ?? [s];
  return sentences
    .slice(0, 2)
    .map((x) => x.trim())
    .join(' ');
}

/** „Fundstellen: „Pflege heute“ S. 214, 230 · „Altenpflege“ S. 12“ */
export function sourcesLine(hits: Pick<Passage, 'title' | 'page'>[]): string {
  const by = new Map<string, number[]>();
  for (const h of hits) {
    const l = by.get(h.title) ?? [];
    if (!l.includes(h.page)) l.push(h.page);
    by.set(h.title, l);
  }
  return `Fundstellen: ${[...by.entries()].map(([t, p]) => `„${t}“ S. ${p.sort((a, b) => a - b).join(', ')}`).join(' · ')}`;
}

/** Lerngrundlage für Quiz/Karteikarten aus den Büchern – ohne Zeilen mit Dosierungen */
export function bookGrounding(hits: Passage[], max = 2400): { text: string; source: string } {
  const per = Math.floor(max / Math.max(1, hits.length));
  const text = hits
    .map((h) => `### „${h.title}“, Seite ${h.page}\n${h.text.split(/(?<=[.!?])\s+/).filter((l) => !hasDosing(l)).join(' ').slice(0, per)}`)
    .join('\n\n');
  const titles = [...new Set(hits.map((h) => h.title))];
  const pages = [...new Set(hits.map((h) => h.page))].sort((a, b) => a - b);
  return { text, source: `Quelle: ${titles.length === 1 ? `dein Buch „${titles[0]}“` : `deine Bücher ${titles.map((t) => `„${t}“`).join(', ')}`} – Seiten ${pages.slice(0, 8).join(', ')}` };
}

// ---------- gespeicherte Daten prüfen ----------
export function cleanLibrary(raw: unknown): BookLibrary {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const books = (Array.isArray(r.books) ? r.books : [])
    .map((b) => (b && typeof b === 'object' ? (b as Record<string, unknown>) : null))
    .filter((b): b is Record<string, unknown> => !!b && typeof b.id === 'string' && /^[a-f0-9]{8,32}$/.test(b.id) && typeof b.file === 'string')
    .map((b) => ({
      id: String(b.id),
      title: String(b.title ?? 'Mein Buch').replace(/[\u0000-\u001F]/g, '').slice(0, 80) || 'Mein Buch',
      file: String(b.file),
      pages: Math.max(0, Math.floor(Number(b.pages) || 0)),
      done: Math.max(0, Math.floor(Number(b.done) || 0)),
      addedAt: Number(b.addedAt) || 0,
      status: (b.status === 'ready' ? 'ready' : 'paused') as BookStatus, // „reading“ nach Neustart → pausiert
      ...(Number(b.empty) > 0 ? { empty: Math.floor(Number(b.empty)) } : {})
    }))
    .slice(0, 50);
  return { books, online: r.online === true };
}

export function booksSummary(lib: BookLibrary): string {
  const ready = lib.books.filter((b) => b.status === 'ready');
  if (!lib.books.length) return 'Noch kein Buch. Sag „Lerne mein Pflegebuch“ und wähle die PDF-Datei aus.';
  return `${ready.length} von ${lib.books.length} ${lib.books.length === 1 ? 'Buch' : 'Büchern'} fertig gelesen, zusammen ${lib.books.reduce((a, b) => a + b.done, 0)} Seiten.`;
}
