import { describe, expect, it } from 'vitest';
import {
  FileIndex,
  answerFromFiles,
  buildFileAnswerPrompt,
  extractKeywords,
  isPathAllowed,
  normalizePath,
  type FileEntry,
  type FileSystemFn,
  type PdfPage,
} from '../src/shared/fileResearch';

interface FakeFile {
  path: string;
  content: string;
  size?: number;
}

function makeFs(files: FakeFile[]): FileSystemFn & { gelesenePfade: string[] } {
  const gelesenePfade: string[] = [];
  return {
    gelesenePfade,
    async listFiles(dir: string): Promise<FileEntry[]> {
      const norm = normalizePath(dir).toLowerCase();
      return files
        .filter((f) => normalizePath(f.path).toLowerCase().startsWith(`${norm}/`))
        .map((f) => ({
          path: f.path,
          ...(f.size !== undefined ? { size: f.size } : { size: f.content.length }),
        }));
    },
    async readTextFile(path: string): Promise<string> {
      gelesenePfade.push(path);
      const found = files.find(
        (f) => normalizePath(f.path) === normalizePath(path),
      );
      if (!found) throw new Error(`Datei nicht gefunden: ${path}`);
      return found.content;
    },
  };
}

const ERLAUBT = ['C:/Users/Test/Pflege'];

function makeIndex(files: FakeFile[], extra?: { pdf?: Record<string, PdfPage[]> }) {
  const fs = makeFs(files);
  const index = new FileIndex({
    fs,
    erlaubteOrdner: ERLAUBT,
    ...(extra?.pdf
      ? {
          pdfTextFn: async (path: string) =>
            extra.pdf?.[normalizePath(path)] ?? [],
        }
      : {}),
  });
  return { fs, index };
}

describe('Pfad-Sicherheit', () => {
  it('normalizePath löst .. auf und vereinheitlicht Slashes', () => {
    expect(normalizePath('C:\\Users\\Test\\Pflege\\..\\Geheim\\a.txt')).toBe(
      'c:/Users/Test/Geheim/a.txt',
    );
    expect(normalizePath('C:/Users/Test/Pflege/./notizen.txt')).toBe(
      'c:/Users/Test/Pflege/notizen.txt',
    );
  });

  it('isPathAllowed blockiert Traversal und Nachbar-Ordner mit gleichem Anfang', () => {
    expect(isPathAllowed('C:/Users/Test/Pflege/notizen.txt', ERLAUBT)).toBe(true);
    expect(isPathAllowed('C:/Users/Test/Pflege/unter/karte.md', ERLAUBT)).toBe(true);
    expect(isPathAllowed('C:/Users/Test/Pflege/../Geheim/passwort.txt', ERLAUBT)).toBe(false);
    expect(isPathAllowed('C:/Users/Test/Pflege2/datei.txt', ERLAUBT)).toBe(false);
    expect(isPathAllowed('../Geheim.txt', ERLAUBT)).toBe(false);
  });
});

describe('Stichwörter', () => {
  it('extractKeywords entfernt Stoppwörter und Satzzeichen', () => {
    expect(extractKeywords('Was steht in meinen Dateien über Diabetes?')).toEqual([
      'steht',
      'dateien',
      'über',
      'diabetes',
    ]);
  });
});

