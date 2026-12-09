// 0.53: Lernen für die Pflegeausbildung (PFK) – Quiz, Karteikarten, Fallbeispiele, Pflegeplanung, Prüfungsmodus, Lernstand.
// Reine Logik (testbar). Die KI-Anfragen macht main/engines/learn.ts, die Oberfläche LearningPanel.tsx.
// Regeln: keine Dosierungen, keine echten Patientendaten, Hinweis auf Lehrbuch/Praxisanleitung.

export type LearnKind = 'quiz' | 'cards' | 'review' | 'case' | 'plan' | 'exam' | 'suggest';
export interface LearnCommand {
  kind: LearnKind;
  topic: string;
}

export interface QuizItem {
  topic: string;
  q: string;
  options: string[];
  correct: number;
  why: string;
}
export interface FlashCard {
  front: string;
  back: string;
}
export interface SavedCard extends FlashCard {
  id: string;
  topic: string;
  /** Lernkartei-Fach 1–5 (1 = oft wiederholen) */
  box: number;
  /** fällig ab (JJJJ-MM-TT) */
  due: string;
}
export interface CaseStudy {
  story: string;
  questions: string[];
}
export interface Feedback {
  items: { label: string; verdict: string; text: string }[];
  got: number;
  of: number;
  tip: string;
}
export interface TopicStat {
  right: number;
  wrong: number;
  last: string;
}
export interface LearnStats {
  topics: Record<string, TopicStat>;
  cards: SavedCard[];
}

export const EMPTY_STATS: LearnStats = { topics: {}, cards: [] };

/** Typische Themen der generalistischen Pflegeausbildung (für Prüfungsmodus und Vorschläge) */
export const PFK_TOPICS = [
  'Pflegeprozess',
  'Dekubitusprophylaxe',
  'Sturzprophylaxe',
  'Pneumonieprophylaxe',
  'Thromboseprophylaxe',
  'Kontrakturenprophylaxe',
  'Hygiene',
  'Vitalzeichen',
  'Diabetes mellitus',
  'Herzinsuffizienz',
  'Schlaganfall',
  'Demenz',
  'Wundversorgung',
  'Schmerzmanagement',
  'Ernährung',
  'Ausscheidung',
  'Kommunikation',
  'Palliativpflege',
  'Erste Hilfe',
  'Medikamentenmanagement',
  // 0.77: Lernwissen aus dem Auftrag (mit Quelle aus dem Offline-Lexikon)
  'Applikationsarten',
  'Nebenwirkungen',
  'Asthma bronchiale',
  'COPD',
  'Arterielle Hypertonie'
];

/** Schritte des Pflegeprozesses (Sechs-Schritte-Modell, wie in der Ausbildung üblich) */
export const PLAN_STEPS = [
  { title: 'Informationssammlung', hint: 'Was weißt du über die Person? Beobachtungen, Gespräch, Biografie, Pflegeanamnese.' },
  { title: 'Pflegeprobleme und Ressourcen', hint: 'Welche Probleme hat die Person – und was kann sie noch selbst?' },
  { title: 'Pflegeziele', hint: 'Was soll erreicht werden? Konkret, messbar, realistisch, mit Zeitpunkt.' },
  { title: 'Pflegemaßnahmen planen', hint: 'Was wird wann, wie oft und von wem getan?' },
  { title: 'Durchführung', hint: 'Worauf achtest du bei der Durchführung, was dokumentierst du?' },
  { title: 'Evaluation', hint: 'Woran erkennst du, ob die Ziele erreicht sind? Was passt du an?' }
];

const SAFETY =
  ' Keine Dosierungen oder Medikamentenmengen – bei Medikamenten immer auf Arztanordnung und Stationsstandard verweisen.' +
  ' Nur ausgedachte Personen, höchstens mit Initial (z. B. „Frau K., 78 Jahre“). Deutsch, einfache Sprache, Fachbegriff kurz erklären.' +
  ' Richte dich nach aktuellem Lehrbuchwissen der Pflege; freiheitsentziehende Maßnahmen (z. B. Bettgitter, Fixierung) nie als empfohlene Lösung, starre Zeitschemata nur mit Hinweis auf individuelle Planung.';

