// Schritt a: Mini-Chatfenster, „Anheften“ und das Tastenkürzel zum Ein-/Ausblenden (Standard Strg+Alt+J).
// Es gibt nur EIN Fenster: Im Mini-Modus wird es klein unten rechts – Stimme, Gedächtnis und Freigabe-Regeln bleiben dieselben.
import { BrowserWindow, globalShortcut, ipcMain, screen } from 'electron';
import { DEFAULT_TOGGLE_SHORTCUT, RESERVED_SHORTCUTS, boundsVisible, miniBoundsFor, normalizeShortcut, shortcutLabel } from '../../shared/shortcut';
import type { Settings } from '../../shared/types';

type Rect = { x: number; y: number; width: number; height: number };

export interface WindowModeDeps {
  getWin: () => BrowserWindow | null;
  getSettings: () => Settings;
  saveSettings: (patch: Partial<Settings>) => Settings;
  showWindow: () => void;
  log: (...a: unknown[]) => void;
}

export interface ShortcutResult {
  ok: boolean;
  accel: string;
  label: string;
  /** verständliche Meldung, z. B. „schon belegt“ */
  message: string;
}

export function createWindowModes(d: WindowModeDeps) {
  let mini = false;
  let normalBounds: Rect | null = null;
  let registered: string | null = null;
  let saveTimer: ReturnType<typeof setTimeout> | null = null;

  const state = () => ({ mini, pinned: d.getSettings().miniPinned, shortcut: shortcutLabel(registered ?? d.getSettings().toggleShortcut) });
  const notify = () => d.getWin()?.webContents.send('window:mode', state());

  function setMini(on: boolean) {
    const win = d.getWin();
    if (!win) return state();
    if (on === mini) return state();
    if (on) {
      normalBounds = win.isMaximized() ? null : win.getBounds();
      if (win.isMaximized()) win.unmaximize();
      const saved = d.getSettings().miniBounds;
      const screens = screen.getAllDisplays().map((s) => s.workArea);
      const target = saved && boundsVisible(saved, screens) ? saved : miniBoundsFor(screen.getPrimaryDisplay().workArea);
      win.setMinimumSize(320, 420);
      win.setBounds(target);
      win.setAlwaysOnTop(d.getSettings().miniPinned, 'floating');
    } else {
      win.setAlwaysOnTop(false);
      win.setMinimumSize(1000, 640);
      if (normalBounds) win.setBounds(normalBounds);
      else win.maximize();
    }
    mini = on;
    d.saveSettings({ miniMode: on });
    d.log(on ? 'Mini-Modus an' : 'Mini-Modus aus');
    notify();
    return state();
  }

  function setPinned(on: boolean) {
    d.saveSettings({ miniPinned: on });
    if (mini) d.getWin()?.setAlwaysOnTop(on, 'floating');
    notify();
    return state();
  }

  /** Kürzel: Fenster sichtbar und vorne → ausblenden, sonst holen */
  function toggleVisible() {
    const win = d.getWin();
    if (!win) return;
    if (win.isVisible() && !win.isMinimized() && win.isFocused()) win.hide();
    else {
      d.showWindow();
      if (mini) win.setAlwaysOnTop(d.getSettings().miniPinned, 'floating');
    }
  }

  /** Kürzel (neu) anmelden. Ist es ungültig oder von einem anderen Programm belegt, bleibt das alte aktiv. */
  function applyShortcut(input: string): ShortcutResult {
    const accel = normalizeShortcut(input);
    if (!accel) return { ok: false, accel: registered ?? '', label: shortcutLabel(registered ?? ''), message: 'Ungültig. Beispiel: Strg+Alt+J – mindestens Strg oder Alt plus eine Taste.' };
    if (RESERVED_SHORTCUTS.includes(accel)) return { ok: false, accel: registered ?? '', label: shortcutLabel(registered ?? ''), message: `${shortcutLabel(accel)} ist schon die Handsteuerung von Jarvis.` };
    if (accel === registered) return { ok: true, accel, label: shortcutLabel(accel), message: `${shortcutLabel(accel)} ist aktiv.` };
    let ok = false;
    try {
      ok = globalShortcut.register(accel, toggleVisible);
    } catch {
      ok = false;
    }
    if (!ok) {
      d.log(`Tastenkürzel ${shortcutLabel(accel)} ist belegt oder nicht möglich`);
      return {
        ok: false,
        accel: registered ?? '',
        label: shortcutLabel(registered ?? ''),
        message: `⚠ ${shortcutLabel(accel)} ist schon von einem anderen Programm belegt oder in Windows reserviert.${registered ? ` ${shortcutLabel(registered)} bleibt aktiv.` : ''}`
      };
    }
    if (registered) globalShortcut.unregister(registered);
    registered = accel;
    d.saveSettings({ toggleShortcut: accel });
    d.log(`Tastenkürzel ${shortcutLabel(accel)}: Jarvis ein-/ausblenden`);
    notify();
    return { ok: true, accel, label: shortcutLabel(accel), message: `✔ ${shortcutLabel(accel)} blendet Jarvis jetzt ein und aus.` };
  }

  function register() {
    ipcMain.handle('window:mode', () => state());
    ipcMain.handle('window:setMini', (_e, on: unknown) => setMini(on === true));
    ipcMain.handle('window:setPinned', (_e, on: unknown) => setPinned(on === true));
    ipcMain.handle('shortcut:set', (_e, s: unknown) => applyShortcut(typeof s === 'string' ? s.slice(0, 60) : ''));
  }

  /** Nach dem Erzeugen des Fensters: Kürzel anmelden, letzten Modus wiederherstellen, Mini-Position merken */
  function attach() {
    const s = d.getSettings();
    const r = applyShortcut(s.toggleShortcut || DEFAULT_TOGGLE_SHORTCUT);
    if (!r.ok && s.toggleShortcut !== DEFAULT_TOGGLE_SHORTCUT) applyShortcut(DEFAULT_TOGGLE_SHORTCUT);
    const win = d.getWin();
    if (!win) return;
    const remember = () => {
      if (!mini || win.isDestroyed()) return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => d.saveSettings({ miniBounds: win.getBounds() }), 600);
    };
    win.on('moved', remember);
    win.on('resized', remember);
    if (s.miniMode) setMini(true);
  }

  return {
    register,
    attach,
    setMini,
    setPinned,
    applyShortcut,
    toggleVisible,
    isMini: () => mini,
    dispose: () => {
      if (registered) globalShortcut.unregister(registered);
    }
  };
}
export type WindowModes = ReturnType<typeof createWindowModes>;
