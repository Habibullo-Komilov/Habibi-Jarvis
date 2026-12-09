import { describe, expect, it } from 'vitest';
import { parseMakeCommand, parseSheet, toNumber } from '../src/shared/sheet';
import { flyerHtml, parseFlyer } from '../src/shared/flyer';
import { buildXlsx } from '../src/main/xlsx';

describe('0.52: Excel', () => {
  it('Zahlen erkennen', () => {
    expect(toNumber('12,50 €')).toBe(12.5);
    expect(toNumber('1.234,5')).toBe(1234.5);
    expect(toNumber('7')).toBe(7);
    expect(toNumber('01.12.2026')).toBeNull();
    expect(toNumber('Frühdienst')).toBeNull();
  });
  it('Tabelle aus KI-Antwort + Datei', () => {
    const ai = '# Haushaltsbuch Dezember\n| Datum | Was | Betrag |\n|---|---|---|\n| 01.12.2026 | Miete | 450,00 € |\n| 03.12.2026 | Einkauf | 62,30 € |\nSUMME: Betrag';
    const s = parseSheet(ai, 'Haushalt')!;
    expect(s.title).toBe('Haushaltsbuch Dezember');
    expect(s.header).toEqual(['Datum', 'Was', 'Betrag']);
    expect(s.rows[0]).toEqual(['01.12.2026', 'Miete', 450]);
    expect(s.sumCols).toEqual([2]);
    expect(s.euroCols).toEqual([2]);
    const buf = buildXlsx(s);
    expect(buf.subarray(0, 2).toString()).toBe('PK');
    const txt = buf.toString('latin1');
    expect(txt).toContain('xl/worksheets/sheet1.xml');
  });
  it('Befehle', () => {
    expect(parseMakeCommand('Jarvis, erstelle eine Excel-Tabelle für meinen Dienstplan')).toEqual({ kind: 'xlsx', topic: 'Dienstplan' });
    expect(parseMakeCommand('Mach mir eine Tabelle für mein Haushaltsbuch')).toEqual({ kind: 'xlsx', topic: 'Haushaltsbuch' });
    expect(parseMakeCommand('Erstelle einen Flyer für unser Sommerfest')).toEqual({ kind: 'flyer', topic: 'unser Sommerfest' });
    expect(parseMakeCommand('Gestalte einen professionellen Flyer zum Thema Händehygiene')).toEqual({ kind: 'flyer', topic: 'Händehygiene' });
    expect(parseMakeCommand('Erstelle eine Präsentation über Diabetes')).toBeNull();
  });
});

describe('0.52: Flyer', () => {
  it('Inhalt lesen und sicheres HTML', () => {
    const f = parseFlyer('TITEL: Sommerfest 2026\nUNTERTITEL: Wir feiern <zusammen>!\nPUNKT: Grillen\nPUNKT: Musik\nPUNKT: Spiele\nDATUM: 12.07.2026\nORT: [Adresse]\nKONTAKT: [Telefon]\nAUFRUF: Komm vorbei!', 'Sommerfest')!;
    expect(f.style).toBe('fest');
    expect(f.points).toHaveLength(3);
    const h = flyerHtml(f);
    expect(h).toContain('Wir feiern &lt;zusammen&gt;!');
    expect(h).not.toMatch(/<script|https?:\/\//);
    expect(parseFlyer('TITEL: X', 't')).toBeNull();
  });
});

describe('0.52: Fehler aus dem echten Test', () => {
  it('leeres DATUM frisst nicht die nächste Zeile, keine doppelten Punkte', () => {
    const f = parseFlyer('TITEL: Händehygiene\nUNTERTITEL: x\nPUNKT: • Desinfektion\nPUNKT: - Waschtechnik\nDATUM:\nORT:\nKONTAKT: [Telefon]\nAUFRUF: Mach mit!', 'Hygiene Pflege')!;
    expect(f.date).toBe('');
    expect(f.place).toBe('');
    expect(f.points).toEqual(['Desinfektion', 'Waschtechnik']);
    expect(f.call).toBe('Mach mit!');
  });
  it('KI-Summenzeile → echte Formel, „1 727,75“ ist eine Zahl', () => {
    expect(toNumber('1 727,75')).toBe(1727.75);
    const s = parseSheet('# H\n| Datum | Beschreibung | Ausgaben (€) |\n|---|---|---|\n| 01.12.2026 | Miete | 450,00 |\n|  | **SUMME** | 1 727,75 |', 'H')!;
    expect(s.rows).toHaveLength(1);
    expect(s.sumCols).toEqual([2]);
  });
});
