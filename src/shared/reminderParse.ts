// P3: Erinnerungen OHNE KI erkennen („Erinnere mich morgen um 9 Uhr an den Zahnarzt“) – online wie offline, sofort.
// Ergebnis ist nur ein VORSCHLAG (Karte); gespeichert wird erst nach Klick „Erinnerung speichern“ bzw. „Ja“.
// Dazu der Ehrlichkeits-Wächter: Behauptet eine KI-Antwort „gespeichert“, ohne dass eine Karte da ist → Hinweis.

export interface ReminderDraft {
  text: string;
  /** lokale Zeit „JJJJ-MM-TTTHH:MM“ */
  wann: string;
  wiederholen?: 'täglich' | 'wöchentlich';
}

const TRIGGER = /^(?:(?:hey\s+)?jarvis[,!:]?\s*)?(?:kannst du mich\s+|bitte\s+)?erinner(?:e|n|st)?\s+(?:du\s+)?(?:mich|uns)\b\s*(?:bitte\s*)?/i;
const NUM: Record<string, number> = { einer: 1, einem: 1, eine: 1, ein: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, zehn: 10, fünfzehn: 15, zwanzig: 20, dreißig: 30, vierzig: 40, fünfzig: 50 };
const DAYS = ['sonntag', 'montag', 'dienstag', 'mittwoch', 'donnerstag', 'freitag', 'samstag'];
const pad = (n: number) => String(n).padStart(2, '0');
const local = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

/** „Erinnere mich …“ mit erkennbarer Zeit → Entwurf; sonst null (dann fragt Jarvis die KI). */
export function parseReminderCommand(input: string, now = new Date()): ReminderDraft | null {
  const raw = input.trim().replace(/[.!]+$/, '');
  const m = raw.match(TRIGGER);
  if (!m) return null;
  let rest = ' ' + raw.slice(m[0].length) + ' ';
  const take = (re: RegExp) => {
    const x = rest.match(re);
    if (x) rest = rest.replace(re, ' ');
    return x;
  };

  let repeat: ReminderDraft['wiederholen'];
  if (take(/\s(jeden tag|täglich|jeden morgen|jeden abend)\s/i)) repeat = 'täglich';
  else if (take(/\s(jede woche|wöchentlich)\s/i)) repeat = 'wöchentlich';

  // relative Zeit: „in 20 Minuten“, „in einer Stunde“, „in zwei Tagen“, „in einer halben Stunde“
  let due: Date | null = null;
  const rel = take(/\sin\s+(\d{1,3}|einer|einem|eine|ein|zwei|drei|vier|fünf|sechs|zehn|fünfzehn|zwanzig|dreißig|vierzig|fünfzig)\s+(halben\s+)?(minute|minuten|min|stunde|stunden|std|tag|tagen)\s/i);
  if (rel) {
    const n = /^\d+$/.test(rel[1]) ? Number(rel[1]) : NUM[rel[1].toLowerCase()] ?? 1;
    const unit = rel[3].toLowerCase();
    const ms = unit.startsWith('min') ? 60_000 : unit.startsWith('st') ? 3_600_000 : 86_400_000;
    due = new Date(now.getTime() + (rel[2] ? 0.5 : n) * ms);
  }

  // Tag
  let day: Date | null = null;
  const d0 = new Date(now);
  d0.setHours(0, 0, 0, 0);
  if (take(/\sübermorgen\s/i)) day = new Date(d0.getTime() + 2 * 86_400_000);
  else if (take(/\smorgen(?!s)\s/i)) day = new Date(d0.getTime() + 86_400_000);
  else if (take(/\sheute\s/i)) day = d0;
  else {
    const wd = take(/\s(?:am\s+)?(nächsten\s+)?(sonntag|montag|dienstag|mittwoch|donnerstag|freitag|samstag)\s/i);
    if (wd) {
      const target = DAYS.indexOf(wd[2].toLowerCase());
      let diff = (target - d0.getDay() + 7) % 7;
      if (diff === 0 || wd[1]) diff = diff === 0 ? 7 : diff;
      day = new Date(d0.getTime() + diff * 86_400_000);
    } else {
      const dt = take(/\s(?:am\s+)?(\d{1,2})\.\s?(\d{1,2})\.(\d{2,4})?\s/);
      if (dt) {
        const y = dt[3] ? (dt[3].length === 2 ? 2000 + Number(dt[3]) : Number(dt[3])) : d0.getFullYear();
        day = new Date(y, Number(dt[2]) - 1, Number(dt[1]));
        if (!dt[3] && day.getTime() < d0.getTime()) day = new Date(y + 1, Number(dt[2]) - 1, Number(dt[1]));
      }
    }
  }

  // Uhrzeit: „um 9“, „um 9 Uhr“, „um 14:30“, „um 9.15 Uhr“, „um 7 Uhr abends“, „um halb 9“
  let hh: number | null = null;
  let mm = 0;
  const half = take(/\sum\s+halb\s+(\d{1,2})(\s+uhr)?\s/i);
  if (half) {
    hh = (Number(half[1]) + 23) % 24;
    mm = 30;
  } else {
    const t = take(/\sum\s+(\d{1,2})(?:[:.](\d{2}))?(\s*uhr)?\s/i);
    if (t) {
      hh = Number(t[1]);
      mm = t[2] ? Number(t[2]) : 0;
    }
  }
  const pm = take(/\s(abends|nachmittags|am abend|am nachmittag|nachts)\s/i);
  take(/\s(morgens|früh|am morgen|vormittags)\s/i);
  if (hh !== null && pm && hh < 12) hh += 12;
  if (hh !== null && (hh > 23 || mm > 59)) return null;

  if (!due) {
    if (hh === null && !day) return null; // keine Zeit erkennbar → KI fragen
    const base = day ?? d0;
    due = new Date(base);
    due.setHours(hh ?? 9, mm, 0, 0);
    // nur Uhrzeit genannt und schon vorbei → morgen
    if (!day && due.getTime() <= now.getTime()) due = new Date(due.getTime() + 86_400_000);
  }
  if (due.getTime() <= now.getTime() - 60_000) return null;

  // Worum geht es? „an den Zahnarzt“, „daran, dass …“, „dass …“, „, die Tabletten zu nehmen“
  let what = rest.replace(/\s+/g, ' ').trim().replace(/^(bitte|noch|nochmal|mal)\s+/i, '').replace(/^[,;:]\s*/, '');
  what = what.replace(/^(daran,?\s*dass|dass|an)\s+/i, '').replace(/\s+(zu\s+)?erinnern$/i, '').trim();
  if (!what || what.length < 2) return null;
  what = what.charAt(0).toUpperCase() + what.slice(1);
  return { text: what.slice(0, 200), wann: local(due), ...(repeat ? { wiederholen: repeat } : {}) };
}

