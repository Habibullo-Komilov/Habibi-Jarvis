// Camera Engine / Handsteuerung (Teil C): kleines, immer sichtbares Fenster mit Kamera + MediaPipe;
// dessen Gesten werden hier in echte Mausaktionen übersetzt (über den Windows-Helfer).
// Kamera nur, solange die Handsteuerung EIN ist. Aus: Knopf, Strg+Alt+H, „Handsteuerung aus“, 60 s ohne Hand.
import { app, BrowserWindow, globalShortcut, ipcMain, screen, type WebContents } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { cleanCoreAction, zoomToWheelSteps, type HandAction } from '../../shared/handlogic';
import { armControl, canExecute, disarmControl, newControlState, noteCommanded, physicalMouseMoved, type ControlState } from '../../shared/controlGuard';
import { BLOCKED_WINDOW } from '../../shared/textactions';
import type { WinHelper } from '../winhelper';
import type { MainCtx } from './context';
import { runCoreSim, runHandSim } from './handsim';

export const HAND_SHORTCUT = 'CommandOrControl+Alt+H';

export interface HandDeps {
  helper: WinHelper;
  preload: string;
  /** Seite des Handfensters (Entwicklung: URL, sonst Datei) */
  page: () => { url?: string; file?: string };
  /** Ordner mit den MediaPipe-Dateien (wasm + Modell) */
  assetsDir: () => string;
  /** Hauptfenster über den Zustand informieren */
  onState: (on: boolean, why?: string) => void;
  /** Per Geste aktiv (true) / pausiert (false) → kurze Sprachrückmeldung im Hauptfenster */
  onGesture?: (active: boolean) => void;
  /** 0.94: Steuer-Modus an/aus (Not-Aus-Grund) → Anzeige im Hauptfenster */
  onArmed?: (armed: boolean, reason?: string) => void;
  /** Schritt b: Zoomen/Drehen mit zwei Händen → Globus bzw. Kern im Jarvis-Fenster */
  onView?: (v: { zoom?: number; rotate?: number; explode?: number; grab?: boolean; turn?: { dx: number; dy: number }; cycle?: boolean; hands?: { x: number; y: number }[][] }) => void;
  /** Ist gerade das Jarvis-Fenster vorne? (dann wirkt der Zoom immer in Jarvis) */
  jarvisFocused?: () => boolean;
}

const MIME: Record<string, string> = { '.wasm': 'application/wasm', '.js': 'text/javascript', '.task': 'application/octet-stream' };

