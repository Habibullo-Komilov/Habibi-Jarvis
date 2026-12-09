import zlib from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  brandApplies,
  cleanBrand,
  contrast,
  DEFAULT_BRAND,
  fitBox,
  imageInfo,
  inkOnWhite,
  logoDataUrl,
  mix,
  parseBrandCommand,
  readableOn,
  xlsxHeader,
  type BrandKit
} from '../src/shared/brand';
import { buildDocx, crc32 } from '../src/main/docx';
import { buildOutlineDocx, buildPptx } from '../src/main/office';
import { buildXlsx } from '../src/main/xlsx';
import { flyerHtml, type Flyer } from '../src/shared/flyer';
import { cleanOutline, outlinePreview, parseOutline } from '../src/shared/office';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';
import { PROJECTS } from '../src/shared/projects';

/** Kleiner ZIP-Leser für den Test (Text-Teile als UTF-8, Bilder als Buffer) */
function unzip(buf: Buffer) {
  const files: Record<string, Buffer> = {};
  let o = 0;
  while (buf.readUInt32LE(o) === 0x04034b50) {
    const crc = buf.readUInt32LE(o + 14);
    const size = buf.readUInt32LE(o + 18);
    const nameLen = buf.readUInt16LE(o + 26);
    const name = buf.subarray(o + 30, o + 30 + nameLen).toString('utf8');
    const data = zlib.inflateRawSync(buf.subarray(o + 30 + nameLen, o + 30 + nameLen + size));
    expect(crc32(data)).toBe(crc);
    files[name] = data;
    o += 30 + nameLen + size;
  }
  return files;
}
const txt = (f: Record<string, Buffer>, n: string) => f[n]?.toString('utf8') ?? '';

/** echtes, gültiges PNG (eine Farbe) */
function makePng(w: number, h: number): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 2; // RGB
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([14, 59, 94], y * (w * 3 + 1) + 1 + x * 3);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/** JPEG-Kopf mit APP0 und SOF0 (reicht für die Größenerkennung) */
function makeJpegHead(w: number, h: number): Buffer {
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const sof = Buffer.from([0xff, 0xc0, 0x00, 0x11, 0x08, h >> 8, h & 255, w >> 8, w & 255, 0x03, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), app0, sof, Buffer.from([0xff, 0xd9])]);
}

const png = makePng(240, 80);
const brand = cleanBrand({ on: true, name: 'Habibi & Co <Pflege>', slogan: 'Mit Herz', primary: '#0e3b5e', accent: '#e8b54a', font: 'georgia', logo: 'png' });
const kit: BrandKit = { brand, logo: { ...imageInfo(png)!, data: png } };
const kitNoLogo: BrandKit = { brand, logo: null };

describe('0.83: Mein Business-Design – Einstellungen', () => {
  it('prüft streng und fällt auf sichere Standards zurück', () => {
    expect(cleanBrand(undefined)).toEqual(DEFAULT_BRAND);
    const b = cleanBrand({ on: 'ja', name: '  Meine\nFirma  ', primary: 'rot', accent: '#abc', font: 'comic', logo: 'gif', all: 1 });
    expect(b).toEqual({ ...DEFAULT_BRAND, name: 'Meine Firma' });
    expect(cleanBrand({ name: 'x'.repeat(200) }).name).toHaveLength(60);
    expect(cleanBrand({ primary: '#0e3b5e' }).primary).toBe('#0E3B5E');
    expect(brand.font).toBe('georgia');
  });
  it('gilt für Business-Themen, Schule/Pflege nur mit Häkchen', () => {
    expect(brandApplies(null, 'business')).toBe(false);
    expect(brandApplies({ ...brand, on: false }, 'business')).toBe(false);
    expect(brandApplies(brand, 'business')).toBe(true);
    expect(brandApplies(brand, 'pflege')).toBe(false);
    expect(brandApplies(brand, 'fest')).toBe(false);
    expect(brandApplies({ ...brand, all: true }, 'pflege')).toBe(true);
  });
  it('wird beim Speichern der Einstellungen geprüft', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { brand: { on: true, name: 'A', primary: 'javascript:', font: 'x' } as never });
    expect(s.brand).toEqual({ ...DEFAULT_BRAND, on: true, name: 'A' });
  });
});

