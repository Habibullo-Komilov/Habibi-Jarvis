// Wiederholungen von Erinnerungen als Text – in Hauptprozess und Oberfläche genutzt.
import type { Reminder, ReminderRepeat } from './types';

/** „täglich“, „alle 2 Stunden (08:00–20:00)“ … */
export function repeatText(rep?: ReminderRepeat) {
  if (!rep) return '';
  if (rep.every === 'day') return 'täglich';
  if (rep.every === 'week') return 'wöchentlich';
  const h = rep.hours ?? 2;
  return `${h === 1 ? 'stündlich' : `alle ${h} Stunden`}${rep.from || rep.until ? ` (${rep.from ?? '00:00'}–${rep.until ?? '23:59'})` : ''}`;
}

/** Symbol für eine Erinnerung */
export function reminderIcon(r: Pick<Reminder, 'kind' | 'category'>) {
  return r.kind === 'frist' ? '⏰' : r.category === 'medikament' ? '💊' : r.category === 'wasser' ? '💧' : '🔔';
}

/** Vorschlag (jarvis-aktion) → Wiederholung */
export function actionRepeat(a: { wiederholen?: string; stunden?: number; von?: string; bis?: string }): ReminderRepeat | undefined {
  if (a.wiederholen === 'täglich') return { every: 'day' };
  if (a.wiederholen === 'wöchentlich') return { every: 'week' };
  if (a.wiederholen === 'stündlich') return { every: 'hours', hours: a.stunden ?? 2, ...(a.von ? { from: a.von } : {}), ...(a.bis ? { until: a.bis } : {}) };
  return undefined;
}
