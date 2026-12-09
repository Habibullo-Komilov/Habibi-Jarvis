/**
 * Wiederholungs-System (Phase 8, v1.3.0) für Habibi Jarvis.
 * SM-2-ähnliche Lernkarten-Wiederholung: Karten, die Alex gut kann,
 * kommen seltener; Karten, die er vergisst, kommen heute erneut.
 * Reine Logik (testbar) – das Speichern macht die App, die Anzeige
 * macht der Renderer. Ehrlich: Das System plant nur Wiederholungen,
 * es prüft nicht, ob die Karten-Inhalte stimmen. Inhalte kommen aus
 * Alexs eigenen Quellen und ersetzen keine Ausbildung.
 */

/** Bewertung einer Karte nach dem Wiederholen. */
export type Grade = 'leicht' | 'mittel' | 'schwer' | 'vergessen';

export interface ReviewCard {
  id: string;
  topic: string;
  front: string;
  back: string;
  /** SM-2-Leichtigkeitsfaktor, immer zwischen 1.3 und 2.8. */
  ease: number;
  /** Aktuelles Wiederholungs-Intervall in Tagen (0 = heute erneut). */
  intervalDays: number;
  /** Wie oft hintereinander richtig beantwortet. */
  repetitions: number;
  /** Fällig ab diesem Zeitpunkt (ISO-Text). */
  dueAt: string;
  /** Wie oft die Karte insgesamt vergessen wurde. */
  lapses: number;
  /** Wann die Karte zuletzt bewertet wurde (ISO-Text), falls bekannt. */
  lastReviewedAt?: string;
}

export interface NewCardInput {
  id?: string;
  topic: string;
  front: string;
  back: string;
}

export interface DailyGoalProgress {
  goal: number;
  /** Heute schon bewertete Karten (über lastReviewedAt gezählt). */
  doneToday: number;
  /** Jetzt fällige Karten (inklusive überfälliger). */
  dueNow: number;
  /** Wie viele Karten bis zum Tagesziel noch fehlen. */
  remaining: number;
  /** Fortschritt in Prozent (0–100). */
  percent: number;
  reached: boolean;
}

export interface ForecastDay {
  /** Datum als JJJJ-MM-TT. */
  date: string;
  count: number;
}

const MIN_EASE = 1.3;
const MAX_EASE = 2.8;
const START_EASE = 2.5;
const DAY_MS = 24 * 60 * 60 * 1000;

/** SM-2-Qualität je Bewertung: leicht = 5, mittel = 4, schwer = 3, vergessen = 1. */
const GRADE_QUALITY: Record<Grade, number> = {
  leicht: 5,
  mittel: 4,
  schwer: 3,
  vergessen: 1,
};

function clampEase(ease: number): number {
  if (!Number.isFinite(ease)) return START_EASE;
  return Math.min(MAX_EASE, Math.max(MIN_EASE, ease));
}

/** Klassische SM-2-Formel für den neuen Leichtigkeitsfaktor. */
function nextEase(ease: number, quality: number): number {
  const q = 5 - quality;
  return clampEase(ease + (0.1 - q * (0.08 + q * 0.02)));
}

function addDays(from: Date, days: number): Date {
  return new Date(from.getTime() + days * DAY_MS);
}

function dayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function makeId(): string {
  return Math.random().toString(36).slice(2, 12);
}

/**
 * Erstellt eine neue Karte: sofort fällig, Start-Leichtigkeit 2.5,
 * noch keine Wiederholung. Leere Vorder-/Rückseite werden ehrlich
 * durch einen Platzhalter ersetzt, damit keine leere Karte entsteht.
 */
export function newCard(input: NewCardInput, now: Date = new Date()): ReviewCard {
  const front = input.front?.trim() ? input.front.trim() : 'Frage fehlt – bitte ergänzen.';
  const back = input.back?.trim() ? input.back.trim() : 'Antwort fehlt – bitte aus deiner Quelle ergänzen.';
  const topic = input.topic?.trim() ? input.topic.trim() : 'Allgemein';
  return {
    id: input.id?.trim() ? input.id.trim() : makeId(),
    topic,
    front,
    back,
    ease: START_EASE,
    intervalDays: 0,
    repetitions: 0,
    dueAt: now.toISOString(),
    lapses: 0,
  };
}

