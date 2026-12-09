/**
 * Programmierer 2.0 (Phase 6, Paket 6) für Habibi Jarvis.
 * Engine-Auswahl OpenHands/OpenCode, OpenCode-Konfiguration mit lokalem
 * Ollama-Modell + Superpowers, MCP-Registry, Website-Workflow mit
 * Screenshot-Vergleich und Lighthouse. Jede Ausführung braucht Freigabe;
 * Deploy nur mit separater Freigabe.
 */

export type EngineId = 'openhands' | 'opencode';

export interface EngineInfo {
  id: EngineId;
  label: string;
  license: string;
  arm64: string;
  note: string;
}

export const ENGINES: EngineInfo[] = [
  { id: 'openhands', label: 'OpenHands', license: 'MIT', arm64: 'läuft (Docker/WSL2)', note: 'Bestehende Jarvis-Engine, gut für größere Aufgaben.' },
  { id: 'opencode', label: 'OpenCode', license: 'MIT', arm64: 'nativ (ARM64-Desktop + CLI)', note: 'Claude-Code-Ersatz ohne Abo; lokales Ollama-Modell oder Gratis-Modelle mit Tageslimits.' },
];

/** Injizierbarer Verfügbarkeits-Check (in der App: Prozess-/Datei-Prüfung). */
export type AvailabilityFn = (engine: EngineId) => Promise<boolean> | boolean;

export interface EngineChoice {
  engine: EngineId | null;
  message: string;
}

export async function chooseEngine(preferred: EngineId, isAvailable: AvailabilityFn): Promise<EngineChoice> {
  if (await isAvailable(preferred)) return { engine: preferred, message: `${ENGINES.find((e) => e.id === preferred)?.label} ist verfügbar und wird genutzt.` };
  const other: EngineId = preferred === 'opencode' ? 'openhands' : 'opencode';
  if (await isAvailable(other)) return { engine: other, message: `${preferred} ist nicht installiert – ${other} wird genutzt. Installation von ${preferred} nur mit deiner Freigabe.` };
  return { engine: null, message: 'Keine Programmier-Engine installiert. Bitte OpenCode (ARM64-Installer) oder OpenHands installieren – ich installiere nichts ohne deine Freigabe.' };
}

// ---------------------------------------------------------------------------
// OpenCode-Konfiguration (lokales Ollama + Superpowers)
// ---------------------------------------------------------------------------

export const SUPERPOWERS_SKILLS = ['brainstorming', 'writing-plans', 'test-driven-development', 'systematic-debugging', 'code-review', 'verification-before-completion'];

export interface OpenCodeConfig {
  provider: 'ollama';
  baseUrl: string;
  model: string;
  skills: string[];
  privacyNote: string;
}

export function openCodeConfig(model = 'qwen3:8b'): OpenCodeConfig {
  return { provider: 'ollama', baseUrl: 'http://localhost:11434/v1', model, skills: [...SUPERPOWERS_SKILLS], privacyNote: 'Lokales Modell: Code und private Inhalte verlassen den Laptop nicht. Gratis-Cloud-Modelle (Zen) nur für unkritischen Code – sie haben Tageslimits und eigene Datenschutz-Regeln.' };
}

// ---------------------------------------------------------------------------
// MCP-Server-Registry
// ---------------------------------------------------------------------------

export interface McpServer {
  id: string;
  label: string;
  command: string;
  license: string;
  purpose: string;
  limitNote: string | null;
  localOnly: boolean;
}

export const MCP_SERVERS: McpServer[] = [
  { id: 'playwright', label: 'Playwright MCP (Microsoft)', command: 'npx @playwright/mcp@latest', license: 'Apache-2.0', purpose: 'Browser über den Accessibility-Baum steuern (Webseiten testen).', limitNote: null, localOnly: true },
  { id: 'context7', label: 'Context7 MCP (Upstash)', command: 'npx -y @upstash/context7-mcp', license: 'MIT', purpose: 'Aktuelle Library-Dokumentation für den Coding-Agenten.', limitNote: 'Hosted-API hat ein Free-Limit; bei Erreichen ehrlich pausieren statt umgehen. Nicht offline.', localOnly: false },
];