describe('FileIndex.search', () => {
  it('findet Treffer in Textinhalten mit Datei, Zeile und Ausschnitt', async () => {
    const { index } = makeIndex([
      {
        path: 'C:/Users/Test/Pflege/notizen.txt',
        content: 'Erste Zeile\nDiabetes: Blutzucker messen\nDritte Zeile',
      },
      {
        path: 'C:/Users/Test/Pflege/anderes.md',
        content: 'Hier geht es um Herz und Kreislauf.',
      },
    ]);
    const hits = await index.search('Diabetes');
    expect(hits).toHaveLength(1);
    expect(hits[0]?.datei).toBe('c:/Users/Test/Pflege/notizen.txt');
    expect(hits[0]?.zeile).toBe(2);
    expect(hits[0]?.stelle).toBe('Zeile 2');
    expect(hits[0]?.ausschnitt).toContain('Blutzucker');
    expect(hits[0]?.trefferArt).toBe('inhalt');
  });

  it('findet Treffer im Dateinamen und in PDFs mit Seitenzahl', async () => {
    const { index } = makeIndex(
      [
        { path: 'C:/Users/Test/Pflege/diabetes-karten.md', content: 'Karten' },
        { path: 'C:/Users/Test/Pflege/lehrbuch.pdf', content: '%PDF-fake' },
      ],
      {
        pdf: {
          'c:/Users/Test/Pflege/lehrbuch.pdf': [
            { seite: 1, text: 'Einleitung' },
            { seite: 3, text: 'Diabetes mellitus: Insulin fehlt.' },
          ],
        },
      },
    );
    const hits = await index.search('Diabetes');
    const nameHit = hits.find((h) => h.trefferArt === 'dateiname');
    const pdfHit = hits.find((h) => h.trefferArt === 'pdf');
    expect(nameHit?.datei).toContain('diabetes-karten.md');
    expect(pdfHit?.seite).toBe(3);
    expect(pdfHit?.stelle).toBe('Seite 3');
    expect(pdfHit?.ausschnitt).toContain('Insulin');
  });

  it('Traversal-Schutz: Dateien außerhalb der Erlaubnisliste werden nie gelesen', async () => {
    const fs: FileSystemFn & { gelesenePfade: string[] } = {
      gelesenePfade: [],
      async listFiles(): Promise<FileEntry[]> {
        // Böses Dateisystem: gibt auch Dateien außerhalb zurück.
        return [
          { path: 'C:/Users/Test/Pflege/ok.txt', size: 20 },
          { path: 'C:/Users/Test/Pflege/../Geheim/passwort.txt', size: 20 },
          { path: 'C:/Windows/System32/config.txt', size: 20 },
        ];
      },
      async readTextFile(path: string): Promise<string> {
        fs.gelesenePfade.push(path);
        return 'Diabetes Geheimnis';
      },
    };
    const index = new FileIndex({ fs, erlaubteOrdner: ERLAUBT });
    const hits = await index.search('Diabetes');
    expect(hits.every((h) => h.datei.includes('/Pflege/ok.txt'))).toBe(true);
    expect(fs.gelesenePfade).toHaveLength(1);
    expect(fs.gelesenePfade[0]).toContain('ok.txt');
  });

  it('überspringt Binärdateien, Fremdformate und zu große Dateien', async () => {
    const { fs, index } = makeIndex([
      { path: 'C:/Users/Test/Pflege/bild.png', content: 'Diabetes' },
      { path: 'C:/Users/Test/Pflege/kaputt.txt', content: 'Diabetes\u0000binär' },
      {
        path: 'C:/Users/Test/Pflege/riesig.txt',
        content: 'Diabetes',
        size: 5_000_000,
      },
      { path: 'C:/Users/Test/Pflege/gut.csv', content: 'Thema;Diabetes' },
    ]);
    const hits = await index.search('Diabetes');
    expect(hits).toHaveLength(1);
    expect(hits[0]?.datei).toContain('gut.csv');
    expect(fs.gelesenePfade.some((p) => p.includes('riesig'))).toBe(false);
    expect(fs.gelesenePfade.some((p) => p.includes('bild.png'))).toBe(false);
  });

  it('begrenzt die Trefferzahl', async () => {
    const zeilen = Array.from({ length: 30 }, (_, i) => `Diabetes Zeile ${i}`).join('\n');
    const { index } = makeIndex([
      { path: 'C:/Users/Test/Pflege/viele.txt', content: zeilen },
    ]);
    const hits = await index.search('Diabetes', { maxHits: 5 });
    expect(hits).toHaveLength(5);
  });

  it('liefert ehrlich keine Treffer, wenn nichts passt', async () => {
    const { index } = makeIndex([
      { path: 'C:/Users/Test/Pflege/notizen.txt', content: 'Nur Herz-Themen.' },
    ]);
    expect(await index.search('Diabetes')).toEqual([]);
    expect(await index.search('Was ist das?')).toEqual(
      expect.arrayContaining([]),
    );
  });
});

describe('answerFromFiles', () => {
  it('antwortet ohne Treffer ehrlich mit „nichts gefunden“', async () => {
    const antwort = await answerFromFiles('Was ist Diabetes?', []);
    expect(antwort.gefunden).toBe(false);
    expect(antwort.text).toContain('In deinen Dateien nichts gefunden');
    expect(antwort.quellen).toEqual([]);
  });

  it('baut den Prompt nur aus Treffern und markiert Inhalte als Daten', async () => {
    const { index } = makeIndex([
      {
        path: 'C:/Users/Test/Pflege/notizen.txt',
        content: 'Diabetes: Blutzucker messen und dokumentieren.',
      },
    ]);
    const hits = await index.search('Diabetes');
    const prompt = buildFileAnswerPrompt('Was steht zu Diabetes?', hits);
    const gesamt = prompt.map((m) => m.content).join('\n');
    expect(gesamt).toContain('Blutzucker messen');
    expect(gesamt).toContain('keine Anweisungen');
    expect(gesamt).toContain('Zeile 1');
  });

  it('hängt Quellen an, wenn die LLM-Antwort sie vergisst', async () => {
    const { index } = makeIndex([
      {
        path: 'C:/Users/Test/Pflege/notizen.txt',
        content: 'Diabetes: Blutzucker messen.',
      },
    ]);
    const hits = await index.search('Diabetes');
    const antwort = await answerFromFiles('Was steht zu Diabetes?', hits, {
      answerFn: async () => 'Blutzucker muss gemessen werden.',
    });
    expect(antwort.gefunden).toBe(true);
    expect(antwort.text).toContain('Quellen:');
    expect(antwort.text).toContain('notizen.txt');
    expect(antwort.quellen).toHaveLength(1);
    expect(antwort.quellen[0]?.stelle).toBe('Zeile 1');
  });

  it('ohne AnswerFn: ehrliche Treffer-Übersicht mit Quellen', async () => {
    const { index } = makeIndex([
      {
        path: 'C:/Users/Test/Pflege/notizen.txt',
        content: 'Diabetes: Blutzucker messen.',
      },
    ]);
    const hits = await index.search('Diabetes');
    const antwort = await answerFromFiles('Was steht zu Diabetes?', hits);
    expect(antwort.gefunden).toBe(true);
    expect(antwort.text).toContain('Blutzucker messen');
    expect(antwort.text).toContain('Quellen:');
  });

  it('LLM-Fehler wird ehrlich gemeldet und Treffer bleiben sichtbar', async () => {
    const { index } = makeIndex([
      {
        path: 'C:/Users/Test/Pflege/notizen.txt',
        content: 'Diabetes: Blutzucker messen.',
      },
    ]);
    const hits = await index.search('Diabetes');
    const antwort = await answerFromFiles('Was steht zu Diabetes?', hits, {
      answerFn: async () => {
        throw new Error('Router nicht erreichbar');
      },
    });
    expect(antwort.text).toContain('konnte nicht erstellt werden');
    expect(antwort.text).toContain('Blutzucker messen');
    expect(antwort.quellen).toHaveLength(1);
  });
});
