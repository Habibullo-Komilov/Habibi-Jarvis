// 0.85 (FAHRPLAN q, Ideen aus ZEHEN – eigener Code): besser hören.
// q1: Wortliste (offene Programme, Jarvis-Funktionen, Listen; Kontakt-Vornamen NUR offline) als Hinweis für die Erkennung,
//     dazu eine vorsichtige Korrektur von Programmnamen nach „Öffne …“ (Kölner Phonetik + Tippfehler-Abstand).
// q2: Rückfrage, wenn ein Befehl unsicher verstanden wurde (zweite Erkennung oder „Hast du … gesagt?“).
// Gemessen 06.12. (whisper small, Piper-Stimmen): mit Wortliste „Öffne X-Kill“ → „Öffne Excel“, „Einkaufsschliste“ → „Einkaufsliste“;
// bei Stille/Rauschen tauchten die Wörter der Liste nicht auf. Reine Logik (testbar).
import { GROQ_PROMPT } from './sttcheck';

/** Jarvis-Wörter, die die Erkennung sonst gern falsch schreibt */
export const FEATURE_WORDS = ['Einkaufsliste', 'Aufgabenliste', 'Lernplan', 'Karteikarten', 'Sicherheits-Check', 'Betrugs-Check', 'Business-Design', 'Technik-Lexikon'];

export interface Vocab {
  /** Programme (offene zuerst) */
  apps: string[];
  /** Vornamen aus den Kontakten – gehen NUR an die Offline-Erkennung */
  names: string[];
}

export const cleanWord = (w: string) =>
  w
    .replace(/[^\p{L}\p{N} .-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 30);

const uniq = (l: string[]) => {
  const seen = new Set<string>();
  return l.map(cleanWord).filter((w) => w.length >= 2 && !seen.has(w.toLowerCase()) && (seen.add(w.toLowerCase()), true));
};

/** Wörter an eine Liste hängen, bis die Länge erreicht ist */
function fill(start: string, words: string[], max: number): string {
  let out = start;
  for (const w of words) {
    const next = out.endsWith('.') && out === start ? `${out} ${w}` : `${out}, ${w}`;
    if (next.length + 1 > max) break;
    out = next;
  }
  return out === start ? start : out + '.';
}

/** Hinweis-Texte: offline mit Vornamen, online (Groq) ohne persönliche Namen */
export function buildSttPrompts(v: Vocab): { whisper: string; groq: string } {
  const apps = uniq(v.apps).slice(0, 12);
  const names = uniq(v.names).slice(0, 8);
  return {
    whisper: fill('Hallo Jarvis.', uniq([...apps, ...FEATURE_WORDS, ...names]), 230),
    groq: fill(GROQ_PROMPT, uniq([...apps, ...FEATURE_WORDS]), 420)
  };
}

/** Kölner Phonetik – deutsche Wörter, die gleich klingen, bekommen denselben Code („Wert“ = „Word“ = 372) */
export function colognePhonetic(word: string): string {
  const w = word
    .toUpperCase()
    .replace(/Ä/g, 'A')
    .replace(/Ö/g, 'O')
    .replace(/Ü/g, 'U')
    .replace(/ß/g, 'S')
    .replace(/[^A-Z]/g, '');
  let code = '';
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    const prev = w[i - 1] ?? '';
    const next = w[i + 1] ?? '';
    let d = '';
    if ('AEIJOUY'.includes(c)) d = '0';
    else if (c === 'H') d = '';
    else if (c === 'B') d = '1';
    else if (c === 'P') d = next === 'H' ? '3' : '1';
    else if (c === 'D' || c === 'T') d = 'CSZ'.includes(next) && next ? '8' : '2';
    else if ('FVW'.includes(c)) d = '3';
    else if ('GKQ'.includes(c)) d = '4';
    else if (c === 'C') {
      if (i === 0) d = 'AHKLOQRUX'.includes(next) && next ? '4' : '8';
      else d = 'AHKOQUX'.includes(next) && next && !'SZ'.includes(prev) ? '4' : '8';
    } else if (c === 'X') d = 'CKQ'.includes(prev) && prev ? '8' : '48';
    else if (c === 'L') d = '5';
    else if (c === 'M' || c === 'N') d = '6';
    else if (c === 'R') d = '7';
    else if (c === 'S' || c === 'Z') d = '8';
    code += d;
  }
  // doppelte Ziffern zusammenfassen, dann alle 0 außer am Anfang entfernen
  const collapsed = code.replace(/(\d)\1+/g, '$1');
  return collapsed.charAt(0) + collapsed.slice(1).replace(/0/g, '');
}

export function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (!m) return n;
  if (!n) return m;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const ratio = (a: string, b: string) => 1 - levenshtein(a, b) / Math.max(a.length, b.length, 1);

/** Passt das gehörte Wort zu einem Programmnamen? (gleicher Klang oder fast gleich geschrieben) */
export function matchApp(heard: string, apps: string[]): string | null {
  const h = flat(heard);
  if (h.length < 3) return null;
  let best: { app: string; r: number } | null = null;
  for (const a of apps) {
    const f = flat(a);
    if (!f) continue;
    if (f === h) return a;
    const r = colognePhonetic(h) === colognePhonetic(f) ? 0.95 : ratio(h, f);
    if (r >= 0.6 && (!best || r > best.r)) best = { app: a, r };
  }
  return best?.app ?? null;
}

