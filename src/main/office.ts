// 0.36 (Fahrplan k/o): PowerPoint- und Word-Dateien selbst bauen – ohne Zusatzmodule, ohne Internet.
// Office-Dateien sind ZIP-Archive mit XML; das ZIP schreibt docx.ts schon (zip/crc32).
import fs from 'node:fs';
import path from 'node:path';
import { zip } from './docx';
import { graphicForSection, officeFileName, type OfficeKind, type OfficeTemplate, type Outline } from '../shared/office';
import type { Sheet } from '../shared/sheet';
import { brandFont, fitBox, hex6, inkOnWhite, readableOn, type BrandKit } from '../shared/brand';
import { docxBrand, imageDefault, logoFile, NS_R as NS_R_DOC, relsXml } from './brandOffice';
import { buildXlsx } from './xlsx';
import { imageForSection, makeGraphicPng, type OfficeImage } from './officeGraphics';

const esc = (s: string) =>
  s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS_A = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const NS_R = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const NS_P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const rels = (items: [string, string, string][]) =>
  `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${items.map(([id, type, target]) => `<Relationship Id="${id}" Type="${REL}/${type}" Target="${target}"/>`).join('')}</Relationships>`;

// Farben im Jarvis-Stil (dunkel, Cyan, Orange)
const BG = '0B1620';
const ACC = '2ED3F0';
const ACC2 = 'FF8A1F';
const TXT = 'E8EEF5';

const themeXml = (dk2: string, lt2: string, a1: string, a2: string, major: string, minor: string) =>
  `${X}<a:theme ${NS_A} name="Jarvis"><a:themeElements><a:clrScheme name="Jarvis"><a:dk1><a:srgbClr val="000000"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="${dk2}"/></a:dk2><a:lt2><a:srgbClr val="${lt2}"/></a:lt2><a:accent1><a:srgbClr val="${a1}"/></a:accent1><a:accent2><a:srgbClr val="${a2}"/></a:accent2><a:accent3><a:srgbClr val="7FD8A6"/></a:accent3><a:accent4><a:srgbClr val="F5A524"/></a:accent4><a:accent5><a:srgbClr val="8A97A8"/></a:accent5><a:accent6><a:srgbClr val="F04452"/></a:accent6><a:hlink><a:srgbClr val="${a1}"/></a:hlink><a:folHlink><a:srgbClr val="8A97A8"/></a:folHlink></a:clrScheme><a:fontScheme name="Jarvis"><a:majorFont><a:latin typeface="${esc(major)}"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="${esc(minor)}"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Jarvis"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="28575"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`;
const THEME = themeXml(BG, TXT, ACC, ACC2, 'Segoe UI Semibold', 'Segoe UI');

const EMPTY_TREE = `<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree>`;
const masterXml = (bg: string) => `${X}<p:sldMaster ${NS_A} ${NS_R} ${NS_P}><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>${EMPTY_TREE}</p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
const LAYOUT = `${X}<p:sldLayout ${NS_A} ${NS_R} ${NS_P} type="blank" preserve="1"><p:cSld name="Leer">${EMPTY_TREE}</p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

const W = 12192000;
const H = 6858000;
let shapeId = 2;
function textBox(x: number, y: number, w: number, h: number, paras: string): string {
  const id = shapeId++;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Text ${id}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr wrap="square" lIns="0" rIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
}
function bar(x: number, y: number, w: number, h: number, color: string): string {
  const id = shapeId++;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Linie ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="${color}"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
}
const run = (t: string, size: number, color: string, bold = false, font = '') =>
  `<a:r><a:rPr lang="de-DE" sz="${size}" b="${bold ? 1 : 0}" dirty="0"><a:solidFill><a:srgbClr val="${color}"/></a:solidFill>${font ? `<a:latin typeface="${esc(font)}"/><a:cs typeface="${esc(font)}"/>` : ''}</a:rPr><a:t>${esc(t)}</a:t></a:r>`;
