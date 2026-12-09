// 1.3.0 (Phase 8): System-Proben für Sicherheits-, Foto- und Zuhause-Panel.
// Ehrliche Proben mit Windows-Bordmitteln (netstat, PowerShell) – kein Fake.
// Fotos: nur Dateiliste + EXIF-Datum lesen, nie löschen. Zuhause: nur private Adressen.
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import {
  parseNetstat,
  parseWindowsUpdateStatus,
  securityReport,
  type ApprovalLike,
  type SecurityReport,
} from '../../shared/securityPanel';
import type { PhotoInfo } from '../../shared/photoOrganizer';
import { isPrivateAddress, type HomeDevice } from '../../shared/homePanel';

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function run(exe: string, args: string[], timeoutMs = 30_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(exe, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err ? ((err as NodeJS.ErrnoException).code === 'ENOENT' ? 127 : typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

export interface SecurityProbeResult {
  report: SecurityReport;
  /** Rohtexte der Proben, damit die Oberfläche ehrlich zeigen kann, was gemessen wurde. */
  netstatRaw: string;
  updateRaw: string;
}

export interface HomeProbeResult {
  devices: HomeDevice[];
  notes: string[];
}

const PHOTO_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.heic', '.webp', '.gif', '.bmp']);
const MAX_PHOTOS = 5000;

/**
 * Liest das EXIF-Aufnahmedatum (DateTimeOriginal, Tag 0x9003) aus einer
 * JPEG-Datei – minimaler Parser ohne externe Bibliothek. Gibt undefined
 * zurück, wenn kein EXIF-Datum vorhanden ist (ehrlich, kein Raten).
 */
export function readJpegExifDate(filePath: string): string | undefined {
  let fd: number | undefined;
  try {
    fd = fs.openSync(filePath, 'r');
    const head = Buffer.alloc(256 * 1024);
    const read = fs.readSync(fd, head, 0, head.length, 0);
    const buf = head.subarray(0, read);
    if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return undefined;
    let offset = 2;
    while (offset + 4 <= buf.length) {
      if (buf[offset] !== 0xff) return undefined;
      const marker = buf[offset + 1];
      const segLen = buf.readUInt16BE(offset + 2);
      if (marker === 0xe1 && buf.toString('ascii', offset + 4, offset + 10) === 'Exif\0\0') {
        return parseExifDate(buf.subarray(offset + 10, offset + 2 + segLen));
      }
      if (marker === 0xda) break; // SOS: Bilddaten beginnen
      offset += 2 + segLen;
    }
    return undefined;
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) try { fs.closeSync(fd); } catch { /* schon zu */ }
  }
}

function parseExifDate(tiff: Buffer): string | undefined {
  try {
    if (tiff.length < 8) return undefined;
    const little = tiff.toString('ascii', 0, 2) === 'II';
    const u16 = (o: number) => (little ? tiff.readUInt16LE(o) : tiff.readUInt16BE(o));
    const u32 = (o: number) => (little ? tiff.readUInt32LE(o) : tiff.readUInt32BE(o));
    const readIfdDate = (ifdOffset: number): string | undefined => {
      if (ifdOffset + 2 > tiff.length) return undefined;
      const count = u16(ifdOffset);
      for (let i = 0; i < count; i++) {
        const entry = ifdOffset + 2 + i * 12;
        if (entry + 12 > tiff.length) break;
        const tag = u16(entry);
        if (tag === 0x9003 || tag === 0x0132) {
          // ASCII-Datum „YYYY:MM:DD HH:MM:SS“ (20 Bytes, Offset in den letzten 4 Bytes)
          const valueOffset = u32(entry + 8);
          const raw = tiff.toString('ascii', valueOffset, valueOffset + 19);
          const m = /^(\d{4}):(\d{2}):(\d{2})[ ](\d{2}):(\d{2}):(\d{2})/.exec(raw);
          if (m) return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
        }
        if (tag === 0x8769) {
          const sub = readIfdDate(u32(entry + 8)); // Exif-Sub-IFD
          if (sub) return sub;
        }
      }
      return undefined;
    };
    return readIfdDate(u32(4));
  } catch {
    return undefined;
  }
}

/** TCP-Verbindungsprobe mit kurzem Timeout (nur Erreichbarkeit, keine Daten). */
function tcpProbe(host: string, port: number, timeoutMs = 800): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const done = (ok: boolean) => {
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, host);
  });
}

