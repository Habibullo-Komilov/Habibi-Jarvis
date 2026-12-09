// Erinnerungen und Fristen – nur lokal auf dem Laptop (reminders.json im App-Datenordner).
// Erinnerung: Benachrichtigung zum Zeitpunkt. Frist: zusätzlich einen Tag vorher.
import fs from 'node:fs';
import path from 'node:path';
import type { Reminder, ReminderRepeat } from '../shared/types';
import { repeatText } from '../shared/repeat';
import { readJsonFile, writeJsonAtomic } from './safeWrite';
export { repeatText };

export const DAY = 86400000;

export class ReminderStore {
  private file: string;
  constructor(dir: string) {
    this.file = path.join(dir, 'reminders.json');
  }

  all(): Reminder[] {
    try {
      const r = readJsonFile(this.file);
      return Array.isArray(r) ? r : [];
    } catch {
      return [];
    }
  }

  private write(list: Reminder[]) {
    writeJsonAtomic(this.file, list);
  }

  add(
    text: string,
    due: number,
    kind: Reminder['kind'] = 'erinnerung',
    now = Date.now(),
    extra: { repeat?: ReminderRepeat; category?: Reminder['category'] } = {}
  ): Reminder {
    const r: Reminder = { id: Math.random().toString(36).slice(2) + now.toString(36), text: text.trim().slice(0, 300), due, kind, done: false, createdAt: now };
    if (extra.category) r.category = extra.category;
    if (extra.repeat) {
      r.repeat = extra.repeat;
      // erster Termin liegt in der Vergangenheit oder außerhalb des Zeitfensters → nächsten passenden nehmen
      if (due <= now || !inWindow(due, extra.repeat)) r.due = nextOccurrence(due, extra.repeat, Math.max(now, due - 1), true);
    }
    // Frist liegt weniger als einen Tag entfernt → Vorwarnung gilt als erledigt
    if (kind === 'frist' && due - DAY <= now) r.preNotified = true;
    this.write([...this.all(), r]);
    return r;
  }

  /** P3: Steht die Erinnerung wirklich in der Datei? (frisch von der Festplatte gelesen) */
  verifySaved(id: string): boolean {
    return this.all().some((x) => x.id === id);
  }

  /** „Erledigt“: einmalige Erinnerung abhaken; wiederkehrende nur für diesmal (nächster Termin bleibt geplant). */
  markDone(id: string, now = Date.now()) {
    const list = this.all();
    const r = list.find((x) => x.id === id);
    if (!r) return;
    r.doneAt = now;
    if (r.repeat) {
      // nächster Termin ist schon fällig oder sehr nah (unter 30 min) → gilt als erledigt, übernächsten planen
      if (r.due - now < 30 * 60_000) r.due = nextOccurrence(r.due, r.repeat, now + 30 * 60_000);
    } else r.done = true;
    this.write(list);
  }

  update(id: string, patch: Partial<Reminder>) {
    this.write(this.all().map((r) => (r.id === id ? { ...r, ...patch } : r)));
  }

  remove(id: string) {
    this.write(this.all().filter((r) => r.id !== id));
  }

  /** Offene Erinnerungen, sortiert; erledigte älter als 7 Tage fallen weg. */
  upcoming(now = Date.now()): Reminder[] {
    return this.all()
      .filter((r) => !r.done || r.due > now - 7 * DAY)
      .filter((r) => !r.done)
      .sort((a, b) => a.due - b.due);
  }

  /** Was jetzt gemeldet werden muss (fällig oder Frist-Vorwarnung). Markiert die Meldung gleich. */
  takeDue(now = Date.now()): { r: Reminder; early: boolean }[] {
    const out: { r: Reminder; early: boolean }[] = [];
    const list = this.all();
    let changed = false;
    for (const r of list) {
      if (r.done) continue;
      if (!r.notified && r.due <= now) {
        out.push({ r: { ...r }, early: false });
        if (r.repeat) {
          // wiederkehrend: gleich den nächsten Termin planen (verpasste werden nicht nachgeholt)
          r.due = nextOccurrence(r.due, r.repeat, now);
        } else {
          r.notified = true;
          r.preNotified = true;
        }
        changed = true;
      } else if (r.kind === 'frist' && !r.preNotified && r.due - DAY <= now) {
        r.preNotified = true;
        out.push({ r, early: true });
        changed = true;
      }
    }
    if (changed) this.write(list);
    return out;
  }
}

