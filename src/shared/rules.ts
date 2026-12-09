// 0.78: Wenn-Dann-Regeln (Idee aus n8n-io/n8n, eigener Code, kein Server).
// Auslöser: Uhrzeit (täglich / bestimmte Wochentage), Jarvis-Start, Internet wieder da.
// Aktionen: etwas sagen, Morgen-/Abend-Briefing, ein Jarvis-Befehl – aber nie etwas Riskantes (senden, löschen, ausschalten, kaufen …).
// Reine Logik (testbar).

export type RuleTrigger = { kind: 'time'; time: string; days: number[] } | { kind: 'start' } | { kind: 'online' };
export type RuleAction = { kind: 'say'; text: string } | { kind: 'briefing'; which: 'morgen' | 'abend' } | { kind: 'ask'; text: string };

export interface Rule {
  id: string;
  trigger: RuleTrigger;
  action: RuleAction;
  on: boolean;
  /** Tag (JJJJ-MM-TT) der letzten Ausführung bei Uhrzeit-Regeln */
  lastRun?: string;
  createdAt: number;
}

export const RULES_MAX = 30;
/** Eine Uhrzeit-Regel läuft nur, wenn Jarvis höchstens so spät nach der Zeit dran ist (kein Nachholen Stunden später) */
export const LATE_WINDOW_MIN = 15;

const DAY_NAMES = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
const DAY_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

/** In Regeln verboten: alles, was etwas verschickt, löscht, ausschaltet, kauft oder Geld bewegt */
const RISKY =
  /\b(send\w*|schick\w*|versend\w*|antwort\w* an|lösch\w*|losch\w*|entfern\w*|papierkorb|leer\w* den papierkorb|herunterfahr\w*|runterfahr\w*|fahr\w* .*(runter|herunter)|ausschalt\w*|neu ?start\w*|abmeld\w*|sperr\w*|kauf\w*|bestell\w*|bezahl\w*|überweis\w*|ueberweis\w*|zahl\w*|hochlad\w*|lade .* hoch|poste\w*|veröffentlich\w*|kündig\w*|notfall|wiederbelebung|112)\b/i;

export function isSafeRuleText(text: string): boolean {
  return !RISKY.test(text);
}

