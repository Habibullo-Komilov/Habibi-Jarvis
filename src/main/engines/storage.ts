// 0.50: Speicher-Assistent – Hauptprozess. Durchsuchen = nur lesen (mit Zeitgrenze).
// Aktionen nur auf Klick des Inhabers (Oberfläche fragt nach): Papierkorb (shell.trashItem), Ordner zeigen,
// Windows-Einstellungen öffnen, auf Speicherkarte verschieben (kopieren → Größe/Prüfsumme prüfen → Original in den Papierkorb).
// Im Testmodus (JARVIS_SMOKE=1) wird nichts gelöscht oder verschoben – nur protokolliert. Dateinamen nie ins Protokoll.
import { ipcMain, shell } from 'electron';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { cardTarget, isOfferable, isOldDownload, kindOf, SKIP_DIRS, type RemovableDrive, type StorageApp, type StorageFile, type StorageReport } from '../../shared/storage';
import { errMsg, type MainCtx } from './context';

const SCAN_BUDGET_MS = 25_000;
const BIG_FILE = 100_000_000;

function ps(script: string, timeout = 20_000): Promise<string> {
  return new Promise((resolve) =>
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout, maxBuffer: 4_000_000 }, (err, out) => resolve(err ? '' : String(out)))
  );
}

/** Papierkorb-Größe, große Apps, Speicherkarten – ein PowerShell-Aufruf, nur lesen */
async function systemInfo(): Promise<{ bin: number; apps: StorageApp[]; drives: RemovableDrive[] }> {
  const script = [
    "$ErrorActionPreference='SilentlyContinue'",
    '$bin=0; $ns=(New-Object -ComObject Shell.Application).Namespace(10); foreach($i in $ns.Items()){ $bin += [double]$i.Size }',
    "$keys='HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*','HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*'",
    '$apps=Get-ItemProperty $keys | Where-Object { $_.DisplayName -and $_.EstimatedSize -gt 102400 -and -not $_.SystemComponent } | Sort-Object EstimatedSize -Descending | Select-Object -First 15 @{n="name";e={$_.DisplayName}},@{n="kb";e={$_.EstimatedSize}},@{n="pub";e={$_.Publisher}}',
    "$drives=Get-Volume | Where-Object { $_.DriveType -eq 'Removable' -and $_.DriveLetter } | Select-Object @{n='letter';e={[string]$_.DriveLetter}},@{n='label';e={$_.FileSystemLabel}},@{n='size';e={$_.Size}},@{n='free';e={$_.SizeRemaining}}",
    '[pscustomobject]@{bin=$bin; apps=@($apps); drives=@($drives)} | ConvertTo-Json -Depth 4 -Compress'
  ].join('; ');
  try {
    const j = JSON.parse((await ps(script)) || '{}');
    const arr = (x: unknown) => (Array.isArray(x) ? x : x ? [x] : []);
    return {
      bin: Number(j.bin) || 0,
      apps: arr(j.apps)
        .map((a: any) => ({ name: String(a.name ?? '').slice(0, 80), sizeBytes: (Number(a.kb) || 0) * 1024, ...(a.pub ? { publisher: String(a.pub).slice(0, 60) } : {}) }))
        .filter((a: StorageApp) => a.name),
      drives: arr(j.drives)
        .map((d: any) => ({ letter: String(d.letter ?? '').toUpperCase(), label: String(d.label ?? '').slice(0, 40), size: Number(d.size) || 0, free: Number(d.free) || 0 }))
        .filter((d: RemovableDrive) => /^[D-Z]$/.test(d.letter))
    };
  } catch {
    return { bin: 0, apps: [], drives: [] };
  }
}

/** Größe eines Ordners (für Temp/Modelle/Info-Bereiche), mit eigener Zeitgrenze */
async function dirSize(root: string, until: number): Promise<number> {
  return (await dirSizeFull(root, until)).total;
}
async function dirSizeFull(root: string, until: number): Promise<{ total: number; complete: boolean }> {
  let total = 0;
  const stack = [root];
  while (stack.length && Date.now() < until) {
    const dir = stack.pop()!;
    let d: fs.Dir;
    try {
      d = await fs.promises.opendir(dir);
    } catch {
      continue;
    }
    for await (const e of d) {
      const p = path.join(dir, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) total += await fs.promises.stat(p).then((s) => s.size).catch(() => 0);
    }
  }
  return { total, complete: stack.length === 0 };
}

