// 0.99 (Phase 4, Punkt 13): Live-Sehen – reine Logik (testbar).
// Die Kamera nimmt periodisch ein Bild und schickt es an das Vision-Modell (bestehende camera:ask-Route).
// Hier: Funde klassifizieren (wichtig/normal), Ablaufdaten erkennen, Anti-Nerv-Drosselung.
// Regeln: keine Bildspeicherung, Ansage nur bei „wichtig“ oder auf Frage.

/** Abstand zwischen zwei Live-Sehen-Bildern (ms) */
export const LIVE_SEE_INTERVAL_MS = 12_000;
/** Mindestens so lange zwischen zwei Ansagen (Anti-Nerv) */
export const LIVE_SEE_ANNOUNCE_GAP_MS = 60_000;

export interface ExpiryFinding {
  /** Gefundener Text, z. B. „12.03.2026“ */
  raw: string;
  /** Datum als ISO-Tag (JJJJ-MM-TT) */
  date: string;
  expired: boolean;
  /** Tage bis zum Ablauf (negativ = abgelaufen) */
  daysLeft: number;
}

const MONTHS: Record<string, number> = {
  januar: 1, jan: 1, februar: 2, feb: 2, märz: 3, maerz: 3, mrz: 3, april: 4, apr: 4, mai: 5, juni: 6, jun: 6,
  juli: 7, jul: 7, august: 8, aug: 8, september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, dezember: 12, dez: 12
};

const pad = (n: number) => String(n).padStart(2, '0');
const dayMs = 86_400_000;

function toFinding(y: number, m: number, d: number, raw: string, now: Date): ExpiryFinding | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysLeft = Math.round((date.getTime() - today.getTime()) / dayMs);
  return { raw, date: `${y}-${pad(m)}-${pad(d)}`, expired: daysLeft < 0, daysLeft };
}

/** Ablaufdaten aus Text erkennen: 12.03.2026 · 12.3.26 · 03/2026 (Monatsende) · „MHD 12. März 2026“ */
export function findExpiryDates(text: string, now = new Date()): ExpiryFinding[] {
  if (typeof text !== 'string' || !text) return [];
  const out: ExpiryFinding[] = [];
  const seen = new Set<string>();
  const push = (f: ExpiryFinding | null) => {
    if (f && !seen.has(f.date + '|' + f.raw)) {
      seen.add(f.date + '|' + f.raw);
      out.push(f);
    }
  };
  // TT.MM.JJJJ oder TT.MM.JJ
  for (const m of text.matchAll(/\b(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})\b/g)) {
    const y = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
    push(toFinding(y, Number(m[2]), Number(m[1]), m[0], now));
  }
  // TT. Monat JJJJ
  for (const m of text.matchAll(/\b(\d{1,2})\.\s*(januar|februar|märz|maerz|april|mai|juni|juli|august|september|oktober|november|dezember|jan|feb|mrz|apr|jun|jul|aug|sep|sept|okt|nov|dez)\.?\s+(\d{4})\b/gi)) {
    push(toFinding(Number(m[3]), MONTHS[m[2].toLowerCase()], Number(m[1]), m[0], now));
  }
  // MM/JJJJ → Monatsende (Mindesthaltbarkeit bis Ende des Monats)
  for (const m of text.matchAll(/\b(0?[1-9]|1[0-2])\s*\/\s*(20\d{2})\b/g)) {
    const y = Number(m[2]);
    const mo = Number(m[1]);
    const last = new Date(y, mo, 0).getDate();
    push(toFinding(y, mo, last, m[0], now));
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export type FindingLevel = 'wichtig' | 'normal';
export interface ClassifiedFinding {
  level: FindingLevel;
  /** Deutscher Ansage-Text bei „wichtig“ */
  alertText?: string;
  expiries: ExpiryFinding[];
}

const WARNING_WORDS = /warnung|achtung|gefahr|giftig|nicht verwenden|rückruf|abgelaufen|verfallen|defekt|beschädigt|feuer|rauch|notausgang|verboten/i;

/** Fund aus der Bild-Beschreibung klassifizieren: abgelaufenes Datum / Warnhinweis = wichtig */
export function classifyFinding(text: string, now = new Date()): ClassifiedFinding {
  const expiries = findExpiryDates(text, now);
  const expired = expiries.filter((e) => e.expired);
  if (expired.length) {
    const e = expired[0];
    const d = new Date(e.date + 'T00:00:00');
    return {
      level: 'wichtig',
      alertText: `Achtung: Ein Datum ist abgelaufen – ${d.toLocaleDateString('de-DE')} (vor ${Math.abs(e.daysLeft)} Tag${Math.abs(e.daysLeft) === 1 ? '' : 'en'}). Bitte prüfe das Produkt, bevor du es benutzt.`,
      expiries
    };
  }
  const soon = expiries.filter((e) => e.daysLeft <= 3);
  if (soon.length) {
    const e = soon[0];
    return {
      level: 'wichtig',
      alertText: `Hinweis: Ein Ablaufdatum steht kurz bevor – ${new Date(e.date + 'T00:00:00').toLocaleDateString('de-DE')} (in ${e.daysLeft} Tag${e.daysLeft === 1 ? '' : 'en'}).`,
      expiries
    };
  }
  if (WARNING_WORDS.test(text)) return { level: 'wichtig', alertText: 'Achtung: Ich sehe einen Warnhinweis. ' + text.trim().slice(0, 200), expiries };
  return { level: 'normal', expiries };
}

/**
 * Anti-Nerv-Regel: Ansage nur bei „wichtig“, höchstens alle 60 s und nicht zweimal derselbe Fund.
 * prevText = letzter angesagter Fund (Kurzform), lastAt = Zeitpunkt der letzten Ansage.
 */
export function shouldAnnounce(f: ClassifiedFinding, prevAlertText: string, lastAnnounceAt: number, nowMs: number): boolean {
  if (f.level !== 'wichtig' || !f.alertText) return false;
  if (f.alertText === prevAlertText) return false;
  return nowMs - lastAnnounceAt >= LIVE_SEE_ANNOUNCE_GAP_MS;
}

/** Unsichtbare Anleitung für das Vision-Modell im Live-Sehen-Modus */
export function liveSeePrompt(): string {
  return (
    'Beschreibe kurz und sachlich, was auf dem Bild zu sehen ist: Gegenstände, lesbare Texte, Schilder und Etiketten. ' +
    'Lies Daten (z. B. Mindesthaltbarkeitsdatum, Verfallsdatum) genau ab und nenne sie. ' +
    'Personen beschreibst oder erkennst du NICHT – sag höchstens „dort sind Menschen“. Erfinde nichts; wenn du dir unsicher bist, sag es. ' +
    'Antworte auf Deutsch in zwei bis drei kurzen Sätzen. Siehst du nichts Neues oder nur eine leere Fläche, antworte mit: NICHTS NEUES.'
  );
}

/** „Live-Sehen an/aus“, „Live sehen starten“ */
export function parseLiveSeeCommand(text: string): boolean | null {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t || t.length > 60) return null;
  if (/^(live[ -]?sehen|live[ -]?kamera|kamera live)( (an|starten|einschalten|aktivieren))?$/.test(t)) return true;
  if (/^(live[ -]?sehen|live[ -]?kamera)( (aus|stoppen|ausschalten|beenden))$/.test(t)) return false;
  return null;
}
