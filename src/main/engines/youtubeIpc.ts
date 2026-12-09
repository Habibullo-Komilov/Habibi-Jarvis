// 0.68: YouTube – IPC. Datei nur über den Windows-Dialog (Pfad bleibt im Hauptprozess).
// Hochladen nur mit „sure=true“ (zweite Bestätigung im Fenster); Sichtbarkeit wird immer ausdrücklich gesendet (Standard privat).
// Im Testmodus wird NICHTS hochgeladen – nur protokolliert.
import fs from 'node:fs';
import path from 'node:path';
import { dialog, ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import type { FetchFn } from '../providers/types';
import { YouTubeClient } from '../youtube';
import { checkUpload, hasYouTubeScope, titleFromFile, type YtUpload } from '../../shared/youtube';
import { VIDEO_EXT } from '../../shared/videoEdit';

interface Deps {
  auth: () => { accessToken(): Promise<string>; api(url: string, init?: RequestInit, what?: string): Promise<any> };
  token: () => Promise<{ scope?: string } | null>;
  /** Zum Hochladen: normales fetch (gestreamte Datei) */
  uploadFetch: FetchFn;
}

export function registerYouTubeIpc(ctx: MainCtx, win: () => BrowserWindow | null, deps: Deps) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  const client = () => new YouTubeClient(deps.auth(), deps.uploadFetch);
  let picked: { id: string; file: string; size: number } | null = null;
  let abort: AbortController | null = null;
  const uploaded = new Set<string>();

  ipcMain.handle('youtube:status', async () => {
    const t = await deps.token();
    return { connected: !!t, youtube: t ? hasYouTubeScope(t.scope) : false };
  });

  ipcMain.handle('youtube:overview', () =>
    wrap(async () => {
      if (!(await deps.token())) throw new Error('Kein Google-Konto verbunden (⚙ Einstellungen → Allgemein → Google-Konto).');
      const r = await client().overview(5);
      log(`YouTube: Kanal abgefragt (${r.videos.length} Videos)`);
      return r;
    })
  );

  ipcMain.handle('youtube:pick', () =>
    wrap(async () => {
      let file = '';
      if (smoke && process.env.JARVIS_SMOKE_VIDEO) file = process.env.JARVIS_SMOKE_VIDEO;
      else {
        const w = win();
        const r = w ? await dialog.showOpenDialog(w, { title: 'Video für YouTube auswählen', properties: ['openFile'], filters: [{ name: 'Videos', extensions: VIDEO_EXT }] }) : null;
        if (!r || r.canceled || !r.filePaths[0]) return null;
        file = r.filePaths[0];
      }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error('Die Datei gibt es nicht.');
      const ext = path.extname(file).slice(1).toLowerCase();
      if (!VIDEO_EXT.includes(ext)) throw new Error('Das ist keine Videodatei.');
      picked = { id: Math.random().toString(36).slice(2, 10), file, size: fs.statSync(file).size };
      return { id: picked.id, name: path.basename(file), size: picked.size, title: titleFromFile(path.basename(file)) };
    })
  );

  ipcMain.handle('youtube:upload', (e, id: unknown, meta: unknown, sure: unknown) =>
    wrap(async () => {
      if (sure !== true) throw new Error('Bitte das Hochladen bestätigen.');
      if (!picked || picked.id !== id) throw new Error('Bitte das Video neu auswählen.');
      if (abort) throw new Error('Es wird schon ein Video hochgeladen.');
      const m = (meta ?? {}) as Partial<YtUpload>;
      const u: YtUpload = { title: String(m.title ?? ''), description: String(m.description ?? ''), privacy: m.privacy as YtUpload['privacy'], madeForKids: m.madeForKids as boolean };
      const bad = checkUpload(u);
      if (bad) throw new Error(bad);
      if (smoke) {
        log(`YouTube: Hochladen (Test, nichts gesendet) – ${u.privacy}`);
        return { id: 'TEST', privacy: u.privacy, test: true };
      }
      if (!(await deps.token())) throw new Error('Kein Google-Konto verbunden.');
      abort = new AbortController();
      const t0 = Date.now();
      log(`YouTube: Hochladen gestartet (${Math.round(picked.size / 1e6)} MB, ${u.privacy})`);
      try {
        const r = await client().upload(picked.file, u, (pct) => e.sender.send('youtube:progress', pct), abort.signal);
        uploaded.add(r.id);
        log(`YouTube: hochgeladen in ${Math.round((Date.now() - t0) / 1000)} s (${r.privacy})`);
        return { ...r, test: false };
      } catch (err) {
        if (abort?.signal.aborted) throw new Error('Hochladen abgebrochen.');
        throw err;
      } finally {
        abort = null;
      }
    })
  );

  ipcMain.handle('youtube:cancel', () => abort?.abort());

  /** Nur selbst hochgeladene Videos in YouTube Studio öffnen */
  ipcMain.handle('youtube:studio', (_e, videoId: unknown) => {
    if (typeof videoId !== 'string' || !/^[\w-]{6,20}$/.test(videoId) || !uploaded.has(videoId)) return false;
    void shell.openExternal(`https://studio.youtube.com/video/${videoId}/edit`);
    return true;
  });
}
