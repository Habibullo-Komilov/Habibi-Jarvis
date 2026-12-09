import { describe, expect, it } from 'vitest';
import {
  CalendarService,
  calendarForPrompt,
  expandEvents,
  isCalendarQuestion,
  parseIcs,
  unfold,
  validIcsUrl,
  zonedToUtc
} from '../src/main/calendar';

const TZ = 'Europe/Berlin';
const ics = (events: string) => `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//Google Inc//Google Calendar 70.9054//EN\r\n${events}END:VCALENDAR\r\n`;
const ev = (lines: string) => `BEGIN:VEVENT\r\n${lines.trim().split('\n').map((l) => l.trim()).join('\r\n')}\r\nEND:VEVENT\r\n`;
const berlin = (t: number) => new Date(t).toLocaleString('de-DE', { timeZone: TZ, weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const NOV24 = zonedToUtc(2026, 11, 24, 0, 0, 0, TZ);
const WEEKS2 = NOV24 + 15 * 86400000;

describe('iCal lesen', () => {
  it('Zeitzonen: Winterzeit (UTC+1) und Sommerzeit (UTC+2)', () => {
    expect(new Date(zonedToUtc(2026, 11, 24, 9, 0, 0, TZ)).toISOString()).toBe('2026-11-24T08:00:00.000Z');
    expect(new Date(zonedToUtc(2026, 7, 1, 9, 0, 0, TZ)).toISOString()).toBe('2026-07-01T07:00:00.000Z');
  });

  it('gefaltete Zeilen, Sonderzeichen, Ort, abgesagte Termine', () => {
    expect(unfold('SUMMARY:Lan\r\n ger Titel')).toEqual(['SUMMARY:Langer Titel']);
    const raw = parseIcs(
      ics(
        ev(`UID:a
          DTSTART;TZID=Europe/Berlin:20261124T093000
          DTEND;TZID=Europe/Berlin:20261124T103000
          SUMMARY:Zahnarzt\\, Kontrolle
          LOCATION:Praxis Dr. Weber\\, Hauptstr. 5`) +
          ev(`UID:b
          DTSTART:20261124T120000Z
          SUMMARY:Abgesagt
          STATUS:CANCELLED`)
      )
    );
    expect(raw).toHaveLength(1);
    const [e] = expandEvents(raw, NOV24, WEEKS2);
    expect(e.title).toBe('Zahnarzt, Kontrolle');
    expect(e.location).toBe('Praxis Dr. Weber, Hauptstr. 5');
    expect(berlin(e.start)).toBe('Di., 24.11., 09:30');
    expect(e.end - e.start).toBe(3600000);
  });

  it('Ganztagstermine (VALUE=DATE) und UTC-Zeiten', () => {
    const out = expandEvents(
      parseIcs(
        ics(
          ev(`UID:g
            DTSTART;VALUE=DATE:20261125
            DTEND;VALUE=DATE:20261126
            SUMMARY:Geburtstag Mama`) +
            ev(`UID:u
            DTSTART:20261126T150000Z
            DTEND:20261126T160000Z
            SUMMARY:Telefonat`)
        )
      ),
      NOV24,
      WEEKS2
    );
    expect(out.map((e) => [e.title, e.allDay, berlin(e.start)])).toEqual([
      ['Geburtstag Mama', true, 'Mi., 25.11., 00:00'],
      ['Telefonat', false, 'Do., 26.11., 16:00']
    ]);
  });

  it('wöchentlich mit BYDAY, Ausnahme (EXDATE) und verschobenem Einzeltermin (RECURRENCE-ID)', () => {
    const out = expandEvents(
      parseIcs(
        ics(
          ev(`UID:w
            DTSTART;TZID=Europe/Berlin:20261102T180000
            DTEND;TZID=Europe/Berlin:20261102T193000
            RRULE:FREQ=WEEKLY;BYDAY=MO,TH
            EXDATE;TZID=Europe/Berlin:20261126T180000
            SUMMARY:Deutschkurs`) +
            ev(`UID:w
            RECURRENCE-ID;TZID=Europe/Berlin:20261130T180000
            DTSTART;TZID=Europe/Berlin:20261130T200000
            DTEND;TZID=Europe/Berlin:20261130T213000
            SUMMARY:Deutschkurs (verschoben)`)
        )
      ),
      NOV24,
      WEEKS2
    );
    expect(out.map((e) => `${berlin(e.start)} ${e.title}`)).toEqual([
      // 26.11. (Do) fällt aus (EXDATE)
      'Mo., 30.11., 20:00 Deutschkurs (verschoben)',
      'Do., 03.12., 18:00 Deutschkurs',
      'Mo., 07.12., 18:00 Deutschkurs'
      // 10.12. liegt hinter dem Zeitfenster (bis 09.12., 00:00)
    ]);
  });

  it('täglich mit COUNT, monatlich, jährlich, UNTIL in der Vergangenheit', () => {
    const out = expandEvents(
      parseIcs(
        ics(
          ev(`UID:d
            DTSTART;TZID=Europe/Berlin:20261123T080000
            RRULE:FREQ=DAILY;COUNT=3
            SUMMARY:Tabletten`) +
            ev(`UID:m
            DTSTART;TZID=Europe/Berlin:20260901T100000
            RRULE:FREQ=MONTHLY
            SUMMARY:Miete`) +
            ev(`UID:y
            DTSTART;VALUE=DATE:20101205
            RRULE:FREQ=YEARLY
            SUMMARY:Hochzeitstag`) +
            ev(`UID:x
            DTSTART;TZID=Europe/Berlin:20260101T100000
            RRULE:FREQ=WEEKLY;UNTIL=20260301T000000Z
            SUMMARY:Altes Training`)
        )
      ),
      NOV24,
      WEEKS2
    );
    expect(out.map((e) => `${berlin(e.start)} ${e.title}`)).toEqual([
      'Di., 24.11., 08:00 Tabletten', // 23.11. vor dem Zeitraum, 3 Termine insgesamt
      'Mi., 25.11., 08:00 Tabletten',
      'Di., 01.12., 10:00 Miete',
      'Sa., 05.12., 00:00 Hochzeitstag'
    ]);
  });

  it('Wiederholung über die Zeitumstellung behält die Uhrzeit', () => {
    const from = zonedToUtc(2026, 3, 26, 0, 0, 0, TZ);
    const out = expandEvents(
      parseIcs(ics(ev(`UID:z\nDTSTART;TZID=Europe/Berlin:20260320T090000\nRRULE:FREQ=DAILY\nSUMMARY:Morgenrunde`))),
      from,
      from + 4 * 86400000
    );
    expect(out.map((e) => berlin(e.start).slice(-5))).toEqual(['09:00', '09:00', '09:00', '09:00']);
  });
});

describe('Kalender für Jarvis', () => {
  it('Text für die KI: Heute/Morgen, Uhrzeit, Ort', () => {
    const now = zonedToUtc(2026, 11, 24, 8, 0, 0, TZ);
    const t = calendarForPrompt(
      [
        { title: 'Zahnarzt', location: 'Praxis', start: zonedToUtc(2026, 11, 24, 9, 30, 0, TZ), end: zonedToUtc(2026, 11, 24, 10, 30, 0, TZ), allDay: false },
        { title: 'Geburtstag', start: zonedToUtc(2026, 11, 25, 0, 0, 0, TZ), end: zonedToUtc(2026, 11, 26, 0, 0, 0, TZ), allDay: true }
      ],
      now,
      now,
      false
    );
    expect(t).toContain('- Heute, 09:30–10:30: Zahnarzt (Ort: Praxis)');
    expect(t).toContain('- Morgen, ganztägig: Geburtstag');
    expect(calendarForPrompt([], now, now, true)).toMatch(/ohne Internet[\s\S]*Keine Termine/);
  });

  it('erkennt Kalenderfragen', () => {
    expect(isCalendarQuestion('Was steht morgen an?')).toBe(true);
    expect(isCalendarQuestion('Habe ich heute einen Termin?')).toBe(true);
    expect(isCalendarQuestion('Bin ich am Freitag frei?')).toBe(false); // „am Freitag“ ohne Muster – bewusst vorsichtig
    expect(isCalendarQuestion('Was habe ich nächste Woche vor?')).toBe(true);
    expect(isCalendarQuestion('Erkläre mir Photosynthese')).toBe(false);
  });

  it('nur https-Adressen', () => {
    expect(validIcsUrl('https://calendar.google.com/calendar/ical/x%40gmail.com/private-abc/basic.ics')).toBe(true);
    expect(validIcsUrl('http://calendar.google.com/x.ics')).toBe(false);
    expect(validIcsUrl('Termine')).toBe(false);
  });
});

describe('Kalender-Dienst', () => {
  const ICS = ics(ev(`UID:a\nDTSTART;TZID=Europe/Berlin:20261124T093000\nSUMMARY:Zahnarzt`));
  it('ohne Adresse → nicht verbunden', async () => {
    const svc = new CalendarService((async () => new Response(ICS)) as typeof fetch, async () => null);
    expect(await svc.upcoming()).toBeNull();
  });
  it('lädt, nutzt Zwischenspeicher, offline die letzten Termine', async () => {
    let calls = 0;
    let offline = false;
    const svc = new CalendarService(
      (async () => {
        calls++;
        if (offline) throw new TypeError('fetch failed');
        return new Response(ICS);
      }) as typeof fetch,
      async () => 'https://calendar.example/x.ics'
    );
    const now = zonedToUtc(2026, 11, 24, 8, 0, 0, TZ);
    expect((await svc.upcoming(false, now))!.events[0].title).toBe('Zahnarzt');
    await svc.upcoming(false, now + 60_000);
    expect(calls).toBe(1);
    offline = true;
    const r = await svc.upcoming(true, now + 3600_000);
    expect(r!.stale).toBe(true);
  });
  it('zurückgesetzte Adresse (404) oder keine iCal-Datei → klare Meldung', async () => {
    const s404 = new CalendarService((async () => new Response('nope', { status: 404 })) as typeof fetch, async () => 'https://x/y.ics');
    await expect(s404.upcoming()).rejects.toThrow(/ungültig oder wurde in Google zurückgesetzt/);
    const html = new CalendarService((async () => new Response('<html>')) as typeof fetch, async () => 'https://x/y.ics');
    await expect(html.upcoming()).rejects.toThrow(/kein Kalender/);
  });
});
