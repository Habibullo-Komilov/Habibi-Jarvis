// 0.84 (GitHub-Liste: MichaelCade/90DaysOfDevOps – Idee „fester Lernplan Tag für Tag“, eigener Code):
// Prüfungs-Lernplan – Themen bis zum Prüfungstag auf die Tage verteilen (jedes Thema mehrmals mit Abstand), jeder 7. Tag Wiederholung,
// letzter Tag Probeprüfung; verpasste Tage werden automatisch neu verteilt. Tägliche Erinnerung über die normalen Erinnerungen.
// Reine Logik (testbar). Gespeichert in study-plan.json (main/engines/studyIpc.ts).
import { normTopic } from './learn';

export type StudyKind = 'lernen' | 'wiederholen' | 'probe';
export interface StudyDay {
  date: string;
  kind: StudyKind;
  topics: string[];
  done: boolean;
  /** Tag ist vorbei und wurde nicht erledigt (Themen wurden neu verteilt) */
  missed?: boolean;
}
export interface StudyPlan {
  title: string;
  exam: string;
  topics: string[];
  /** Uhrzeit der täglichen Erinnerung (HH:MM) */
  time: string;
  remind: boolean;
  reminderId?: string;
  created: string;
  days: StudyDay[];
}
export interface StudyDraft {
  title: string;
  exam: string | null;
  topics: string[];
  time: string;
}

const MONTHS = ['januar', 'februar', 'märz', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'dezember'];
export const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const addDays = (day: string, n: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return ymd(new Date(y, m - 1, d + n));
};
export const daysBetween = (a: string, b: string) => {
  const [y1, m1, d1] = a.split('-').map(Number);
  const [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
};
const validDay = (y: number, m: number, d: number) => {
  const x = new Date(y, m - 1, d);
  return x.getFullYear() === y && x.getMonth() === m - 1 && x.getDate() === d;
};

/** „20. März“ → „20. März“ (+ Jahr, wenn nicht dieses Jahr) */
export function dateText(day: string, now = new Date()): string {
  const [y, m, d] = day.split('-').map(Number);
  const name = MONTHS[m - 1];
  return `${d}. ${name.charAt(0).toUpperCase() + name.slice(1)}${y !== now.getFullYear() ? ` ${y}` : ''}`;
}
const WEEKDAY = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
export const weekday = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return WEEKDAY[new Date(y, m - 1, d).getDay()];
};

/** Datum im Satz finden: „20. März“, „20.3.“, „20.03.2027“, „in drei Wochen“. Ohne Jahr: nächstes passendes Datum. */
export function findDate(text: string, now = new Date()): { date: string; match: string } | null {
  const today = ymd(now);
  const fix = (y: number | null, m: number, d: number) => {
    if (!validDay(y ?? now.getFullYear(), m, d)) return null;
    let s = ymd(new Date(y ?? now.getFullYear(), m - 1, d));
    if (y === null && s <= today) s = ymd(new Date(now.getFullYear() + 1, m - 1, d));
    return s;
  };
  let m = text.match(/\b(\d{1,2})\.\s?(\d{1,2})\.(?:\s?(\d{4}|\d{2})\b)?/);
  if (m) {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : null;
    const s = fix(y, Number(m[2]), Number(m[1]));
    if (s) return { date: s, match: m[0] };
  }
  m = text.match(new RegExp(`\\b(\\d{1,2})\\.?\\s+(${MONTHS.join('|')}|maerz)(?:\\s+(\\d{4}))?`, 'i'));
  if (m) {
    const mon = m[2].toLowerCase() === 'maerz' ? 3 : MONTHS.indexOf(m[2].toLowerCase()) + 1;
    const s = fix(m[3] ? Number(m[3]) : null, mon, Number(m[1]));
    if (s) return { date: s, match: m[0] };
  }
  const W: Record<string, number> = { einer: 1, einem: 1, eine: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10, zwölf: 12 };
  m = text.match(/\bin\s+(\d{1,3}|einer|einem|eine|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf)\s+(tag(?:en)?|woche(?:n)?|monat(?:en)?)\b/i);
  if (m) {
    const n = /^\d+$/.test(m[1]) ? Number(m[1]) : W[m[1].toLowerCase()];
    const unit = m[2].toLowerCase();
    const days = unit.startsWith('tag') ? n : unit.startsWith('woche') ? n * 7 : n * 30;
    return { date: addDays(today, days), match: m[0] };
  }
  return null;
}