const hm = (t: string | undefined, def: number) => {
  const m = t?.match(/^(\d{1,2}):(\d{2})$/);
  return m ? +m[1] * 60 + +m[2] : def;
};
const minutesOfDay = (t: number) => {
  const d = new Date(t);
  return d.getHours() * 60 + d.getMinutes();
};

/** Liegt der Zeitpunkt im erlaubten Tagesfenster (nur bei „alle N Stunden“)? */
export function inWindow(t: number, rep: ReminderRepeat) {
  if (rep.every !== 'hours') return true;
  const m = minutesOfDay(t);
  return m >= hm(rep.from, 0) && m <= hm(rep.until, 24 * 60 - 1);
}

/**
 * Nächster Termin einer Wiederholung nach „after“ (Ortszeit, Sommer-/Winterzeit-fest).
 * includeStart: „prev“ selbst zählt mit, wenn er passt (beim Anlegen).
 */
export function nextOccurrence(prev: number, rep: ReminderRepeat, after: number, includeStart = false): number {
  if (includeStart && prev > after && inWindow(prev, rep)) return prev;
  const d = new Date(prev);
  if (rep.every === 'day' || rep.every === 'week') {
    const step = rep.every === 'day' ? 1 : 7;
    do d.setDate(d.getDate() + step);
    while (d.getTime() <= after);
    return d.getTime();
  }
  const h = Math.max(1, Math.min(12, Math.round(rep.hours ?? 2)));
  const from = hm(rep.from, 0);
  const until = hm(rep.until, 24 * 60 - 1);
  for (let i = 0; i < 5000; i++) {
    d.setHours(d.getHours() + h);
    const m = minutesOfDay(d.getTime());
    if (m > until || m < from) {
      // außerhalb des Fensters → (nächster) Tag zur Startzeit
      if (m > until) d.setDate(d.getDate() + 1);
      d.setHours(Math.floor(from / 60), from % 60, 0, 0);
    }
    if (d.getTime() > after) return d.getTime();
  }
  return after + h * 3600_000;
}


/** Wandzeit „JJJJ-MM-TTTHH:MM“ (deutsche Ortszeit des Laptops) → Zeitpunkt. Nur Datum = 09:00 Uhr. */
export function parseLocal(s: string): number {
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
  if (!m) return NaN;
  return new Date(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 9, m[5] ? +m[5] : 0).getTime();
}

export function whenText(t: number, now = Date.now()) {
  const d = new Date(t);
  const key = (x: Date) => x.toDateString();
  const time = d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  if (key(d) === key(new Date(now))) return `heute ${time}`;
  if (key(d) === key(new Date(now + DAY))) return `morgen ${time}`;
  return `${d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' })} ${time}`;
}

export function remindersForPrompt(list: Reminder[], now = Date.now()) {
  if (!list.length) return 'Erinnerungen und Fristen des Benutzers: keine offenen.';
  return [
    'Offene Erinnerungen und Fristen des Benutzers (lokal gespeichert):',
    ...list
      .slice(0, 30)
      .map(
        (r) =>
          `- ${r.kind === 'frist' ? 'FRIST' : r.category === 'medikament' ? 'Medikament' : r.category === 'wasser' ? 'Wasser' : 'Erinnerung'} ${whenText(r.due, now)}${
            r.repeat ? ` (${repeatText(r.repeat)})` : ''
          }${r.due < now ? ' (ÜBERFÄLLIG)' : ''}: ${r.text}`
      )
  ].join('\n');
}

const REM_WORDS = /\b(erinner\w*|medikament\w*|tablette\w*|pille\w*|trinken|frist\w*|deadline|termin(e)? .*(vergessen|merken)|was muss ich|bis wann|fällig\w*|merk dir|vergiss nicht)\b/i;
/** Für die Abend-Zusammenfassung: heute erledigte Erinnerungen */
export function doneTodayForPrompt(list: Reminder[], now = Date.now()) {
  const today = new Date(now).toDateString();
  const done = list.filter((r) => (r.done || r.repeat) && r.doneAt && new Date(r.doneAt).toDateString() === today);
  if (!done.length) return 'Heute erledigte Erinnerungen: keine.';
  return ['Heute erledigte Erinnerungen:', ...done.slice(0, 20).map((r) => `- ${r.text}`)].join('\n');
}

export const isReminderQuestion = (t: string) => REM_WORDS.test(t);
