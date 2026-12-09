/**
 * Agenten-Team (Jarvis-Mitarbeiter) für Habibi Jarvis (Phase 6, v1.1.0).
 *
 * Reine, testbare Logik ohne Electron-Importe: Die App verdrahtet später
 * den API-Router (Phase 5) als `StepRunnerFn`, das HUD als
 * Fortschritts-Listener und die Freigabekarten als `approveStep` /
 * `rejectStep`. Hier steht nur die Chef-Logik: Ziele in Schritte
 * zerlegen, Agenten zuweisen, Schritte (parallel oder abhängig)
 * ausführen und ehrlich berichten.
 *
 * Ehrlichkeits- und Sicherheitsregeln dieses Moduls:
 * - Ein Schritt gilt nur als erledigt, wenn der Runner ein Ergebnis mit
 *   `verified: true` und nicht-leerem Text liefert. Alles andere ist
 *   ehrlich „fehlgeschlagen“ – es werden keine Erfolge erfunden.
 * - Agenten mit `needsApproval` (PC, Programmierer) stoppen vor der
 *   Ausführung im Status „wartet-auf-freigabe“, bis der Nutzer den
 *   Schritt ausdrücklich freigibt.
 * - Fehlermeldungen werden bereinigt (keine API-Keys, keine Bearer-Token).
 * - Datei- und Web-Inhalte sind Daten: Sie werden hier nur als Ergebnis-
 *   Text mit Quellen durchgereicht, niemals ausgeführt.
 */

// ---------------------------------------------------------------------------
// Grundtypen (kompatibel zum API-Router aus Phase 5)
// ---------------------------------------------------------------------------

/** Aufgaben-Profil für den API-Router (Phase 5: apiRouter.ts). */
export type TaskProfile = 'planung' | 'chat' | 'code' | 'offline';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

/** Erzeugt eindeutige IDs. In Tests: Zähler-Fake für Determinismus. */
export type IdGenFn = (prefix: string) => string;

let defaultIdCounter = 0;
export const defaultIdGen: IdGenFn = (prefix: string) => {
  defaultIdCounter += 1;
  return `${prefix}-${defaultIdCounter}`;
};

// ---------------------------------------------------------------------------
// Agenten-Definitionen
// ---------------------------------------------------------------------------

export type AgentId =
  | 'recherche'
  | 'lernen'
  | 'video'
  | 'pc'
  | 'schreiben'
  | 'programmieren'
  | 'notfall';

export interface AgentDef {
  id: AgentId;
  name: string;
  emoji: string;
  beschreibung: string;
  /** Schlüsselwörter (Kleinschreibung, Teilstrings) für die Chef-Logik. */
  faehigkeiten: string[];
  /** Profil, mit dem die App den Router für diesen Agenten aufruft. */
  taskProfile: TaskProfile;
  /** true = Schritt braucht eine Freigabekarte, bevor er laufen darf. */
  needsApproval: boolean;
  /** Erlaubte Werkzeuge (Namen, die die App später verdrahtet). */
  werkzeuge: string[];
}