const VERB = /^(\s*(?:jarvis,?\s*)?)(öffne|starte|schließe|schliesse|wechsle zu|wechsel zu|geh zu|gehe zu)\s+([^\s.!?]+(?:\s[^\s.!?]+)?)\s*([.!?]*)\s*$/i;

/** „Öffne X-Kill“ → „Öffne Excel“ · „Büffne Wert“ → „Öffne Word“ – nur bei kurzen Befehlen, normale Sätze bleiben unverändert */
export function vocabFix(text: string, apps: string[]): string {
  if (!apps.length || text.length > 60) return text;
  const m = text.match(VERB);
  if (m) {
    if (apps.some((a) => flat(a) === flat(m[3]))) return text;
    const app = matchApp(m[3], apps);
    return app ? `${m[1]}${m[2]} ${app}${m[4] || '.'}` : text;
  }
  // verhörtes „Öffne“ (Büffne, Öffnet) – nur, wenn das zweite Wort eindeutig ein Programm ist
  const t = text.trim().replace(/[.!?]+$/, '').split(/\s+/);
  if (t.length === 2 && levenshtein(flat(t[0]), 'öffne') <= 2 && flat(t[0]).length >= 4) {
    const app = matchApp(t[1], apps);
    if (app && colognePhonetic(t[1]) === colognePhonetic(app)) return `Öffne ${app}.`;
  }
  return text;
}

// ---------- q2: Rückfrage bei unsicher verstandenen Befehlen ----------

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/^(?:hey\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[^\p{L}\p{N} ]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Sagen beide Erkennungen dasselbe? (kleine Unterschiede wie Satzzeichen oder ein Buchstabe zählen nicht) */
export function sameUtterance(a: string, b: string): boolean {
  const x = norm(a);
  const y = norm(b);
  if (!x || !y) return false;
  return x === y || ratio(x, y) >= 0.85;
}

export type DoubtStep = { kind: 'go'; text: string } | { kind: 'ask'; options: string[]; question: string };

const short = (s: string) => (s.length > 70 ? s.slice(0, 67) + '…' : s).replace(/[„“"]/g, '');

/** Nach der zweiten Erkennung: weitermachen oder nachfragen */
export function doubtStep(first: string, second: string | null): DoubtStep {
  if (second !== null && second.trim() && sameUtterance(first, second)) return { kind: 'go', text: first };
  if (second && second.trim())
    return { kind: 'ask', options: [first, second], question: `Ich bin nicht ganz sicher. Meintest du eins: „${short(first)}“, oder zwei: „${short(second)}“?` };
  return { kind: 'ask', options: [first], question: `Ich bin nicht ganz sicher. Hast du gesagt: „${short(first)}“? Sag Ja oder Nein.` };
}

/** Antwort auf die Rückfrage: Index der gewählten Möglichkeit, „cancel“ oder null (etwas anderes gesagt) */
export function parseChoice(text: string, count: number): number | 'cancel' | null {
  const t = text
    .toLowerCase()
    .replace(/^(?:hey\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[.,!?]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^(?:nein|nee|ne|nö|neun|keins|keine davon|weder noch|abbrechen|stopp?|falsch|nichts)$/.test(t)) return 'cancel';
  if (/^(?:ja|jawohl|genau|richtig|stimmt|ja genau|ja bitte|korrekt|ok|okay)$/.test(t)) return 0;
  if (/^(?:(?:die |das |der |nummer )?(?:eins|erste|erstes|ersten|1)|a)$/.test(t)) return 0;
  if (count >= 2 && /^(?:(?:die |das |der |nummer )?(?:zwei|zweite|zweites|zweiten|2)|b)$/.test(t)) return 1;
  return null;
}

/**
 * Wartet Jarvis auf eine kurze Antwort („Ja“, „Nein“, „eins“, „zwei“), schreibt die Erkennung bei sehr kurzen Aufnahmen
 * manchmal Ziffern: „Nein“ → „9“, „zwei“ → „2“ (gemessen 06.12. mit whisper small und kurzem Audio-Fenster).
 */
export function answerDigits(text: string): string {
  const m = text.trim().match(/^([129]|neun)[.!?]?$/i);
  if (!m) return text;
  return ({ '1': 'Eins.', '2': 'Zwei.', '9': 'Nein.', neun: 'Nein.' } as Record<string, string>)[m[1].toLowerCase()];
}

/** Ist die Erkennung unsicher? whisper: eigene Sicherheit; Groq: Wahrscheinlichkeiten der Abschnitte (Werte laut OpenAI-Doku: < –1 gilt als gescheitert) */
export function isDoubtful(r: { engine?: string; confidence: number; avgLogprob?: number; noSpeech?: number }): boolean {
  if (r.engine === 'whisper') return r.confidence >= 0 && r.confidence < 0.6;
  if (typeof r.avgLogprob === 'number' && r.avgLogprob < -0.6) return true;
  if (typeof r.noSpeech === 'number' && r.noSpeech > 0.5) return true;
  return false;
}
