/**
 * Agenten-Supervisor (Phase 8, v1.3.0) für Habibi Jarvis.
 * Prüft die Ergebnisse eines Agenten-Team-Laufs ehrlich nach: Sind alle
 * Ausgaben da? Haben Recherche-Schritte Quellen? Widersprechen sich zwei
 * Agenten? Ehrlichkeits-Regel: Der Supervisor ist eine einfache Prüfung
 * mit Heuristiken – er beschriftet seine Funde als solche und vergibt
 * „geprüft“ nur, wenn wirklich nichts aufgefallen ist. Er erfindet
 * keine Sicherheit, die er nicht hat. Reine Logik ohne Framework-Importe.
 */

export interface AgentStepResult {
  agentId: string;
  title: string;
  output: string;
  /** Quellen (Labels/URLs), falls der Schritt welche liefert. */
  sources?: string[];
  /** Wurde das Ergebnis bereits anderweitig verifiziert? */
  verified?: boolean;
  /** Dauer des Schritts in Millisekunden, falls gemessen. */
  durationMs?: number;
  /** Fehlermeldung, falls der Schritt fehlgeschlagen ist. */
  error?: string;
}

export interface SupervisorReview {
  verdict: 'geprüft' | 'unsicher';
  /** Ehrliche deutsche Fundliste – leer heißt: nichts aufgefallen. */
  issues: string[];
  /** ISO-Zeitpunkt der Prüfung. */
  checkedAt: string;
  /** Anzahl der geprüften Schritte. */
  checkedSteps: number;
}

export interface RunOutcome {
  durationMs: number;
  errorCount: number;
  /** Anzahl der Schritte/Ergebnisse im Lauf. */
  resultCount?: number;
  /** Wie viele Ergebnisse als verifiziert markiert waren. */
  verifiedCount?: number;
}

export interface SoloTeamComparison {
  winner: 'solo' | 'team' | 'unentschieden';
  /** Ehrliche deutsche Begründung – nennt die gemessenen Zahlen. */
  reason: string;
  solo: RunOutcome;
  team: RunOutcome;
  /** Team-Dauer minus Solo-Dauer in ms (positiv = Team langsamer). */
  durationDeltaMs: number;
  /** Team-Fehler minus Solo-Fehler (positiv = Team mehr Fehler). */
  errorDelta: number;
}

/** Agenten-IDs, deren Schritte Quellen liefern müssen. */
const RESEARCH_AGENTS = new Set(['recherche', 'research']);

/** Ausgaben unter dieser Länge gelten als auffällig kurz. */
const MIN_OUTPUT_CHARS = 10;

function isResearchStep(r: AgentStepResult): boolean {
  if (RESEARCH_AGENTS.has(r.agentId.toLowerCase())) return true;
  const title = r.title.toLowerCase();
  return (
    title.includes('recherche') ||
    title.includes('quellen') ||
    title.includes('suche im web') ||
    title.includes('web-suche') ||
    title.includes('websuche')
  );
}

function stepLabel(r: AgentStepResult): string {
  return `„${r.title}“ (${r.agentId})`;
}

// ---------------------------------------------------------------------------
// Widerspruchs-Heuristik (ehrlich als Heuristik beschriftet)
// ---------------------------------------------------------------------------

const AFFIRM_PATTERNS = [
  /\bja\b/,
  /\bstimmt\b/,
  /\brichtig\b/,
  /\bist möglich\b/,
  /\bgeht\b/,
  /\bfunktioniert\b/,
  /\bempfehlenswert\b/,
  /\bsinnvoll\b/,
];

const NEGATE_PATTERNS = [
  /\bnein\b/,
  /\bstimmt nicht\b/,
  /\bfalsch\b/,
  /\bnicht möglich\b/,
  /\bgeht nicht\b/,
  /\bfunktioniert nicht\b/,
  /\bnicht empfehlenswert\b/,
  /\bnicht sinnvoll\b/,
  /\bkeinesfalls\b/,
];

const STOPWORDS = new Set([
  'aber', 'alle', 'also', 'auch', 'beim', 'dabei', 'dass', 'demn', 'denn',
  'dies', 'diese', 'dieser', 'diesen', 'doch', 'eine', 'einem', 'einen',
  'einer', 'eines', 'haben', 'hast', 'hier', 'ich', 'ihre', 'im', 'in',
  'ist', 'kann', 'kannst', 'man', 'mit', 'nach', 'nicht', 'noch', 'nur',
  'oder', 'sich', 'sie', 'sind', 'soll', 'über', 'und', 'uns', 'von',
  'war', 'was', 'weil', 'wenn', 'wer', 'wie', 'wird', 'wir', 'zu', 'zum',
  'zur', 'am', 'an', 'auf', 'aus', 'bei', 'da', 'das', 'der', 'die',
  'du', 'ein', 'er', 'es', 'für', 'hat', 'mein', 'meine', 'sehr', 'so',
]);

