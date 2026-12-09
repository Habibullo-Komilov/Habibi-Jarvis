// 0.80: „Jarvis, aktualisiere dich“ – neuere Installer NUR aus zwei festen Ordnern auf dem Laptop (kein Internet-Download).
// Installation erst nach Freigabe (Stimme/Klick), still mit Neustart (--force-run), nie bei Handsteuerung.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { app, ipcMain } from 'electron';
import type { MainCtx } from './context';
import { INSTALLER_RE, pickInstaller, type InstallerFile } from '../../shared/selfUpdate';

export function updateDirs(): string[] {
  return [
    path.join(process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local'), 'HabibiJarvis', 'updates'),
    path.join(os.homedir(), 'source', 'repos', 'HABIBI JARVIS', 'habibi-desktop', 'release')
  ];
}

function findNewest() {
  const files: InstallerFile[] = [];
  for (const dir of updateDirs()) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (!INSTALLER_RE.test(name)) continue;
      try {
        const st = fs.statSync(path.join(dir, name));
        if (st.isFile()) files.push({ name, path: path.join(dir, name), size: st.size });
      } catch {
        /* egal */
      }
    }
  }
  return pickInstaller(files, app.getVersion());
}

export function registerUpdateIpc(ctx: MainCtx, handActive: () => boolean) {
  const { log } = ctx;
  ipcMain.handle('update:check', () => {
    const n = findNewest();
    log(`Update-Suche: ${n ? `neu ${n.version}` : 'keine neuere Version'}`);
    return { current: app.getVersion(), newest: n ? { version: n.version, mb: Math.round(n.size / 1024 / 1024) } : null };
  });
  ipcMain.handle('update:install', (_e, version: unknown) => {
    if (handActive()) return { ok: false, error: 'Bitte zuerst die Handsteuerung ausschalten – Freigaben nie per Geste.' };
    const n = findNewest();
    if (!n || n.version !== version) return { ok: false, error: 'Diese Version liegt nicht mehr bereit.' };
    if (process.env.JARVIS_SMOKE === '1') {
      log(`Update (Test): würde ${n.version} installieren`);
      return { ok: true };
    }
    log(`Update: installiere ${n.version} (Freigabe des Inhabers), Jarvis startet neu`);
    spawn(n.path, ['/S', '--force-run'], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
    setTimeout(() => app.quit(), 800);
    return { ok: true };
  });
}
