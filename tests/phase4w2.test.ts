import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { graphicForSection, officeSystemPrompt, parseOfficeCommand, parseOutline } from '../src/shared/office';
import { SHEET_PROMPT } from '../src/shared/sheet';
import { buildOutlineDocx, buildPptx, saveOffice } from '../src/main/office';
import { GFX_H, GFX_W, makeGraphicPng, pickUserImages } from '../src/main/officeGraphics';
import { buildQuiz, cardsFromChunks, chunkText, gradeAnswer, searchKnowledge, sourceLabel } from '../src/shared/knowledge';
import { importFile, listSources, loadIndex, removeSource } from '../src/main/knowledge';
import { PFLEGE_BASIS_TEXT } from '../src/main/knowledgeSeed';

const zipNames = (buf: Buffer) => buf.toString('latin1');

/** einen ZIP-Eintrag entpacken (lokale Header lesen) */
function zipEntry(buf: Buffer, name: string): string {
  let off = 0;
  while (off + 30 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const compLen = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const entryName = buf.subarray(off + 30, off + 30 + nameLen).toString('utf8');
    const dataStart = off + 30 + nameLen + extraLen;
    if (entryName === name) {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const zlib = require('node:zlib') as typeof import('node:zlib');
      return zlib.inflateRawSync(buf.subarray(dataStart, dataStart + compLen)).toString('utf8');
    }
    off = dataStart + compLen;
  }
  return '';
}