function stance(text: string): 'affirm' | 'negate' | 'neutral' {
  let t = text.toLowerCase();
  const negates = NEGATE_PATTERNS.some((p) => p.test(t));
  // Negierte Wendungen entfernen, damit „funktioniert nicht“ nicht
  // versehentlich auch als Bejahung („funktioniert“) zählt.
  for (const p of NEGATE_PATTERNS) t = t.replace(new RegExp(p.source, 'g'), ' ');
  const affirms = AFFIRM_PATTERNS.some((p) => p.test(t));
  if (affirms && !negates) return 'affirm';
  if (negates && !affirms) return 'negate';
  return 'neutral';
}

/** Inhaltstragende Wörter (≥5 Buchstaben, keine Stoppwörter) eines Textes. */
function topicWords(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^a-zäöüß0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 5 && !STOPWORDS.has(w));
  return new Set(words);
}

/**
 * Findet mögliche Widersprüche zwischen zwei Ergebnissen.
 * HEURISTIK, kein Beweis: Zwei Schritte widersprechen sich vermutlich,
 * wenn sie mindestens zwei Inhaltsthemen teilen und der eine bejaht,
 * was der andere verneint (Ja/Nein-Aussagen). Das Ergebnis ist ein
 * Hinweis zum Selbstprüfen, keine Tatsachenfeststellung.
 */