// ---------------------------------------------------------------------------
// Projekt-Vorlagen
// ---------------------------------------------------------------------------

export interface ProjectTemplate {
  id: string;
  label: string;
  description: string;
  starterFiles: string[];
}

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  { id: 'kunden-webseite', label: 'Webseite für Kunden', description: 'Firmen-Webseite mit Referenz-Design, Seite für Seite gebaut, lokale Vorschau.', starterFiles: ['design.md', 'index.html', 'styles.css'] },
  { id: 'lern-app', label: 'Lern-App', description: 'Kleine Lern-App (z. B. Pflege-Lernkarten) mit Fortschritt.', starterFiles: ['index.html', 'app.js', 'data.json'] },
  { id: 'programm', label: 'Programm', description: 'Freies Programm/Skript nach Aufgabe.', starterFiles: ['README.md', 'main.ts'] },
];

// ---------------------------------------------------------------------------
// Website-Workflow (Zustandsmaschine, jede Ausführung mit Freigabe)
// ---------------------------------------------------------------------------

export type WorkflowStep = 'referenz' | 'design' | 'seiten-bauen' | 'screenshot-vergleich' | 'lighthouse' | 'deploy-freigabe' | 'deploy' | 'fertig' | 'abgebrochen';

export interface ScreenshotDiff {
  /** Anteil unterschiedlicher Pixel 0..1 (injizierbar berechnet). */
  diffRatio: number;
  threshold: number;
  passed: boolean;
  message: string;
}

export type ScreenshotFn = (url: string) => Promise<string>;
export type DiffFn = (referenceShot: string, currentShot: string) => Promise<number> | number;

export function evaluateScreenshotDiff(diffRatio: number, threshold = 0.08): ScreenshotDiff {
  const passed = diffRatio <= threshold;
  return { diffRatio, threshold, passed, message: passed ? `Screenshot stimmt mit der Referenz überein (${(diffRatio * 100).toFixed(1)} % Abweichung, erlaubt ${(threshold * 100).toFixed(0)} %).` : `Screenshot weicht zu stark ab (${(diffRatio * 100).toFixed(1)} % > ${(threshold * 100).toFixed(0)} %). Die Seite wird überarbeitet, nicht schöngeredet.` };
}

export interface LighthouseScores {
  performance: number;
  accessibility: number;
  bestPractices: number;
  seo: number;
}

export function evaluateLighthouse(scores: LighthouseScores): { ok: boolean; message: string } {
  const weak: string[] = [];
  if (scores.performance < 70) weak.push(`Performance ${scores.performance}`);
  if (scores.accessibility < 80) weak.push(`Barrierefreiheit ${scores.accessibility}`);
  if (scores.bestPractices < 80) weak.push(`Best Practices ${scores.bestPractices}`);
  if (scores.seo < 80) weak.push(`SEO ${scores.seo}`);
  return weak.length === 0
    ? { ok: true, message: `Lighthouse ist gut (Performance ${scores.performance}, Barrierefreiheit ${scores.accessibility}, Best Practices ${scores.bestPractices}, SEO ${scores.seo}).` }
    : { ok: false, message: `Lighthouse zeigt Schwächen: ${weak.join(', ')}. Vor dem Deploy verbessern oder bewusst so freigeben.` };
}

export class WebsiteWorkflow {
  step: WorkflowStep = 'referenz';
  readonly history: string[] = [];
  private runApproved = false;
  private deployApproved = false;
  pages: string[] = [];

  constructor(readonly projectName: string, readonly engine: EngineId) {}

  private go(step: WorkflowStep, note: string): void {
    this.step = step;
    this.history.push(`${step}: ${note}`);
  }

  /** Jede Engine-Ausführung braucht vorher eine Freigabe. */
  approveRun(byUser: boolean): { ok: boolean; message: string } {
    if (!byUser) return { ok: false, message: 'Keine Freigabe – die Engine startet nicht.' };
    this.runApproved = true;
    return { ok: true, message: 'Ausführung freigegeben (nur lokal, keine Veröffentlichung).' };
  }

