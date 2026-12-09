// 0.62: PDF- und QR-Werkzeuge (Idee aus shot-easy, eigener Code mit pdf-lib/qrcode, alles lokal, nichts geht ins Internet).
// „Mach einen QR-Code für www…“ · „Füge PDFs zusammen“ · „Mach aus den Fotos ein PDF“. Reine Logik (testbar).
import { looksSecret } from './memory';

export type DocCommand = { kind: 'qr'; text: string } | { kind: 'merge' } | { kind: 'images' };

const strip = (t: string) =>
  t
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .trim();

export function parseDocCommand(text: string): DocCommand | null {
  const t = strip(text);
  const low = t.toLowerCase().replace(/[.!?]+$/, '');
  const q = t.match(/^(?:(?:bitte\s+)?(?:mach|erstell|erzeug|generier)(?:e)?\s+(?:mir\s+)?(?:bitte\s+)?(?:einen?\s+)?)?qr[- ]?code\s+(?:für|zu|mit|von|aus)\s+(?:dem\s+|der\s+|den\s+|diese[rnm]?\s+)?(?:text\s+|link\s+|seite\s+|adresse\s+)?[„"]?(.{1,500}?)[“"]?[.!]?$/i);
  if (q) return { kind: 'qr', text: q[1].trim() };
  if (/^(?:(?:bitte\s+)?(?:füg|füge|fueg|verbinde?|vereine?)\s+(?:mir\s+)?(?:die\s+|meine\s+|mehrere\s+)?(?:pdfs?|pdf-dateien)\s+(?:zusammen|zu einer|zu einem)?.*|(?:pdfs?|pdf-dateien)\s+(?:zusammenfügen|verbinden|vereinen|zusammen)|pdf zusammenfügen)$/.test(low)) return { kind: 'merge' };
  if (/^(?:(?:mach|erstell)e?\s+(?:mir\s+)?(?:aus\s+)?(?:den\s+|meinen\s+|diesen\s+)?(?:fotos|bildern|bilder|scans|seiten)\s+(?:ein(?:e|en)?\s+)?pdf|(?:fotos|bilder|scans)\s+(?:zu|in|als)\s+(?:einem?\s+)?pdf(?:\s+machen|\s+umwandeln)?|foto[- ]?pdf)$/.test(low)) return { kind: 'images' };
  return null;
}

/** QR-Inhalt prüfen: nicht leer, nicht zu lang, keine Passwörter/PINs/Kontonummern */
export function checkQrText(t: string): string | null {
  const s = t.trim();
  if (!s) return 'Wofür soll der QR-Code sein? Sag zum Beispiel: Mach einen QR-Code für www.meine-seite.de.';
  if (s.length > 500) return 'Das ist zu lang für einen gut lesbaren QR-Code (höchstens 500 Zeichen).';
  if (looksSecret(s)) return 'Passwörter, PINs oder Kontonummern packe ich nicht in einen QR-Code.';
  return null;
}

/** „www.x.de“ → „https://www.x.de“ (damit das Handy es als Link öffnet) */
export function qrPayload(t: string): string {
  const s = t.trim();
  return /^www\.[^\s]+\.[a-z]{2,}/i.test(s) ? `https://${s}` : s;
}

/** Kurzer, sicherer Dateiname aus dem Inhalt */
export const qrFileLabel = (t: string) =>
  t
    .replace(/^https?:\/\//i, '')
    .replace(/[^\p{L}\p{N} ._-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40) || 'QR-Code';

/** A4 in PDF-Punkten und Bild so einpassen, dass es mit Rand ganz draufpasst */
export const A4 = { w: 595.28, h: 841.89 };
export function fitOnPage(imgW: number, imgH: number, margin = 28): { x: number; y: number; w: number; h: number; landscape: boolean } {
  const landscape = imgW > imgH * 1.15;
  const pw = landscape ? A4.h : A4.w;
  const ph = landscape ? A4.w : A4.h;
  const s = Math.min((pw - 2 * margin) / imgW, (ph - 2 * margin) / imgH);
  const w = imgW * s;
  const h = imgH * s;
  return { x: (pw - w) / 2, y: (ph - h) / 2, w, h, landscape };
}

export const MAX_FILES = 60;
export const MAX_TOTAL_BYTES = 300 * 1024 * 1024;
