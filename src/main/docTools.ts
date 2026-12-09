// 0.62: PDF- und QR-Werkzeuge im Hauptprozess (alles lokal).
import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument } from 'pdf-lib';
import QRCode from 'qrcode';
import { A4, fitOnPage, MAX_FILES, MAX_TOTAL_BYTES, qrFileLabel, qrPayload } from '../shared/docTools';
import { uniqueFile } from './xlsx';

const stamp = () => new Date().toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' }).replace(/[:/]/g, '-').replace(',', '');

function checkFiles(files: string[], exts: RegExp) {
  if (!files.length) throw new Error('Keine Dateien ausgewählt.');
  if (files.length > MAX_FILES) throw new Error(`Höchstens ${MAX_FILES} Dateien auf einmal.`);
  let total = 0;
  for (const f of files) {
    if (!exts.test(f)) throw new Error(`Diese Datei passt nicht: ${path.basename(f)}`);
    total += fs.statSync(f).size;
  }
  if (total > MAX_TOTAL_BYTES) throw new Error('Die Dateien sind zusammen zu groß (höchstens 300 MB).');
}

/** QR-Code als PNG (600 px) speichern */
export async function makeQr(text: string, dir: string): Promise<{ file: string; dataUrl: string }> {
  const payload = qrPayload(text);
  const png = await QRCode.toBuffer(payload, { type: 'png', width: 600, margin: 2, errorCorrectionLevel: 'M' });
  const file = uniqueFile(dir, `QR - ${qrFileLabel(text)}`, 'png');
  fs.writeFileSync(file, png, { flag: 'wx' });
  return { file, dataUrl: `data:image/png;base64,${png.toString('base64')}` };
}

/** Mehrere PDFs zu einem zusammenfügen (Reihenfolge wie ausgewählt) */
export async function mergePdfs(files: string[], dir: string): Promise<{ file: string; pages: number }> {
  checkFiles(files, /\.pdf$/i);
  const out = await PDFDocument.create();
  for (const f of files) {
    let src: PDFDocument;
    try {
      src = await PDFDocument.load(fs.readFileSync(f), { ignoreEncryption: false });
    } catch {
      throw new Error(`${path.basename(f)} lässt sich nicht öffnen (beschädigt oder mit Passwort geschützt).`);
    }
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
  }
  const file = uniqueFile(dir, `Zusammengefügt ${stamp()}`, 'pdf');
  fs.writeFileSync(file, await out.save(), { flag: 'wx' });
  return { file, pages: out.getPageCount() };
}

/** Fotos/Scans (JPG/PNG) → ein PDF, jede Seite A4, Bild eingepasst */
export async function imagesToPdf(files: string[], dir: string): Promise<{ file: string; pages: number }> {
  checkFiles(files, /\.(jpe?g|png)$/i);
  const out = await PDFDocument.create();
  for (const f of files) {
    const bytes = fs.readFileSync(f);
    const img = /\.png$/i.test(f) ? await out.embedPng(bytes) : await out.embedJpg(bytes);
    const fit = fitOnPage(img.width, img.height);
    const page = out.addPage(fit.landscape ? [A4.h, A4.w] : [A4.w, A4.h]);
    page.drawImage(img, { x: fit.x, y: fit.y, width: fit.w, height: fit.h });
  }
  const file = uniqueFile(dir, `Dokument aus Fotos ${stamp()}`, 'pdf');
  fs.writeFileSync(file, await out.save(), { flag: 'wx' });
  return { file, pages: out.getPageCount() };
}
