// 0.83 (GitHub-Liste: nexu-io/open-design – nur die Idee „ein Design für alles“, eigener Code, nichts installiert):
// „Mein Business-Design“ – Firmenname, Slogan, zwei Farben, Schrift und Logo einmal einstellen; Präsentationen, Ausarbeitungen,
// Word-Dateien, Flyer und Excel-Tabellen von Jarvis nutzen es. Reine Logik (testbar).
// Das Logo liegt als Kopie im Jarvis-Datenordner (brand-logo.png / brand-logo.jpg) – nur auf diesem Laptop.

export const BRAND_FONTS = [
  { key: 'segoe', label: 'Segoe UI – modern', office: 'Segoe UI', css: '"Segoe UI", Arial, sans-serif' },
  { key: 'calibri', label: 'Calibri – klassisch', office: 'Calibri', css: 'Calibri, "Segoe UI", Arial, sans-serif' },
  { key: 'arial', label: 'Arial – schlicht', office: 'Arial', css: 'Arial, Helvetica, sans-serif' },
  { key: 'verdana', label: 'Verdana – gut lesbar', office: 'Verdana', css: 'Verdana, Arial, sans-serif' },
  { key: 'trebuchet', label: 'Trebuchet MS – freundlich', office: 'Trebuchet MS', css: '"Trebuchet MS", Arial, sans-serif' },
  { key: 'georgia', label: 'Georgia – elegant (Serifen)', office: 'Georgia', css: 'Georgia, "Times New Roman", serif' },
  { key: 'cambria', label: 'Cambria – seriös (Serifen)', office: 'Cambria', css: 'Cambria, Georgia, serif' }
] as const;
export type BrandFontKey = (typeof BRAND_FONTS)[number]['key'];

export interface Brand {
  /** Design benutzen (Standard: aus) */
  on: boolean;
  name: string;
  slogan: string;
  /** Hauptfarbe „#RRGGBB“ */
  primary: string;
  /** Akzentfarbe „#RRGGBB“ */
  accent: string;
  font: BrandFontKey;
  /** Logo-Kopie vorhanden: Dateiendung, sonst '' */
  logo: '' | 'png' | 'jpg';
  /** auch für Schule-/Pflege-Themen (Standard: nur Business-Themen) */
  all: boolean;
}

export const DEFAULT_BRAND: Brand = { on: false, name: '', slogan: '', primary: '#0E3B5E', accent: '#E8B54A', font: 'segoe', logo: '', all: false };

export const LOGO_MAX_BYTES = 2 * 1024 * 1024;

export const isHex = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-f]{6}$/i.test(s);

const line = (v: unknown, max: number) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001F\u007F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';

/** Einstellungen streng prüfen – Unbekanntes wird zum Standard */
export function cleanBrand(raw: unknown): Brand {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    on: r.on === true,
    name: line(r.name, 60),
    slogan: line(r.slogan, 100),
    primary: isHex(r.primary) ? r.primary.toUpperCase() : DEFAULT_BRAND.primary,
    accent: isHex(r.accent) ? r.accent.toUpperCase() : DEFAULT_BRAND.accent,
    font: BRAND_FONTS.some((f) => f.key === r.font) ? (r.font as BrandFontKey) : DEFAULT_BRAND.font,
    logo: r.logo === 'png' || r.logo === 'jpg' ? r.logo : '',
    all: r.all === true
  };
}

export const brandFont = (b: Pick<Brand, 'font'>) => BRAND_FONTS.find((f) => f.key === b.font) ?? BRAND_FONTS[0];

/** Gilt das Design für dieses Thema? Business immer; Schule/Pflege/Feier nur mit „auch für Schule und Pflege“ */
export function brandApplies(b: Brand | null | undefined, kind: 'pflege' | 'business' | 'fest' | undefined): boolean {
  return !!b && b.on && (kind === 'business' || b.all);
}

// ---------- Farben ----------

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (c: number[]) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();
/** „#0e3b5e“ → „0E3B5E“ (für Office-Dateien) */
export const hex6 = (hex: string) => hex.replace('#', '').toUpperCase();

/** relative Helligkeit nach WCAG */
export function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Kontrast zweier Farben (1 bis 21) */
export function contrast(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}

/** Mischen: t = 0 → a, t = 1 → b */
export function mix(a: string, b: string, t: number): string {
  const ca = rgb(a);
  const cb = rgb(b);
  return toHex(ca.map((v, i) => v + (cb[i] - v) * t));
}

/** Gut lesbare Schriftfarbe auf dieser Fläche (weiß oder fast schwarz) */
export function readableOn(bg: string): string {
  return contrast(bg, '#FFFFFF') >= contrast(bg, '#1A1A1A') ? '#FFFFFF' : '#1A1A1A';
}

