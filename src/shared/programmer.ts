// 0.97: „Programmierer“ – OpenHands (Agent Canvas) als lokales Programmier-Modul.
// Reine Logik (ohne Electron/Docker-Zugriff), damit sie mit Tests prüfbar ist.
// Sicherheitsregeln:
// - OpenHands bekommt NUR den gewählten Arbeitsordner gemountet (niemals das ganze Home,
//   niemals den Jarvis-Quellcode ohne ausdrückliche Ordnerwahl + Freigabe).
// - Kein Lauf ohne Freigabe-Karte mit exakter Aufgabe + Arbeitsordner + Modell.
// - Kein Veröffentlichen/Deploy – die Vorlagen verbieten das ausdrücklich.
// - Der Modell-Schlüssel wird nie in Befehlen/Logzeilen ausgegeben; er geht nur als
//   Umgebungsvariable (ohne Wert im Argument) an den lokalen Container.

export const OH_IMAGE = 'ghcr.io/openhands/agent-canvas:latest';
export const OH_CONTAINER = 'jarvis-openhands';
export const OH_VOLUME = 'openhands-data';
export const OH_PORT = 8000;
export const OH_CONTAINER_WORKSPACE = '/projects';
export const DEFAULT_WORKSPACE_NAME = 'Jarvis-Projekte';

export interface ProgrammerStatus {
  docker: boolean; // Docker-Dienst antwortet
  image: boolean; // OpenHands-Image vorhanden
  container: boolean; // Container läuft
  api: boolean; // OpenHands-Oberfläche/API antwortet lokal
  modelSet: boolean; // Modell-Schlüssel im Tresor vorhanden
  model: string; // LiteLLM-Modellname (ohne Schlüssel)
  workspace: string; // gewählter Arbeitsordner (Windows-Pfad)
  running: boolean; // läuft gerade eine Aufgabe?
}

export interface ProjectInfo {
  name: string; // Ordnername im Arbeitsordner
  files: number; // Anzahl Dateien (begrenzt gezählt)
  hasIndex: boolean; // index.html vorhanden (Vorschau möglich)
  changed: number; // zuletzt geändert (ms)
}

export interface RunResult {
  ok: boolean;
  summary: string;
  files: string[]; // erstellte/geänderte Dateien (relativ zum Projektordner)
  logTail: string;
  project: string;
}

/** LiteLLM-Modellname für Gemini aus Jarvis' Provider-Konfiguration. */
export function litellmModel(geminiModel: string | undefined | null): string {
  const m = (geminiModel ?? '').trim() || 'gemini-3.8-flash';
  return m.startsWith('gemini/') ? m : `gemini/${m}`;
}

/** Ordnername für ein neues Projekt: nur Kleinbuchstaben, Zahlen und Bindestrich. */
export function projectSlug(raw: string): string {
  const s = raw
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return s || 'projekt';
}

/**
 * Darf dieser Ordner als Arbeitsordner gemountet werden?
 * Verboten: Laufwerks-Wurzel, Windows-Ordner, das ganze Home-Verzeichnis selbst
 * (Unterordner des Homes sind erlaubt), Jarvis-AppData.
 * Der Jarvis-Quellcode ist nur erlaubt, wenn er ausdrücklich per Dialog gewählt wurde
 * (explicit=true) – die Freigabe-Karte zeigt den Ordner dann noch einmal.
 */
export function workspaceAllowed(winPath: string, homeDir: string, explicit = false): { ok: boolean; why?: string } {
  const norm = (p: string) => p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();
  const p = norm(winPath);
  const home = norm(homeDir);
  if (!/^[a-z]:\\/.test(p)) return { ok: false, why: 'Bitte einen Ordner auf einer lokalen Festplatte wählen.' };
  if (/^[a-z]:$/.test(p) || p.split('\\').length < 2) return { ok: false, why: 'Die ganze Festplatte darf nicht als Arbeitsordner dienen.' };
  if (p === home) return { ok: false, why: 'Das ganze Benutzerkonto darf nicht freigegeben werden. Bitte einen Unterordner wählen.' };
  if (p.startsWith('c:\\windows')) return { ok: false, why: 'Der Windows-Ordner darf nicht als Arbeitsordner dienen.' };
  if (p.includes('\\appdata\\')) return { ok: false, why: 'AppData darf nicht als Arbeitsordner dienen (dort liegen Jarvis-Daten und Schlüssel).' };
  if (!explicit && (p.includes('habibi jarvis') || p.includes('habibi-desktop'))) {
    return { ok: false, why: 'Der Jarvis-Quellcode wird nur freigegeben, wenn du ihn ausdrücklich im Ordner-Dialog auswählst.' };
  }
  return { ok: true };
}

