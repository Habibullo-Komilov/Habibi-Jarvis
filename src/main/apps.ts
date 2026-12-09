// Programme aus dem Windows-Startmenü finden und öffnen (nur Verknüpfungen des Startmenüs + feste Windows-Werkzeuge).
import fs from 'node:fs';
import path from 'node:path';
import { findApps, isCancel, isUsefulShortcut, parseOpenApp, pickChoice, type AppEntry } from '../shared/apps';
import { isSafeWebUrl, type WebLink } from '../shared/desktopConfig';

/** 0.69: „öffne YouTube“ – Web-Link nach Name (groß/klein, Leer-/Bindestriche egal) */
export function findWebLink(wanted: string, links: WebLink[]): WebLink | null {
  const norm = (s: string) => s.toLowerCase().replace(/[\s._-]+/g, '');
  const w = norm(wanted.replace(/^(?:die\s+|der\s+|das\s+)?(?:webseite|seite|website)\s+/i, '').replace(/\s+(?:im\s+browser|webseite|seite)$/i, ''));
  if (!w) return null;
  return links.find((l) => norm(l.name) === w && isSafeWebUrl(l.url)) ?? null;
}

export function startMenuDirs(env = process.env) {
  return [
    path.join(env.APPDATA ?? '', 'Microsoft', 'Windows', 'Start Menu', 'Programs'),
    path.join(env.ProgramData ?? 'C:\\ProgramData', 'Microsoft', 'Windows', 'Start Menu', 'Programs')
  ];
}

/** Startmenü durchsuchen (bis 3 Ordner tief, ohne „Autostart“) */
export function scanStartMenu(dirs: string[]): AppEntry[] {
  const out: AppEntry[] = [];
  const walk = (dir: string, depth: number) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < 3 && !/^(startup|autostart)$/i.test(e.name)) walk(full, depth + 1);
      } else if (/\.lnk$/i.test(e.name)) {
        const name = e.name.replace(/\.lnk$/i, '');
        if (isUsefulShortcut(name)) out.push({ name, target: full });
      }
    }
  };
  for (const d of dirs) walk(d, 0);
  return out;
}

const windir = process.env.SystemRoot ?? 'C:\\Windows';
/** Feste Windows-Werkzeuge (nicht immer als Verknüpfung im Startmenü) */
export const BUILTIN_APPS: AppEntry[] = [
  { name: 'Rechner', target: path.join(windir, 'System32', 'calc.exe') },
  { name: 'Editor', target: path.join(windir, 'System32', 'notepad.exe') },
  { name: 'Explorer', target: path.join(windir, 'explorer.exe') },
  { name: 'Windows-Einstellungen', target: 'ms-settings:' }
];

export interface AppLauncherDeps {
  dirs?: string[];
  /** Öffnet eine Datei/Verknüpfung – liefert '' bei Erfolg, sonst Fehlertext (wie Electron shell.openPath) */
  openPath: (p: string) => Promise<string>;
  openExternal: (url: string) => Promise<void>;
  /** 0.69: Web-Links des Jarvis-Desktops (Rückfall, wenn kein Programm gefunden wird) */
  webLinks?: () => WebLink[];
  log: (...a: unknown[]) => void;
  clock?: () => number;
}

/** Erkennt „öffne …“, sucht das Programm, öffnet es oder fragt nach. Antwort = Satz für Jarvis (oder null = kein Programm-Befehl). */
export class AppLauncher {
  private cache: { at: number; apps: AppEntry[] } | null = null;
  private pending: { at: number; options: AppEntry[] } | null = null;
  private clock: () => number;
  constructor(private deps: AppLauncherDeps) {
    this.clock = deps.clock ?? (() => Date.now());
  }

  apps(): AppEntry[] {
    if (!this.cache || this.clock() - this.cache.at > 10 * 60_000) {
      this.cache = { at: this.clock(), apps: [...scanStartMenu(this.deps.dirs ?? startMenuDirs()), ...BUILTIN_APPS] };
    }
    return this.cache.apps;
  }

  private async open(app: AppEntry): Promise<string> {
    try {
      if (/^ms-settings:/.test(app.target)) await this.deps.openExternal(app.target);
      else {
        const err = await this.deps.openPath(app.target);
        if (err) throw new Error(err);
      }
      this.deps.log('Programm geöffnet:', app.name);
      return `Ich öffne ${app.name}.`;
    } catch (e) {
      this.deps.log('Programm konnte nicht geöffnet werden:', app.name, (e as Error).message);
      return `${app.name} konnte nicht gestartet werden: ${(e as Error).message}`;
    }
  }

  async handle(text: string): Promise<string | null> {
    return (await this.handleDetailed(text))?.text ?? null;
  }

  /** F1a: Könnte dieser Satz ein Programm-Befehl sein (oder die Antwort auf „Welches meinst du?“)? – ohne etwas zu verändern */
  mightHandle(text: string): boolean {
    return (!!this.pending && this.clock() - this.pending.at < 60_000) || parseOpenApp(text) !== null;
  }

  /** Wie handle(), aber mit Ergebnis-Art (für das Fähigkeiten-Register: Erfolg/Fehler/Rückfrage). */
  async handleDetailed(text: string): Promise<{ kind: 'opened' | 'failed' | 'notfound' | 'ask' | 'cancel'; text: string; app?: string } | null> {
    // Antwort auf „Welches meinst du?“ (innerhalb von 60 s)
    if (this.pending && this.clock() - this.pending.at < 60_000) {
      if (isCancel(text) && text.trim().split(/\s+/).length <= 5) {
        this.pending = null;
        this.deps.log('Programm-Auswahl abgebrochen');
        return { kind: 'cancel', text: 'Okay, ich öffne nichts.' };
      }
      const choice = pickChoice(text, this.pending.options);
      if (choice) {
        this.pending = null;
        return this.openDetailed(choice);
      }
    }
    this.pending = null;
    const wanted = parseOpenApp(text);
    if (!wanted) return null;
    const hits = findApps(wanted, this.apps());
    if (!hits.length) {
      // 0.69: kein Programm, aber ein bekannter Web-Link → im Browser öffnen
      const web = this.deps.webLinks ? findWebLink(wanted, this.deps.webLinks()) : null;
      if (web) {
        try {
          await this.deps.openExternal(web.url);
          this.deps.log('Webseite geöffnet:', web.name);
          return { kind: 'opened', text: `Ich öffne ${web.name} im Browser.`, app: web.name };
        } catch (e) {
          return { kind: 'failed', text: `${web.name} konnte nicht geöffnet werden: ${(e as Error).message}`, app: web.name };
        }
      }
      this.deps.log('Programm nicht gefunden');
      return { kind: 'notfound', text: `Ich habe kein Programm „${wanted}“ in deinem Startmenü gefunden.` };
    }
    if (hits.length === 1) return this.openDetailed(hits[0]);
    const options = hits.slice(0, 4);
    this.pending = { at: this.clock(), options };
    return { kind: 'ask', text: `Welches meinst du? ${options.map((a, i) => `${i + 1}. ${a.name}`).join(' · ')}` };
  }

  private async openDetailed(app: AppEntry): Promise<{ kind: 'opened' | 'failed'; text: string; app: string }> {
    const text = await this.open(app);
    return { kind: /^Ich öffne /.test(text) ? 'opened' : 'failed', text, app: app.name };
  }
}
