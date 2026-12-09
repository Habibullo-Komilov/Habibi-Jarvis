// 0.54: Zuhören reparieren – Satzstücke zusammenkleben, unfertige Sätze abwarten, Diktat-Modus.
// Gemessen 04.12. (Protokoll): Äußerungen nur 2,5–5 s / 2–6 Wörter – lange Sätze wurden an Denkpausen zerschnitten,
// Teilstücke ohne „Jarvis“ fielen weg („nicht angesprochen“), andere wurden einzeln beantwortet.
// Reine Logik (testbar); den Ablauf steuert App.tsx.

/** Pause zwischen zwei Satzstücken, die noch als „ein Gedanke“ zählt */
export const CHAIN_GAP_MS = 2500;
/** Ist der Satz unfertig, so lange auf die Fortsetzung warten (danach wird gesendet, was da ist) */
export const PENDING_WAIT_MS = 4500;
/** Nach dem Absenden: beginnt der Benutzer so schnell wieder zu reden, ist es der Rest seines Satzes */
export const BARGE_CONTINUE_MS = 6000;

const UNFINISHED_END = new Set([
  'und', 'oder', 'aber', 'weil', 'dass', 'daß', 'denn', 'also', 'sondern', 'wenn', 'ob', 'damit', 'sowie', 'bzw', 'beziehungsweise',
  'sozusagen', 'halt', 'äh', 'ähm', 'öhm', 'hm', 'hmm', 'mhm', 'quasi', 'nämlich', 'außerdem', 'dann', 'danach', 'bevor', 'nachdem', 'obwohl', 'während',
  // bewusst NICHT: an, auf, aus, zu, mit, vor, nach, um, ab – im Deutschen enden Befehle oft damit („Mach das Licht aus“, „Hör zu“)
  'für', 'von', 'zum', 'zur', 'in', 'im', 'am', 'bei', 'beim', 'über', 'unter', 'ohne', 'gegen',
  'der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'mein', 'meine', 'meinen', 'meinem', 'meiner', 'dein', 'deine', 'deinen', 'sein', 'seine', 'ihre', 'ihren', 'unser', 'unsere',
  'kein', 'keine', 'diese', 'dieser', 'diesen', 'dieses', 'welche', 'welcher', 'welches', 'wie', 'wo', 'was', 'wer', 'wann', 'warum', 'weshalb',
  'and', 'or', 'but', 'because', 'the', 'of', 'with'
]);
const UNFINISHED_PHRASE = /\b(?:zum beispiel|zb|z b|und zwar|und dann|oder halt|oder so|wie zum beispiel|ich meine|ich wollte|ich möchte|ich will|kannst du|könntest du|mach mal|also ich)$/;
const NAME_ONLY = /^(?:(?:hey|hallo|hi|ok(?:ay)?|ja|na)[\s,]*)?(?:jarvis|jarwis|javis|джарвис)$/;

/** Klingt der erkannte Text nach einem abgebrochenen Satz? Dann wartet Jarvis auf die Fortsetzung. */
export function looksUnfinished(text: string): boolean {
  const raw = text.trim();
  if (!raw) return false;
  if (/[?？؟!]\s*$/.test(raw)) return false; // Frage/Ausruf = fertig
  if (/(?:,|…|\.\.\.|-|–|:)\s*$/.test(raw)) return true;
  const t = raw
    .toLowerCase()
    .replace(/[.;]+$/, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t) return false;
  if (NAME_ONLY.test(t)) return true; // nur „Jarvis“ gesagt → der eigentliche Auftrag kommt noch
  if (UNFINISHED_PHRASE.test(t)) return true;
  const last = t.split(' ').pop() ?? '';
  return UNFINISHED_END.has(last);
}

/** Ein gehörtes Satzstück mit Zeitpunkten (performance.now) der ersten und letzten Stimme */
export interface Fragment {
  text: string;
  firstVoiceAt: number;
  lastVoiceAt: number;
  addressed: boolean;
}
export interface Chain {
  texts: string[];
  addressed: boolean;
  lastVoiceAt: number;
}

