/**
 * Gesundheits-Panel (Phase 8, v1.3.0) für Habibi Jarvis.
 * Nur Gewohnheiten (Schlaf, Bewegung, Wasser, Lernzeit) – keine
 * Diagnosen, keine medizinischen Aussagen, kein „biologisches Alter“.
 * Ehrlich: Fehlende Tage sind „keine Einträge“, keine Misserfolge.
 * Reine Logik ohne Framework-Importe.
 */

export type HabitId = 'schlaf' | 'bewegung' | 'wasser' | 'lernzeit';

export interface HabitDefinition {
  id: HabitId;
  label: string;
  /** Zieltext als Gewohnheit, ohne Gesundheitsversprechen. */
  targetText: string;
  icon: string;
}

/** Die vier Gewohnheiten mit ehrlichen Zieltexten (Gewohnheit, keine Medizin). */
export function habitDefinitions(): HabitDefinition[] {
  return [
    { id: 'schlaf', label: 'Schlaf', targetText: 'Regelmäßige Schlafenszeit einhalten (z. B. 22:30 Uhr)', icon: '🌙' },
    { id: 'bewegung', label: 'Bewegung', targetText: 'Mindestens 20 Minuten Bewegung am Tag (Spaziergang, Rad, Training)', icon: '🚶' },
    { id: 'wasser', label: 'Wasser', targetText: 'Über den Tag verteilt Wasser trinken (z. B. 6 Gläser)', icon: '💧' },
    { id: 'lernzeit', label: 'Lernzeit', targetText: 'Mindestens 30 Minuten Pflege-Lernzeit am Tag', icon: '📚' },
  ];
}

/** Ein Tag mit abgehakten Gewohnheiten. `date` als YYYY-MM-DD. */
export interface HabitDay {
  date: string;
  done: HabitId[];
}

const HABIT_IDS = new Set<string>(habitDefinitions().map((h) => h.id));

/** Ist die ID eine bekannte Gewohnheit? */
export function isHabitId(value: string): value is HabitId {
  return HABIT_IDS.has((value ?? '').trim());
}

/**
 * Schaltet eine Gewohnheit an einem Tag um (an → aus, aus → an).
 * Unbekannte Gewohnheiten werden ehrlich ignoriert (Tag unverändert).
 */
export function toggleHabit(day: HabitDay, habitId: HabitId): HabitDay {
  if (!isHabitId(habitId)) return { date: day.date, done: [...day.done] };
  const done = day.done.includes(habitId)
    ? day.done.filter((h) => h !== habitId)
    : [...day.done, habitId];
  return { date: day.date, done };
}

/** Erzeugt einen leeren Tag (keine Einträge) für ein Datum. */
export function emptyDay(date: string): HabitDay {
  return { date, done: [] };
}

export interface HabitWeekStat {
  habitId: HabitId;
  label: string;
  /** Tage der Woche, an denen die Gewohnheit abgehakt war. */
  hits: number;
  /** Tage der Woche mit überhaupt einem Eintrag (ehrliche Basis). */
  trackedDays: number;
  /** Trefferquote in Prozent bezogen auf eingetragene Tage; null = keine Einträge. */
  ratePercent: number | null;
  /** Ehrlicher Text, z. B. „4 von 5 eingetragenen Tagen“ oder „keine Einträge“. */
  text: string;
}

export interface WeekOverview {
  /** Die 7 Tage der Woche (Eingabe, auf 7 gekürzt/aufgefüllt mit Lücken-Info). */
  days: HabitDay[];
  /** Anzahl Tage mit mindestens einem Eintrag. */
  trackedDays: number;
  /** Anzahl Tage ohne Eintrag („keine Einträge“). */
  missingDays: number;
  perHabit: HabitWeekStat[];
  /** Ehrliche Gesamt-Notiz. */
  honestNote: string;
}

/**
 * Wochen-Überblick über bis zu 7 Tage. Fehlende Tage (keine Einträge)
 * zählen NICHT als Misserfolg: Die Trefferquote bezieht sich ehrlich
 * nur auf Tage mit Einträgen. Bei 0 eingetragenen Tagen: „keine Einträge“.
 */
