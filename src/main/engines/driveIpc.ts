// 0.81: Sicherung in Google Drive (Recht drive.file: Jarvis sieht nur eigene Dateien). Hochladen nur nach echtem Klick
// in der Oberfläche; vorher wird alles vorbereitet und angezeigt (was, wie groß, wohin). Keine Schlüssel, keine Einstellungen.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, ipcMain, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import type { FetchFn } from '../providers/types';
import { zip } from '../docx';
import { BACKUP_FILES, backupName, DRIVE_FOLDER, DRIVE_MAX_BYTES, driveErrorText, hasDriveScope, multipartBody } from '../../shared/driveBackup';

interface Deps {
  accessToken: () => Promise<string>;
  token: () => Promise<{ scope?: string } | null>;
  fetch: FetchFn;
}

const API = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,size';

export function registerDriveIpc(ctx: MainCtx, win: () => BrowserWindow | null, deps: Deps) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  // vorbereitete Datei – hochgeladen wird nur genau diese, nach Klick
  let ready: { id: string; name: string; data: Buffer; mime: string } | null = null;

  async function call(url: string, init: RequestInit): Promise<any> {
    const tok = await deps.accessToken();
    let res: Response;
    try {
      res = await deps.fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(120_000) });
    } catch {
      throw new Error('Google Drive: keine Internetverbindung.');
    }
    if (!res.ok) throw new Error(driveErrorText(res.status, await res.text().catch(() => '')));
    return res.json();
  }

  async function folderId(): Promise<string> {
    const q = encodeURIComponent(`name='${DRIVE_FOLDER}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const found = await call(`${API}?q=${q}&fields=files(id)&spaces=drive`, {});
    if (found.files?.[0]?.id) return found.files[0].id;
    const made = await call(`${API}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: DRIVE_FOLDER, mimeType: 'application/vnd.google-apps.folder' }) });
    return made.id;
  }

  ipcMain.handle('drive:status', async () => {
    const t = await deps.token();
    return { connected: !!t, drive: t ? hasDriveScope(t.scope) : false };
  });

  /** Sicherung der Jarvis-Daten vorbereiten (nichts wird gesendet) */
  ipcMain.handle('drive:prepareBackup', () =>
    wrap(() => {
      const dir = app.getPath('userData');
      const files = BACKUP_FILES.filter((f) => fs.existsSync(path.join(dir, f))).map((f) => ({ name: f, data: fs.readFileSync(path.join(dir, f)) }));
      if (!files.length) throw new Error('Es gibt noch keine Jarvis-Daten zum Sichern.');
      const data = zip(files);
      ready = { id: crypto.randomUUID(), name: backupName(new Date()), data, mime: 'application/zip' };
      return { id: ready.id, name: ready.name, kb: Math.max(1, Math.round(data.length / 1024)), parts: files.map((f) => f.name) };
    })
  );

  /** Datei auswählen (Windows-Dialog = Auswahl des Inhabers) und vorbereiten */
  ipcMain.handle('drive:prepareFile', () =>
    wrap(async () => {
      let file = '';
      if (smoke && process.env.JARVIS_SMOKE_DRIVE_FILE) file = process.env.JARVIS_SMOKE_DRIVE_FILE;
      else {
        const w = win();
        const r = w ? await dialog.showOpenDialog(w, { title: 'Datei für Google Drive auswählen', properties: ['openFile'] }) : null;
        if (!r || r.canceled || !r.filePaths[0]) return null;
        file = r.filePaths[0];
      }
      const st = fs.statSync(file);
      if (!st.isFile()) throw new Error('Das ist keine Datei.');
      if (st.size > DRIVE_MAX_BYTES) throw new Error('Die Datei ist größer als 100 MB – die lade ich nicht hoch.');
      if (/secrets\.json$|\.(?:key|pem|pfx|kdbx)$/i.test(file)) throw new Error('Schlüssel- und Passwortdateien lade ich nie hoch.');
      ready = { id: crypto.randomUUID(), name: path.basename(file), data: fs.readFileSync(file), mime: 'application/octet-stream' };
      return { id: ready.id, name: ready.name, kb: Math.max(1, Math.round(st.size / 1024)), parts: [] as string[] };
    })
  );

  /** Hochladen – NUR die vorbereitete Datei, nur nach Klick (die Oberfläche prüft den echten Mausklick) */
  ipcMain.handle('drive:upload', (_e, id: unknown) =>
    wrap(async () => {
      if (!ready || ready.id !== id) throw new Error('Nichts vorbereitet.');
      const r = ready;
      ready = null;
      const t = await deps.token();
      if (!t) throw new Error('Kein Google-Konto verbunden (⚙ Einstellungen → Allgemein → Google-Konto).');
      if (!hasDriveScope(t.scope)) throw new Error('Google erlaubt Jarvis das Hochladen noch nicht. Bitte in Jarvis einmal neu mit Google verbinden und das Drive-Recht bestätigen.');
      if (smoke) {
        log(`Drive (Test): würde ${r.name} hochladen`);
        return { name: r.name, folder: DRIVE_FOLDER };
      }
      const parent = await folderId();
      const boundary = 'jarvis' + crypto.randomBytes(8).toString('hex');
      const body = multipartBody({ name: r.name, parents: [parent] }, r.data, r.mime, boundary);
      await call(UPLOAD, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: new Uint8Array(body) });
      log(`Drive: Datei hochgeladen (${Math.round(r.data.length / 1024)} KB, Klick des Inhabers)`);
      return { name: r.name, folder: DRIVE_FOLDER };
    })
  );
  ipcMain.handle('drive:cancel', () => {
    ready = null;
    return true;
  });
}