/** Projektordner muss direkt im Arbeitsordner liegen (kein Ausbruch per .. oder Unterpfad). */
export function projectPathOk(workspace: string, projectName: string): boolean {
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(projectName)) return false;
  const w = workspace.replace(/\//g, '\\').replace(/\\+$/, '');
  return w.length > 2;
}

/**
 * Docker-Argumente für den OpenHands-Container.
 * Wichtig: Der Schlüssel steht NICHT in den Argumenten – `-e GEMINI_API_KEY` (ohne Wert)
 * übernimmt ihn aus der Prozess-Umgebung, die der Hauptprozess setzt. So taucht er in
 * keiner Befehlszeile und in keinem Protokoll auf.
 */
export function dockerRunArgs(workspaceWin: string, model: string): string[] {
  return [
    'run',
    '-d',
    '--name',
    OH_CONTAINER,
    '--pull=never',
    '-p',
    `127.0.0.1:${OH_PORT}:8000`,
    '-e',
    'AGENT_CANVAS_ALLOW_LAN_SESSION_KEY=true',
    '-e',
    'GEMINI_API_KEY',
    '-e',
    'LLM_API_KEY',
    '-e',
    `LLM_MODEL=${model}`,
    '-v',
    `${OH_VOLUME}:/home/openhands/.openhands`,
    '-v',
    `${workspaceWin}:${OH_CONTAINER_WORKSPACE}`,
    OH_IMAGE
  ];
}

/** Docker-Status aus `docker ps --format`-Zeilen lesen (Mock-freundlich). */
export function parseContainerRunning(psOut: string): boolean {
  return psOut
    .split(/\r?\n/)
    .some((l) => l.trim() === OH_CONTAINER || l.includes(`\t${OH_CONTAINER}`) || l.endsWith(OH_CONTAINER));
}

export function parseImagePresent(imagesOut: string): boolean {
  return imagesOut.split(/\r?\n/).some((l) => l.includes('openhands/agent-canvas'));
}

export type TemplateId = 'webseite' | 'lernapp' | 'programm';

export interface Template {
  id: TemplateId;
  label: string;
  hint: string;
  defaultProject: string;
  task: string;
}

const COMMON_RULES = [
  'Arbeite nur im aktuellen Projektordner.',
  'Veröffentliche nichts, lade nichts hoch und installiere keine Pakete aus dem Internet.',
  'Nutze keine externen Schriften, Tracker oder fremden Server; nur System-Schriften.',
  'Alle sichtbaren Texte auf Deutsch, in einfachem, freundlichem Deutsch.',
  'Am Ende: kurze Zusammenfassung, welche Dateien du erstellt hast.'
].join(' ');

export const TEMPLATES: Template[] = [
  {
    id: 'webseite',
    label: 'Webseite erstellen',
    hint: 'Eine persönliche Webseite als HTML/CSS (lokal, ohne Internet).',
    defaultProject: 'meine-webseite',
    task:
      'Erstelle eine persönliche Webseite (index.html + style.css, bei Bedarf script.js) mit modernem dunklem Design in Blau/Cyan, handytauglich. ' +
      'Inhalte: Startseite mit dem Leitsatz „Leben verstehen. Menschen helfen. Zukunft bauen.“; Abschnitt „Über mich“ (Pflegeausbildung, Leben in Deutschland, mein KI-Assistent Habibi Jarvis – nur allgemeine Texte); ' +
      'Abschnitt „Gedanken über das Leben“ mit drei kurzen Beispieltexten (was Leben bedeutet, warum wir leben, Leben genießen – egal wo man ist), klar als editierbare Platzhalter markiert; ' +
      'Abschnitt „Projekte“ (Habibi Jarvis mit seinen Fähigkeiten, Pflege-Lernkarten als zweites Projekt); Abschnitt „Kontakt“ mit dem Platzhalter „Kontakt über Instagram“ (kein echter Link, keine privaten Daten). ' +
      'Datenschutz: nichts über Familie, keine anderen Menschen, keine erfundenen Personen oder Fakten, keine Adresse, keine Telefonnummer. ' +
      COMMON_RULES
  },
  {
    id: 'lernapp',
    label: 'Lern-App erstellen',
    hint: 'Eine kleine Web-App zum Lernen (lokal im Browser).',
    defaultProject: 'pflege-lernkarten',
    task:
      'Erstelle eine Lernkarten-Web-App (index.html + style.css + app.js, keine externen Abhängigkeiten): Karten anlegen, bearbeiten und löschen; ' +
      'Kategorien Anatomie, Pflegepraxis und Fachbegriffe; Lernmodus mit Karte umdrehen und „gewusst / nicht gewusst“; Fortschritt im localStorage des Browsers; Suche über alle Karten. ' +
      'Lege 10 einfache, fachlich korrekte Beispielkarten zur Pflege an (z. B. Blutdruck-Normalwerte, Puls, Temperatur, Dekubitus-Prophylaxe, Händedesinfektion), klar als Beispiele markiert und löschbar. ' +
      'Nur Lerninhalte, keine medizinischen Ratschläge an Patienten, keine Patientengeschichten, keine anderen Menschen. ' +
      COMMON_RULES
  },
  {
    id: 'programm',
    label: 'Programm/Skript erstellen',
    hint: 'Freie Aufgabe: beschreibe selbst, was gebaut werden soll.',
    defaultProject: 'mein-projekt',
    task: 'Erstelle ein kleines Programm nach dieser Beschreibung: (hier deine Aufgabe eintragen). ' + COMMON_RULES
  }
];