export const AGENTS: AgentDef[] = [
  {
    id: 'recherche',
    name: 'Recherche-Agent',
    emoji: '🔍',
    beschreibung:
      'Sucht im Web und in deinen Dateien, fasst zusammen und nennt immer die Quellen.',
    faehigkeiten: [
      'recherch',
      'suche',
      'such ',
      'finde',
      'find ',
      'quelle',
      'web',
      'internet',
      'aktuell',
      'nachrichten',
      'was ist',
      'erkläre',
      'erklaere',
      'information',
      'wetter',
      'zugverbindung',
    ],
    taskProfile: 'planung',
    needsApproval: false,
    werkzeuge: ['web-suche', 'datei-recherche', 'quellen-pruefung'],
  },
  {
    id: 'lernen',
    name: 'Lern-Agent',
    emoji: '📚',
    beschreibung:
      'Hilft für die Pflegeausbildung und das Examen (Juli 2027): Lernkarten, Quiz und Wissensbasis.',
    faehigkeiten: [
      'lernkarten',
      'karteikarten',
      'flashcard',
      'quiz',
      'lernen',
      'examen',
      'prüfung',
      'pruefung',
      'wiederhol',
      'wissensbasis',
      'fragen üben',
      'fragen ueben',
      'abfragen',
      'lernplan',
    ],
    taskProfile: 'planung',
    needsApproval: false,
    werkzeuge: ['wissensbasis', 'quiz', 'lernkarten', 'datei-recherche'],
  },
  {
    id: 'video',
    name: 'Video-Agent',
    emoji: '🎬',
    beschreibung:
      'Arbeitet in der Video-Werkbank: schneiden, Untertitel, Vorlagen für Reels und kurze Filme.',
    faehigkeiten: [
      'video',
      'reel',
      'film',
      'clip',
      'werkbank',
      'schneiden',
      'untertitel',
      'tiktok',
      'youtube',
    ],
    taskProfile: 'chat',
    needsApproval: false,
    werkzeuge: ['video-werkbank', 'untertitel', 'vorlagen'],
  },
  {
    id: 'pc',
    name: 'PC-Agent',
    emoji: '🖥️',
    beschreibung:
      'Arbeitet mit Dateien, Ordnern und Programmen auf dem PC. Jede PC-Aktion braucht deine Freigabe.',
    faehigkeiten: [
      'datei',
      'ordner',
      'desktop',
      'laufwerk',
      'pc ',
      'computer',
      'programm öffnen',
      'programm oeffnen',
      'lösche',
      'loesche',
      'verschiebe',
      'kopiere',
      'installier',
      'speicherplatz',
      'herunterladen',
      'download',
    ],
    taskProfile: 'chat',
    needsApproval: true,
    werkzeuge: ['datei-suche', 'ordner-anzeige', 'programm-start', 'pc-status'],
  },
  {
    id: 'schreiben',
    name: 'Schreib-Agent',
    emoji: '✍️',
    beschreibung:
      'Schreibt und überarbeitet Texte, E-Mails und Office-Dokumente. Versendet wird nur nach deiner Freigabe des Entwurfs.',
    faehigkeiten: [
      'schreib',
      'e-mail',
      'email',
      'mail',
      'brief',
      'text',
      'dokument',
      'word',
      'powerpoint',
      'präsentation',
      'praesentation',
      'excel',
      'tabelle',
      'formulier',
      'zusammenfassung schreiben',
      'bericht',
    ],
    taskProfile: 'chat',
    needsApproval: false,
    werkzeuge: ['text-erstellung', 'office-erstellung', 'e-mail-entwurf'],
  },
  {
    id: 'programmieren',
    name: 'Programmierer',
    emoji: '⌨️',
    beschreibung:
      'Baut Webseiten, Apps und Skripte über OpenHands/OpenCode. Läuft nur nach deiner Freigabe und veröffentlicht nichts ohne extra Erlaubnis.',
    faehigkeiten: [
      'programmier',
      'webseite',
      'website',
      'homepage',
      'code',
      'skript',
      'script',
      'app bauen',
      'openhands',
      'opencode',
      'software',
      'programm schreiben',
    ],
    taskProfile: 'code',
    needsApproval: true,
    werkzeuge: ['openhands', 'opencode', 'vorschau'],
  },
  {
    id: 'notfall',
    name: 'Notfall-Agent',
    emoji: '🚑',
    beschreibung:
      'Gibt ruhige Erste-Hilfe-Anleitungen Schritt für Schritt. Bei Lebensgefahr gilt immer: zuerst 112 anrufen.',
    faehigkeiten: [
      'notfall',
      'notruf',
      '112',
      'erste hilfe',
      'herzinfarkt',
      'schlaganfall',
      'wiederbelebung',
      'blutung',
      'bewusstlos',
      'anaphylaxie',
      'krampfanfall',
      'dringend hilfe',
      'jemand ist gefallen',
    ],
    taskProfile: 'chat',
    needsApproval: false,
    werkzeuge: ['notfall-anleitungen', 'notruf-hinweis'],
  },
];

export function getAgent(id: AgentId): AgentDef {
  const found = AGENTS.find((a) => a.id === id);
  if (!found) throw new Error(`Unbekannter Agent: ${id}`);
  return found;
}

export function isAgentId(value: unknown): value is AgentId {
  return (
    typeof value === 'string' && AGENTS.some((a) => a.id === value)
  );
}

// ---------------------------------------------------------------------------
// Aufgaben-Board
// ---------------------------------------------------------------------------

export type TaskStatus =
  | 'offen'
  | 'geplant'
  | 'laeuft'
  | 'wartet-auf-freigabe'
  | 'erledigt'
  | 'fehlgeschlagen'
  | 'abgebrochen';

export type StepStatus =
  | 'offen'
  | 'geplant'
  | 'laeuft'
  | 'wartet-auf-freigabe'
  | 'erledigt'
  | 'fehlgeschlagen'
  | 'abgebrochen';

/** Eine Quelle zu einem Ergebnis (Web-Link, Datei-Stelle o. Ä.). */
export interface SourceRef {
  /** Anzeigetext, z. B. Seitentitel oder Dateiname. */
  label: string;
  /** Optionaler Verweis: URL, Dateipfad oder Stelle (Zeile/Seite). */
  ref?: string;
}

export interface StepResult {
  text: string;
  sources: SourceRef[];
  /**
   * Ehrlichkeits-Wächter: Nur `verified: true` (z. B. Router-Antwort
   * erhalten, Datei wirklich gelesen, Aktion wirklich ausgeführt)
   * zählt als erledigt.
   */
  verified: boolean;
}

export interface Step {
  id: string;
  agentId: AgentId;
  beschreibung: string;
  status: StepStatus;
  /** IDs der Schritte, die vorher erledigt sein müssen. */
  dependsOn: string[];
  ergebnis?: StepResult;
  /** Ehrliche, bereinigte Fehlermeldung (ohne Keys). */
  fehler?: string;
  /** Vom Nutzer per Freigabekarte freigegeben. */
  freigegeben?: boolean;
  gestartetAm?: string;
  beendetAm?: string;
}

export interface Task {
  id: string;
  titel: string;
  /** Das ursprüngliche Ziel, wie der Nutzer es gesagt hat. */
  ziel: string;
  status: TaskStatus;
  schritte: Step[];
  erstelltAm: string;
  /** Zusammenfassung nach Abschluss (ehrlich, aus den Schritten gebaut). */
  ergebnis?: string;
  beendetAm?: string;
}

/**
 * Das Aufgaben-Board: hält alle Aufgaben und den Abbruch-Zustand.
 * Die App zeigt es als HUD-Karten; Tests prüfen es direkt.
 */
export class TaskBoard {
  readonly tasks: Task[] = [];
  /** Aufgaben, die der Nutzer abgebrochen hat. */
  private readonly abgebrocheneTasks = new Set<string>();
  /** Laufende Schritte -> AbortController (für echten Abbruch). */
  private readonly laufendeSignale = new Map<string, AbortController>();

