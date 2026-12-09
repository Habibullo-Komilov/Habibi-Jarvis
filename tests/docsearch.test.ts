// Dokumente per Sprache suchen (0.20.0)
import { describe, expect, it } from 'vitest';
import { buildSearchSql, docsSpoken, parseDocSearch, safeTerm, urlToPath } from '../src/shared/docsearch';
import { DocSearch } from '../src/main/docsearch';

const NOW = new Date(2026, 10, 24, 12).getTime();

describe('Sprachbefehl verstehen', () => {
  it('Stichwörter ohne Füllwörter', () => {
    expect(parseDocSearch('Such meinen Mietvertrag', NOW)).toEqual({ terms: ['Mietvertrag'], exts: [], since: undefined, until: undefined });
    expect(parseDocSearch('Jarvis, finde die Rechnung von der Telekom', NOW)?.terms).toEqual(['Rechnung', 'Telekom']);
    expect(parseDocSearch('Wo ist mein Arbeitsvertrag?', NOW)?.terms).toEqual(['Arbeitsvertrag']);
    expect(parseDocSearch('Finde die Überweisung an Vodafone', NOW)?.terms).toEqual(['Überweisung', 'Vodafone']);
  });
  it('Dateityp', () => {
    expect(parseDocSearch('Zeig mir PDFs vom Jobcenter', NOW)).toMatchObject({ terms: ['Jobcenter'], exts: ['.pdf'] });
    expect(parseDocSearch('Such Fotos vom Ausweis', NOW)?.exts).toContain('.jpg');
    expect(parseDocSearch('Finde die Excel-Tabelle Haushalt', NOW)).toMatchObject({ terms: ['Haushalt'], exts: expect.arrayContaining(['.xlsx']) });
  });
  it('Zeitraum', () => {
    expect(parseDocSearch('Such die PDFs von letzter Woche', NOW)).toMatchObject({ exts: ['.pdf'], since: NOW - 7 * 86_400_000 });
    const y = parseDocSearch('Finde meine Lohnabrechnung aus 2025', NOW)!;
    expect(y.terms).toEqual(['Lohnabrechnung']);
    expect(y.since).toBe(new Date(2025, 0, 1).getTime());
    expect(y.until).toBe(new Date(2026, 0, 1).getTime());
  });
  it('keine Dokumentsuche (das machen andere Funktionen)', () => {
    for (const t of ['Such in meinen Mails nach Fristen', 'Wo ist mein Paket?', 'Wie wird das Wetter?', 'Setz Milch auf die Einkaufsliste', 'Durchsuche mein Postfach nach Kündigungsfristen'])
      expect(parseDocSearch(t, NOW), t).toBeNull();
  });
});

describe('Suchanfrage sicher bauen', () => {
  it('nur erlaubte Zeichen in Suchwörtern', () => {
    expect(safeTerm("Miet'vertrag\") OR 1=1 --")).toBe('MietvertragOR11--');
    expect(safeTerm('Lohn-abrechnung_2025.pdf')).toBe('Lohn-abrechnung_2025.pdf');
  });
  it('Benutzerordner, ohne AppData, Dateitypen, Wörter, Zeitraum', () => {
    const sql = buildSearchSql({ terms: ["Telekom'; DROP"], exts: ['.pdf'], since: new Date(2026, 10, 17).getTime() }, 'C:\\Users\\Test');
    expect(sql).toContain("SCOPE='file:C:/Users/Test'");
    expect(sql).toContain("NOT System.ItemUrl LIKE '%/AppData/%'");
    expect(sql).toContain("(System.FileExtension = '.pdf')");
    expect(sql).not.toMatch(/ IN \(/);
    expect(sql).toContain(`(System.FileName LIKE '%TelekomDROP%' OR CONTAINS(*, '"TelekomDROP*"'))`);
    expect(sql).toContain("System.DateModified >= '2026-11-17'");
    expect(sql.match(/'/g)!.length % 2).toBe(0); // keine offenen Anführungszeichen
  });
  it('Pfade aus der Windows-Suche', () => {
    expect(urlToPath('file:C:/Users/Test/Downloads/Mein%20Vertrag.pdf')).toBe('C:\\Users\\Test\\Downloads\\Mein Vertrag.pdf');
  });
});

describe('Suche (mit nachgestellter Windows-Suche)', () => {
  it('Treffer mit ids, nur im eigenen Benutzerordner', async () => {
    let sql = '';
    const run = async (s: string) => {
      sql = s;
      return JSON.stringify([
        { u: 'file:C:/Users/Test/Documents/Mietvertrag.pdf', n: 'Mietvertrag.pdf', d: '2026-03-01T10:00:00', e: '.pdf' },
        { u: 'file:C:/Windows/System32/geheim.txt', n: 'geheim.txt', d: '2026-03-01T10:00:00', e: '.txt' }
      ]);
    };
    const ds = new DocSearch(run, 'C:\\Users\\Test');
    const hits = await ds.search({ terms: ['Mietvertrag'], exts: [] });
    expect(sql).toContain('Mietvertrag');
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ name: 'Mietvertrag.pdf', folder: 'Documents', ext: '.pdf' });
    expect(ds.pathOf(hits[0].id)).toBe('C:\\Users\\Test\\Documents\\Mietvertrag.pdf');
    expect(ds.pathOf('unbekannt')).toBeUndefined();
  });
  it('ohne Doppelte (Laptop vor Handy-Spiegel) und ohne Office-Sperrdateien', async () => {
    const ds = new DocSearch(
      async () =>
        JSON.stringify([
          { u: 'file:C:/Users/Test/CrossDevice/Handy/x.pdf', n: 'x.pdf', d: '', e: '.pdf' },
          { u: 'file:C:/Users/Test/Downloads/x.pdf', n: 'x.pdf', d: '', e: '.pdf' },
          { u: 'file:C:/Users/Test/Downloads/~$brief.docx', n: '~$brief.docx', d: '', e: '.docx' }
        ]),
      'C:\\Users\\Test'
    );
    const hits = await ds.search({ terms: ['x'], exts: [] });
    expect(hits.map((h) => h.folder)).toEqual(['Downloads']);
    expect(buildSearchSql({ terms: ['x'], exts: [] }, 'C:\\Users\\Test')).toContain("NOT System.FileName LIKE '~$%'");
  });
  it('ein einzelnes Ergebnis (PowerShell liefert dann ein Objekt) und leere Ergebnisse', async () => {
    const one = new DocSearch(async () => JSON.stringify({ u: 'file:C:/Users/Test/a.txt', n: 'a.txt', d: '', e: '.txt' }), 'C:\\Users\\Test');
    expect((await one.search({ terms: ['a'], exts: [] }))[0].folder).toBe('Benutzerordner');
    const none = new DocSearch(async () => '', 'C:\\Users\\Test');
    expect(await none.search({ terms: ['x'], exts: [] })).toEqual([]);
  });
  it('gesprochene Antwort', () => {
    expect(docsSpoken({ terms: ['Mietvertrag'], exts: [] }, [])).toMatch(/nichts gefunden/);
    expect(docsSpoken({ terms: ['Mietvertrag'], exts: [] }, [{ id: '1', name: 'Mietvertrag.pdf', folder: 'Documents', modified: NOW, ext: '.pdf' }])).toMatch(
      /eine Datei gefunden:.*1\. Mietvertrag\.pdf – 24\. Nov\. 2026, Ordner Documents/s
    );
  });
});
