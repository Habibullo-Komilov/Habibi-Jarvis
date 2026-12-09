// 0.93: Automatisches Gedächtnis – Jarvis merkt sich dauerhafte Fakten aus Gesprächen, ohne dass der Inhaber
// „Merk dir …“ sagen muss. Reine Logik (testbar). Geheimnisse (Passwörter, Codes, Nummern) werden NIE gespeichert.
import { looksSecret } from './memory';

export interface AutoFact {
  id: string;
  text: string;
  /** 'auto' = aus dem Gespräch gelernt, 'ki' = von der Online-KI vorgeschlagen und geprüft */
  source: 'auto' | 'ki';
  confidence: number; // 0..1
  at: number;
  updatedAt: number;
}

export interface Episode {
  id: string;
  at: number;
  user: string;
  assistant: string;
}

export interface AutoMemoryData {
  facts: AutoFact[];
  episodes: Episode[];
}

export const MAX_FACTS = 300;
export const MAX_EPISODES = 2000;

/** Darf dieser Text ins Gedächtnis? (keine Geheimnisse, keine Codes, keine langen Nummern) */
export function isSensitiveMemory(text: string): boolean {
  if (looksSecret(text)) return true;
  const t = text.toLowerCase();
  if (/\b(passwort|password|kennwort|pin|tan|puk|cvv|cvc|sicherheitscode|einmalcode|zugangscode|code|api[- ]?key|api[- ]?schlüssel|geheimnis|token)\b/.test(t) && /\d/.test(t)) return true;
  if (/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i.test(text)) return true; // E-Mail-Adressen nicht automatisch merken
  const digits = text.replace(/[\s/-]/g, '').match(/\d{6,}/);
  if (digits) return true; // Telefon-/Kontonummern u. ä.
  return false;
}

const cleanFact = (s: string) => {
  const t = s
    .replace(/\s+/g, ' ')
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  return t ? t + '.' : t;
};

interface Pattern {
  re: RegExp;
  make: (m: RegExpExecArray) => string;
  confidence: number;
}

// Feste Muster: nur klare Aussagen des Inhabers über sich selbst (ich/mein …), keine Fragen, keine Vermutungen.
const cleanName = (raw: string) =>
  raw
    .split(/\s+/)
    .filter((w, i) => i === 0 || /^[A-ZÄÖÜ]/.test(w))
    .join(' ')
    .trim();

