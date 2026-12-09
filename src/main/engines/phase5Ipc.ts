// 1.0.0 (Phase 5): API-Router, Handy-Steuerung (ADB), Video-Werkbank 2.0.
// - API-Router: zählt Anfragen je Anbieter (Tages-Ledger in AppData), überspringt aufgebrauchte Anbieter
//   im Chat und ordnet die Ausweichkette. Schlüssel kommen nur aus dem DPAPI-Tresor (SecretStore).
// - Handy-Steuerung: ADB nur über execFile mit Argument-Array. Jede Aktion braucht eine Freigabekarte;
//   Anrufe brauchen zwei Bestätigungen. Blocklist (Banking/Passwörter/Notruf) bleibt immer aktiv.
// - Video-Werkbank 2.0: probe → Schnittplan anzeigen → Freigabe → Render → Ergebnis prüfen.
//   Das Original wird nie verändert; Ergebnis = neue Datei daneben.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { app, dialog, ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import { errMsg } from './context';
import { readJsonFile, writeJsonAtomic } from '../safeWrite';
import { ffmpegExe } from './videoIpc';
import {
  ApiRouter,
  PROVIDERS,
  providerChainForProfile,
  type FetchFn,
  type ProviderConfig,
  type ProviderId as RouterProviderId,
  type QuotaLedgerData,
  type ChatMessage as RouterChatMessage,
  type QuotaStore,
  type RouterResult,
  type TaskProfile
} from '../../shared/apiRouter';
import {
  PhoneHarnessController,
  describeAction,
  type CommandRunner,
  type PhoneAction
} from '../../shared/phoneHarness';
import {
  VideoWorkbench,
  type SceneInput,
  type VideoMetadata
} from '../../shared/videoWorkbench';
import type { HarnessActionInput, ProviderId } from '../../shared/types';

// ---------------------------------------------------------------------------
// API-Router
// ---------------------------------------------------------------------------

class FileQuotaStore implements QuotaStore {
  constructor(private file: string) {}
  load(): QuotaLedgerData | null {
    try {
      return readJsonFile<QuotaLedgerData>(this.file);
    } catch {
      return null;
    }
  }
  save(data: QuotaLedgerData): void {
    writeJsonAtomic(this.file, data);
  }
}

const fetchFn: FetchFn = async (url, init) => {
  const r = await fetch(url, { method: init.method, headers: init.headers, body: init.body, signal: init.signal });
  return { ok: r.ok, status: r.status, json: () => r.json(), text: () => r.text() };
};

let router: ApiRouter | null = null;
let routerCtx: MainCtx | null = null;

function getRouter(ctx: MainCtx): ApiRouter {
  if (router) return router;
  const s = ctx.store.getSettings();
  const ollamaBase = (s.ollamaUrl || 'http://localhost:11434').replace(/\/+$/, '') + '/v1';
  const providers: ProviderConfig[] = PROVIDERS.map((p) =>
    p.id === 'ollama'
      ? { ...p, baseUrl: ollamaBase, models: { planung: s.ollamaModel, chat: s.ollamaModel, code: s.ollamaModel, offline: s.ollamaModel } }
      : p
  );
  router = new ApiRouter({
    keySource: {
      getKey: (id: RouterProviderId) => (id === 'ollama' ? null : ctx.secrets.get(id as ProviderId))
    },
    fetchFn,
    quotaStore: new FileQuotaStore(path.join(app.getPath('userData'), 'api-router-quota.json')),
    providers,
    timeoutMs: 60_000
  });
  return router;
}

/** Chat-Verdrahtung: Ist das Tageslimit dieses Anbieters laut Router-Ledger erreicht? */
export async function routerQuotaExhausted(provider: string): Promise<boolean> {
  if (!routerCtx) return false;
  const id = provider as RouterProviderId;
  if (!PROVIDERS.some((p) => p.id === id)) return false;
  try {
    const r = getRouter(routerCtx);
    const cfg = PROVIDERS.find((p) => p.id === id);
    if (!cfg) return false;
    return await r.ledger.isExhausted(id, cfg.dailyLimit);
  } catch {
    return false;
  }
}

/** Chat-Verdrahtung: eine Anfrage an diesen Anbieter ins Tages-Ledger zählen. */
export async function routerRecord(provider: string): Promise<void> {
  if (!routerCtx) return;
  const id = provider as RouterProviderId;
  if (!PROVIDERS.some((p) => p.id === id)) return;
  try {
    await getRouter(routerCtx).ledger.record(id);
  } catch {
    /* Zählen darf nie den Chat brechen */
  }
}

