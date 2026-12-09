// 0.94: Sicherheits-Wächter für die Bildschirmsteuerung per Hand. Reine Logik (testbar).
// Regeln: Maus/Tasten wirken NUR im ausdrücklich gestarteten Steuer-Modus. Not-Aus: offene Hand
// (Pause-Geste), Esc, Strg+Alt+H, Handsteuerung aus – oder die echte Maus bewegt sich.
// Freigaben (Tippen/Senden/Löschen/Herunterfahren) laufen nie per Geste, sondern über die Freigabe-Karte.

export interface ControlState {
  /** Steuer-Modus aktiv (Maus darf bewegt werden) */
  armed: boolean;
  armedAt: number;
  /** letzter von Jarvis gesetzter Zeiger + Zeitpunkt */
  lastCmd: { x: number; y: number; at: number } | null;
  /** Grund des letzten Stopp (für Anzeige/Protokoll) */
  stopReason: string;
}

export function newControlState(): ControlState {
  return { armed: false, armedAt: 0, lastCmd: null, stopReason: '' };
}

export function armControl(s: ControlState, now: number): ControlState {
  return { ...s, armed: true, armedAt: now, stopReason: '' };
}

export function disarmControl(s: ControlState, reason: string): ControlState {
  return { ...s, armed: false, stopReason: reason };
}

export function noteCommanded(s: ControlState, x: number, y: number, now: number): ControlState {
  return { ...s, lastCmd: { x, y, at: now } };
}

const MOUSE_ACTIONS = new Set(['move', 'down', 'up', 'click', 'scroll', 'key', 'view']);

/** Darf diese Hand-Aktion ausgeführt werden? Maus/Tasten/Zoom nur im Steuer-Modus; Pause/Statistik immer. */
export function canExecute(s: ControlState, actionType: string): boolean {
  if (!MOUSE_ACTIONS.has(actionType)) return true;
  return s.armed;
}

/**
 * Echte Maus bewegt? Der Zeiger steht weit weg vom letzten Jarvis-Befehl und der Befehl ist
 * nicht gerade erst passiert (Karenzzeit gegen Mess-Versatz) → Alex hat die Maus selbst bewegt.
 */
export function physicalMouseMoved(
  s: ControlState,
  cursor: { x: number; y: number },
  now: number,
  tolPx = 28,
  graceMs = 400
): boolean {
  if (!s.armed || !s.lastCmd) return false;
  if (now - s.lastCmd.at < graceMs) return false;
  const dx = cursor.x - s.lastCmd.x;
  const dy = cursor.y - s.lastCmd.y;
  return dx * dx + dy * dy > tolPx * tolPx;
}

export type ControlCommand = { kind: 'arm' } | { kind: 'disarm' } | null;

/** „Steuer-Modus an“ · „Steuerung starten“ · „Steuer-Modus aus“ · „Not-Aus“ */
export function parseControlCommand(text: string): ControlCommand {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (/^(?:not-?aus|steuerung (?:sofort )?stoppen|steuer-?modus (?:aus|stoppen|beenden)|steuerung aus)$/.test(t)) return { kind: 'disarm' };
  if (/^(?:steuer-?modus (?:an|starten|einschalten)|steuerung (?:starten|einschalten|an))$/.test(t)) return { kind: 'arm' };
  return null;
}

/** Gesten-Übersicht für Anzeige und Hilfe (eine Quelle für Handfenster + Hauptfenster). */
export const CONTROL_GESTURES: { gesture: string; action: string }[] = [
  { gesture: '☝ Zeigefinger', action: 'Mauszeiger bewegen' },
  { gesture: '🤏 Daumen + Zeigefinger kurz', action: 'Klick' },
  { gesture: '🤏 Pinch halten + bewegen', action: 'Ziehen' },
  { gesture: '✌ Zwei Finger hoch/runter', action: 'Scrollen' },
  { gesture: '👍 Daumen hoch halten', action: 'Bestätigen (Enter) – nie für Freigabe-Karten' },
  { gesture: '👎 Daumen runter halten', action: 'Zurück' },
  { gesture: '✋ Offene Hand still halten', action: 'Pause / Not-Aus (Steuerung stoppt)' },
  { gesture: '✊ Faust', action: 'Pause sofort' },
  { gesture: 'Esc oder echte Maus bewegen', action: 'Not-Aus: Steuerung stoppt sofort' }
];

export function controlStatusText(s: ControlState): string {
  return s.armed ? 'Steuerung AKTIV – ✋/Esc/eigene Maus = Stopp' : s.stopReason ? `Steuerung aus (${s.stopReason})` : 'Steuerung aus';
}