describe('0.99: Office mit Bildern + Excel-Befehl', () => {
  it('erkennt Excel-Befehle', () => {
    expect(parseOfficeCommand('Erstelle eine Excel-Tabelle über meinen Dienstplan')).toEqual({ kind: 'xlsx', topic: 'Dienstplan' });
    expect(parseOfficeCommand('Mach eine Tabelle zu den Pflegekosten')).toEqual({ kind: 'xlsx', topic: 'den Pflegekosten' });
    expect(parseOfficeCommand('Excel über Haushaltsbuch')).toEqual({ kind: 'xlsx', topic: 'Haushaltsbuch' });
    expect(parseOfficeCommand('Erstelle eine Präsentation über Diabetes')).toEqual({ kind: 'pptx', topic: 'Diabetes' });
  });
  it('Grafik nach Stichworten', () => {
    expect(graphicForSection('Das Herz', ['Kreislauf'])).toBe('herz');
    expect(graphicForSection('Atmung', ['Lunge'])).toBe('lunge');
    expect(graphicForSection('Hygiene', ['Desinfektion'])).toBe('kreuz');
    expect(graphicForSection('Dienstplan', ['Ablauf'])).toBe('kalender');
    expect(graphicForSection('Kosten', ['Vergleich in Prozent'])).toBe('diagramm');
    expect(graphicForSection('Examen', ['Lernen'])).toBe('buch');
    expect(graphicForSection('Ernährung', ['Gewicht'])).toBe('waage');
    expect(graphicForSection('Sonstiges', ['Hallo'])).toBe('keine');
  });
  it('Bild-Zeile lesen + xlsx-Prompt', () => {
    const o = parseOutline('# Herz\n## Aufbau\n- Kammern\nBild: Herz\nNotiz: Wichtig.', 'Herz');
    expect(o.sections[0].imageFile).toBe('Herz');
    expect(o.sections[0].graphic).toBe('herz');
    expect(o.sections[0].bullets).toEqual(['Kammern']);
    expect(officeSystemPrompt('xlsx')).toBe(SHEET_PROMPT);
    expect(officeSystemPrompt('pptx')).toContain('Bild:');
  });
  it('PNG: Signatur und Maße', () => {
    const png = makeGraphicPng('herz');
    expect([...png.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    expect(png.readUInt32BE(16)).toBe(GFX_W);
    expect(png.readUInt32BE(20)).toBe(GFX_H);
    expect(makeGraphicPng('keine').length).toBeGreaterThan(1000);
  });
  it('eigene Bilder per Stichwort, fehlender Ordner = leer', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-bilder-'));
    fs.writeFileSync(path.join(dir, 'herz-modell.png'), makeGraphicPng('herz'));
    fs.writeFileSync(path.join(dir, 'notizen.txt'), 'x');
    const got = pickUserImages(dir, ['Herz']);
    expect(got).toHaveLength(1);
    expect(got[0].type).toBe('png');
    expect(pickUserImages(path.join(dir, 'gibtsnicht'), ['Herz'])).toEqual([]);
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it('pptx/docx enthalten Bilder, docx macht Tabellen', () => {
    const o = parseOutline('# Das Herz\n## Aufbau\n- Linke Kammer: pumpt Blut in den Körper\n- Rechte Kammer: pumpt Blut zur Lunge\nBild: Herz\n## Hygiene\n- Hände desinfizieren', 'Herz');
    const pptxBuf = buildPptx(o);
    expect(zipNames(pptxBuf)).toContain('ppt/media/image1.png');
    expect(zipEntry(pptxBuf, '[Content_Types].xml')).toContain('image/png');
    expect(zipEntry(pptxBuf, 'ppt/slides/_rels/slide2.xml.rels')).toContain('rIdImg1');
    expect(zipEntry(pptxBuf, 'ppt/slides/slide2.xml')).toContain('r:embed="rIdImg1"');
    const docxBuf = buildOutlineDocx(o);
    expect(zipNames(docxBuf)).toContain('word/media/image1.png');
    expect(zipEntry(docxBuf, '[Content_Types].xml')).toContain('image/png');
    expect(zipEntry(docxBuf, 'word/document.xml')).toContain('<w:tbl>');
    expect(zipEntry(docxBuf, 'word/document.xml')).toContain('Linke Kammer');
  });
  it('saveOffice: pptx, docx, xlsx als gültige ZIPs im Temp-Ordner', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-office-'));
    const o = parseOutline('# Herz\n## Aufbau\n- Kammern: vier', 'Herz');
    for (const kind of ['pptx', 'docx', 'xlsx'] as const) {
      const f = saveOffice(dir, kind, o);
      const buf = fs.readFileSync(f);
      expect(buf.subarray(0, 2).toString()).toBe('PK');
      expect(f.endsWith('.' + kind)).toBe(true);
    }
    expect(zipNames(fs.readFileSync(path.join(dir, 'Herz.xlsx')))).toContain('xl/worksheets/sheet1.xml');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});

describe('0.99: Wissensbasis (Examen)', () => {
  const chunks = chunkText(PFLEGE_BASIS_TEXT, 'pflege-basis.txt');
  it('Chunking + Quellenangabe', () => {
    expect(chunks.length).toBeGreaterThan(3);
    expect(chunks[0].source).toBe('pflege-basis.txt');
    expect(sourceLabel({ source: 'buch.pdf', page: 3 })).toBe('Quelle: buch.pdf, Seite 3');
    expect(sourceLabel(chunks[0])).toContain('Quelle: pflege-basis.txt');
  });
  it('Suche findet den richtigen Treffer', () => {
    const hits = searchKnowledge(chunks, 'Wo findet der Gasaustausch in der Lunge statt?', 3);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits[0].chunk.text).toContain('Alveolen');
    expect(searchKnowledge(chunks, 'Quantenphysik Rakete', 3)).toEqual([]);
  });
  it('Quiz bauen und bewerten', () => {
    const quiz = buildQuiz(chunks, 4, 7);
    expect(quiz.length).toBeGreaterThan(0);
    const mc = quiz.find((q) => q.type === 'mc');
    if (mc) {
      expect(mc.options).toHaveLength(4);
      expect(mc.options).toContain(mc.answer);
    }
    const g = gradeAnswer(quiz[0], quiz[0].answer.toLowerCase());
    expect(g.correct).toBe(true);
    expect(g.explanation.length).toBeGreaterThan(10);
    expect(gradeAnswer(quiz[0], 'völlig falsch xyz').correct).toBe(false);
  });
  it('Lernkarten aus Frage/Antwort-Paaren', () => {
    const cards = cardsFromChunks(chunks);
    expect(cards.length).toBeGreaterThan(20);
    expect(cards.some((c) => c.front.includes('Kammern'))).toBe(true);
    expect(cards.some((c) => c.category === 'Anatomie')).toBe(true);
  });
  it('Dateien: Start-Wissen, Import, Liste, Löschen, PDF', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-wissen-'));
    const idx = loadIndex(dir);
    expect(idx.sources[0].name).toBe('pflege-basis.txt');
    expect(fs.existsSync(path.join(dir, 'pflege-basis.txt'))).toBe(true);
    const txt = path.join(dir, 'notizen.txt');
    fs.writeFileSync(txt, '# Dekubitus\nEin Dekubitus ist eine Druckschädigung der Haut durch langes Liegen. Vorbeugung: regelmäßig umlagern und Haut pflegen.');
    const src = await importFile(dir, txt);
    expect(src.chunks).toBeGreaterThan(0);
    expect(listSources(dir).map((s) => s.name)).toContain('notizen.txt');
    // echtes PDF mit pdf-lib erzeugen und einlesen (Seitenzahl in der Quelle)
    const { PDFDocument, StandardFonts } = await import('pdf-lib');
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const page = doc.addPage([400, 200]);
    page.drawText('Hygiene: Haende desinfizieren verhindert Infektionen im Krankenhaus.', { x: 20, y: 150, size: 11, font });
    const pdf = path.join(dir, 'hygiene.pdf');
    fs.writeFileSync(pdf, await doc.save());
    const psrc = await importFile(dir, pdf);
    expect(psrc.chunks).toBeGreaterThan(0);
    const after = loadIndex(dir);
    expect(after.chunks.some((c) => c.source === 'hygiene.pdf' && c.page === 1)).toBe(true);
    expect(removeSource(dir, 'notizen.txt').map((s) => s.name)).not.toContain('notizen.txt');
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
