/**
 * Prompt-Verbesserer (Phase 8, v1.3.0) für Habibi Jarvis.
 *
 * Macht aus einer vagen Anfrage („hilf mir beim Lernen") einen präzisen
 * Prompt mit Rolle, Kontext, Ziel, Grenzen und Format – lokal und ohne
 * KI-Aufruf, nur mit ehrlichen Textregeln. Die Struktur-Varianten
 * Scaffold, OODA und Ghost kommen aus den vorhandenen Prompt-Vorlagen
 * (Phase 5, promptTemplates.ts):
 * - Scaffold: Schritt-für-Schritt-Gerüst mit kleinem ersten Schritt.
 * - OODA: Beobachten – Einordnen – Entscheiden – Handeln.
 * - Ghost: unsichtbarer Helfer, der nur das fertige Ergebnis liefert.
 *
 * Ehrlich: Der verbesserte Prompt wird NICHT automatisch ausgeführt.
 * Jedes Ergebnis trägt `requiresApproval: true` – ausgeführt wird nur
 * nach Alexs Klick auf der Freigabe-Karte. Reine Logik ohne
 * Framework-Importe.
 */

// ---------------------------------------------------------------------------
// Typen
// ---------------------------------------------------------------------------

export type PromptTemplateKind = 'scaffold' | 'ooda' | 'ghost' | 'frei';

export interface PromptParts {
  /** Rolle, die das Modell einnehmen soll (z. B. „Pflege-Lernhelfer"). */
  role: string;
  /** Ausgangslage / Kontext aus der Anfrage. */
  context: string;
  /** Das Ziel als ein klarer Satz. */
  goal: string;
  /** Ehrliche Grenzen, z. B. „keine erfundenen Fakten". */
  constraints: string[];
  /** Gewünschtes Antwort-Format (Liste, Tabelle, kurze Abschnitte …). */
  format: string;
}

export interface ImprovedPrompt {
  /** Die ursprüngliche Anfrage, unverändert. */
  original: string;
  /** Der verbesserte, präzise Prompt als ein Text. */
  improved: string;
  parts: PromptParts;
  template: PromptTemplateKind;
  /** Ehrliche Liste: was gegenüber der Anfrage ergänzt wurde. */
  changes: string[];
  /** Immer true: erst nach Freigabe ausführen, nie automatisch. */
  requiresApproval: true;
}

export interface ImproveOptions {
  template?: PromptTemplateKind;
  /** Zusätzlicher Kontext, den Alex selbst angibt. */
  contextHint?: string;
  /** Ziel, das Alex selbst angibt (überschreibt die Ableitung). */
  goalHint?: string;
}

export interface VagueResult {
  vague: boolean;
  /** Deutsche Gründe, warum die Anfrage vage ist (leer = nicht vage). */
  reasons: string[];
}

export interface PromptQualityScore {
  /** Gesamtpunkte 0..100. */
  total: number;
  /** Teilpunkte 0..25: Ziel klar erkennbar. */
  goal: number;
  /** Teilpunkte 0..25: Kontext / Ausgangslage vorhanden. */
  context: number;
  /** Teilpunkte 0..25: Antwort-Format festgelegt. */
  format: number;
  /** Teilpunkte 0..25: Grenzen / Ehrlichkeits-Regeln gesetzt. */
  constraints: number;
}

export interface BeforeAfterCard {
  before: string;
  after: string;
  changes: string[];
  beforeScore: PromptQualityScore;
  afterScore: PromptQualityScore;
  requiresApproval: true;
}

// ---------------------------------------------------------------------------
// Erkennung (ehrliche Textregeln, kein KI-Aufruf)
// ---------------------------------------------------------------------------

const PFLEGE_WORDS = [
  'pflege', 'patient', 'examen', 'blutdruck', 'diabetes', 'hypoglyk',
  'hyperglyk', 'vitalzeichen', 'klinik', 'krankenhaus', 'medikament',
  'wund', 'dekubitus', 'puls', 'temperatur messen', 'blutzucker',
  'pflegeausbildung', 'azubi', 'praxisanleiter', 'notfall', 'reanimation',
];

const VIDEO_WORDS = [
  'video', 'reel', 'tiktok', 'youtube', 'instagram', 'schneiden',
  'hook', 'caption', 'untertitel', 'thumbnail', 'shorts',
];

const LERNEN_WORDS = [
  'lernen', 'lern', 'prüfung', 'pruefung', 'quiz', 'üben', 'ueben',
  'karteikarten', 'verstehen', 'erklär', 'erklaer', 'wiederholen',
  'prüfe mich', 'pruefe mich', 'abfragen',
];

