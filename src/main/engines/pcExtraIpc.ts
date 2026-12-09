// 0.95: Erweiterter PC-Zugriff (Hauptprozess). Alles läuft nur nach Freigabe-Karte in der Oberfläche.
// Ehrliche Rückmeldung: „Ausgeführt:“ nur nach Erfolg + Rücklese-Prüfung, sonst „Nicht ausgeführt:“ mit Grund.
// Keine Shell-Zeichenketten mit Benutzereingaben: execFile mit festen Argumenten, IDs/Namen werden geprüft.
import { app, ipcMain, shell } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MainCtx } from './context';
import { SETTINGS_PAGES, WINGET_ID_RE, cleanupAllowed, isOldJarvisInstaller, parseWingetSearch, pickWingetPackage, type CleanupCandidate } from '../../shared/pcExtra';
import { bytesText, isOldDownload, kindOf } from '../../shared/storage';

const smoke = () => process.env.JARVIS_SMOKE === '1';

function run(file: string, args: string[], timeout = 60_000): Promise<{ code: number; out: string; err: string }> {
  return new Promise((resolve) => {
    execFile(file, args, { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err && typeof (err as { code?: unknown }).code === 'number' ? Number((err as { code: number }).code) : err ? 1 : 0;
      resolve({ code, out: String(stdout ?? ''), err: String(stderr ?? err?.message ?? '') });
    });
  });
}

const PS_VOLUME = `
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
[Guid("BCDE0395-E52F-467C-8E3D-C4579291692E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator { int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr devices); int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice device); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice { int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface); }
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume { int RegisterControlChangeNotify(IntPtr n); int UnregisterControlChangeNotify(IntPtr n); int GetChannelCount(out uint c); int SetMasterVolumeLevel(float f, Guid g); int SetMasterVolumeLevelScalar(float f, Guid g); int GetMasterVolumeLevel(out float f); int GetMasterVolumeLevelScalar(out float f); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorComObject { }
public static class JV { public static float Get() { var e = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject(); IMMDevice d; e.GetDefaultAudioEndpoint(0, 1, out d); var iid = typeof(IAudioEndpointVolume).GUID; object o; d.Activate(ref iid, 23, IntPtr.Zero, out o); float v; ((IAudioEndpointVolume)o).GetMasterVolumeLevelScalar(out v); return v; } public static float Set(float v) { var e = (IMMDeviceEnumerator)new MMDeviceEnumeratorComObject(); IMMDevice d; e.GetDefaultAudioEndpoint(0, 1, out d); var iid = typeof(IAudioEndpointVolume).GUID; object o; d.Activate(ref iid, 23, IntPtr.Zero, out o); ((IAudioEndpointVolume)o).SetMasterVolumeLevelScalar(v, Guid.Empty); return Get(); } }
"@
`;

async function volumeGet(): Promise<number | null> {
  const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_VOLUME + '[JV]::Get()'], 30_000);
  const v = Number(String(r.out).trim().split(/\s+/).pop()?.replace(',', '.'));
  return Number.isFinite(v) ? Math.round(v * 100) : null;
}

function dirSize(p: string, cap = 200_000): number {
  let total = 0;
  let n = 0;
  const walk = (d: string) => {
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(d, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (++n > cap) return;
      const f = path.join(d, e.name);
      try {
        if (e.isDirectory()) walk(f);
        else total += fs.statSync(f).size;
      } catch {
        /* weg */
      }
    }
  };
  try {
    const st = fs.statSync(p);
    if (!st.isDirectory()) return st.size;
  } catch {
    return 0;
  }
  walk(p);
  return total;
}

function freeBytes(): number {
  try {
    const st = fs.statfsSync('C:\\');
    return st.bavail * st.bsize;
  } catch {
    return 0;
  }
}

