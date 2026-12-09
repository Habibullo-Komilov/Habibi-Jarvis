// 0.93: Datei- und Web-Aktionen (Hauptprozess) – ehrlich, mit Nachweis, ohne Überraschungen.
// - files:find sucht nur lesend in Desktop/Downloads/Dokumente (max. 4 Ebenen tief, ohne Systemordner).
// - files:open öffnet nur eine Datei aus der letzten Trefferliste (Auswahl des Inhabers).
// - Ordner nur aus der festen Liste; Webseiten nur geprüftes http/https; sign.mt nur sign.mt.
import fs from 'node:fs';
import path from 'node:path';
import { app, ipcMain, shell } from 'electron';
import type { MainCtx } from './context';
import { safeHttpUrl, FILE_FOLDER_LABELS } from '../../shared/fileActions';
import { isSignMtUrl } from '../../shared/signTranslate';

export interface FoundFile {
  name: string;
  path: string;
  folder: string;
  size: number;
  modified: number;
}

const SKIP_DIRS = new Set(['node_modules', '.git', 'appdata', '$recycle.bin', 'system volume information']);

function searchDir(root: string, label: string, needle: string, depth: number, out: FoundFile[], budget: { left: number }) {
  if (depth < 0 || budget.left <= 0) return;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(root, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    if (budget.left <= 0) return;
    const full = path.join(root, e.name);
    if (e.isDirectory()) {
      if (!SKIP_DIRS.has(e.name.toLowerCase()) && !e.name.startsWith('.')) searchDir(full, label, needle, depth - 1, out, budget);
    } else if (e.isFile()) {
      budget.left--;
      if (e.name.toLowerCase().includes(needle)) {
        try {
          const st = fs.statSync(full);
          out.push({ name: e.name, path: full, folder: label, size: st.size, modified: st.mtimeMs });
        } catch {
          /* Datei gerade weg – überspringen */
        }
      }
    }
  }
}

/** 0.96: Datei-Suche auch für die Video-Werkbank („Mache ein Reel aus …“) – nur lesend, gleiche Regeln wie files:find */
export function searchUserFiles(query: string): FoundFile[] {
  const q = query.trim().toLowerCase().slice(0, 80);
  if (q.length < 2) return [];
  const out: FoundFile[] = [];
  const budget = { left: 4000 };
  for (const r of [{ dir: app.getPath('desktop'), label: 'Desktop' }, { dir: app.getPath('downloads'), label: 'Downloads' }, { dir: app.getPath('documents'), label: 'Dokumente' }]) searchDir(r.dir, r.label, q, 3, out, budget);
  out.sort((a, b) => b.modified - a.modified);
  return out.slice(0, 8);
}

export function registerFileIpc(ctx: MainCtx) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  /** nur Dateien aus der letzten Suche dürfen geöffnet werden */
  let allowed = new Set<string>();

  const roots = (): { dir: string; label: string }[] => [
    { dir: app.getPath('desktop'), label: 'Desktop' },
    { dir: app.getPath('downloads'), label: 'Downloads' },
    { dir: app.getPath('documents'), label: 'Dokumente' }
  ];

  ipcMain.handle('files:find', (_e, q: unknown) =>
    wrap((): FoundFile[] => {
      const query = typeof q === 'string' ? q.trim().toLowerCase().slice(0, 80) : '';
      if (query.length < 2) throw new Error('Wonach soll ich suchen?');
      const out: FoundFile[] = [];
      const budget = { left: 4000 };
      for (const r of roots()) searchDir(r.dir, r.label, query, 3, out, budget);
      out.sort((a, b) => b.modified - a.modified);
      const top = out.slice(0, 8);
      allowed = new Set(top.map((f) => f.path));
      log(`Datei-Suche „${query.slice(0, 40)}“: ${top.length} Treffer (nur lesen)`);
      return top;
    })
  );

  ipcMain.handle('files:open', (_e, p: unknown) =>
    wrap(async (): Promise<string> => {
      if (typeof p !== 'string' || !allowed.has(p)) throw new Error('Diese Datei steht nicht in der Trefferliste. Bitte erst suchen und dann auswählen.');
      if (smoke) {
        log('Datei öffnen (Testmodus, nicht geöffnet)');
        return 'Im Testmodus habe ich die Datei nicht geöffnet.';
      }
      const err = await shell.openPath(p);
      if (err) throw new Error(`Windows konnte die Datei nicht öffnen: ${err}`);
      log('Datei geöffnet (Auswahl des Inhabers)');
      return `Ausgeführt: „${path.basename(p)}“ geöffnet.`;
    })
  );

  ipcMain.handle('files:folder', (_e, folder: unknown) =>
    wrap(async (): Promise<string> => {
      const map: Record<string, () => string> = {
        desktop: () => app.getPath('desktop'),
        downloads: () => app.getPath('downloads'),
        documents: () => app.getPath('documents'),
        home: () => app.getPath('home')
      };
      const get = typeof folder === 'string' ? map[folder] : undefined;
      if (!get) throw new Error('Diesen Ordner öffne ich nicht automatisch. Möglich: Desktop, Downloads, Dokumente, Benutzerordner.');
      if (smoke) return 'Im Testmodus habe ich den Ordner nicht geöffnet.';
      const err = await shell.openPath(get());
      if (err) throw new Error(`Windows konnte den Ordner nicht öffnen: ${err}`);
      log(`Ordner geöffnet: ${folder}`);
      return `Ausgeführt: Ordner ${FILE_FOLDER_LABELS[folder as string] ?? folder} geöffnet.`;
    })
  );

  ipcMain.handle('web:openUrl', (_e, u: unknown) =>
    wrap(async (): Promise<string> => {
      const url = typeof u === 'string' ? safeHttpUrl(u) : null;
      if (!url) throw new Error('Diese Adresse öffne ich nicht – nur normale Webseiten (http/https) ohne Zugangsdaten.');
      if (smoke) return 'Im Testmodus habe ich die Seite nicht geöffnet.';
      await shell.openExternal(url);
      log('Webseite geöffnet (geprüfte Adresse)');
      return `Ausgeführt: ${new URL(url).hostname} im Browser geöffnet.`;
    })
  );

  ipcMain.handle('sign:open', (_e, u: unknown) =>
    wrap(async (): Promise<string> => {
      if (typeof u !== 'string' || !isSignMtUrl(u)) throw new Error('Nur sign.mt darf hier geöffnet werden.');
      if (smoke) return 'Im Testmodus habe ich sign.mt nicht geöffnet.';
      await shell.openExternal(u);
      log('Gebärdensprache: sign.mt geöffnet (Klick des Inhabers, Satz war sichtbar)');
      return 'Ausgeführt: sign.mt im Browser geöffnet. Dort zeigt ein Avatar den Satz in Gebärdensprache.';
    })
  );

  ipcMain.handle('files:status', () =>
    wrap((): string => {
      const free = (dir: string) => {
        try {
          const st = fs.statfsSync(dir);
          return Math.round((st.bavail * st.bsize) / 1e9);
        } catch {
          return null;
        }
      };
      const mem = process.memoryUsage();
      const freeGb = free(app.getPath('home'));
      const upH = Math.round((process.uptime() / 3600) * 10) / 10;
      log('Systemstatus abgefragt');
      return `Jarvis läuft seit ${upH} Stunden und braucht gerade ${Math.round(mem.rss / 1e6)} MB Arbeitsspeicher.${freeGb !== null ? ` Auf Laufwerk C: sind noch etwa ${freeGb} GB frei.` : ''} Für den vollen Check sag „Sicherheits-Check“ oder schau in Einstellungen → Status.`;
    })
  );
}
