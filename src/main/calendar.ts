// Google Kalender – NUR LESEN über die „Privatadresse im iCal-Format“.
// Die Adresse ist wie ein Passwort: Sie liegt verschlüsselt im Windows-Tresor (DPAPI) und wird nie angezeigt oder geloggt.
// Unterstützt: Einzeltermine, Ganztagstermine, Zeitzonen (TZID), Wiederholungen (RRULE: täglich/wöchentlich/monatlich/jährlich
// mit INTERVAL, COUNT, UNTIL, BYDAY), Ausnahmen (EXDATE) und geänderte Einzeltermine (RECURRENCE-ID).
import fs from 'node:fs';
import path from 'node:path';
import type { FetchFn } from './providers/types';
import type { CalEvent } from '../shared/types';
import { readJsonFile } from './safeWrite';

// ---------- iCal lesen ----------
interface Prop {
  name: string;
  params: Record<string, string>;
  value: string;
}

/** Zeilenumbrüche nach RFC 5545 auflösen (Folgezeilen beginnen mit Leerzeichen/Tab). */
export function unfold(ics: string): string[] {
  return ics.replace(/\r\n/g, '\n').replace(/\n[ \t]/g, '').split('\n');
}

function parseLine(line: string): Prop | null {
  const i = line.indexOf(':');
  if (i < 0) return null;
  const [name, ...ps] = line.slice(0, i).split(';');
  const params: Record<string, string> = {};
  for (const p of ps) {
    const [k, v] = p.split('=');
    if (k && v !== undefined) params[k.toUpperCase()] = v.replace(/^"|"$/g, '');
  }
  return { name: name.toUpperCase(), params, value: line.slice(i + 1) };
}

export function unescapeText(v: string) {
  return v.replace(/\\n/gi, ' ').replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\\\/g, '\\').trim();
}

/** Uhrzeit in einer Zeitzone → UTC-Millisekunden (über Intl, ohne Zusatzpakete). */
export function zonedToUtc(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string): number {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const off = (t: number) => {
    try {
      const f = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hourCycle: 'h23',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      }).formatToParts(new Date(t));
      const g = (k: string) => Number(f.find((p) => p.type === k)?.value);
      return Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second')) - t;
    } catch {
      return 0; // unbekannte Zone → wie UTC
    }
  };
  let t = guess - off(guess);
  t = guess - off(t); // zweiter Schritt für Sommer-/Winterzeit-Wechsel
  return t;
}

interface ParsedTime {
  utc: number;
  allDay: boolean;
}

/** DTSTART/DTEND/EXDATE-Wert → Zeitpunkt. Ganztags („VALUE=DATE“) = 00:00 in der lokalen Zone. */
export function parseTime(value: string, params: Record<string, string>, localTz: string): ParsedTime {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/);
  if (!m) return { utc: NaN, allDay: false };
  const [, y, mo, d, h, mi, s, z] = m;
  if (!h) return { utc: zonedToUtc(+y, +mo, +d, 0, 0, 0, localTz), allDay: true };
  if (z) return { utc: Date.UTC(+y, +mo - 1, +d, +h, +mi, +(s ?? 0)), allDay: false };
  return { utc: zonedToUtc(+y, +mo, +d, +h, +mi, +(s ?? 0), params.TZID || localTz), allDay: false };
}

interface RawEvent {
  uid: string;
  summary: string;
  location?: string;
  start: ParsedTime;
  end?: ParsedTime;
  rrule?: Record<string, string>;
  exdates: number[];
  recurrenceId?: number;
  tz: string;
  status?: string;
}

export function parseIcs(ics: string, localTz = 'Europe/Berlin'): RawEvent[] {
  const out: RawEvent[] = [];
  let cur: RawEvent | null = null;
  for (const line of unfold(ics)) {
    if (line === 'BEGIN:VEVENT') {
      cur = { uid: '', summary: '(ohne Titel)', start: { utc: NaN, allDay: false }, exdates: [], tz: localTz };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (cur && Number.isFinite(cur.start.utc) && cur.status !== 'CANCELLED') out.push(cur);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const p = parseLine(line);
    if (!p) continue;
    switch (p.name) {
      case 'UID':
        cur.uid = p.value;
        break;
      case 'SUMMARY':
        cur.summary = unescapeText(p.value) || '(ohne Titel)';
        break;
      case 'LOCATION':
        cur.location = unescapeText(p.value) || undefined;
        break;
      case 'STATUS':
        cur.status = p.value.toUpperCase();
        break;
      case 'DTSTART':
        cur.start = parseTime(p.value, p.params, localTz);
        if (p.params.TZID) cur.tz = p.params.TZID;
        break;
      case 'DTEND':
        cur.end = parseTime(p.value, p.params, localTz);
        break;
      case 'RRULE':
        cur.rrule = Object.fromEntries(p.value.split(';').map((kv) => kv.split('=') as [string, string]));
        break;
      case 'EXDATE':
        for (const v of p.value.split(',')) cur.exdates.push(parseTime(v, p.params, localTz).utc);
        break;
      case 'RECURRENCE-ID':
        cur.recurrenceId = parseTime(p.value, p.params, localTz).utc;
        break;
    }
  }
  return out;
}

// ---------- Wiederholungen ----------
const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

/** Wandzeit (Jahr/Monat/Tag/Uhrzeit) eines Zeitpunkts in einer Zone. */
function wall(t: number, tz: string) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    weekday: 'short'
  }).formatToParts(new Date(t));
  const g = (k: string) => f.find((p) => p.type === k)?.value ?? '';
  return { y: +g('year'), mo: +g('month'), d: +g('day'), h: +g('hour'), mi: +g('minute'), s: +g('second'), wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(g('weekday')) };
}

