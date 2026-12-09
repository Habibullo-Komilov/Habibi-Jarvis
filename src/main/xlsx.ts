// 0.52: Excel-Datei (.xlsx) selbst bauen – ZIP mit XML (wie PowerPoint/Word), ohne Zusatzmodule.
// Kopfzeile fett/farbig, fixiert, mit Filter; Zahlen als Zahlen; Euro-Format; Summenzeile mit Formel (SUM).
import fs from 'node:fs';
import path from 'node:path';
import { zip } from './docx';
import { colLetter, type Cell, type Sheet } from '../shared/sheet';
import { brandFont, hex6, mix, readableOn, xlsxHeader, type Brand } from '../shared/brand';

const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const xml = (s: string) => Buffer.from('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' + s, 'utf8');

/** 0.83: mit Business-Design → Kopfzeile in der Hauptfarbe, eigene Schrift, Firmenname im Druckkopf (ohne Logo) */
export function buildXlsx(sh: Sheet, now = new Date(), brand: Brand | null = null): Buffer {
  const headFill = brand ? 'FF' + hex6(brand.primary) : 'FF0E3B5E';
  const headText = brand ? 'FF' + hex6(readableOn(brand.primary)) : 'FFFFFFFF';
  const sumFill = brand ? 'FF' + hex6(mix(brand.primary, '#FFFFFF', 0.88)) : 'FFE6F4FB';
  const font = esc(brand ? brandFont(brand).office : 'Calibri');
  const ncol = sh.header.length;
  const last = sh.rows.length + 1;
  // 0.83: ganze Zahlen (z. B. „Nr.“, „Anzahl“) ohne „,00“
  const intCol = (i: number) => sh.rows.every((r) => typeof r[i] !== 'number' || Number.isInteger(r[i]));
  const numStyle = (i: number) => (sh.euroCols.includes(i) ? 3 : intCol(i) ? 0 : 2);
  // Spaltenbreite nach dem angezeigten Text (8–45 Zeichen): „1.350,00 €“ statt „1350“ – sonst zeigt Excel „#######“ (gemessen 06.12.)
  const shown = (v: Cell | undefined, i: number) => {
    if (typeof v !== 'number') return String(v ?? '').length;
    if (numStyle(i) === 0) return String(v).length;
    const digits = String(Math.trunc(Math.abs(v))).length;
    return (v < 0 ? 1 : 0) + digits + Math.floor((digits - 1) / 3) + 3 + (sh.euroCols.includes(i) ? 2 : 0);
  };
  const total = (i: number) => sh.rows.reduce((a, r) => a + (typeof r[i] === 'number' ? Math.abs(r[i] as number) : 0), 0);
  // breitere Schriften brauchen mehr Platz
  const wide = brand && ['georgia', 'verdana', 'cambria', 'trebuchet'].includes(brand.font) ? 1.2 : 1;
  const widths = sh.header.map((h, i) =>
    Math.min(45, Math.ceil(wide * Math.max(8, h.length + 3, ...sh.rows.map((r) => shown(r[i], i) + 2), sh.sumCols.includes(i) ? shown(total(i), i) + 2 : 0)))
  );
  const cell = (ref: string, v: string | number, style: number) =>
    typeof v === 'number' ? `<c r="${ref}" s="${style}"><v>${v}</v></c>` : v === '' ? `<c r="${ref}" s="${style}"/>` : `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
  const rowsXml = [
    `<row r="1">${sh.header.map((h, i) => cell(`${colLetter(i)}1`, h, 1)).join('')}</row>`,
    ...sh.rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, i) => cell(`${colLetter(i)}${ri + 2}`, v, typeof v === 'number' ? numStyle(i) : 0)).join('')}</row>`)
  ];
  if (sh.sumCols.length) {
    const sr = last + 1;
    const cells = sh.header.map((_, i) => {
      const ref = `${colLetter(i)}${sr}`;
      if (i === 0 && !sh.sumCols.includes(0)) return `<c r="${ref}" s="4" t="inlineStr"><is><t>Summe</t></is></c>`;
      if (!sh.sumCols.includes(i)) return `<c r="${ref}" s="4"/>`;
      return `<c r="${ref}" s="${sh.euroCols.includes(i) ? 5 : 4}"><f>SUM(${colLetter(i)}2:${colLetter(i)}${last})</f></c>`;
    });
    rowsXml.push(`<row r="${sr}">${cells.join('')}</row>`);
  }
  const lastCol = colLetter(ncol - 1);
  const sheet = xml(
    // 0.83: Drucken auf Seitenbreite (breite Tabellen quer) statt auf zwei Seiten verteilt
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` +
      `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
      `<sheetData>${rowsXml.join('')}</sheetData><autoFilter ref="A1:${lastCol}${last}"/>` +
      `<pageMargins left="0.5" right="0.5" top="0.75" bottom="0.75" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${ncol > 6 ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>` +
      (brand ? `<headerFooter><oddHeader>${esc(xlsxHeader(brand))}</oddHeader><oddFooter>&amp;R&amp;P / &amp;N</oddFooter></headerFooter>` : '') +
      `</worksheet>`
  );
  const styles = xml(
    `<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
      `<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/></numFmts>` +
      `<fonts count="2"><font><sz val="11"/><name val="${font}"/></font><font><b/><sz val="11"/><color rgb="${headText}"/><name val="${font}"/></font></fonts>` +
      `<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>` +
      `<fill><patternFill patternType="solid"><fgColor rgb="${headFill}"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="${sumFill}"/></patternFill></fill></fills>` +
      `<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs>` +
      `<cellXfs count="6"><xf/>` +
      `<xf fontId="1" fillId="2" applyFont="1" applyFill="1"/>` +
      `<xf numFmtId="2" applyNumberFormat="1"/>` +
      `<xf numFmtId="164" applyNumberFormat="1"/>` +
      `<xf fontId="0" fillId="3" applyFill="1"/>` +
      `<xf numFmtId="164" fillId="3" applyNumberFormat="1" applyFill="1"/></cellXfs></styleSheet>`
  );
  const sheetName = esc(sh.title.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Tabelle');
  return zip(
    [
      {
        name: '[Content_Types].xml',
        data: xml(
          `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
            `<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>` +
            `<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>` +
            `<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`
        )
      },
      { name: '_rels/.rels', data: xml(`<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`) },
      {
        name: 'xl/workbook.xml',
        data: xml(
          `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${sheetName}" sheetId="1" r:id="rId1"/></sheets>` +
            `<definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${sheetName.replace(/'/g, "''")}'!$A$1:$${lastCol}$${last}</definedName></definedNames><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`
        )
      },
      {
        name: 'xl/_rels/workbook.xml.rels',
        data: xml(
          `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
            `<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`
        )
      },
      { name: 'xl/worksheets/sheet1.xml', data: sheet },
      { name: 'xl/styles.xml', data: styles }
    ],
    now
  );
}

/** Sicherer Dateiname, nie überschreiben */
export function uniqueFile(dir: string, base: string, ext: string): string {
  fs.mkdirSync(dir, { recursive: true });
  const clean = base.replace(/[<>:"/\\|?*\u0000-\u001F]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) || 'Jarvis';
  let file = path.join(dir, `${clean}.${ext}`);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${clean} (${i}).${ext}`);
  return file;
}
