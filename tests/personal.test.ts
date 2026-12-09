import { describe, expect, it } from 'vitest';
import { findContact, normPhone, parseContactCommand, parseContactQuery, parseEventCommand, parseNoteCommand, phoneForCheck, spokenEmail } from '../src/shared/personal';

const now = new Date(2026, 10, 29, 11, 0);

describe('0.43: Kontakte', () => {
  it('Notfallkontakt per Sprache', () => {
    expect(parseContactCommand('Jarvis, füge Mama als Notfallkontakt hinzu, Nummer 0151 2345678')).toEqual({ name: 'Mama', relation: 'Mama', phone: '01512345678', emergency: true });
    expect(parseContactCommand('Füge meinen Bruder als Kontakt hinzu, Telefon +49 176 1234567, E-Mail ali punkt k at gmail punkt com')).toEqual({
      name: 'Bruder',
      relation: 'Bruder',
      phone: '+491761234567',
      email: 'ali.k@gmail.com',
      emergency: false
    });
    expect(parseContactCommand('Neuer Kontakt Ali, Telefon 0176 9876543')).toMatchObject({ name: 'Ali', phone: '01769876543', emergency: false });
    expect(parseContactCommand('Füge Frau Schmidt als Vertrauensperson hinzu')).toMatchObject({ name: 'Frau Schmidt', emergency: true });
  });
  it('löst nicht bei anderen Sätzen aus', () => {
    for (const s of ['Füge Milch zur Einkaufsliste hinzu', 'Was ist ein Notfallkontakt?', 'Öffne Word']) expect(parseContactCommand(s), s).toBeNull();
  });
  it('E-Mail und Nummer', () => {
    expect(spokenEmail('max punkt muster minus eins at web punkt de')).toBe('max.muster-eins@web.de');
    expect(normPhone('null eins')).toBeNull();
    expect(normPhone('0151/234 56-78')).toBe('01512345678');
    expect(phoneForCheck('01512345678')).toBe('0151 234 5678');
  });
  it('Abfragen', () => {
    expect(parseContactQuery('Wer sind meine Notfallkontakte?')).toEqual({ kind: 'list', emergencyOnly: true });
    expect(parseContactQuery('Ruf Mama an')).toEqual({ kind: 'call', name: 'mama' });
    expect(parseContactQuery('Schreib eine E-Mail an meinen Bruder')).toEqual({ kind: 'mail', name: 'bruder' });
    const list = [{ id: '1', name: 'Mama', relation: 'Mama', emergency: true }, { id: '2', name: 'Ali Karimov', relation: 'Bruder', emergency: false }];
    expect(findContact(list, 'bruder')?.id).toBe('2');
    expect(findContact(list, 'ali')?.id).toBe('2');
  });
});

describe('0.43: Notizen und Kalender', () => {
  it('Notizen', () => {
    expect(parseNoteCommand('Jarvis, notiere: Praxisanleitung fragen wegen Dekubitus')).toEqual({ kind: 'add', text: 'Praxisanleitung fragen wegen Dekubitus' });
    expect(parseNoteCommand('Merk dir, dass der Schlüssel beim Nachbarn ist')).toEqual({ kind: 'add', text: 'Der Schlüssel beim Nachbarn ist' });
    expect(parseNoteCommand('Lies meine Notizen vor')).toEqual({ kind: 'list' });
    expect(parseNoteCommand('Öffne Word')).toBeNull();
  });
  it('Termine', () => {
    expect(parseEventCommand('Trag morgen um 10 Uhr Zahnarzt ein', now)).toEqual({ title: 'Zahnarzt', start: '2026-11-30T10:00' });
    expect(parseEventCommand('Neuer Termin: morgen um 14 Uhr Hausarzt', now)).toEqual({ title: 'Hausarzt', start: '2026-11-30T14:00' });
    expect(parseEventCommand('Trag Zahnarzt ein', now)).toBeNull();
    expect(parseEventCommand('Erinnere mich morgen an den Zahnarzt', now)).toBeNull();
  });
});

describe('0.43: Grenzfälle', () => {
  it('„Notizen lesen“ ist keine neue Notiz', () => {
    expect(parseNoteCommand('Notizen lesen')).toBeNull();
    expect(parseNoteCommand('Notiz: Blutdruck messen')).toEqual({ kind: 'add', text: 'Blutdruck messen' });
  });
});
