// 0.97: „Programmierer“ – OpenHands (Agent Canvas) lokal in Docker.
// Ablauf: Status prüfen → Vorlage wählen → Freigabe-Karte (exakte Aufgabe + Ordner + Modell)
// → erst nach „Starten“ läuft OpenHands → Ergebnis mit Dateiliste + Vorschau.
// Sicherheit: Container sieht NUR den gewählten Arbeitsordner (/projects), Port nur auf
// 127.0.0.1, Modell-Schlüssel nur als Umgebungsvariable an den Container (nie im Protokoll),
// kein Veröffentlichen/Deploy. Container wird nach dem Lauf nicht automatisch gestoppt,
// kann aber per Knopf gestoppt werden (Daten-Volume bleibt).
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { dialog, ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import {
  OH_CONTAINER,
  OH_IMAGE,
  OH_PORT,
  approvalMatches,
  buildRunTask,
  dockerRunArgs,
  eventLine,
  isRetryableError,
  litellmModel,
  parseContainerRunning,
  parseImagePresent,
  projectPathOk,
  projectSlug,
  summarizeEvents,
  templateById,
  workspaceAllowed,
  type Approval,
  type ProgrammerStatus,
  type ProjectInfo,
  type RunResult
} from '../../shared/programmer';

const API = `http://127.0.0.1:${OH_PORT}`;
const RUN_TIMEOUT_MS = 30 * 60 * 1000;

function run(cmd: string, args: string[], env?: NodeJS.ProcessEnv, timeoutMs = 30_000): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { windowsHide: true, env: env ?? process.env });
    let out = '';
    let err = '';
    const t = setTimeout(() => p.kill(), timeoutMs);
    p.stdout.on('data', (d: Buffer) => (out += d.toString('utf8')).length > 400_000 && p.kill());
    p.stderr.on('data', (d: Buffer) => (err += d.toString('utf8')).length > 400_000 && p.kill());
    p.on('close', (code) => {
      clearTimeout(t);
      resolve({ code: code ?? -1, out, err });
    });
    p.on('error', (e) => {
      clearTimeout(t);
      resolve({ code: -1, out, err: String(e) });
    });
  });
}

async function httpJson(method: string, urlPath: string, body?: unknown, key?: string, timeoutMs = 30_000): Promise<{ status: number; json: any; text: string }> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(API + urlPath, {
      method,
      signal: ctrl.signal,
      headers: { 'content-type': 'application/json', ...(key ? { 'x-session-api-key': key } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await r.text();
    let json: any = null;
    try {
      json = JSON.parse(text);
    } catch {
      /* kein JSON */
    }
    return { status: r.status, json, text };
  } finally {
    clearTimeout(t);
  }
}

async function apiAlive(): Promise<boolean> {
  try {
    const r = await httpJson('GET', '/canvas', undefined, undefined, 5_000);
    return r.status >= 200 && r.status < 500;
  } catch {
    return false;
  }
}

/** Sitzungs-Schlüssel des lokalen Containers lesen (wird nie protokolliert/angezeigt). */
async function sessionKey(): Promise<string> {
  const r = await run('docker', ['exec', OH_CONTAINER, 'sh', '-c', 'cat /home/openhands/.openhands/agent-canvas/api-key.txt 2>/dev/null || cat "$STATE_DIR/api-key.txt" 2>/dev/null || true']);
  return r.out.trim();
}

function snapshot(dir: string): Map<string, string> {
  const map = new Map<string, string>();
  const walk = (d: string, rel: string, depth: number) => {
    if (depth > 6 || map.size > 4000) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (e.name === 'node_modules' || e.name === '.git') continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(d, e.name), r, depth + 1);
      else {
        try {
          const s = fs.statSync(path.join(d, e.name));
          map.set(r, `${s.size}:${Math.round(s.mtimeMs)}`);
        } catch {
          /* weg */
        }
      }
    }
  };
  walk(dir, '', 0);
  return map;
}

