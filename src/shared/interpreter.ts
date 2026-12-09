// 0.57: Dolmetscher-Modus – zwei Menschen sprechen abwechselnd, Jarvis übersetzt jeden Satz in die andere Sprache und spricht ihn.
// Reine Logik (testbar). Übersetzen: KI (main/engines/interpreter.ts). Ablauf/Fenster: App.tsx + InterpreterPanel.tsx.
import type { VoiceLang } from './voices';

export interface InterpLang {
  name: string;
  /** Sprachcode für die Stimme (Windows) */
  tts: string;
  /** Jarvis-Stimmen-Sprache, falls vorhanden */
  voice?: VoiceLang;
  /** von rechts nach links geschrieben */
  rtl?: boolean;
}

export const INTERP_LANGS: Record<string, InterpLang> = {
  de: { name: 'Deutsch', tts: 'de-DE', voice: 'de' },
  en: { name: 'Englisch', tts: 'en-GB', voice: 'en' },
  ru: { name: 'Russisch', tts: 'ru-RU', voice: 'ru' },
  fa: { name: 'Persisch', tts: 'fa-IR', voice: 'fa', rtl: true },
  tg: { name: 'Tadschikisch', tts: 'tg-TJ', voice: 'tg' },
  tr: { name: 'Türkisch', tts: 'tr-TR' },
  ar: { name: 'Arabisch', tts: 'ar-SA', rtl: true },
  uz: { name: 'Usbekisch', tts: 'uz-UZ' },
  uk: { name: 'Ukrainisch', tts: 'uk-UA' },
  pl: { name: 'Polnisch', tts: 'pl-PL' },
  fr: { name: 'Französisch', tts: 'fr-FR' },
  es: { name: 'Spanisch', tts: 'es-ES' },
  it: { name: 'Italienisch', tts: 'it-IT' },
  pt: { name: 'Portugiesisch', tts: 'pt-PT' },
  nl: { name: 'Niederländisch', tts: 'nl-NL' },
  ro: { name: 'Rumänisch', tts: 'ro-RO' },
  zh: { name: 'Chinesisch', tts: 'zh-CN' }
};

const ALIASES: [RegExp, string][] = [
  [/^deutsch\w*$/, 'de'],
  [/^englisch\w*$|^english$/, 'en'],
  [/^russisch\w*$/, 'ru'],
  [/^persisch\w*$|^farsi$|^dari$|^iranisch\w*$/, 'fa'],
  [/^tadschikisch\w*$|^tadjikisch\w*$|^tajikisch\w*$|^tadschik$/, 'tg'],
  [/^türkisch\w*$|^tuerkisch\w*$/, 'tr'],
  [/^arabisch\w*$/, 'ar'],
  [/^usbekisch\w*$/, 'uz'],
  [/^ukrainisch\w*$/, 'uk'],
  [/^polnisch\w*$/, 'pl'],
  [/^französisch\w*$|^franzoesisch\w*$/, 'fr'],
  [/^spanisch\w*$/, 'es'],
  [/^italienisch\w*$/, 'it'],
  [/^portugiesisch\w*$/, 'pt'],
  [/^niederländisch\w*$|^holländisch\w*$/, 'nl'],
  [/^rumänisch\w*$/, 'ro'],
  [/^chinesisch\w*$/, 'zh']
];

/** „Persisch“, „ins Englische“, „Farsi“ → Code */
export function langCode(word: string): string | null {
  const w = word.toLowerCase().replace(/[^a-zäöüß]/g, '');
  for (const [re, c] of ALIASES) if (re.test(w)) return c;
  return null;
}

export type InterpCommand = { kind: 'start'; a: string; b: string | null } | { kind: 'stop' } | { kind: 'swap' };

const strip = (t: string) =>
  t
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();

/**
 * „Ich brauche einen Übersetzer, Deutsch und Persisch“ · „Dolmetscher Türkisch“ · „Übersetze zwischen Deutsch und Englisch“
 * · „Dolmetscher beenden“ · „Sprachen tauschen“
 */
