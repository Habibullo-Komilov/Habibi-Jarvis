// 0.46.1: Vorbeugung gegen Speichermangel bei tagelanger Laufzeit (Absturz „oom“ am 03.12. nach ~3 Tagen ohne Neustart).
// Die Oberfläche wird nach 24 h neu geladen – NUR wenn nichts los ist (Chatverlauf bleibt gespeichert).

export interface FreshenState {
  /** Laufzeit der Oberfläche in ms (performance.now()) */
  uptimeMs: number;
  /** ms seit der letzten Eingabe/Äußerung/Antwort */
  idleMs: number;
  conversation: boolean;
  speaking: boolean;
  busy: boolean;
  /** Notfall-Modus, Takt, Ein/Aus-Countdown, offene Karte, Kamera, Mikrofon-Einrichtung … */
  critical: boolean;
}

export const FRESHEN_AFTER_MS = 24 * 3_600_000;
export const FRESHEN_IDLE_MS = 30 * 60_000;

export function shouldFreshen(s: FreshenState): boolean {
  return s.uptimeMs >= FRESHEN_AFTER_MS && s.idleMs >= FRESHEN_IDLE_MS && !s.conversation && !s.speaking && !s.busy && !s.critical;
}
