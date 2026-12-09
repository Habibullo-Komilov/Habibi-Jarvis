// 0.83: „Mein Business-Design“ in Word-Dateien – Kopfzeile mit Logo und Firmenname, Fußzeile mit Slogan und Seitenzahl.
// Wird von docx.ts (Text → Word) und office.ts (Ausarbeitung) benutzt; eigene Datei, damit es keinen Import-Kreis gibt.
import { brandFont, fitBox, hex6, inkOnWhite, type BrandKit } from '../shared/brand';

const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
export const NS_R = `xmlns:r="${REL}"`;
const NS_DRAW =
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';

export const relsXml = (items: [string, string, string][]) =>
  `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

/** Content-Type für das Logo */
export const imageDefault = (t: 'png' | 'jpg') => (t === 'png' ? '<Default Extension="png" ContentType="image/png"/>' : '<Default Extension="jpeg" ContentType="image/jpeg"/>');
export const logoFile = (t: 'png' | 'jpg') => (t === 'png' ? 'logo.png' : 'logo.jpeg');

/** EMU je Zoll */
export const EMU = 914400;

export interface DocxBrand {
  /** zusätzliche Dateien im ZIP (Kopf-, Fußzeile, Logo, Beziehungen) */
  files: { name: string; data: Buffer }[];
  /** zusätzliche Einträge für [Content_Types].xml */
  types: string;
  /** Beziehungen für word/_rels/document.xml.rels */
  docRels: [string, string, string][];
  /** Verweise am Anfang von w:sectPr */
  sectRefs: string;
  font: string;
  /** Überschriften-Farbe (lesbar auf Weiß), ohne # */
  ink: string;
  accent: string;
}

/** Word-Teile für das Business-Design */
export function docxBrand(kit: BrandKit): DocxBrand {
  const b = kit.brand;
  const font = brandFont(b).office;
  const ink = hex6(inkOnWhite(b.primary));
  const accent = hex6(b.accent);
  const rf = `<w:rFonts w:ascii="${esc(font)}" w:hAnsi="${esc(font)}" w:cs="${esc(font)}"/>`;
  const files: { name: string; data: Buffer }[] = [];
  let logoRun = '';
  let types = '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>';
  if (kit.logo) {
    const name = logoFile(kit.logo.type);
    const s = fitBox(kit.logo.width, kit.logo.height, Math.round(1.9 * EMU), Math.round(0.55 * EMU));
    files.push({ name: `word/media/${name}`, data: Buffer.from(kit.logo.data) });
    files.push({ name: 'word/_rels/header1.xml.rels', data: Buffer.from(relsXml([['rId1', 'image', `media/${name}`]]), 'utf8') });
    types += imageDefault(kit.logo.type);
    logoRun = `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${s.w}" cy="${s.h}"/><wp:docPr id="1" name="Logo" descr="Logo"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${s.w}" cy="${s.h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  }
  // Kopfzeile: Logo links, Firmenname rechts, darunter eine Linie in der Akzentfarbe
  const header = `${X}<w:hdr ${NS_W} ${NS_R} ${NS_DRAW}><w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="9072"/></w:tabs><w:spacing w:after="0"/></w:pPr>${logoRun}${
    b.name ? `<w:r><w:tab/></w:r><w:r><w:rPr>${rf}<w:b/><w:color w:val="${ink}"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">${esc(b.name)}</w:t></w:r>` : ''
  }</w:p><w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="1" w:color="${accent}"/></w:pBdr><w:spacing w:after="240"/></w:pPr></w:p></w:hdr>`;
  const small = `<w:rPr>${rf}<w:color w:val="7F7F7F"/><w:sz w:val="16"/></w:rPr>`;
  const footText = [b.name, b.slogan].filter(Boolean).join(' · ');
  const footer = `${X}<w:ftr ${NS_W} ${NS_R}><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r>${small}<w:t xml:space="preserve">${esc(footText ? footText + ' · Seite ' : 'Seite ')}</w:t></w:r>` +
    // Seitenzahl als Feld mit eigener Schrift an jedem Teil (sonst setzt Word die Zahl in der Standardschrift)
    `<w:r>${small}<w:fldChar w:fldCharType="begin"/></w:r><w:r>${small}<w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r>${small}<w:fldChar w:fldCharType="separate"/></w:r><w:r>${small}<w:t>1</w:t></w:r><w:r>${small}<w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`;
  files.push({ name: 'word/header1.xml', data: Buffer.from(header, 'utf8') }, { name: 'word/footer1.xml', data: Buffer.from(footer, 'utf8') });
  return {
    files,
    types,
    docRels: [
      ['rIdBrandH', 'header', 'header1.xml'],
      ['rIdBrandF', 'footer', 'footer1.xml']
    ],
    sectRefs: '<w:headerReference w:type="default" r:id="rIdBrandH"/><w:footerReference w:type="default" r:id="rIdBrandF"/>',
    font,
    ink,
    accent
  };
}