const tidyTopic = (s: string) =>
  normTopic(
    s
      .replace(/^(?:die|der|das|den|dem|und|sowie)\s+/i, '')
      .replace(/^themen?\s*:?\s*/i, '')
      .trim()
  );

export type StudyCommand =
  | { kind: 'make'; draft: StudyDraft }
  | { kind: 'today' }
  | { kind: 'open' }
  | { kind: 'done' }
  | { kind: 'delete' };

/**
 * „Mach mir einen Lernplan bis zur Prüfung am 20. März: Anatomie, Hygiene, Pflegeprozess“ · „Lernplan bis 15.2. für Hygiene und Anatomie um 19 Uhr“
 * „Was lerne ich heute?“ · „Lernplan“ · „Heute erledigt“ · „Lösch den Lernplan“
 */
export function parseStudyCommand(text: string, now = new Date()): StudyCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .trim();
  const s = t.replace(/[?!.]+$/, '').replace(/\s+/g, ' ').trim();
  if (/^(?:was (?:lerne|übe|mache) ich heute|was steht heute (?:an|im lernplan)|was ist heute (?:dran|im lernplan)|lernplan (?:für )?heute|was (?:muss|soll) ich heute laut (?:lern)?plan lernen)$/i.test(s)) return { kind: 'today' };
  if (/^(?:(?:zeig|öffne)e?\s+(?:mir\s+)?)?(?:meinen?\s+|den\s+)?lernplan(?:\s+(?:zeigen|öffnen))?$/i.test(s)) return { kind: 'open' };
  if (/^(?:(?:heute|lerntag|lernplan)(?:\s+heute)?\s+(?:erledigt|geschafft|fertig)|ich habe (?:heute )?(?:fertig )?gelernt|lerntag abhaken|heute abhaken)$/i.test(s)) return { kind: 'done' };
  if (/^(?:lösch(?:e)?|entfern(?:e)?)\s+(?:den\s+|meinen\s+)?lernplan$/i.test(s)) return { kind: 'delete' };
  const mk = t.match(/^(?:bitte\s+)?(?:(?:mach|erstell|plan|bau|schreib)e?\s+(?:mir\s+)?(?:bitte\s+)?(?:einen\s+|nen\s+)?lernplan|lernplan\s+(?=bis|für|zur|zum|am))([\s\S]*)$/i);
  if (!mk) return null;
  let rest = ' ' + mk[1].trim() + ' ';
  const title = /klausur/i.test(rest) ? 'Klausur' : /examen/i.test(rest) ? 'Examen' : /zwischenprüfung/i.test(rest) ? 'Zwischenprüfung' : 'Prüfung';
  let time = '18:00';
  const tm = rest.match(/\bum\s+(\d{1,2})(?:[:.](\d{2}))?\s*(?:uhr)?\b/i);
  if (tm && Number(tm[1]) <= 23 && Number(tm[2] ?? 0) <= 59) {
    time = `${String(Number(tm[1])).padStart(2, '0')}:${tm[2] ?? '00'}`;
    rest = rest.replace(tm[0], ' ');
  }
  const dt = findDate(rest, now);
  if (dt) rest = rest.replace(dt.match, ' ');
  // Themen: nach „:“ – sonst nach „für/zu/über/mit den Themen“
  let topicPart = '';
  const colon = rest.indexOf(':');
  if (colon >= 0) topicPart = rest.slice(colon + 1);
  else {
    const cleaned = rest
      .replace(/\b(?:bis|für|zur|zum|vor)\s+(?:die\s+|der\s+|meine[rn]?\s+|meinem\s+|das\s+)?(?:zwischen)?(?:prüfung|klausur|examen)\b/gi, ' ')
      .replace(/\b(?:bis|am|zum|zur)\b\s*(?=\s|$)/gi, ' ');
    const m = cleaned.match(/\b(?:für|zu|zum thema|über|mit den themen|themen|thema|in)\s+(.+)$/i);
    topicPart = m ? m[1] : '';
  }
  const topics = [
    ...new Set(
      topicPart
        .split(/,|;|\bund\b|\bsowie\b|\//i)
        .map(tidyTopic)
        .filter((x) => x.length >= 2 && !/^(?:prüfung|klausur|examen|uhr|heute|morgen)$/i.test(x))
    )
  ].slice(0, 20);
  return { kind: 'make', draft: { title, exam: dt?.date ?? null, topics, time } };
}

