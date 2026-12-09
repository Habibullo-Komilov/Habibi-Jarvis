// 0.99: Bilder für PowerPoint/Word selbst zeichnen – PNG ohne Zusatzmodule (zlib + crc32 aus docx.ts).
// Farbverlauf + große einfache Form je Grafikart, in den Vorlagenfarben. Dazu: eigene Bilder aus Dokumente\Jarvis-Bilder.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { crc32 } from './docx';
import type { GraphicKind } from '../shared/office';

export interface OfficeImage {
  name: string;
  data: Buffer;
  type: 'png' | 'jpg';
}

export const GFX_W = 1200;
export const GFX_H = 800;

type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const mixc = (a: RGB, b: RGB, t: number): RGB => [Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t), Math.round(a[2] + (b[2] - a[2]) * t)];

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

/** RGB-Pixel (1200×800) → PNG-Datei */
export function encodePng(pixels: Uint8Array, w = GFX_W, h = GFX_H): Buffer {
  const raw = Buffer.alloc(h * (1 + w * 3));
  for (let y = 0; y < h; y++) {
    raw[y * (1 + w * 3)] = 0; // Filter: keiner
    raw.set(pixels.subarray(y * w * 3, (y + 1) * w * 3), y * (1 + w * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // Bittiefe
  ihdr[9] = 2; // Farbe: RGB
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** Form-Test je Grafikart: Koordinaten normiert auf -1..1 (Mitte 0,0), true = Formfarbe */
function inShape(kind: GraphicKind, x: number, y: number): boolean {
  switch (kind) {
    case 'herz': {
      // Herz-Kurve: (x²+y²-1)³ - x²y³ < 0 (y nach unten → spiegeln)
      const yy = -y * 1.15 + 0.12;
      const xx = x * 1.05;
      const v = Math.pow(xx * xx + yy * yy - 1, 3) - xx * xx * yy * yy * yy;
      return v < 0;
    }
    case 'lunge': {
      const lung = (cx: number) => Math.pow((x - cx) / 0.34, 2) + Math.pow((y - 0.12) / 0.52, 2) < 1;
      const trachea = Math.abs(x) < 0.07 && y < -0.25 && y > -0.85;
      return lung(-0.42) || lung(0.42) || trachea;
    }
    case 'kreuz':
      return (Math.abs(x) < 0.22 && Math.abs(y) < 0.62) || (Math.abs(y) < 0.22 && Math.abs(x) < 0.62);
    case 'kalender': {
      const frame = Math.abs(x) < 0.62 && y > -0.55 && y < 0.6;
      const inner = Math.abs(x) < 0.5 && y > -0.28 && y < 0.48;
      const head = Math.abs(x) < 0.62 && y > -0.55 && y <= -0.28;
      const dots = inner && Math.abs(((x + 0.5) * 4) % 1 - 0.5) < 0.18 && Math.abs(((y + 0.28) * 3) % 1 - 0.5) < 0.22;
      return head || (frame && !inner) || dots;
    }
    case 'diagramm': {
      const bars = [0.3, 0.55, 0.42, 0.78];
      const i = Math.floor((x + 0.7) / 0.35);
      const inBar = i >= 0 && i < 4 && Math.abs(x - (-0.7 + i * 0.35 + 0.175)) < 0.11 && y < 0.55 && y > 0.55 - bars[i];
      const axis = (Math.abs(y - 0.55) < 0.03 && Math.abs(x) < 0.75) || (Math.abs(x + 0.75) < 0.03 && y > -0.5 && y < 0.55);
      return inBar || axis;
    }
    case 'buch': {
      const page = (s: number) => x * s > 0.03 && x * s < 0.62 && Math.abs(y) < 0.48 - Math.abs(x) * 0.12;
      const lines = Math.abs(x) > 0.14 && Math.abs(x) < 0.52 && Math.abs(((y + 0.36) * 5) % 1 - 0.5) < 0.16 && Math.abs(y) < 0.36;
      return page(1) || page(-1) ? !lines : Math.abs(x) < 0.035 && Math.abs(y) < 0.5;
    }
    case 'waage': {
      const post = Math.abs(x) < 0.045 && y > -0.55 && y < 0.45;
      const beam = Math.abs(y + 0.55) < 0.045 && Math.abs(x) < 0.68;
      const pan = (cx: number) => Math.pow((x - cx) / 0.3, 2) + Math.pow((y - 0.05) / 0.16, 2) < 1 && y > -0.12;
      const strings = (cx: number) => Math.abs(x - cx) < 0.03 + Math.abs(y + 0.25) * 0.5 && y > -0.55 && y < -0.05;
      const base = Math.abs(y - 0.48) < 0.05 && Math.abs(x) < 0.3;
      return post || beam || pan(-0.55) || pan(0.55) || strings(-0.55) || strings(0.55) || base;
    }
    default:
      return false;
  }
}

/** Grafik als PNG: Verlauf (dunkel → Akzent) + große Form in Akzentfarbe 2, weiche Kreise als Deko */
export function makeGraphicPng(kind: GraphicKind, colors: { bg: string; acc: string; acc2: string } = { bg: '0B1620', acc: '2ED3F0', acc2: 'FF8A1F' }): Buffer {
  const bg = rgb(colors.bg);
  const acc = rgb(colors.acc);
  const acc2 = rgb(colors.acc2);
  const px = new Uint8Array(GFX_W * GFX_H * 3);
  for (let y = 0; y < GFX_H; y++) {
    for (let x = 0; x < GFX_W; x++) {
      const t = (x / GFX_W) * 0.6 + (y / GFX_H) * 0.4;
      let c = mixc(bg, acc, t * 0.55);
      // weiche Deko-Kreise
      const nx = (x / GFX_W) * 2 - 1;
      const ny = (y / GFX_H) * 2 - 1;
      const ring = Math.abs(Math.hypot(nx - 0.75, ny + 0.7) - 0.55) < 0.03 || Math.abs(Math.hypot(nx + 0.85, ny - 0.75) - 0.4) < 0.03;
      if (ring) c = mixc(c, acc, 0.5);
      // Form in der Mitte (etwas kleiner als das Bild)
      const sx = nx / 0.62;
      const sy = ny / 0.72;
      if (Math.abs(sx) < 1.05 && Math.abs(sy) < 1.05 && inShape(kind, sx, sy)) c = mixc(acc2, acc, 0.25);
      const i = (y * GFX_W + x) * 3;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
    }
  }
  return encodePng(px);
}

/** Eigenes Bild zum Stichwort suchen: Dateiname enthält das Stichwort (Kleinschreibung, ohne Umlaute zählt auch) */
const fold = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');

export function pickUserImages(dir: string, keywords: string[], max = 3): OfficeImage[] {
  let names: string[] = [];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return []; // Ordner fehlt → keine eigenen Bilder, kein Fehler
  }
  const kws = keywords.map(fold).map((k) => k.trim()).filter((k) => k.length >= 3);
  const scored = names
    .filter((n) => /\.(png|jpe?g)$/i.test(n))
    .map((n) => ({ n, score: kws.reduce((a, k) => a + (fold(n).includes(k) ? 1 : 0), 0) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.n.localeCompare(b.n))
    .slice(0, max);
  const out: OfficeImage[] = [];
  for (const { n } of scored) {
    try {
      const data = fs.readFileSync(path.join(dir, n));
      if (data.length < 100 || data.length > 8 * 1024 * 1024) continue;
      out.push({ name: n, data, type: /\.png$/i.test(n) ? 'png' : 'jpg' });
    } catch {
      /* Datei nicht lesbar – überspringen */
    }
  }
  return out;
}

/** Bild zu einem Abschnitt: eigenes Bild per Stichwort, sonst die gezeichnete Grafik */
export function imageForSection(
  section: { title: string; bullets: string[]; graphic?: GraphicKind; imageFile?: string },
  userImages: OfficeImage[],
  colors: { bg: string; acc: string; acc2: string }
): OfficeImage {
  if (section.imageFile) {
    const kw = fold(section.imageFile);
    const hit = userImages.find((u) => fold(u.name).includes(kw));
    if (hit) return hit;
  }
  const kind = section.graphic ?? 'keine';
  return { name: `grafik-${kind}.png`, data: makeGraphicPng(kind, colors), type: 'png' };
}