const FORMAT_WORDS = [
  'liste', 'tabelle', 'schritte', 'schritt für schritt', 'abschnitte',
  'überschriften', 'kurz', 'stichpunkte', 'checkliste', 'als text',
];

const CONSTRAINT_WORDS = [
  'ehrlich', 'quellen', 'quelle', 'einfach', 'keine erfundenen',
  'erfinde', 'nur ', 'maximal', 'höchstens', 'in deutsch', 'auf deutsch',
];

const GOAL_VERBS = [
  'erklär', 'erklaer', 'schreib', 'erstelle', 'mach', 'plane', 'plan',
  'vergleiche', 'prüfe', 'pruefe', 'hilf', 'zeig', 'liste', 'fasse',
  'übersetze', 'uebersetze', 'rechne', 'finde', 'suche',
];

function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => text.includes(w));
}

/** Rolle passend zum Thema: Pflege vor Lernen (Pflege-Lernen = Pflege). */
export function detectRole(input: string): string {
  const t = (input ?? '').toLowerCase();
  if (hasAny(t, PFLEGE_WORDS)) return 'Pflege-Lernhelfer';
  if (hasAny(t, VIDEO_WORDS)) return 'Video-Planer';
  if (hasAny(t, LERNEN_WORDS)) return 'Lerncoach';
  return 'Assistent';
}

/** Antwort-Format passend zum Anfrage-Typ. */
export function detectFormat(input: string): string {
  const t = (input ?? '').toLowerCase();
  if (/vergleich|vergleiche|unterschied|tabelle/.test(t)) {
    return 'eine übersichtliche Tabelle mit Vergleichspunkten';
  }
  if (/schritte|plan|wie (mache|geht|fange)|anleitung/.test(t)) {
    return 'nummerierte Schritte in sinnvoller Reihenfolge';
  }
  if (/liste|punkte|ideen|beispiele/.test(t)) {
    return 'eine kurze Liste mit Stichpunkten';
  }
  if (/text|email|e-mail|nachricht|brief|schreib/.test(t)) {
    return 'ein fertiger, direkt verwendbarer Text';
  }
  if (/erklär|erklaer|was ist|warum/.test(t)) {
    return 'kurze Abschnitte mit Überschriften und einem Merksatz am Ende';
  }
  return 'kurze Abschnitte mit Überschriften';
}

/**
 * Erkennt vage Anfragen: zu kurz, kein erkennbares Ziel, kein Format,
 * keine Ausgangslage. Liefert ehrliche deutsche Gründe.
 */
export function isVague(input: string): VagueResult {
  const text = (input ?? '').trim();
  const t = text.toLowerCase();
  const reasons: string[] = [];

  if (!text) {
    return { vague: true, reasons: ['Die Anfrage ist leer – ein Ziel fehlt komplett.'] };
  }
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length < 6 || text.length < 40) {
    reasons.push('Die Anfrage ist sehr kurz – Ziel und Thema sind kaum erkennbar.');
  }
  if (!hasAny(t, GOAL_VERBS)) {
    reasons.push('Kein klares Ziel erkennbar (was genau soll am Ende herauskommen?).');
  }
  if (!hasAny(t, FORMAT_WORDS)) {
    reasons.push('Kein Antwort-Format festgelegt (Liste, Tabelle, kurze Abschnitte?).');
  }
  if (!/(ich |mein|für mich|bis |weil|aktuell|stand|habe|bin )/.test(t)) {
    reasons.push('Keine Ausgangslage angegeben (wo stehst du gerade, wofür brauchst du es?).');
  }
  if (/(irgendwas|irgendwie|mach was|hilf mir mal|keine ahnung)/.test(t)) {
    reasons.push('Die Formulierung ist offen („irgendwas") – das Ziel muss erst klar werden.');
  }
  return { vague: reasons.length >= 2, reasons };
}

/**
 * Qualitäts-Punkte 0..100 mit vier Teilpunkten (je 0..25):
 * Ziel klar, Kontext, Format, Grenzen. Ehrliche Textregeln –
 * kein KI-Urteil, nur erkennbare Merkmale.
 */
