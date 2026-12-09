// Vertrags- und Kündigungsfristen aus E-Mails erkennen – LOKAL auf dem Laptop, ohne KI.
// Gmail sucht nur nach Stichwörtern (Vertrag, Kündigung, Frist …); gelesen und ausgewertet wird hier.
// Gespeichert wird nichts automatisch: Fundstellen erscheinen als Vorschlag, der Benutzer klickt „Als Frist speichern“.
import fs from 'node:fs';
import path from 'node:path';
import type { MailItem } from '../shared/types';
import { readJsonFile, writeJsonAtomic } from './safeWrite';

export type DeadlineKind = 'kündigung' | 'vertragsende' | 'zahlung' | 'widerspruch' | 'probeabo' | 'frist';

export interface DeadlineFinding {
  id: string;
  mailId: string;
  from: string;
  subject: string;
  kind: DeadlineKind;
  /** Zeitpunkt der Frist (Ortszeit, 09:00 wenn keine Uhrzeit) */
  due: number;
  /** Satz aus der Mail, in dem die Frist steht */
  sentence: string;
  status: 'neu' | 'gespeichert' | 'ignoriert';
  foundAt: number;
}

export const KIND_LABEL: Record<DeadlineKind, string> = {
  kündigung: 'Kündigungsfrist',
  vertragsende: 'Vertragsende / Verlängerung',
  zahlung: 'Zahlungsfrist',
  widerspruch: 'Widerspruchsfrist',
  probeabo: 'Probezeitraum endet',
  frist: 'Frist'
};

/** Gmail-Suche: nur Mails mit typischen Stichwörtern (die letzten 60 Tage) */
export const DEADLINE_QUERY =
  'newer_than:60d -in:sent -in:drafts (Vertrag OR Kündigung OR Kündigungsfrist OR kündbar OR Laufzeit OR Vertragsverlängerung OR Frist OR "zahlbar bis" OR fällig OR Mahnung OR Zahlungserinnerung OR Abonnement OR Abo OR Mitgliedschaft OR Probeabo OR Testphase OR Probezeitraum OR Widerspruch OR Rechtsbehelf)';

const MONTHS: Record<string, number> = {
  jan: 0, januar: 0, jänner: 0, feb: 1, februar: 1, mär: 2, märz: 2, maerz: 2, apr: 3, april: 3, mai: 4, jun: 5, juni: 5,
  jul: 6, juli: 6, aug: 7, august: 7, sep: 8, sept: 8, september: 8, okt: 9, oktober: 9, nov: 10, november: 10, dez: 11, dezember: 11
};

const KIND_RULES: [DeadlineKind, RegExp][] = [
  ['widerspruch', /widerspruch|rechtsbehelf|einspruch|klage erheben/i],
  ['kündigung', /kündig|kündbar|gekündigt/i],
  ['probeabo', /probe(abo|zeitraum|monat|phase)|test(phase|zeitraum|abo)|gratis(zeitraum|monat)|kostenlose[nr]? (zeitraum|monat|testphase)/i],
  ['vertragsende', /verlänger|vertragsende|laufzeit|endet (am|zum)|läuft .*aus|mindestvertragslaufzeit/i],
  ['zahlung', /zahlbar|überweis|fällig|zahlung|begleichen|betrag|mahnung|rechnung/i],
  ['frist', /frist|spätestens|bis (zum|spätestens)|einzureichen|nachreichen|vorzulegen/i]
];

/** Sätze (grob) – Abkürzungen wie „z. B.“ oder „Nr.“ und Datumsangaben bleiben zusammen */
export function sentences(text: string): string[] {
  return text
    .replace(/\r/g, '')
    .replace(/\n{2,}/g, '\n')
    // nicht nach „15.“ trennen (Datum wie „15. Februar“) und nicht nach Abkürzungen wie „z. B.“/„Nr.“
    .split(/(?<=[.!?])(?<!(?:^|[^\d])\d{1,2}\.)(?<!\b(?:z\. ?B|Nr|ca|bzw|ggf|inkl|zzgl|usw|Str|Tel)\.)\s+(?=[A-ZÄÖÜ])|\n/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length > 8 && s.length < 600);
}

