/**
 * Müdigkeits-Wächter (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Zustandslogik über dem Augen-Öffnungswert (EAR – Eye Aspect Ratio).
 *
 * Strenge Regeln (Alexs Vorgaben):
 * - Standard AUS: Der Wächter läuft nur, wenn Alex ihn selbst einschaltet
 *   (die Oberfläche besitzt den Schalter; diese Logik kennt keinen Autostart).
 * - Jederzeit abschaltbar – Zustand einfach verwerfen.
 * - Nichts wird gespeichert: keine Bilder, keine Verläufe – nur wenige
 *   Zahlen im Arbeitsspeicher (Zeitstempel und Zähler).
 * - Ehrlich: Der EAR ist ein einfacher Hinweis auf geschlossene Augen,
 *   keine medizinische Diagnose und kein Ersatz für Pausen und Schlaf.
 */

/** Ein Augen-Punkt aus dem Gesichts-Tracking (nur bei eingeschalteter Kamera). */
export interface EyePoint {
  x: number;
  y: number;
}

/** Abstand zweier Punkte. */
function dist(a: EyePoint, b: EyePoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Augen-Öffnungswert (EAR) aus 6 Punkten eines Auges in der üblichen
 * Reihenfolge: [äußerer Winkel, oben-1, oben-2, innerer Winkel, unten-2, unten-1].
 * Formel: (|p2−p6| + |p3−p5|) / (2 · |p1−p4|).
 * Offenes Auge ≈ 0,25–0,35, geschlossenes Auge < 0,21.
 * Bei falscher Punktzahl oder entartetem Auge: 0.
 */
export function eyeAspectRatio(eyePoints: EyePoint[]): number {
  if (eyePoints.length !== 6) return 0;
  const [p1, p2, p3, p4, p5, p6] = eyePoints as [
    EyePoint,
    EyePoint,
    EyePoint,
    EyePoint,
    EyePoint,
    EyePoint,
  ];
  const horizontal = dist(p1, p4);
  if (horizontal <= 0) return 0;
  return (dist(p2, p6) + dist(p3, p5)) / (2 * horizontal);
}

/** Zustand des Müdigkeits-Wächters – nur Zahlen, nichts wird gespeichert. */
export interface DrowsinessState {
  /** EAR-Schwelle: darunter gelten die Augen als geschlossen. */
  threshold: number;
  /** Sekunden geschlossener Augen, ab denen Müdigkeit angenommen wird. */
  closedSeconds: number;
  /** Mindestabstand zwischen zwei Erinnerungen in ms (Abklingzeit). */
  cooldownMs: number;
  /** Zeitpunkt (ms), seit dem die Augen geschlossen sind – null = offen. */
  closedSinceMs: number | null;
  /** Zeitpunkt (ms) der letzten Erinnerung – null = noch keine. */
  lastReminderMs: number | null;
  /** Anzahl bisheriger Erinnerungen in dieser Sitzung. */
  reminderCount: number;
  /** Zuletzt gemessener EAR-Wert (für die Anzeige). */
  lastEar: number;
  /** Aktuelle Dauer geschlossener Augen in ms (für die Anzeige). */
  closedForMs: number;
}

/** Ergebnis eines Wächter-Schritts. */
export interface DrowsinessUpdate {
  /** Neuer Zustand (die Eingabe bleibt unverändert). */
  state: DrowsinessState;
  /** true, wenn die Augen schon `closedSeconds` lang geschlossen sind. */
  drowsy: boolean;
  /** Wie lange die Augen aktuell geschlossen sind (ms). */
  closedForMs: number;
  /** true genau in dem Schritt, in dem eine Erinnerung fällig ist. */
  reminderDue: boolean;
}

/** Standard-Abklingzeit zwischen zwei Erinnerungen: 60 Sekunden. */
export const REMINDER_COOLDOWN_MS = 60_000;

/**
 * Erstellt einen frischen Wächter-Zustand.
 * Standard: Schwelle 0,21, Müdigkeit ab 1,5 s geschlossenen Augen.
 */
export function createMonitor(
  threshold = 0.21,
  closedSeconds = 1.5,
): DrowsinessState {
  return {
    threshold,
    closedSeconds,
    cooldownMs: REMINDER_COOLDOWN_MS,
    closedSinceMs: null,
    lastReminderMs: null,
    reminderCount: 0,
    lastEar: 1,
    closedForMs: 0,
  };
}

/**
 * Ein Wächter-Schritt mit neuem EAR-Wert zum Zeitpunkt `nowMs` (ms).
 * - Augen offen (EAR ≥ Schwelle): Zähler zurücksetzen.
 * - Augen geschlossen: Dauer läuft; ab `closedSeconds` ist `drowsy` true
 *   und eine Erinnerung wird fällig – danach greift die Abklingzeit
 *   (mindestens 60 s bis zur nächsten Erinnerung).
 * Reine Funktion – der alte Zustand wird nicht verändert.
 */
export function updateMonitor(
  state: DrowsinessState,
  ear: number,
  nowMs: number,
): DrowsinessUpdate {
  const next: DrowsinessState = { ...state, lastEar: ear };

  if (ear >= state.threshold) {
    next.closedSinceMs = null;
    next.closedForMs = 0;
    return { state: next, drowsy: false, closedForMs: 0, reminderDue: false };
  }

  if (next.closedSinceMs === null) next.closedSinceMs = nowMs;
  const closedForMs = Math.max(0, nowMs - next.closedSinceMs);
  next.closedForMs = closedForMs;

  const drowsy = closedForMs >= state.closedSeconds * 1000;
  let reminderDue = false;
  if (drowsy) {
    const sinceLast =
      state.lastReminderMs === null
        ? Number.POSITIVE_INFINITY
        : nowMs - state.lastReminderMs;
    if (sinceLast >= state.cooldownMs) {
      reminderDue = true;
      next.lastReminderMs = nowMs;
      next.reminderCount = state.reminderCount + 1;
    }
  }

  return { state: next, drowsy, closedForMs, reminderDue };
}

/**
 * Deutscher Statustext für die Anzeige, z. B.:
 * „Augen offen (Wert 0,30). Keine Erinnerung nötig."
 * Enthält immer den Hinweis, dass nichts gespeichert wird.
 */
export function monitorSummary(state: DrowsinessState): string {
  const earText = state.lastEar.toFixed(2).replace('.', ',');
  const privacy = 'Es werden keine Bilder gespeichert – nur Zahlen im Arbeitsspeicher.';
  if (state.closedSinceMs === null) {
    return `Augen offen (Wert ${earText}). Erinnerungen bisher: ${state.reminderCount}. ${privacy}`;
  }
  const seconds = (state.closedForMs / 1000).toFixed(1).replace('.', ',');
  if (state.closedForMs >= state.closedSeconds * 1000) {
    return `Augen seit ${seconds} s geschlossen (Wert ${earText}) – Müdigkeits-Hinweis aktiv. Erinnerungen bisher: ${state.reminderCount}. ${privacy}`;
  }
  return `Augen kurz geschlossen (${seconds} s, Wert ${earText}) – noch kein Hinweis nötig. ${privacy}`;
}