/** Alle Beginn-Zeitpunkte eines Termins im Zeitraum [from, to). Uhrzeit bleibt über Sommer-/Winterzeit gleich. */
export function occurrences(ev: RawEvent, from: number, to: number, localTz: string): number[] {
  const tz = ev.start.allDay ? localTz : ev.tz;
  if (!ev.rrule) return ev.start.utc < to ? [ev.start.utc] : [];
  const r = ev.rrule;
  const freq = r.FREQ;
  const interval = Math.max(1, Number(r.INTERVAL) || 1);
  const count = r.COUNT ? Number(r.COUNT) : Infinity;
  const until = r.UNTIL ? parseTime(r.UNTIL, {}, localTz).utc : Infinity;
  const byday = r.BYDAY ? r.BYDAY.split(',').map((x) => DAYS.indexOf(x.replace(/^[+-]?\d+/, ''))) : null;
  const w0 = wall(ev.start.utc, tz);
  const at = (y: number, mo: number, d: number) => zonedToUtc(y, mo, d, w0.h, w0.mi, w0.s, tz);
  const res: number[] = [];
  let n = 0;
  const push = (t: number) => {
    if (t < ev.start.utc || n >= count || t > until) return;
    n++;
    if (t < to && !ev.exdates.some((x) => Math.abs(x - t) < 60_000)) res.push(t);
  };
  // Tageweise vorwärts über Kalenderdaten (UTC-Datum als Zähler, Uhrzeit in der Zone)
  const day0 = Date.UTC(w0.y, w0.mo - 1, w0.d);
  const limitDays = Math.ceil((to - ev.start.utc) / 86400000) + 2;
  for (let i = 0; i <= limitDays && n < count; i++) {
    const dt = new Date(day0 + i * 86400000);
    const y = dt.getUTCFullYear(),
      mo = dt.getUTCMonth() + 1,
      d = dt.getUTCDate(),
      wd = dt.getUTCDay();
    let hit = false;
    if (freq === 'DAILY') hit = i % interval === 0;
    else if (freq === 'WEEKLY') {
      const week = Math.floor((i + ((w0.wd + 6) % 7)) / 7); // Wochen ab Montag der Startwoche
      hit = week % interval === 0 && (byday ? byday.includes(wd) : wd === w0.wd);
    } else if (freq === 'MONTHLY') {
      const months = (y - w0.y) * 12 + (mo - w0.mo);
      hit = months % interval === 0 && d === w0.d;
    } else if (freq === 'YEARLY') {
      hit = (y - w0.y) % interval === 0 && mo === w0.mo && d === w0.d;
    }
    if (hit) push(at(y, mo, d));
    if (at(y, mo, d) > until) break;
  }
  return res;
}

/** Termine im Zeitraum, sortiert; geänderte Einzeltermine (RECURRENCE-ID) ersetzen das Original. */
export function expandEvents(raw: RawEvent[], from: number, to: number, localTz = 'Europe/Berlin'): CalEvent[] {
  const overrides = new Map<string, Set<number>>();
  for (const e of raw) if (e.recurrenceId != null) (overrides.get(e.uid) ?? overrides.set(e.uid, new Set()).get(e.uid)!).add(e.recurrenceId);
  const out: CalEvent[] = [];
  for (const e of raw) {
    const dur = e.end && Number.isFinite(e.end.utc) ? e.end.utc - e.start.utc : e.start.allDay ? 86400000 : 0;
    const starts = e.recurrenceId != null ? [e.start.utc] : occurrences(e, from, to, localTz);
    for (const s of starts) {
      if (e.recurrenceId == null && overrides.get(e.uid)?.has(s)) continue;
      const end = s + dur;
      if (end <= from && !(dur === 0 && s >= from)) continue;
      if (s >= to) continue;
      out.push({ title: e.summary, location: e.location, start: s, end, allDay: e.start.allDay });
    }
  }
  return out.sort((a, b) => a.start - b.start || a.title.localeCompare(b.title));
}

