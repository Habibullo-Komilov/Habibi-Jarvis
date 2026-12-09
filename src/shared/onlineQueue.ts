// 0.73: Warteschlange für Fragen, die Internet brauchen (Wetter, Mails, Nachrichten).
// Ohne Internet merkt Jarvis sich die Frage und stellt sie automatisch noch einmal, sobald die Verbindung wieder steht.
// Nur Fragen (lesen) – gesendet, gelöscht oder hochgeladen wird dabei nie etwas. Reine Logik (testbar).

export type QueueKind = 'wetter' | 'mail' | 'nachrichten';

export interface QueueItem {
  id: string;
  text: string;
  kind: QueueKind;
  at: number;
}

/** höchstens so viele gemerkte Fragen */
export const QUEUE_MAX = 8;
/** ältere Fragen verfallen (eine Wetterfrage von gestern hilft niemandem) */
export const QUEUE_MAX_AGE_MS = 12 * 3600_000;

const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/, '')
    .replace(/[^\p{L}\p{N} ]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Frage dazunehmen: gleiche Frage nur einmal (die neueste zählt), höchstens QUEUE_MAX */
export function addToQueue(items: QueueItem[], text: string, kind: QueueKind, now: number, id: string): QueueItem[] {
  const k = norm(text);
  const rest = items.filter((x) => norm(x.text) !== k);
  return [...rest, { id, text: text.trim().slice(0, 500), kind, at: now }].slice(-QUEUE_MAX);
}

/** Verfallene Fragen aussortieren */
export function pruneQueue(items: QueueItem[], now: number): { keep: QueueItem[]; expired: QueueItem[] } {
  const keep: QueueItem[] = [];
  const expired: QueueItem[] = [];
  for (const x of items) (now - x.at > QUEUE_MAX_AGE_MS || x.at > now + 60_000 ? expired : keep).push(x);
  return { keep, expired };
}

const LABEL: Record<QueueKind, string> = { wetter: 'Wetterfrage', mail: 'Frage zu deinen Mails', nachrichten: 'Frage nach den Nachrichten' };

/** „die Wetterfrage“ · „die Wetterfrage und die Frage zu deinen Mails“ · „3 gemerkte Fragen“ */
export function queueLabel(items: QueueItem[]): string {
  const kinds = [...new Set(items.map((x) => x.kind))];
  if (items.length === 1) return `deine ${LABEL[items[0].kind]}`;
  if (items.length === 2 && kinds.length === 2) return `deine ${LABEL[kinds[0]]} und deine ${LABEL[kinds[1]]}`;
  return `${items.length} gemerkte Fragen`;
}

/** Antwort, wenn gar kein Gehirn erreichbar ist (kein Internet, keine Offline-KI) */
export const QUEUED_REPLY = 'Gerade ist kein Internet da. Ich habe mir die Frage gemerkt und hole sie automatisch nach, sobald die Verbindung wieder steht.';

/** Hinweis für die Offline-KI, damit sie das ehrlich sagt */
export const QUEUED_NOTE =
  'Kein Internet: Aktuelle Daten fehlen (höchstens ältere, gespeicherte). Die Frage ist gemerkt und wird automatisch neu gestellt, sobald wieder Internet da ist – sag das am Ende in einem kurzen Satz. Erfinde keine aktuellen Werte.';

/** Ansage, bevor nachgeholt wird */
export function replayAnnouncement(items: QueueItem[]): string {
  return `Das Internet ist wieder da. Ich hole ${queueLabel(items)} nach.`;
}

/** „Vergiss die gemerkten Fragen“ · „Lösch die Warteschlange“ */
export function isQueueClearCommand(text: string): boolean {
  const t = norm(text);
  return /^(?:bitte )?(?:vergiss|lösch|losch|leere?)(?: bitte)? (?:die |alle )?(?:gemerkten fragen|warteschlange|nachhol ?liste|fragen zum nachholen)(?: bitte)?$/.test(t);
}