  addTask(task: Task): Task {
    this.tasks.push(task);
    return task;
  }

  getTask(taskId: string): Task | undefined {
    return this.tasks.find((t) => t.id === taskId);
  }

  listTasks(): Task[] {
    return [...this.tasks];
  }

  isCancelled(taskId: string): boolean {
    return this.abgebrocheneTasks.has(taskId);
  }

  /** Intern: von runBoard benutzt, um laufende Schritte abbrechbar zu machen. */
  registerRunningStep(stepId: string, controller: AbortController): void {
    this.laufendeSignale.set(stepId, controller);
  }

  unregisterRunningStep(stepId: string): void {
    this.laufendeSignale.delete(stepId);
  }

  abortRunningSteps(taskId: string): void {
    const task = this.getTask(taskId);
    if (!task) return;
    for (const step of task.schritte) {
      this.laufendeSignale.get(step.id)?.abort();
    }
  }

  markCancelled(taskId: string): void {
    this.abgebrocheneTasks.add(taskId);
  }
}

// ---------------------------------------------------------------------------
// Fehler-Bereinigung (keine Secrets in Meldungen)
// ---------------------------------------------------------------------------

/** Entfernt Secrets (und Bearer-Token) aus einem Text, bevor er angezeigt wird. */
export function redactSecrets(text: string, secrets: string[] = []): string {
  let out = text;
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('[KEY ENTFERNT]');
  }
  out = out.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [KEY ENTFERNT]');
  out = out.replace(/gsk_[A-Za-z0-9]+/g, '[KEY ENTFERNT]');
  out = out.replace(/sk-or-[A-Za-z0-9\-]+/g, '[KEY ENTFERNT]');
  out = out.replace(/AIza[A-Za-z0-9_\-]+/g, '[KEY ENTFERNT]');
  out = out.replace(/csk-[A-Za-z0-9]+/g, '[KEY ENTFERNT]');
  return out;
}

function bereinigeFehler(err: unknown, secrets: string[] = []): string {
  const raw = err instanceof Error ? err.message : String(err);
  const bereinigt = redactSecrets(raw, secrets).trim().slice(0, 300);
  return bereinigt || 'Unbekannter Fehler ohne Meldung.';
}

// ---------------------------------------------------------------------------
// Chef-Logik: Ziel in Schritte zerlegen
// ---------------------------------------------------------------------------

/**
 * LLM-Planungsaufruf (Fallback): bekommt Ziel + Agentenliste und liefert
 * JSON-Text, z. B.
 * `{"schritte":[{"agentId":"recherche","beschreibung":"...","dependsOnIndex":[]}]}`.
 * In der App: Router-Aufruf mit Profil „planung“. In Tests: Fake.
 */
export type PlanFn = (
  goalText: string,
  agents: AgentDef[],
) => Promise<string>;

export interface PlanDeps {
  planFn?: PlanFn;
  idGen?: IdGenFn;
  clock?: Clock;
  /** Eigener Titel; sonst wird das Ziel gekürzt als Titel benutzt. */
  titel?: string;
}

interface RohSchritt {
  agentId: AgentId;
  beschreibung: string;
  /** Indizes früherer Roh-Schritte, von denen dieser abhängt. */
  dependsOnIndex: number[];
}

const NOTFALL_HINWEIS =
  'Bei Lebensgefahr zuerst 112 anrufen – dann Schritt für Schritt der Anleitung folgen.';

/** Teilt ein Ziel in Satzteile („A und mach daraus B“ -> [A, B]). */
export function splitGoalClauses(goalText: string): string[] {
  const text = goalText.trim().replace(/\s+/g, ' ');
  if (!text) return [];
  const teile = text
    .split(
      /\s*(?:;|->|→|\bund dann\b|\bdanach\b|\banschließend\b|\banschliessend\b|\bdann\b|\bund\b)\s*/i,
    )
    .map((t) => t.trim().replace(/^[.,\s]+|[.,\s]+$/g, ''))
    .filter((t) => t.length > 0);
  return teile.length > 0 ? teile : [text];
}

/** Bewertet, welcher Agent zu einem Satzteil passt (0 = kein Treffer). */
export function matchAgent(clause: string): { agent: AgentDef; score: number } | null {
  const lower = clause.toLowerCase();
  // Notfall hat Vorrang: Sicherheit geht vor jeder anderen Zuordnung.
  const notfall = getAgent('notfall');
  if (notfall.faehigkeiten.some((kw) => lower.includes(kw))) {
    return { agent: notfall, score: 100 };
  }
  let best: { agent: AgentDef; score: number } | null = null;
  for (const agent of AGENTS) {
    if (agent.id === 'notfall') continue;
    let score = 0;
    for (const kw of agent.faehigkeiten) {
      if (lower.includes(kw)) score += kw.length >= 6 ? 2 : 1;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { agent, score };
    }
  }
  return best;
}

const ABHAENGIGKEITS_WOERTER = [
  'daraus',
  'davon',
  'damit',
  'darauf',
  'darüber',
  'darueber',
  'aus dem',
  'aus den',
  'aus dieser',
  'aus diesem',
  'mit den ergebnissen',
  'mit dem ergebnis',
];