export function promptQualityScore(input: string): PromptQualityScore {
  const text = (input ?? '').trim();
  const t = text.toLowerCase();
  if (!text) return { total: 0, goal: 0, context: 0, format: 0, constraints: 0 };

  const words = text.split(/\s+/).filter(Boolean).length;

  // Ziel: Aktionswort + konkretes Thema + genug Länge.
  let goal = 0;
  if (hasAny(t, GOAL_VERBS)) goal += 10;
  if (words >= 6) goal += 8;
  if (words >= 12) goal += 4;
  if (/(ziel|ergebnis|herauskommen|soll|möchte|moechte|will)/.test(t)) goal += 3;

  // Kontext: Ich-Bezug, Ausgangslage, Zeitrahmen, Rolle.
  let context = 0;
  if (/(ich |mein|für mich|mir )/.test(t)) context += 7;
  if (/(aktuell|stand|gerade|habe|bin |weil|ausgangslage|kontext|situation)/.test(t)) context += 7;
  if (/(bis |woche|tag|monat|prüfung|pruefung|examen|termin)/.test(t)) context += 5;
  if (/(du bist|rolle|als )/.test(t)) context += 6;

  // Format: konkrete Format-Angaben.
  let format = 0;
  if (hasAny(t, FORMAT_WORDS)) format += 13;
  if (/(format|abschnitt|überschrift|nummeriert|schritt)/.test(t)) format += 7;
  if (/(am ende|zuerst|danach|zusammenfassung|merksatz)/.test(t)) format += 5;

  // Grenzen: Ehrlichkeit, Quellen, Sprache, keine erfundenen Fakten.
  let constraints = 0;
  if (/(ehrlich|erfinde|keine erfundenen|rate nicht|unsicher)/.test(t)) constraints += 9;
  if (/(quelle|quellen|beleg|nachweis)/.test(t)) constraints += 6;
  if (/(einfach|verständliche sprache|deutsch)/.test(t)) constraints += 5;
  if (/(grenze|regel|nur |maximal|höchstens|wichtig:)/.test(t)) constraints += 5;

  const clamp = (n: number) => Math.max(0, Math.min(25, n));
  const parts = {
    goal: clamp(goal),
    context: clamp(context),
    format: clamp(format),
    constraints: clamp(constraints),
  };
  return { ...parts, total: parts.goal + parts.context + parts.format + parts.constraints };
}

// ---------------------------------------------------------------------------
// Prompt bauen
// ---------------------------------------------------------------------------

export const TEMPLATE_LABELS: Record<PromptTemplateKind, string> = {
  scaffold: 'Scaffold – Schritt-für-Schritt-Gerüst',
  ooda: 'OODA – Beobachten, Einordnen, Entscheiden, Handeln',
  ghost: 'Ghost – nur das fertige Ergebnis',
  frei: 'Frei – klar strukturiert ohne Vorlage',
};

const BASE_CONSTRAINTS = [
  'Antworte ehrlich: Erfinde keine Fakten. Wenn etwas unsicher ist oder Informationen fehlen, sage das offen statt zu raten.',
  'Nenne Quellen, wenn du Fakten behauptest (z. B. Buch, Seite oder Website).',
  'Schreibe in einfachem, verständlichem Deutsch und erkläre Fachwörter kurz.',
  'Mache keine Versprechen, die du nicht halten kannst (kein garantierter Erfolg).',
];

function structureBlock(template: PromptTemplateKind): string {
  switch (template) {
    case 'scaffold':
      return [
        'Struktur (Scaffold – Schritt-für-Schritt-Gerüst):',
        '1) Zerlege das Ziel in kleine, machbare Schritte in sinnvoller Reihenfolge.',
        '2) Jeder Schritt soll an einem Tag schaffbar sein.',
        '3) Markiere den ersten Schritt, der höchstens 10 Minuten dauert – damit fange ich sofort an.',
        '4) Schreibe zu jedem Schritt kurz, woran ich erkenne, dass er fertig ist.',
      ].join('\n');
    case 'ooda':
      return [
        'Struktur (OODA-Schleife):',
        '1) Beobachten: Welche Fakten kennen wir sicher? Was ist nur Vermutung?',
        '2) Einordnen: Was bedeuten die Fakten für mich? Welche Optionen gibt es wirklich?',
        '3) Entscheiden: Vergleiche die Optionen kurz und empfehle eine – mit ehrlicher Begründung.',
        '4) Handeln: Was ist der erste konkrete Schritt in den nächsten 24 Stunden? Und wann prüfe ich das Ergebnis?',
      ].join('\n');
    case 'ghost':
      return [
        'Struktur (Ghost – unsichtbarer Helfer):',
        'Liefere nur das fertige Ergebnis, ohne Erklärung deiner Arbeitsweise und ohne Vorrede.',
        'Das Ergebnis soll klingen wie von mir selbst – natürlich, einfach und direkt verwendbar.',
        'Behalte alle Fakten, Namen und Zahlen exakt bei und erfinde nichts dazu.',
      ].join('\n');
    case 'frei':
      return [
        'Struktur:',
        'Gehe Schritt für Schritt vor und begründe jeden Schritt in einem kurzen Satz.',
        'Mache am Ende eine kurze Kontrolle: Was könnte fehlen? Was ist der nächste konkrete Schritt?',
      ].join('\n');
  }
}

