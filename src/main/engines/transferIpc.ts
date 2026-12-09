// 0.63: Übertragen – IPC. Sicherheit: Ziel nur ein echter Wechseldatenträger aus der aktuellen Liste; in den Papierkorb nur
// Originale, die in DIESEM Auftrag nachweislich kopiert wurden (Liste bleibt im Hauptprozess, nie aus der Oberfläche).
import fs from 'node:fs';
import path from 'node:path';
import { app, dialog, ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import { copyFiles, listRemovableDrives, scanFolder, type ScanFile } from '../transfer';
import { planFits, SOURCE_LABEL, targetFolder, type TransferSource } from '../../shared/transfer';

const SOURCES: Record<TransferSource, Parameters<typeof app.getPath>[0]> = { videos: 'videos', pictures: 'pictures', downloads: 'downloads', documents: 'documents', music: 'music' };

export function registerTransferIpc(ctx: MainCtx, win: () => BrowserWindow | null) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  let scan: { id: string; root: string; label: string; files: ScanFile[]; bytes: number } | null = null;
  let job: { id: string; verified: string[]; bytes: number; dest: string } | null = null;
  let cancel = false;
  const newId = () => Math.random().toString(36).slice(2, 10);

  ipcMain.handle('transfer:drives', () => wrap(() => listRemovableDrives()));

  ipcMain.handle('transfer:scan', (_e, source: unknown) =>
    wrap(async () => {
      let root = '';
      let label = '';
      if (smoke && process.env.JARVIS_SMOKE_SOURCE) {
        root = process.env.JARVIS_SMOKE_SOURCE;
        label = 'Test-Quelle';
      } else if (typeof source === 'string' && source in SOURCES) {
        root = app.getPath(SOURCES[source as TransferSource]);
        label = SOURCE_LABEL[source as TransferSource].replace('/', '-');
      } else {
        const w = win();
        const r = w ? await dialog.showOpenDialog(w, { title: 'Ordner zum Übertragen wählen', properties: ['openDirectory'] }) : null;
        if (!r || r.canceled || !r.filePaths[0]) return null;
        root = r.filePaths[0];
        label = path.basename(root);
      }
      if (!fs.existsSync(root)) throw new Error('Den Ordner gibt es nicht.');
      const s = scanFolder(root);
      scan = { id: newId(), root, label, files: s.files, bytes: s.bytes };
      log(`Übertragen: Ordner eingelesen (${s.files.length} Dateien)`);
      return { id: scan.id, folder: root, label, files: s.files.length, bytes: s.bytes, truncated: s.truncated };
    })
  );

  ipcMain.handle('transfer:start', (_e, scanId: unknown, driveRoot: unknown) =>
    wrap(async () => {
      if (!scan || scan.id !== scanId) throw new Error('Bitte den Ordner neu auswählen.');
      const drive = (await listRemovableDrives()).find((d) => d.root === driveRoot);
      if (!drive) throw new Error('Die Speicherkarte bzw. der USB-Stick ist nicht mehr da.');
      if (!planFits(scan.bytes, drive.free)) throw new Error('Auf dem Laufwerk ist nicht genug Platz.');
      const dest = targetFolder(drive.root, scan.label);
      cancel = false;
      const total = scan.files.length;
      const t0 = Date.now();
      const w = win();
      const r = await copyFiles(scan.files, dest, (done, bytes) => {
        if (done % 5 === 0 || done === total) w?.webContents.send('transfer:progress', { done, total, bytes });
      }, () => cancel);
      job = { id: newId(), verified: r.verified, bytes: scan.files.filter((f) => r.verified.includes(f.abs)).reduce((n, f) => n + f.size, 0), dest };
      log(`Übertragen: ${r.copied} kopiert, ${r.skipped} schon da, ${r.failed.length} Fehler in ${Math.round((Date.now() - t0) / 1000)} s`);
      return { jobId: job.id, copied: r.copied, skipped: r.skipped, failed: r.failed.slice(0, 10), failedCount: r.failed.length, bytes: r.bytes, dest, verified: r.verified.length, freeable: job.bytes, cancelled: cancel };
    })
  );

  ipcMain.handle('transfer:cancel', () => {
    cancel = true;
  });

  /** Nur auf Klick: nachweislich kopierte Originale in den Papierkorb (wiederherstellbar) */
  ipcMain.handle('transfer:trash', (_e, jobId: unknown) =>
    wrap(async () => {
      if (!job || job.id !== jobId) throw new Error('Dieser Auftrag ist nicht mehr aktuell.');
      let n = 0;
      for (const p of job.verified) {
        if (!fs.existsSync(p)) continue;
        if (smoke) {
          n++;
          continue; // Testmodus: nichts wirklich verschieben
        }
        try {
          await shell.trashItem(p);
          n++;
        } catch (e) {
          log('Papierkorb fehlgeschlagen:', e instanceof Error ? e.message : String(e));
        }
      }
      log(`Übertragen: ${n} Originale in den Papierkorb${smoke ? ' (Testmodus – nur gezählt)' : ''}`);
      const freed = job.bytes;
      job = null;
      return { trashed: n, freed };
    })
  );
}
