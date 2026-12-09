// Wiederkehrende Erinnerungen: Medikamente, Wasser, Sprach-Bestätigung (0.13.0)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { nextOccurrence, ReminderStore, remindersForPrompt, doneTodayForPrompt, isReminderQuestion } from '../src/main/reminders';
import { actionRepeat, reminderIcon, repeatText } from '../src/shared/repeat';
import { validateAction } from '../src/shared/actions';
import { isVoiceConfirm } from '../src/shared/routines';
import { actionInstructions } from '../src/main/google';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-rep-'));
const at = (d: number, h: number, m = 0) => new Date(2026, 10, d, h, m).getTime(); // November 2026

describe('nächster Termin', () => {
  it('täglich und wöchentlich', () => {
    expect(nextOccurrence(at(24, 8), { every: 'day' }, at(24, 8))).toBe(at(25, 8));
    expect(nextOccurrence(at(24, 8), { every: 'day' }, at(27, 9))).toBe(at(28, 8)); // verpasste nicht nachholen
    expect(nextOccurrence(at(24, 8), { every: 'week' }, at(24, 8))).toBe(new Date(2026, 11, 1, 8).getTime());
  });
  it('täglich bleibt über die Zeitumstellung bei 8 Uhr', () => {
    const before = new Date(2026, 9, 24, 8).getTime(); // 24.10.2026, Umstellung am 25.10.
    const next = new Date(nextOccurrence(before, { every: 'day' }, before + 36 * 3600_000));
    expect(next.getHours()).toBe(8);
    expect(next.getDate()).toBe(26);
  });
  it('alle 2 Stunden nur zwischen 08:00 und 20:00', () => {
    const rep = { every: 'hours' as const, hours: 2, from: '08:00', until: '20:00' };
    expect(nextOccurrence(at(24, 10), rep, at(24, 10))).toBe(at(24, 12));
    expect(nextOccurrence(at(24, 20), rep, at(24, 20))).toBe(at(25, 8)); // nach 20 Uhr → morgen 8 Uhr
    expect(nextOccurrence(at(24, 18), rep, at(24, 18))).toBe(at(24, 20));
    expect(nextOccurrence(at(24, 6), rep, at(24, 6), true)).toBe(at(24, 8)); // Start vor dem Fenster
  });
  it('Text und Symbol', () => {
    expect(repeatText({ every: 'day' })).toBe('täglich');
    expect(repeatText({ every: 'hours', hours: 2, from: '08:00', until: '20:00' })).toBe('alle 2 Stunden (08:00–20:00)');
    expect(repeatText({ every: 'hours', hours: 1 })).toBe('stündlich');
    expect(reminderIcon({ kind: 'erinnerung', category: 'medikament' })).toBe('💊');
    expect(reminderIcon({ kind: 'erinnerung', category: 'wasser' })).toBe('💧');
    expect(reminderIcon({ kind: 'frist' })).toBe('⏰');
  });
});