/** 0.83: Logo-Bild (Beziehung rIdLogo in jeder Folie) */
function pic(x: number, y: number, w: number, h: number): string {
  return picAt('rIdLogo', x, y, w, h, 'Logo');
}
/** 0.99: beliebiges Bild (Beziehung rid) auf der Folie */
function picAt(rid: string, x: number, y: number, w: number, h: number, name = 'Bild'): string {
  const id = shapeId++;
  return `<p:pic><p:nvPicPr><p:cNvPr id="${id}" name="${name} ${id}" descr="${name}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;
}
/** 0.83: weiße, abgerundete Fläche (hinter dem Logo auf farbigem Grund) */
function plate(x: number, y: number, w: number, h: number): string {
  const id = shapeId++;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="Fläche ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${x}" y="${y}"/><a:ext cx="${w}" cy="${h}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
}

function slideXml(body: string): string {
  return `${X}<p:sld ${NS_A} ${NS_R} ${NS_P}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
}

/** Gliederung → .pptx (Titelfolie + je Abschnitt eine Folie, 16:9, dunkles Jarvis-Design) */
/** 0.38: zwei Vorlagen im HJ-Stil */
const TEMPLATES: Record<OfficeTemplate, { bg: string; acc: string; acc2: string; txt: string; label: string }> = {
  pflege: { bg: '0B1620', acc: '2ED3F0', acc2: 'FF8A1F', txt: 'E8EEF5', label: 'Pflege · Schule' },
  business: { bg: '15171C', acc: 'E2B04A', acc2: '2ED3F0', txt: 'F2F2F2', label: 'Business' }
};

/** kleines HJ-Emblem (Sechseck) unten rechts */
function emblem(acc: string, txt: string): string {
  const id = shapeId++;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="HJ ${id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr><a:xfrm><a:off x="${W - 868680}" y="${H - 777240}"/><a:ext cx="548640" cy="502920"/></a:xfrm><a:prstGeom prst="hexagon"><a:avLst/></a:prstGeom><a:noFill/><a:ln w="19050"><a:solidFill><a:srgbClr val="${acc}"/></a:solidFill></a:ln></p:spPr><p:txBody><a:bodyPr anchor="ctr" lIns="0" rIns="0" tIns="0" bIns="0"/><a:lstStyle/><a:p><a:pPr algn="ctr"/>${run('HJ', 1200, txt, true)}</a:p></p:txBody></p:sp>`;
}
const bgXml = (bg: string) => `<p:bg><p:bgPr><a:solidFill><a:srgbClr val="${bg}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>`;
const GRP = `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`;
function notesBody(text: string): string {
  return `<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notizen"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="de-DE"/><a:t>${esc(text)}</a:t></a:r></a:p></p:txBody></p:sp>`;
}
const NOTES_MASTER = `${X}<p:notesMaster ${NS_A} ${NS_R} ${NS_P}><p:cSld><p:spTree>${GRP}<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notizen"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr><a:xfrm><a:off x="685800" y="4343400"/><a:ext cx="5486400" cy="4114800"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr><p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:endParaRPr lang="de-DE"/></a:p></p:txBody></p:sp></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:notesMaster>`;

/** 0.99: Folie mit ihren Bildern (Beziehungen rIdImg1…) */
interface SlideOut {
  xml: string;
  notes: string;
  images: { rid: string; img: OfficeImage }[];
}
const isSources = (title: string) => /^(quellen|literatur)/i.test(title);

