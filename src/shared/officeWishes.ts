// 0.47: Präsentationen „genau so, wie man will“ – Wünsche aus dem Befehl (Folienzahl, Zielgruppe, Schwerpunkt)
// und Änderungen an der Gliederung per Sprache, BEVOR gebaut wird. Reine Logik (testbar).
import type { Outline } from './office';

export interface OfficeWishes {
  /** gewünschte Folienzahl inklusive Titelfolie (4–16) */
  slides?: number;
  audience?: string;
  focus?: string;
  /** zusätzliche Folien-Themen („füge eine Folie über … hinzu“) */
  extra?: string[];
}

const NUM: Record<string, number> = { eins: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, elf: 11, zwölf: 12, dreizehn: 13, vierzehn: 14, fünfzehn: 15, sechzehn: 16 };
const toNum = (s: string) => (/^\d+$/.test(s) ? Number(s) : NUM[s.toLowerCase()] ?? NaN);
export const clampSlides = (n: number) => Math.max(4, Math.min(16, Math.round(n)));

/** Wünsche aus dem Thema herauslösen: „Dekubitus für Azubis mit 10 Folien, Schwerpunkt Prophylaxe“ */
export function extractWishes(topic: string): { topic: string; wishes: OfficeWishes } {
  let t = ` ${topic} `;
  const wishes: OfficeWishes = {};
  const sl = t.match(/[\s,]+(?:mit\s+)?(\d{1,2}|vier|fünf|sechs|sieben|acht|neun|zehn|elf|zwölf|dreizehn|vierzehn|fünfzehn|sechzehn)\s+folien\b/i);
  if (sl) {
    const n = toNum(sl[1]);
    if (Number.isFinite(n)) wishes.slides = clampSlides(n);
    t = t.replace(sl[0], ' ');
  }
  const fo = t.match(/[\s,]+(?:mit\s+)?(?:dem\s+)?schwerpunkt\s+(?:auf\s+)?(.{2,60}?)(?=,|\s+für\s+|\s+mit\s+|\s*$)/i);
  if (fo) {
    wishes.focus = fo[1].trim();
    t = t.replace(fo[0], ' ');
  }
  const au = t.match(/\s+für\s+(?:die\s+|meine\s+|unsere\s+)?(azubis|auszubildende|schüler(?:innen)?|klasse|kolleg(?:en|innen)|anfänger(?:innen)?|patient(?:en|innen)|angehörige|laien|(?:die\s+)?prüfung|fachpersonal|pflegekräfte|ärzt(?:e|innen)|kunden|chef(?:in)?|das\s+team|team|eltern|kinder)\b/i);
  if (au) {
    wishes.audience = au[1].trim();
    t = t.replace(au[0], ' ');
  }
  return { topic: t.replace(/\s*,\s*$/, '').replace(/\s+/g, ' ').trim(), wishes };
}

/** Zusatz für die KI-Anweisung */
export function wishesPrompt(w: OfficeWishes | undefined): string {
  if (!w) return '';
  const lines: string[] = [];
  if (w.audience) lines.push(`Zielgruppe: ${w.audience} – Sprache und Tiefe passend wählen.`);
  if (w.focus) lines.push(`Schwerpunkt: ${w.focus} – dazu mindestens zwei Folien.`);
  if (w.extra?.length) lines.push(`Diese Folien MÜSSEN vorkommen: ${w.extra.join('; ')}.`);
  return lines.length ? '\n' + lines.join('\n') : '';
}

/** Anzahl Abschnitte (ohne Titelfolie) für die KI */
export const sectionsFor = (w: OfficeWishes | undefined) => (w?.slides ? w.slides - 1 : 7);

export type OutlineEdit =
  | { kind: 'remove'; slide: number }
  | { kind: 'rename'; slide: number; title: string }
  | { kind: 'swap'; a: number; b: number }
  | { kind: 'add'; title: string }
  | { kind: 'more' }
  | { kind: 'fewer' }
  | { kind: 'redo' };

const n = (s: string) => toNum(s.replace(/^nummer\s+/i, ''));

