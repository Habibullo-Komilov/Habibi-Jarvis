// 0.63: Übertragen auf Speicherkarte/USB – Laufwerke finden, Ordner einlesen, kopieren + prüfen (Hauptprozess).
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { skipFile, type DriveInfo } from '../shared/transfer';

/** Wechseldatenträger (Speicherkarte, USB-Stick) über Windows abfragen */
export function listRemovableDrives(): Promise<DriveInfo[]> {
  if (process.env.JARVIS_SMOKE === '1' && process.env.JARVIS_SMOKE_DRIVE) {
    const root = process.env.JARVIS_SMOKE_DRIVE;
    return Promise.resolve([{ root, label: 'Test-Karte', free: 8 * 1024 ** 3, size: 16 * 1024 ** 3 }]);
  }
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', "Get-CimInstance Win32_LogicalDisk -Filter 'DriveType=2' | Select-Object DeviceID,VolumeName,FreeSpace,Size | ConvertTo-Json -Compress"],
      { timeout: 15_000, windowsHide: true },
      (err, out) => {
        if (err || !out.trim()) return resolve([]);
        try {
          const raw = JSON.parse(out);
          const arr = (Array.isArray(raw) ? raw : [raw]) as { DeviceID?: string; VolumeName?: string; FreeSpace?: number; Size?: number }[];
          resolve(
            arr
              .filter((d) => typeof d.DeviceID === 'string' && /^[A-Z]:$/.test(d.DeviceID) && (d.Size ?? 0) > 0)
              .map((d) => ({ root: `${d.DeviceID}\\`, label: d.VolumeName || 'Wechseldatenträger', free: Number(d.FreeSpace) || 0, size: Number(d.Size) || 0 }))
          );
        } catch {
          resolve([]);
        }
      }
    );
  });
}

export interface ScanFile {
  abs: string;
  rel: string;
  size: number;
}

/** Ordner rekursiv einlesen (ohne Verknüpfungen/Systemdateien), höchstens maxFiles */
export function scanFolder(root: string, maxFiles = 200_000): { files: ScanFile[]; bytes: number; truncated: boolean } {
  const files: ScanFile[] = [];
  let bytes = 0;
  const walk = (dir: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (files.length >= maxFiles) return;
      if (e.isSymbolicLink()) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (/^(\$recycle\.bin|system volume information|jarvis-sicherung)$/i.test(e.name)) continue;
        walk(abs);
      } else if (e.isFile() && !skipFile(e.name)) {
        try {
          const size = fs.statSync(abs).size;
          files.push({ abs, rel: path.relative(root, abs), size });
          bytes += size;
        } catch {
          /* nicht lesbar → überspringen */
        }
      }
    }
  };
  walk(root);
  return { files, bytes, truncated: files.length >= maxFiles };
}

export interface CopyResult {
  copied: number;
  skipped: number;
  bytes: number;
  failed: string[];
  /** nachweislich vollständig kopierte Originale (nur diese dürfen später in den Papierkorb) */
  verified: string[];
}

/** Kopieren + prüfen. Nie überschreiben: gibt es die Datei am Ziel schon mit gleicher Größe → übersprungen (zählt als gesichert). */
export async function copyFiles(files: ScanFile[], destRoot: string, onProgress: (done: number, bytes: number) => void, cancelled: () => boolean): Promise<CopyResult> {
  const res: CopyResult = { copied: 0, skipped: 0, bytes: 0, failed: [], verified: [] };
  let done = 0;
  for (const f of files) {
    if (cancelled()) break;
    const dest = path.join(destRoot, f.rel);
    try {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      if (fs.existsSync(dest)) {
        if (fs.statSync(dest).size === f.size) {
          res.skipped++;
          res.verified.push(f.abs);
        } else res.failed.push(`${f.rel} (gibt es am Ziel schon anders – nicht überschrieben)`);
      } else {
        await fs.promises.copyFile(f.abs, dest, fs.constants.COPYFILE_EXCL);
        const st = fs.statSync(f.abs);
        if (fs.statSync(dest).size !== f.size) throw new Error('Größe stimmt nach dem Kopieren nicht');
        try {
          fs.utimesSync(dest, st.atime, st.mtime);
        } catch {
          /* Zeitstempel egal */
        }
        res.copied++;
        res.bytes += f.size;
        res.verified.push(f.abs);
      }
    } catch (e) {
      res.failed.push(`${f.rel} (${e instanceof Error ? e.message : String(e)})`.slice(0, 200));
    }
    done++;
    onProgress(done, res.bytes);
  }
  return res;
}