export const today = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function parseTime(s: string): string | null {
  const m = s.match(/^(\d{1,2})(?:[:.](\d{2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  return h <= 23 && min <= 59 ? `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}` : null;
}

function parseAction(raw: string): RuleAction | null {
  const t = raw
    .replace(/^[,:;–-]\s*/, '')
    .replace(/^(?:dann|bitte)\s+/i, '')
    .replace(/[.!]+$/, '')
    .trim();
  if (!t || t.length > 160) return null;
  if (/\b(morgen-?briefing|guten-?morgen-?briefing|morgenrunde|tagesüberblick)\b/i.test(t)) return { kind: 'briefing', which: 'morgen' };
  if (/\b(abend-?(briefing|zusammenfassung|rückblick)|tagesrückblick)\b/i.test(t)) return { kind: 'briefing', which: 'abend' };
  if (/\bbriefing\b/i.test(t)) return { kind: 'briefing', which: 'morgen' };
  const say = t.match(/^(?:sag(?:e)?|sprich)(?:\s+mir)?\s*[:,]?\s+(.{2,140})$/i);
  if (say) return { kind: 'say', text: say[1].replace(/^[„"]|[“"]$/g, '').trim() };
  return { kind: 'ask', text: t };
}

/**
 * „Jeden Tag um 7 Uhr: lies mir das Morgen-Briefing vor“ · „Jeden Freitag um 18 Uhr zeig die Einkaufsliste“ ·
 * „Wochentags um 6:30 sag Zeit für die Frühschicht“ · „Wenn ich Jarvis starte, zeig die Einkaufsliste“ ·
 * „Wenn das Internet wieder da ist, prüfe meine Mails“ · „Regel: …“
 * Erinnerungen („Erinnere mich jeden …“) bleiben bei den Erinnerungen → null.
 */
export function parseRuleCommand(text: string): { rule: Omit<Rule, 'id' | 'createdAt'> } | { error: string } | null {
  let t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/^(?:neue\s+)?regel\s*[:,]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .trim();
  if (/\berinner\w*\b/i.test(t)) return null;
  let trigger: RuleTrigger | null = null;
  let rest = '';
  const time = t.match(
    /^(?:(jeden tag|täglich|jeden morgen|jeden abend|wochentags|werktags|am wochenende|jeden (?:montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)|(?:montags|dienstags|mittwochs|donnerstags|freitags|samstags|sonntags)))\s+um\s+(\d{1,2}(?:[:.]\d{2})?)\s*(?:uhr)?\s*[,:]?\s*(.+)$/i
  );
  if (time) {
    const when = time[1].toLowerCase();
    const at = parseTime(time[2]);
    if (!at) return { error: 'Die Uhrzeit habe ich nicht verstanden.' };
    let days: number[] = [];
    if (/wochentags|werktags/.test(when)) days = [1, 2, 3, 4, 5];
    else if (/wochenende/.test(when)) days = [0, 6];
    else {
      // „jeden Freitag“ / „freitags“ enthalten den Tagesnamen
      const d = DAY_NAMES.findIndex((n) => when.includes(n));
      if (d >= 0) days = [d];
    }
    trigger = { kind: 'time', time: at, days };
    rest = time[3];
  } else {
    const start = t.match(/^(?:wenn ich (?:jarvis|dich) starte|beim start(?: von jarvis)?|nach dem start|wenn jarvis startet)\s*[,:]?\s*(.+)$/i);
    const online = t.match(/^(?:wenn das internet wieder da ist|sobald (?:das )?internet wieder da ist|wenn ich wieder online bin|wieder online)\s*[,:]?\s*(.+)$/i);
    if (start) (trigger = { kind: 'start' }), (rest = start[1]);
    else if (online) (trigger = { kind: 'online' }), (rest = online[1]);
  }
  if (!trigger) return null;
  const action = parseAction(rest);
  if (!action) return { error: 'Was soll ich dann tun? Zum Beispiel: „lies mir das Morgen-Briefing vor“ oder „zeig die Einkaufsliste“.' };
  if (action.kind !== 'briefing' && !isSafeRuleText(action.text))
    return { error: 'Das mache ich nicht automatisch. Senden, Löschen, Ausschalten, Kaufen oder Bezahlen geht nur, wenn du es selbst sagst oder klickst.' };
  return { rule: { trigger, action, on: true } };
}

function fmtDays(days: number[]): string {
  if (!days.length) return 'Jeden Tag';
  if (days.join() === '1,2,3,4,5') return 'Wochentags';
  if (days.join() === '0,6') return 'Am Wochenende';
  return days.map((d) => DAY_SHORT[d]).join(', ');
}

export function describeTrigger(t: RuleTrigger): string {
  if (t.kind === 'time') return `${fmtDays(t.days)} um ${t.time} Uhr`;
  return t.kind === 'start' ? 'Wenn Jarvis startet' : 'Wenn das Internet wieder da ist';
}

export function describeAction(a: RuleAction): string {
  if (a.kind === 'briefing') return a.which === 'morgen' ? 'Morgen-Briefing' : 'Abend-Zusammenfassung';
  if (a.kind === 'say') return `sagen: „${a.text}“`;
  return `„${a.text}“`;
}

export const describeRule = (r: Pick<Rule, 'trigger' | 'action'>) => `${describeTrigger(r.trigger)}: ${describeAction(r.action)}`;

/** Fällige Uhrzeit-Regeln (heute noch nicht gelaufen, Zeit erreicht, höchstens LATE_WINDOW_MIN zu spät) */
export function dueTimeRules(rules: Rule[], now: Date): Rule[] {
  const day = today(now);
  const mins = now.getHours() * 60 + now.getMinutes();
  return rules.filter((r) => {
    if (!r.on || r.trigger.kind !== 'time' || r.lastRun === day) return false;
    if (r.trigger.days.length && !r.trigger.days.includes(now.getDay())) return false;
    const [h, m] = r.trigger.time.split(':').map(Number);
    const at = h * 60 + m;
    return mins >= at && mins - at <= LATE_WINDOW_MIN;
  });
}

export const rulesFor = (rules: Rule[], kind: 'start' | 'online') => rules.filter((r) => r.on && r.trigger.kind === kind);

/** Gespeicherte Regeln prüfen (kaputte/unsichere fliegen raus) */
export function cleanRules(raw: unknown): Rule[] {
  if (!Array.isArray(raw)) return [];
  const out: Rule[] = [];
  for (const r of raw) {
    if (!r || typeof r.id !== 'string' || typeof r.on !== 'boolean') continue;
    const t = r.trigger;
    const a = r.action;
    const okT =
      t && ((t.kind === 'time' && typeof t.time === 'string' && parseTime(t.time) && Array.isArray(t.days) && t.days.every((d: unknown) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6)) || t.kind === 'start' || t.kind === 'online');
    const okA =
      a && ((a.kind === 'briefing' && (a.which === 'morgen' || a.which === 'abend')) || ((a.kind === 'say' || a.kind === 'ask') && typeof a.text === 'string' && a.text.length <= 160 && isSafeRuleText(a.text)));
    if (okT && okA) out.push({ id: r.id, trigger: t, action: a, on: r.on, lastRun: typeof r.lastRun === 'string' ? r.lastRun : undefined, createdAt: Number(r.createdAt) || 0 });
  }
  return out.slice(0, RULES_MAX);
}

/** „Zeig meine Regeln“ · „Meine Automationen“ */
export function isRulesListCommand(text: string): boolean {
  const t = text.replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '').replace(/[?.!]+$/, '').trim().toLowerCase();
  return /^(?:zeig(?:e)?(?: mir)?\s+)?(?:meine\s+|alle\s+)?(?:regeln|automationen|wenn-dann-regeln|routinen-regeln)(?:\s+an)?$|^welche regeln habe ich$/.test(t);
}
