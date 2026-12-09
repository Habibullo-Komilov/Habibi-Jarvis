import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { honestyGuard, parseReminderCommand, reminderCardReply } from '../src/shared/reminderParse';
import { extractActions } from '../src/shared/actions';
import { ReminderStore } from '../src/main/reminders';

// Mittwoch, 25.11.2026, 14:00 Uhr (Ortszeit)
const NOW = new Date(2026, 10, 25, 14, 0, 0);
const p = (t: string) => parseReminderCommand(t, NOW);

describe('Erinnerung ohne KI erkennen', () => {
  const cases: [string, string, string][] = [
    ['Erinnere mich morgen um 9 Uhr an den Zahnarzt.', 'Den Zahnarzt', '2026-11-26T09:00'],
    ['Jarvis, erinnere mich morgen um 9 an den Zahnarzt', 'Den Zahnarzt', '2026-11-26T09:00'],
    ['Erinnere mich in 20 Minuten an den Kuchen', 'Den Kuchen', '2026-11-25T14:20'],
    ['erinnere mich in einer Stunde daran, dass ich Mama anrufe', 'Ich Mama anrufe', '2026-11-25T15:00'],
    ['Erinnere mich in einer halben Stunde an die Wäsche', 'Die Wäsche', '2026-11-25T14:30'],
    ['Erinnere mich am Freitag um 14:30 an das Meeting', 'Das Meeting', '2026-11-27T14:30'],
    ['Erinnere mich übermorgen an die Steuererklärung', 'Die Steuererklärung', '2026-11-27T09:00'],
    ['Erinnere mich um 18 Uhr an die Tabletten', 'Die Tabletten', '2026-11-25T18:00'],
    ['Erinnere mich um 9 Uhr an die Tabletten', 'Die Tabletten', '2026-11-26T09:00'], // 9 Uhr schon vorbei → morgen
    ['Erinnere mich heute um 7 Uhr abends an das Training', 'Das Training', '2026-11-25T19:00'],
    ['Erinnere mich am 3.12. um 10 Uhr an den Termin beim Amt', 'Den Termin beim Amt', '2026-12-03T10:00'],
    ['Erinnere mich am 15.01.2027 an die Versicherung', 'Die Versicherung', '2027-01-15T09:00'],
    ['Bitte erinnere mich morgen früh um 7 an den Bus', 'Den Bus', '2026-11-26T07:00'],
    ['Erinnere mich um halb 9 an das Frühstück', 'Das Frühstück', '2026-11-26T08:30'],
    ['Erinnere mich am nächsten Montag an den Arzt', 'Den Arzt', '2026-11-30T09:00']
  ];
  for (const [input, text, wann] of cases)
    it(input, () => {
      expect(p(input)).toEqual({ text, wann });
    });
  it('Wiederholung: jeden Tag um 8 Uhr', () => {
    expect(p('Erinnere mich jeden Tag um 8 Uhr an die Tabletten')).toEqual({ text: 'Die Tabletten', wann: '2026-11-26T08:00', wiederholen: 'täglich' });
  });
  it('ohne Zeit oder ohne Inhalt → null (dann fragt Jarvis die KI)', () => {
    expect(p('Erinnere mich an den Zahnarzt')).toBeNull();
    expect(p('Erinnere mich morgen')).toBeNull();
    expect(p('Woran soll ich dich erinnern?')).toBeNull();
    expect(p('Wann ist mein Zahnarzttermin?')).toBeNull();
    expect(p('Erinnere mich um 25 Uhr an X')).toBeNull();
  });
  it('die Karte ist eine gültige Aktion und sagt ehrlich „noch nicht gespeichert“', () => {
    const reply = reminderCardReply(p('Erinnere mich morgen um 9 Uhr an den Zahnarzt')!);
    const { clean, actions } = extractActions(reply);
    expect(actions).toEqual([{ typ: 'erinnerung', text: 'Den Zahnarzt', wann: '2026-11-26T09:00', frist: false }]);
    expect(clean).toMatch(/noch nicht gespeichert/);
  });
});

describe('Ehrlichkeits-Wächter', () => {
  const ask = 'Erinnere mich morgen an den Zahnarzt';
  it('Offline-KI: „festgehalten“ ohne Karte → Warnung', () => {
    const out = honestyGuard(ask, 'Gut, Alex – das habe ich für dich festgehalten.');
    expect(out).toMatch(/NICHTS gespeichert/);
  });
  it('Online-KI mit Karte → unverändert', () => {
    const r = 'Ich habe die Erinnerung vorbereitet.\n```jarvis-aktion\n{"typ":"erinnerung","text":"Zahnarzt","wann":"2026-11-26T09:00"}\n```';
    expect(honestyGuard(ask, r)).toBe(r);
  });
  it('ehrliche Antwort ohne Behauptung → unverändert; andere Themen → unverändert', () => {
    expect(honestyGuard(ask, 'Um wie viel Uhr soll ich dich erinnern?')).toBe('Um wie viel Uhr soll ich dich erinnern?');
    expect(honestyGuard('Was ist die Hauptstadt von Frankreich?', 'Paris. Ich habe es notiert.')).toBe('Paris. Ich habe es notiert.');
  });
});

describe('Speichern wird nachgeprüft', () => {
  it('verifySaved findet die gespeicherte Erinnerung in der Datei', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-rem-'));
    const s = new ReminderStore(dir);
    const r = s.add('Zahnarzt', Date.now() + 3_600_000);
    expect(s.verifySaved(r.id)).toBe(true);
    expect(s.verifySaved('gibt-es-nicht')).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
