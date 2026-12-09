import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import { checkQrText, fitOnPage, parseDocCommand, qrFileLabel, qrPayload } from '../src/shared/docTools';
import { imagesToPdf, makeQr, mergePdfs } from '../src/main/docTools';

describe('PDF/QR: Befehle', () => {
  it('QR-Code', () => {
    expect(parseDocCommand('Jarvis, mach einen QR-Code für www.habibi-pflege.de')).toEqual({ kind: 'qr', text: 'www.habibi-pflege.de' });
    expect(parseDocCommand('Erstelle mir einen QR Code mit dem Text „Willkommen im Sommerfest“')).toEqual({ kind: 'qr', text: 'Willkommen im Sommerfest' });
    expect(parseDocCommand('QR-Code für https://example.org/menu')).toEqual({ kind: 'qr', text: 'https://example.org/menu' });
  });
  it('PDF zusammenfügen und Fotos zu PDF', () => {
    expect(parseDocCommand('Füge die PDFs zusammen')).toEqual({ kind: 'merge' });
    expect(parseDocCommand('PDFs zusammenfügen')).toEqual({ kind: 'merge' });
    expect(parseDocCommand('Mach aus den Fotos ein PDF')).toEqual({ kind: 'images' });
    expect(parseDocCommand('Bilder zu PDF')).toEqual({ kind: 'images' });
    expect(parseDocCommand('Foto-PDF')).toEqual({ kind: 'images' });
  });
  it('lässt anderes in Ruhe', () => {
    for (const s of ['Was ist ein QR-Code?', 'Öffne das PDF', 'Mach ein Foto', 'Erstelle eine Präsentation über PDFs']) expect(parseDocCommand(s), s).toBeNull();
  });
  it('QR-Inhalt prüfen', () => {
    expect(checkQrText('www.x.de')).toBeNull();
    expect(checkQrText('')).toMatch(/Wofür/);
    expect(checkQrText('Mein Passwort ist geheim123')).toMatch(/Passwörter/);
    expect(qrPayload('www.x.de/a')).toBe('https://www.x.de/a');
    expect(qrPayload('Hallo')).toBe('Hallo');
    expect(qrFileLabel('https://www.x.de/menü?a=1')).toBe('www.x.de menü a 1');
  });
  it('Bild passt mit Rand auf A4 (hoch und quer)', () => {
    const p = fitOnPage(1000, 1400);
    expect(p.landscape).toBe(false);
    expect(p.w).toBeLessThanOrEqual(595.28 - 56 + 0.01);
    expect(p.h).toBeLessThanOrEqual(841.89 - 56 + 0.01);
    expect(fitOnPage(2000, 1000).landscape).toBe(true);
  });
});

describe('PDF/QR: echte Dateien', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-doc-'));
  it('QR-Code wird als lesbares PNG gespeichert', async () => {
    const r = await makeQr('www.habibi-pflege.de', dir);
    expect(fs.existsSync(r.file)).toBe(true);
    expect(fs.readFileSync(r.file).subarray(1, 4).toString()).toBe('PNG');
    expect(r.dataUrl).toMatch(/^data:image\/png;base64,/);
    expect(path.basename(r.file)).toBe('QR - www.habibi-pflege.de.png');
  });
  it('PDFs zusammenfügen (Seiten addieren sich, nichts wird überschrieben)', async () => {
    const mk = async (n: number, name: string) => {
      const d = await PDFDocument.create();
      for (let i = 0; i < n; i++) d.addPage();
      const f = path.join(dir, name);
      fs.writeFileSync(f, await d.save());
      return f;
    };
    const a = await mk(2, 'a.pdf');
    const b = await mk(3, 'b.pdf');
    const r = await mergePdfs([a, b], dir);
    expect(r.pages).toBe(5);
    expect((await PDFDocument.load(fs.readFileSync(r.file))).getPageCount()).toBe(5);
    const r2 = await mergePdfs([b], dir);
    expect(r2.file).not.toBe(r.file);
    await expect(mergePdfs([path.join(dir, 'x.txt')], dir)).rejects.toThrow(/passt nicht/);
  });
  it('Fotos zu PDF: eine A4-Seite pro Bild', async () => {
    const png = path.join(dir, 'foto.png');
    fs.writeFileSync(png, await QRCode.toBuffer('Testbild', { width: 300 }));
    const r = await imagesToPdf([png, png], dir);
    expect(r.pages).toBe(2);
    const doc = await PDFDocument.load(fs.readFileSync(r.file));
    expect(Math.round(doc.getPage(0).getWidth())).toBe(595);
  });
});