const at9 = (y: number, m: number, d: number) => new Date(y, m, d, 9, 0, 0, 0).getTime();
const valid = (y: number, m: number, d: number) => {
  const t = new Date(y, m, d);
  return t.getFullYear() === y && t.getMonth() === m && t.getDate() === d;
};

/** Alle Datumsangaben in einem Satz → Zeitpunkte (ohne Jahr: nächstes Vorkommen nach dem Mail-Datum) */
export function datesIn(sentence: string, ref: number): number[] {
  const out: number[] = [];
  const refDate = new Date(ref);
  const yearFor = (m: number, d: number) => {
    let y = refDate.getFullYear();
    if (at9(y, m, d) < ref - 86_400_000) y++;
    return y;
  };
  const fixYear = (y: number) => (y < 100 ? 2000 + y : y);
  // 31.12.2026 · 31.12.26 · 31.12.
  for (const m of sentence.matchAll(/\b(\d{1,2})\.\s?(\d{1,2})\.(\s?(\d{4}|\d{2})(?!\d))?/g)) {
    const d = +m[1];
    const mo = +m[2] - 1;
    const y = m[4] ? fixYear(+m[4]) : yearFor(mo, d);
    if (valid(y, mo, d)) out.push(at9(y, mo, d));
  }
  // 15. Dezember 2026 · 15. Dez. 2026 · zum 1. Januar
  for (const m of sentence.matchAll(/\b(\d{1,2})\.\s?([A-Za-zÄÖÜäöü]{3,9})\.?(\s+(\d{4}))?/g)) {
    const mo = MONTHS[m[2].toLowerCase()];
    if (mo === undefined) continue;
    const d = +m[1];
    const y = m[4] ? +m[4] : yearFor(mo, d);
    if (valid(y, mo, d)) out.push(at9(y, mo, d));
  }
  // 2026-12-31
  for (const m of sentence.matchAll(/\b(20\d{2})-(\d{2})-(\d{2})\b/g)) {
    if (valid(+m[1], +m[2] - 1, +m[3])) out.push(at9(+m[1], +m[2] - 1, +m[3]));
  }
  // innerhalb von 14 Tagen / binnen zwei Wochen / innerhalb eines Monats (ab Mail-Datum)
  const NUM: Record<string, number> = { einer: 1, eines: 1, ein: 1, einem: 1, zwei: 2, drei: 3, vier: 4, sechs: 6, acht: 8, zehn: 10, vierzehn: 14 };
  for (const m of sentence.matchAll(/\b(?:innerhalb|binnen)\s+(?:von\s+)?(\d{1,3}|einer|eines|einem|ein|zwei|drei|vier|sechs|acht|zehn|vierzehn)\s+(tag|tagen|woche|wochen|monat|monaten|monats)\b/gi)) {
    const n = /^\d+$/.test(m[1]) ? +m[1] : NUM[m[1].toLowerCase()] ?? 0;
    if (!n) continue;
    const d = new Date(ref);
    const unit = m[2].toLowerCase();
    if (unit.startsWith('tag')) d.setDate(d.getDate() + n);
    else if (unit.startsWith('woche')) d.setDate(d.getDate() + 7 * n);
    else d.setMonth(d.getMonth() + n);
    d.setHours(9, 0, 0, 0);
    out.push(d.getTime());
  }
  return [...new Set(out)];
}

export function kindOf(sentence: string): DeadlineKind | null {
  for (const [k, re] of KIND_RULES) if (re.test(sentence)) return k;
  return null;
}

/** Fristen in einem Mail-Text. Nur Zukunft (ab heute) und höchstens 2 Jahre voraus. */
export function extractDeadlines(text: string, mailDate: number, now = Date.now()): { kind: DeadlineKind; due: number; sentence: string }[] {
  const found: { kind: DeadlineKind; due: number; sentence: string }[] = [];
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  for (const s of sentences(text)) {
    const kind = kindOf(s);
    if (!kind) continue;
    // Datum des Schreibens / Geburtsdaten / Rechnungsdaten in der Vergangenheit fallen weg
    for (const due of datesIn(s, mailDate)) {
      if (due < today.getTime() || due > now + 2 * 365 * 86_400_000) continue;
      if (found.some((f) => f.due === due && f.kind === kind)) continue;
      found.push({ kind, due, sentence: s.slice(0, 300) });
    }
  }
  return found.slice(0, 5);
}