const PATTERNS: Pattern[] = [
  { re: /\bich heiße ([A-ZÄÖÜ][\wäöüßÄÖÜ-]{1,30}(?: [A-ZÄÖÜ][\wäöüßÄÖÜ-]{1,30})?)/i, make: (m) => `Der Benutzer heißt ${cleanName(m[1])}.`, confidence: 0.95 },
  { re: /\bmein name ist ([A-ZÄÖÜ][\wäöüßÄÖÜ-]{1,30}(?: [A-ZÄÖÜ][\wäöüßÄÖÜ-]{1,30})?)/i, make: (m) => `Der Benutzer heißt ${cleanName(m[1])}.`, confidence: 0.95 },
  { re: /\bich wohne (?:in|bei) ([^,.!?]{2,60})/i, make: (m) => `Der Benutzer wohnt in ${m[1].trim()}.`, confidence: 0.9 },
  { re: /\bich arbeite ((?:als|bei|im|in) [^,.!?]{2,80})/i, make: (m) => `Der Benutzer arbeitet ${m[1].trim()}.`, confidence: 0.85 },
  { re: /\bich mache (?:eine |die )?ausbildung (?:als|zur|zum|in) ([^,.!?]{2,80})/i, make: (m) => `Der Benutzer macht eine Ausbildung: ${m[1].trim()}.`, confidence: 0.85 },
  { re: /\bich lerne (?:gerade |zurzeit )?([^,.!?]{2,80})/i, make: (m) => `Der Benutzer lernt ${m[1].trim()}.`, confidence: 0.7 },
  { re: /\bich mag ([^,.!?]{2,80})/i, make: (m) => `Der Benutzer mag ${m[1].trim()}.`, confidence: 0.75 },
  { re: /\bich liebe ([^,.!?]{2,80})/i, make: (m) => `Der Benutzer liebt ${m[1].trim()}.`, confidence: 0.8 },
  { re: /\bich hasse ([^,.!?]{2,80})/i, make: (m) => `Der Benutzer mag ${m[1].trim()} nicht.`, confidence: 0.75 },
  { re: /\bich (?:trinke|esse) (?:kein|keine|keinen) ([^,.!?]{2,60})/i, make: (m) => `Der Benutzer nimmt kein ${m[1].trim()} zu sich.`, confidence: 0.8 },
  { re: /\bich habe (?:eine |einen )?allergie gegen ([^,.!?]{2,60})/i, make: (m) => `Der Benutzer hat eine Allergie gegen ${m[1].trim()}.`, confidence: 0.9 },
  { re: /\bich bin allergisch gegen ([^,.!?]{2,60})/i, make: (m) => `Der Benutzer ist allergisch gegen ${m[1].trim()}.`, confidence: 0.9 },
  { re: /\bmein ziel ist ([^,.!?]{3,100})/i, make: (m) => `Ziel des Benutzers: ${m[1].trim()}.`, confidence: 0.85 },
  { re: /\bich möchte ([^,.!?]{3,100})/i, make: (m) => `Der Benutzer möchte ${m[1].trim()}.`, confidence: 0.6 },
  { re: /\bich will ([^,.!?]{3,100})/i, make: (m) => `Der Benutzer möchte ${m[1].trim()}.`, confidence: 0.6 },
  { re: /\bich habe mich entschieden[,]? ([^,.!?]{3,100})/i, make: (m) => `Entscheidung des Benutzers: ${m[1].trim()}.`, confidence: 0.85 },
  { re: /\bmein projekt (?:heißt|ist) ([^,.!?]{2,80})/i, make: (m) => `Projekt des Benutzers: ${m[1].trim()}.`, confidence: 0.85 },
  { re: /\bich arbeite (?:gerade )?an ([^,.!?]{3,100})/i, make: (m) => `Der Benutzer arbeitet an ${m[1].trim()}.`, confidence: 0.75 },
  { re: /\bich spreche ([^,.!?]{2,80})/i, make: (m) => `Der Benutzer spricht ${m[1].trim()}.`, confidence: 0.8 },
  { re: /\bich habe (?:heute |morgen |diese woche )?([^,.!?]{0,20}?(?:frühdienst|spätdienst|nachtdienst|dienst))[^,.!?]{0,40}/i, make: (m) => `Der Benutzer hat ${m[1].trim()}.`, confidence: 0.7 }
];

const STOP = new Set(['der', 'die', 'das', 'dem', 'den', 'des', 'ein', 'eine', 'einen', 'und', 'oder', 'mit', 'mein', 'meine', 'meinen', 'ich', 'habe', 'hat', 'ist', 'bin', 'dass', 'für', 'von', 'auf', 'zum', 'zur', 'der', 'benutzer', 'benutzers']);
const stem = (w: string) =>
  w
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/[^a-zß0-9]/g, '')
    .replace(/(en|er|es|e|n|s)$/, '');
export const memWords = (t: string) => [...new Set(t.split(/[\s\-–/]+/).map(stem).filter((w) => w.length >= 3 && !STOP.has(w)))];

function similarity(a: string, b: string): number {
  const wa = memWords(a);
  const wb = new Set(memWords(b));
  if (!wa.length || !wb.size) return 0;
  const both = wa.filter((w) => wb.has(w)).length;
  return both / Math.max(wa.length, wb.size);
}