export function weekOverview(days: HabitDay[]): WeekOverview {
  const week = (days ?? []).slice(0, 7);
  const trackedDays = week.filter((d) => d.done.length > 0).length;
  const missingDays = week.length - trackedDays;

  const perHabit: HabitWeekStat[] = habitDefinitions().map((def) => {
    const hits = week.filter((d) => d.done.includes(def.id)).length;
    const ratePercent = trackedDays === 0 ? null : Math.round((hits / trackedDays) * 100);
    const text = trackedDays === 0
      ? 'keine Einträge'
      : `${hits} von ${trackedDays} eingetragenen Tagen`;
    return { habitId: def.id, label: def.label, hits, trackedDays, ratePercent, text };
  });

  const honestNote = trackedDays === 0
    ? 'Diese Woche gibt es noch keine Einträge – hake einfach ab, was du geschafft hast. Fehlende Einträge sind kein Misserfolg.'
    : missingDays > 0
      ? `${missingDays} Tag${missingDays === 1 ? '' : 'e'} ohne Einträge zählen nicht als Misserfolg – die Quote bezieht sich nur auf deine ${trackedDays} eingetragenen Tage.`
      : 'Alle 7 Tage haben Einträge – die Quote zeigt deine abgehakten Gewohnheiten.';

  return { days: week, trackedDays, missingDays, perHabit, honestNote };
}

/**
 * Deutscher Zusammenfassungs-Satz. Ehrlich und ohne
 * Gesundheitsversprechen: Er beschreibt nur deine Einträge.
 */
export function healthSummary(days: HabitDay[]): string {
  const week = weekOverview(days);
  if (week.trackedDays === 0) {
    return 'Diese Woche hast du noch keine Gewohnheiten eingetragen. Einfach abhaken, was du geschafft hast – ohne Druck.';
  }
  const best = [...week.perHabit].sort((a, b) => b.hits - a.hits)[0];
  const totalHits = week.perHabit.reduce((sum, h) => sum + h.hits, 0);
  const parts = [
    `Du hast diese Woche an ${week.trackedDays} von ${week.days.length} Tagen Gewohnheiten eingetragen und insgesamt ${totalHits}-mal etwas abgehakt.`,
  ];
  if (best && best.hits > 0) {
    parts.push(`Am häufigsten dabei: ${best.label} (${best.text}).`);
  }
  parts.push('Das ist nur deine Gewohnheiten-Liste – keine medizinische Bewertung. Bei Gesundheitsfragen hilft dir ein Arzt oder eine Ärztin.');
  return parts.join(' ');
}

export interface SleepReminderSettings {
  /** Schlaf-Erinnerung ist standardmäßig AUS – nur wenn Alex sie einschaltet. */
  enabled: boolean;
  /** Uhrzeit im Format HH:MM, ab der sanft ans Ruhen erinnert wird. */
  time: string;
  /** Datum (YYYY-MM-DD) des Abends, an dem zuletzt erinnert wurde. */
  lastRemindedDate?: string;
}

export interface SleepReminderResult {
  due: boolean;
  /** Freundlicher deutscher Text, falls fällig. */
  message?: string;
}

/** Standard: Schlaf-Erinnerung AUS, 22:30 Uhr als Vorschlag. */
export function defaultSleepReminderSettings(): SleepReminderSettings {
  return { enabled: false, time: '22:30' };
}

/** Fenster nach der eingestellten Uhrzeit, in dem erinnert werden darf (Minuten). */
export const SLEEP_REMINDER_WINDOW_MINUTES = 60;

