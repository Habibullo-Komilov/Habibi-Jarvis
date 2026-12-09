// Stufe 1/2 (26.11.2026): Ist das Erkannte wirklich eine Frage an Jarvis – oder Geräusch, Musik, Hintergrundgespräch?
// Reine Logik ohne Windows-Zugriff (gut testbar). Gemessen mit whisper small: Musik/Rauschen erzeugen Zeichensalat
// oder Geräusch-Zeilen, Hintergrundgespräche sind lang – die Sicherheit (confidence) allein reicht NICHT
// (falsch erkannte Sätze bekamen bis 0,90), sie fängt nur sehr unsichere Fälle ab.

export type SttVerdict = 'ok' | 'leer' | 'geraeusch' | 'unsicher' | 'hintergrund';

export interface SttResult {
  text: string;
  /** erkannte Sprache (whisper-Code, z. B. de, en, ru) – leer, wenn unbekannt */
  lang: string;
  /** mittlere Sicherheit der Wörter 0…1 (–1 = unbekannt, z. B. Gemini) */
  confidence: number;
  verdict: SttVerdict;
  /** 0.37: welche Erkennung den Text geliefert hat */
  engine?: 'groq' | 'whisper' | 'gemini';
  /** 0.85: die Erkennung war sich selbst unsicher (Befehle werden dann noch einmal geprüft) */
  doubt?: boolean;
  /** 0.85: zweite Erkennung (offline) für diese Aufnahme abrufbar – „speech:second“ */
  secondId?: string;
}

/** Sprachen, die Jarvis versteht (whisper-Codes) */
export const STT_LANGS = ['de', 'en', 'ru', 'tg', 'fa'];