describe('0.83: Farben immer lesbar', () => {
  it('wählt weiße oder dunkle Schrift', () => {
    expect(readableOn('#0E3B5E')).toBe('#FFFFFF');
    expect(readableOn('#F5E6A8')).toBe('#1A1A1A');
    expect(contrast('#000000', '#FFFFFF')).toBeCloseTo(21, 0);
  });
  it('dunkelt zu helle Farben für Schrift auf Weiß ab', () => {
    for (const c of ['#FFFF00', '#E8B54A', '#4FD1C5', '#0E3B5E']) expect(contrast(inkOnWhite(c), '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    expect(inkOnWhite('#0E3B5E')).toBe('#0E3B5E');
    expect(mix('#000000', '#FFFFFF', 0.5)).toBe('#808080');
  });
});

describe('0.83: Logo', () => {
  it('erkennt PNG und JPEG samt Größe', () => {
    expect(imageInfo(png)).toEqual({ type: 'png', width: 240, height: 80 });
    expect(imageInfo(makeJpegHead(640, 200))).toEqual({ type: 'jpg', width: 640, height: 200 });
    expect(imageInfo(Buffer.from('GIF89a……………………………'))).toBeNull();
    expect(imageInfo(makePng(8, 8))).toBeNull(); // zu klein
    expect(imageInfo(Buffer.alloc(0))).toBeNull();
  });
  it('passt ins Feld und wird zur data:-Adresse', () => {
    expect(fitBox(240, 80, 100, 100)).toEqual({ w: 100, h: 33 });
    expect(fitBox(80, 240, 100, 60)).toEqual({ w: 20, h: 60 });
    expect(logoDataUrl(kit.logo)).toBe('data:image/png;base64,' + png.toString('base64'));
    expect(logoDataUrl(null)).toBe('');
  });
});

describe('0.83: Befehle', () => {
  it('versteht öffnen, an und aus', () => {
    expect(parseBrandCommand('Mein Business-Design')).toEqual({ kind: 'open' });
    expect(parseBrandCommand('Jarvis, öffne mein Business Design.')).toEqual({ kind: 'open' });
    expect(parseBrandCommand('Zeig mir mein Firmendesign')).toEqual({ kind: 'open' });
    expect(parseBrandCommand('Stell mein Business-Design ein')).toEqual({ kind: 'open' });
    expect(parseBrandCommand('Business-Design an')).toEqual({ kind: 'on' });
    expect(parseBrandCommand('Schalte mein Business-Design ein!')).toEqual({ kind: 'on' });
    expect(parseBrandCommand('Benutze mein Business-Design')).toEqual({ kind: 'on' });
    expect(parseBrandCommand('Business-Design aus')).toEqual({ kind: 'off' });
    expect(parseBrandCommand('Ohne Business-Design')).toEqual({ kind: 'off' });
    expect(parseBrandCommand('Was ist ein Business-Design?')).toBeNull();
    expect(parseBrandCommand('Designstil hell')).toBeNull();
    expect(parseBrandCommand('Erstelle eine Präsentation über Business-Design')).toBeNull();
  });
});

const outline = { ...parseOutline('# Unser Angebot\n## Leistungen\n- Beratung\n- Pflege zu Hause\nNotiz: n\n## Quellen\n- keine', 'Angebot'), brand: true };

describe('0.83: PowerPoint im Business-Design', () => {
  it('baut Folien mit Farben, Schrift und Logo', () => {
    const f = unzip(buildPptx(outline, new Date(2026, 11, 6), kit));
    expect(f['ppt/media/logo.png']?.equals(png)).toBe(true);
    expect(txt(f, '[Content_Types].xml')).toContain('<Default Extension="png" ContentType="image/png"/>');
    const s1 = txt(f, 'ppt/slides/slide1.xml');
    expect(s1).toContain('r:embed="rIdLogo"');
    expect(s1).toContain('<a:srgbClr val="0E3B5E"/>'); // Titelfolie in der Hauptfarbe
    expect(s1).toContain('typeface="Georgia"');
    expect(s1).toContain('Habibi &amp; Co &lt;Pflege&gt;');
    expect(s1).not.toContain('>HJ<');
    expect(txt(f, 'ppt/slides/_rels/slide2.xml.rels')).toContain('Target="../media/logo.png"');
    expect(txt(f, 'ppt/slides/slide2.xml')).toContain('<a:srgbClr val="FFFFFF"/>');
    expect(txt(f, 'ppt/theme/theme1.xml')).toContain('<a:latin typeface="Georgia"/>');
    expect(txt(f, 'ppt/slideMasters/slideMaster1.xml')).toContain('FFFFFF');
    // jedes rIdLogo hat eine Beziehung
    for (let i = 1; i <= 3; i++) expect(txt(f, `ppt/slides/_rels/slide${i}.xml.rels`)).toContain('Id="rIdLogo"');
  });
  it('ohne Logo: kein Logo-Bild (0.99: Jarvis-Grafiken sind erlaubt); ohne Design: alles wie bisher', () => {
    const f = unzip(buildPptx(outline, new Date(), kitNoLogo));
    // 0.99: Präsentationen bekommen Grafiken (ppt/media/imageN.png) – aber ohne Logo kein Logo-Teil
    expect(Object.keys(f).some((n) => n.includes('media/logo'))).toBe(false);
    expect(txt(f, 'ppt/slides/slide1.xml')).not.toContain('rIdLogo');
    const plain = unzip(buildPptx(outline));
    expect(txt(plain, 'ppt/slides/slide1.xml')).toContain('>HJ<');
    expect(txt(plain, 'ppt/theme/theme1.xml')).toContain('Segoe UI Semibold');
  });
});

describe('0.83: Word im Business-Design', () => {
  it('Ausarbeitung: Kopfzeile mit Logo, Fußzeile mit Seitenzahl, eigene Schrift', () => {
    const f = unzip(buildOutlineDocx(outline, new Date(), kit));
    const doc = txt(f, 'word/document.xml');
    expect(doc).toContain('<w:headerReference w:type="default" r:id="rIdBrandH"/>');
    expect(doc).toContain('w:ascii="Georgia"');
    expect(doc).toContain('w:color="E8B54A"'); // Linie unter dem Titel
    expect(txt(f, 'word/_rels/document.xml.rels')).toContain('Target="header1.xml"');
    expect(txt(f, 'word/header1.xml')).toContain('r:embed="rId1"');
    expect(txt(f, 'word/header1.xml')).toContain('Habibi &amp; Co &lt;Pflege&gt;');
    expect(txt(f, 'word/_rels/header1.xml.rels')).toContain('media/logo.png');
    expect(txt(f, 'word/footer1.xml')).toContain('<w:instrText xml:space="preserve"> PAGE </w:instrText>');
    // jede Feld-Teil hat die kleine graue Schrift (sonst steht die Zahl in der Standardschrift)
    expect(txt(f, 'word/footer1.xml').match(/<w:color w:val="7F7F7F"\/>/g)).toHaveLength(6);
    expect(txt(f, 'word/footer1.xml')).toContain('Mit Herz');
    expect(f['word/media/logo.png']?.equals(png)).toBe(true);
    expect(txt(f, '[Content_Types].xml')).toContain('/word/header1.xml');
  });
  it('Text → Word: mit Design Kopf-/Fußzeile, ohne Design wie bisher', () => {
    const f = unzip(buildDocx('Sehr geehrte Damen und Herren,\nhier unser Angebot.', new Date(), kitNoLogo));
    expect(txt(f, 'word/header1.xml')).toContain('Habibi');
    expect(txt(f, 'word/header1.xml')).not.toContain('w:drawing');
    expect(f['word/_rels/header1.xml.rels']).toBeUndefined();
    const plain = unzip(buildDocx('Hallo'));
    expect(Object.keys(plain).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
  });
});

describe('0.83: Excel und Flyer im Business-Design', () => {
  const sheet = { title: 'Kunden', header: ['Name', 'Betrag'], rows: [['A', 12.5]], sumCols: [1], euroCols: [1] };
  it('Excel: Kopfzeile in der Hauptfarbe, Firmenname im Druckkopf', () => {
    const f = unzip(buildXlsx(sheet, new Date(), brand));
    expect(txt(f, 'xl/styles.xml')).toContain('rgb="FF0E3B5E"');
    expect(txt(f, 'xl/styles.xml')).toContain('<name val="Georgia"/>');
    expect(txt(f, 'xl/worksheets/sheet1.xml')).toContain('<oddHeader>&amp;L&amp;BHabibi &amp;&amp; Co &lt;Pflege&gt;&amp;B – Mit Herz&amp;R&amp;D</oddHeader>');
    expect(xlsxHeader({ ...brand, name: 'A&B', slogan: '' })).toBe('&L&BA&&B&B&R&D');
    expect(txt(unzip(buildXlsx(sheet)), 'xl/worksheets/sheet1.xml')).not.toContain('headerFooter');
  });
  it('Excel: ganze Zahlen ohne „,00“, Drucken auf Seitenbreite', () => {
    const wide = { title: 'T', header: ['Nr.', 'a', 'b', 'c', 'd', 'e', 'Preis'], rows: [[1, 'x', '', '', '', '', 2.5], [2, 'y', '', '', '', '', 3]], sumCols: [], euroCols: [6] };
    const sh = txt(unzip(buildXlsx(wide)), 'xl/worksheets/sheet1.xml');
    expect(sh).toContain('<c r="A2" s="0"><v>1</v></c>');
    expect(sh).toContain('<c r="G2" s="3"><v>2.5</v></c>');
    expect(sh).toContain('<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>');
    expect(sh).toContain('orientation="landscape" fitToWidth="1" fitToHeight="0"');
    expect(txt(unzip(buildXlsx(sheet)), 'xl/worksheets/sheet1.xml')).toContain('orientation="portrait"');
    expect(txt(unzip(buildXlsx({ ...sheet, rows: [['A', 1.25]] })), 'xl/worksheets/sheet1.xml')).toContain('s="3"');
    // Spalte breit genug für „12.345,50 €“ (11 Zeichen + Rand), Georgia noch breiter
    const money = { title: 'T', header: ['Betrag'], rows: [[12345.5]], sumCols: [0], euroCols: [0] };
    expect(txt(unzip(buildXlsx(money)), 'xl/worksheets/sheet1.xml')).toContain('<col min="1" max="1" width="13" customWidth="1"/>');
    expect(txt(unzip(buildXlsx(money, new Date(), brand)), 'xl/worksheets/sheet1.xml')).toContain('<col min="1" max="1" width="16" customWidth="1"/>');
  });
  it('Flyer: Firmenfarben, Logo, Firmenname; nichts Fremdes', () => {
    const fl: Flyer = { title: 'Neu', subtitle: '', points: ['a', 'b'], date: '', place: '', contact: '', call: 'Jetzt anrufen', style: 'business' };
    const html = flyerHtml(fl, { brand, logo: logoDataUrl(kit.logo) });
    expect(html).toContain('background: #0E3B5E');
    expect(html).toContain('<img src="data:image/png;base64,');
    expect(html).toContain("img-src data:");
    expect(html).toContain('Habibi &amp; Co &lt;Pflege&gt;');
    expect(html).toContain('font-family: Georgia');
    expect(html).not.toContain('HABIBI J.A.R.V.I.S.');
    // untaugliches Logo wird nicht eingebaut
    expect(flyerHtml(fl, { brand, logo: 'https://x.example/a.png' })).not.toContain('<img');
    expect(flyerHtml(fl)).toContain('Erstellt mit HABIBI J.A.R.V.I.S.');
  });
});

describe('0.83: Gliederung und Liste', () => {
  it('Vorschau nennt das Business-Design, Prüfung behält das Merkmal', () => {
    expect(outlinePreview(outline)).toContain('Vorlage Mein Business-Design');
    expect(cleanOutline({ ...outline })!.brand).toBe(true);
    expect(cleanOutline({ ...outline, brand: 'ja' })!.brand).toBe(false);
  });
  it('open-design ist eingebaut', () => {
    expect(PROJECTS.find((p) => p.repo === 'nexu-io/open-design')?.status).toBe('drin');
  });
});
