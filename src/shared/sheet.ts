// 0.52: Excel-Tabellen nach Bedarf – KI-Antwort (Markdown-Tabelle) → Tabelle mit Zahlen/Text, optional Summenzeile.
// Reine Logik (testbar); die .xlsx-Datei baut main/xlsx.ts.

export type Cell = string | number;
export interface Sheet {
  title: string;
  header: string[];
  rows: Cell[][];
  /** Spalten (Index), für die eine Summenzeile mit Formel entsteht */
  sumCols: number[];
  /** Spalten mit Euro-Beträgen (Format „#.##0,00 €“) */
  euroCols: number[];
}

/** „12,50 €“ / „1.234,5“ / „7“ → Zahl; sonst null (Datum, Uhrzeit, Text bleiben Text) */
export function toNumber(s: string): number | null {
  // auch „1 727,75“ (Leerzeichen/geschütztes Leerzeichen als Tausendertrenner)
  const t = s.trim().replace(/\s*(€|eur|euro)$/i, '').replace(/^€\s*/, '').replace(/(\d)[\s\u00a0\u202f](?=\d{3}\b)/g, '$1');
  if (!/^-?\d{1,3}(\.\d{3})*(,\d+)?$|^-?\d+(,\d+)?$|^-?\d+\.\d+$/.test(t)) return null;
  if (/^\d{1,2}\.\d{1,2}\.?$/.test(t)) return null; // „1.12.“ = Datum
  const n = /,/.test(t) ? Number(t.replace(/\./g, '').replace(',', '.')) : /^\d{1,3}(\.\d{3})+$/.test(t) ? Number(t.replace(/\./g, '')) : Number(t);
  return Number.isFinite(n) ? n : null;
}

const cellsOf = (line: string) =>
  line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.replace(/\*\*/g, '').trim());

/** KI-Antwort → Tabelle. Erwartet „# Titel“, eine Markdown-Tabelle und optional „SUMME: Spalte, Spalte“. */
export function parseSheet(ai: string, fallbackTitle: string): Sheet | null {
  const lines = ai.replace(/\r/g, '').split('\n');
  const title = (lines.find((l) => /^#\s+/.test(l)) ?? '').replace(/^#\s+/, '').trim() || fallbackTitle;
  const tableLines = lines.filter((l) => /^\s*\|.*\|\s*$/.test(l));
  if (tableLines.length < 2) return null;
  const header = cellsOf(tableLines[0]).map((h) => h.slice(0, 60));
  if (!header.length || header.length > 26) return null;
  const body = tableLines.slice(1).filter((l) => !/^\s*\|?\s*:?-{2,}/.test(l));
  let raw = body.map((l) => {
    const c = cellsOf(l).slice(0, header.length);
    while (c.length < header.length) c.push('');
    return c;
  });
  // 0.52: eigene Summenzeilen der KI (feste Zahlen) entfernen – Jarvis setzt eine echte Formel
  const kiSum = raw.some((r) => r.slice(0, 2).some((c) => /^(summe|gesamt|total|insgesamt)\b/i.test(c)));
  raw = raw.filter((r) => !r.slice(0, 2).some((c) => /^(summe|gesamt|total|insgesamt)\b/i.test(c)));
  const rows: Cell[][] = raw.slice(0, 500).map((r) => r.map((c) => (c === '' ? '' : toNumber(c) ?? c.slice(0, 300))));
  const euroCols = header.map((h, i) => (/€|euro|betrag|preis|kosten|ausgabe|einnahme|summe|lohn|gehalt/i.test(h) || raw.some((r) => /€|eur\b/i.test(r[i] ?? '')) ? i : -1)).filter((i) => i >= 0);
  const sumLine = lines.find((l) => /^\s*SUMME\s*:/i.test(l));
  const wanted = sumLine ? sumLine.replace(/^\s*SUMME\s*:/i, '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean) : [];
  const numeric = (i: number) => rows.some((r) => typeof r[i] === 'number');
  let sumCols = header.map((h, i) => (wanted.includes(h.toLowerCase()) && numeric(i) ? i : -1)).filter((i) => i >= 0);
  // KI wollte summieren (eigene Summenzeile), aber ohne SUMME-Zeile → Geld-/Stunden-Spalten automatisch
  if (!sumCols.length && kiSum) sumCols = header.map((h, i) => (numeric(i) && /€|euro|betrag|preis|kosten|ausgabe|einnahme|stunden|std|anzahl|menge/i.test(h) ? i : -1)).filter((i) => i >= 0);
  return { title: title.slice(0, 80), header, rows, sumCols, euroCols: euroCols.filter((i) => rows.some((r) => typeof r[i] === 'number')) };
}

/** Spaltenbuchstabe (0 → A, 25 → Z) */
export const colLetter = (i: number) => String.fromCharCode(65 + i);

/** KI-Anweisung für Tabellen */
export const SHEET_PROMPT =
  'Du erstellst eine Tabelle für Excel. Antworte NUR in diesem Format: erste Zeile „# Titel“, dann EINE Markdown-Tabelle (Kopfzeile, Trennzeile, Datenzeilen), ' +
  'optional zuletzt eine Zeile „SUMME: Spaltenname, Spaltenname“ für Spalten, die summiert werden sollen. Höchstens 12 Spalten, sinnvolle Beispiel- oder Leerzeilen zum Ausfüllen. ' +
  'Zahlen ohne Tausenderpunkt, Komma als Dezimalzeichen, Euro mit „€“. Datum als TT.MM.JJJJ. Keine Erklärung außerhalb des Formats. Bei Gesundheitsthemen keine Dosierungen.';

export type MakeCommand = { kind: 'xlsx'; topic: string } | { kind: 'flyer'; topic: string };

/** „Erstelle eine Excel-Tabelle für meinen Dienstplan“ · „Mach einen Flyer für unser Sommerfest“ */
export function parseMakeCommand(text: string): MakeCommand | null {
  const t = text
    .trim()
    .replace(/^(hey|hallo|ok(ay)?|herr|ha)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  const x = t.match(/^(?:bitte\s+)?(?:erstell(?:e)?|mach(?:e)?|bau(?:e)?)\s+(?:mir\s+)?(?:bitte\s+)?(?:eine?n?\s+)?(?:excel(?:-?\s?tabelle|-?\s?datei|-?\s?liste)?|tabelle(?:\s+in\s+excel)?)\s+(?:für|über|zum thema|zum|zur|zu|mit)\s+(.{2,120})$/i);
  if (x) return { kind: 'xlsx', topic: x[1].replace(/^(meinen|meine|mein|einen|eine)\s+/i, '').trim() };
  const f = t.match(/^(?:bitte\s+)?(?:erstell(?:e)?|mach(?:e)?|bau(?:e)?|gestalte?)\s+(?:mir\s+)?(?:bitte\s+)?(?:eine?n?\s+)?(?:(?:profi|professionell\w*)\s*-?\s*)?(?:flyer|plakat|aushang|handzettel|einladung)\s+(?:für|über|zum thema|zum|zur|zu)\s+(.{2,120})$/i);
  if (f) return { kind: 'flyer', topic: f[1].trim() };
  return null;
}