function diffFiles(before: Map<string, string>, after: Map<string, string>): string[] {
  const changed: string[] = [];
  for (const [f, sig] of after) if (before.get(f) !== sig) changed.push(f);
  return changed.sort().slice(0, 200);
}

export function registerProgrammerIpc(ctx: MainCtx, win: () => BrowserWindow | null, dir: () => string) {
  const { wrap, log } = ctx;
  const cfgFile = () => path.join(dir(), 'programmer.json');
  const defaultWorkspace = () => path.join(os.homedir(), 'Documents', 'Jarvis-Projekte');

  function loadWorkspace(): string {
    try {
      const raw = JSON.parse(fs.readFileSync(cfgFile(), 'utf8')) as { workspace?: string };
      if (raw.workspace && workspaceAllowed(raw.workspace, os.homedir(), true).ok) return raw.workspace;
    } catch {
      /* Standard */
    }
    return defaultWorkspace();
  }

  function saveWorkspace(ws: string) {
    try {
      fs.writeFileSync(cfgFile(), JSON.stringify({ workspace: ws }, null, 2));
    } catch {
      /* nicht schlimm */
    }
  }

  let prepared: Approval | null = null;
  let activeRun: { convId: string; cancelled: boolean } | null = null;
  let previewServer: http.Server | null = null;

  async function status(): Promise<ProgrammerStatus> {
    const ws = loadWorkspace();
    const model = litellmModel(ctx.store.getSettings().models.gemini);
    const [info, images, ps, key] = await Promise.all([
      run('docker', ['info', '--format', '{{.ServerVersion}}']),
      run('docker', ['images', '--format', '{{.Repository}}:{{.Tag}}']),
      run('docker', ['ps', '--format', '{{.Names}}']),
      ctx.secrets.get('gemini')
    ]);
    const container = parseContainerRunning(ps.out);
    return {
      docker: info.code === 0 && !!info.out.trim(),
      image: parseImagePresent(images.out),
      container,
      api: container ? await apiAlive() : false,
      modelSet: !!key,
      model,
      workspace: ws,
      running: !!activeRun
    };
  }

  async function ensureContainer(model: string, emit: (line: string) => void): Promise<void> {
    let st = await status();
    if (!st.docker) {
      emit('Docker wird gestartet …');
      await run('docker', ['desktop', 'start'], undefined, 60_000);
      for (let i = 0; i < 18 && !st.docker; i++) {
        await new Promise((r) => setTimeout(r, 5_000));
        st = await status();
      }
      if (!st.docker) throw new Error('Docker läuft nicht. Bitte Docker Desktop öffnen und erneut versuchen.');
    }
    if (!st.image) {
      emit('OpenHands wird heruntergeladen (einmalig, kann einige Minuten dauern) …');
      const pull = await run('docker', ['pull', OH_IMAGE], undefined, 20 * 60 * 1000);
      if (pull.code !== 0) throw new Error('OpenHands konnte nicht heruntergeladen werden. Internetverbindung prüfen und erneut versuchen.');
    }
    if (!st.container) {
      const key = await ctx.secrets.get('gemini');
      if (!key) throw new Error('Modell-Schlüssel fehlt: Bitte in den Einstellungen einen Gemini-Schlüssel hinterlegen.');
      const ws = loadWorkspace();
      fs.mkdirSync(ws, { recursive: true });
      const chk = workspaceAllowed(ws, os.homedir(), true);
      if (!chk.ok) throw new Error(chk.why ?? 'Arbeitsordner nicht erlaubt.');
      await run('docker', ['rm', '-f', OH_CONTAINER]).catch(() => undefined);
      emit('OpenHands-Container wird gestartet …');
      // Schlüssel nur über die Prozess-Umgebung an Docker (Argument enthält keinen Wert).
      const env = { ...process.env, GEMINI_API_KEY: key, LLM_API_KEY: key };
      const r = await run('docker', dockerRunArgs(ws, model), env, 120_000);
      if (r.code !== 0) throw new Error('Der OpenHands-Container konnte nicht starten. Details im Protokoll.');
      log('Programmierer: Container gestartet (Arbeitsordner gemountet, Port nur lokal).');
    }
    for (let i = 0; i < 24; i++) {
      if (await apiAlive()) return;
      await new Promise((r) => setTimeout(r, 5_000));
    }
    throw new Error('OpenHands antwortet nicht. Bitte erneut versuchen oder den Container im Panel stoppen und neu starten.');
  }

  async function createConversation(model: string, taskText: string, project: string, key: string): Promise<string> {
    // Agent-Server-API (OpenAPI des lokalen Containers): agent_settings + workspace + initial_message.
    // Der Modell-Schlüssel steht bewusst NICHT in der Anfrage – LiteLLM liest ihn aus der
    // Container-Umgebung (GEMINI_API_KEY), die Jarvis beim Container-Start setzt.
    const body = {
      agent_settings: { llm: { model } },
      workspace: { working_dir: `/projects/${project}` },
      initial_message: { role: 'user', content: [{ type: 'text', text: taskText }] }
    };
    const r = await httpJson('POST', '/api/conversations', body, key, 60_000);
    const id = r.json?.id ?? r.json?.conversation_id;
    if (r.status >= 400 || !id) throw new Error('OpenHands konnte die Aufgabe nicht annehmen. Bitte erneut versuchen.');
    return String(id);
  }

  ipcMain.handle('prog:status', () => wrap(() => status()));

  ipcMain.handle('prog:pickWorkspace', () =>
    wrap(async () => {
      const w = win();
      if (!w) throw new Error('Kein Fenster offen.');
      const r = await dialog.showOpenDialog(w, { title: 'Arbeitsordner für den Programmierer wählen', properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return null;
      const chosen = r.filePaths[0];
      const chk = workspaceAllowed(chosen, os.homedir(), true);
      if (!chk.ok) throw new Error(chk.why ?? 'Dieser Ordner ist nicht erlaubt.');
      saveWorkspace(chosen);
      fs.mkdirSync(chosen, { recursive: true });
      log('Programmierer: Arbeitsordner gewechselt (per Dialog gewählt).');
      return await status();
    })
  );

  ipcMain.handle('prog:projects', () =>
    wrap((): ProjectInfo[] => {
      const ws = loadWorkspace();
      if (!fs.existsSync(ws)) return [];
      const out: ProjectInfo[] = [];
      for (const e of fs.readdirSync(ws, { withFileTypes: true })) {
        if (!e.isDirectory()) continue;
        const dir = path.join(ws, e.name);
        const files = snapshot(dir);
        let changed = 0;
        try {
          changed = fs.statSync(dir).mtimeMs;
        } catch {
          /* ignore */
        }
        out.push({ name: e.name, files: files.size, hasIndex: fs.existsSync(path.join(dir, 'index.html')), changed });
      }
      return out.sort((a, b) => b.changed - a.changed);
    })
  );

  // Freigabe vorbereiten: erzeugt den Projektordner und die exakte Freigabe-Karte.
  ipcMain.handle('prog:prepare', (_e, templateId: unknown, projectRaw: unknown, taskRaw: unknown) =>
    wrap(() => {
      const tpl = templateById(String(templateId ?? ''));
      const task = typeof taskRaw === 'string' && taskRaw.trim() ? taskRaw.trim() : tpl?.task ?? '';
      if (!task) throw new Error('Bitte eine Aufgabe eintragen.');
      const project = projectSlug(typeof projectRaw === 'string' && projectRaw.trim() ? projectRaw : tpl?.defaultProject ?? 'projekt');
      const ws = loadWorkspace();
      if (!projectPathOk(ws, project)) throw new Error('Projektname ungültig.');
      fs.mkdirSync(path.join(ws, project), { recursive: true });
      prepared = { task, project, model: litellmModel(ctx.store.getSettings().models.gemini), workspace: ws };
      return prepared;
    })
  );

  async function doRun(a: Approval): Promise<RunResult> {
      if (!approvalMatches(prepared, a)) throw new Error('Die Freigabe passt nicht mehr zur Aufgabe. Bitte die Karte neu prüfen und erneut freigeben.');
      if (activeRun) throw new Error('Es läuft schon eine Aufgabe.');
      const ws = loadWorkspace();
      if (a.workspace !== ws) throw new Error('Der Arbeitsordner hat sich geändert. Bitte neu freigeben.');
      const projectDir = path.join(ws, a.project);
      fs.mkdirSync(projectDir, { recursive: true });
      const before = snapshot(projectDir);
      const emit = (line: string) => win()?.webContents.send('prog:event', { line });
      emit('OpenHands wird vorbereitet …');
      await ensureContainer(a.model, emit);
      const key = await sessionKey();
      const convId = await createConversation(a.model, buildRunTask(a.task, a.project), a.project, key);
      activeRun = { convId, cancelled: false };
      log(`Programmierer: Lauf gestartet (Projekt ${a.project}, Modell ${a.model}).`);
      try {
        // Das Anlegen startet den Lauf bereits; ein zusätzliches /run ist dann ein 409 und wird ignoriert.
        await httpJson('POST', `/api/conversations/${convId}/run`, {}, key, 60_000).catch(() => null);
        const started = Date.now();
        let seen = 0;
        let finalStatus = '';
        let retried = false;
        while (Date.now() - started < RUN_TIMEOUT_MS) {
          if (activeRun?.cancelled) {
            finalStatus = 'cancelled';
            break;
          }
          await new Promise((r) => setTimeout(r, 3_000));
          const ev = await httpJson('GET', `/api/conversations/${convId}/events/search?limit=200`, undefined, key, 30_000).catch(() => null);
          const items: unknown[] = ev?.json?.items ?? [];
          for (let i = seen; i < items.length; i++) emit(eventLine(items[i] as Record<string, unknown>));
          seen = Math.max(seen, items.length);
          const st = await httpJson('GET', `/api/conversations/${convId}`, undefined, key, 30_000).catch(() => null);
          const exec = String(st?.json?.execution_status ?? '');
          if (exec === 'error' && !retried && items.some((i) => isRetryableError(i as Record<string, unknown>))) {
            // Vorübergehender Modell-Fehler (z. B. Gemini 503): einmal ehrlich erneut versuchen.
            retried = true;
            emit('Das Modell war kurz überlastet – ich versuche es noch einmal …');
            await new Promise((r) => setTimeout(r, 20_000));
            await httpJson('POST', `/api/conversations/${convId}/run`, {}, key, 60_000).catch(() => null);
            continue;
          }
          if (['finished', 'error', 'stuck'].includes(exec)) {
            finalStatus = exec;
            break;
          }
        }
        const ev = await httpJson('GET', `/api/conversations/${convId}/events/search?limit=300`, undefined, key, 30_000).catch(() => null);
        const items: unknown[] = ev?.json?.items ?? [];
        const files = diffFiles(before, snapshot(projectDir));
        const fin = await httpJson('GET', `/api/conversations/${convId}/agent_final_response`, undefined, key, 30_000).catch(() => null);
        const summary = (typeof fin?.json?.response === 'string' && fin.json.response.trim()) || summarizeEvents(items);
        const ok = finalStatus === 'finished' && files.length > 0;
        log(`Programmierer: Lauf beendet (${finalStatus || 'timeout'}, ${files.length} Dateien).`);
        return {
          ok,
          summary:
            finalStatus === 'cancelled'
              ? 'Der Lauf wurde abgebrochen. Bis dahin erstellte Dateien bleiben im Projektordner.'
              : ok
                ? summary || 'Die Aufgabe ist fertig.'
                : 'Die Aufgabe wurde nicht vollständig ausgeführt. Du kannst es erneut versuchen – der Projektordner bleibt erhalten.',
          files,
          logTail: items.slice(-8).map((i) => eventLine(i as Record<string, unknown>)).join('\n'),
          project: a.project
        };
      } finally {
        activeRun = null;
        prepared = null;
      }
  }

  ipcMain.handle('prog:run', (_e, approval: unknown) => wrap(() => doRun(approval as Approval)));

  ipcMain.handle('prog:cancel', () =>
    wrap(async () => {
      if (!activeRun) return false;
      activeRun.cancelled = true;
      const key = await sessionKey();
      await httpJson('POST', `/api/conversations/${activeRun.convId}/interrupt`, {}, key, 15_000).catch(() => null);
      log('Programmierer: Lauf abgebrochen.');
      return true;
    })
  );

  ipcMain.handle('prog:stopContainer', () =>
    wrap(async () => {
      await run('docker', ['stop', OH_CONTAINER], undefined, 60_000);
      log('Programmierer: Container gestoppt (Daten bleiben im Volume).');
      return await status();
    })
  );

  ipcMain.handle('prog:preview', (_e, project: unknown) =>
    wrap(async () => {
      const name = projectSlug(String(project ?? ''));
      const dir = path.join(loadWorkspace(), name);
      if (!fs.existsSync(path.join(dir, 'index.html'))) throw new Error('In diesem Projekt gibt es keine index.html für eine Vorschau.');
      if (previewServer) await new Promise<void>((r) => previewServer?.close(() => r()));
      const types: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.json': 'application/json' };
      previewServer = http.createServer((req, res) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0]);
        const file = path.join(dir, rel === '/' ? 'index.html' : rel);
        if (!file.startsWith(dir) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
          res.writeHead(404);
          res.end('Nicht gefunden');
          return;
        }
        res.writeHead(200, { 'content-type': types[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      });
      await new Promise<void>((r) => previewServer?.listen(0, '127.0.0.1', r));
      const addr = previewServer.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      const url = `http://127.0.0.1:${port}/`;
      await shell.openExternal(url);
      log(`Programmierer: Vorschau geöffnet (Projekt ${name}).`);
      return { url };
    })
  );

  ipcMain.handle('prog:openFolder', (_e, project: unknown) =>
    wrap(async () => {
      const name = projectSlug(String(project ?? ''));
      const dir = path.join(loadWorkspace(), name);
      if (!fs.existsSync(dir)) throw new Error('Der Projektordner existiert nicht.');
      await shell.openPath(dir);
      return true;
    })
  );

  // Nur Testmodus (JARVIS_SMOKE_PROG=1): ein echter Modul-Lauf ohne Klicks, Ergebnis ins Protokoll.
  // Die Freigabe gilt in diesem Modus als erteilt (Test durch Muse mit des Nutzers Auftrag).
  if (process.env.JARVIS_SMOKE_PROG === '1') {
    setTimeout(() => {
      void (async () => {
        try {
          const project = projectSlug(process.env.JARVIS_SMOKE_PROJECT || 'test-hallo');
          const task = process.env.JARVIS_SMOKE_TASK || 'Erstelle hallo.txt mit dem Text Hallo.';
          const ws = loadWorkspace();
          fs.mkdirSync(path.join(ws, project), { recursive: true });
          prepared = { task, project, model: litellmModel(ctx.store.getSettings().models.gemini), workspace: ws };
          const r = await doRun(prepared);
          log(`SMOKE-PROG done ok=${r.ok} files=${r.files.length} project=${r.project}`);
        } catch (e) {
          log('SMOKE-PROG error:', e instanceof Error ? e.message : String(e));
        }
      })();
    }, 4_000);
  }
}