/** 0.83: Folien im Business-Design – Titelfolie in der Hauptfarbe mit Logo auf weißer Fläche, Inhaltsfolien weiß mit Farbband links */
function brandSlides(o: Outline, kit: BrandKit, date: string, userImages: OfficeImage[] = []): SlideOut[] {
  const b = kit.brand;
  const P = hex6(b.primary);
  const A = hex6(b.accent);
  const onP = hex6(readableOn(b.primary));
  const ink = hex6(inkOnWhite(b.primary));
  const font = brandFont(b).office;
  const BODY = '262626';
  const MUTED = '7F7F7F';
  const sx = (bg: string, body: string) => `${X}<p:sld ${NS_A} ${NS_R} ${NS_P}><p:cSld>${bgXml(bg)}<p:spTree>${GRP}${body}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  const fit = (maxW: number, maxH: number) => (kit.logo ? fitBox(kit.logo.width, kit.logo.height, maxW, maxH) : null);
  const slides: SlideOut[] = [];
  const colors = { bg: P, acc: A, acc2: A };
  // Titelfolie: großes Verlaufsbild oben
  const titleImg: OfficeImage = { name: 'titel.png', data: makeGraphicPng(graphicForSection(o.title, o.sections.map((s) => s.title)), colors), type: 'png' };
  let logoXml = '';
  const big = fit(2743200, 914400);
  if (big) {
    const pad = 137160;
    logoXml = plate(731520, 548640, big.w + 2 * pad, big.h + 2 * pad) + pic(731520 + pad, 548640 + pad, big.w, big.h);
  }
  const who = b.name ? `<a:p>${run(b.name, 2000, onP, true, font)}${b.slogan ? run(` · ${b.slogan}`, 1800, onP, false, font) : ''}</a:p>` : '';
  slides.push({
    xml: sx(
      P,
      picAt('rIdImg1', 0, 0, W, 2100000, 'Titelbild') +
        logoXml +
        bar(914400, 2560320, 1371600, 54864, A) +
        textBox(914400, 2743200, W - 1828800, 1463040, `<a:p>${run(o.title, 4000, onP, true, font)}</a:p>`) +
        textBox(914400, 4297680, W - 1828800, 914400, `${who}<a:p>${run(date, 1400, onP, false, font)}</a:p>`) +
        bar(0, H - 91440, W, 91440, A)
    ),
    notes: 'ENTWURF von Jarvis – Inhalte bitte gegenprüfen.',
    images: [{ rid: 'rIdImg1', img: titleImg }]
  });
  const small = fit(1737360, 548640);
  const foot = [b.name, b.slogan].filter(Boolean).join(' · ');
  for (const s of o.sections) {
    const bullets = s.bullets.length
      ? s.bullets
          .slice(0, 6)
          .map((t) => `<a:p><a:pPr marL="342900" indent="-342900"><a:buClr><a:srgbClr val="${A}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="■"/><a:spcBef><a:spcPts val="800"/></a:spcBef></a:pPr>${run(t, 2000, BODY, false, font)}</a:p>`)
          .join('')
      : '<a:p><a:endParaRPr lang="de-DE"/></a:p>';
    const isSrc = isSources(s.title);
    // 0.99: Bild rechts, Text schmaler (Quellenfolie bleibt breit für die Links)
    const img = isSrc ? null : imageForSection(s, userImages, colors);
    slides.push({
      xml: sx(
        'FFFFFF',
        bar(0, 0, 228600, H, P) +
          textBox(731520, 457200, W - 1463040, 914400, `<a:p>${run(s.title, 3000, ink, true, font)}</a:p>`) +
          bar(731520, 1325880, 1097280, 45720, A) +
          textBox(731520, 1600200, img ? 7200000 : W - 2103120, H - 2560320, bullets) +
          (img ? picAt('rIdImg1', 8150000, 1600200, 3400000, 2266667) : '') +
          (isSrc ? textBox(731520, H - 914400, W - 3017520, 457200, `<a:p>${run(s.bullets[0] === 'Quellen bitte ergänzen' ? '⚠ Jarvis hat keine Quelle mit erreichbarem Link gefunden.' : `Links von Jarvis am ${date} geprüft – Inhalt bitte selbst gegenlesen.`, 1400, ink, false, font)}</a:p>`) : '') +
          (foot ? textBox(731520, H - 457200, W - 3017520, 320040, `<a:p>${run(foot, 1100, MUTED, false, font)}</a:p>`) : '') +
          (small ? pic(W - 365760 - small.w, H - 777240 + Math.round((548640 - small.h) / 2), small.w, small.h) : '')
      ),
      notes: s.notes || (isSrc ? 'Quellen vor dem Vortrag prüfen.' : ''),
      images: img ? [{ rid: 'rIdImg1', img }] : []
    });
  }
  return slides;
}