/**
 * Satzstück an die laufende Kette hängen, wenn die Pause kurz war (sonst neue Kette).
 * Wartet Jarvis gerade auf eine Fortsetzung (pending), gehört das Stück immer dazu.
 * Eine Kette gilt als „angesprochen“, sobald ein Stück angesprochen war (z. B. „Jarvis“ am Anfang).
 */
export function chainStep(chain: Chain | null, f: Fragment, pending = false): { chain: Chain; continued: boolean } {
  const gap = chain ? f.firstVoiceAt - chain.lastVoiceAt : Infinity;
  // wartet ein unfertiger Satz, gehört das nächste Stück immer dazu
  const continued = !!chain && (pending || gap <= CHAIN_GAP_MS);
  if (!continued || !chain) return { chain: { texts: [f.text.trim()], addressed: f.addressed, lastVoiceAt: f.lastVoiceAt }, continued: false };
  return { chain: { texts: [...chain.texts, f.text.trim()], addressed: chain.addressed || f.addressed, lastVoiceAt: f.lastVoiceAt }, continued: true };
}

/** Stücke zu einem Text verbinden: Punkt am Ende eines Stücks weg, wenn der Satz danach klein weitergeht */
export function joinFragments(texts: string[]): string {
  let out = '';
  for (const raw of texts) {
    const t = raw.trim();
    if (!t) continue;
    if (!out) {
      out = t;
      continue;
    }
    const startsLower = /^[a-zäöüß]/.test(t);
    out = (startsLower || looksUnfinished(out) ? out.replace(/[.…]+$/, '') : out) + ' ' + t;
  }
  return out.replace(/\s+/g, ' ').trim();
}

// ---------- Diktat ----------
export type DictationCommand = 'start' | 'send' | 'cancel' | 'undo';

const strip = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/^(?:hey|hallo|ok(?:ay)?)?[,.!\s]*(?:jarvis|jarwis|javis)[,.!:\s]*/i, '')
    .replace(/[.,!?]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** „Jarvis, hör zu“ · „Diktat“ · „Schick ab“ · „Verwerfen“ · „Letzten Satz löschen“ */
export function parseDictationCommand(text: string, active: boolean): DictationCommand | null {
  const t = strip(text);
  if (/^(?:hör (?:mir )?(?:mal )?(?:gut )?zu|hör mir zu|diktat|diktiermodus|diktier ?modus|ich (?:will|möchte) (?:dir )?(?:was |etwas )?diktieren|diktat starten|starte (?:das |ein )?diktat)$/.test(t)) return 'start';
  if (!active) return null;
  if (/^(?:(?:ok(?:ay)?|so|fertig|gut|und)\s+)?(?:schick(?:e|s)?(?:\s+(?:es|das|den text))?\s+ab|abschicken|absenden|jetzt (?:abschicken|absenden)|das wars schick ab|fertig schick ab|ende schick ab|sende ab|senden|sende|fertig|ich bin fertig|das wars|das war's|das war es|ende|diktat ende|ende diktat)$/.test(t)) return 'send';
  if (/^(?:verwerfen|alles (?:löschen|verwerfen)|diktat (?:abbrechen|verwerfen|beenden)|abbrechen|vergiss es)$/.test(t)) return 'cancel';
  if (/^(?:letzten satz (?:löschen|weg)|lösch den letzten satz|letzten teil löschen|rückgängig)$/.test(t)) return 'undo';
  return null;
}

/** Letzten Satz/Teil aus einem Diktat entfernen */
export function dropLastSentence(text: string): string {
  const t = text.trim();
  const i = Math.max(t.lastIndexOf('. ', t.length - 2), t.lastIndexOf('? ', t.length - 2), t.lastIndexOf('! ', t.length - 2));
  return i >= 0 ? t.slice(0, i + 1).trim() : '';
}