function findContradictions(results: AgentStepResult[]): string[] {
  const issues: string[] = [];
  const usable = results.filter((r) => r.output.trim().length >= MIN_OUTPUT_CHARS);
  for (let i = 0; i < usable.length; i++) {
    for (let j = i + 1; j < usable.length; j++) {
      const a = usable[i]!;
      const b = usable[j]!;
      const stanceA = stance(a.output);
      const stanceB = stance(b.output);
      const opposed =
        (stanceA === 'affirm' && stanceB === 'negate') ||
        (stanceA === 'negate' && stanceB === 'affirm');
      if (!opposed) continue;
      const wordsA = topicWords(a.output);
      const shared = [...topicWords(b.output)].filter((w) => wordsA.has(w));
      if (shared.length < 2) continue;
      issues.push(
        `Möglicher Widerspruch (Heuristik, bitte selbst prüfen): ${stepLabel(a)} und ${stepLabel(b)} sagen zum selben Thema (${shared.slice(0, 3).join(', ')}) Gegenteiliges.`,
      );
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Hauptprüfung
// ---------------------------------------------------------------------------

/**
 * Prüft einen kompletten Agenten-Lauf:
 * - Fehlgeschlagene Schritte (error gesetzt) sind ein Fund.
 * - Leere oder auffällig kurze Ausgaben sind ein Fund.
 * - Recherche-Schritte ohne Quellen sind ein Fund.
 * - Als unverifiziert markierte Ergebnisse sind ein Fund.
 * - Mögliche Ja/Nein-Widersprüche (Heuristik) sind ein Fund.
 * Nur wenn gar nichts auffällt, ist das Urteil „geprüft“ – sonst
 * ehrlich „unsicher“. Ein leerer Lauf ist nie „geprüft“.
 */
export function reviewAgentRun(
  results: AgentStepResult[],
  options?: { now?: Date },
): SupervisorReview {
  const checkedAt = (options?.now ?? new Date()).toISOString();
  const issues: string[] = [];

  if (results.length === 0) {
    issues.push('Keine Ergebnisse zum Prüfen – der Lauf hat nichts geliefert.');
    return { verdict: 'unsicher', issues, checkedAt, checkedSteps: 0 };
  }

  for (const r of results) {
    if (r.error) {
      issues.push(`${stepLabel(r)} ist fehlgeschlagen: ${r.error}`);
      continue;
    }
    const output = r.output.trim();
    if (output.length === 0) {
      issues.push(`${stepLabel(r)} hat eine leere Ausgabe geliefert.`);
      continue;
    }
    if (output.length < MIN_OUTPUT_CHARS) {
      issues.push(
        `${stepLabel(r)} hat eine auffällig kurze Ausgabe („${output}“) – Vollständigkeit unsicher.`,
      );
    }
    if (isResearchStep(r)) {
      const sources = (r.sources ?? []).filter((s) => s.trim().length > 0);
      if (sources.length === 0) {
        issues.push(`${stepLabel(r)} ist ein Recherche-Schritt, nennt aber keine Quellen.`);
      }
    }
    if (r.verified === false) {
      issues.push(`${stepLabel(r)} ist als nicht verifiziert markiert.`);
    }
  }

  issues.push(...findContradictions(results));

  return {
    verdict: issues.length === 0 ? 'geprüft' : 'unsicher',
    issues,
    checkedAt,
    checkedSteps: results.length,
  };
}

/**
 * Vergleicht einen Solo-Lauf (ein Agent) ehrlich mit einem Team-Lauf.
 * Bewertungsregel (offen gelegt): Weniger Fehler schlägt Schnelligkeit –
 * ein schneller Lauf mit Fehlern gewinnt nicht gegen einen langsameren
 * fehlerfreien. Bei gleicher Fehlerzahl entscheidet die Dauer, aber nur
 * bei einem klaren Unterschied (mindestens 10 % und 100 ms); sonst
 * ehrlich „unentschieden“ statt Scheingenauigkeit.
 */
export function compareSoloVsTeam(
  solo: RunOutcome,
  team: RunOutcome,
): SoloTeamComparison {
  const durationDeltaMs = team.durationMs - solo.durationMs;
  const errorDelta = team.errorCount - solo.errorCount;

  let winner: SoloTeamComparison['winner'];
  let reason: string;

  if (errorDelta !== 0) {
    winner = errorDelta > 0 ? 'solo' : 'team';
    const winnerName = winner === 'solo' ? 'Solo-Lauf' : 'Team-Lauf';
    const loserName = winner === 'solo' ? 'Team-Lauf' : 'Solo-Lauf';
    const winnerErrors = winner === 'solo' ? solo.errorCount : team.errorCount;
    const loserErrors = winner === 'solo' ? team.errorCount : solo.errorCount;
    reason =
      `Der ${winnerName} gewinnt: ${winnerErrors} Fehler gegenüber ${loserErrors} Fehlern beim ${loserName}. ` +
      `Dauer: Solo ${solo.durationMs} ms, Team ${team.durationMs} ms. ` +
      'Weniger Fehler zählt bei mir mehr als Schnelligkeit.';
  } else {
    const faster = Math.min(solo.durationMs, team.durationMs);
    const slower = Math.max(solo.durationMs, team.durationMs);
    const clearDifference = slower - faster >= 100 && slower >= faster * 1.1;
    if (clearDifference) {
      winner = solo.durationMs < team.durationMs ? 'solo' : 'team';
      const winnerName = winner === 'solo' ? 'Solo-Lauf' : 'Team-Lauf';
      reason =
        `Beide Läufe haben ${solo.errorCount} Fehler. Der ${winnerName} gewinnt durch die klar kürzere Dauer ` +
        `(Solo ${solo.durationMs} ms, Team ${team.durationMs} ms).`;
    } else {
      winner = 'unentschieden';
      reason =
        `Beide Läufe haben ${solo.errorCount} Fehler und liegen zeitlich nah beieinander ` +
        `(Solo ${solo.durationMs} ms, Team ${team.durationMs} ms) – ehrlich unentschieden, kein klarer Sieger.`;
    }
  }

  const verifiedNote = (label: string, o: RunOutcome): string =>
    o.verifiedCount !== undefined && o.resultCount !== undefined
      ? ` ${label}: ${o.verifiedCount} von ${o.resultCount} Ergebnissen verifiziert.`
      : '';
  reason += verifiedNote('Solo', solo) + verifiedNote('Team', team);

  return { winner, reason, solo, team, durationDeltaMs, errorDelta };
}

/** Deutscher Klartext zu einem Supervisor-Urteil. */
export function supervisorSummary(review: SupervisorReview): string {
  if (review.checkedSteps === 0) {
    return 'Supervisor: Es gab keine Ergebnisse zu prüfen – der Lauf ist leer, das Ergebnis ist unsicher.';
  }
  if (review.verdict === 'geprüft') {
    return (
      `Supervisor: Geprüft – alle ${review.checkedSteps} Schritte haben Ausgaben geliefert, ` +
      'Recherche-Schritte nennen Quellen und es sind keine Widersprüche aufgefallen. ' +
      'Die Widerspruchsprüfung ist eine Heuristik, keine Garantie.'
    );
  }
  const list = review.issues.map((i) => `• ${i}`).join('\n');
  return (
    `Supervisor: Unsicher – ${review.issues.length} Punkt(e) sind aufgefallen ` +
    `(geprüft: ${review.checkedSteps} Schritte). Bitte vor dem Weiterverwenden ansehen:\n${list}`
  );
}