async function scan(log: MainCtx['log']): Promise<StorageReport> {
  const t0 = Date.now();
  const until = t0 + SCAN_BUDGET_MS;
  const home = os.homedir();
  const sysP = systemInfo();
  let disk = { total: 0, free: 0 };
  try {
    const st = fs.statfsSync('C:\\');
    disk = { total: st.blocks * st.bsize, free: st.bavail * st.bsize };
  } catch {
    /* egal */
  }
  const folderSize = new Map<string, number>();
  const big: StorageFile[] = [];
  const oldDl: StorageFile[] = [];
  const dl = path.join(home, 'Downloads').toLowerCase();
  const stack: { dir: string; top: string }[] = [{ dir: home, top: '' }];
  let complete = true;
  while (stack.length) {
    if (Date.now() > until) {
      complete = false;
      break;
    }
    const { dir, top } = stack.pop()!;
    let d: fs.Dir;
    try {
      d = await fs.promises.opendir(dir);
    } catch {
      continue;
    }
    for await (const e of d) {
      if (e.isSymbolicLink()) continue;
      const p = path.join(dir, e.name);
      const lower = e.name.toLowerCase();
      if (e.isDirectory()) {
        if (SKIP_DIRS.has(lower) || lower.startsWith('onedrive') || (dir === home && lower.startsWith('.'))) continue;
        if (dir === home && lower === 'source') continue; // Projekte nicht durchsuchen
        stack.push({ dir: p, top: top || e.name });
      } else if (e.isFile()) {
        const st = await fs.promises.stat(p).catch(() => null);
        if (!st) continue;
        if (top) folderSize.set(top, (folderSize.get(top) ?? 0) + st.size);
        const f: StorageFile = { path: p, size: st.size, mtime: st.mtimeMs, kind: kindOf(e.name) };
        if (st.size >= BIG_FILE && isOfferable(p, home)) {
          big.push(f);
          if (big.length > 60) big.sort((a, b) => b.size - a.size).splice(40);
        }
        if (p.toLowerCase().startsWith(dl + path.sep) && st.size >= 10_000_000 && isOldDownload(f) && isOfferable(p, home)) oldDl.push(f);
      }
    }
  }
  const temp = await dirSize(os.tmpdir(), Date.now() + 4000);
  const models = await dirSize(path.join(home, '.ollama', 'models'), Date.now() + 3000);
  // Info: große geschützte Bereiche (nicht zum Löschen angeboten) – parallel, je max. 10 s
  const infoRoots: [string, string][] = [
    ['Programmdaten (AppData)', path.join(home, 'AppData')],
    ['Projekte (source)', path.join(home, 'source')],
    ['Programme', 'C:\\Program Files'],
    ['Programme (x86)', 'C:\\Program Files (x86)']
  ];
  const areas = (
    await Promise.all(infoRoots.map(async ([name, p]) => ({ name, ...(await dirSizeFull(p, Date.now() + 10_000).then((r) => ({ size: r.total, complete: r.complete }))) })))
  ).filter((a) => a.size > 0);
  const sys = await sysP;
  const report: StorageReport = {
    scannedAt: Date.now(),
    durationMs: Date.now() - t0,
    complete,
    disk,
    recycleBin: sys.bin,
    temp,
    folders: [...folderSize.entries()]
      .map(([name, size]) => ({ name, path: path.join(home, name), size }))
      .sort((a, b) => b.size - a.size)
      .slice(0, 10),
    bigFiles: big.sort((a, b) => b.size - a.size).slice(0, 25),
    oldDownloads: oldDl.sort((a, b) => b.size - a.size).slice(0, 25),
    apps: sys.apps,
    drives: sys.drives,
    models,
    areas: areas.sort((a, b) => b.size - a.size)
  };
  log(`Speicher: durchsucht in ${Math.round(report.durationMs / 1000)} s (${complete ? 'vollständig' : 'Zeitgrenze'}) · ${report.bigFiles.length} große Dateien · ${report.drives.length} Speicherkarte(n)`);
  return report;
}