export function parseInterpreterCommand(text: string): InterpCommand | null {
  const t = strip(text).toLowerCase();
  if (/^(?:(?:den\s+)?(?:dolmetscher|übersetzer|übersetzungsmodus|dolmetschermodus|übersetzung)\s+(?:beenden|aus|ausschalten|stopp|stoppen|schließen)|beende\s+(?:den\s+|die\s+)?(?:dolmetscher|übersetzer|übersetzung)|übersetzen\s+beenden)$/.test(t)) return { kind: 'stop' };
  if (/^(?:sprachen|richtung)\s+(?:tauschen|wechseln|umdrehen)$/.test(t)) return { kind: 'swap' };
  const m = t.match(/^(?:(?:ich\s+)?(?:brauche|bräuchte|möchte|will)\s+(?:einen?\s+|den\s+)?|(?:starte?|sei|mach)\s+(?:mal\s+)?(?:einen?\s+|den\s+|mein(?:en)?\s+)?)?(?:dolmetscher|übersetzer|übersetzungsmodus|dolmetschermodus)(?:\s+sein)?(.*)$|^übersetze?\s+(?:bitte\s+)?(?:zwischen|für)\s+(.+)$/);
  if (!m) return null;
  const rest = (m[1] ?? m[2] ?? '').trim();
  // Rest darf nur Sprachen und Füllwörter enthalten (sonst ist es eine Frage an die KI, z. B. „Übersetzer für Texte empfehlen“)
  const words = rest.split(/[\s,]+/).filter(Boolean);
  const langs: string[] = [];
  for (const w of words) {
    const c = langCode(w);
    if (c) {
      if (!langs.includes(c)) langs.push(c);
    } else if (!/^(und|zwischen|für|von|nach|in|ins|auf|mit|bitte|die|der|das|sprache|sprachen|mal|jetzt|uns|mich|mir|zu|zur)$/.test(w)) return null;
  }
  if (langs.length >= 2) return { kind: 'start', a: langs[0], b: langs[1] };
  if (langs.length === 1) return { kind: 'start', a: 'de', b: langs[0] === 'de' ? null : langs[0] };
  return { kind: 'start', a: 'de', b: null };
}

/** Anweisung an die KI */
export function interpPrompt(a: string, b: string): string {
  const A = INTERP_LANGS[a]?.name ?? a;
  const B = INTERP_LANGS[b]?.name ?? b;
  return (
    `Du bist ein professioneller Dolmetscher zwischen ${A} (Code ${a}) und ${B} (Code ${b}). ` +
    `Erkenne, in welcher der beiden Sprachen der gesprochene Text ist, und übersetze ihn sinngemäß, natürlich und höflich in die jeweils andere. ` +
    `Ist der Text in keiner der beiden Sprachen, übersetze ihn ins ${B}, wenn er nicht ${B} ist, sonst ins ${A}. ` +
    'Übersetze nur – beantworte keine Fragen, füge nichts hinzu, erkläre nichts. Eigennamen bleiben. ' +
    'Tadschikisch immer in kyrillischer Schrift, Persisch in persischer Schrift. Antworte NUR in diesen zwei Zeilen:\n' +
    `ZIEL: ${a} oder ${b}\nTEXT: die Übersetzung`
  );
}

/** KI-Antwort → Zielsprache + Übersetzung */
export function parseInterp(ai: string, a: string, b: string): { target: string; text: string } | null {
  const lines = ai.replace(/\r/g, '').split('\n');
  let target = '';
  const text: string[] = [];
  let inText = false;
  for (const raw of lines) {
    const l = raw.replace(/\*\*/g, '').trim();
    const z = l.match(/^ZIEL\s*:\s*([a-z]{2})\b/i);
    if (z) {
      target = z[1].toLowerCase();
      inText = false;
      continue;
    }
    const tx = l.match(/^TEXT\s*:\s*(.*)$/i);
    if (tx) {
      text.push(tx[1]);
      inText = true;
      continue;
    }
    if (inText && l) text.push(l);
  }
  const out = text.join(' ').replace(/\s+/g, ' ').trim();
  if (!out) return null;
  if (target !== a && target !== b) target = /[؀-ۿ]/.test(out) ? (a === 'fa' || b === 'fa' ? 'fa' : 'ar') : b;
  return { target, text: out.slice(0, 1500) };
}

/** Ansage beim Start (auf Deutsch) */
export function interpIntro(a: string, b: string): string {
  return `Dolmetscher ist bereit: ${INTERP_LANGS[a]?.name ?? a} und ${INTERP_LANGS[b]?.name ?? b}. Sprecht einfach abwechselnd. Zum Beenden sag: Dolmetscher beenden.`;
}
