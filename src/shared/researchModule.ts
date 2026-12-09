/**
 * Recherche-Modul „Augen für Jarvis“ (Phase 6, Paket 7).
 * Quellen: YouTube-Transkripte, RSS, GitHub, Web – über injizierbare
 * FetchFns. Ehrlichkeits-Regeln: jede Aussage braucht eine Quelle,
 * sonst „Lead, keine Tatsache“. Versand ist standardmäßig gesperrt
 * (sendLocked: true) – Kooperations-Recherche erzeugt nur Entwürfe.
 * Blocklist: keine Personen-OSINT, keine Instagram-Automatisierung,
 * keine Kalt-E-Mails.
 */

export type SourceType = 'youtube' | 'rss' | 'github' | 'web';

export interface ResearchSource {
  type: SourceType;
  title: string;
  url: string;
  /** ISO-Datum oder null (unbekannt wird ehrlich so ausgewiesen). */
  publishedAt: string | null;
  text: string;
}

/** Injizierbare Quellen-Abrufe (in der App: Agent-Reach-Wege / eigene Fetches). */
export interface SourceFetchers {
  youtube?: (query: string) => Promise<ResearchSource[]>;
  rss?: (query: string) => Promise<ResearchSource[]>;
  github?: (query: string) => Promise<ResearchSource[]>;
  web?: (query: string) => Promise<ResearchSource[]>;
}

export class RateLimitError extends Error {
  constructor(public retryAfterSec: number | null) {
    super('Rate-Limit erreicht');
    this.name = 'RateLimitError';
  }
}

// ---------------------------------------------------------------------------
// Blocklist
// ---------------------------------------------------------------------------

export interface BlocklistResult {
  blocked: boolean;
  reason: string | null;
}

const BLOCKED_PATTERNS: { pattern: RegExp; reason: string }[] = [
  { pattern: /\b(osint|personen.?suche|adresse von|telefonnummer von|doxx|sherlock)\b/i, reason: 'Personen-OSINT ist gesperrt (Privatsphäre). Ich recherchiere Themen und Firmen, keine Privatpersonen.' },
  { pattern: /instagram/i, reason: 'Instagram wird nicht automatisiert gelesen (AGB-Schutz für deinen Account). Bitte Inhalte manuell teilen oder andere Quellen nutzen.' },
  { pattern: /\b(kalt.?e-?mail|cold.?email|massen.?mail|spam)\b/i, reason: 'Kalt-E-Mails sind gesperrt (UWG § 7, Abmahngefahr). Erlaubt: Recherche + Entwurf, Versand nur an bekannte Kontakte mit deiner Freigabe.' },
  { pattern: /\b(passwort|password|login.?daten|zugangsdaten)\b/i, reason: 'Zugangsdaten-Recherche ist gesperrt.' },
];

export function checkBlocklist(query: string): BlocklistResult {
  for (const b of BLOCKED_PATTERNS) {
    if (b.pattern.test(query)) return { blocked: true, reason: b.reason };
  }
  return { blocked: false, reason: null };
}

// ---------------------------------------------------------------------------
// 30-Tage-Trend-Filter
// ---------------------------------------------------------------------------

export function filterLast30Days(sources: ResearchSource[], now: Date): { recent: ResearchSource[]; undated: ResearchSource[]; old: ResearchSource[] } {
  const cutoff = now.getTime() - 30 * 24 * 60 * 60 * 1000;
  const recent: ResearchSource[] = [];
  const undated: ResearchSource[] = [];
  const old: ResearchSource[] = [];
  for (const s of sources) {
    if (!s.publishedAt) undated.push(s);
    else if (new Date(s.publishedAt).getTime() >= cutoff) recent.push(s);
    else old.push(s);
  }
  return { recent, undated, old };
}

// ---------------------------------------------------------------------------
// Bericht-Bau mit Quellen-Pflicht
// ---------------------------------------------------------------------------

export interface ReportClaim {
  text: string;
  source: ResearchSource | null;
}

export interface ResearchReport {
  topic: string;
  claims: (ReportClaim & { label: 'Tatsache (mit Quelle)' | 'Lead, keine Tatsache' })[];
  sources: ResearchSource[];
  markdown: string;
  sendLocked: true;
  message: string;
}

/**
 * Baut einen Bericht. Aussagen ohne Quelle werden ehrlich als
 * „Lead, keine Tatsache“ markiert – niemals als Fakt ausgegeben.
 */
export function buildReport(topic: string, claims: ReportClaim[], sources: ResearchSource[]): ResearchReport {
  const labeled = claims.map((c) => ({ ...c, label: c.source ? ('Tatsache (mit Quelle)' as const) : ('Lead, keine Tatsache' as const) }));
  const lines: string[] = [`# Recherche: ${topic}`, ''];
  for (const c of labeled) {
    lines.push(c.source ? `- ${c.text} ([${c.source.title}](${c.source.url}))` : `- ${c.text} — ⚠ Lead, keine Tatsache (keine Quelle)`);
  }
  lines.push('', '## Quellen');
  if (sources.length === 0) lines.push('- Keine Quellen gefunden – dieser Bericht enthält nur Leads.');
  for (const s of sources) lines.push(`- [${s.type}] ${s.title} – ${s.url}${s.publishedAt ? ` (${s.publishedAt.slice(0, 10)})` : ' (Datum unbekannt)'}`);
  const facts = labeled.filter((c) => c.label.startsWith('Tatsache')).length;
  return { topic, claims: labeled, sources, markdown: lines.join('\n'), sendLocked: true, message: `Bericht fertig: ${facts} Aussagen mit Quelle, ${labeled.length - facts} Leads ohne Quelle (ehrlich markiert). Versand ist gesperrt – nichts geht ohne deine Freigabe raus.` };
}