/** Themen auf die Tage verteilen. start = erster Lerntag (meist heute), exam = Prüfungstag (wird nicht verplant). */
export function buildStudyDays(topics: string[], start: string, exam: string): StudyDay[] {
  const n = daysBetween(start, exam);
  if (n <= 0 || !topics.length) return [];
  const dates = Array.from({ length: Math.min(n, 366) }, (_, i) => addDays(start, i));
  const days: StudyDay[] = dates.map((date) => ({ date, kind: 'lernen', topics: [], done: false }));
  if (n >= 2) days[days.length - 1].kind = 'probe';
  if (n >= 9) for (let i = 6; i < days.length - 1; i += 7) days[i].kind = 'wiederholen';
  const learn = days.filter((d) => d.kind === 'lernen');
  const per = Math.max(1, Math.ceil(topics.length / Math.max(1, learn.length)));
  let k = 0;
  for (const d of learn) {
    for (let j = 0; j < Math.min(per, topics.length); j++) d.topics.push(topics[k++ % topics.length]);
    d.topics = [...new Set(d.topics)];
  }
  // Wiederholung: Themen der letzten 6 Tage; Probeprüfung: alle Themen
  days.forEach((d, i) => {
    if (d.kind === 'wiederholen') d.topics = [...new Set(days.slice(Math.max(0, i - 6), i).flatMap((x) => x.topics))].slice(0, 6);
    if (d.kind === 'probe') d.topics = topics.slice(0, 12);
  });
  // nur ein Tag bis zur Prüfung: alles auf einmal
  if (n === 1) days[0].topics = topics.slice(0, 12);
  return days;
}

export function makeStudyPlan(draft: StudyDraft & { exam: string }, today: string, remind = true): StudyPlan {
  return { title: draft.title || 'Prüfung', exam: draft.exam, topics: draft.topics, time: draft.time, remind, created: today, days: buildStudyDays(draft.topics, today, draft.exam) };
}

/** Verpasste Tage markieren und deren Themen auf die restlichen Tage vorziehen. moved = Anzahl verpasster Tage */
export function replanStudy(plan: StudyPlan, today: string): { plan: StudyPlan; moved: number } {
  const past = plan.days.filter((d) => d.date < today);
  const fresh = past.filter((d) => !d.done && !d.missed);
  if (!fresh.length) return { plan, moved: 0 };
  const owed = fresh.flatMap((d) => (d.kind === 'lernen' ? d.topics : []));
  const keepPast = plan.days.filter((d) => d.date < today).map((d) => (!d.done && !d.missed ? { ...d, missed: true } : d));
  const todayDone = plan.days.find((d) => d.date === today && d.done);
  const order = [...new Set([...owed, ...plan.topics])];
  const start = todayDone ? addDays(today, 1) : today;
  const future = buildStudyDays(order, start, plan.exam);
  return { plan: { ...plan, days: [...keepPast, ...(todayDone ? [todayDone] : []), ...future] }, moved: fresh.length };
}

export const dayOf = (plan: StudyPlan, day: string) => plan.days.find((d) => d.date === day) ?? null;
export const nextOpenDay = (plan: StudyPlan, day: string) => plan.days.find((d) => d.date > day && !d.done) ?? null;

export function studyProgress(plan: StudyPlan, today: string): { done: number; total: number; daysLeft: number } {
  return { done: plan.days.filter((d) => d.done).length, total: plan.days.length, daysLeft: Math.max(0, daysBetween(today, plan.exam)) };
}

export function markStudyDone(plan: StudyPlan, day: string): StudyPlan {
  return { ...plan, days: plan.days.map((d) => (d.date === day ? { ...d, done: true } : d)) };
}

const list = (t: string[]) => (t.length <= 1 ? t.join('') : `${t.slice(0, -1).join(', ')} und ${t[t.length - 1]}`);