export function createHandEngine(ctx: MainCtx, deps: HandDeps) {
  const { log } = ctx;
  let win: BrowserWindow | null = null;
  let active = false;
  /** 0.86: Kern-Modus (Hand steuert den Kern statt der Maus) – geht mit der Handsteuerung aus */
  let coreMode = false;
  let pos = { x: 0, y: 0 };
  let pressed = false;
  /** 0.94: Steuer-Modus – Maus wirkt nur, wenn ausdrücklich gestartet; Not-Aus per Geste/Esc/eigener Maus */
  let control: ControlState = newControlState();
  let mouseWatch: ReturnType<typeof setInterval> | null = null;
  let escRegistered = false;
  let lastBlockNotice = 0;

  function setArmed(on: boolean, reason = '') {
    if (on === control.armed) return;
    control = on ? armControl(control, Date.now()) : disarmControl(control, reason);
    if (!on && pressed) void deps.helper.mouse('up', pos.x, pos.y).catch(() => undefined);
    if (!on) pressed = false;
    // Esc wirkt nur, solange gesteuert wird (sonst gehört Esc den Programmen)
    try {
      if (on && !escRegistered) escRegistered = globalShortcut.register('Escape', () => setArmed(false, 'Esc gedrückt'));
      if (!on && escRegistered) {
        globalShortcut.unregister('Escape');
        escRegistered = false;
      }
    } catch {
      /* Esc belegt – Not-Aus geht weiter per Geste/Maus */
    }
    if (on && !mouseWatch) {
      mouseWatch = setInterval(() => {
        try {
          const p = screen.getCursorScreenPoint();
          if (physicalMouseMoved(control, p, Date.now())) {
            log('Handsteuerung: Not-Aus – echte Maus bewegt');
            setArmed(false, 'eigene Maus bewegt');
            win?.webContents.send('hand:notice', 'Steuerung gestoppt – du hast die echte Maus bewegt');
          }
        } catch {
          /* egal */
        }
      }, 250);
    }
    if (!on && mouseWatch) {
      clearInterval(mouseWatch);
      mouseWatch = null;
    }
    log(on ? 'Steuer-Modus AN' : `Steuer-Modus AUS (${reason || 'Stopp'})`);
    win?.webContents.send('hand:armed', control.armed, reason);
    deps.onArmed?.(control.armed, reason);
  }

  /** Gesten-Position 0…1 → echte Bildschirm-Pixel (Hauptbildschirm) */
  function toScreen(nx: number, ny: number) {
    const d = screen.getPrimaryDisplay();
    const dip = { x: d.bounds.x + nx * (d.bounds.width - 1), y: d.bounds.y + ny * (d.bounds.height - 1) };
    try {
      return screen.dipToScreenPoint(dip);
    } catch {
      return { x: dip.x * d.scaleFactor, y: dip.y * d.scaleFactor };
    }
  }

  async function setActive(on: boolean, why = 'Knopf') {
    if (on === active) return active;
    active = on;
    if (!on) coreMode = false;
    if (on) {
      const s = ctx.store.getSettings();
      const { workArea } = screen.getPrimaryDisplay();
      // Mit Vorschau: Zeichenfläche 352×264 (4:3, unverzerrt) + Kopfzeilen
      const w = s.handPreview ? 376 : 300;
      const h = s.handPreview ? 424 : 176;
      win = new BrowserWindow({
        width: w,
        height: h,
        x: Math.round(workArea.x + workArea.width - w - 12),
        y: Math.round(workArea.y + 12),
        frame: false,
        resizable: false,
        movable: true,
        minimizable: false,
        maximizable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        focusable: false,
        show: false,
        backgroundColor: '#070b12',
        title: 'Handsteuerung',
        webPreferences: { preload: deps.preload, contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false, spellcheck: false }
      });
      win.setAlwaysOnTop(true, 'screen-saver');
      win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      win.webContents.on('will-navigate', (e) => e.preventDefault());
      if (process.env.JARVIS_SMOKE === '1') win.webContents.on('console-message', (e: any) => console.log('[hand]', e.message ?? e));
      win.once('ready-to-show', () => win?.showInactive());
      win.on('closed', () => {
        win = null;
        if (pressed) void deps.helper.mouse('up', pos.x, pos.y).catch(() => undefined);
        pressed = false;
        if (active) {
          active = false;
          deps.onState(false, 'Fenster geschlossen');
        }
      });
      const page = deps.page();
      // Nur automatischer Test: künstliche Handdaten statt Kamera
      const sim = process.env.JARVIS_SMOKE === '1' && (process.env.JARVIS_HAND_SIM === '1' || process.env.JARVIS_HAND_SIM === 'core');
      if (page.url) await win.loadURL(page.url + (sim ? '?sim=1' : ''));
      else await win.loadFile(page.file!, sim ? { query: { sim: '1' } } : undefined);
      log(`Handsteuerung EIN (${why})`);
      // Ausdrücklicher Start (Knopf/Sprache/Strg+Alt+H) = Steuer-Modus an; die Hand startet in Pause,
      // Maus wirkt erst nach ✋-Aktivierung – und jeder Not-Aus schaltet die Steuerung wieder aus.
      setArmed(true, why);
      if (sim) {
        const w = win;
        // 0.86: JARVIS_HAND_SIM=core spielt Kern-Gesten statt Mausgesten
        if (process.env.JARVIS_HAND_SIM === 'core') {
          coreMode = true;
          void runCoreSim(w, log);
        } else void runHandSim(w, log);
      }
    } else {
      setArmed(false, 'Handsteuerung aus');
      if (pressed) await deps.helper.mouse('up', pos.x, pos.y).catch(() => undefined);
      pressed = false;
      const w = win;
      win = null;
      w?.close();
      log(`Handsteuerung AUS (${why})`);
    }
    deps.onState(active, why);
    return active;
  }

  async function handle(a: HandAction | { type: 'stats'; fps: number; ms: number; hands?: number }) {
    // 0.94: Ohne Steuer-Modus wirkt keine Maus-/Tasten-Aktion (Kamera/Gebärden laufen weiter)
    if (!canExecute(control, a.type)) {
      const now = Date.now();
      if (now - lastBlockNotice > 4000) {
        lastBlockNotice = now;
        win?.webContents.send('hand:notice', 'Steuerung ist aus – erst „Steuerung starten“ drücken');
      }
      return;
    }
    switch (a.type) {
      case 'stats': {
        let mb = 0;
        try {
          mb = Math.round(app.getAppMetrics().reduce((s, m) => s + m.memory.workingSetSize, 0) / 1024);
        } catch {
          /* egal */
        }
        log(`Messung: Handsteuerung ${Number(a.fps) || 0} Bilder/s, ${Number(a.ms) || 0} ms pro Bild, Hände bis ${Math.min(2, Number(a.hands) || 0)}, RAM Jarvis ${mb} MB`);
        return;
      }
      case 'move':
        pos = toScreen(a.x, a.y);
        control = noteCommanded(control, pos.x, pos.y, Date.now());
        deps.helper.moveFast(pos.x, pos.y);
        return;
      case 'down':
      case 'click': {
        const r = await deps.helper.mouse(a.type, pos.x, pos.y, 0, BLOCKED_WINDOW.source);
        if (r.blocked) {
          log('Hand-Klick verweigert (geschütztes Fenster)');
          win?.webContents.send('hand:notice', 'Klick verweigert – geschütztes Fenster (Anmelden/Passwort/Bank)');
        } else if (a.type === 'down') pressed = true;
        return;
      }
      case 'up':
        if (pressed) await deps.helper.mouse('up', pos.x, pos.y);
        pressed = false;
        return;
      case 'scroll':
        await deps.helper.mouse('scroll', pos.x, pos.y, a.dy);
        return;
      case 'pause':
        log(a.on ? 'Handsteuerung pausiert (Geste)' : 'Handsteuerung aktiv (Geste)');
        // 0.94: Pause-Geste (✋ still / ✊ Faust) ist der Not-Aus für die Steuerung;
        // ✋ 2 s halten startet sie ausdrücklich wieder.
        if (a.on) setArmed(false, 'offene Hand / Faust');
        else setArmed(true, 'offene Hand gehalten');
        deps.onGesture?.(!a.on);
        return;
      case 'key': {
        const r = await deps.helper.gestureKey(a.key, BLOCKED_WINDOW.source);
        if (r.blocked) {
          log('Hand-Taste verweigert (geschütztes Fenster)');
          win?.webContents.send('hand:notice', 'Verweigert – geschütztes Fenster (Anmelden/Passwort/Bank)');
        } else {
          log(`Hand-Geste: ${a.key === 'enter' ? 'Bestätigen (Enter)' : 'Zurück'}`);
          win?.webContents.send('hand:notice', a.key === 'enter' ? '👍 Bestätigt (Enter)' : '👎 Zurück');
        }
        return;
      }
      case 'autoOff':
        await setActive(false, '60 s keine Hand');
        return;
      // 0.86: Kern-Gesten – nur die Anzeige in Jarvis (Werte geprüft und begrenzt)
      case 'core': {
        const v = cleanCoreAction(a);
        if (!v) return;
        if (v.cycle) log('Kern-Geste: zweimal gegriffen – Ansicht wechseln');
        if (v.explode !== undefined) log(`Kern-Geste: Explosionsansicht ${Math.round(v.explode * 100)} %`);
        deps.onView?.(v);
        return;
      }
      case 'view': {
        // Werte aus dem Handfenster prüfen und begrenzen
        const zoom = Number.isFinite(a.zoom) ? Math.min(2, Math.max(0.5, Number(a.zoom))) : undefined;
        const rotate = Number.isFinite(a.rotate) ? Math.min(0.6, Math.max(-0.6, Number(a.rotate))) : undefined;
        if (zoom === undefined && rotate === undefined) return;
        // Zoom in ANDEREN Programmen (Strg+Mausrad) nur, wenn eingeschaltet und Jarvis nicht vorne ist. Drehen wirkt nur in Jarvis.
        if (zoom !== undefined && ctx.store.getSettings().handZoomOtherApps && !deps.jarvisFocused?.()) {
          const steps = zoomToWheelSteps(zoom);
          if (steps) {
            const r = await deps.helper.ctrlZoom(steps, BLOCKED_WINDOW.source);
            if (r.blocked) win?.webContents.send('hand:notice', 'Zoom verweigert – geschütztes Fenster');
          }
          if (rotate !== undefined) deps.onView?.({ rotate });
          return;
        }
        deps.onView?.({ zoom, rotate });
        return;
      }
    }
  }

  function register() {
    ipcMain.handle('hand:set', (_e, on: unknown) => setActive(on === true, 'Knopf/Sprache'));
    ipcMain.handle('hand:state', () => active);
    // 0.94: Steuer-Modus ausdrücklich starten/stoppen (Knopf im Handfenster, Sprache im Hauptfenster)
    ipcMain.handle('hand:arm', (_e, on: unknown) => {
      if (on === true && !active) return false;
      setArmed(on === true, on === true ? 'Knopf/Sprache' : 'Knopf/Sprache');
      return control.armed;
    });
    ipcMain.handle('hand:armedGet', () => control.armed);
    // 0.86: Kern-Modus – die Hand steuert den Kern statt der Maus
    ipcMain.handle('hand:coreMode', (_e, on: unknown) => {
      coreMode = on === true;
      win?.webContents.send('hand:coreMode', coreMode);
      log(`Kern-Modus ${coreMode ? 'AN' : 'AUS'}`);
      return coreMode;
    });
    ipcMain.handle('hand:coreModeGet', () => coreMode);
    // Nur das Handfenster darf Mausaktionen schicken
    ipcMain.on('hand:actions', (e, actions: unknown) => {
      if (!active || !win || e.sender !== win.webContents || !Array.isArray(actions)) return;
      for (const a of actions.slice(0, 10)) void handle(a as HandAction).catch((err) => log('Handsteuerung:', (err as Error).message));
    });
    ipcMain.handle('hand:model', () => {
      // Modell als Bytes (kein Dateizugriff aus dem Fenster nötig)
      const b = fs.readFileSync(path.join(deps.assetsDir(), 'gesture_recognizer.task'));
      return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
    });
    try {
      if (!globalShortcut.register(HAND_SHORTCUT, () => void setActive(!active, 'Strg+Alt+H'))) log('Tastenkürzel Strg+Alt+H ist schon belegt');
    } catch (e) {
      log('Tastenkürzel Strg+Alt+H nicht möglich:', (e as Error).message);
    }
  }

  /** Dateien für das Handfenster: nur aus dem MediaPipe-Ordner, nur bekannte Endungen */
  function serveAsset(url: string): Response {
    const name = decodeURIComponent(new URL(url).pathname).replace(/^\/+/, '');
    const file = path.join(deps.assetsDir(), name);
    const ext = path.extname(file).toLowerCase();
    if (!file.startsWith(deps.assetsDir()) || !MIME[ext] || !fs.existsSync(file)) return new Response('nicht gefunden', { status: 404 });
    return new Response(fs.readFileSync(file), { headers: { 'content-type': MIME[ext], 'access-control-allow-origin': '*' } });
  }

  return {
    setActive,
    setArmed,
    register,
    serveAsset,
    active: () => active,
    armed: () => control.armed,
    isHandContents: (wc: WebContents | null | undefined) => !!wc && !!win && !win.isDestroyed() && wc === win.webContents,
    dispose: () => {
      globalShortcut.unregister(HAND_SHORTCUT);
      if (escRegistered) globalShortcut.unregister('Escape');
      if (mouseWatch) clearInterval(mouseWatch);
      if (win) win.close();
    }
  };
}
export type HandEngine = ReturnType<typeof createHandEngine>;