export const QUIZ_PROMPT = (n: number, topics?: string[]) =>
  `Du bist Lernbegleiter für die generalistische Pflegeausbildung (Pflegefachfrau/Pflegefachmann) in Deutschland. Erstelle genau ${n} Multiple-Choice-Fragen.` +
  ' Antworte NUR in diesem Format, für jede Frage:\nTHEMA: kurzes Thema\nFRAGE: …\nA: …\nB: …\nC: …\nD: …\nRICHTIG: Buchstabe\nWARUM: ein bis zwei Sätze Erklärung\n' +
  'Genau eine Antwort ist richtig. Die falschen Antworten sind plausibel (typische Irrtümer), nie albern.' +
  (topics?.length ? ` THEMA muss genau eines dieser Themen sein: ${topics.join(', ')}. Verteile die Fragen auf diese Themen.` : '') +
  SAFETY;

export const CARDS_PROMPT = (n: number) =>
  `Du erstellst genau ${n} Karteikarten für die Pflegeausbildung. Antworte NUR in diesem Format, je Karte zwei Zeilen:\nVORNE: Frage oder Fachbegriff\nHINTEN: Antwort in höchstens zwei Sätzen (erst einfach, dann Fachbegriff)\n` +
  SAFETY;

export const CASE_PROMPT =
  'Du erfindest ein realistisches Fallbeispiel für die Pflegeausbildung. Antworte NUR in diesem Format:\n' +
  'FALL: 5 bis 8 Sätze (Situation, Erkrankungen, Beobachtungen, Ressourcen, soziale Lage)\nFRAGE: …\nFRAGE: …\nFRAGE: …\n' +
  'Genau drei Fragen, die Pflege-Denken prüfen (Beobachtung, Risiken, Maßnahmen, Kommunikation).' +
  SAFETY;

export const PLAN_CASE_PROMPT =
  'Du erfindest ein Fallbeispiel, an dem eine Auszubildende Pflegeplanung üben kann. Antworte NUR in diesem Format:\n' +
  'FALL: 6 bis 10 Sätze mit genug Informationen für eine Pflegeplanung (Diagnosen, Einschränkungen, Ressourcen, Wünsche, Risiken)\n' +
  SAFETY;

export const CASE_GRADE_PROMPT =
  'Du bist eine freundliche, fachlich genaue Praxisanleiterin in der Pflegeausbildung. Bewerte die Antworten der Auszubildenden zum Fallbeispiel.' +
  ' Antworte NUR in diesem Format:\nFRAGE 1: richtig|teilweise|falsch – kurze Begründung und was fehlt\nFRAGE 2: …\nFRAGE 3: …\n' +
  'PUNKTE: x von 3 (teilweise zählt halb)\nTIPP: ein Satz zum Weiterlernen' +
  SAFETY;

export const PLAN_GRADE_PROMPT =
  'Du bist eine freundliche, fachlich genaue Praxisanleiterin. Bewerte die Pflegeplanung der Auszubildenden Schritt für Schritt (Sechs-Schritte-Pflegeprozess).' +
  ' Pflegeziele sollen konkret, messbar, realistisch und terminiert sein; Maßnahmen klar (was, wann, wie oft, wer).' +
  ' Antworte NUR in diesem Format:\n' +
  PLAN_STEPS.map((s, i) => `SCHRITT ${i + 1}: gut|teilweise|fehlt – kurze Rückmeldung zu „${s.title}“`).join('\n') +
  '\nPUNKTE: x von 6 (teilweise zählt halb)\nTIPP: ein Satz zum Weiterlernen' +
  SAFETY;