// ---------------------------------------------------------------------------
// Recherche-Ablauf
// ---------------------------------------------------------------------------

export interface ResearchResult {
  ok: boolean;
  report: ResearchReport | null;
  message: string;
  rateLimited: boolean;
}

export async function runResearch(query: string, fetchers: SourceFetchers, opts: { now?: Date; onlyLast30Days?: boolean } = {}): Promise<ResearchResult> {
  const block = checkBlocklist(query);
  if (block.blocked) return { ok: false, report: null, rateLimited: false, message: `Recherche abgelehnt: ${block.reason}` };
  if (!query.trim()) return { ok: false, report: null, rateLimited: false, message: 'Bitte ein Thema angeben.' };
  const now = opts.now ?? new Date();
  const sources: ResearchSource[] = [];
  const errors: string[] = [];
  let rateLimited = false;
  const runs: [SourceType, ((q: string) => Promise<ResearchSource[]>) | undefined][] = [
    ['youtube', fetchers.youtube], ['rss', fetchers.rss], ['github', fetchers.github], ['web', fetchers.web],
  ];
  for (const [type, fn] of runs) {
    if (!fn) continue;
    try {
      sources.push(...(await fn(query)));
    } catch (err) {
      if (err instanceof RateLimitError) {
        rateLimited = true;
        errors.push(`${type}: Rate-Limit erreicht${err.retryAfterSec ? ` – bitte ${err.retryAfterSec} s warten` : ''}. Ich umgehe Limits nicht.`);
      } else {
        errors.push(`${type}: Abruf fehlgeschlagen.`);
      }
    }
  }
  const used = opts.onlyLast30Days ? filterLast30Days(sources, now).recent : sources;
  const claims: ReportClaim[] = used.map((s) => ({ text: firstSentence(s.text), source: s }));
  const report = buildReport(query, claims, used);
  return { ok: true, report, rateLimited, message: `${report.message}${errors.length ? ` Hinweise: ${errors.join(' ')}` : ''}${opts.onlyLast30Days ? ` 30-Tage-Filter aktiv: ${used.length} von ${sources.length} Quellen sind aktuell.` : ''}` };
}

function firstSentence(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim();
  const m = t.split(/(?<=[.!?])\s+/)[0] ?? t;
  return m.slice(0, 240);
}

// ---------------------------------------------------------------------------
// Kooperations-Recherche (nur Entwürfe, Versand gesperrt)
// ---------------------------------------------------------------------------

export interface CooperationDraft {
  target: string;
  reason: string;
  draftText: string;
  sources: ResearchSource[];
  /** Standard true – erst nach ausdrücklicher Freigabe darf ein Entwurf gesendet werden. */
  sendLocked: boolean;
  message: string;
}

export function makeCooperationDraft(target: string, sources: ResearchSource[]): CooperationDraft {
  const block = checkBlocklist(target);
  const usable = sources.filter((s) => s.text.trim());
  return {
    target,
    reason: usable.length ? `Recherchierte Anknüpfungspunkte aus ${usable.length} Quellen.` : 'Keine Quellen gefunden – Entwurf ist nur ein Platzhalter, keine Fakten.',
    draftText: `Hallo ${target}-Team,\n\nich baue meinen eigenen KI-Assistenten (Habibi Jarvis) und dokumentiere den Weg öffentlich. ${usable.length ? `Mir ist aufgefallen: ${firstSentence(usable[0]!.text)}` : ''} Hätten Sie Interesse an einer Kooperation?\n\nViele Grüße\nAlex`,
    sources: usable,
    sendLocked: true,
    message: block.blocked ? `Ziel ist blockiert: ${block.reason}` : 'Entwurf erstellt. Versand ist gesperrt (sendLocked) – du prüfst den Text und gibst den Versand an einen bekannten Kontakt ausdrücklich frei. Kalt-E-Mails an Fremde bleiben gesperrt.',
  };
}

/** Entsperrt den Versand nur mit ausdrücklicher Freigabe UND bekanntem Kontakt. */
export function unlockSend(draft: CooperationDraft, opts: { userApproved: boolean; knownContact: boolean }): { ok: boolean; draft: CooperationDraft; message: string } {
  if (!opts.userApproved) return { ok: false, draft, message: 'Versand bleibt gesperrt: keine Freigabe.' };
  if (!opts.knownContact) return { ok: false, draft, message: 'Versand bleibt gesperrt: Kalt-E-Mails an Fremde sind nicht erlaubt (UWG). Nur bekannte Kontakte.' };
  return { ok: true, draft: { ...draft, sendLocked: false }, message: 'Versand entsperrt für diesen bekannten Kontakt. Der genaue Text wird vor dem Senden noch einmal gezeigt.' };
}
