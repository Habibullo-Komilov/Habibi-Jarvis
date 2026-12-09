// 0.43: Kontakte (mit Notfallkontakten), Notizen und eigener Jarvis-Kalender – reine Logik (testbar).
// Gespeichert wird im Hauptprozess verschlüsselt (Windows-DPAPI). Kontakte und Termine erst nach „Ja“/Klick auf die Prüf-Karte.
import { parseReminderCommand } from './reminderParse';

export interface Contact {
  id: string;
  name: string;
  /** „Mama“, „Bruder“, „Kollegin“ … */
  relation?: string;
  phone?: string;
  email?: string;
  emergency: boolean;
}
export interface Note {
  id: string;
  text: string;
  at: number;
}
export interface LocalEvent {
  id: string;
  title: string;
  /** lokale Zeit „JJJJ-MM-TTTHH:MM“ */
  start: string;
  place?: string;
}

const RELATIONS = /^(mama|mutter|papa|vater|bruder|schwester|oma|opa|frau|ehefrau|mann|ehemann|freund|freundin|sohn|tochter|onkel|tante|cousin|cousine|nachbar|nachbarin|chef|chefin)$/i;

/** gesprochene E-Mail → Adresse („max punkt muster at gmail punkt com“ → max.muster@gmail.com) */
export function spokenEmail(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s+(at|ät|et|klammeraffe)\s+/g, '@')
    .replace(/\s*(punkt|dot)\s*/g, '.')
    .replace(/\s*(minus|bindestrich|strich)\s*/g, '-')
    .replace(/\s*(unterstrich|underscore)\s*/g, '_')
    .replace(/\s+/g, '')
    .replace(/[.,;:!?]+$/, '');
}
export const isEmail = (s: string) => /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s);

/** Telefonnummer säubern: nur „+“ am Anfang und Ziffern; 6–15 Ziffern */
export function normPhone(s: string): string | null {
  const t = s.replace(/\b(plus)\b/gi, '+').replace(/[^\d+]/g, '');
  const plus = t.startsWith('+') ? '+' : '';
  const digits = t.replace(/\D/g, '');
  return digits.length >= 6 && digits.length <= 15 ? plus + digits : null;
}
/** „0151 2345678“ zum Vorlesen/Prüfen: Ziffern in Gruppen */
export function phoneForCheck(p: string): string {
  return p.replace(/(\+?\d{4})(?=\d)/, '$1 ').replace(/(\d{3})(?=\d{3,})/g, '$1 ').trim();
}

export interface ContactDraft {
  name: string;
  relation?: string;
  phone?: string;
  email?: string;
  emergency: boolean;
}

function clean(text: string): string {
  return text
    .trim()
    .replace(/^(hey|hallo|ok(ay)?|herr|ha)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/i, '')
    .replace(/^(bitte|kannst du( bitte)?)\s+/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
}

/** „Füge Mama als Notfallkontakt hinzu, Nummer 0151 2345678“ · „Neuer Kontakt Ali, Telefon …, E-Mail ali punkt k at gmail punkt com“ */
export function parseContactCommand(text: string): ContactDraft | null {
  const t = clean(text);
  const m =
    t.match(/^(?:füg(?:e)?|nimm|trag(?:e)?|speicher(?:e)?)\s+(.+?)\s+als\s+(notfall-?kontakt|vertrauensperson|kontakt)\s*(?:hinzu|auf|ein|an)?\b\s*[,.:]?\s*(.*)$/i) ??
    t.match(/^(?:neue[nr]?|speicher(?:e)?|leg(?:e)?)\s+(?:einen\s+)?(kontakt|notfall-?kontakt)\s*(?:an)?\s*[,.:]?\s*(.+)$/i);
  if (!m) return null;
  let name: string;
  let kind: string;
  let rest: string;
  if (m.length === 4) {
    name = m[1];
    kind = m[2];
    rest = m[3] ?? '';
  } else {
    kind = m[1];
    const r = m[2].split(/\s*,\s*|\s+(?=(?:nummer|telefon|handy|tel\.?|e-?mail|mail)\b)/i);
    name = r.shift() ?? '';
    rest = r.join(', ');
  }
  name = name.replace(/^(meine?n?|die|den|der)\s+/i, '').trim();
  if (!name || name.length > 60) return null;
  const draft: ContactDraft = { name: name.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), emergency: /notfall|vertrauens/i.test(kind) };
  if (RELATIONS.test(name)) draft.relation = draft.name;
  const phoneM = rest.match(/(?:nummer|telefon|handy|tel\.?)\s*(?:ist|lautet)?\s*:?\s*([+\d][\d\s/().-]{4,24})/i) ?? rest.match(/(\+?\d[\d\s/().-]{5,24})/);
  if (phoneM) {
    const p = normPhone(phoneM[1]);
    if (p) draft.phone = p;
  }
  const mailM = rest.match(/(?:e-?mail|mail)(?:-?adresse)?\s*(?:ist|lautet)?\s*:?\s*(.+?)(?=\s*,\s*(?:nummer|telefon|handy)|$)/i);
  if (mailM) {
    const e = spokenEmail(mailM[1]);
    if (isEmail(e)) draft.email = e;
  }
  return draft;
}

