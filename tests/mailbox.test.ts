import { describe, expect, it } from 'vitest';
import { analyzeMailbox, classify, mailboxSpoken, parseMailboxCommand, parseUnsubscribe, PROTECTED, subscriptions, suggest, type MailHead } from '../src/shared/mailbox';

const NOW = Date.UTC(2026, 11, 5);
const DAY = 86400_000;
let n = 0;
const mail = (from: string, addr: string, subject: string, o: Partial<MailHead> = {}): MailHead => ({
  id: String(++n),
  from,
  fromAddress: addr,
  subject,
  date: NOW - DAY,
  unread: false,
  labels: [],
  ...o
});

describe('0.76 Postfach – Einordnung', () => {
  it('geschützte Gruppen', () => {
    expect(classify('Sparkasse Hannover', 'info@sparkasse.de', ['Ihr Kontoauszug'], [], true)).toBe('behoerde');
    expect(classify('Techniker Krankenkasse', 'service@tk.de', ['Neue Nachricht'], [], false)).toBe('behoerde');
    expect(classify('Praxis Dr. Meier', 'praxis@meier.de', ['Termin'], [], false)).toBe('behoerde');
    expect(classify('Pflegeschule Nord', 'sekretariat@pflegeschule-nord.de', ['Stundenplan KW 50'], [], false)).toBe('ausbildung');
    expect(classify('Stadtwerke', 'kunde@stadtwerke.de', ['Ihre Abrechnung 2026'], [], false)).toBe('rechnung');
    expect(classify('Max Kunde', 'max@firma.de', ['Anfrage zu Ihrem Auftrag'], [], false)).toBe('arbeit');
  });
  it('Werbung, Benachrichtigung, Spam, Privat', () => {
    expect(classify('Mode Shop', 'news@modeshop.de', ['Sale: 30 % Rabatt'], ['CATEGORY_PROMOTIONS'], true)).toBe('werbung');
    expect(classify('Shop', 'info@shop.de', ['Ihre Anfrage'], ['CATEGORY_PROMOTIONS'], true)).toBe('werbung'); // Werbe-Kategorie + Abmelde-Link schlägt „Anfrage“
    expect(classify('Sparkasse', 'werbung@sparkasse.de', ['Neues Angebot'], ['CATEGORY_PROMOTIONS'], true)).toBe('behoerde'); // Bank bleibt geschützt
    expect(classify('DHL', 'noreply@dhl.de', ['Ihre Sendung kommt heute'], ['CATEGORY_UPDATES'], false)).toBe('benachrichtigung');
    expect(classify('Glück', 'x@win.biz', ['Sie haben gewonnen!'], [], false)).toBe('spam');
    expect(classify('Mama', 'mama@web.de', ['Sonntag Essen?'], [], false)).toBe('privat');
  });
  it('Abmelde-Weg nur https oder mailto', () => {
    expect(parseUnsubscribe('<mailto:abmelden@shop.de?subject=unsub>, <https://shop.de/u?id=1>')).toEqual({ url: 'https://shop.de/u?id=1', mail: 'abmelden@shop.de' });
    expect(parseUnsubscribe('<http://unsicher.de/u>')).toEqual({});
    expect(parseUnsubscribe('<javascript:alert(1)>')).toEqual({});
    expect(parseUnsubscribe(undefined)).toEqual({});
  });
  it('Vorschläge: geschützt bleibt immer behalten', () => {
    for (const g of PROTECTED) expect(suggest(g, 50, 50, true, NOW - 400 * DAY, NOW).suggestion).toBe('behalten');
    expect(suggest('werbung', 10, 9, true, NOW, NOW).suggestion).toBe('abmelden');
    expect(suggest('werbung', 2, 0, true, NOW, NOW).suggestion).toBe('behalten');
    expect(suggest('werbung', 2, 0, false, NOW - 90 * DAY, NOW).suggestion).toBe('papierkorb');
    expect(suggest('spam', 1, 1, false, NOW, NOW).suggestion).toBe('papierkorb');
    expect(suggest('privat', 30, 30, false, NOW, NOW).suggestion).toBe('behalten');
  });
});

