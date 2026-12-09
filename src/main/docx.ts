// Einfache Word-Datei (.docx) selbst erzeugen – ohne Zusatzprogramm.
// Eine .docx ist ein ZIP-Archiv mit drei XML-Dateien; Absätze = Zeilen des Textes.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { docxFileName } from '../shared/textactions';
import type { BrandKit } from '../shared/brand';
import { docxBrand, NS_R, relsXml } from './brandOffice';

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
export function crc32(buf: Buffer) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** ZIP-Archiv (Deflate) aus Dateien bauen */
export function zip(files: { name: string; data: Buffer }[], now = new Date()) {
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const comp = zlib.deflateRawSync(f.data);
    const crc = crc32(f.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8-Namen
    local.writeUInt16LE(8, 8); // Deflate
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, comp);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(comp.length, 20);
    central.writeUInt32LE(f.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// In XML nicht erlaubte Steuerzeichen entfernen
const clean = (s: string) => s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

/** Text → .docx (jede Zeile ein Absatz, Schrift Calibri 11). 0.83: mit Business-Design Kopf-/Fußzeile, Logo und eigene Schrift. */
export function buildDocx(text: string, now = new Date(), kit: BrandKit | null = null) {
  const br = kit ? docxBrand(kit) : null;
  const rPr = br ? `<w:rPr><w:rFonts w:ascii="${esc(br.font)}" w:hAnsi="${esc(br.font)}" w:cs="${esc(br.font)}"/></w:rPr>` : '';
  const paras = clean(text)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => (line.trim() ? `<w:p><w:r>${rPr}<w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>` : '<w:p/>'))
    .join('');
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ${NS_R}><w:body>${paras}<w:sectPr>${br?.sectRefs ?? ''}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const types = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${br?.types ?? ''}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return zip(
    [
      { name: '[Content_Types].xml', data: Buffer.from(types, 'utf8') },
      { name: '_rels/.rels', data: Buffer.from(rels, 'utf8') },
      { name: 'word/document.xml', data: Buffer.from(document, 'utf8') },
      ...(br ? [{ name: 'word/_rels/document.xml.rels', data: Buffer.from(relsXml(br.docRels), 'utf8') }, ...br.files] : [])
    ],
    now
  );
}

/** In den Ordner speichern – überschreibt nie (hängt „(2)“, „(3)“ … an). Liefert den Pfad. */
export function saveDocx(dir: string, text: string, now = new Date(), kit: BrandKit | null = null) {
  fs.mkdirSync(dir, { recursive: true });
  const name = docxFileName(text, now);
  let file = path.join(dir, name);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, name.replace(/\.docx$/, ` (${i}).docx`));
  fs.writeFileSync(file, buildDocx(text, now, kit), { flag: 'wx' });
  return file;
}
