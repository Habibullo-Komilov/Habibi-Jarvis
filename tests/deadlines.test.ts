// Vertrags- und Kündigungsfristen aus E-Mails (0.18.0) – mit Beispiel-Mails
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { datesIn, DeadlineScanner, extractDeadlines, findingText, isDeadlineScanRequest, kindOf, sentences } from '../src/main/deadlines';
import type { MailItem } from '../src/shared/types';

const NOW = new Date(2026, 10, 24, 12).getTime(); // 24.11.2026
const MAIL = new Date(2026, 10, 20, 10).getTime(); // Mail vom 20.11.2026
const day = (y: number, m: number, d: number) => new Date(y, m - 1, d, 9).getTime();

const FITNESS = `Hallo Herr Alex,
vielen Dank für Ihre Mitgliedschaft im FitPlus Studio. Ihr Vertrag hat eine Mindestlaufzeit von 12 Monaten.
Der Vertrag verlängert sich automatisch um weitere 12 Monate, wenn er nicht bis zum 31.12.2026 gekündigt wird.
Mit sportlichen Grüßen, Ihr FitPlus-Team`;

const HANDY = `Sehr geehrter Kunde,
Ihre Mindestvertragslaufzeit endet am 15. Februar 2027. Eine Kündigung ist mit einer Frist von einem Monat möglich.
Ihre Rechnung vom 03.11.2026 über 29,99 € finden Sie im Kundenportal.`;

const RECHNUNG = `Rechnung Nr. 4711 vom 18.11.2026
Bitte überweisen Sie den Betrag von 84,50 EUR bis spätestens 04.12.2026 auf unser Konto.`;

const BESCHEID = `Bescheid über Wohngeld
Gegen diesen Bescheid kann innerhalb eines Monats nach Bekanntgabe Widerspruch erhoben werden.`;

const PROBE = `Willkommen bei StreamMax! Dein kostenloser Probemonat endet am 8. Dezember. Danach kostet das Abo 9,99 € im Monat.`;

const NEWSLETTER = `Unsere Angebote der Woche! Jetzt 20 % sparen. Geburtstag: 12.05.1990. Öffnungszeiten am 24.12. von 8 bis 12 Uhr.`;

describe('Datumsangaben', () => {
  it('verschiedene Schreibweisen', () => {
    expect(datesIn('bis zum 31.12.2026', MAIL)).toEqual([day(2026, 12, 31)]);
    expect(datesIn('bis 4.12.26', MAIL)).toEqual([day(2026, 12, 4)]);
    expect(datesIn('endet am 15. Februar 2027', MAIL)).toEqual([day(2027, 2, 15)]);
    expect(datesIn('endet am 8. Dezember', MAIL)).toEqual([day(2026, 12, 8)]);
    expect(datesIn('zum 1. Jan. 2027', MAIL)).toEqual([day(2027, 1, 1)]);
    expect(datesIn('am 2027-03-01', MAIL)).toEqual([day(2027, 3, 1)]);
    expect(datesIn('am 31.02.2027', MAIL)).toEqual([]); // gibt es nicht
  });
  it('ohne Jahr: nächstes Vorkommen nach dem Mail-Datum', () => {
    expect(datesIn('am 3. Januar', MAIL)).toEqual([day(2027, 1, 3)]);
  });
  it('relative Fristen ab Mail-Datum', () => {
    expect(datesIn('innerhalb von 14 Tagen', MAIL)).toEqual([day(2026, 12, 4)]);
    expect(datesIn('binnen zwei Wochen', MAIL)).toEqual([day(2026, 12, 4)]);
    expect(datesIn('innerhalb eines Monats', MAIL)).toEqual([day(2026, 12, 20)]);
  });
  it('Sätze bleiben bei Datumsangaben zusammen', () => {
    expect(sentences('Bitte bis zum 04.12.2026 zahlen. Danke.')).toEqual(['Bitte bis zum 04.12.2026 zahlen.']);
  });
});