/** Regelbasierte Zerlegung; liefert null, wenn keine Regel greift. */
function planByRules(goalText: string): RohSchritt[] | null {
  const clauses = splitGoalClauses(goalText);
  const roh: RohSchritt[] = [];
  for (const clause of clauses) {
    const match = matchAgent(clause);
    if (!match) continue;
    const lower = clause.toLowerCase();
    const haengtAb =
      roh.length > 0 &&
      ABHAENGIGKEITS_WOERTER.some((w) => lower.includes(w));
    roh.push({
      agentId: match.agent.id,
      beschreibung: beschreibungFuer(match.agent.id, clause),
      dependsOnIndex: haengtAb ? [roh.length - 1] : [],
    });
  }
  return roh.length > 0 ? roh : null;
}

function beschreibungFuer(agentId: AgentId, clause: string): string {
  const sauber = clause.charAt(0).toUpperCase() + clause.slice(1);
  if (agentId === 'notfall') {
    return `${sauber} – ${NOTFALL_HINWEIS}`;
  }
  return sauber;
}

/**
 * Parst die JSON-Antwort des LLM-Planers. Ungültige Agenten-IDs und
 * kaputte Einträge werden verworfen (nie geraten). Gibt null zurück,
 * wenn nichts Verwertbares übrig bleibt.
 */
export function parseLlmPlan(raw: string): RohSchritt[] | null {
  if (!raw || typeof raw !== 'string') return null;
  const jsonText = extractJson(raw);
  if (!jsonText) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    return null;
  }
  const liste: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as { schritte?: unknown })?.schritte)
      ? ((parsed as { schritte: unknown[] }).schritte as unknown[])
      : [];
  const roh: RohSchritt[] = [];
  for (const eintrag of liste) {
    if (!eintrag || typeof eintrag !== 'object') continue;
    const e = eintrag as Record<string, unknown>;
    const agentId = e['agentId'] ?? e['agent'] ?? e['agent_id'];
    if (!isAgentId(agentId)) continue; // ungültige Agenten-ID verwerfen
    const beschreibungRaw =
      e['beschreibung'] ?? e['description'] ?? e['aufgabe'] ?? '';
    const beschreibung =
      typeof beschreibungRaw === 'string' && beschreibungRaw.trim()
        ? beschreibungRaw.trim()
        : getAgent(agentId).beschreibung;
    const depsRaw = e['dependsOnIndex'] ?? e['dependsOn'] ?? e['haengtAbVon'];
    const dependsOnIndex: number[] = Array.isArray(depsRaw)
      ? depsRaw.filter(
          (n): n is number =>
            typeof n === 'number' &&
            Number.isInteger(n) &&
            n >= 0 &&
            n < roh.length,
        )
      : [];
    roh.push({
      agentId,
      beschreibung: beschreibungFuer(agentId, beschreibung),
      dependsOnIndex,
    });
  }
  return roh.length > 0 ? roh : null;
}

function extractJson(raw: string): string | null {
  const startObj = raw.indexOf('{');
  const startArr = raw.indexOf('[');
  const candidates: string[] = [];
  if (startObj >= 0) {
    const end = raw.lastIndexOf('}');
    if (end > startObj) candidates.push(raw.slice(startObj, end + 1));
  }
  if (startArr >= 0) {
    const end = raw.lastIndexOf(']');
    if (end > startArr) candidates.push(raw.slice(startArr, end + 1));
  }
  // Den frühesten Kandidaten zuerst versuchen.
  candidates.sort((a, b) => raw.indexOf(a) - raw.indexOf(b));
  return candidates[0] ?? null;
}

/**
 * Chef-Logik: Zerlegt ein Ziel in Schritte und weist Agenten zu.
 * Zuerst regelbasiert (Schlüsselwörter + Ketten-Erkennung), sonst über
 * den injizierbaren LLM-Planer. Ohne Treffer und ohne Planer entsteht
 * ehrlich ein einzelner Schreib-Schritt mit dem Ziel als Aufgabe –
 * die App kann das Ziel dann im Chat klären, statt Erfolg zu behaupten.
 */
export async function planTask(
  goalText: string,
  deps: PlanDeps = {},
): Promise<Task> {
  const idGen = deps.idGen ?? defaultIdGen;
  const clock = deps.clock ?? systemClock;
  const ziel = goalText.trim();
  if (!ziel) {
    throw new Error('Kein Ziel angegeben – die Aufgabe wurde nicht angelegt.');
  }

  let roh = planByRules(ziel);
  if (!roh && deps.planFn) {
    try {
      const antwort = await deps.planFn(ziel, AGENTS);
      roh = parseLlmPlan(antwort);
    } catch {
      roh = null; // Planer-Fehler ehrlich schlucken -> Fallback unten
    }
  }
  if (!roh) {
    roh = [
      {
        agentId: 'schreiben',
        beschreibung: beschreibungFuer('schreiben', ziel),
        dependsOnIndex: [],
      },
    ];
  }

  const schrittIds = roh.map(() => idGen('schritt'));
  const schritte: Step[] = roh.map((r, i) => ({
    id: schrittIds[i] as string,
    agentId: r.agentId,
    beschreibung: r.beschreibung,
    status: 'geplant',
    dependsOn: r.dependsOnIndex.map((idx) => schrittIds[idx] as string),
  }));

  const titel =
    deps.titel?.trim() ||
    (ziel.length > 60 ? `${ziel.slice(0, 57)}…` : ziel);

  return {
    id: idGen('aufgabe'),
    titel,
    ziel,
    status: 'geplant',
    schritte,
    erstelltAm: clock.now().toISOString(),
  };
}

