// 0.38: Notfall-Taktgeber und Notfall-Protokoll – gemeinsames Modul (später auch für den Handy-Jarvis).
// Reine Logik, keine Oberfläche. Jarvis ersetzt NIE den Notruf: 112 ruft immer ein Mensch an,
// die Leitstelle leitet bei der Wiederbelebung an.

/** Takt für die Herzdruckmassage (Leitlinien: 100–120 pro Minute) */
export const CPR_BPM = 110;
export const CPR_INTERVAL_MS = Math.round(60_000 / CPR_BPM);

/** Immer sichtbar oben */
export const CPR_HEADER = '112 angerufen? Die Leitstelle leitet dich an.';

/**
 * Ansagetexte – ENTWURF, bis der Inhaber sie mit seiner Praxisanleitung geprüft und freigegeben hat.
 * Solange approved=false, zeigt die Oberfläche groß „ENTWURF – nicht freigegeben“.
 */
export const CPR_TEXTS = {
  approved: false,
  start: 'Takt läuft. Hast du 112 angerufen?',
  hint: 'Drücke im Takt fest in die Mitte der Brust. Folge den Anweisungen der Leitstelle.',
  stop: 'Takt beendet.'
} as const;

export type CprCommand = 'start' | 'protocol' | 'note' | 'stop' | null;

/** „Jarvis, Wiederbelebung“ · „Notfall-Protokoll“ · „notiere …“ · „Takt aus“/„Wiederbelebung beenden“ */
export function parseCprCommand(text: string): CprCommand {
  const t = text
    .toLowerCase()
    .replace(/^(hey\s+)?jarvis[,.!:]?\s*/, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (t.length > 60) return null;
  // auch Verhörer wie „Wiederbeliebung“ (gemessen 28.11.) – Notfallwörter großzügig erkennen
  if (/^(wiederbel\p{L}*|reanimation|reanimieren|herzdruckmassage|takt|cpr)( starten| start| an)?$/u.test(t)) return 'start';
  if (/^(notfall-?protokoll|notfallprotokoll|protokoll)( starten| an)?$/.test(t)) return 'protocol';
  // auch zusammengezogen erkannt: „Notieratmung wieder da“ (gemessen 28.11.)
  if (/^(notier|notiz|protokollier)/.test(t)) return 'note';
  if (/^(takt aus|takt stopp|wiederbelebung (beenden|stopp|aus)|reanimation (beenden|stopp))$/.test(t)) return 'stop';
  return null;
}

/** Zeit seit Beginn als „m:ss“ */
export function elapsedText(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Protokollzeile – nur Uhrzeit und Ereignis, nie Namen (Namen werden entfernt, falls jemand einen diktiert) */
export function protocolLine(at: Date, event: string): string {
  const clean = event
    .replace(/\b(herr|frau|patient(in)?)\s+\p{Lu}\p{L}+/giu, '$1 …')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
  return `${at.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} ${clean}`;
}