/** Ausweich-Reihenfolge des Routers für ein Aufgaben-Profil (nur Anbieter-IDs). */
export function routerChain(profile: TaskProfile): string[] {
  return providerChainForProfile(profile).map((p) => p.id);
}

/**
 * 1.1.0 (Phase 6): Direkter Router-Aufruf für Agenten-Team + Vision-Profil.
 * Nutzt dieselbe Instanz (Quota-Ledger, DPAPI-Keys) wie router:chat.
 * Modell-Overrides kommen aus den Einstellungen (gewählte Modelle je Anbieter).
 */
export async function routerAsk(profile: TaskProfile, messages: RouterChatMessage[]): Promise<RouterResult> {
  if (!routerCtx) return { ok: false, error: 'Router ist noch nicht bereit.', attempts: [] };
  const s = routerCtx.store.getSettings();
  const overrides: Partial<Record<RouterProviderId, string>> = {};
  for (const id of ['groq', 'gemini', 'openrouter', 'cerebras', 'mistral'] as RouterProviderId[]) {
    const m = (s.models as Record<string, string>)[id];
    if (m) overrides[id] = m;
  }
  return getRouter(routerCtx).chat({ profile, messages, modelOverrides: overrides });
}

// ---------------------------------------------------------------------------
// Handy-Steuerung (ADB)
// ---------------------------------------------------------------------------