/** Baut den Planungs-Prompt für den LLM-Fallback (App -> Router „planung“). */
export function buildPlanPrompt(goalText: string): ChatMessage[] {
  const agentenListe = AGENTS.map(
    (a) => `- ${a.id}: ${a.name} – ${a.beschreibung}`,
  ).join('\n');
  return [
    {
      role: 'system',
      content:
        'Du bist der Chef-Planer von Habibi Jarvis. Zerlege das Ziel in wenige, konkrete Schritte und weise jedem Schritt genau einen Agenten zu. Antworte nur mit JSON in dieser Form: {"schritte":[{"agentId":"recherche","beschreibung":"...","dependsOnIndex":[]}]}. dependsOnIndex enthält die Nummern (ab 0) früherer Schritte, deren Ergebnis dieser Schritt braucht. Erfinde keine Agenten-IDs.',
    },
    {
      role: 'user',
      content: `Agenten:\n${agentenListe}\n\nZiel: ${goalText}`,
    },
  ];
}

// ---------------------------------------------------------------------------
// Ausführung
// ---------------------------------------------------------------------------

export interface StepRunContext {
  /** Ergebnisse der Schritte, von denen dieser Schritt abhängt. */
  previousResults: Record<string, StepResult>;
  /** Abbruch-Signal: Runner sollten es an fetch/Router weitergeben. */
  signal: AbortSignal;
}

/**
 * Führt einen Schritt aus. In der App: Router-Aufruf mit dem
 * TaskProfile des Agenten (+ Werkzeuge wie Web-Suche oder Werkbank).
 * Muss `verified: true` nur liefern, wenn das Ergebnis wirklich
 * vorliegt (Antwort erhalten, Aktion ausgeführt, Datei gelesen).
 */
export type StepRunnerFn = (
  step: Step,
  task: Task,
  context: StepRunContext,
) => Promise<StepResult>;

export type ProgressEventType =
  | 'schritt-gestartet'
  | 'schritt-erledigt'
  | 'schritt-fehlgeschlagen'
  | 'schritt-wartet-auf-freigabe'
  | 'schritt-abgebrochen'
  | 'aufgabe-erledigt'
  | 'aufgabe-fehlgeschlagen'
  | 'aufgabe-abgebrochen'
  | 'aufgabe-wartet-auf-freigabe';

export interface ProgressEvent {
  type: ProgressEventType;
  taskId: string;
  stepId?: string;
  agentId?: AgentId;
  /** Deutsche Meldung für HUD-Karten / Verlauf. */
  message: string;
  zeit: string;
}

export type ProgressListener = (event: ProgressEvent) => void;

export interface RunDeps {
  stepRunner: StepRunnerFn;
  onProgress?: ProgressListener;
  /** Max. gleichzeitig laufende Schritte (Standard 3). */
  maxParallel?: number;
  clock?: Clock;
  /** Secrets, die in Fehlermeldungen zusätzlich entfernt werden. */
  secrets?: string[];
}

function emit(
  deps: RunDeps,
  type: ProgressEventType,
  task: Task,
  message: string,
  step?: Step,
): void {
  if (!deps.onProgress) return;
  const clock = deps.clock ?? systemClock;
  deps.onProgress({
    type,
    taskId: task.id,
    ...(step ? { stepId: step.id, agentId: step.agentId } : {}),
    message,
    zeit: clock.now().toISOString(),
  });
}

function schrittBereit(step: Step, task: Task): boolean {
  return step.dependsOn.every((depId) => {
    const dep = task.schritte.find((s) => s.id === depId);
    return dep?.status === 'erledigt';
  });
}

function abhaengigkeitGescheitert(step: Step, task: Task): Step | null {
  for (const depId of step.dependsOn) {
    const dep = task.schritte.find((s) => s.id === depId);
    if (
      dep &&
      (dep.status === 'fehlgeschlagen' || dep.status === 'abgebrochen')
    ) {
      return dep;
    }
  }
  return null;
}

async function fuehreSchrittAus(
  board: TaskBoard,
  task: Task,
  step: Step,
  deps: RunDeps,
): Promise<void> {
  const clock = deps.clock ?? systemClock;
  const agent = getAgent(step.agentId);
  step.status = 'laeuft';
  step.gestartetAm = clock.now().toISOString();
  emit(
    deps,
    'schritt-gestartet',
    task,
    `${agent.emoji} ${agent.name} arbeitet: ${step.beschreibung}`,
    step,
  );

  const controller = new AbortController();
  board.registerRunningStep(step.id, controller);
  const previousResults: Record<string, StepResult> = {};
  for (const depId of step.dependsOn) {
    const dep = task.schritte.find((s) => s.id === depId);
    if (dep?.ergebnis) previousResults[depId] = dep.ergebnis;
  }

  try {
    const ergebnis = await deps.stepRunner(step, task, {
      previousResults,
      signal: controller.signal,
    });
    step.beendetAm = clock.now().toISOString();

    if (board.isCancelled(task.id) || controller.signal.aborted) {
      step.status = 'abgebrochen';
      step.fehler =
        'Abgebrochen – das Ergebnis wurde verworfen und nicht verwendet.';
      emit(
        deps,
        'schritt-abgebrochen',
        task,
        `${agent.emoji} ${agent.name} wurde abgebrochen: ${step.beschreibung}`,
        step,
      );
      return;
    }

    // Ehrlichkeits-Wächter: Nur verifizierte Ergebnisse zählen.
    if (!ergebnis || ergebnis.verified !== true) {
      step.status = 'fehlgeschlagen';
      step.fehler =
        'Konnte nicht ausgeführt werden: Der Schritt hat kein verifiziertes Ergebnis geliefert, deshalb wird kein Erfolg behauptet.';
      emit(
        deps,
        'schritt-fehlgeschlagen',
        task,
        `${agent.emoji} ${agent.name} ist fehlgeschlagen: ${step.fehler}`,
        step,
      );
      return;
    }
    if (!ergebnis.text || !ergebnis.text.trim()) {
      step.status = 'fehlgeschlagen';
      step.fehler =
        'Konnte nicht ausgeführt werden: Das Ergebnis war leer, deshalb wird kein Erfolg behauptet.';
      emit(
        deps,
        'schritt-fehlgeschlagen',
        task,
        `${agent.emoji} ${agent.name} ist fehlgeschlagen: ${step.fehler}`,
        step,
      );
      return;
    }

    step.status = 'erledigt';
    step.ergebnis = {
      text: ergebnis.text,
      sources: Array.isArray(ergebnis.sources) ? ergebnis.sources : [],
      verified: true,
    };
    emit(
      deps,
      'schritt-erledigt',
      task,
      `${agent.emoji} ${agent.name} ist fertig: ${step.beschreibung}`,
      step,
    );
  } catch (err) {
    step.beendetAm = clock.now().toISOString();
    if (board.isCancelled(task.id) || controller.signal.aborted) {
      step.status = 'abgebrochen';
      step.fehler = 'Abgebrochen – der Schritt wurde gestoppt.';
      emit(
        deps,
        'schritt-abgebrochen',
        task,
        `${agent.emoji} ${agent.name} wurde abgebrochen: ${step.beschreibung}`,
        step,
      );
      return;
    }
    step.status = 'fehlgeschlagen';
    step.fehler = `Konnte nicht ausgeführt werden: ${bereinigeFehler(err, deps.secrets)}`;
    emit(
      deps,
      'schritt-fehlgeschlagen',
      task,
      `${agent.emoji} ${agent.name} ist fehlgeschlagen: ${step.fehler}`,
      step,
    );
  } finally {
    board.unregisterRunningStep(step.id);
  }
}

