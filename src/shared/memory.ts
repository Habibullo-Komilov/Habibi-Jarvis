// 0.58: Gedächtnis – was der Inhaber Jarvis zum Merken sagt („Merk dir …“, „Notiere …“), weiß Jarvis auch im Gespräch.
// Gespeichert wird wie bisher in den verschlüsselten Notizen (personal.enc). Reine Logik (testbar).
// Schutz: Passwörter, PINs, TANs, Konto- und Kartennummern werden NIE gespeichert.
import type { Note } from './personal';

export type MemoryCommand = { kind: 'list' } | { kind: 'forget'; what: string } | { kind: 'toggle'; on: boolean };

const clean = (t: string) =>
  t
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();

/** „Was weißt du über mich?“ · „Vergiss das mit dem Frühdienst“ · „Gedächtnis aus“ */
export function parseMemoryCommand(text: string): MemoryCommand | null {
  const t = clean(text).toLowerCase();
  if (/^(?:was weißt du (?:alles )?über mich|was hast du dir (?:alles )?(?:über mich )?gemerkt|was hast du über mich gespeichert|zeig(?: mir)? (?:dein|mein) gedächtnis|(?:dein|mein) gedächtnis)$/.test(t)) return { kind: 'list' };
  if (/^gedächtnis (?:aus|ausschalten)$|^vergiss nichts mehr$/.test(t)) return { kind: 'toggle', on: false };
  if (/^gedächtnis (?:an|einschalten)$/.test(t)) return { kind: 'toggle', on: true };
  const m = clean(text).match(/^vergiss(?:\s+bitte)?[,]?\s+(?:dass\s+|das\s+mit\s+(?:dem\s+|der\s+|den\s+|meinem\s+|meiner\s+)?|die\s+notiz\s+(?:über\s+|zu\s+|mit\s+)?|mein(?:e|en)?\s+)?(.{2,200})$/i);
  if (m && !/^(es|das|alles|nicht|ihn|sie)$/i.test(m[1].trim())) return { kind: 'forget', what: m[1].trim() };
  return null;
}

/** Enthält der Text ein Geheimnis, das Jarvis nie speichern darf? */
export function looksSecret(text: string): boolean {
  const t = text.toLowerCase();
  if (/\b(passwort|password|kennwort|pin|tan|puk|cvv|cvc|sicherheitscode|zugangsdaten|api[- ]?key|schlüssel für)\b/.test(t) && /[:=]|\bist\b|\blautet\b|\d/.test(t)) return true;
  if (/\b[a-z]{2}\d{2}(?:\s?[a-z0-9]{4}){3,7}\b/i.test(text) && /\b(de|at|ch)\d{2}/i.test(text)) return true; // IBAN
  const digits = text.replace(/[\s-]/g, '').match(/\d{13,19}/); // Kartennummer
  return !!digits;
}

const STOP = new Set(['der', 'die', 'das', 'dem', 'den', 'des', 'ein', 'eine', 'einen', 'und', 'oder', 'mit', 'mein', 'meine', 'meinen', 'ich', 'habe', 'hat', 'ist', 'bin', 'dass', 'für', 'von', 'auf', 'zum', 'zur', 'diese', 'dieser', 'woche']);
// Umlaute angleichen („Nüsse“ ≈ „Nuss“), Bindestriche trennen („Nuss-Allergie“)
const stem = (w: string) =>
  w
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/[^a-zß0-9]/g, '')
    .replace(/(en|er|es|e|n|s)$/, '');
const words = (t: string) => [...new Set(t.split(/[\s\-–/]+/).filter((w) => !STOP.has(w.toLowerCase())).map(stem).filter((w) => w.length >= 3 && !STOP.has(w)))];

/** Welche Notiz ist gemeint? Eindeutig bester Treffer (mind. 1 gemeinsames Wort), sonst die Kandidaten */
export function findMemory(notes: Note[], what: string): { hit: Note | null; candidates: Note[] } {
  const q = words(what);
  if (!q.length) return { hit: null, candidates: [] };
  const scored = notes
    .map((n) => {
      const w = words(n.text);
      return { n, s: q.filter((x) => w.some((y) => y === x || (x.length >= 5 && (y.startsWith(x) || x.startsWith(y))))).length };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.n.at - a.n.at);
  if (!scored.length) return { hit: null, candidates: [] };
  if (scored.length === 1 || scored[0].s > scored[1].s) return { hit: scored[0].n, candidates: [] };
  return { hit: null, candidates: scored.filter((x) => x.s === scored[0].s).map((x) => x.n).slice(0, 5) };
}

/** Für die KI: das Gedächtnis (neueste zuerst, höchstens 30 Einträge / 2500 Zeichen) */
export function memoryForPrompt(notes: Note[], now = Date.now()): string {
  if (!notes.length) return '';
  const lines: string[] = [];
  let len = 0;
  for (const n of [...notes].sort((a, b) => b.at - a.at).slice(0, 30)) {
    const days = Math.floor((now - n.at) / 86_400_000);
    const when = days <= 0 ? 'heute' : days === 1 ? 'gestern' : `vor ${days} Tagen`;
    const line = `- (${when}) ${n.text.replace(/\s+/g, ' ').slice(0, 300)}`;
    if (len + line.length > 2500) break;
    lines.push(line);
    len += line.length;
  }
  return (
    'Gedächtnis – das hat dir der Benutzer zum Merken gesagt (nutze es, wenn es zur Frage passt; zähle es nicht ungefragt auf; ' +
    'ältere Angaben wie „diese Woche“ können überholt sein – dann nachfragen):\n' +
    lines.join('\n')
  );
}

/** Kurze gesprochene Antwort auf „Was weißt du über mich?“ */
export function memorySpoken(notes: Note[]): string {
  if (!notes.length) return 'Ich habe mir noch nichts gemerkt. Sag zum Beispiel: Merk dir, dass ich Frühdienst habe.';
  const newest = [...notes].sort((a, b) => b.at - a.at)[0];
  return `Ich habe mir ${notes.length === 1 ? 'eine Sache' : `${notes.length} Dinge`} gemerkt. Zuletzt: ${newest.text}. Die ganze Liste liegt im Fenster.`;
}