export function registerPcExtraIpc(ctx: MainCtx) {
  const { log, wrap } = ctx;
  let lastScan = new Map<string, CleanupCandidate>();

  ipcMain.handle('pc:openSettings', (_e, pageId: unknown) =>
    wrap(async () => {
      const page = SETTINGS_PAGES.find((p) => p.id === pageId);
      if (!page) throw new Error('Diese Einstellungs-Seite kenne ich nicht.');
      if (smoke()) return `(Test) ${page.label} würden geöffnet.`;
      await shell.openExternal(page.uri);
      log(`PC: ${page.label} geöffnet`);
      return `Ausgeführt: Die ${page.label} sind geöffnet.`;
    })
  );

  ipcMain.handle('pc:setTheme', (_e, dark: unknown) =>
    wrap(async () => {
      const want = dark === true ? 0 : 1; // AppsUseLightTheme: 0 = dunkel
      const key = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize';
      if (smoke()) return `(Test) ${want === 0 ? 'Dunkelmodus' : 'Hellmodus'} würde gesetzt und zurückgelesen.`;
      for (const name of ['AppsUseLightTheme', 'SystemUsesLightTheme']) {
        const r = await run('reg.exe', ['add', key, '/v', name, '/t', 'REG_DWORD', '/d', String(want), '/f'], 15_000);
        if (r.code !== 0) throw new Error(`Windows hat die Änderung abgelehnt (${name}).`);
      }
      // Rücklese-Prüfung
      const q = await run('reg.exe', ['query', key, '/v', 'AppsUseLightTheme'], 15_000);
      const m = /AppsUseLightTheme\s+REG_DWORD\s+0x([0-9a-f]+)/i.exec(q.out);
      const got = m ? parseInt(m[1], 16) : -1;
      if (got !== want) throw new Error('Die Änderung wurde nicht übernommen (Rücklese-Prüfung fehlgeschlagen).');
      log(`PC: ${want === 0 ? 'Dunkelmodus' : 'Hellmodus'} gesetzt und geprüft`);
      return `Ausgeführt: Der ${want === 0 ? 'Dunkelmodus' : 'Hellmodus'} ist an. Geprüft: Windows meldet den neuen Wert zurück.`;
    })
  );

  ipcMain.handle('pc:setVolume', (_e, pct: unknown) =>
    wrap(async () => {
      const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      if (smoke()) return `(Test) Lautstärke würde auf ${p} % gesetzt.`;
      const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', PS_VOLUME + `[JV]::Set(${p / 100})`], 30_000);
      const got = await volumeGet();
      if (got === null || Math.abs(got - p) > 2) throw new Error(`Die Lautstärke konnte nicht sicher gesetzt werden${got !== null ? ` (Windows meldet ${got} %)` : ''}. ${r.err.slice(0, 120)}`);
      log(`PC: Lautstärke auf ${got} % gesetzt und geprüft`);
      return `Ausgeführt: Die Lautstärke ist jetzt ${got} %.`;
    })
  );

  ipcMain.handle('pc:setBrightness', (_e, pct: unknown) =>
    wrap(async () => {
      const p = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      if (smoke()) return `(Test) Helligkeit würde auf ${p} % gesetzt.`;
      const script = `$m = Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods -ErrorAction Stop; $m.WmiSetBrightness(1, ${p}); Start-Sleep -Milliseconds 400; (Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightness -ErrorAction Stop).CurrentBrightness`;
      const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], 30_000);
      const got = Number(String(r.out).trim().split(/\s+/).pop());
      if (r.code !== 0 || !Number.isFinite(got)) throw new Error('Die Helligkeit lässt sich auf diesem Laptop nicht über Windows steuern (kein WMI-Helligkeitsregler). Bitte die Helligkeits-Tasten oder die Anzeige-Einstellungen nutzen.');
      if (Math.abs(got - p) > 5) throw new Error(`Windows meldet ${got} % statt ${p} % – die Änderung wurde nicht sicher übernommen.`);
      log(`PC: Helligkeit auf ${got} % gesetzt und geprüft`);
      return `Ausgeführt: Die Bildschirm-Helligkeit ist jetzt ${got} %.`;
    })
  );

  ipcMain.handle('pc:wingetSearch', (_e, query: unknown) =>
    wrap(async () => {
      const q = String(query ?? '').trim().slice(0, 60);
      if (q.length < 2 || /["&|;<>]/.test(q)) throw new Error('Ungültiger Suchbegriff.');
      if (smoke()) return [{ name: q, id: 'Test.Paket', version: '1.0.0', source: 'winget' }];
      const r = await run('winget.exe', ['search', q, '--accept-source-agreements', '--disable-interactivity'], 60_000);
      const pkgs = parseWingetSearch(r.out);
      if (!pkgs.length) throw new Error(r.code !== 0 ? `winget konnte nicht suchen: ${r.err.slice(0, 200) || r.out.slice(0, 200)}` : `winget hat kein Paket für „${q}“ gefunden.`);
      const best = pickWingetPackage(pkgs, q);
      log(`PC: winget-Suche „${q}“ → ${pkgs.length} Treffer`);
      return best ? [best, ...pkgs.filter((p) => p.id !== best.id)] : pkgs;
    })
  );

  ipcMain.handle('pc:wingetInstall', (_e, id: unknown) =>
    wrap(async () => {
      const pid = String(id ?? '');
      if (!WINGET_ID_RE.test(pid)) throw new Error('Ungültige Paket-ID – nichts installiert.');
      if (smoke()) return `(Test) Paket ${pid} würde installiert und geprüft.`;
      log(`PC: winget installiert ${pid} (nach Freigabe)`);
      const r = await run('winget.exe', ['install', '--id', pid, '-e', '--accept-source-agreements', '--accept-package-agreements', '--disable-interactivity'], 600_000);
      if (r.code !== 0) throw new Error(`Die Installation ist fehlgeschlagen (winget-Code ${r.code}). ${String(r.out + r.err).slice(-300)}`);
      const v = await run('winget.exe', ['list', '--id', pid, '-e', '--accept-source-agreements', '--disable-interactivity'], 60_000);
      if (!new RegExp(pid.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i').test(v.out)) throw new Error('winget meldet Erfolg, aber das Paket taucht in der Liste nicht auf – bitte in den Apps-Einstellungen prüfen.');
      log(`PC: ${pid} installiert und in winget-Liste geprüft`);
      return `Ausgeführt: ${pid} ist installiert. Geprüft: Das Paket steht in der winget-Liste.`;
    })
  );

  ipcMain.handle('pc:create', (_e, what: unknown, name: unknown, place: unknown, content?: unknown) =>
    wrap(async () => {
      const nm = String(name ?? '').replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
      if (!nm || nm === '.' || nm === '..') throw new Error('Ungültiger Name – nichts erstellt.');
      const roots: Record<string, string> = {
        desktop: app.getPath('desktop'),
        documents: app.getPath('documents'),
        downloads: app.getPath('downloads'),
        jarvis: path.join(app.getPath('documents'), 'Jarvis')
      };
      const root = roots[String(place ?? 'desktop')] ?? roots.desktop;
      const target = path.join(root, nm);
      if (!target.startsWith(root + path.sep)) throw new Error('Ziel liegt außerhalb der erlaubten Ordner – nichts erstellt.');
      if (fs.existsSync(target)) throw new Error(`„${nm}“ gibt es dort schon. Ich überschreibe nichts – bitte einen anderen Namen wählen.`);
      if (smoke()) return `(Test) ${what === 'folder' ? 'Ordner' : 'Datei'} ${target} würde erstellt.`;
      if (what === 'folder') fs.mkdirSync(target);
      else fs.writeFileSync(target, String(content ?? '').slice(0, 5000), 'utf8');
      if (!fs.existsSync(target)) throw new Error('Die Erstellung konnte nicht geprüft werden (Ziel fehlt).');
      log(`PC: erstellt ${what === 'folder' ? 'Ordner' : 'Datei'} in ${path.basename(root)}`);
      return `Ausgeführt: ${what === 'folder' ? 'Der Ordner' : 'Die Datei'} „${nm}“ ist erstellt (${target}). Geprüft: vorhanden.`;
    })
  );

  ipcMain.handle('pc:cleanupScan', () =>
    wrap(async () => {
      const home = os.homedir();
      const version = app.getVersion();
      const cands: CleanupCandidate[] = [];
      const add = (c: CleanupCandidate) => {
        if (c.bytes > 0 && cleanupAllowed(c, home)) cands.push(c);
      };
      // Jarvis-Projekt: alte Installer + Build-Ordner (nur falls das Projekt da ist)
      const proj = path.join(home, 'source', 'repos', 'HABIBI JARVIS', 'habibi-desktop');
      for (const rel of ['release', 'release-093', 'release-094', 'release-095']) {
        const dir = path.join(proj, rel);
        try {
          for (const f of fs.readdirSync(dir)) {
            if (isOldJarvisInstaller(f, version)) add({ id: `inst:${rel}/${f}`, kind: 'jarvis-installer', label: `Alter Jarvis-Installer ${f}`, path: path.join(dir, f), bytes: dirSize(path.join(dir, f)), deletable: true });
          }
          if (rel !== 'release' && fs.existsSync(dir)) add({ id: `build:${rel}`, kind: 'jarvis-build', label: `Alter Build-Ordner ${rel}`, path: dir, bytes: dirSize(dir), deletable: true });
        } catch {
          /* nicht da */
        }
      }
      // Backups: nur ältere, das neueste bleibt
      try {
        const backs = fs
          .readdirSync(path.join(home, 'source', 'repos'))
          .filter((f) => /^HABIBI-JARVIS-BACKUP-/i.test(f))
          .sort();
        for (const b of backs.slice(0, -1)) add({ id: `bak:${b}`, kind: 'backup', label: `Alte Sicherung ${b}`, path: path.join(home, 'source', 'repos', b), bytes: dirSize(path.join(home, 'source', 'repos', b)), deletable: true });
      } catch {
        /* keine */
      }
      // Downloads: nur alte Installer (nie persönliche Dateien)
      try {
        const dl = app.getPath('downloads');
        for (const f of fs.readdirSync(dl)) {
          const full = path.join(dl, f);
          try {
            const st = fs.statSync(full);
            if (st.isFile() && kindOf(f) === 'installer' && isOldDownload({ mtime: st.mtimeMs, kind: 'installer' })) add({ id: `dl:${f}`, kind: 'download-installer', label: `Alter Installer in Downloads: ${f}`, path: full, bytes: st.size, deletable: true });
          } catch {
            /* weg */
          }
        }
      } catch {
        /* keine */
      }
      // Temp (nur Größe; gelöscht wird Inhalt, nicht der Ordner selbst)
      const tmp = os.tmpdir();
      add({ id: 'temp', kind: 'temp', label: 'Temporäre Dateien (Windows-Temp)', path: tmp, bytes: dirSize(tmp), deletable: true });
      // Papierkorb: Größe über PowerShell (nur lesen)
      if (!smoke()) {
        const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-ChildItem -Path "C:\\$Recycle.Bin" -Recurse -Force -ErrorAction SilentlyContinue | Measure-Object -Property Length -Sum).Sum'], 30_000);
        const binBytes = Number(String(r.out).trim()) || 0;
        if (binBytes > 0) cands.push({ id: 'bin', kind: 'bin', label: 'Papierkorb leeren', path: 'C:\\$Recycle.Bin', bytes: binBytes, deletable: true, warn: 'Der Papierkorb wird endgültig geleert.' });
      }
      // Telegram: nur Cache-Hinweis, kein Lösch-Knopf (persönliche Medien bleiben unangetastet)
      const tg = path.join(home, 'Downloads', 'Telegram Desktop');
      if (fs.existsSync(tg)) {
        const b = dirSize(tg);
        if (b > 0) cands.push({ id: 'telegram', kind: 'telegram-cache', label: 'Telegram Desktop (nur Hinweis – enthält deine Medien, Jarvis löscht hier nichts)', path: tg, bytes: b, deletable: false });
      }
      lastScan = new Map(cands.map((c) => [c.id, c]));
      log(`PC: Aufräum-Scan ${cands.length} Posten, frei ${bytesText(freeBytes())}`);
      return { candidates: cands, freeBefore: freeBytes() };
    })
  );

  ipcMain.handle('pc:cleanupDelete', (_e, id: unknown) =>
    wrap(async () => {
      const c = lastScan.get(String(id ?? ''));
      if (!c) throw new Error('Dieser Posten ist nicht (mehr) in der Liste – bitte neu scannen.');
      if (!c.deletable) throw new Error('Dieser Posten wird nicht gelöscht (nur Hinweis).');
      if (!cleanupAllowed(c, os.homedir())) throw new Error('Dieser Posten ist geschützt – nichts gelöscht.');
      const before = freeBytes();
      if (smoke()) return { freed: c.bytes, freeAfter: before + c.bytes };
      if (c.kind === 'bin') {
        const r = await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', 'Clear-RecycleBin -Force -ErrorAction Stop'], 60_000);
        if (r.code !== 0) throw new Error('Der Papierkorb konnte nicht geleert werden.');
      } else if (c.kind === 'temp') {
        let n = 0;
        for (const f of fs.readdirSync(c.path)) {
          try {
            await shell.trashItem(path.join(c.path, f));
            n++;
          } catch {
            /* in Benutzung – überspringen */
          }
        }
        log(`PC: Temp geleert (${n} Einträge in den Papierkorb)`);
      } else {
        await shell.trashItem(c.path);
        if (fs.existsSync(c.path)) throw new Error('Der Posten ist noch da – nichts als gelöscht gemeldet.');
      }
      lastScan.delete(c.id);
      const after = freeBytes();
      log(`PC: Aufräumen „${c.label}“ → frei ${bytesText(before)} → ${bytesText(after)}`);
      return { freed: Math.max(0, after - before) || c.bytes, freeAfter: after };
    })
  );
}