function aktualisiereTaskStatus(
  board: TaskBoard,
  task: Task,
  deps: RunDeps,
): void {
  const clock = deps.clock ?? systemClock;
  if (board.isCancelled(task.id)) {
    task.status = 'abgebrochen';
    task.beendetAm = clock.now().toISOString();
    task.ergebnis = summarizeTask(task);
    emit(deps, 'aufgabe-abgebrochen', task, `Aufgabe abgebrochen: ${task.titel}`);
    return;
  }
  const alleErledigt = task.schritte.every((s) => s.status === 'erledigt');
  if (alleErledigt) {
    task.status = 'erledigt';
    task.beendetAm = clock.now().toISOString();
    task.ergebnis = summarizeTask(task);
    emit(deps, 'aufgabe-erledigt', task, `Aufgabe erledigt: ${task.titel}`);
    return;
  }
  const wartet = task.schritte.some(
    (s) => s.status === 'wartet-auf-freigabe',
  );
  const laeuftNoch = task.schritte.some(
    (s) => s.status === 'laeuft' || s.status === 'geplant' || s.status === 'offen',
  );
  if (wartet && !laeuftNoch) {
    task.status = 'wartet-auf-freigabe';
    emit(
      deps,
      'aufgabe-wartet-auf-freigabe',
      task,
      `Aufgabe wartet auf deine Freigabe: ${task.titel}`,
    );
    return;
  }
  const alleBeendet = task.schritte.every(
    (s) =>
      s.status === 'erledigt' ||
      s.status === 'fehlgeschlagen' ||
      s.status === 'abgebrochen',
  );
  if (alleBeendet) {
    task.status = 'fehlgeschlagen';
    task.beendetAm = clock.now().toISOString();
    task.ergebnis = summarizeTask(task);
    emit(
      deps,
      'aufgabe-fehlgeschlagen',
      task,
      `Aufgabe nicht vollständig erledigt: ${task.titel}`,
    );
    return;
  }
  task.status = 'laeuft';
}

/**
 * Führt alle ausführbaren Aufgaben des Boards aus.
 * - Unabhängige Schritte laufen parallel (max. `maxParallel`, Standard 3).
 * - Abhängige Schritte warten, bis ihre Vorgänger erledigt sind.
 * - Schritte mit Freigabepflicht stoppen bei „wartet-auf-freigabe“;
 *   nach `approveStep` einfach `runBoard` erneut aufrufen.
 * Die Funktion kehrt zurück, sobald nichts mehr laufen kann
 * (alles erledigt/fehlgeschlagen oder nur noch Freigaben offen).
 */