/** Antwort mit Karte (der Block wird als Karte angezeigt und nicht vorgelesen) */
export function reminderCardReply(d: ReminderDraft): string {
  const action = { typ: 'erinnerung', text: d.text, wann: d.wann, ...(d.wiederholen ? { wiederholen: d.wiederholen } : {}) };
  return 'Ich habe die Erinnerung vorbereitet – sie ist noch nicht gespeichert. Bitte prüfe die Zeit und klicke auf „Erinnerung speichern“ (oder sag „Ja“).\n\n```jarvis-aktion\n' + JSON.stringify(action) + '\n```';
}

// ---------- Ehrlichkeits-Wächter ----------
const INTENT = /\b(erinner\w*|merk dir|vergiss nicht|vormerk\w*|notier\w*|trag\w* .*(ein|kalender)|termin\w* .*(eintragen|speichern|anlegen))\b/i;
const CLAIM = /\b(gespeichert|festgehalten|eingetragen|notiert|vorgemerkt|angelegt|hinterlegt|ich werde dich .*erinnern|ich erinnere dich)\b/i;

/** Behauptet die KI, etwas gespeichert zu haben, obwohl keine Karte (und damit nichts gespeichert) da ist? → Hinweis anhängen. */
export function honestyGuard(userText: string, reply: string): string {
  if (!INTENT.test(userText)) return reply;
  if (/```\s*jarvis-aktion/i.test(reply)) return reply;
  if (!CLAIM.test(reply)) return reply;
  return (
    reply.trimEnd() +
    '\n\n⚠ Achtung: Es wurde noch NICHTS gespeichert. Sag zum Beispiel „Erinnere mich morgen um 9 Uhr an den Zahnarzt“ – dann erscheint eine Karte zum Speichern.'
  );
}
