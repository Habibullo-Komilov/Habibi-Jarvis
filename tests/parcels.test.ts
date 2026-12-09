// Paket-Tracking (0.19.0)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { carrierHint, findTrackingNumbers, isParcelQuestion, parseParcelCommand, trackingUrl } from '../src/shared/parcels';
import { ParcelStore, parcelsForPrompt } from '../src/main/parcels';
import type { MailItem } from '../src/shared/types';

const DHL_MAIL = `Ihre Sendung ist unterwegs! DHL Sendungsnummer: 00340434161094012345. Voraussichtliche Zustellung: Donnerstag.`;
const HERMES_MAIL = `Dein Hermes Paket kommt bald. Sendungsnummer: H1002345678901234567 – oder 1234 5678 9012 34`;
const DPD_MAIL = `Ihr DPD Paket 01234567890123 wird heute zugestellt.`;
const UPS_MAIL = `UPS: Ihre Sendung 1Z999AA10123456784 wurde versandt.`;
const POST_MAIL = `Ihr Einschreiben RR123456789DE ist unterwegs.`;
const SHOP_MAIL = `Danke für Ihre Bestellung Nr. 123456789012 über 49,90 €. Rückfragen: Tel. 0151 23456789. IBAN DE89 3704 0044 0532 0130 00`;

describe('Sendungsnummern erkennen', () => {
  it('DHL (20 Ziffern, Paketdienst genannt)', () => {
    expect(findTrackingNumbers(DHL_MAIL)).toEqual([{ carrier: 'dhl', number: '00340434161094012345' }]);
    expect(findTrackingNumbers('Paket JJD000390007852356123')).toEqual([{ carrier: 'dhl', number: 'JJD000390007852356123' }]);
  });
  it('Hermes mit Leerzeichen-Gruppen', () => {
    expect(findTrackingNumbers(HERMES_MAIL)).toContainEqual({ carrier: 'hermes', number: '12345678901234' });
  });
  it('DPD, UPS, Deutsche Post', () => {
    expect(findTrackingNumbers(DPD_MAIL)).toEqual([{ carrier: 'dpd', number: '01234567890123' }]);
    expect(findTrackingNumbers(UPS_MAIL)).toEqual([{ carrier: 'ups', number: '1Z999AA10123456784' }]);
    expect(findTrackingNumbers(POST_MAIL)).toEqual([{ carrier: 'post', number: 'RR123456789DE' }]);
  });
  it('ohne Paket-Kontext keine Ziffernfolgen (Bestellnummer, Telefon, IBAN)', () => {
    expect(findTrackingNumbers(SHOP_MAIL)).toEqual([]);
    expect(findTrackingNumbers('Paket kommt. Ruf an: Tel. 015123456789')).toEqual([]);
  });
  it('Paketdienst aus dem Text', () => {
    expect(carrierHint('Ihr GLS Paket')).toBe('gls');
    expect(carrierHint('Hallo')).toBeNull();
  });
  it('nur offizielle Verfolgungsseiten', () => {
    expect(trackingUrl('dhl', '00340434161094012345')).toBe('https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=00340434161094012345');
    expect(trackingUrl('dpd', 'a/b')).toBe('https://tracking.dpd.de/status/de_DE/parcel/a%2Fb');
    for (const c of ['dhl', 'post', 'hermes', 'dpd', 'gls', 'ups', 'amazon'] as const) expect(trackingUrl(c, '1')).toMatch(/^https:\/\//);
  });
});

describe('Sprachbefehle', () => {
  it('anzeigen', () => {
    for (const t of ['Wo ist mein Paket?', 'Welche Pakete erwarte ich?', 'Zeig mir meine Pakete']) expect(parseParcelCommand(t), t).toEqual({ op: 'show' });
  });
  it('verfolgen mit Nummer', () => {
    expect(parseParcelCommand('Verfolge Paket 00340434161094012345 von Zalando')).toEqual({
      op: 'track',
      numbers: [{ carrier: 'dhl', number: '00340434161094012345' }],
      label: 'Zalando'
    });
    expect(parseParcelCommand('Verfolge mal 1Z999AA10123456784')).toMatchObject({ op: 'track', numbers: [{ carrier: 'ups' }] });
  });
  it('angekommen', () => {
    expect(parseParcelCommand('Das Paket von Zalando ist angekommen')).toMatchObject({ op: 'done' });
  });
  it('keine Paket-Befehle', () => {
    for (const t of ['Wie wird das Wetter?', 'Setz Milch auf die Einkaufsliste', 'Verfolge die Nachrichten']) expect(parseParcelCommand(t), t).toBeNull();
    expect(isParcelQuestion('Kommt heute mein DHL-Paket?')).toBe(true);
  });
});

describe('Paketliste', () => {
  const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-parcel-'));
  it('verfolgen öffnet die Seite, keine Doppelten, anzeigen, angekommen', () => {
    const s = new ParcelStore(dir());
    const opened: string[] = [];
    const cmd = parseParcelCommand('Verfolge Paket 00340434161094012345 von Zalando')!;
    expect(s.run(cmd, (p) => opened.push(p.number))).toMatch(/Notiert: DHL 00340434161094012345/);
    s.run(cmd, () => undefined);
    expect(s.open()).toHaveLength(1);
    expect(opened).toEqual(['00340434161094012345']);
    expect(s.run({ op: 'show' }, () => undefined)).toMatch(/eine Sendung.*Zalando/s);
    expect(s.run({ op: 'done', which: 'zalando' }, () => undefined)).toMatch(/angekommen/);
    expect(s.open()).toHaveLength(0);
    expect(s.run({ op: 'show' }, () => undefined)).toMatch(/keine Sendung/);
  });
  it('aus Versand-Mails (jede Mail einmal)', async () => {
    const s = new ParcelStore(dir());
    const mails: MailItem[] = [
      { id: 'a', threadId: 'a', from: 'Zalando', fromAddress: 'x@zalando.de', subject: 'Deine Bestellung ist unterwegs', date: 1, snippet: '', unread: true },
      { id: 'b', threadId: 'b', from: 'Shop', fromAddress: 'y@shop.de', subject: 'Danke für Ihre Bestellung', date: 1, snippet: '', unread: true }
    ];
    const texts: Record<string, string> = { a: DHL_MAIL, b: SHOP_MAIL };
    let reads = 0;
    const fresh = await s.scanMail(async () => mails, async (id) => (reads++, texts[id]));
    expect(fresh.map((p) => [p.carrier, p.number, p.label])).toEqual([['dhl', '00340434161094012345', 'Zalando: Deine Bestellung ist unterwegs']]);
    await s.scanMail(async () => mails, async (id) => (reads++, texts[id]));
    expect(reads).toBe(2);
    expect(parcelsForPrompt(s.open())).toContain('DHL 00340434161094012345');
  });
});
