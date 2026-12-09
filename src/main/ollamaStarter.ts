// Startet Ollama (das Offline-Gehirn) automatisch, wenn es nicht läuft – z. B. nach einem Neustart des Laptops.
// Nur das installierte Ollama-Programm des Benutzers wird gestartet; es wird nichts heruntergeladen oder installiert.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const isLocalOllama = (url: string) => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\/?$/i.test(url.trim());

export function ollamaAppPath(home = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')) {
  const p = path.join(home, 'Programs', 'Ollama', 'ollama app.exe');
  return fs.existsSync(p) ? p : null;
}

/**
 * Ollama starten und warten, bis es antwortet (höchstens waitMs).
 * Höchstens einmal pro Minute versuchen, damit nichts in einer Schleife startet.
 */
export function createOllamaStarter(
  isReachable: () => Promise<boolean>,
  log: (...a: unknown[]) => void,
  opts: { appPath?: () => string | null; launch?: (exe: string) => void; waitMs?: number; stepMs?: number; clock?: () => number } = {}
) {
  let lastTry = -Infinity;
  const appPath = opts.appPath ?? (() => ollamaAppPath());
  const launch =
    opts.launch ??
    ((exe: string) => {
      const child = spawn(exe, [], { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
    });
  const clock = opts.clock ?? (() => Date.now());
  return async function ensureRunning(): Promise<boolean> {
    if (await isReachable()) return true;
    if (clock() - lastTry < 60_000) return false;
    lastTry = clock();
    const exe = appPath();
    if (!exe) {
      log('Ollama ist nicht installiert – kann das Offline-Gehirn nicht starten');
      return false;
    }
    log('Ollama läuft nicht – starte es');
    try {
      launch(exe);
    } catch (e) {
      log('Ollama-Start fehlgeschlagen:', (e as Error).message);
      return false;
    }
    const waitMs = opts.waitMs ?? 20_000;
    const step = opts.stepMs ?? 1000;
    for (let t = 0; t < waitMs; t += step) {
      await new Promise((r) => setTimeout(r, step));
      if (await isReachable()) {
        log('Ollama gestartet');
        return true;
      }
    }
    log('Ollama hat nach dem Start nicht geantwortet');
    return false;
  };
}