describe('0.76 Postfach – Tabelle', () => {
  const heads = [
    ...Array.from({ length: 8 }, (_, i) => mail('Mode Shop', 'News@ModeShop.de', `Sale ${i}`, { unread: i > 0, labels: ['CATEGORY_PROMOTIONS'], unsubscribe: '<https://modeshop.de/abmelden>', date: NOW - i * DAY })),
    mail('Sparkasse', 'info@sparkasse.de', 'Kontoauszug', { unsubscribe: '<https://sparkasse.de/nl>', labels: ['CATEGORY_PROMOTIONS'] }),
    mail('Mama', 'mama@web.de', 'Hallo'),
    mail('Mama', 'mama@web.de', 'Sonntag', { date: NOW })
  ];
  const rows = analyzeMailbox(heads, NOW);
  it('gruppiert pro Adresse (Groß/klein egal), sortiert nach Anzahl', () => {
    expect(rows.map((r) => [r.address, r.count])).toEqual([
      ['news@modeshop.de', 8],
      ['mama@web.de', 2],
      ['info@sparkasse.de', 1]
    ]);
    expect(rows[0]).toMatchObject({ unread: 7, suggestion: 'abmelden', unsubUrl: 'https://modeshop.de/abmelden', lastSubject: 'Sale 0' });
    expect(rows[1].last).toBe(NOW);
  });
  it('Abos ohne geschützte Absender; Zusammenfassung zum Vorlesen', () => {
    expect(subscriptions(rows).map((r) => r.address)).toEqual(['news@modeshop.de']);
    const s = mailboxSpoken(rows, heads.length);
    expect(s).toBe('Ich habe 11 Mails von 3 Absendern angeschaut. Einer davon ist ein Newsletter oder Abo, bei einem würde ich mich abmelden. Die Tabelle liegt im Fenster. Gelöscht oder abgemeldet habe ich nichts.');
    expect(mailboxSpoken([], 0)).toMatch(/keine Mails/);
  });
});

describe('0.76 Postfach – Befehle', () => {
  it('erkennt', () => {
    expect(parseMailboxCommand('Räum mein Postfach auf')).toEqual({ view: 'alle' });
    expect(parseMailboxCommand('Jarvis, analysiere meine Mails')).toEqual({ view: 'alle' });
    expect(parseMailboxCommand('Postfach-Analyse')).toEqual({ view: 'alle' });
    expect(parseMailboxCommand('Zeig mir meine Abos')).toEqual({ view: 'abos' });
    expect(parseMailboxCommand('Welche Newsletter habe ich?')).toEqual({ view: 'abos' });
  });
  it('lässt andere Sätze in Ruhe', () => {
    expect(parseMailboxCommand('Habe ich neue Mails?')).toBeNull();
    expect(parseMailboxCommand('Räum meinen Speicher auf')).toBeNull();
    expect(parseMailboxCommand('Lies mir die Mail von Mama vor')).toBeNull();
  });
});

import { DELETE_WISH_REPLY, mailActionGuard } from '../src/shared/mailbox';
describe('0.76.3 Ehrlichkeit beim Postfach', () => {
  it('Befehl auch mit Anführungszeichen und „noch einmal?“ (so wurde er real getippt)', () => {
    expect(parseMailboxCommand('Räum mein Postfach auf“ noch einmal?')).toEqual({ view: 'alle' });
    expect(parseMailboxCommand('„Räum mein Postfach auf“')).toEqual({ view: 'alle' });
    expect(parseMailboxCommand('Räum bitte mein Postfach auf, nochmal')).toBeNull(); // Komma-Satz bleibt bei der KI – aber Wächter greift
  });
  it('„Werbung löschen“ → Fenster mit Werbung + ehrliche Antwort', () => {
    expect(parseMailboxCommand('nein nur alle werbungen löschen')).toEqual({ view: 'alle', group: 'werbung', deleteWish: true });
    expect(parseMailboxCommand('Lösch den Spam')).toEqual({ view: 'alle', group: 'spam', deleteWish: true });
    expect(parseMailboxCommand('Newsletter in den Papierkorb')).toMatchObject({ deleteWish: true });
    expect(DELETE_WISH_REPLY).toMatch(/^Löschen kann ich Mails nicht/);
    expect(parseMailboxCommand('Lösch die Datei Werbung.pdf auf dem Desktop bitte und dann noch den Ordner Bilder aufräumen')).toBeNull();
  });
  it('Wächter: erfundene Mail-Aktionen werden richtiggestellt (echte Antworten vom 05.12.)', () => {
    for (const r of [
      'Werbe‑Mails wurden aus deinem Postfach gelöscht.',
      'Alles klar, ich lösche alle Werbe‑Mails aus deinem Postfach. Sag „Los geht’s“, wenn ich starten soll.',
      'Klar, ich räume dein Postfach auf. Alle gelesenen Nachrichten werden gelöscht.',
      'Ich habe dich vom Newsletter abgemeldet.'
    ])
      expect(mailActionGuard(r)).toMatch(/Richtigstellung: Jarvis kann keine Mails löschen/);
    expect(mailActionGuard('Du hast 3 neue Mails, eine von Mama.')).toBe('Du hast 3 neue Mails, eine von Mama.');
    expect(mailActionGuard('Ich habe die Datei gelöscht.')).toBe('Ich habe die Datei gelöscht.');
    expect(mailActionGuard(DELETE_WISH_REPLY)).toBe(DELETE_WISH_REPLY);
  });
});