/** Was ist heute dran? → Satz + was gestartet werden soll */
export function studyToday(plan: StudyPlan, day: string, now = new Date()): { text: string; start: { kind: 'quiz' | 'exam'; topic: string } | null } {
  if (plan.exam === day) return { text: `Heute ist deine ${plan.title}. Du hast dich gut vorbereitet – viel Erfolg!`, start: null };
  if (plan.exam < day) return { text: `Deine ${plan.title} war am ${dateText(plan.exam, now)}. Sag „Mach mir einen Lernplan …“ für die nächste.`, start: null };
  const d = dayOf(plan, day);
  if (!d) return { text: 'Heute steht nichts im Lernplan.', start: null };
  if (d.done) {
    const nx = nextOpenDay(plan, day);
    return { text: `Heute hast du schon erledigt.${nx ? ` Morgen ist ${list(nx.topics.slice(0, 3))} dran.` : ''}`, start: null };
  }
  const left = daysBetween(day, plan.exam);
  if (d.kind === 'probe') return { text: `Morgen ist deine ${plan.title}. Heute machen wir eine Probeprüfung über alles. Wenn du fertig bist, sag „Heute erledigt“.`, start: { kind: 'exam', topic: '' } };
  if (d.kind === 'wiederholen')
    return { text: `Heute ist Wiederholungstag: ${list(d.topics.slice(0, 4))}. Ich starte mit einem Quiz zu ${d.topics[0]}. Wenn du fertig bist, sag „Heute erledigt“.`, start: { kind: 'quiz', topic: d.topics[0] ?? '' } };
  return {
    text: `Heute ist ${list(d.topics.slice(0, 3))} dran – noch ${left} ${left === 1 ? 'Tag' : 'Tage'} bis zur ${plan.title}. Ich starte dir ein Quiz dazu. Wenn du fertig bist, sag „Heute erledigt“.`,
    start: { kind: 'quiz', topic: d.topics[0] ?? '' }
  };
}

/** Gespeicherten Plan streng prüfen */
export function cleanStudyPlan(raw: unknown): StudyPlan | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const day = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  const exam = day(r.exam);
  if (!exam) return null;
  const strs = (v: unknown, n: number) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').map((x) => normTopic(x)).filter(Boolean).slice(0, n) : []);
  const days: StudyDay[] = Array.isArray(r.days)
    ? r.days
        .slice(0, 400)
        .map((x) => (x && typeof x === 'object' ? (x as Record<string, unknown>) : {}))
        .filter((x) => day(x.date))
        .map((x) => ({
          date: day(x.date)!,
          kind: x.kind === 'wiederholen' || x.kind === 'probe' ? x.kind : 'lernen',
          topics: strs(x.topics, 12),
          done: x.done === true,
          ...(x.missed === true ? { missed: true } : {})
        }))
    : [];
  const time = typeof r.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : '18:00';
  return {
    title: typeof r.title === 'string' ? r.title.replace(/[\u0000-\u001F]/g, '').slice(0, 40) || 'Prüfung' : 'Prüfung',
    exam,
    topics: strs(r.topics, 20),
    time,
    remind: r.remind !== false,
    ...(typeof r.reminderId === 'string' && r.reminderId.length < 60 ? { reminderId: r.reminderId } : {}),
    created: day(r.created) ?? exam,
    days
  };
}

/** Vorschau-Satz nach dem Anlegen */
export function studySummary(plan: StudyPlan, today: string, now = new Date()): string {
  const left = daysBetween(today, plan.exam);
  const rep = plan.days.filter((d) => d.kind === 'wiederholen').length;
  return (
    `Dein Lernplan bis zur ${plan.title} am ${dateText(plan.exam, now)} steht: ${left} ${left === 1 ? 'Tag' : 'Tage'}, ${plan.topics.length} ${plan.topics.length === 1 ? 'Thema' : 'Themen'}` +
    `${rep ? `, ${rep === 1 ? 'ein Wiederholungstag' : `${rep} Wiederholungstage`}` : ''}${left >= 2 ? ' und am letzten Tag eine Probeprüfung' : ''}.` +
    (plan.remind ? ` Ich erinnere dich jeden Tag um ${plan.time.replace(/^0/, '').replace(':00', '')} Uhr.` : '')
  );
}