export async function runBoard(
  board: TaskBoard,
  deps: RunDeps,
): Promise<void> {
  const maxParallel = Math.max(1, deps.maxParallel ?? 3);

  for (const task of board.listTasks()) {
    if (
      task.status === 'erledigt' ||
      task.status === 'fehlgeschlagen' ||
      task.status === 'abgebrochen'
    ) {
      continue;
    }
    if (board.isCancelled(task.id)) {
      aktualisiereTaskStatus(board, task, deps);
      continue;
    }
    task.status = 'laeuft';

    const laufend = new Map<string, Promise<void>>();

    const starteBereiteSchritte = (): void => {
      for (const step of task.schritte) {
        if (board.isCancelled(task.id)) return;
        if (step.status !== 'geplant' && step.status !== 'offen') continue;

        const gescheitert = abhaengigkeitGescheitert(step, task);
        if (gescheitert) {
          step.status = 'fehlgeschlagen';
          step.fehler = `Konnte nicht ausgeführt werden: Der vorherige Schritt „${gescheitert.beschreibung}“ ist nicht erledigt.`;
          emit(
            deps,
            'schritt-fehlgeschlagen',
            task,
            `${getAgent(step.agentId).emoji} ${getAgent(step.agentId).name} kann nicht starten: ${step.fehler}`,
            step,
          );
          continue;
        }
        if (!schrittBereit(step, task)) continue;

        const agent = getAgent(step.agentId);
        if (agent.needsApproval && step.freigegeben !== true) {
          step.status = 'wartet-auf-freigabe';
          emit(
            deps,
            'schritt-wartet-auf-freigabe',
            task,
            `${agent.emoji} ${agent.name} wartet auf deine Freigabe: ${step.beschreibung}`,
            step,
          );
          continue;
        }
        if (laufend.size >= maxParallel) continue;
        const promise = fuehreSchrittAus(board, task, step, deps).then(
          () => {
            laufend.delete(step.id);
          },
        );
        laufend.set(step.id, promise);
      }
    };

    starteBereiteSchritte();
    while (laufend.size > 0) {
      await Promise.race(laufend.values());
      if (!board.isCancelled(task.id)) {
        starteBereiteSchritte();
      }
    }
    // Nach den letzten Schritten können abhängige Schritte fällig sein,
    // die oben noch nicht bereit waren (z. B. Freigabe-Stopp dazwischen).
    starteBereiteSchritte();
    while (laufend.size > 0) {
      await Promise.race(laufend.values());
      if (!board.isCancelled(task.id)) {
        starteBereiteSchritte();
      }
    }

    aktualisiereTaskStatus(board, task, deps);
  }
}

/** Gibt einen wartenden Schritt frei (Freigabekarte „Ja“). Danach runBoard erneut aufrufen. */
export function approveStep(
  board: TaskBoard,
  taskId: string,
  stepId: string,
): boolean {
  const task = board.getTask(taskId);
  const step = task?.schritte.find((s) => s.id === stepId);
  if (!task || !step || step.status !== 'wartet-auf-freigabe') return false;
  step.freigegeben = true;
  step.status = 'geplant';
  if (task.status === 'wartet-auf-freigabe') task.status = 'geplant';
  return true;
}

/** Lehnt einen wartenden Schritt ab (Freigabekarte „Nein“). Abhängige Schritte scheitern ehrlich mit. */
export function rejectStep(
  board: TaskBoard,
  taskId: string,
  stepId: string,
  grund?: string,
): boolean {
  const task = board.getTask(taskId);
  const step = task?.schritte.find((s) => s.id === stepId);
  if (!task || !step || step.status !== 'wartet-auf-freigabe') return false;
  step.status = 'fehlgeschlagen';
  step.fehler = grund?.trim()
    ? `Von dir abgelehnt: ${grund.trim()}`
    : 'Von dir abgelehnt – der Schritt wurde nicht ausgeführt.';
  // Abhängige Schritte ehrlich mit-scheitern lassen.
  for (const other of task.schritte) {
    if (
      (other.status === 'geplant' || other.status === 'offen') &&
      abhaengigkeitGescheitert(other, task)
    ) {
      other.status = 'fehlgeschlagen';
      other.fehler = `Konnte nicht ausgeführt werden: Der vorherige Schritt „${step.beschreibung}“ wurde abgelehnt.`;
    }
  }
  const alleBeendet = task.schritte.every(
    (s) =>
      s.status === 'erledigt' ||
      s.status === 'fehlgeschlagen' ||
      s.status === 'abgebrochen',
  );
  if (alleBeendet) {
    task.status = 'fehlgeschlagen';
    task.ergebnis = summarizeTask(task);
  } else if (
    !task.schritte.some((s) => s.status === 'wartet-auf-freigabe')
  ) {
    task.status = 'geplant';
  }
  return true;
}

/**
 * Bricht eine Aufgabe ab: wartende/offene Schritte werden abgebrochen,
 * laufende Schritte bekommen ein Abbruch-Signal (der Runner sollte es
 * an fetch/Router weitergeben) und ihr Ergebnis wird verworfen.
 */
export function cancelTask(board: TaskBoard, taskId: string): boolean {
  const task = board.getTask(taskId);
  if (!task) return false;
  if (
    task.status === 'erledigt' ||
    task.status === 'fehlgeschlagen' ||
    task.status === 'abgebrochen'
  ) {
    return false;
  }
  board.markCancelled(taskId);
  board.abortRunningSteps(taskId);
  for (const step of task.schritte) {
    if (
      step.status === 'offen' ||
      step.status === 'geplant' ||
      step.status === 'wartet-auf-freigabe'
    ) {
      step.status = 'abgebrochen';
      step.fehler = 'Abgebrochen – der Schritt wurde nicht ausgeführt.';
    }
  }
  task.status = 'abgebrochen';
  task.ergebnis = summarizeTask(task);
  return true;
}

// ---------------------------------------------------------------------------
// HUD-Karten-Daten
// ---------------------------------------------------------------------------

export type AgentCardStatus =
  | 'bereit'
  | 'arbeitet'
  | 'wartet'
  | 'fertig'
  | 'fehler';

export interface AgentCard {
  agentId: AgentId;
  name: string;
  emoji: string;
  status: AgentCardStatus;
  /** Beschreibung des laufenden/wartenden Schritts, falls vorhanden. */
  aktuelleAufgabe?: string;
  /** Ehrlich berechnet: erledigte Schritte / alle Schritte des Agenten. */
  fortschrittProzent: number;
  schritteGesamt: number;
  schritteErledigt: number;
  schritteFehlgeschlagen: number;
  needsApproval: boolean;
}