/** Karte für Kontakte (gleiches Format wie die übrigen Prüf-Karten) */
export function contactCardReply(d: ContactDraft): string {
  const action = { typ: 'kontakt', name: d.name, ...(d.relation ? { beziehung: d.relation } : {}), ...(d.phone ? { telefon: d.phone } : {}), ...(d.email ? { email: d.email } : {}), notfall: d.emergency };
  const check = [d.phone ? `Nummer ${phoneForCheck(d.phone)}` : '', d.email ? `E-Mail ${d.email}` : ''].filter(Boolean).join(', ');
  return (
    `Bitte prüfe den Kontakt ${d.name}${check ? ` – ${check}` : ''}. Stimmt alles, sag „Ja“ oder klick auf „Kontakt speichern“. ` +
    (!d.phone && !d.email ? 'Nummer oder E-Mail kannst du danach in den Einstellungen unter Kontakte eintragen.' : '') +
    '\n\n```jarvis-aktion\n' + JSON.stringify(action) + '\n```'
  );
}

export type ContactQuery = { kind: 'list'; emergencyOnly: boolean } | { kind: 'call'; name: string } | { kind: 'mail'; name: string };
export function parseContactQuery(text: string): ContactQuery | null {
  const t = clean(text).toLowerCase();
  if (/^(zeig|nenn|lies)( mir)? (alle )?meine (notfall-?kontakte|vertrauenspersonen)$|^wer sind meine (notfall-?kontakte|vertrauenspersonen)$/.test(t)) return { kind: 'list', emergencyOnly: true };
  if (/^(zeig|nenn|lies)( mir)? (alle )?meine kontakte$/.test(t)) return { kind: 'list', emergencyOnly: false };
  const call = t.match(/^(?:ruf|rufe)\s+(?:bitte\s+)?(.{2,40}?)\s+an$/);
  if (call) return { kind: 'call', name: call[1].replace(/^(meine?n?|die|den|der)\s+/, '') };
  const mail = t.match(/^(?:schreib|schreibe)\s+(?:eine\s+)?(?:e-?mail|mail|nachricht)\s+an\s+(.{2,40})$/);
  if (mail) return { kind: 'mail', name: mail[1].replace(/^(meine?n?|die|den|der)\s+/, '') };
  return null;
}

export function findContact(list: Contact[], name: string): Contact | null {
  const n = name.trim().toLowerCase();
  return list.find((c) => c.name.toLowerCase() === n) ?? list.find((c) => (c.relation ?? '').toLowerCase() === n) ?? list.find((c) => c.name.toLowerCase().startsWith(n)) ?? null;
}

// ---------- Notizen ----------
export type NoteCommand = { kind: 'add'; text: string } | { kind: 'list' } | { kind: 'clear' };
export function parseNoteCommand(text: string): NoteCommand | null {
  const t = clean(text);
  const low = t.toLowerCase();
  if (/^(lies|zeig|nenn)( mir)? (alle )?meine notizen( vor)?$|^was habe ich notiert$|^meine notizen$/.test(low)) return { kind: 'list' };
  if (/^(lösch(e)? alle notizen|alle notizen löschen)$/.test(low)) return { kind: 'clear' };
  // \b nach dem Auslöser: „Notizen lesen“ ist KEINE neue Notiz
  const m = t.match(/^(?:notier(?:e)?|notiz|schreib(?:e)?(?:\s+dir)?\s+auf|neue notiz|merk(?:e)? dir)\b\s*[:,]?\s*(?:dass\s+)?(.{2,500})$/i);
  if (m) return { kind: 'add', text: m[1].trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()) };
  return null;
}

// ---------- Eigener Kalender ----------
export interface EventDraft {
  title: string;
  start: string;
}
/** „Trag morgen um 10 Uhr Zahnarzt ein“ · „Neuer Termin: Freitag 14 Uhr Hausarzt“ · „Termin am 3.12. um 9 Uhr Praxisanleitung“ */
export function parseEventCommand(text: string, now = new Date()): EventDraft | null {
  const t = clean(text);
  let rest: string | null = null;
  const a = t.match(/^(?:trag(?:e)?|schreib(?:e)?)\s+(.+?)\s+(?:in\s+(?:den|meinen)\s+kalender\s+)?ein$/i);
  const b = t.match(/^(?:neuer\s+termin|termin\s+eintragen|ich\s+habe\s+einen\s+termin|termin)\s*[:,]?\s*(.+)$/i);
  if (a) rest = a[1];
  else if (b) rest = b[1];
  if (!rest) return null;
  rest = rest.replace(/\s+(?:in\s+(?:den|meinen)\s+kalender)\b/i, '').replace(/\beinen\s+termin\s+(?:bei|beim|mit|für)?\s*/i, '');
  const d = parseReminderCommand(`erinnere mich ${rest}`, now);
  if (!d) return null;
  const title = d.text.replace(/^(an\s+(den|die|das)?\s*|zum\s+|zur\s+|beim\s+|bei\s+)/i, '').trim();
  if (!title) return null;
  return { title: title.replace(/^\p{Ll}/u, (c) => c.toUpperCase()).slice(0, 120), start: d.wann };
}

export function eventCardReply(d: EventDraft): string {
  const action = { typ: 'termin', titel: d.title, start: d.start };
  return `Ich habe den Termin vorbereitet – noch nicht gespeichert. Stimmt alles, sag „Ja“ oder klick auf „In Jarvis-Kalender eintragen“.\n\n\`\`\`jarvis-aktion\n${JSON.stringify(action)}\n\`\`\``;
}

export const newId = (now = Date.now()) => Math.random().toString(36).slice(2, 10) + now.toString(36);
