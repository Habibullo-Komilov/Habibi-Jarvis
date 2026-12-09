// 0.36: Text für die deutsche Stimme aufbereiten – so, wie ein Mensch es vorlesen würde.
// Keine Satzzeichen-Namen, keine Pfade/Links, Abkürzungen und Einheiten ausgeschrieben,
// englische Produktnamen so geschrieben, dass die deutsche Stimme sie richtig ausspricht.
// Reine Logik (gut testbar); wird von cleanForSpeech am Ende aufgerufen.

const ABBR: [RegExp, string][] = [
  [/\bz\.\s?B\./gi, 'zum Beispiel'],
  [/\bd\.\s?h\./gi, 'das heißt'],
  [/\bu\.\s?a\./gi, 'unter anderem'],
  [/\bbzw\./gi, 'beziehungsweise'],
  [/\busw\./gi, 'und so weiter'],
  [/\bca\./gi, 'circa'],
  [/\bggf\./gi, 'gegebenenfalls'],
  [/\bevtl\./gi, 'eventuell'],
  [/\binkl\./gi, 'inklusive'],
  [/\bvgl\./gi, 'vergleiche'],
  [/\bDr\./g, 'Doktor'],
  [/\bNr\./g, 'Nummer'],
  [/\bStr\./g, 'Straße'],
  [/\bMio\./g, 'Millionen'],
  [/\bMrd\./g, 'Milliarden'],
  [/\bmax\./gi, 'maximal'],
  [/\bmin\./gi, 'mindestens']
];

/** Englische Namen/Wörter, die die deutsche Stimme sonst falsch ausspricht → deutsch lesbar */
const SAY: [RegExp, string][] = [
  [/\bPowerPoint\b/gi, 'Pauerpeunt'],
  [/\bWord\b/g, 'Wörd'],
  [/\bExcel\b/g, 'Exel'],
  [/\bYouTube\b/gi, 'Jutjub'],
  [/\bWhatsApp\b/gi, 'Wotsäpp'],
  [/\bGoogle\b/g, 'Gugel'],
  [/\bGmail\b/g, 'Dschi-Mehl'],
  [/\bE-?Mails\b/g, 'Imehls'],
  [/\bE-?Mail\b/g, 'Imehl'],
  [/\bJarvis\b/g, 'Dschawis'],
  [/\b[Dd]as Update\b/g, 'die Aktualisierung'],
  [/\bUpdates\b/g, 'Aktualisierungen'],
  [/\bUpdate\b/g, 'Aktualisierung'],
  [/\b[Dd]er Download\b/g, 'das Herunterladen'],
  [/\bDownloads?\b/g, 'Herunterladen'],
  [/\bonline\b/gi, 'im Internet'],
  [/\boffline\b/gi, 'ohne Internet'],
  [/\bLaptop\b/g, 'Läpptopp'],
  [/\bBrowser\b/g, 'Brauser'],
  [/\bApp\b/g, 'Äpp'],
  [/\bOK\b|\bokay\b/gi, 'okeh'],
  [/\bCapCut\b/gi, 'Käppkatt'],
  [/\bGroq\b/gi, 'Grock'],
  [/\bGemini\b/gi, 'Dschemini']
];

function time(h: string, m: string) {
  const hh = String(Number(h));
  return m === '00' ? `${hh} Uhr` : `${hh} Uhr ${Number(m)}`;
}

/** Text so umformen, dass die deutsche Stimme nur Wörter vorliest. */
export function speakGerman(input: string): string {
  let t = input;
  // Pfade, Dateinamen, Links
  t = t.replace(/\b[A-Za-z]:\\[^\s,;]*[^\s,;.!?]/g, ' ');
  t = t.replace(/%[A-Z]+%\\[^\s,;]*/g, ' ');
  t = t.replace(/https?:\/\/\S+|www\.\S+/gi, ' ');
  t = t.replace(/\b[\w-]+\.(pptx|docx|xlsx|pdf|txt|png|jpe?g|mp3|mp4|exe|zip)\b/gi, (_m, ext: string) => `die ${ext.toLowerCase() === 'pptx' ? 'Präsentation' : ext.toLowerCase() === 'docx' ? 'Wörd-Datei' : 'Datei'}`);
  // Listen: Zeilenanfänge → Komma-Aufzählung
  t = t.replace(/^\s*(?:\d+[.)]|[-*•+])\s+/gm, '');
  t = t.replace(/\s*\n+\s*/g, (m) => (/\n\s*\n/.test(m) ? '. ' : ', '));
  // Bereiche „0 – 4 °C“ → „0 bis 4 Grad“
  t = t.replace(/(-?\d+(?:,\d+)?)\s*[–—-]\s*(-?\d+(?:,\d+)?)(?=\s*(?:°|%|Grad|Uhr|km|Euro|€|Prozent|Minuten|Stunden|Tage))/g, '$1 bis $2');
  // Uhrzeiten und Einheiten
  t = t.replace(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*Uhr\b/g, (_m, h, m) => time(h, m));
  t = t.replace(/\b([01]?\d|2[0-3]):([0-5]\d)\b/g, (_m, h, m) => time(h, m));
  t = t.replace(/\s*°\s*C\b/g, ' Grad');
  t = t.replace(/\s*°/g, ' Grad');
  t = t.replace(/\s*%/g, ' Prozent');
  t = t.replace(/\s*km\/h\b/g, ' Kilometer pro Stunde');
  t = t.replace(/\s*€/g, ' Euro');
  t = t.replace(/\s*&\s*/g, ' und ');
  for (const [re, s] of ABBR) t = t.replace(re, s);
  for (const [re, s] of SAY) t = t.replace(re, s);
  // Zeichen, die die Stimme vorlesen oder verschlucken würde
  t = t.replace(/\p{Extended_Pictographic}|️|‍/gu, '');
  t = t.replace(/[„“”"»«‚‘’`´]/g, '');
  t = t.replace(/\s[–—-]\s/g, ', ');
  t = t.replace(/[;]/g, ',');
  t = t.replace(/…|\.{2,}/g, '.');
  t = t.replace(/[\\/|_*#~^<>{}[\]=]/g, ' ');
  t = t.replace(/:\s/g, ', ');
  t = t.replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').replace(/([,.!?]){2,}/g, '$1').replace(/^[,.\s]+/, '');
  return t.trim();
}