describe('Fristen in Beispiel-Mails', () => {
  it('Fitnessstudio: Kündigungsfrist', () => {
    expect(extractDeadlines(FITNESS, MAIL, NOW)).toEqual([
      { kind: 'kündigung', due: day(2026, 12, 31), sentence: expect.stringContaining('bis zum 31.12.2026 gekündigt') }
    ]);
  });
  it('Handyvertrag: Vertragsende, alte Rechnung wird ignoriert', () => {
    const r = extractDeadlines(HANDY, MAIL, NOW);
    expect(r.map((x) => [x.kind, x.due])).toEqual([['vertragsende', day(2027, 2, 15)]]);
  });
  it('Rechnung: Zahlungsfrist, Rechnungsdatum (Vergangenheit) nicht', () => {
    expect(extractDeadlines(RECHNUNG, MAIL, NOW).map((x) => [x.kind, x.due])).toEqual([['zahlung', day(2026, 12, 4)]]);
  });
  it('Bescheid: Widerspruchsfrist ein Monat', () => {
    expect(extractDeadlines(BESCHEID, MAIL, NOW).map((x) => [x.kind, x.due])).toEqual([['widerspruch', day(2026, 12, 20)]]);
  });
  it('Probeabo endet', () => {
    expect(extractDeadlines(PROBE, MAIL, NOW).map((x) => [x.kind, x.due])).toEqual([['probeabo', day(2026, 12, 8)]]);
  });
  it('Werbung/Newsletter ohne Frist-Wörter → nichts', () => {
    expect(extractDeadlines(NEWSLETTER, MAIL, NOW)).toEqual([]);
  });
  it('Art der Frist', () => {
    expect(kindOf('Sie können bis zum 1.3. kündigen')).toBe('kündigung');
    expect(kindOf('Schöne Feiertage')).toBeNull();
  });
});

describe('Durchsuchen mit Speicher', () => {
  const mails: MailItem[] = [
    { id: 'm1', threadId: 't1', from: 'FitPlus', fromAddress: 'info@fitplus.de', subject: 'Ihre Mitgliedschaft', date: MAIL, snippet: '', unread: false },
    { id: 'm2', threadId: 't2', from: 'Shop', fromAddress: 'shop@x.de', subject: 'Angebote', date: MAIL, snippet: '', unread: true },
    { id: 'm3', threadId: 't3', from: 'Stadtwerke', fromAddress: 'rechnung@sw.de', subject: 'Rechnung 4711', date: MAIL, snippet: '', unread: true }
  ];
  const texts: Record<string, string> = { m1: FITNESS, m2: NEWSLETTER, m3: RECHNUNG };
  const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-dl-'));

  it('findet Fristen, liest jede Mail nur einmal, merkt Entscheidungen', async () => {
    const s = new DeadlineScanner(dir());
    let reads = 0;
    const read = async (id: string) => (reads++, texts[id]);
    const fresh = await s.scan(async () => mails, read, NOW);
    expect(fresh.map((f) => f.kind).sort()).toEqual(['kündigung', 'zahlung']);
    expect(reads).toBe(3);
    await s.scan(async () => mails, read, NOW + 1000);
    expect(reads).toBe(3); // schon gelesen
    const [first] = s.pending(NOW);
    expect(first.kind).toBe('zahlung'); // früheste zuerst
    s.setStatus(first.id, 'ignoriert');
    expect(s.pending(NOW).map((f) => f.kind)).toEqual(['kündigung']);
    expect(s.lastScan).toBe(NOW + 1000);
  });
  it('Lesefehler: Mail wird beim nächsten Mal erneut versucht', async () => {
    const s = new DeadlineScanner(dir());
    let fail = true;
    await s.scan(async () => [mails[0]], async () => {
      if (fail) throw new Error('offline');
      return FITNESS;
    }, NOW);
    expect(s.pending(NOW)).toHaveLength(0);
    fail = false;
    await s.scan(async () => [mails[0]], async () => FITNESS, NOW);
    expect(s.pending(NOW)).toHaveLength(1);
  });
  it('Text für Antwort/Benachrichtigung', () => {
    expect(findingText({ kind: 'kündigung', due: day(2026, 12, 31), from: 'FitPlus', subject: 'Ihre Mitgliedschaft' })).toMatch(
      /^Kündigungsfrist bis Do\., 31\. Dezember 2026 – FitPlus: „Ihre Mitgliedschaft“$/
    );
  });
});

describe('Sprachbefehl', () => {
  it('erkennt „Prüf meine Mails auf Fristen“', () => {
    for (const t of ['Prüf meine Mails auf Fristen', 'Durchsuche mein Postfach nach Kündigungsfristen', 'Hab ich Fristen in meinen Mails?'])
      expect(isDeadlineScanRequest(t), t).toBe(true);
    expect(isDeadlineScanRequest('Hast du neue Mails?')).toBe(false);
  });
});