function adbCandidates(): string[] {
  const docs = app.getPath('documents');
  const local = process.env.LOCALAPPDATA || os.homedir();
  const home = os.homedir();
  return [
    process.env.JARVIS_ADB || '',
    path.join(docs, 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
    // Dokumente kann per OneDrive umgeleitet sein – die üblichen Orte zusätzlich prüfen
    path.join(home, 'Documents', 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
    path.join(home, 'OneDrive', 'Dokumente', 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
    path.join(home, 'OneDrive', 'Documents', 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
    path.join(local, 'HabibiJarvis', 'adb', 'platform-tools', 'adb.exe'),
    path.join(local, 'HabibiJarvis', 'adb', 'adb.exe'),
    'adb'
  ].filter(Boolean);
}

function resolveAdb(): { exe: string; found: boolean } {
  for (const c of adbCandidates()) {
    if (c === 'adb') return { exe: c, found: true }; // PATH wird beim Ausführen ehrlich geprüft
    if (fs.existsSync(c)) return { exe: c, found: true };
  }
  return { exe: 'adb', found: false };
}

function makeRunner(getExe: () => string): CommandRunner {
  return {
    run: (args: string[]) =>
      new Promise((resolve) => {
        // args[0] ist immer "adb" (aus buildCommand/checkConnection) – ersetzt durch den echten Pfad.
        const rest = args[0] === 'adb' ? args.slice(1) : args;
        execFile(getExe(), rest, { windowsHide: true, timeout: 30_000, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
          const code = err ? ((err as NodeJS.ErrnoException).code === 'ENOENT' ? 127 : typeof (err as { code?: unknown }).code === 'number' ? ((err as { code: number }).code) : 1) : 0;
          resolve({ exitCode: code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
        });
      })
  };
}

// ---------------------------------------------------------------------------
// Video-Werkbank 2.0
// ---------------------------------------------------------------------------

function probeFull(exe: string, file: string): Promise<VideoMetadata & { hasAudio: boolean }> {
  return new Promise((resolve) => {
    const p = spawn(exe, ['-hide_banner', '-nostdin', '-i', file], { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d: Buffer) => (err += d.toString('utf8')).length > 200_000 && p.kill());
    const t = setTimeout(() => p.kill(), 20_000);
    p.on('close', () => {
      clearTimeout(t);
      const dur = err.match(/Duration: (\d+):(\d+):([\d.]+)/);
      const durationSec = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : 0;
      const vid = err.match(/Stream #.*Video:.*?(\d{2,5})x(\d{2,5})/);
      const fpsM = err.match(/([\d.]+)\s*fps/);
      resolve({
        durationSec,
        width: vid ? Number(vid[1]) : 0,
        height: vid ? Number(vid[2]) : 0,
        fps: fpsM ? Number(fpsM[1]) : 30,
        hasAudio: /Stream #.*Audio:/.test(err)
      });
    });
    p.on('error', () => resolve({ durationSec: 0, width: 0, height: 0, fps: 30, hasAudio: false }));
  });
}

function wbOutputPath(input: string): string {
  const dir = path.dirname(input);
  const base = path.basename(input, path.extname(input));
  let out = path.join(dir, `${base}-werkbank.mp4`);
  let n = 2;
  while (fs.existsSync(out)) out = path.join(dir, `${base}-werkbank-${n++}.mp4`);
  return out;
}

// ---------------------------------------------------------------------------
// Registrierung
// ---------------------------------------------------------------------------

export function registerPhase5Ipc(ctx: MainCtx, win: () => BrowserWindow | null) {
  const { wrap, log } = ctx;
  routerCtx = ctx;

  // --- API-Router ---
  ipcMain.handle('router:status', () =>
    wrap(async () => {
      const st = await getRouter(ctx).getStatus();
      return st.map((p) => ({
        provider: p.provider,
        displayName: p.displayName,
        requiresKey: p.requiresKey,
        hasKey: p.hasKey,
        keyMarkedInvalid: p.keyMarkedInvalid,
        usedToday: p.quota.usedToday,
        dailyLimit: p.quota.dailyLimit,
        remaining: p.quota.remaining,
        exhausted: p.quota.exhausted,
        resetsAt: p.quota.resetsAt
      }));
    })
  );

  ipcMain.handle('router:chat', (_e, profile: unknown, text: unknown) =>
    wrap(async () => {
      const prof = (['chat', 'planung', 'code', 'offline'].includes(String(profile)) ? String(profile) : 'chat') as TaskProfile;
      const q = String(text ?? '').trim().slice(0, 8000);
      if (!q) throw new Error('Bitte eine Frage eingeben.');
      const s = ctx.store.getSettings();
      const overrides: Partial<Record<RouterProviderId, string>> = {};
      for (const id of ['groq', 'gemini', 'openrouter', 'cerebras', 'mistral'] as RouterProviderId[]) {
        const m = (s.models as Record<string, string>)[id];
        if (m) overrides[id] = m;
      }
      const r = await getRouter(ctx).chat({
        profile: prof,
        messages: [
          { role: 'system', content: 'Du bist Habibi Jarvis, ein hilfreicher Assistent. Antworte auf Deutsch, ehrlich und ohne erfundene Fakten.' },
          { role: 'user', content: q }
        ],
        modelOverrides: overrides
      });
      if (!r.ok) throw new Error(r.error);
      log(`Router: Antwort über ${r.displayName} (${r.model})`);
      return { content: r.content, provider: r.provider, displayName: r.displayName, model: r.model };
    })
  );

  // --- Handy-Steuerung ---
  let adbExe = resolveAdb().exe;
  const controller = new PhoneHarnessController({ runner: makeRunner(() => adbExe) });
  const proposalView = (id: string) => {
    const p = controller.getProposal(id);
    if (!p) throw new Error('Diese Aktion gibt es nicht mehr. Bitte neu vorschlagen.');
    return {
      id: p.id,
      description: describeAction(p.action),
      confirmationLabel: controller.confirmationLabel(p),
      status: p.status,
      reason: p.reason,
      resultMessage: p.resultMessage,
      isCall: p.action.kind === 'call'
    };
  };

  ipcMain.handle('harness:status', () =>
    wrap(async () => {
      const r = resolveAdb();
      adbExe = r.exe;
      const check = await controller.checkConnection();
      const adbMissing = check.status === 'nicht-gefunden' && check.message.includes('fehlgeschlagen');
      return {
        adbFound: !adbMissing,
        adbPath: adbExe,
        status: check.status,
        message: adbMissing ? 'ADB ist auf diesem Laptop noch nicht eingerichtet.' : check.message,
        hint: adbMissing ? 'Die Einrichtung steht in der Anleitung HANDY-STEUERUNG-EINRICHTUNG.md (Knopf unten).' : check.hint,
        deviceId: check.devices.find((d) => d.state === 'device')?.serial,
        emergencyStopped: controller.isEmergencyStopped()
      };
    })
  );

  ipcMain.handle('harness:propose', (_e, raw: unknown) =>
    wrap(async () => {
      const a = raw as HarnessActionInput;
      if (!a || typeof a.kind !== 'string') throw new Error('Unbekannte Aktion.');
      const action = a as PhoneAction;
      const p = controller.propose(action);
      log(`Handy-Steuerung: Vorschlag ${p.action.kind} → ${p.status}`);
      return proposalView(p.id);
    })
  );

  ipcMain.handle('harness:confirm', (_e, id: unknown) =>
    wrap(async () => {
      const pid = String(id ?? '');
      const before = controller.getProposal(pid);
      if (!before) throw new Error('Diese Aktion gibt es nicht mehr. Bitte neu vorschlagen.');
      const approved = controller.approve(pid);
      if (approved.status === 'anruf-vorbereitet') {
        // Erste von zwei Anruf-Bestätigungen – noch nichts ausführen.
        return proposalView(pid);
      }
      if (approved.status !== 'freigegeben') return proposalView(pid);
      const r = await controller.execute(pid);
      log(`Handy-Steuerung: ${before.action.kind} → ${r.ok ? 'ausgeführt' : 'nicht ausgeführt'}`);
      const view = proposalView(pid);
      if (!r.ok && !view.resultMessage) view.resultMessage = r.message;
      return view;
    })
  );

  ipcMain.handle('harness:abort', (_e, id: unknown) =>
    wrap(async () => {
      controller.abort(String(id ?? ''));
      return proposalView(String(id ?? ''));
    })
  );

  ipcMain.handle('harness:stop', () =>
    wrap(async () => {
      controller.emergencyStop();
      log('Handy-Steuerung: NOT-AUS gedrückt');
      return true;
    })
  );

  ipcMain.handle('harness:resetStop', () =>
    wrap(async () => {
      controller.resetEmergencyStop();
      log('Handy-Steuerung: Not-Aus zurückgesetzt');
      return true;
    })
  );

  ipcMain.handle('harness:log', () =>
    wrap(async () => controller.log.all().slice(-60).reverse().map((e) => ({ timestamp: e.timestamp, summary: e.summary, result: e.result, detail: e.detail })))
  );

  ipcMain.handle('harness:openGuide', () =>
    wrap(async () => {
      const candidates = [
        path.join(app.getAppPath(), 'docs', 'HANDY-STEUERUNG-EINRICHTUNG.md'),
        path.join(process.resourcesPath || '', 'docs', 'HANDY-STEUERUNG-EINRICHTUNG.md'),
        path.join(app.getPath('documents'), 'Jarvis-Tools', 'HANDY-STEUERUNG-EINRICHTUNG.md')
      ];
      const found = candidates.find((c) => c && fs.existsSync(c));
      if (found) {
        await shell.openPath(found);
        return true;
      }
      // Anleitung im docs-Ordner der App suchen (Entwicklung + installierte App).
      const projCandidates = [
        path.join(app.getAppPath(), 'docs'),
        path.join(process.cwd(), 'docs'),
      ];
      for (const proj of projCandidates) {
        const guide = path.join(proj, 'HANDY-STEUERUNG-EINRICHTUNG.md');
        if (fs.existsSync(guide)) {
          await shell.openPath(guide);
          return true;
        }
      }
      throw new Error('Die Anleitung wurde nicht gefunden. Sie liegt im docs-Ordner des Projekts.');
    })
  );

  // --- Video-Werkbank 2.0 ---
  const wb = new VideoWorkbench();
  let wbFile: { file: string; meta: VideoMetadata & { hasAudio: boolean } } | null = null;
  let wbStyleName = '';
  let wbProc: ChildProcess | null = null;
  let wbOutput = '';

  const planView = () => {
    const st = wb.getState();
    if (!st.plan) throw new Error('Es gibt noch keinen Schnittplan.');
    return {
      styleName: wbStyleName,
      segmentCount: st.plan.segments.length,
      outputDurationSec: Math.round(st.plan.expectedDurationSec * 10) / 10,
      segments: st.plan.segments.map((seg) => ({ startSec: seg.startSec, endSec: seg.endSec, text: seg.overlays?.[0]?.text }))
    };
  };

  ipcMain.handle('wb:pick', () =>
    wrap(async () => {
      const exe = ffmpegExe();
      if (!fs.existsSync(exe)) throw new Error('Das Video-Werkzeug (ffmpeg) fehlt.');
      const w = win();
      const r = w
        ? await dialog.showOpenDialog(w, { title: 'Video für die Werkbank auswählen', properties: ['openFile'], filters: [{ name: 'Videos', extensions: ['mp4', 'mov', 'mkv', 'webm', 'avi', 'm4v'] }] })
        : null;
      if (!r || r.canceled || !r.filePaths[0]) return null;
      const file = r.filePaths[0];
      const meta = await probeFull(exe, file);
      if (meta.durationSec <= 0 || meta.width <= 0) throw new Error('Das sieht nicht nach einem Video aus.');
      wb.reset();
      wb.probe(meta);
      wbFile = { file, meta };
      log(`Werkbank 2.0: Video gelesen (${Math.round(meta.durationSec)} s, ${meta.width}x${meta.height})`);
      return { name: path.basename(file), durationSec: meta.durationSec, width: meta.width, height: meta.height, fps: meta.fps, hasAudio: meta.hasAudio, size: fs.statSync(file).size };
    })
  );

  ipcMain.handle('wb:plan', (_e, styleId: unknown, scenes: unknown) =>
    wrap(async () => {
      if (!wbFile) throw new Error('Bitte zuerst ein Video auswählen.');
      const list = (Array.isArray(scenes) ? scenes : []) as SceneInput[];
      const clean: SceneInput[] = list
        .map((sc, i) => ({ id: `szene-${i + 1}`, text: String(sc?.text ?? '').slice(0, 200), startSec: Number(sc?.startSec), endSec: Number(sc?.endSec) }))
        .filter((sc) => Number.isFinite(sc.startSec) && Number.isFinite(sc.endSec) && sc.endSec > sc.startSec);
      if (!clean.length) throw new Error('Bitte mindestens eine Szene mit gültigen Zeiten angeben.');
      const sid = String(styleId ?? 'ruhig');
      const plan = wb.planFromStyle(sid, clean);
      wbStyleName = plan.styleId ?? sid;
      log(`Werkbank 2.0: Plan erstellt (${plan.segments.length} Szenen, Stil ${wbStyleName})`);
      return planView();
    })
  );

  ipcMain.handle('wb:approve', () =>
    wrap(async () => {
      wb.approve('Alex');
      log('Werkbank 2.0: Plan freigegeben');
      return planView();
    })
  );

  ipcMain.handle('wb:render', (e) =>
    wrap(async () => {
      if (!wbFile) throw new Error('Bitte zuerst ein Video auswählen.');
      if (wbProc) throw new Error('Es läuft schon ein Render.');
      const out = wbOutputPath(wbFile.file);
      const args = wb.render(wbFile.file, out); // wirft ohne Freigabe
      wbOutput = out;
      const total = wbFile.meta.durationSec;
      const t0 = Date.now();
      log('Werkbank 2.0: Render gestartet');
      const code = await new Promise<number>((resolve) => {
        const p = spawn(ffmpegExe(), args, { windowsHide: true });
        wbProc = p;
        let tail = '';
        p.stderr?.on('data', (d: Buffer) => {
          const s = d.toString('utf8');
          tail = (tail + s).slice(-2000);
          const m = s.match(/time=(\d+):(\d+):([\d.]+)/);
          if (m && total > 0) {
            const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
            const pct = Math.min(99, Math.round((sec / total) * 100));
            if (!e.sender.isDestroyed()) e.sender.send('wb:progress', pct);
          }
        });
        p.on('close', (c) => {
          if (c !== 0) log(`Werkbank 2.0: ffmpeg Code ${c}: ${tail.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300)}`);
          resolve(c ?? -1);
        });
        p.on('error', () => resolve(-1));
      });
      wbProc = null;
      if (code !== 0) {
        if (fs.existsSync(out)) fs.promises.rm(out, { force: true }).catch(() => undefined);
        throw new Error('ffmpeg konnte das Video nicht rendern.');
      }
      const resultMeta = await probeFull(ffmpegExe(), out);
      const verify = wb.verify(resultMeta);
      const size = fs.statSync(out).size;
      log(`Werkbank 2.0: Render fertig, Prüfung ${verify.ok ? 'ok' : 'nicht ok'} (${verify.errors.join('; ') || 'alle Prüfungen bestanden'})`);
      return {
        outputName: path.basename(out),
        size,
        seconds: Math.round((Date.now() - t0) / 1000),
        verifyOk: verify.ok,
        verifyMessage: verify.ok ? 'Dauer, Auflösung und Ton stimmen mit dem Plan überein.' : verify.errors.join(' ')
      };
    })
  );

  ipcMain.handle('wb:show', () =>
    wrap(async () => {
      if (!wbOutput || !fs.existsSync(wbOutput)) throw new Error('Es gibt noch kein fertiges Video.');
      shell.showItemInFolder(wbOutput);
      return true;
    })
  );

  void errMsg; // (Fehlertexte laufen über wrap)
}