  setReference(reference: string): { ok: boolean; message: string } {
    if (this.step !== 'referenz') return { ok: false, message: 'Referenz ist schon gesetzt.' };
    if (!reference.trim()) return { ok: false, message: 'Bitte eine Referenz angeben (Link oder Beschreibung).' };
    this.go('design', `Referenz: ${reference.slice(0, 80)}`);
    return { ok: true, message: 'Referenz gespeichert. Als Nächstes entsteht die design.md.' };
  }

  createDesignMd(colors: string[], fonts: string[]): { ok: boolean; message: string; designMd?: string } {
    if (this.step !== 'design') return { ok: false, message: 'design.md ist jetzt nicht dran.' };
    if (!this.runApproved) return { ok: false, message: 'Keine Freigabe für die Engine-Ausführung. Bitte erst freigeben.' };
    const designMd = `# Design – ${this.projectName}\n\nFarben: ${colors.join(', ')}\nSchriften: ${fonts.join(', ')}\nRegel: Jede Seite folgt dieser design.md; Abweichungen werden im Screenshot-Vergleich sichtbar.`;
    this.go('seiten-bauen', 'design.md erstellt');
    return { ok: true, message: 'design.md ist erstellt. Jetzt werden die Seiten gebaut.', designMd };
  }

  buildPage(pageName: string): { ok: boolean; message: string } {
    if (this.step !== 'seiten-bauen') return { ok: false, message: 'Seiten bauen ist jetzt nicht dran.' };
    if (!this.runApproved) return { ok: false, message: 'Keine Freigabe – nichts wird gebaut.' };
    this.pages.push(pageName);
    return { ok: true, message: `Seite „${pageName}“ gebaut (lokal). Fertig mit allen Seiten? Dann Screenshot-Vergleich starten.` };
  }

  async compareScreenshot(url: string, referenceShot: string, screenshot: ScreenshotFn, diff: DiffFn): Promise<ScreenshotDiff & { ok: boolean }> {
    if (this.step === 'seiten-bauen') this.go('screenshot-vergleich', 'Vergleich gestartet');
    if (this.step !== 'screenshot-vergleich') return { ok: false, ...evaluateScreenshotDiff(1), message: 'Screenshot-Vergleich ist jetzt nicht dran.' };
    const current = await screenshot(url);
    const result = evaluateScreenshotDiff(await diff(referenceShot, current));
    if (result.passed) this.go('lighthouse', result.message);
    else this.go('seiten-bauen', result.message);
    return { ok: result.passed, ...result };
  }

  checkLighthouse(scores: LighthouseScores): { ok: boolean; message: string } {
    if (this.step !== 'lighthouse') return { ok: false, message: 'Lighthouse ist jetzt nicht dran.' };
    const result = evaluateLighthouse(scores);
    this.go('deploy-freigabe', result.message);
    return { ok: true, message: `${result.message} Deploy braucht jetzt deine separate Freigabe.` };
  }

  /** Deploy nur mit separater, ausdrücklicher Freigabe. */
  approveDeploy(byUser: boolean): { ok: boolean; message: string } {
    if (this.step !== 'deploy-freigabe') return { ok: false, message: 'Deploy-Freigabe ist jetzt nicht dran.' };
    if (!byUser) {
      this.go('abgebrochen', 'Deploy abgelehnt – Seite bleibt lokal');
      return { ok: false, message: 'Deploy abgelehnt. Die Webseite bleibt lokal und wird nicht veröffentlicht.' };
    }
    this.deployApproved = true;
    this.go('deploy', 'Deploy freigegeben');
    return { ok: true, message: 'Deploy freigegeben.' };
  }

  deploy(): { ok: boolean; message: string } {
    if (!this.deployApproved || this.step !== 'deploy') return { ok: false, message: 'Kein Deploy ohne separate Freigabe. Die Seite bleibt lokal.' };
    this.go('fertig', 'Deploy-Auftrag erstellt');
    return { ok: true, message: 'Deploy-Auftrag ist bereit (Vercel). Nach dem Deploy die echte URL prüfen und melden.' };
  }
}
