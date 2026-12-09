// 0.47: Globus / 3D-Kern per Sprache drehen und zoomen (gleicher Kanal wie die Zwei-Hand-Geste).
// Ergänzt die Handsteuerung, wenn die Kamera die Hände gerade schlecht erkennt.

export interface GlobeMove {
  /** > 1 näher, < 1 weiter weg */
  zoom?: number;
  /** Drehung gesamt in Bogenmaß (positiv = im Uhrzeigersinn / nach rechts) */
  rotate?: number;
}

export function parseGlobeCommand(text: string): GlobeMove | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^(hey|hallo|ok(ay)?|herr|ha)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/, '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!/\b(globus|erde|weltkugel|kern|kugel|hologramm)\b/.test(t) && !/^(zoom|zoome)\b/.test(t)) return null;
  const much = /\b(viel|stark|ganz|weit)\b/.test(t) ? 2 : 1;
  if (/\b(dreh|drehe|rotier|rotiere)\w*\b/.test(t)) {
    const dir = /\blinks\b/.test(t) ? -1 : 1;
    const half = /\b(halb|180)\b/.test(t);
    return { rotate: dir * (half ? Math.PI : (Math.PI / 4) * much) };
  }
  if (/\b(größer|näher|ran|heran|rein|hinein|vergrößer\w*)\b/.test(t)) return { zoom: 1 + 0.35 * much };
  if (/\b(kleiner|weiter weg|raus|heraus|verkleiner\w*)\b/.test(t)) return { zoom: 1 / (1 + 0.35 * much) };
  return null;
}
