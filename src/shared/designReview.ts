// 0.87 (GitHub-Liste: renfei-design/Design-Jarvis – Idee „Design Lead prüft jede Ausgabe“, eigener Code):
// zweite Prüfung, bevor Jarvis eine Präsentation, Ausarbeitung oder einen Flyer fertig baut.
// Feste Regeln (doppelte Punkte, leere Folien, zu lange Stichpunkte, erfundene Daten) – zu lange Stichpunkte kürzt danach die KI.
// Anlass: Im Test vom 06.12. erfand die Offline-KI auf dem Flyer „15. Mai 2024“ (Vergangenheit) und „Berlin“. Reine Logik (testbar).
import type { Outline } from './office';
import type { Flyer } from './flyer';

export const MAX_BULLET_WORDS = 12;

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const tidy = (s: string) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : t;
};
const isSources = (title: string) => /^(quellen|literatur)/i.test(title);

export interface OutlineReview {
  outline: Outline;
  notes: string[];
  /** zu lange Stichpunkte: [Abschnitt, Punkt] – kürzt danach die KI */
  long: [number, number][];
}

/** Gliederung prüfen und sicher Behebbares gleich beheben */
export function reviewOutline(o: Outline, kind: 'pptx' | 'docx'): OutlineReview {
  const notes: string[] = [];
  const long: [number, number][] = [];
  let dups = 0;
  const seenTitles = new Set<string>();
  const sections: Outline['sections'] = [];
  for (const s of o.sections) {
    const key = s.title.trim().toLowerCase();
    if (seenTitles.has(key) && !isSources(s.title)) {
      dups++;
      continue; // gleiche Überschrift zweimal → zweite weg
    }
    seenTitles.add(key);
    const seen = new Set<string>();
    const bullets: string[] = [];
    const lists: boolean[] = [];
    s.bullets.forEach((b, i) => {
      const t = isSources(s.title) ? b.trim() : tidy(b);
      const k = t.toLowerCase().replace(/[.!?]+$/, '');
      if (!t || seen.has(k)) {
        if (t) dups++;
        return;
      }
      seen.add(k);
      bullets.push(t);
      lists.push(s.lists?.[i] ?? false);
    });
    sections.push({ ...s, title: tidy(s.title), bullets, lists });
  }
  sections.forEach((s, si) => {
    if (kind === 'pptx' && !isSources(s.title)) s.bullets.forEach((b, bi) => words(b) > MAX_BULLET_WORDS && long.push([si, bi]));
    if (!s.bullets.length && !isSources(s.title)) notes.push(`${kind === 'pptx' ? 'Folie' : 'Abschnitt'} ${si + 2} „${s.title}“ ist leer`);
  });
  if (dups) notes.push(`${dups === 1 ? 'ein doppelter Punkt' : `${dups} doppelte Punkte`} entfernt`);
  return { outline: { ...o, title: tidy(o.title), sections }, notes, long };
}

/** Anweisung an die KI: nur die zu langen Stichpunkte kürzen */
export const SHORTEN_SYSTEM =
  'Kürze jeden der folgenden Stichpunkte auf höchstens 10 Wörter. Bedeutung und Fachbegriffe bleiben gleich, nichts Neues dazu, Deutsch. ' +
  'Antworte nur mit den gekürzten Stichpunkten, je eine Zeile, nummeriert wie vorgegeben („1. …“). Keine Erklärung.';

export const shortenUserText = (items: string[]) => items.map((t, i) => `${i + 1}. ${t}`).join('\n');

/** KI-Antwort → gekürzte Punkte in der richtigen Reihenfolge; null, wenn unbrauchbar */
export function parseShortened(ai: string, count: number): string[] | null {
  const out: string[] = new Array(count).fill('');
  for (const line of ai.split(/\r?\n/)) {
    const m = line.match(/^\s*(\d{1,2})[.)]\s*(.+)$/);
    if (!m) continue;
    const i = Number(m[1]) - 1;
    if (i >= 0 && i < count) out[i] = tidy(m[2].replace(/\*\*/g, ''));
  }
  return out.every((t) => t && words(t) <= MAX_BULLET_WORDS) ? out : null;
}

/** Gekürzte Punkte einsetzen */
export function applyShortened(o: Outline, long: [number, number][], short: string[]): Outline {
  const sections = o.sections.map((s) => ({ ...s, bullets: [...s.bullets] }));
  long.forEach(([si, bi], k) => {
    if (sections[si]?.bullets[bi] !== undefined) sections[si].bullets[bi] = short[k];
  });
  return { ...o, sections };
}

// ---------- Flyer ----------
const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];

/** Datum im Text, das sicher in der Vergangenheit liegt? (ohne Jahr: nie) */
export function isPastDate(text: string, now = new Date()): boolean {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let m = text.match(/\b(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})\b/);
  if (m) return new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1])).getTime() < today;
  m = text.match(new RegExp(`\\b(\\d{1,2})\\.?\\s+(${MONTHS.join('|')})\\s+(\\d{4})\\b`, 'i'));
  if (m) return new Date(Number(m[3]), MONTHS.indexOf(m[2].toLowerCase()), Number(m[1])).getTime() < today;
  return false;
}

const PHONE = /(?:\+|\b0)\d[\d\s/()-]{6,}\d/g;
const MAIL = /\b[\w.+-]+@[\w-]+\.[\w.]+\b/g;
const URL = /\b(?:https?:\/\/|www\.)\S+/gi;

/** Flyer prüfen: erfundene Termine, Orte und Kontaktdaten → Platzhalter, die der Inhaber selbst ausfüllt */
export function reviewFlyer(f: Flyer, topic: string, now = new Date()): { flyer: Flyer; notes: string[] } {
  const notes: string[] = [];
  const out: Flyer = { ...f, points: [...f.points] };
  if (out.date && !/\[/.test(out.date) && isPastDate(out.date, now)) {
    out.date = '[Datum]';
    notes.push('das Datum lag in der Vergangenheit – jetzt [Datum]');
  }
  // Ort nur behalten, wenn er im Auftrag vorkam (sonst hat die KI ihn erfunden)
  if (out.place && !/\[/.test(out.place)) {
    const placeWords = out.place.toLowerCase().split(/[\s,]+/).filter((w) => w.length >= 4);
    if (!placeWords.some((w) => topic.toLowerCase().includes(w))) {
      out.place = '[Ort]';
      notes.push('den Ort hatte die KI erfunden – jetzt [Ort]');
    }
  }
  let contacts = 0;
  const scrub = (s: string) =>
    s
      .replace(PHONE, () => (contacts++, '[Telefon]'))
      .replace(MAIL, () => (contacts++, '[E-Mail]'))
      .replace(URL, () => (contacts++, '[Webseite]'));
  out.contact = scrub(out.contact);
  out.call = scrub(out.call);
  out.subtitle = scrub(out.subtitle);
  out.points = out.points.map(scrub);
  if (contacts) notes.push(`${contacts === 1 ? 'eine erfundene Kontaktangabe' : `${contacts} erfundene Kontaktangaben`} durch Platzhalter ersetzt`);
  const longPts = out.points.filter((p) => words(p) > 10).length;
  if (longPts) notes.push(`${longPts === 1 ? 'ein Punkt ist' : `${longPts} Punkte sind`} recht lang`);
  if (words(out.title) > 6) notes.push('die Überschrift ist lang');
  return { flyer: out, notes };
}

/** Kurzer Satz für die Antwort */
export const reviewSentence = (notes: string[]) => (notes.length ? `Zweite Prüfung: ${notes.join('; ')}.` : 'Zweite Prüfung: alles in Ordnung.');