/** Geräusch-Angaben von whisper: [Musik], (upbeat music), *Gelächter*, ♪ … */
export function stripSoundTags(text: string): string {
  return text
    .replace(/\[[^\]]{0,80}\]/g, ' ')
    .replace(/\*[^*]{1,80}\*/g, ' ')
    .replace(/\([^)]{1,80}\)/g, ' ')
    .replace(/[♪♫♬]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Wörter zählen (Buchstaben-Folgen, alle Schriften) */
export function countWords(text: string): number {
  return (text.match(/\p{L}[\p{L}\p{M}'’-]*/gu) ?? []).length;
}

/** Zeichensalat / Wiederholung: „ᶦ ᶦ ᶦ …“, „Ja. Ja. Ja. Ja. Ja. Ja.“ */
export function looksLikeNoise(text: string): boolean {
  const words = (text.toLowerCase().match(/\p{L}[\p{L}\p{M}'’-]*/gu) ?? []);
  if (!words.length) return true;
  const longWords = words.filter((w) => w.length >= 2);
  if (!longWords.length) return true; // nur Einzelzeichen
  if (words.length >= 6 && new Set(words).size / words.length < 0.3) return true;
  // 0.38: „Eure Eure Eure“ – ein einziges Wort mehrfach wiederholt (gemessen im Protokoll)
  if (words.length >= 3 && new Set(words).size === 1) return true;
  return false;
}

/**
 * Bewertung einer Erkennung.
 * conversation: im Gesprächsmodus hört Jarvis ohne Knopfdruck zu – dann sind sehr lange Aufnahmen fast immer
 * Gespräche anderer Personen (heute gemessen: 63–141 Wörter) und werden nicht als Frage behandelt.
 */
export function assessTranscript(raw: string, confidence: number, opts: { conversation?: boolean; maxWords?: number } = {}): { text: string; verdict: SttVerdict } {
  const text = stripSoundTags(raw);
  if (!text) return { text: '', verdict: raw.trim() ? 'geraeusch' : 'leer' };
  if (looksLikeNoise(text)) return { text: '', verdict: 'geraeusch' };
  // gemessen: richtige Sätze 0,60–0,95; verrauschter Unsinn 0,46 → Grenze 0,5
  if (confidence >= 0 && confidence < 0.5) return { text, verdict: 'unsicher' };
  if (opts.conversation && countWords(text) > (opts.maxWords ?? 45)) return { text, verdict: 'hintergrund' };
  return { text, verdict: 'ok' };
}

/**
 * Stufe 3: Alte Geräusch-Runden („[Geräusch]“ → „Ich brauche Datum, Uhrzeit …“) aus dem Verlauf nehmen,
 * damit die KI nicht an früheren Missverständnissen hängen bleibt (heute 8× „Arztfahrt“).
 */
export function dropNoiseTurns<T extends { role: string; content: string }>(msgs: T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < msgs.length; i++) {
    const m = msgs[i];
    if (m.role === 'user' && i < msgs.length - 1 && assessTranscript(m.content, -1).verdict === 'geraeusch') {
      if (msgs[i + 1]?.role === 'assistant') i++; // die Antwort darauf auch weglassen
      continue;
    }
    out.push(m);
  }
  return out;
}

/** whisper-Sprachcode → App-Sprache (für Stimme und Antwort) */
export function appLangFor(code: string): string | null {
  return ({ de: 'de-DE', en: 'en-GB', ru: 'ru-RU', tg: 'tg-TJ', fa: 'fa-IR' } as Record<string, string>)[code] ?? null;
}

/** Name der Sprache für die Anweisung an die KI */
export function langName(code: string): string | null {
  return ({ de: 'Deutsch', en: 'Englisch', ru: 'Russisch', tg: 'Tadschikisch', fa: 'Persisch' } as Record<string, string>)[code] ?? null;
}

// ---------- Profi-Umbau Teil 3b: angehängte Fantasie-Sätze von Whisper ----------
/** Anfangs-Hinweis für whisper: wichtige Namen richtig schreiben (kurz halten – sonst taucht er bei Stille selbst auf) */
export const WHISPER_PROMPT = (typeof process !== 'undefined' && process.env?.JARVIS_WHISPER_PROMPT) || 'Hallo Jarvis.';

/** Sätze, die Whisper aus Video-Untertiteln gelernt hat und bei Stille oder am Ende erfindet */
const PHANTOM =
  /^(vielen )?dank(e)?( schön| sehr)?( (fürs|für's|für das) (zusehen|zuschauen|zuhören))\b|^(vielen dank|danke) für ihre aufmerksamkeit|^untertitel(ung)?\b|^bis zum nächsten mal|^(abonniert|abonniere|abonnieren|like und abonnier)|^copyright|^www\.|^swr \d{4}|^(thank you|thanks) for watching|^продолжение следует|^субтитры|^редактор субтитров|^jarvis,? habibullo$|^(danke|vielen dank) für (die|diese) sendung|^(und )?tschüss$|^wir sehen uns( im nächsten video)?/iu;
/** reiner Dank – allein nach einem entfernten Fantasie-Satz fast immer auch erfunden („Danke für die Sendung. Vielen Dank.“) */
const THANKS_ONLY = /^((vielen )?dank(e)?( schön| sehr)?|danke dir)[.!…]*$/i;

/**
 * Fantasie-Sätze entfernen, wenn sie allein stehen oder am Ende angehängt sind
 * („Wie wird das Wetter? Danke fürs Zuschauen.“ → „Wie wird das Wetter?“). Mitten im Satz bleibt alles stehen.
 */
export function stripPhantoms(text: string): string {
  let parts = text.trim().split(/(?<=[.!?…])\s+/).filter(Boolean);
  const before = parts.length;
  while (parts.length && PHANTOM.test(parts[parts.length - 1].replace(/[.!?…,]+$/g, '').trim())) parts = parts.slice(0, -1);
  while (parts.length && PHANTOM.test(parts[0].replace(/[.!?…,]+$/g, '').trim())) parts = parts.slice(1);
  if (parts.length < before && parts.every((p) => THANKS_ONLY.test(p.trim()))) return '';
  return parts.join(' ').trim();
}

// ---------- 0.36: bekannte Verhörer bei Befehlen korrigieren ----------
/** Wortliste für die Online-Erkennung (Groq versteht längere Hinweise gut) */
export const GROQ_PROMPT = 'Hallo Jarvis, ich spreche Deutsch. Öffne Word, PowerPoint, Excel, Explorer. Präsentation, Ausarbeitung, Pflege, Dekubitus, Berlin, Gebärdensprache, Alex, Alex, Mikrofon, Bluetooth-Einstellungen, Dunkelmodus.';

/** 0.37: Sätze in fremder Schrift (z. B. Isländisch „Hvað er þetta?“ – von der Erkennung bei Geräusch erfunden) verwerfen */
// nur nordische Sonderzeichen – Kyrillisch/Persisch (Russisch, Tadschikisch) bleiben erlaubt
const FOREIGN = /[ðþæøåÐÞÆØÅœ]/;
export function dropForeignSentences(text: string, lang = 'de'): string {
  // 0.37.1: NICHT mehr löschen (das war die Aussprache des Inhabers!) – fremde Buchstaben in deutsche umwandeln
  if (!/^de/i.test(lang) || !FOREIGN.test(text) && !/[íúáóý]/i.test(text)) return text;
  const map: Record<string, string> = { ð: 'd', Ð: 'D', þ: 'th', Þ: 'Th', æ: 'ä', Æ: 'Ä', ø: 'ö', Ø: 'Ö', å: 'a', Å: 'A', œ: 'ö', í: 'i', ú: 'u', á: 'a', ó: 'o', ý: 'y' };
  return text.replace(/[ðÐþÞæÆøØåÅœíúáóý]/g, (c) => map[c] ?? c);
}

/** „Öffne World/Wort/Veld“ → „Öffne Word“ usw. – nur in Befehlsform, normale Sätze bleiben */
export function fixMishears(text: string): string {
  return dropForeignSentences(text)
    .replace(/(^|[\s,.!?])spär(?:e)?(?=\s)/gi, '$1Sperr')
    .replace(/^(\s*(?:jarvis,?\s*)?)öffne\s*(?:world|wort|wörd|veld|weld|welt|ward)\b/i, '$1Öffne Word')
    .replace(/^(\s*(?:jarvis,?\s*)?)öffne\s*(?:power ?point|pauer ?point|power ?pointe?)\b/i, '$1Öffne PowerPoint')
    .replace(/^(\s*)(?:jarvis|javis|charvis|dschawis)\b/i, '$1Jarvis');
}