/** Gliederung → .pptx: Titelfolie + je Abschnitt eine Folie (höchstens 6 Zeilen), Sprechernotizen, Vorlage Pflege/Business, 0.99 mit Bildern */
export function buildPptx(o: Outline, now = new Date(), kit: BrandKit | null = null, userImages: OfficeImage[] = []): Buffer {
  shapeId = 2;
  const T = TEMPLATES[o.template ?? 'pflege'];
  let slides: SlideOut[] = [];
  const date = now.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' });
  const sx = (body: string) => `${X}<p:sld ${NS_A} ${NS_R} ${NS_P}><p:cSld>${bgXml(T.bg)}<p:spTree>${GRP}${body}${emblem(T.acc, T.txt)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  const colors = { bg: T.bg, acc: T.acc, acc2: T.acc2 };
  const titleImg: OfficeImage = { name: 'titel.png', data: makeGraphicPng(graphicForSection(o.title, o.sections.map((s) => s.title)), colors), type: 'png' };
  slides.push({
    xml: sx(
      picAt('rIdImg1', 0, 0, W, 2100000, 'Titelbild') +
        bar(914400, 2560320, 1371600, 54864, T.acc2) +
        textBox(914400, 2743200, W - 1828800, 1463040, `<a:p>${run(o.title, 4000, T.txt, true)}</a:p>`) +
        textBox(914400, 4297680, W - 1828800, 640080, `<a:p>${run(`${date} · ${T.label}`, 1800, T.acc)}</a:p>`)
    ),
    notes: 'ENTWURF von Jarvis – Inhalte bitte mit Lehrbuch, Leitlinie oder Praxisanleitung gegenprüfen.',
    images: [{ rid: 'rIdImg1', img: titleImg }]
  });
  for (const s of o.sections) {
    const bullets = s.bullets.length
      ? s.bullets
          .slice(0, 6)
          .map((b) => `<a:p><a:pPr marL="342900" indent="-342900"><a:buClr><a:srgbClr val="${T.acc}"/></a:buClr><a:buFont typeface="Arial"/><a:buChar char="•"/><a:spcBef><a:spcPts val="800"/></a:spcBef></a:pPr>${run(b, 2000, T.txt)}</a:p>`)
          .join('')
      : '<a:p><a:endParaRPr lang="de-DE"/></a:p>';
    const isSrc = isSources(s.title);
    // 0.99: Grafik/eigenes Bild rechts, Text schmaler (Quellenfolie bleibt breit)
    const img = isSrc ? null : imageForSection(s, userImages, colors);
    slides.push({
      xml: sx(
        textBox(731520, 457200, W - 1463040, 914400, `<a:p>${run(s.title, 3000, T.acc, true)}</a:p>`) +
          bar(731520, 1325880, 1097280, 45720, T.acc2) +
          textBox(731520, 1600200, img ? 7200000 : W - 2103120, H - 2560320, bullets) +
          (img ? picAt('rIdImg1', 8150000, 1600200, 3400000, 2266667) : '') +
          // Quellen schlägt die KI vor – können erfunden sein → sichtbarer Prüfhinweis
          (isSrc ? textBox(731520, H - 914400, W - 2103120, 457200, `<a:p>${run(s.bullets[0] === 'Quellen bitte ergänzen' ? '⚠ Jarvis hat keine Quelle mit erreichbarem Link gefunden.' : `Links von Jarvis am ${date} geprüft – Inhalt bitte selbst gegenlesen.`, 1400, T.acc2)}</a:p>`) : '')
      ),
      notes: s.notes || (/^quellen/i.test(s.title) ? 'Quellen vor dem Vortrag prüfen.' : ''),
      images: img ? [{ rid: 'rIdImg1', img }] : []
    });
  }
  // 0.83: „Mein Business-Design“ – eigene Folien in Firmenfarben, Schrift und mit Logo
  if (kit) {
    shapeId = 2;
    slides = brandSlides(o, kit, date, userImages);
  }
  // 0.99: Bilder einmalig als Medien ablegen (gleiche Grafik nur einmal)
  const media = new Map<string, { file: string; img: OfficeImage }>();
  const mediaFile = (img: OfficeImage) => {
    const key = `${img.name}:${img.data.length}`;
    if (!media.has(key)) media.set(key, { file: `image${media.size + 1}.${img.type === 'png' ? 'png' : 'jpeg'}`, img });
    return media.get(key)!.file;
  };
  for (const s of slides) for (const im of s.images) mediaFile(im.img);
  const logo = kit?.logo ?? null;
  const files: { name: string; data: Buffer }[] = [];
  const add = (name: string, s: string) => files.push({ name, data: Buffer.from(s, 'utf8') });
  const n = slides.length;
  add(
    '[Content_Types].xml',
    `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${logo ? imageDefault(logo.type) : ''}${[...media.values()].some((m) => m.img.type === 'png') && logo?.type !== 'png' ? imageDefault('png') : ''}${[...media.values()].some((m) => m.img.type === 'jpg') && logo?.type !== 'jpg' ? imageDefault('jpg') : ''}<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/theme/theme2.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>${slides.map((_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/><Override PartName="/ppt/notesSlides/notesSlide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`).join('')}</Types>`
  );
  add('_rels/.rels', rels([['rId1', 'officeDocument', 'ppt/presentation.xml']]));
  const nmId = `rId${n + 3}`;
  add(
    'ppt/presentation.xml',
    `${X}<p:presentation ${NS_A} ${NS_R} ${NS_P} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:notesMasterIdLst><p:notesMasterId r:id="${nmId}"/></p:notesMasterIdLst><p:sldIdLst>${slides.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${i + 3}"/>`).join('')}</p:sldIdLst><p:sldSz cx="${W}" cy="${H}"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`
  );
  add(
    'ppt/_rels/presentation.xml.rels',
    rels([['rId1', 'slideMaster', 'slideMasters/slideMaster1.xml'], ['rId2', 'theme', 'theme/theme1.xml'], ...slides.map((_, i): [string, string, string] => [`rId${i + 3}`, 'slide', `slides/slide${i + 1}.xml`]), [nmId, 'notesMaster', 'notesMasters/notesMaster1.xml']])
  );
  add('ppt/slideMasters/slideMaster1.xml', masterXml(kit ? 'FFFFFF' : BG));
  add('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'theme', '../theme/theme1.xml']]));
  add('ppt/slideLayouts/slideLayout1.xml', LAYOUT);
  add('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels([['rId1', 'slideMaster', '../slideMasters/slideMaster1.xml']]));
  const theme = kit ? themeXml(hex6(kit.brand.primary), 'FFFFFF', hex6(kit.brand.primary), hex6(kit.brand.accent), brandFont(kit.brand).office, brandFont(kit.brand).office) : THEME;
  add('ppt/theme/theme1.xml', theme);
  add('ppt/theme/theme2.xml', theme);
  if (logo) files.push({ name: `ppt/media/${logoFile(logo.type)}`, data: Buffer.from(logo.data) });
  for (const m of media.values()) files.push({ name: `ppt/media/${m.file}`, data: m.img.data });
  add('ppt/notesMasters/notesMaster1.xml', NOTES_MASTER);
  add('ppt/notesMasters/_rels/notesMaster1.xml.rels', rels([['rId1', 'theme', '../theme/theme2.xml']]));
  slides.forEach((s, i) => {
    add(`ppt/slides/slide${i + 1}.xml`, s.xml);
    add(
      `ppt/slides/_rels/slide${i + 1}.xml.rels`,
      rels([['rId1', 'slideLayout', '../slideLayouts/slideLayout1.xml'], ['rId2', 'notesSlide', `../notesSlides/notesSlide${i + 1}.xml`], ...(logo ? [['rIdLogo', 'image', `../media/${logoFile(logo.type)}`] as [string, string, string]] : []), ...s.images.map((im): [string, string, string] => [im.rid, 'image', `../media/${mediaFile(im.img)}`])])
    );
    add(`ppt/notesSlides/notesSlide${i + 1}.xml`, `${X}<p:notes ${NS_A} ${NS_R} ${NS_P}><p:cSld><p:spTree>${GRP}${notesBody(s.notes)}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`);
    add(`ppt/notesSlides/_rels/notesSlide${i + 1}.xml.rels`, rels([['rId1', 'notesMaster', '../notesMasters/notesMaster1.xml'], ['rId2', 'slide', `../slides/slide${i + 1}.xml`]]));
  });
  return zip(files, now);
}

/** Gliederung → .docx mit Titel, Überschriften, Absätzen und Aufzählungen; 0.99: Titelbild, Abschnittsbilder, „A: B“ als Tabelle */
export function buildOutlineDocx(o: Outline, now = new Date(), kit: BrandKit | null = null, userImages: OfficeImage[] = []): Buffer {
  // 0.83: Business-Design → eigene Schrift, Überschriften in der Hauptfarbe, Linie in der Akzentfarbe, Kopf-/Fußzeile mit Logo
  const br = kit ? docxBrand(kit) : null;
  const font = esc(br?.font ?? 'Calibri');
  const head = br?.ink ?? '0B5C6B';
  const p = (t: string, size: number, opts: { bold?: boolean; color?: string; after?: number; bullet?: boolean; line?: string } = {}) =>
    `<w:p><w:pPr>${opts.line ? `<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="${opts.line}"/></w:pBdr>` : ''}<w:spacing w:after="${opts.after ?? 160}"/>${opts.bullet ? '<w:ind w:left="567" w:hanging="283"/>' : ''}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${opts.bold ? '<w:b/>' : ''}${opts.color ? `<w:color w:val="${opts.color}"/>` : ''}<w:sz w:val="${size}"/></w:rPr><w:t xml:space="preserve">${esc((opts.bullet ? '•  ' : '') + t)}</w:t></w:r></w:p>`;
  // 0.99: Bilder sammeln (Titelbild + je Abschnitt mit Grafik ein kleines Bild)
  const T = TEMPLATES[o.template ?? 'pflege'];
  const colors = kit ? { bg: hex6(kit.brand.primary), acc: hex6(kit.brand.accent), acc2: hex6(kit.brand.accent) } : { bg: T.bg, acc: T.acc, acc2: T.acc2 };
  const images: { rid: string; file: string; img: OfficeImage }[] = [];
  const addImage = (img: OfficeImage) => {
    const hit = images.find((x) => x.img.name === img.name && x.img.data.length === img.data.length);
    if (hit) return hit.rid;
    const rid = `rIdImg${images.length + 1}`;
    images.push({ rid, file: `image${images.length + 1}.${img.type === 'png' ? 'png' : 'jpeg'}`, img });
    return rid;
  };
  let picId = 0;
  const picPara = (rid: string, cx: number, cy: number, name: string) =>
    `<w:p><w:pPr><w:spacing w:after="160"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${++picId}" name="${esc(name)}" descr="${esc(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${picId}" name="${esc(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  // 0.99: „Begriff: Erklärung“ (mind. 2 Zeilen hintereinander) → echte Word-Tabelle
  const cell = (t: string, bold: boolean) => `<w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr><w:p><w:r><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}"/>${bold ? '<w:b/>' : ''}<w:sz w:val="22"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r></w:p></w:tc>`;
  const table = (rows: [string, string][]) =>
    `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((b) => `<w:${b} w:val="single" w:sz="6" w:space="0" w:color="B0BEC5"/>`).join('')}</w:tblBorders></w:tblPr>${rows.map(([a, b]) => `<w:tr>${cell(a, true)}${cell(b, false)}</w:tr>`).join('')}</w:tbl><w:p><w:pPr><w:spacing w:after="80"/></w:pPr></w:p>`;
  const kv = (b: string) => b.match(/^([^:]{2,60}):\s+(.+)$/);
  let body = p(o.title, 40, { bold: true, color: head, after: 120, line: br?.accent });
  body += picPara(addImage({ name: 'titel.png', data: makeGraphicPng(graphicForSection(o.title, o.sections.map((s) => s.title)), colors), type: 'png' }), 5120640, 3413760, 'Titelbild');
  body += p(now.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), 20, { color: '666666', after: 360 });
  for (const s of o.sections) {
    body += p(s.title, 28, { bold: true, color: head, after: 120 });
    if ((s.graphic ?? 'keine') !== 'keine' || s.imageFile) body += picPara(addImage(imageForSection(s, userImages, colors)), 2011680, 1341120, s.title);
    let runRows: [string, string][] = [];
    const flush = () => {
      if (runRows.length >= 2) body += table(runRows);
      else for (const [a, b] of runRows) body += p(`${a}: ${b}`, 22);
      runRows = [];
    };
    s.bullets.forEach((b, i) => {
      const m = kv(b);
      if (m && !/https?:\/\//.test(m[1])) runRows.push([m[1].trim(), m[2].trim()]);
      else {
        flush();
        body += p(b, 22, { bullet: s.lists?.[i] === true });
      }
    });
    flush();
  }
  const NS_DRAW = 'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const document = `${X}<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" ${NS_R_DOC} ${NS_DRAW}><w:body>${body}<w:sectPr>${br?.sectRefs ?? ''}<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1134" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const imgTypes = `${images.some((x) => x.img.type === 'png') && kit?.logo?.type !== 'png' ? imageDefault('png') : ''}${images.some((x) => x.img.type === 'jpg') && kit?.logo?.type !== 'jpg' ? imageDefault('jpg') : ''}`;
  const docRels: [string, string, string][] = [...(br?.docRels ?? []), ...images.map((x): [string, string, string] => [x.rid, 'image', `media/${x.file}`])];
  return zip(
    [
      {
        name: '[Content_Types].xml',
        data: Buffer.from(
          `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${imgTypes}<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${br?.types ?? ''}</Types>`,
          'utf8'
        )
      },
      { name: '_rels/.rels', data: Buffer.from(rels([['rId1', 'officeDocument', 'word/document.xml']]), 'utf8') },
      { name: 'word/document.xml', data: Buffer.from(document, 'utf8') },
      { name: 'word/_rels/document.xml.rels', data: Buffer.from(relsXml(docRels), 'utf8') },
      ...images.map((x) => ({ name: `word/media/${x.file}`, data: x.img.data })),
      ...(br ? br.files : [])
    ],
    now
  );
}

/** 0.99: Gliederung → einfache Tabelle (Abschnitt | Inhalt), wenn keine fertige Tabelle vorliegt */
export function sheetFromOutline(o: Outline): Sheet {
  const rows: string[][] = [];
  for (const s of o.sections) {
    if (!s.bullets.length) rows.push([s.title, '']);
    s.bullets.forEach((b, i) => rows.push([i === 0 ? s.title : '', b]));
  }
  return { title: o.title, header: ['Abschnitt', 'Inhalt'], rows, sumCols: [], euroCols: [] };
}

export interface SaveOfficeExtra {
  /** fertige Tabelle für xlsx (sonst wird sie aus der Gliederung gebaut) */
  sheet?: Sheet;
  /** eigene Bilder aus Dokumente\Jarvis-Bilder */
  userImages?: OfficeImage[];
}

/** Speichern – überschreibt nie („(2)“, „(3)“ …). Liefert den Pfad. 0.99: auch xlsx. */
export function saveOffice(dir: string, kind: OfficeKind, o: Outline, now = new Date(), kit: BrandKit | null = null, extra: SaveOfficeExtra = {}): string {
  fs.mkdirSync(dir, { recursive: true });
  const name = officeFileName(o.title, kind);
  let file = path.join(dir, name);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, name.replace(/\.(pptx|docx|xlsx)$/, ` (${i}).$1`));
  const data = kind === 'pptx' ? buildPptx(o, now, kit, extra.userImages ?? []) : kind === 'xlsx' ? buildXlsx(extra.sheet ?? sheetFromOutline(o), now, kit?.brand ?? null) : buildOutlineDocx(o, now, kit, extra.userImages ?? []);
  fs.writeFileSync(file, data, { flag: 'wx' });
  return file;
}