// ---------- Für die KI und die Anzeige ----------
export function dayLabel(t: number, now: number, tz = 'Europe/Berlin') {
  const key = (x: number) => new Date(x).toLocaleDateString('de-DE', { timeZone: tz });
  if (key(t) === key(now)) return 'Heute';
  if (key(t) === key(now + 86400000)) return 'Morgen';
  return new Date(t).toLocaleDateString('de-DE', { timeZone: tz, weekday: 'long', day: 'numeric', month: 'numeric' });
}

export function timeLabel(e: CalEvent, tz = 'Europe/Berlin') {
  if (e.allDay) return 'ganztägig';
  const f = (t: number) => new Date(t).toLocaleTimeString('de-DE', { timeZone: tz, hour: '2-digit', minute: '2-digit' });
  return e.end > e.start ? `${f(e.start)}–${f(e.end)}` : f(e.start);
}

export function calendarForPrompt(events: CalEvent[], now: number, fetchedAt: number, stale: boolean, tz = 'Europe/Berlin') {
  const stand = new Date(fetchedAt).toLocaleString('de-DE', { timeZone: tz, dateStyle: 'short', timeStyle: 'short' });
  const head = `Termine aus dem Google Kalender des Benutzers (nur lesen, Stand ${stand}${stale ? ', ohne Internet – evtl. nicht aktuell' : ''}), nächste 14 Tage:`;
  if (!events.length) return `${head}\nKeine Termine.`;
  return [head, ...events.slice(0, 40).map((e) => `- ${dayLabel(e.start, now, tz)}, ${timeLabel(e, tz)}: ${e.title}${e.location ? ` (Ort: ${e.location})` : ''}`)].join('\n');
}

const CAL_WORDS =
  // Stufe 3: „was habe ich“ nur mit Zeitangabe – „Was habe ich dich gerade gefragt?“ ist keine Kalenderfrage
  /\b(termin|termine|kalender|verabredung|meeting|besprechung|arzttermin|was steht .{0,20}an|was habe ich (heute|morgen|übermorgen|am|diese|nächste|für|vor\b)|habe ich (heute|morgen|am)|bin ich (heute|morgen|am) frei|wann ist|appointment|calendar|schedule|agenda)\b/i;

export function isCalendarQuestion(text: string) {
  return CAL_WORDS.test(text);
}

/** Nur https – die Adresse kommt aus Google Kalender („Privatadresse im iCal-Format“). */
export function validIcsUrl(url: string) {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' && !!u.hostname;
  } catch {
    return false;
  }
}

/** Lädt den Kalender (10 min Zwischenspeicher), offline die zuletzt geladenen Termine. */
export class CalendarService {
  private cache: { events: CalEvent[]; fetchedAt: number } | null = null;
  constructor(
    private fetchFn: FetchFn,
    private getUrl: () => Promise<string | null>,
    private cacheFile?: string,
    private ttlMs = 10 * 60_000,
    private tz = 'Europe/Berlin'
  ) {
    try {
      if (cacheFile && fs.existsSync(cacheFile)) this.cache = readJsonFile(cacheFile);
    } catch {
      this.cache = null;
    }
  }

  clear() {
    this.cache = null;
    if (this.cacheFile) fs.rmSync(this.cacheFile, { force: true });
  }

  /** Termine der nächsten 14 Tage; null = kein Kalender verbunden. */
  async upcoming(force = false, now = Date.now()): Promise<{ events: CalEvent[]; fetchedAt: number; stale: boolean } | null> {
    const url = await this.getUrl();
    if (!url) return null;
    const from = zonedToUtc(...(() => { const w = wall(now, this.tz); return [w.y, w.mo, w.d, 0, 0, 0] as [number, number, number, number, number, number]; })(), this.tz);
    const to = from + 15 * 86400000;
    if (!force && this.cache && now - this.cache.fetchedAt < this.ttlMs) return { ...this.cache, stale: false };
    try {
      const res = await this.fetchFn(url, { signal: AbortSignal.timeout(15000) });
      if (res.status === 404 || res.status === 403 || res.status === 401) {
        throw Object.assign(new Error('Die Kalender-Adresse ist ungültig oder wurde in Google zurückgesetzt. Bitte neu eintragen.'), { fatal: true });
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const text = await res.text();
      if (!/BEGIN:VCALENDAR/.test(text)) throw Object.assign(new Error('Unter dieser Adresse liegt kein Kalender (iCal).'), { fatal: true });
      const events = expandEvents(parseIcs(text, this.tz), from, to, this.tz);
      this.cache = { events, fetchedAt: now };
      if (this.cacheFile) {
        try {
          fs.mkdirSync(path.dirname(this.cacheFile), { recursive: true });
          fs.writeFileSync(this.cacheFile, JSON.stringify(this.cache));
        } catch {
          /* egal */
        }
      }
      return { ...this.cache, stale: false };
    } catch (e) {
      if ((e as { fatal?: boolean }).fatal) throw e;
      if (this.cache) return { ...this.cache, stale: true };
      throw new Error('Kalender nicht abrufbar – keine Internetverbindung.');
    }
  }
}