function deriveGoal(input: string, goalHint?: string): string {
  const hint = (goalHint ?? '').trim();
  if (hint) return hint.endsWith('.') || hint.endsWith('?') ? hint : `${hint}.`;
  const text = input.trim().replace(/\s+/g, ' ');
  if (!text) return '(Bitte Ziel ergänzen – die Anfrage war leer.)';
  const sentence = text.charAt(0).toUpperCase() + text.slice(1);
  return sentence.endsWith('.') || sentence.endsWith('?') || sentence.endsWith('!')
    ? sentence
    : `${sentence}.`;
}

function deriveContext(input: string, contextHint?: string): string {
  const hint = (contextHint ?? '').trim();
  if (hint) return hint;
  const text = input.trim().replace(/\s+/g, ' ');
  if (!text) return 'Keine Ausgangslage angegeben – bitte kurz ergänzen, wo du gerade stehst.';
  return `Meine Anfrage in meinen Worten: „${text}"`;
}

/**
 * Baut aus einer (oft vagen) Anfrage einen präzisen Prompt.
 * Der verbesserte Prompt wird nicht ausgeführt – `requiresApproval`
 * ist immer true, die Ausführung braucht Alexs Freigabe.
 */
export function improvePrompt(input: string, opts: ImproveOptions = {}): ImprovedPrompt {
  const original = input ?? '';
  const template: PromptTemplateKind = opts.template ?? 'frei';
  const t = original.toLowerCase();

  const role = detectRole(original);
  const goal = deriveGoal(original, opts.goalHint);
  const context = deriveContext(original, opts.contextHint);
  const format = detectFormat(original);
  const constraints = [...BASE_CONSTRAINTS];
  if (role === 'Pflege-Lernhelfer') {
    constraints.push(
      'Wichtig: Das ist nur zum Lernen für die Pflegeausbildung. Es ersetzt keine ärztliche Anweisung und keine Dienstanweisung – sage das am Ende in einem Satz dazu.',
    );
  }

  const parts: PromptParts = { role, context, goal, constraints, format };

  const improved = [
    `Du bist mein ${role}.`,
    '',
    `Kontext: ${context}`,
    '',
    `Ziel: ${goal}`,
    '',
    'Grenzen:',
    ...constraints.map((c) => `- ${c}`),
    '',
    `Format: Antworte als ${format}.`,
    '',
    structureBlock(template),
  ].join('\n');

  // Ehrliche Änderungsliste: nur, was wirklich ergänzt wurde.
  const changes: string[] = [];
  if (!/(du bist|rolle)/.test(t)) {
    changes.push(`Rolle ergänzt: „${role}" – passend zum Thema deiner Anfrage.`);
  }
  if (!(opts.goalHint ?? '').trim() && !/(ziel|ergebnis)/.test(t)) {
    changes.push('Ziel als klarer Satz formuliert, statt offen zu bleiben.');
  } else if ((opts.goalHint ?? '').trim()) {
    changes.push('Dein angegebenes Ziel übernommen und als klarer Satz eingesetzt.');
  }
  if ((opts.contextHint ?? '').trim()) {
    changes.push('Deinen Kontext übernommen, damit die Antwort zu deiner Lage passt.');
  } else if (!/(ich |mein|aktuell|stand)/.test(t)) {
    changes.push('Kontext-Abschnitt ergänzt (deine Anfrage in deinen Worten als Ausgangslage).');
  }
  if (!hasAny(t, CONSTRAINT_WORDS)) {
    changes.push('Grenzen ergänzt: ehrlich bleiben, Quellen nennen, einfaches Deutsch, keine erfundenen Fakten.');
  }
  if (!hasAny(t, FORMAT_WORDS)) {
    changes.push(`Antwort-Format festgelegt: ${format}.`);
  }
  changes.push(`Struktur angewendet: ${TEMPLATE_LABELS[template]}.`);
  if (!original.trim()) {
    changes.push('Ehrlich: Deine Anfrage war leer – das Ziel musst du noch ergänzen, sonst bleibt der Prompt allgemein.');
  }

  return { original, improved, parts, template, changes, requiresApproval: true };
}

/**
 * Vorher/Nachher-Karte für die Anzeige: Original unverändert links,
 * verbesserter Prompt rechts, dazu Änderungsliste und Qualitäts-Punkte.
 */
export function beforeAfter(result: ImprovedPrompt): BeforeAfterCard {
  return {
    before: result.original,
    after: result.improved,
    changes: [...result.changes],
    beforeScore: promptQualityScore(result.original),
    afterScore: promptQualityScore(result.improved),
    requiresApproval: true,
  };
}
