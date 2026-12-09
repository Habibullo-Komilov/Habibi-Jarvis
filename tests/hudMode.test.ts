import { describe, expect, it } from 'vitest';
import { decideMode, parseModeCommand, yearLeft } from '../src/shared/hudMode';

const base = { battery: { level: 0.9, charging: false }, diskFree: 50 * 1024 ** 3, cpuHighLong: false, online: true, aiAvailable: true, manual: null };

describe('Desktop-Modi (Teil 6)', () => {
  it('Normal, Warnung, Notfall nach Lage', () => {
    expect(decideMode(base).mode).toBe('normal');
    expect(decideMode({ ...base, battery: { level: 0.12, charging: false } }).mode).toBe('warn');
    expect(decideMode({ ...base, battery: { level: 0.12, charging: true } }).mode).toBe('normal');
    // 0.95: fast leerer Akku / fast volle Platte sind Warnungen, KEIN Notfall mehr
    expect(decideMode({ ...base, battery: { level: 0.03, charging: false } }).mode).toBe('warn');
    expect(decideMode({ ...base, diskFree: 10 * 1024 ** 3 }).mode).toBe('warn');
    expect(decideMode({ ...base, diskFree: 3 * 1024 ** 3 }).mode).toBe('warn');
    expect(decideMode({ ...base, online: false }).mode).toBe('warn');
    expect(decideMode({ ...base, cpuHighLong: true }).mode).toBe('warn');
  });
  it('Wahl des Inhabers', () => {
    expect(decideMode({ ...base, manual: 'alarm' }).reason).toMatch(/112/);
    expect(decideMode({ ...base, manual: 'focus' }).mode).toBe('focus');
    // eine echte Warnung geht vor Fokus
    expect(decideMode({ ...base, manual: 'focus', online: false }).mode).toBe('warn');
  });
  it('Sprachbefehle', () => {
    expect(parseModeCommand('Jarvis, Notfall')).toBe('alarm');
    expect(parseModeCommand('Lernmodus')).toBe('focus');
    expect(parseModeCommand('Jarvis, alles gut.')).toBeNull();
    expect(parseModeCommand('Was ist ein Notfall in der Pflege?')).toBeUndefined();
  });
  it('Tage bis Jahresende', () => {
    expect(yearLeft(new Date(2026, 10, 27))).toEqual({ days: 34, weeks: 5 });
  });
});

describe('0.38.3: „Notfall“ sicher erkennen', () => {
  it('erkennt echte Varianten und Verhörer', () => {
    for (const s of ['Jarvis, Notfall.', 'Hey Jarvis, Notfall!', 'Jarwis Notfall', 'Javis, Notfal.', 'Jarvis, Not fall.', 'Jarvis, das ist ein Notfall!', 'Notfall, bitte!', 'Jarvis, Notruf', 'JARVIS neutral.', 'Hey Jarvis, Notfall jetzt'])
      expect(parseModeCommand(s), s).toBe('alarm');
  });
  it('löst nicht falsch aus', () => {
    expect(parseModeCommand('neutral')).toBeUndefined();
    expect(parseModeCommand('Notfall aus')).toBeNull();
    expect(parseModeCommand('Notfall-Protokoll')).toBeUndefined();
    expect(parseModeCommand('Was ist ein Notfall in der Pflege und wie reagiere ich richtig darauf?')).toBeUndefined();
  });
});


describe('0.95: Trennung System-Warnung / Notfall', () => {
  it('alarm nur noch bei manual alarm', () => {
    expect(decideMode({ ...base, manual: 'alarm' }).mode).toBe('alarm');
    expect(decideMode({ ...base, manual: 'alarm', diskFree: 1 * 1024 ** 3, battery: { level: 0.01, charging: false } }).mode).toBe('alarm');
    for (const i of [
      { ...base, diskFree: 0 },
      { ...base, diskFree: 4 * 1024 ** 3 },
      { ...base, battery: { level: 0.01, charging: false } },
      { ...base, battery: { level: 0.04, charging: false }, diskFree: 2 * 1024 ** 3 }
    ])
      expect(decideMode(i).mode).not.toBe('alarm');
  });
  it('ruhige Hinweis-Texte mit Zahlen', () => {
    expect(decideMode({ ...base, diskFree: 3 * 1024 ** 3 }).reason).toMatch(/nur noch 3 Gigabyte frei/);
    expect(decideMode({ ...base, diskFree: 3 * 1024 ** 3 }).reason).toMatch(/Aufräumen helfen/);
    expect(decideMode({ ...base, battery: { level: 0.03, charging: false } }).reason).toMatch(/3 Prozent/);
    expect(decideMode({ ...base, battery: { level: 0.03, charging: false } }).reason).toMatch(/Ladegerät/);
  });
});