function parseHhMm(time: string): number | null {
  const m = /^(\d{1,2}):(\d{2})$/.exec((time ?? '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
}

function dateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Der „Abend“, zu dem der aktuelle Zeitpunkt gehört: Läuft das
 * Fenster über Mitternacht (z. B. 23:30 Uhr + 60 Min.), gehört
 * 00:15 Uhr noch zum Abend des Vortags.
 */
function sleepEveningDate(targetMinutes: number, now: Date): Date {
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const evening = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (nowMinutes < targetMinutes && targetMinutes + SLEEP_REMINDER_WINDOW_MINUTES > 1440) {
    evening.setDate(evening.getDate() - 1);
  }
  return evening;
}

/**
 * Sanfte Schlaf-Erinnerung: nur wenn eingeschaltet (Standard AUS),
 * einmal pro Abend zur eingestellten Uhrzeit. Fenster: ab Uhrzeit
 * bis +60 Minuten – danach wird nicht mehr nachgeholt. Kein
 * Wecken, kein Nerven: nur ein freundlicher Hinweis zum Ruhen.
 */
export function sleepReminderDue(settings: SleepReminderSettings, now: Date): SleepReminderResult {
  if (!settings || !settings.enabled) return { due: false };
  const target = parseHhMm(settings.time);
  if (target === null) return { due: false };

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const diff = (nowMinutes - target + 1440) % 1440;
  if (diff >= SLEEP_REMINDER_WINDOW_MINUTES) return { due: false };

  const eveningKey = dateKey(sleepEveningDate(target, now));
  if (settings.lastRemindedDate === eveningKey) return { due: false };

  return {
    due: true,
    message: 'Zeit zum Ruhen 🌙 Dein Tag war lang – gönn dir eine ruhige Nacht. Nur ein freundlicher Hinweis, kein Wecker: Du entscheidest, wann du schlafen gehst.',
  };
}

/**
 * Nächster Zeitpunkt der Schlaf-Erinnerung – oder null, wenn sie
 * aus ist. Ist die Erinnerung gerade fällig, ist der Zeitpunkt
 * „jetzt“. Wurde heute Abend schon erinnert, kommt der nächste
 * Abend. Nach dem Fenster wird nichts nachgeholt.
 */
export function nextSleepReminder(settings: SleepReminderSettings, now: Date): Date | null {
  if (!settings || !settings.enabled) return null;
  const target = parseHhMm(settings.time);
  if (target === null) return null;

  if (sleepReminderDue(settings, now).due) return new Date(now.getTime());

  const at = (base: Date) => new Date(base.getFullYear(), base.getMonth(), base.getDate(), Math.floor(target / 60), target % 60, 0, 0);
  const todayTarget = at(now);
  if (todayTarget.getTime() > now.getTime()) return todayTarget;

  // Fenster heute schon vorbei oder heute Abend schon erinnert → morgen.
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return at(tomorrow);
}

export interface ReminderSettings {
  /** Erinnerungen sind standardmäßig AUS – nur wenn Alex sie einschaltet. */
  enabled: boolean;
  /** Uhrzeit im Format HH:MM, zu der erinnert wird. */
  time: string;
  habits: HabitId[];
}

/** Standard-Einstellungen: Erinnerungen AUS. */
export function defaultReminderSettings(): ReminderSettings {
  return { enabled: false, time: '20:00', habits: ['bewegung', 'wasser', 'lernzeit'] };
}

export interface ReminderResult {
  due: boolean;
  /** Deutscher Text, falls fällig (sonst leer). */
  text: string;
  /** Ehrlicher Grund, warum (nicht) erinnert wird. */
  reason: string;
}

/**
 * Ist jetzt eine Gewohnheiten-Erinnerung fällig?
 * Standard AUS: Ohne ausdrückliches Einschalten kommt nie eine Erinnerung.
 * Fällig = eingeschaltet UND Uhrzeit erreicht/überschritten UND
 * mindestens eine der gewählten Gewohnheiten heute noch offen.
 */
export function reminderDue(settings: ReminderSettings, now: Date, today?: HabitDay): ReminderResult {
  if (!settings || !settings.enabled) {
    return { due: false, text: '', reason: 'Erinnerungen sind aus (Standard) – sie kommen nur, wenn du sie einschaltest.' };
  }
  const m = /^(\d{1,2}):(\d{2})$/.exec((settings.time ?? '').trim());
  if (!m) {
    return { due: false, text: '', reason: 'Die Erinnerungszeit ist ungültig – bitte als HH:MM angeben.' };
  }
  const targetMinutes = Number(m[1]) * 60 + Number(m[2]);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  if (nowMinutes < targetMinutes) {
    return { due: false, text: '', reason: `Noch nicht fällig – Erinnerung ist für ${settings.time} Uhr eingestellt.` };
  }
  const wanted = (settings.habits ?? []).filter(isHabitId);
  if (!wanted.length) {
    return { due: false, text: '', reason: 'Keine Gewohnheit für die Erinnerung ausgewählt.' };
  }
  const doneToday = new Set(today?.done ?? []);
  const open = wanted.filter((h) => !doneToday.has(h));
  if (!open.length) {
    return { due: false, text: '', reason: 'Alle gewählten Gewohnheiten sind heute schon abgehakt – keine Erinnerung nötig.' };
  }
  const labels = open.map((id) => habitDefinitions().find((h) => h.id === id)?.label ?? id);
  return {
    due: true,
    text: `Kleine Erinnerung: ${labels.join(', ')} ${labels.length === 1 ? 'ist' : 'sind'} heute noch offen. Nur, wenn es passt – ohne Druck.`,
    reason: `Erinnerungszeit ${settings.time} Uhr erreicht und ${open.length} Gewohnheit${open.length === 1 ? '' : 'en'} noch offen.`,
  };
}