/** Prüfsumme über Anfang + Ende (schnell, auch bei großen Videos) */
async function quickHash(file: string, size: number): Promise<string> {
  const h = crypto.createHash('sha256');
  const fd = await fs.promises.open(file, 'r');
  try {
    const n = Math.min(4_000_000, size);
    const a = Buffer.alloc(n);
    await fd.read(a, 0, n, 0);
    h.update(a);
    if (size > n) {
      const b = Buffer.alloc(n);
      await fd.read(b, 0, n, Math.max(0, size - n));
      h.update(b);
    }
  } finally {
    await fd.close();
  }
  return h.digest('hex');
}

export function createStorageEngine(ctx: MainCtx) {
  const { log } = ctx;
  const smoke = () => process.env.JARVIS_SMOKE === '1';
  const home = () => os.homedir();
  const checkFile = async (p: unknown) => {
    if (typeof p !== 'string' || !path.isAbsolute(p) || !isOfferable(p, home())) throw new Error('Diese Datei darf Jarvis nicht anfassen.');
    const st = await fs.promises.stat(p).catch(() => null);
    if (!st?.isFile()) throw new Error('Die Datei gibt es nicht mehr.');
    return st;
  };

  function register() {
    ipcMain.handle('storage:scan', () => scan(log));
    ipcMain.handle('storage:show', async (_e, p: unknown) => {
      if (typeof p === 'string' && path.isAbsolute(p) && p.toLowerCase().startsWith(home().toLowerCase())) shell.showItemInFolder(p);
    });
    ipcMain.handle('storage:settings', async (_e, which: unknown) => {
      const url = which === 'apps' ? 'ms-settings:appsfeatures' : which === 'cleanup' ? 'ms-settings:storagesense' : null;
      if (!url) return;
      log(`Speicher: Windows-Einstellung geöffnet (${which})`);
      if (!smoke()) await shell.openExternal(url);
    });
    ipcMain.handle('storage:trash', async (_e, p: unknown) => {
      try {
        const st = await checkFile(p);
        if (smoke()) {
          log('Speicher: Papierkorb im Test nur protokolliert');
          return { ok: true, value: { freed: st.size, test: true } };
        }
        await shell.trashItem(p as string);
        log(`Speicher: 1 Datei (${Math.round(st.size / 1e6)} MB) in den Papierkorb`);
        return { ok: true, value: { freed: st.size } };
      } catch (e) {
        return { ok: false, error: errMsg(e) };
      }
    });
    ipcMain.handle('storage:toCard', async (_e, p: unknown, letter: unknown) => {
      try {
        const st = await checkFile(p);
        const drives = (await systemInfo()).drives;
        const drive = drives.find((d) => d.letter === String(letter).toUpperCase());
        if (!drive) throw new Error('Die Speicherkarte ist nicht (mehr) eingesteckt.');
        const target = cardTarget(p as string, home(), drive.letter);
        if (!target) throw new Error('Ziel auf der Speicherkarte ist ungültig.');
        if (drive.free < st.size + 50_000_000) throw new Error('Auf der Speicherkarte ist nicht genug Platz.');
        if (fs.existsSync(target)) throw new Error('Auf der Karte gibt es schon eine Datei mit diesem Namen – nichts überschrieben.');
        if (smoke()) {
          log('Speicher: Verschieben auf Speicherkarte im Test nur protokolliert');
          return { ok: true, value: { freed: st.size, test: true } };
        }
        await fs.promises.mkdir(path.dirname(target), { recursive: true });
        await fs.promises.copyFile(p as string, target, fs.constants.COPYFILE_EXCL);
        const copied = await fs.promises.stat(target);
        if (copied.size !== st.size || (await quickHash(p as string, st.size)) !== (await quickHash(target, copied.size))) {
          await fs.promises.rm(target, { force: true }).catch(() => undefined);
          throw new Error('Die Kopie auf der Karte ist nicht gleich – Original bleibt, Kopie entfernt.');
        }
        await shell.trashItem(p as string);
        log(`Speicher: 1 Datei (${Math.round(st.size / 1e6)} MB) auf Speicherkarte ${drive.letter}: verschoben (geprüft), Original im Papierkorb`);
        return { ok: true, value: { freed: st.size, target } };
      } catch (e) {
        return { ok: false, error: errMsg(e) };
      }
    });
  }
  return { register, scan: () => scan(log) };
}