/** Farbe als Schrift auf Weiß: zu helle Farben werden so weit abgedunkelt, bis sie lesbar sind (Kontrast ≥ 4,5) */
export function inkOnWhite(hex: string): string {
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mix(hex, '#000000', t);
    if (contrast(c, '#FFFFFF') >= 4.5) return c;
  }
  return '#1A1A1A';
}

// ---------- Logo ----------

export interface ImageInfo {
  type: 'png' | 'jpg';
  width: number;
  height: number;
}

/** PNG/JPEG erkennen und Größe lesen (nur die Kopfdaten, keine Bildbibliothek) – sonst null */
export function imageInfo(buf: Uint8Array): ImageInfo | null {
  const u16 = (i: number) => (buf[i] << 8) | buf[i + 1];
  const u32 = (i: number) => ((buf[i] << 24) >>> 0) + (buf[i + 1] << 16) + (buf[i + 2] << 8) + buf[i + 3];
  const sane = (w: number, h: number) => w >= 16 && h >= 16 && w <= 8000 && h <= 8000;
  if (buf.length > 24 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => buf[i] === v)) {
    // erster Block muss IHDR sein
    if (String.fromCharCode(buf[12], buf[13], buf[14], buf[15]) !== 'IHDR') return null;
    const width = u32(16);
    const height = u32(20);
    return sane(width, height) ? { type: 'png', width, height } : null;
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) return null;
      const m = buf[i + 1];
      if (m === 0xff) {
        i++;
        continue;
      }
      if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) {
        i += 2;
        continue;
      }
      if (m === 0xd9 || m === 0xda) return null; // Bildende/Bilddaten vor der Größe → kaputt
      // SOF0–SOF15 außer DHT (C4), JPG (C8), DAC (CC)
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) {
        const height = u16(i + 5);
        const width = u16(i + 7);
        return sane(width, height) ? { type: 'jpg', width, height } : null;
      }
      i += 2 + u16(i + 2);
    }
  }
  return null;
}

/** In ein Feld einpassen, Seitenverhältnis bleibt */
export function fitBox(w: number, h: number, maxW: number, maxH: number): { w: number; h: number } {
  const s = Math.min(maxW / w, maxH / h);
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

/** Design + gelesenes Logo – so bekommen es die Datei-Bauer */
export interface BrandKit {
  brand: Brand;
  logo: (ImageInfo & { data: Uint8Array }) | null;
}

/** Logo als data:-Adresse (für Flyer und Vorschau) */
export function logoDataUrl(logo: BrandKit['logo']): string {
  if (!logo) return '';
  let bin = '';
  for (let i = 0; i < logo.data.length; i += 0x8000) bin += String.fromCharCode(...logo.data.subarray(i, i + 0x8000));
  return `data:image/${logo.type === 'png' ? 'png' : 'jpeg'};base64,${btoa(bin)}`;
}

/** Excel-Druckkopf: Firmenname links (fett), Datum rechts; „&“ muss in Kopfzeilen verdoppelt werden */
export function xlsxHeader(b: Brand): string {
  const amp = (s: string) => s.replace(/&/g, '&&');
  const left = [b.name, b.slogan].filter(Boolean).map(amp);
  return `&L&B${left[0] ?? ''}&B${left[1] ? ' – ' + left[1] : ''}&R&D`;
}

// ---------- Befehle ----------

export type BrandCommand = { kind: 'open' } | { kind: 'on' } | { kind: 'off' };

const BD = '(?:business|firmen|geschäfts|geschafts)[-\\s]?design';

/** „Mein Business-Design“ · „Öffne mein Firmendesign“ · „Business-Design an/aus“ · „Benutze mein Business-Design“ */
export function parseBrandCommand(text: string): BrandCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (new RegExp(`^(?:schalte?\\s+)?(?:mein(?:e|en)?\\s+|das\\s+)?${BD}\\s+(an|ein|aus|ab)(?:schalten)?$`, 'i').test(t)) {
    return /\s(an|ein)(?:schalten)?$/i.test(t) ? { kind: 'on' } : { kind: 'off' };
  }
  if (new RegExp(`^(?:benutze?|verwende|nutze)\\s+(?:mein(?:e|en)?\\s+|das\\s+)?${BD}$`, 'i').test(t)) return { kind: 'on' };
  if (new RegExp(`^(?:kein|ohne)\\s+${BD}$`, 'i').test(t)) return { kind: 'off' };
  if (new RegExp(`^(?:(?:öffne|zeig(?:e)?(?:\\s+mir)?|bearbeite|ändere?|stell(?:e)?)\\s+)?(?:mein(?:e|en)?\\s+|das\\s+)?${BD}(?:\\s+(?:öffnen|einstellen|zeigen|ändern|bearbeiten|ein))?$`, 'i').test(t)) return { kind: 'open' };
  return null;
}