/** Liefert pro Agent eine HUD-Karte mit ehrlichem Fortschritt. */
export function agentCards(board: TaskBoard): AgentCard[] {
  return AGENTS.map((agent) => {
    const schritte: Step[] = [];
    for (const task of board.listTasks()) {
      for (const step of task.schritte) {
        if (step.agentId === agent.id) schritte.push(step);
      }
    }
    const erledigt = schritte.filter((s) => s.status === 'erledigt').length;
    const fehlgeschlagen = schritte.filter(
      (s) => s.status === 'fehlgeschlagen',
    ).length;
    const laufend = schritte.find((s) => s.status === 'laeuft');
    const wartend = schritte.find((s) => s.status === 'wartet-auf-freigabe');

    let status: AgentCardStatus = 'bereit';
    if (laufend) status = 'arbeitet';
    else if (wartend) status = 'wartet';
    else if (schritte.length > 0 && erledigt === schritte.length)
      status = 'fertig';
    else if (fehlgeschlagen > 0) status = 'fehler';

    const aktuelleAufgabe = laufend?.beschreibung ?? wartend?.beschreibung;

    return {
      agentId: agent.id,
      name: agent.name,
      emoji: agent.emoji,
      status,
      ...(aktuelleAufgabe ? { aktuelleAufgabe } : {}),
      fortschrittProzent:
        schritte.length === 0
          ? 0
          : Math.round((erledigt / schritte.length) * 100),
      schritteGesamt: schritte.length,
      schritteErledigt: erledigt,
      schritteFehlgeschlagen: fehlgeschlagen,
      needsApproval: agent.needsApproval,
    };
  });
}

// ---------------------------------------------------------------------------
// Zusammenfassung (ehrlicher deutscher Bericht)
// ---------------------------------------------------------------------------

/** Erzeugt einen ehrlichen Bericht: erledigt, Quellen, Fehler – ohne Beschönigung. */
export function summarizeTask(task: Task): string {
  const zeilen: string[] = [];
  zeilen.push(`Aufgabe: ${task.titel}`);
  zeilen.push(`Ziel: ${task.ziel}`);

  const erledigt = task.schritte.filter((s) => s.status === 'erledigt');
  const fehlgeschlagen = task.schritte.filter(
    (s) => s.status === 'fehlgeschlagen',
  );
  const wartend = task.schritte.filter(
    (s) => s.status === 'wartet-auf-freigabe',
  );
  const abgebrochen = task.schritte.filter((s) => s.status === 'abgebrochen');
  const offen = task.schritte.filter(
    (s) => s.status === 'offen' || s.status === 'geplant' || s.status === 'laeuft',
  );

  if (task.schritte.length === 0) {
    zeilen.push('Es wurden keine Schritte geplant.');
    return zeilen.join('\n');
  }

  if (erledigt.length === task.schritte.length) {
    zeilen.push('Ergebnis: Alle Schritte sind erledigt.');
  } else if (task.status === 'abgebrochen') {
    zeilen.push('Ergebnis: Die Aufgabe wurde abgebrochen.');
  } else if (wartend.length > 0) {
    zeilen.push('Ergebnis: Die Aufgabe wartet auf deine Freigabe.');
  } else if (fehlgeschlagen.length > 0) {
    zeilen.push(
      'Ergebnis: Die Aufgabe ist nicht vollständig erledigt – siehe Fehler unten.',
    );
  } else {
    zeilen.push('Ergebnis: Die Aufgabe ist noch nicht abgeschlossen.');
  }

  if (erledigt.length > 0) {
    zeilen.push('', 'Erledigt:');
    for (const step of erledigt) {
      const agent = getAgent(step.agentId);
      zeilen.push(`• ${agent.emoji} ${agent.name}: ${step.beschreibung}`);
      if (step.ergebnis?.text) {
        zeilen.push(`  ${step.ergebnis.text}`);
      }
      if (step.ergebnis && step.ergebnis.sources.length > 0) {
        zeilen.push('  Quellen:');
        for (const quelle of step.ergebnis.sources) {
          zeilen.push(
            quelle.ref
              ? `  - ${quelle.label} (${quelle.ref})`
              : `  - ${quelle.label}`,
          );
        }
      }
    }
  }

  if (wartend.length > 0) {
    zeilen.push('', 'Wartet auf deine Freigabe:');
    for (const step of wartend) {
      const agent = getAgent(step.agentId);
      zeilen.push(`• ${agent.emoji} ${agent.name}: ${step.beschreibung}`);
    }
  }

  if (fehlgeschlagen.length > 0) {
    zeilen.push('', 'Fehlgeschlagen (ehrlich, ohne Beschönigung):');
    for (const step of fehlgeschlagen) {
      const agent = getAgent(step.agentId);
      zeilen.push(
        `• ${agent.emoji} ${agent.name}: ${step.beschreibung} – ${step.fehler ?? 'Konnte nicht ausgeführt werden.'}`,
      );
    }
  }

  if (abgebrochen.length > 0) {
    zeilen.push('', 'Abgebrochen:');
    for (const step of abgebrochen) {
      const agent = getAgent(step.agentId);
      zeilen.push(`• ${agent.emoji} ${agent.name}: ${step.beschreibung}`);
    }
  }

  if (offen.length > 0) {
    zeilen.push('', 'Noch offen:');
    for (const step of offen) {
      const agent = getAgent(step.agentId);
      zeilen.push(`• ${agent.emoji} ${agent.name}: ${step.beschreibung}`);
    }
  }

  return zeilen.join('\n');
}