// ---------- Sprachbefehle ----------
const stripJarvis = (text: string) =>
  text
    .trim()
    .replace(/^(hey|hallo|ok(ay)?|herr|ha)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();

/** Thema säubern: „das Thema Dekubitus“ → „Dekubitus“ */
export function normTopic(t: string): string {
  const s = t
    .trim()
    .replace(/^(?:(?:dem|das|den|die|der)\s+)?thema\s+/i, '')
    .replace(/^(?:dem|den|der|die|das|meinem|meiner|einem|einer)\s+/i, '')
    .replace(/[„“"]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

const TOPIC = String.raw`(?:\s+(?:zu[mr]?|über|im|in|zum thema|für)\s+(.{2,60}))?`;

/** „Frag mich ab zu Dekubitus“ · „Karteikarten zur Hygiene“ · „Gib mir ein Fallbeispiel“ · „Pflegeplanung üben“ · „Prüfungsmodus“ · „Was soll ich heute lernen?“ */
export function parseLearnCommand(text: string): LearnCommand | null {
  const t = stripJarvis(text).replace(/^bitte\s+/i, '');
  const topicOf = (m: RegExpMatchArray | null, i = 1) => normTopic((m?.[i] ?? '').replace(/\s+(?:ab|bitte)$/i, ''));
  if (/^(?:was soll(?:te)? ich (?:heute |jetzt )?lernen|(?:zeig\s+)?(?:mein(?:en)?\s+)?lernstand|wo bin ich (?:noch )?schwach|was sollte ich wiederholen)$/i.test(t))
    return { kind: 'suggest', topic: '' };
  if (/^(?:(?:lass uns|ich möchte|ich will)\s+)?(?:die\s+)?karteikarten\s+(?:wiederholen|üben|lernen)$|^(?:wiederhole|üb(?:e)?)\s+(?:meine\s+|die\s+)?karteikarten$/i.test(t))
    return { kind: 'review', topic: '' };
  let m = t.match(new RegExp(String.raw`^(?:(?:mach|erstell|gib|zeig)e?\s+(?:mir\s+)?(?:ein\s+paar\s+|ein\s+|neue\s+)?)?karteikarten` + TOPIC + '$', 'i'));
  if (m && m[1]) return { kind: 'cards', topic: topicOf(m) };
  // 0.89.1: „Frag mich heute zehn Prüfungsfragen zu Diabetes“ – ab 8 Fragen als Probeprüfung (10 Fragen)
  m = t.match(/^(?:frag|prüf|teste?)\s+mich\s+(?:bitte\s+)?(?:heute\s+)?(?:(\d{1,2}|drei|fünf|sechs|acht|zehn|zwanzig)\s+)?(?:prüfungs|quiz|übungs)?fragen\s+(?:zu[mr]?|über|im|in|aus)\s+(.{2,60})$/i);
  if (m) {
    const n = m[1] ? (/^\d+$/.test(m[1]) ? Number(m[1]) : ({ drei: 3, fünf: 5, sechs: 6, acht: 8, zehn: 10, zwanzig: 20 } as Record<string, number>)[m[1].toLowerCase()] ?? 5) : 5;
    return { kind: n >= 8 ? 'exam' : 'quiz', topic: topicOf(m, 2) };
  }
  m = t.match(new RegExp(String.raw`^(?:(?:frag|prüf|teste?|quiz+e?)\s+mich(?:\s+bitte)?(?:\s+ab)?|(?:(?:mach|starte?|gib)e?\s+(?:mir\s+|mit mir\s+)?)?(?:ein(?:en)?\s+)?(?:quiz|wissenstest|wissenscheck))` + TOPIC + String.raw`(?:\s+ab)?$`, 'i'));
  if (m) return { kind: 'quiz', topic: topicOf(m) };
  m = t.match(new RegExp(String.raw`^(?:(?:gib|mach|erstell|zeig|erfinde?)e?\s+(?:mir\s+)?)?(?:ein(?:en)?\s+)?(?:neues\s+)?fall(?:beispiel|studie)` + TOPIC + '$', 'i'));
  if (m) return { kind: 'case', topic: topicOf(m) };
  m = t.match(new RegExp(String.raw`^(?:(?:lass uns|ich möchte|ich will)\s+)?(?:eine\s+)?pflegeplanung(?:\s+(?:üben|schreiben|machen))?` + TOPIC + String.raw`(?:\s+üben)?$`, 'i'));
  if (m) return { kind: 'plan', topic: topicOf(m) };
  m = t.match(new RegExp(String.raw`^(?:(?:starte?|mach|beginne?)e?\s+(?:mit\s+)?(?:mir\s+)?)?(?:den\s+|die\s+|eine\s+)?(?:prüfungsmodus|probeprüfung|prüfungssimulation|prüfungsvorbereitung|prüfung üben)` + TOPIC + '$', 'i'));
  if (m) return { kind: 'exam', topic: topicOf(m) };
  return null;
}

/** Antwort per Stimme: „B“, „Antwort C“, „ich nehme die zweite“ → 0–3; sonst null */
export function parseAnswerLetter(text: string): number | null {
  const t = stripJarvis(text)
    .toLowerCase()
    .replace(/[.,!?:]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:ich (?:nehme|sage|glaube|denke|würde sagen)|antwort|die antwort ist|es ist|ich tippe auf)\s+/, '')
    .replace(/^(?:antwort|buchstabe)\s+/, '')
    .replace(/\s+(?:bitte|ist richtig|ist es)$/, '')
    .trim();
  const map: Record<string, number> = {
    a: 0, ah: 0, aa: 0, 'die erste': 0, erste: 0, eins: 0, '1': 0,
    b: 1, be: 1, bee: 1, beh: 1, 'die zweite': 1, zweite: 1, zwei: 1, '2': 1,
    c: 2, ce: 2, cee: 2, zeh: 2, tse: 2, ze: 2, 'die dritte': 2, dritte: 2, drei: 2, '3': 2,
    d: 3, de: 3, dee: 3, deh: 3, 'die vierte': 3, vierte: 3, vier: 3, '4': 3
  };
  return t in map ? map[t] : null;
}

/** Kurze Steuerwörter im Lern-Fenster (per Stimme) */
export type LearnVoice = 'next' | 'flip' | 'knew' | 'again' | 'repeat';
export function parseLearnVoice(text: string): LearnVoice | null {
  const t = stripJarvis(text).toLowerCase().replace(/[.,!?]/g, '').trim();
  if (/^(?:weiter|nächste(?: frage| karte)?|und weiter|next)$/.test(t)) return 'next';
  if (/^(?:umdrehen|dreh (?:sie |die karte )?um|zeig (?:mir )?die (?:antwort|rückseite)|auflösung|lösung)$/.test(t)) return 'flip';
  if (/^(?:wusste ich(?: nicht)?|nicht gewusst|gewusst|nochmal|noch ?mal|nochmal bitte)$/.test(t)) return /nicht|nochmal|noch ?mal/.test(t) ? 'again' : 'knew';
  if (/^(?:wiederhol(?:e|en)?(?: die frage| bitte)?|frage wiederholen|sag(?: es)? nochmal die frage)$/.test(t)) return 'repeat';
  return null;
}

// ---------- KI-Antworten lesen ----------
/** 0.53.1: KI schreibt oft den geschützten Bindestrich (U+2011) – für Vorlesen, Suchen und Dateien in „-“ umwandeln; weiches Trennzeichen weg */
export const fixHyphens = (s: string) => s.replace(/[\u2010\u2011\u2012]/g, '-').replace(/\u00AD/g, '');

const lineVal = (l: string, key: string) => {
  const m = l.match(new RegExp(String.raw`^[ \t]*\**${key}\**[ \t]*:[ \t]*(.*)$`, 'i'));
  return m ? m[1].replace(/\*\*/g, '').trim() : null;
};

/** Quiz-Antwort der KI → Fragen; Antwortmöglichkeiten werden gemischt (die KI setzt die richtige gern an Stelle A) */
export function parseQuiz(ai: string, fallbackTopic: string, rnd: () => number = Math.random): QuizItem[] {
  const lines = fixHyphens(ai).replace(/\r/g, '').split('\n');
  const out: QuizItem[] = [];
  let cur: { topic: string; q: string; opts: Record<string, string>; right: string; why: string } | null = null;
  let topic = fallbackTopic;
  const flush = () => {
    if (!cur) return;
    const letters = ['A', 'B', 'C', 'D'];
    const opts = letters.map((l) => cur!.opts[l]).filter(Boolean);
    const ri = letters.indexOf(cur.right);
    if (cur.q && opts.length === 4 && ri >= 0) {
      const order = [0, 1, 2, 3];
      for (let i = 3; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
      out.push({ topic: cur.topic, q: cur.q.slice(0, 300), options: order.map((i) => opts[i].slice(0, 200)), correct: order.indexOf(ri), why: cur.why.slice(0, 400) });
    }
    cur = null;
  };
  for (const l of lines) {
    const th = lineVal(l, 'THEMA');
    if (th !== null) {
      flush();
      topic = normTopic(th) || fallbackTopic;
      continue;
    }
    const q = lineVal(l, String.raw`(?:FRAGE(?:\s*\d+)?)`);
    if (q !== null) {
      flush();
      cur = { topic, q, opts: {}, right: '', why: '' };
      continue;
    }
    if (!cur) continue;
    const o = l.match(/^[ \t]*\**\(?([A-D])[).:]\**[ \t]*(.+)$/);
    if (o) {
      cur.opts[o[1].toUpperCase()] = o[2].replace(/\*\*/g, '').trim();
      continue;
    }
    const r = lineVal(l, 'RICHTIG');
    if (r !== null) {
      cur.right = (r.match(/[A-D]/i)?.[0] ?? '').toUpperCase();
      continue;
    }
    const w = lineVal(l, 'WARUM');
    if (w !== null) cur.why = w;
  }
  flush();
  return out.map((x) => ({ ...x, q: noDosing(x.q), why: noDosing(x.why), options: x.options.map(noDosing) }));
}

export function parseCards(ai: string): FlashCard[] {
  const out: FlashCard[] = [];
  let front = '';
  for (const l of fixHyphens(ai).replace(/\r/g, '').split('\n')) {
    // auch „VORNE: … | HINTEN: …“ in einer Zeile
    const both = l.match(/VORNE\**\s*:\s*(.+?)\s*\|\s*\**HINTEN\**\s*:\s*(.+)$/i);
    if (both) {
      out.push({ front: both[1].trim(), back: both[2].trim() });
      continue;
    }
    const f = lineVal(l, 'VORNE');
    if (f !== null) {
      front = f;
      continue;
    }
    const b = lineVal(l, 'HINTEN');
    if (b !== null && front) {
      out.push({ front, back: b });
      front = '';
    }
  }
  // 0.77: Kleine Offline-Modelle lassen „VORNE/HINTEN“ oft weg („Karteikarte 1 Was ist …? Es handelt sich um …“) →
  // Ersatz: jede Frage (endet mit „?“) ist die Vorderseite, der Text bis zur nächsten Frage die Rückseite.
  if (out.length < 3) {
    const flat = fixHyphens(ai)
      .replace(/\r/g, '')
      .replace(/\*\*/g, '')
      .replace(/(?:^|\s)(?:karteikarte|karte)\s*\d+\s*[:.)-]?\s*/gi, '\n')
      .replace(/(?:^|\n)\s*(?:frage|vorne)\s*:\s*/gi, '\n')
      .replace(/(?:^|\n)\s*(?:antwort|hinten)\s*:\s*/gi, ' ');
    const parts = flat.split(/(?<=\?)\s+/);
    const qa: FlashCard[] = [];
    for (let i = 0; i < parts.length - 1; i++) {
      const q = parts[i].split('\n').pop()?.replace(/^[\s\d.)-]+/, '').trim() ?? '';
      if (!q.endsWith('?') || q.length < 5) continue;
      const a = (parts[i + 1] ?? '').split('\n').filter((l) => !l.trim().endsWith('?')).join(' ').replace(/\s+/g, ' ').trim();
      const back = a.replace(/\s*[^.!]*\?$/, '').trim();
      if (back.length >= 5) qa.push({ front: q, back });
    }
    if (qa.length > out.length) out.splice(0, out.length, ...qa);
  }
  return out
    .filter((c) => c.front && c.back)
    .slice(0, 30)
    .map((c) => ({ front: noDosing(c.front.replace(/\*\*/g, '').trim()).slice(0, 200), back: noDosing(c.back.replace(/\*\*/g, '').trim()).slice(0, 400) }));
}

export function parseCase(ai: string): CaseStudy | null {
  const lines = fixHyphens(ai).replace(/\r/g, '').split('\n');
  let story = '';
  const questions: string[] = [];
  let inStory = false;
  for (const l of lines) {
    const f = lineVal(l, 'FALL');
    if (f !== null) {
      story = f;
      inStory = true;
      continue;
    }
    const q = lineVal(l, String.raw`FRAGE(?:\s*\d+)?`);
    if (q !== null) {
      inStory = false;
      if (q) questions.push(q);
      continue;
    }
    if (inStory && l.trim()) story += ' ' + l.trim();
  }
  story = noDosing(story.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim()).slice(0, 1500);
  if (story.length < 40) return null;
  return { story, questions: questions.slice(0, 5).map((q) => noDosing(q).slice(0, 300)) };
}

export function parseFeedback(ai: string): Feedback {
  const items: Feedback['items'] = [];
  let got = 0;
  let of = 0;
  let tip = '';
  for (const l of fixHyphens(ai).replace(/\r/g, '').split('\n')) {
    const s = l.replace(/\*\*/g, '').trim();
    const m = s.match(/^(FRAGE|SCHRITT)\s*(\d+)\s*:\s*(richtig|teilweise|falsch|gut|fehlt)?\s*[–\-:,]?\s*(.*)$/i);
    if (m) {
      items.push({ label: `${m[1][0].toUpperCase()}${m[1].slice(1).toLowerCase()} ${m[2]}`, verdict: (m[3] ?? '').toLowerCase(), text: noDosing(m[4]).slice(0, 500) });
      continue;
    }
    const p = s.match(/^PUNKTE\s*:\s*([\d,.]+)\s*von\s*(\d+)/i);
    if (p) {
      got = Number(p[1].replace(',', '.'));
      of = Number(p[2]);
      continue;
    }
    const t = s.match(/^TIPP\s*:\s*(.+)$/i);
    if (t) tip = noDosing(t[1]).slice(0, 300);
  }
  // Punkte fehlen? Aus den Bewertungen zählen
  if (!of && items.length) {
    of = items.length;
    got = items.reduce((n, i) => n + (/richtig|gut/.test(i.verdict) ? 1 : /teilweise/.test(i.verdict) ? 0.5 : 0), 0);
  }
  if (!Number.isFinite(got) || got < 0) got = 0;
  if (of > 0 && got > of) got = of;
  return { items, got, of, tip };
}

// ---------- Sicherheit ----------
const DOSE = /\b\d+(?:[.,]\d+)?\s*(?:-\s*\d+(?:[.,]\d+)?\s*)?(?:mg(?:\/kg)?|µg|mcg|mikrogramm|milligramm|i\.\s?e\.|ie|internationale einheiten|einheiten(?: insulin)?|tabletten?|tropfen|hübe|hub|ampullen?|sprühstöße)(?![\wäöüß])/gi;

/** Medikamentenmengen aus KI-Texten entfernen – Jarvis nennt keine Dosierungen */
export function noDosing(s: string): string {
  return s.replace(DOSE, 'laut Arztanordnung');
}
export const hasDosing = (s: string) => new RegExp(DOSE.source, 'i').test(s);

/** Echte Namen in eigenen Antworten anonymisieren („Frau Müller“ → „Frau M.“); Geburtsdaten entfernen */
export function anonymize(s: string): { text: string; changed: boolean } {
  let changed = false;
  let t = s.replace(/\b(Herrn?|Frau|Patientin|Patient|Bewohnerin|Bewohner)\s+([A-ZÄÖÜ])[a-zäöüß]{2,}(?:-[A-ZÄÖÜ][a-zäöüß]+)?\b/g, (_m, title: string, first: string) => {
    changed = true;
    return `${title} ${first}.`;
  });
  t = t.replace(/\b(?:geb(?:oren|\.)?\s*(?:am\s*)?)?\d{1,2}\.\d{1,2}\.(?:19|20)\d{2}\b/g, (m) => {
    changed = true;
    return /geb/i.test(m) ? 'geb. [Datum entfernt]' : '[Datum entfernt]';
  });
  return { text: t, changed };
}

// ---------- Lernstand ----------
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return today(new Date(y, m - 1, d + n));
};
const topicKey = (t: string) => normTopic(t) || 'Allgemein';

export function recordAnswer(s: LearnStats, topic: string, right: boolean, day = today()): LearnStats {
  const k = topicKey(topic);
  const old = s.topics[k] ?? { right: 0, wrong: 0, last: day };
  return { ...s, topics: { ...s.topics, [k]: { right: old.right + (right ? 1 : 0), wrong: old.wrong + (right ? 0 : 1), last: day } } };
}

/** Lernkartei: gewusst → ein Fach höher (später wieder), nicht gewusst → Fach 1, heute nochmal */
const BOX_DAYS = [1, 2, 4, 8, 16];
export function gradeCard(c: SavedCard, knew: boolean, day = today()): SavedCard {
  const box = knew ? Math.min(5, c.box + 1) : 1;
  return { ...c, box, due: knew ? addDays(day, BOX_DAYS[box - 1]) : day };
}

export function addCards(s: LearnStats, topic: string, cards: FlashCard[], day = today()): { stats: LearnStats; added: SavedCard[] } {
  const seen = new Set(s.cards.map((c) => c.front.toLowerCase()));
  const added: SavedCard[] = [];
  for (const c of cards) {
    if (seen.has(c.front.toLowerCase())) continue;
    seen.add(c.front.toLowerCase());
    added.push({ ...c, id: Math.random().toString(36).slice(2, 12), topic: topicKey(topic), box: 1, due: day });
  }
  // höchstens 600 Karten – die ältesten aus Fach 5 zuerst raus
  let all = [...s.cards, ...added];
  while (all.length > 600) {
    const i = all.findIndex((c) => c.box === 5);
    all.splice(i >= 0 ? i : 0, 1);
  }
  return { stats: { ...s, cards: all }, added };
}

export const dueCards = (s: LearnStats, day = today()) => s.cards.filter((c) => c.due <= day);

/** Schwache Themen: mindestens 2 Antworten und unter 70 Prozent richtig, schwächste zuerst */
export function weakTopics(s: LearnStats): { topic: string; rate: number }[] {
  return Object.entries(s.topics)
    .map(([topic, v]) => ({ topic, total: v.right + v.wrong, rate: v.right / Math.max(1, v.right + v.wrong) }))
    .filter((x) => x.total >= 2 && x.rate < 0.7)
    .sort((a, b) => a.rate - b.rate)
    .map(({ topic, rate }) => ({ topic, rate }));
}

const NUM = ['null', 'eine', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];
const say = (n: number) => (n <= 12 ? NUM[n] : String(n));

/** Gesprochener Vorschlag für „Was soll ich heute lernen?“ (kurz, ohne Aufzählungszeichen) */
export function suggestText(s: LearnStats, day = today()): { text: string; topics: string[] } {
  const weak = weakTopics(s).slice(0, 2);
  const due = dueCards(s, day).length;
  const parts: string[] = [];
  let topics = weak.map((w) => w.topic);
  if (weak.length) {
    const pct = Math.round(weak[0].rate * 100);
    parts.push(`Ich würde heute ${weak.map((w) => w.topic).join(' und ')} wiederholen – bei ${weak[0].topic} lagst du zuletzt bei ${pct} Prozent.`);
  } else {
    const fresh = PFK_TOPICS.filter((t) => !s.topics[t]);
    topics = (fresh.length ? fresh : PFK_TOPICS).slice(0, 2);
    parts.push(Object.keys(s.topics).length ? `Du stehst überall gut da. Neu wäre heute ${topics.join(' oder ')}.` : `Fang doch mit ${topics[0]} an – sag einfach: Frag mich ab zu ${topics[0]}.`);
  }
  if (due) parts.push(due === 1 ? 'Außerdem ist eine Karteikarte fällig.' : `Außerdem sind ${say(due)} Karteikarten fällig.`);
  return { text: parts.join(' '), topics };
}

/** Gespeicherten Lernstand streng prüfen (Datei könnte beschädigt sein) */
export function cleanStats(raw: unknown): LearnStats {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const topics: Record<string, TopicStat> = {};
  if (r.topics && typeof r.topics === 'object') {
    for (const [k, v] of Object.entries(r.topics as Record<string, unknown>).slice(0, 300)) {
      const x = v as Record<string, unknown>;
      const key = normTopic(String(k));
      if (!key || !x || typeof x !== 'object') continue;
      const n = (y: unknown) => (typeof y === 'number' && Number.isFinite(y) && y >= 0 ? Math.min(100000, Math.floor(y)) : 0);
      topics[key] = { right: n(x.right), wrong: n(x.wrong), last: typeof x.last === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.last) ? x.last : today() };
    }
  }
  const cards: SavedCard[] = [];
  if (Array.isArray(r.cards)) {
    for (const c of r.cards.slice(0, 600)) {
      if (!c || typeof c !== 'object') continue;
      const x = c as Record<string, unknown>;
      if (typeof x.front !== 'string' || typeof x.back !== 'string' || !x.front.trim() || !x.back.trim()) continue;
      cards.push({
        id: typeof x.id === 'string' && /^[a-z0-9]{4,20}$/.test(x.id) ? x.id : Math.random().toString(36).slice(2, 12),
        topic: topicKey(typeof x.topic === 'string' ? x.topic : ''),
        front: x.front.slice(0, 200),
        back: x.back.slice(0, 400),
        box: typeof x.box === 'number' && x.box >= 1 && x.box <= 5 ? Math.floor(x.box) : 1,
        due: typeof x.due === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.due) ? x.due : today()
      });
    }
  }
  return { topics, cards };
}

/** Frage zum Vorlesen (natürlich, ohne Zeichen) */
export function speakQuestion(item: QuizItem, nr: number, total: number): string {
  const L = ['A', 'B', 'C', 'D'];
  return `Frage ${nr === 1 ? 'eins' : say(nr)} von ${say(total)}. ${item.q} ${item.options.map((o, i) => `${L[i]}: ${o.replace(/[.!?]+$/, '')}.`).join(' ')}`;
}