/** Dauerhafte Fakten aus einer Nachricht des Inhabers ziehen (feste Muster, ohne Geheimnisse) */
export function extractFactsFromText(text: string): { text: string; confidence: number }[] {
  const out: { text: string; confidence: number }[] = [];
  if (!text || text.length > 600) return out;
  if (/\?\s*$/.test(text.trim())) return out; // Fragen sind keine Fakten
  for (const p of PATTERNS) {
    const m = p.re.exec(text);
    if (!m) continue;
    const fact = cleanFact(p.make(m));
    if (fact.length < 8 || fact.length > 220) continue;
    if (isSensitiveMemory(fact) || isSensitiveMemory(text.slice(Math.max(0, m.index - 20), m.index + m[0].length + 20))) continue;
    if (!out.some((o) => similarity(o.text, fact) >= 0.75)) out.push({ text: fact, confidence: p.confidence });
  }
  return out;
}

/** KI-Vorschläge (JSON-Liste) vorsichtig übernehmen: nur kurze Sätze ohne Geheimnisse */
export function parseExtractedFacts(raw: string): { text: string; confidence: number }[] {
  const out: { text: string; confidence: number }[] = [];
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start < 0 || end <= start) return out;
  try {
    const arr = JSON.parse(raw.slice(start, end + 1));
    if (!Array.isArray(arr)) return out;
    for (const item of arr.slice(0, 8)) {
      const text = typeof item === 'string' ? item : typeof item?.text === 'string' ? item.text : '';
      const conf = typeof item?.confidence === 'number' ? Math.min(1, Math.max(0, item.confidence)) : 0.7;
      const fact = cleanFact(text);
      if (fact.length < 8 || fact.length > 220) continue;
      if (isSensitiveMemory(fact)) continue;
      if (!out.some((o) => similarity(o.text, fact) >= 0.75)) out.push({ text: fact, confidence: conf });
    }
  } catch {
    return out;
  }
  return out;
}

export const EXTRACT_SYSTEM =
  'Du liest einen kurzen Gesprächsausschnitt zwischen einem Benutzer und seinem Assistenten. ' +
  'Gib NUR eine JSON-Liste dauerhafter Fakten über den Benutzer zurück (Name, Wohnort, Arbeit/Ausbildung, Vorlieben, Ziele, Projekte, Entscheidungen, Sprachen, Allergien). ' +
  'Jeder Eintrag: {"text":"Ein kurzer deutscher Satz in der dritten Person, z. B. Der Benutzer …","confidence":0.0-1.0}. ' +
  'Keine Passwörter, Codes, Nummern, Adressen von Dritten, keine Vermutungen, keine vorübergehenden Dinge (Wetter, Tageslaune). ' +
  'Wenn nichts Dauerhaftes dabei ist: []. Antworte nur mit der JSON-Liste.';

/** Neue Fakten einfügen: gleiche/ähnliche werden aktualisiert statt doppelt gespeichert */
export function mergeFacts(data: AutoMemoryData, incoming: { text: string; confidence: number }[], source: AutoFact['source'], now: number, makeId: () => string): { data: AutoMemoryData; added: number; updated: number } {
  const facts = [...data.facts];
  let added = 0;
  let updated = 0;
  for (const inc of incoming) {
    const idx = facts.findIndex((f) => similarity(f.text, inc.text) >= 0.75);
    if (idx >= 0) {
      facts[idx] = { ...facts[idx], text: inc.text, confidence: Math.max(facts[idx].confidence, inc.confidence), updatedAt: now };
      updated++;
    } else {
      facts.push({ id: makeId(), text: inc.text, source, confidence: inc.confidence, at: now, updatedAt: now });
      added++;
    }
  }
  facts.sort((a, b) => b.updatedAt - a.updatedAt);
  return { data: { facts: facts.slice(0, MAX_FACTS), episodes: data.episodes }, added, updated };
}

export function addEpisode(data: AutoMemoryData, ep: Episode): AutoMemoryData {
  const episodes = [...data.episodes, ep];
  return { facts: data.facts, episodes: episodes.slice(-MAX_EPISODES) };
}

function scoreText(queryWords: string[], text: string): number {
  const w = memWords(text);
  return queryWords.filter((q) => w.some((y) => y === q || (q.length >= 5 && (y.startsWith(q) || q.startsWith(y))))).length;
}

export interface RecallHit {
  facts: AutoFact[];
  episodes: Episode[];
}