/** Änderungswunsch an der offenen Gliederung (Foliennummern wie in der Vorschau: Titelfolie = 1) */
export function parseOutlineEdit(text: string): OutlineEdit | null {
  // Originalschreibweise behalten (Folientitel), Vergleich ohne Groß/Klein
  const t = text
    .trim()
    .replace(/^(hey|hallo|ok(ay)?|herr|ha)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    // 0.74: Word-Ausarbeitung – „Abschnitt“/„Kapitel“ heißt dasselbe wie „Folie“
    .replace(/\beinen?\s+(?:abschnitt|kapitel)\b/gi, 'eine folie')
    .replace(/\b(?:abschnitt|kapitel)(e|en)?\b/gi, (_w, pl) => (pl ? 'folien' : 'folie'));
  let m = t.match(/^(?:lösch(?:e)?|entfern(?:e)?|streich(?:e)?|nimm)\s+(?:die\s+)?folie\s+(?:nummer\s+)?(\w+)(?:\s+(?:raus|weg))?$/i);
  if (m && Number.isFinite(n(m[1]))) return { kind: 'remove', slide: n(m[1]) };
  m = t.match(/^(?:folie\s+(\w+)\s+(?:soll\s+)?(?:heißt|heißen|nennen|umbenennen in|soll heißen)|nenn(?:e)?\s+folie\s+(\w+))\s*[:,]?\s*(.{2,80})$/i);
  if (m) {
    const s = n(m[1] ?? m[2]);
    if (Number.isFinite(s)) return { kind: 'rename', slide: s, title: m[3].replace(/^„|“$/g, '').trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()) };
  }
  m = t.match(/^(?:tausch(?:e)?|vertausch(?:e)?)\s+folie\s+(\w+)\s+und\s+(?:folie\s+)?(\w+)$/i);
  if (m && Number.isFinite(n(m[1])) && Number.isFinite(n(m[2]))) return { kind: 'swap', a: n(m[1]), b: n(m[2]) };
  m = t.match(/^(?:füg(?:e)?\s+(?:noch\s+)?(?:eine\s+)?folie\s+(?:über|zu|zum thema|zur|zum)\s+(.{2,80}?)\s+(?:hinzu|ein|dazu)|noch\s+eine\s+folie\s+(?:über|zu|zum thema|zur|zum)\s+(.{2,80}))$/i);
  if (m) return { kind: 'add', title: (m[1] ?? m[2]).trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()) };
  if (/^(mehr folien|mach(?:e)? (?:es |sie )?(?:länger|ausführlicher)|ausführlicher)$/i.test(t)) return { kind: 'more' };
  if (/^(weniger folien|mach(?:e)? (?:es |sie )?kürzer|kürzer)$/i.test(t)) return { kind: 'fewer' };
  if (/^(neue|andere) gliederung$|^mach(?:e)? (?:die gliederung )?(?:nochmal|neu)$|^nochmal(?: neu)?$/i.test(t)) return { kind: 'redo' };
  return null;
}

const isEnd = (title: string) => /^(fazit|zusammenfassung|quellen|literatur)/i.test(title);

/** Änderungen, die ohne KI gehen (löschen, umbenennen, tauschen). Gibt null bei ungültiger Folie zurück. */
export function applyLocalEdit(o: Outline, e: OutlineEdit): Outline | null {
  const idx = (slide: number) => slide - 2; // Titelfolie = 1
  const ok = (slide: number) => idx(slide) >= 0 && idx(slide) < o.sections.length;
  const sections = o.sections.map((s) => ({ ...s }));
  if (e.kind === 'remove') {
    if (!ok(e.slide) || sections.length <= 2) return null;
    sections.splice(idx(e.slide), 1);
  } else if (e.kind === 'rename') {
    if (!ok(e.slide)) return null;
    sections[idx(e.slide)].title = e.title.slice(0, 80);
  } else if (e.kind === 'swap') {
    if (!ok(e.a) || !ok(e.b) || e.a === e.b) return null;
    const a = sections[idx(e.a)];
    sections[idx(e.a)] = sections[idx(e.b)];
    sections[idx(e.b)] = a;
  } else return null;
  return { ...o, sections };
}

/** Neue Wünsche für Änderungen, die eine neue Gliederung brauchen */
export function wishesAfter(e: OutlineEdit, w: OfficeWishes, currentSlides: number): OfficeWishes {
  if (e.kind === 'add') return { ...w, extra: [...(w.extra ?? []), e.title].slice(-5), slides: clampSlides(Math.max(w.slides ?? currentSlides, currentSlides) + 1) };
  if (e.kind === 'more') return { ...w, slides: clampSlides((w.slides ?? currentSlides) + 3) };
  if (e.kind === 'fewer') return { ...w, slides: clampSlides((w.slides ?? currentSlides) - 3) };
  return w;
}

export { isEnd as isEndSection };