interface Store {
  scanned: Record<string, number>;
  findings: DeadlineFinding[];
  lastScan?: number;
}

export class DeadlineScanner {
  private file: string;
  constructor(dir: string) {
    this.file = path.join(dir, 'deadlines.json');
  }

  private read(): Store {
    try {
      const s = readJsonFile(this.file);
      return { scanned: s.scanned ?? {}, findings: Array.isArray(s.findings) ? s.findings : [], lastScan: s.lastScan };
    } catch {
      return { scanned: {}, findings: [] };
    }
  }
  private write(s: Store) {
    writeJsonAtomic(this.file, s);
  }

  /** Offene Vorschläge (neu, Frist noch nicht vorbei) */
  pending(now = Date.now()) {
    return this.read()
      .findings.filter((f) => f.status === 'neu' && f.due >= now - 86_400_000)
      .sort((a, b) => a.due - b.due);
  }

  get(id: string) {
    return this.read().findings.find((f) => f.id === id);
  }

  setStatus(id: string, status: DeadlineFinding['status']) {
    const s = this.read();
    const f = s.findings.find((x) => x.id === id);
    if (f) f.status = status;
    this.write(s);
  }

  get lastScan() {
    return this.read().lastScan ?? 0;
  }

  /**
   * Mails durchsuchen. list = Gmail-Suche, read = Mailtext holen. Jede Mail wird nur einmal gelesen.
   * Gibt die NEU gefundenen Fristen zurück.
   */
  async scan(
    list: () => Promise<MailItem[]>,
    read: (id: string) => Promise<string>,
    now = Date.now(),
    maxRead = 25
  ): Promise<DeadlineFinding[]> {
    const s = this.read();
    const mails = await list();
    const fresh: DeadlineFinding[] = [];
    let reads = 0;
    for (const m of mails) {
      if (s.scanned[m.id] || reads >= maxRead) continue;
      reads++;
      let text = '';
      try {
        text = `${m.subject}\n${await read(m.id)}`;
      } catch {
        continue; // beim nächsten Mal erneut versuchen
      }
      s.scanned[m.id] = now;
      for (const d of extractDeadlines(text, m.date || now, now)) {
        if (s.findings.some((f) => f.mailId === m.id && f.due === d.due && f.kind === d.kind)) continue;
        const f: DeadlineFinding = {
          id: Math.random().toString(36).slice(2) + now.toString(36),
          mailId: m.id,
          from: m.from,
          subject: m.subject,
          ...d,
          status: 'neu',
          foundAt: now
        };
        s.findings.push(f);
        fresh.push(f);
      }
    }
    // Speicher klein halten: alte Einträge (Frist > 30 Tage vorbei) und alte „gelesen“-Marken entfernen
    s.findings = s.findings.filter((f) => f.due > now - 30 * 86_400_000);
    for (const [id, t] of Object.entries(s.scanned)) if (t < now - 90 * 86_400_000) delete s.scanned[id];
    s.lastScan = now;
    this.write(s);
    return fresh;
  }
}

/** Kurztext für Antwort/Benachrichtigung */
export function findingText(f: Pick<DeadlineFinding, 'kind' | 'due' | 'from' | 'subject'>) {
  const d = new Date(f.due).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' });
  return `${KIND_LABEL[f.kind]} bis ${d} – ${f.from}: „${f.subject}“`;
}

const SCAN_Q = /\b(prüf\w*|durchsuch\w*|such\w*|scan\w*|check\w*)\b.*\b(mails?|e-mails?|postfach|posteingang)\b.*\b(fristen?|verträge?|kündigung\w*|deadlines?)\b|\b(fristen?|verträge?|kündigungsfristen?)\b.*\b(in|aus) (meinen|den) (e-)?mails\b/i;
export const isDeadlineScanRequest = (t: string) => SCAN_Q.test(t);
