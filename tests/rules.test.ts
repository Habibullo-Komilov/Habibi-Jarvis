import { describe, expect, it } from 'vitest';
import { cleanRules, describeRule, dueTimeRules, isRulesListCommand, isSafeRuleText, parseRuleCommand, rulesFor, type Rule } from '../src/shared/rules';

const ok = (t: string) => {
  const p = parseRuleCommand(t);
  if (!p || 'error' in p) throw new Error(`nicht erkannt: ${t} → ${JSON.stringify(p)}`);
  return p.rule;
};

describe('0.78 Wenn-Dann-Regeln – Verstehen', () => {
  it('Uhrzeit-Regeln', () => {
    expect(ok('Jeden Tag um 7 Uhr: lies mir das Morgen-Briefing vor')).toEqual({ trigger: { kind: 'time', time: '07:00', days: [] }, action: { kind: 'briefing', which: 'morgen' }, on: true });
    expect(ok('Wochentags um 6:30 sag: Zeit für die Frühschicht')).toMatchObject({ trigger: { time: '06:30', days: [1, 2, 3, 4, 5] }, action: { kind: 'say', text: 'Zeit für die Frühschicht' } });
    expect(ok('Jeden Freitag um 18 Uhr zeig die Einkaufsliste')).toMatchObject({ trigger: { time: '18:00', days: [5] }, action: { kind: 'ask', text: 'zeig die Einkaufsliste' } });
    expect(ok('Sonntags um 20.15 Abend-Zusammenfassung')).toMatchObject({ trigger: { time: '20:15', days: [0] }, action: { kind: 'briefing', which: 'abend' } });
    expect(ok('Am Wochenende um 9 Uhr: wie wird das Wetter?')).toMatchObject({ trigger: { days: [0, 6] }, action: { kind: 'ask', text: 'wie wird das Wetter?' } });
    expect(ok('Jarvis, Regel: jeden Abend um 21 Uhr sag Tabletten-Box für morgen richten')).toMatchObject({ trigger: { time: '21:00', days: [] }, action: { kind: 'say' } });
  });
  it('Start- und Online-Regeln', () => {
    expect(ok('Wenn ich Jarvis starte, zeig die Einkaufsliste')).toMatchObject({ trigger: { kind: 'start' }, action: { kind: 'ask', text: 'zeig die Einkaufsliste' } });
    expect(ok('Wenn das Internet wieder da ist, habe ich neue Mails?')).toMatchObject({ trigger: { kind: 'online' }, action: { kind: 'ask', text: 'habe ich neue Mails?' } });
  });
  it('Sicherheit: nichts senden, löschen, ausschalten, kaufen – Erinnerungen bleiben bei den Erinnerungen', () => {
    for (const t of [
      'Jeden Tag um 8 Uhr schick Mama eine Mail',
      'Jeden Freitag um 18 Uhr lösch die Werbung',
      'Jeden Tag um 23 Uhr fahr den Computer herunter',
      'Wenn ich Jarvis starte, bestell Milch',
      'Jeden Monat… nein: jeden Tag um 9 Uhr überweis 50 Euro',
      'Wenn das Internet wieder da ist, lade das Video hoch'
    ]) {
      const p = parseRuleCommand(t);
      if (p) expect(p).toHaveProperty('error');
    }
    expect(parseRuleCommand('Erinnere mich jeden Tag um 8 Uhr an die Tabletten')).toBeNull();
    expect(parseRuleCommand('Wie wird das Wetter?')).toBeNull();
    expect(parseRuleCommand('Jeden Tag um 25 Uhr sag hallo')).toEqual({ error: 'Die Uhrzeit habe ich nicht verstanden.' });
    expect(isSafeRuleText('zeig die Einkaufsliste')).toBe(true);
    expect(isSafeRuleText('Notfall')).toBe(false);
  });
  it('Beschreibung', () => {
    expect(describeRule(ok('Wochentags um 6:30 sag: Los gehts'))).toBe('Wochentags um 06:30 Uhr: sagen: „Los gehts“');
    expect(describeRule(ok('Jeden Freitag um 18 Uhr zeig die Einkaufsliste'))).toBe('Fr um 18:00 Uhr: „zeig die Einkaufsliste“');
    expect(isRulesListCommand('Zeig meine Regeln')).toBe(true);
    expect(isRulesListCommand('Welche Regeln habe ich?')).toBe(true);
  });
});

describe('0.78 Wenn-Dann-Regeln – Zeitplan', () => {
  const mk = (time: string, days: number[] = [], extra: Partial<Rule> = {}): Rule => ({ id: time, trigger: { kind: 'time', time, days }, action: { kind: 'say', text: 'x' }, on: true, createdAt: 0, ...extra });
  const fri = (h: number, m: number) => new Date(2026, 11, 4, h, m); // Freitag, 4.12.2026
  it('läuft ab der Zeit, höchstens 15 Minuten zu spät, einmal am Tag', () => {
    const r = mk('18:00');
    expect(dueTimeRules([r], fri(17, 59))).toEqual([]);
    expect(dueTimeRules([r], fri(18, 0))).toEqual([r]);
    expect(dueTimeRules([r], fri(18, 15))).toEqual([r]);
    expect(dueTimeRules([r], fri(18, 16))).toEqual([]); // Laptop war aus → nicht Stunden später nachholen
    expect(dueTimeRules([{ ...r, lastRun: '2026-12-04' }], fri(18, 1))).toEqual([]);
  });
  it('Wochentage und Aus-Schalter', () => {
    expect(dueTimeRules([mk('18:00', [5])], fri(18, 0))).toHaveLength(1);
    expect(dueTimeRules([mk('18:00', [1])], fri(18, 0))).toHaveLength(0);
    expect(dueTimeRules([mk('18:00', [], { on: false })], fri(18, 0))).toHaveLength(0);
  });
  it('Start/Online-Regeln und Prüfung gespeicherter Regeln', () => {
    const start: Rule = { id: 's', trigger: { kind: 'start' }, action: { kind: 'ask', text: 'zeig die Einkaufsliste' }, on: true, createdAt: 1 };
    expect(rulesFor([start, mk('07:00')], 'start')).toEqual([start]);
    expect(cleanRules([start, { ...start, id: 'b', action: { kind: 'ask', text: 'lösch alle Mails' } }, { id: 'c' }, 'kaputt'])).toEqual([start]);
    expect(cleanRules({})).toEqual([]);
  });
});