export function templateById(id: string): Template | null {
  return TEMPLATES.find((t) => t.id === id) ?? null;
}

/**
 * Freigabe-Gate: Ein Lauf darf nur starten, wenn die Freigabe-Karte mit exakt dieser
 * Aufgabe, diesem Projektordner und diesem Modell bestätigt wurde. Jede Änderung an
 * Aufgabe/Projekt/Modell macht die Freigabe ungültig.
 */
export interface Approval {
  task: string;
  project: string;
  model: string;
  workspace: string;
}

export function approvalMatches(a: Approval | null, b: Approval): boolean {
  if (!a) return false;
  return a.task === b.task && a.project === b.project && a.model === b.model && a.workspace === b.workspace;
}

/** Ausführbarer Aufgabentext: Vorlage + Projektordner-Kontext für OpenHands. */
export function buildRunTask(task: string, project: string): string {
  return [
    `Du arbeitest im Ordner /projects/${project} (das ist dein Arbeitsordner für diese Aufgabe).`,
    'Erstelle alle Dateien direkt in diesem Ordner.',
    '',
    task.trim()
  ].join('\n');
}

/** Ergebnis-Zusammenfassung aus OpenHands-Ereignissen ziehen (letzte Agenten-Nachricht). */
export function summarizeEvents(events: unknown): string {
  if (!Array.isArray(events)) return '';
  let last = '';
  for (const e of events) {
    const ev = e as Record<string, unknown>;
    const text = extractEventText(ev);
    if (text) last = text;
  }
  return last.slice(0, 2000);
}

export function extractEventText(ev: Record<string, unknown>): string {
  const fromContent = (content: unknown): string => {
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) {
      return content
        .map((c) => (c && typeof c === 'object' && typeof (c as Record<string, unknown>).text === 'string' ? String((c as Record<string, unknown>).text) : ''))
        .filter(Boolean)
        .join(' ');
    }
    return '';
  };
  const direct = fromContent(ev.content);
  if (direct) return direct;
  // OpenHands MessageEvent: Text steht in llm_message.content
  const llm = ev.llm_message as Record<string, unknown> | undefined;
  const fromLlm = llm ? fromContent(llm.content) : '';
  if (fromLlm) return fromLlm;
  if (typeof ev.message === 'string') return ev.message;
  if (typeof ev.text === 'string') return ev.text;
  // Fehlerereignisse tragen die Meldung in detail
  if (typeof ev.detail === 'string') return ev.detail;
  return '';
}

/** Ist das Ereignis ein vorübergehender Fehler, bei dem ein zweiter Versuch sinnvoll ist? */
export function isRetryableError(ev: Record<string, unknown>): boolean {
  if (ev.kind !== 'ConversationErrorEvent') return false;
  const c = ev.classification as Record<string, unknown> | undefined;
  if (c && c.retryable === true) return true;
  const detail = typeof ev.detail === 'string' ? ev.detail : '';
  return /503|UNAVAILABLE|high demand|ServiceUnavailable/i.test(detail);
}

/** Ausführlicher Name eines Werkzeugs aus einem ActionEvent (z. B. FileEditorTool). */
export function eventToolName(ev: Record<string, unknown>): string {
  if (typeof ev.tool_name === 'string' && ev.tool_name) return ev.tool_name;
  const action = ev.action as Record<string, unknown> | undefined;
  if (action && typeof action.kind === 'string') return action.kind.replace(/Action$/, '');
  return '';
}

/** Fortschrittszeile fürs Panel aus einem Ereignis (kurz, ohne Geheimnisse). */
export function eventLine(ev: Record<string, unknown>): string {
  const kind = String(ev.kind ?? ev.type ?? ev.source ?? 'Ereignis');
  const text = extractEventText(ev).replace(/\s+/g, ' ').slice(0, 140);
  const tool = eventToolName(ev) || (typeof ev.tool === 'string' ? ev.tool : '');
  if (kind === 'ConversationErrorEvent') return `Fehler: ${text || 'unbekannt'}`;
  if (tool) return `Werkzeug: ${tool}${text ? ' – ' + text : ''}`;
  if (kind === 'MessageEvent') return text ? `OpenHands: ${text}` : 'OpenHands arbeitet …';
  return text ? `${kind}: ${text}` : kind;
}