export function registerPhase8SystemIpc(ctx: MainCtx) {
  const { wrap } = ctx;

  // -------------------------------------------------------------------------
  // security:probe – netstat + Update-Status + Defender (nur Verteidigung)
  // -------------------------------------------------------------------------
  ipcMain.handle('security:probe', (_e, approvalsRaw: unknown) =>
    wrap(async (): Promise<SecurityProbeResult> => {
      const approvals: ApprovalLike[] = Array.isArray(approvalsRaw) ? (approvalsRaw as ApprovalLike[]).slice(0, 200) : [];

      const netstat = await run('netstat', ['-ano'], 20_000);
      const connections = parseNetstat(netstat.stdout);

      // Windows-Update-Status über PowerShell (COM-Suche, ehrlicher Fallback-Text bei Fehler)
      const updateScript = [
        "$s = New-Object -ComObject Microsoft.Update.Session",
        "$r = $s.CreateUpdateSearcher().Search('IsInstalled=0 and IsHidden=0')",
        "Write-Output ($r.Updates.Count.ToString() + ' ausstehende Updates')",
      ].join('; ');
      const update = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', updateScript], 60_000);
      const updateRaw = update.code === 0 && update.stdout.trim()
        ? update.stdout.trim()
        : 'Update-Status konnte nicht gelesen werden (PowerShell-Probe fehlgeschlagen).';
      const updateStatus = parseWindowsUpdateStatus(updateRaw);

      // Defender-Status (nur lesen)
      const defender = await run('powershell', ['-NoProfile', '-NonInteractive', '-Command', '(Get-MpComputerStatus).AntivirusEnabled'], 20_000);
      const defenderActive = defender.code === 0
        ? /true/i.test(defender.stdout) ? true : /false/i.test(defender.stdout) ? false : undefined
        : undefined;

      const report = securityReport({ connections, updateStatus, approvals, defenderActive });
      return { report, netstatRaw: netstat.stdout.slice(0, 200_000), updateRaw };
    })
  );

  // -------------------------------------------------------------------------
  // photos:scan – nur Dateiliste + EXIF-Datum lesen, löscht nie
  // -------------------------------------------------------------------------
  ipcMain.handle('photos:scan', (_e, folderRaw: unknown) =>
    wrap(async (): Promise<PhotoInfo[]> => {
      const folder = str(folderRaw, 500).trim();
      if (!folder) throw new Error('Bitte einen Foto-Ordner wählen.');
      if (!fs.existsSync(folder) || !fs.statSync(folder).isDirectory()) {
        throw new Error('Der Ordner wurde nicht gefunden – bitte einen vorhandenen Ordner wählen.');
      }
      const photos: PhotoInfo[] = [];
      const walk = (dir: string) => {
        if (photos.length >= MAX_PHOTOS) return;
        let entries: fs.Dirent[];
        try {
          entries = fs.readdirSync(dir, { withFileTypes: true });
        } catch {
          return; // nicht lesbarer Unterordner wird ehrlich übersprungen
        }
        for (const entry of entries) {
          if (photos.length >= MAX_PHOTOS) return;
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            walk(full);
          } else if (entry.isFile() && PHOTO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
            try {
              const stat = fs.statSync(full);
              const ext = path.extname(entry.name).toLowerCase();
              const takenAt = ext === '.jpg' || ext === '.jpeg' ? readJpegExifDate(full) : undefined;
              photos.push({ path: full, sizeBytes: stat.size, ...(takenAt ? { takenAt } : {}) });
            } catch {
              // Datei nicht lesbar – überspringen statt raten
            }
          }
        }
      };
      walk(folder);
      return photos;
    })
  );

  // -------------------------------------------------------------------------
  // home:probe – lokale Adressen per TCP-Connect prüfen (nur private Adressen)
  // -------------------------------------------------------------------------
  ipcMain.handle('home:probe', (_e, devicesRaw: unknown) =>
    wrap(async (): Promise<HomeProbeResult> => {
      const input: HomeDevice[] = Array.isArray(devicesRaw) ? (devicesRaw as HomeDevice[]).slice(0, 50) : [];
      const notes: string[] = [];
      const devices: HomeDevice[] = [];
      for (const device of input) {
        const address = (device.address ?? '').trim();
        if (!address) {
          notes.push(`„${device.name}“ hat keine Adresse – Verbindung kann nicht geprüft werden.`);
          devices.push({ ...device, status: 'unbekannt' });
          continue;
        }
        if (!isPrivateAddress(address)) {
          notes.push(`„${device.name}“: Adresse „${address}“ ist nicht lokal – Prüfung ehrlich abgelehnt (nur Heimnetz).`);
          devices.push({ ...device, status: 'unbekannt' });
          continue;
        }
        const host = address.startsWith('[') ? address.slice(1, address.indexOf(']')) : address.split(':')[0];
        const portPart = address.startsWith('[')
          ? address.slice(address.indexOf(']') + 1).replace(/^:/, '')
          : address.split(':')[1];
        const port = Number(portPart) || (device.protocol === 'mqtt' ? 1883 : 80);
        const reachable = await tcpProbe(host, port);
        devices.push({ ...device, status: reachable ? 'verbunden' : 'offline' });
        notes.push(reachable
          ? `„${device.name}“ antwortet auf ${host}:${port} – verbunden.`
          : `„${device.name}“ antwortet nicht auf ${host}:${port} – offline oder falscher Port.`);
      }
      return { devices, notes };
    })
  );
}
