// 0.95: Zwei Sprech-Wege, klar getrennt:
//  - Knopf-Modus („Diktieren“): Alex drückt den großen Mikrofon-Knopf → ALLES Aufgenommene geht in die
//    Prüf-Karte. KEINE „angesprochen“-Prüfung, kein Wake-Word-Gate, keine stillen Verwerfungen.
//  - Freisprech-Modus („Hey Jarvis“/Gespräch): Ansprache-Prüfung wie bisher – aber nie mehr kommentarlos:
//    Verworfenen gibt es eine sichtbare kurze Rückmeldung.
// Reine Logik (testbar); die Oberfläche (App.tsx) führt aus.

export type MicMode = 'button' | 'handsfree';

export interface HeardDecision {
  /** in die Prüf-Karte zeigen (Knopf-Modus immer, wenn Text da ist) */
  showReview: boolean;
  /** sichtbare Rückmeldung statt stillem Ignorieren (leer = keine) */
  feedback: string;
  /** „Nicht sicher verstanden“ – Karte wartet auf Nochmal/Senden, nie automatisch ausführen */
  unsure: boolean;
}

export const NOT_ADDRESSED_FEEDBACK = 'Gehört, aber nicht angesprochen – drücke den Mikrofon-Knopf zum Diktieren.';
export const UNSURE_FEEDBACK = 'Nicht sicher verstanden. Bitte prüfe den Text oder sprich noch einmal.';

export function wordCount(text: string): number {
  return (text.match(/\p{L}[\p{L}\p{M}'’-]*/gu) ?? []).length;
}

/**
 * Entscheidung nach der Spracherkennung.
 * verdict: 'ok' | 'unsicher' | 'geraeusch' | 'leer' | 'hintergrund'; addressed: Ansprache-Prüfung (nur Freisprech).
 */
export function decideDictation(mode: MicMode, text: string, verdict: string, addressed: boolean, doubt: boolean): HeardDecision {
  const words = wordCount(text);
  const hasText = words >= 1 && verdict !== 'leer' && verdict !== 'geraeusch';
  if (mode === 'button') {
    // Knopf gedrückt = ausdrücklicher Wunsch. Kurze Äußerungen (1–3 Wörter) gehen immer in die Karte.
    if (hasText) return { showReview: true, feedback: doubt || verdict === 'unsicher' ? UNSURE_FEEDBACK : '', unsure: doubt || verdict === 'unsicher' };
    return { showReview: false, feedback: 'Ich habe nichts verstanden. Bitte noch einmal sprechen – näher am Mikrofon hilft.', unsure: true };
  }
  // Freisprech: Ansprache-Prüfung bleibt, aber Verwerfungen sind sichtbar.
  if (!addressed && hasText) return { showReview: false, feedback: NOT_ADDRESSED_FEEDBACK, unsure: false };
  if (hasText) return { showReview: true, feedback: doubt || verdict === 'unsicher' ? UNSURE_FEEDBACK : '', unsure: doubt || verdict === 'unsicher' };
  return { showReview: false, feedback: '', unsure: false };
}

/** Pegel-Hinweis für den Mikrofon-Test: Ø-Pegel (rms) unter 0,02 = zu leise (gemessen im Protokoll 08.12.) */
export const MIC_QUIET_RMS = 0.02;
export function micLevelHint(rms: number): string {
  if (!Number.isFinite(rms) || rms <= 0) return 'Kein Signal – bitte Mikrofon prüfen.';
  if (rms < MIC_QUIET_RMS) return 'Bitte näher ans Mikrofon – deine Stimme ist sehr leise.';
  if (rms < 0.05) return 'Leise, aber hörbar. Etwas näher wäre besser.';
  return 'Pegel gut.';
}

/** Verstärkung (Gain) aus gemessenem Ø-Pegel vorschlagen: Ziel Ø ≈ 0,06, begrenzt 1–4× */
export function suggestGain(rms: number): number {
  if (!Number.isFinite(rms) || rms <= 0) return 1;
  return Math.round(Math.max(1, Math.min(4, 0.06 / rms)) * 10) / 10;
}

/** Schnittstelle für die whisper.cpp-Zweitmeinung (kommt in 3B): bei niedriger Konfidenz zweite Erkennung holen */
export interface SecondOpinion {
  available: boolean;
  /** zweite Erkennung für dieselbe Aufnahme (null = nicht möglich) */
  ask: (audioId: string) => Promise<{ text: string; confidence: number } | null>;
}