/**
 * Bewertet eine Karte und berechnet die neue Fälligkeit (SM-2-ähnlich):
 * - „vergessen“: Intervall 0 (heute erneut), Wiederholungen zurück auf 0,
 *   ein Fehlversuch (lapse) mehr, Leichtigkeit sinkt.
 * - 1. richtige Wiederholung: 1 Tag („leicht“: 3 Tage).
 * - 2. richtige Wiederholung: 3 Tage („leicht“: 6 Tage, „schwer“: 2 Tage).
 * - Danach: altes Intervall × Leichtigkeit („leicht“ etwas schneller,
 *   „schwer“ etwas langsamer), mindestens ein Tag mehr als vorher.
 * Die ursprüngliche Karte wird nicht verändert (neue Karte zurück).
 */
export function gradeCard(card: ReviewCard, grade: Grade, now: Date = new Date()): ReviewCard {
  const quality = GRADE_QUALITY[grade];
  const ease = nextEase(card.ease, quality);

  if (grade === 'vergessen') {
    return {
      ...card,
      ease,
      intervalDays: 0,
      repetitions: 0,
      lapses: card.lapses + 1,
      dueAt: now.toISOString(),
      lastReviewedAt: now.toISOString(),
    };
  }

  const repetitions = card.repetitions + 1;
  let intervalDays: number;
  if (repetitions === 1) {
    intervalDays = grade === 'leicht' ? 3 : 1;
  } else if (repetitions === 2) {
    intervalDays = grade === 'leicht' ? 6 : grade === 'schwer' ? 2 : 3;
  } else {
    const factor = grade === 'leicht' ? ease * 1.15 : grade === 'schwer' ? ease * 0.8 : ease;
    intervalDays = Math.max(card.intervalDays + 1, Math.round(card.intervalDays * factor));
  }

  return {
    ...card,
    ease,
    intervalDays,
    repetitions,
    dueAt: addDays(now, intervalDays).toISOString(),
    lastReviewedAt: now.toISOString(),
  };
}

/** Alle Karten, die jetzt fällig sind (fällige zuerst, älteste zuerst). */
export function dueCards(cards: ReviewCard[], now: Date = new Date()): ReviewCard[] {
  const t = now.getTime();
  return cards
    .filter((c) => {
      const due = new Date(c.dueAt).getTime();
      return Number.isFinite(due) && due <= t;
    })
    .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
}

/**
 * Fortschritt zum Tagesziel: „doneToday“ zählt Karten, die heute schon
 * bewertet wurden (lastReviewedAt von heute). Karten ohne diesen Stempel
 * zählen ehrlich nicht als erledigt – lieber zu wenig als erfunden.
 */
export function dailyGoalProgress(cards: ReviewCard[], now: Date, goal: number): DailyGoalProgress {
  const safeGoal = Number.isFinite(goal) && goal > 0 ? Math.floor(goal) : 0;
  const todayKey = dayKey(now);
  const doneToday = cards.filter((c) => {
    if (!c.lastReviewedAt) return false;
    const d = new Date(c.lastReviewedAt);
    return Number.isFinite(d.getTime()) && dayKey(d) === todayKey;
  }).length;
  const dueNow = dueCards(cards, now).length;
  const remaining = Math.max(0, safeGoal - doneToday);
  const percent = safeGoal === 0 ? 100 : Math.min(100, Math.round((doneToday / safeGoal) * 100));
  return { goal: safeGoal, doneToday, dueNow, remaining, percent, reached: safeGoal > 0 && doneToday >= safeGoal };
}

/**
 * Vorschau: Wie viele Karten werden an den nächsten `days` Tagen fällig?
 * Überfällige Karten zählen ehrlich zu heute (sie warten ja schon).
 */
export function forecast(cards: ReviewCard[], days: number, now: Date = new Date()): ForecastDay[] {
  const safeDays = Number.isFinite(days) ? Math.min(90, Math.max(1, Math.floor(days))) : 7;
  const todayKey = dayKey(now);
  const counts = new Map<string, number>();
  for (let i = 0; i < safeDays; i++) counts.set(dayKey(addDays(now, i)), 0);
  for (const c of cards) {
    const due = new Date(c.dueAt);
    if (!Number.isFinite(due.getTime())) continue;
    const key = dayKey(due);
    if (key <= todayKey) {
      counts.set(todayKey, (counts.get(todayKey) ?? 0) + 1);
    } else if (counts.has(key)) {
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  return [...counts.entries()].map(([date, count]) => ({ date, count }));
}