/** „Erinnerst du dich an …?“ – passende Fakten + Gesprächsausschnitte mit Datum */
export function searchMemory(data: AutoMemoryData, query: string, limit = 5): RecallHit {
  const q = memWords(query);
  if (!q.length) return { facts: [], episodes: [] };
  const facts = data.facts
    .map((f) => ({ f, s: scoreText(q, f.text) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.f.updatedAt - a.f.updatedAt)
    .slice(0, limit)
    .map((x) => x.f);
  const episodes = data.episodes
    .map((e) => ({ e, s: scoreText(q, e.user + ' ' + e.assistant) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.e.at - a.e.at)
    .slice(0, limit)
    .map((x) => x.e);
  return { facts, episodes };
}

const dateText = (at: number) => new Date(at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });

/** Gesprochene Antwort auf eine Erinnerungs-Frage – ehrlich, wenn nichts gefunden wurde */
export function recallAnswer(hit: RecallHit): string {
  if (!hit.facts.length && !hit.episodes.length) return 'Dazu habe ich in meinem Gedächtnis nichts gefunden. Vielleicht haben wir darüber noch nicht gesprochen.';
  const parts: string[] = ['Ja, dazu habe ich etwas:'];
  for (const f of hit.facts.slice(0, 3)) parts.push(f.text);
  for (const e of hit.episodes.slice(0, 2)) {
    parts.push(`Am ${dateText(e.at)} hast du gesagt: „${e.user.replace(/\s+/g, ' ').slice(0, 140)}“`);
  }
  return parts.join(' ');
}

/** Erinnerungs-Fragen erkennen („Erinnerst du dich an …?“, „Weißt du noch …?“, „Was hatten wir über … besprochen?“) */
export function parseRecallCommand(text: string): string | null {
  const t = text
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  const m =
    /^(?:erinnerst du dich (?:noch )?(?:an|daran,? dass|daran)?\s*(.+)?)$/i.exec(t) ||
    /^(?:weißt du noch,?\s*(?:als|dass|wie)?\s*(.+)?)$/i.exec(t) ||
    /^(?:was (?:hatten|haben) wir (?:über|zu) (.+?) (?:besprochen|gesagt|geredet))$/i.exec(t) ||
    /^(?:was weißt du (?:noch )?über (.+))$/i.exec(t);
  if (!m) return null;
  const q = (m[1] ?? '').trim();
  if (!q || /^(mich|alles|das)$/i.test(q)) return null;
  return q.slice(0, 160);
}

/** Für die KI: passende Auto-Fakten + kurze Gesprächsausschnitte (mit Datum), begrenzt */
export function autoMemoryForPrompt(data: AutoMemoryData, query: string, now = Date.now()): string {
  if (!data.facts.length && !data.episodes.length) return '';
  const hit = searchMemory(data, query, 6);
  const recent = [...data.facts].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8);
  const picked = new Map<string, AutoFact>();
  for (const f of hit.facts) picked.set(f.id, f);
  for (const f of recent) if (picked.size < 12) picked.set(f.id, f);
  const lines: string[] = [];
  let len = 0;
  for (const f of picked.values()) {
    const line = `- ${f.text}`;
    if (len + line.length > 1800) break;
    lines.push(line);
    len += line.length;
  }
  const epLines: string[] = [];
  for (const e of hit.episodes.slice(0, 3)) {
    const line = `- (${dateText(e.at)}) Benutzer: „${e.user.replace(/\s+/g, ' ').slice(0, 160)}“`;
    if (len + line.length > 2400) break;
    epLines.push(line);
    len += line.length;
  }
  if (!lines.length && !epLines.length) return '';
  return (
    'Automatisch gemerkte Fakten über den Benutzer (aus früheren Gesprächen; nutze sie nur, wenn sie zur Frage passen; ' +
    'erfinde nichts dazu; wenn der Benutzer fragt, woher du etwas weißt, sag ehrlich: aus euren Gesprächen):\n' +
    lines.join('\n') +
    (epLines.length ? '\nFrühere Gesprächsausschnitte zum Thema:\n' + epLines.join('\n') : '')
  );
}