describe('Erinnerungs-Speicher mit Wiederholung', () => {
  it('Medikament täglich: meldet jeden Tag einmal und läuft weiter', () => {
    const s = new ReminderStore(tmp());
    s.add('Blutdrucktablette', at(24, 8), 'erinnerung', at(24, 7), { repeat: { every: 'day' }, category: 'medikament' });
    expect(s.takeDue(at(24, 7, 59))).toHaveLength(0);
    const d1 = s.takeDue(at(24, 8, 0));
    expect(d1).toHaveLength(1);
    expect(d1[0].r.category).toBe('medikament');
    expect(s.takeDue(at(24, 9))).toHaveLength(0); // nicht doppelt
    expect(s.upcoming(at(24, 9))[0].due).toBe(at(25, 8)); // morgen wieder
    expect(s.takeDue(at(25, 8, 1))).toHaveLength(1);
  });
  it('Wasser alle 2 Stunden: nachts Ruhe', () => {
    const s = new ReminderStore(tmp());
    s.add('Ein Glas Wasser', at(24, 19), 'erinnerung', at(24, 18), { repeat: { every: 'hours', hours: 2, from: '08:00', until: '20:00' }, category: 'wasser' });
    expect(s.takeDue(at(24, 19))).toHaveLength(1);
    expect(s.upcoming(at(24, 19))[0].due).toBe(at(25, 8)); // 21 Uhr liegt außerhalb → morgen 8 Uhr
    expect(s.takeDue(at(24, 23))).toHaveLength(0);
  });
  it('Anlegen in der Vergangenheit → nächster passender Termin', () => {
    const s = new ReminderStore(tmp());
    const r = s.add('Tablette', at(24, 8), 'erinnerung', at(24, 12), { repeat: { every: 'day' } });
    expect(r.due).toBe(at(25, 8));
  });
  it('„erledigt“ bei Wiederholung: bleibt bestehen, merkt sich die Uhrzeit', () => {
    const s = new ReminderStore(tmp());
    const r = s.add('Tablette', at(24, 8), 'erinnerung', at(24, 7), { repeat: { every: 'day' }, category: 'medikament' });
    s.markDone(r.id, at(24, 7, 50)); // kurz vor 8 genommen → heutige Meldung entfällt
    const after = s.upcoming(at(24, 7, 50));
    expect(after).toHaveLength(1);
    expect(after[0].due).toBe(at(25, 8));
    expect(doneTodayForPrompt(s.all(), at(24, 20))).toContain('Tablette');
    // einmalige Erinnerung verschwindet
    const once = s.add('Einmal', at(24, 9), 'erinnerung', at(24, 7));
    s.markDone(once.id, at(24, 8));
    expect(s.upcoming(at(24, 8)).map((x) => x.text)).not.toContain('Einmal');
  });
  it('Prompt-Liste zeigt Art und Wiederholung', () => {
    const s = new ReminderStore(tmp());
    s.add('Ein Glas Wasser', at(24, 10), 'erinnerung', at(24, 9), { repeat: { every: 'hours', hours: 2, from: '08:00', until: '20:00' }, category: 'wasser' });
    const t = remindersForPrompt(s.upcoming(at(24, 9)), at(24, 9));
    expect(t).toContain('Wasser');
    expect(t).toContain('alle 2 Stunden');
  });
});

describe('Vorschläge von Jarvis', () => {
  it('wiederkehrende Erinnerung wird geprüft und begrenzt', () => {
    const a = validateAction({ typ: 'erinnerung', text: 'Wasser', wann: '2026-11-24T09:00', wiederholen: 'stündlich', stunden: 99, von: '08:00', bis: '20:00', art: 'wasser' });
    expect(a).toMatchObject({ wiederholen: 'stündlich', stunden: 12, von: '08:00', bis: '20:00', art: 'wasser' });
    expect(actionRepeat(a as any)).toEqual({ every: 'hours', hours: 12, from: '08:00', until: '20:00' });
    expect(validateAction({ typ: 'erinnerung', text: 'X', wann: '2026-11-24T09:00', wiederholen: 'jede Sekunde' })).not.toHaveProperty('wiederholen');
    expect(validateAction({ typ: 'erinnerung', text: 'X', wann: '2026-11-24', wiederholen: 'täglich', frist: true })).toMatchObject({ frist: false });
    expect(validateAction({ typ: 'erinnerung', text: 'X', wann: '2026-11-24', art: 'gift' })).not.toHaveProperty('art');
  });
  it('Anleitung nennt Medikamente/Wasser und keine Dosis-Ratschläge', () => {
    const t = actionInstructions(new Date(2026, 10, 24), false);
    expect(t).toContain('"wiederholen"');
    expect(t).toContain('medikament');
    expect(t).toMatch(/keine medizinischen Ratschläge/);
  });
  it('Medikamente/Wasser-Fragen werden erkannt', () => {
    expect(isReminderQuestion('Erinnere mich jeden Morgen an meine Tabletten')).toBe(true);
    expect(isReminderQuestion('Ich will mehr Wasser trinken')).toBe(true);
  });
});

describe('Bestätigen per Sprache', () => {
  it('erkennt kurze Zusagen', () => {
    for (const t of ['Ja', 'ja.', 'Ja bitte', 'Speichern', 'ja, speichern', 'OK', 'Okay, speichern!', 'Passt']) expect(isVoiceConfirm(t)).toBe(true);
  });
  it('keine normalen Sätze', () => {
    for (const t of ['Ja, aber erst morgen', 'Nein', 'Ja wie wird das Wetter', 'Speichern und senden an Max']) expect(isVoiceConfirm(t)).toBe(false);
  });
});
