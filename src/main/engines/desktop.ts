// Ansicht 1 „Jarvis-Desktop“ – Hauptprozess: Systemwerte, Ordner/Web/Programme öffnen, Medientasten
// und die Freigabe-Aktionen (Papierkorb leeren, Sperren, Abmelden, Neu starten, Herunterfahren).
import { isAllowedOpenUrl } from '../../shared/shareLocation';
import { PROJECTS } from '../../shared/projects';
import { app, ipcMain, shell } from 'electron';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import { GUARDED_TEXT, isDesktopFolder, isGuardedAction, isSafeWebUrl, type GuardedAction } from '../../shared/desktopConfig';
import { isTravelUrl } from '../../shared/travel';
import { cleanGeoQuery, nominatimUrl, nominatimWait, osmUserAgent, parseNominatim, type GeoPoint } from '../../shared/geo';

const geoCache = new Map<string, GeoPoint | null>();
let geoLastAt = 0;
let hereCache: { at: number; p: { lat: number; lon: number; accuracy: number } } | null = null;
import { createPowerCountdown, powerArgs, type PowerAction } from '../../shared/powerCountdown';
import type { WinHelper } from '../winhelper';
import type { MainCtx } from './context';

export interface DesktopStats {
  cpu: number;
  ramUsed: number;
  ramTotal: number;
  diskFree: number;
  diskTotal: number;
  /** 0.97: Auslagerungsdatei (Swap) in Bytes; 0 = Windows meldet keine */
  swapUsed: number;
  swapTotal: number;
  /** 0.97: alle Festplatten mit Belegung */
  disks: { letter: string; free: number; total: number }[];
  /** Bytes pro Sekunde seit der letzten Abfrage */
  netDown: number;
  netUp: number;
  binCount: number;
  binBytes: number;
}

export interface DesktopDeps {
  helper: WinHelper;
  cpuLoad: () => number;
  /** Programm über den bestehenden Programmstarter öffnen („öffne <name>“) */
  openApp: (name: string) => Promise<{ ok: boolean; message: string }>;
  /** Läuft gerade die Handsteuerung? Dann keine Freigabe-Aktion (Klicks könnten von der Hand kommen) */
  handActive: () => boolean;
  /** 0.38.3: Fenster für die Countdown-Anzeige */
  getWin: () => Electron.BrowserWindow | null;
}

const MEDIA = ['play', 'next', 'prev', 'volup', 'voldown', 'mute'] as const;
type MediaKey = (typeof MEDIA)[number];

export function createDesktopEngine(ctx: MainCtx, d: DesktopDeps) {
  const { log } = ctx;
  let lastNet: { rx: number; tx: number; t: number } | null = null;
  let extra = { netDown: 0, netUp: 0, binCount: 0, binBytes: 0 };
  let extraAt = 0;

  // 0.97: Auslagerungsdatei (Swap) echte Werte per CIM, höchstens alle 15 s
  let swap = { used: 0, total: 0 };
  let swapAt = 0;
  async function refreshSwap(): Promise<void> {
    if (Date.now() - swapAt < 15_000) return;
    swapAt = Date.now();
    const out = await new Promise<string>((resolve) => {
      execFile(
        'powershell.exe',
        ['-NoProfile', '-Command', "$p=Get-CimInstance Win32_PageFileUsage -ErrorAction SilentlyContinue; if($p){ '{0},{1}' -f (($p|Measure-Object AllocatedBaseSize -Sum).Sum), (($p|Measure-Object CurrentUsage -Sum).Sum) }"],
        { windowsHide: true, timeout: 10_000 },
        (_e, stdout) => resolve(String(stdout ?? '').trim())
      );
    });
    const m = out.match(/^(\d+),(\d+)$/);
    if (m) swap = { total: Number(m[1]) * 1024 * 1024, used: Number(m[2]) * 1024 * 1024 };
  }

  async function stats(): Promise<DesktopStats> {
    // Netzwerk und Papierkorb höchstens alle 3 s beim Windows-Helfer abfragen (spart Rechenzeit)
    if (Date.now() - extraAt > 3000) {
      extraAt = Date.now();
      // 0.48: nicht warten – der Helfer braucht beim ersten Mal ~5 s; CPU/RAM/Festplatte kommen sofort, Netzwerk/Papierkorb beim nächsten Abruf
      void d.helper
        .desktopStats()
        .catch(() => null)
        .then((r) => {
          if (!r) return;
          const now = Date.now();
          if (lastNet && now > lastNet.t) {
            const s = (now - lastNet.t) / 1000;
            extra.netDown = Math.max(0, (r.rx - lastNet.rx) / s);
            extra.netUp = Math.max(0, (r.tx - lastNet.tx) / s);
          }
          lastNet = { rx: r.rx, tx: r.tx, t: now };
          extra.binCount = r.binCount;
          extra.binBytes = r.binBytes;
        });
    }
    let diskFree = 0,
      diskTotal = 0;
    const disks: { letter: string; free: number; total: number }[] = [];
    for (const letter of 'CDEFGHIJKLMNOPQRSTUVWXYZ') {
      try {
        const st = fs.statfsSync(letter + ':\\');
        const total = st.blocks * st.bsize;
        if (total <= 0) continue;
        const free = st.bavail * st.bsize;
        disks.push({ letter, free, total });
        if (letter === 'C') {
          diskFree = free;
          diskTotal = total;
        }
      } catch {
        /* Laufwerk gibt es nicht */
      }
    }
    void refreshSwap();
    return { cpu: d.cpuLoad(), ramUsed: os.totalmem() - os.freemem(), ramTotal: os.totalmem(), diskFree, diskTotal, swapUsed: swap.used, swapTotal: swap.total, disks, ...extra };
  }

  function runGuarded(action: GuardedAction): Promise<{ ok: boolean; message: string }> {
    // Automatische Tests führen NIE echte Ein/Aus-Aktionen aus (Countdown läuft, am Ende wird nur protokolliert)
    const smoke = process.env.JARVIS_SMOKE === '1';
    if (smoke) {
      if (action === 'logoff' || action === 'restart' || action === 'shutdown') {
        const fake = (file: string, args: string[]) => {
          log(`Freigabe-Aktion im Test nur protokolliert: ${action} (${file} ${args.join(' ')})`);
          return Promise.resolve({ ok: true, message: '(Test)' });
        };
        return startCountdown(action, fake);
      }
      log(`Freigabe-Aktion im Test nur protokolliert: ${action}`);
      return Promise.resolve({ ok: true, message: `(Test) ${GUARDED_TEXT[action].title} würde jetzt ausgeführt.` });
    }
    log(`Freigabe-Aktion bestätigt: ${action}`);
    const run = (file: string, args: string[]) =>
      new Promise<{ ok: boolean; message: string }>((resolve) =>
        execFile(file, args, { windowsHide: true }, (err) => resolve(err ? { ok: false, message: err.message } : { ok: true, message: `${GUARDED_TEXT[action].title}: erledigt.` }))
      );
    switch (action) {
      case 'emptyBin':
        return d.helper.emptyRecycleBin().then((ok) => ({ ok, message: ok ? 'Der Papierkorb ist leer.' : 'Der Papierkorb konnte nicht geleert werden.' }));
      case 'lock':
        return run('rundll32.exe', ['user32.dll,LockWorkStation']);
      case 'logoff':
      case 'restart':
      case 'shutdown':
        return startCountdown(action, run);
    }
  }

  // 0.38.3 SICHERHEIT (Vorfall 28.11.): Abmelden/Neustart/Herunterfahren erst nach 30 s Countdown –
  // in dieser Zeit zeigt Jarvis groß „ABBRECHEN“, und „Stopp“/„Abbrechen“/„Nein“/Esc brechen ab.
  let runPower: (file: string, args: string[]) => Promise<{ ok: boolean; message: string }> = () => Promise.resolve({ ok: false, message: '' });
  const countdown = createPowerCountdown({
    notify: (v) => d.getWin()?.webContents.send('power:countdown', v ? { action: v.action, title: GUARDED_TEXT[v.action].title, until: v.until } : null),
    execute: (action) => void runPower('shutdown.exe', powerArgs(action)),
    log: (m) => log(m)
  });
  function startCountdown(action: PowerAction, run: (file: string, args: string[]) => Promise<{ ok: boolean; message: string }>) {
    runPower = run;
    countdown.start(action);
    return Promise.resolve({ ok: true, message: `${GUARDED_TEXT[action].title} in 30 Sekunden. Sag „Stopp“ oder klick auf Abbrechen.` });
  }
  const abortCountdown = (why = '') => countdown.abort(why);

  function register() {
    ipcMain.handle('power:abort', (_e, why?: string) => abortCountdown(String(why ?? '').slice(0, 60)));
    ipcMain.handle('desktop:stats', () => stats());
    ipcMain.handle('desktop:openFolder', async (_e, f: unknown) => {
      if (!isDesktopFolder(f)) return { ok: false, message: 'Unbekannter Ordner.' };
      const err = await shell.openPath(app.getPath(f));
      log(`Desktop: Ordner geöffnet (${f})`);
      return err ? { ok: false, message: err } : { ok: true, message: '' };
    });
    // 0.97: Live-HUD-Radial-Menü (Computer / Netzwerk) – nur diese festen Aktionen
    ipcMain.handle('hud:open', async (_e, what: unknown) => {
      if (what === 'computer') {
        execFile('explorer.exe', ['shell:MyComputerFolder'], { windowsHide: true }, () => undefined);
        log('HUD: Computer geöffnet');
        return { ok: true, message: '' };
      }
      if (what === 'network') {
        await shell.openExternal('ms-settings:network');
        log('HUD: Netzwerk-Einstellungen geöffnet');
        return { ok: true, message: '' };
      }
      return { ok: false, message: 'Unbekannte Aktion.' };
    });
    ipcMain.handle('desktop:openWeb', async (_e, url: unknown) => {
      const s = ctx.store.getSettings();
      // nur Adressen aus der eigenen Liste und nur https
      if (typeof url !== 'string' || !isSafeWebUrl(url) || !s.desktopWeb.some((l) => l.url === url)) return { ok: false, message: 'Diese Adresse ist nicht freigegeben.' };
      await shell.openExternal(url);
      return { ok: true, message: '' };
    });
    // 0.40: Ortssuche für die Karte (Nominatim/OSM) – höchstens 1 Anfrage pro Sekunde, Zwischenspeicher, eigene Kennung
    ipcMain.handle('travel:geocode', async (_e, q: unknown) => {
      if (typeof q !== 'string') return null;
      const query = cleanGeoQuery(q);
      if (query.length < 2) return null;
      const key = query.toLowerCase();
      if (geoCache.has(key)) return geoCache.get(key) ?? null;
      const wait = nominatimWait(geoLastAt, Date.now());
      if (wait) await new Promise((r) => setTimeout(r, wait));
      geoLastAt = Date.now();
      try {
        const res = await fetch(nominatimUrl(query), { headers: { 'User-Agent': osmUserAgent(app.getVersion()), Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
        if (!res.ok) {
          log(`Karte: Ortssuche fehlgeschlagen (HTTP ${res.status})`);
          return null;
        }
        const p = parseNominatim(await res.json());
        if (geoCache.size > 200) geoCache.clear();
        geoCache.set(key, p);
        log(`Karte: Ortssuche ${p ? 'gefunden' : 'nichts gefunden'}`);
        return p;
      } catch (err) {
        log(`Karte: Ortssuche nicht erreichbar (${(err as Error).name})`);
        return null;
      }
    });
    // 0.40: eigener Standort über den Windows-Standortdienst (Chromium in Electron hat keinen) – nur lesen, 2 Min. Zwischenspeicher
    ipcMain.handle('travel:whereami', async () => {
      if (hereCache && Date.now() - hereCache.at < 120_000) return hereCache.p;
      const script =
        "Add-Type -AssemblyName System.Device; $w = New-Object System.Device.Location.GeoCoordinateWatcher('Default'); [void]$w.TryStart($false, [TimeSpan]::FromSeconds(8)); " +
        "for ($i=0; $i -lt 40 -and ($w.Status -ne 'Ready'); $i++) { Start-Sleep -Milliseconds 250 }; $c = $w.Position.Location; " +
        "if ($c.IsUnknown) { 'X;' + $w.Permission + ';' + $w.Status } else { [string]::Format([Globalization.CultureInfo]::InvariantCulture, '{0};{1};{2}', $c.Latitude, $c.Longitude, $c.HorizontalAccuracy) }; $w.Stop()";
      const out = await new Promise<string>((resolve) =>
        execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 20_000 }, (err, stdout) => resolve(err ? '' : String(stdout).trim()))
      );
      const [a, b, c] = out.split(';');
      const lat = Number(a);
      const lon = Number(b);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
        log(`Karte: Windows-Standort nicht verfügbar (${a === 'X' ? `${b}/${c}` : 'keine Antwort'})`);
        return null;
      }
      const p = { lat, lon, accuracy: Math.round(Number(c) || 0) };
      hereCache = { at: Date.now(), p };
      log(`Karte: Windows-Standort ok (Genauigkeit ${p.accuracy} m)`);
      return p;
    });
    // 0.39: Wege – nur Google-Maps- und bahn.de-Adressen; im Testmodus nur protokolliert
    // 0.66: GitHub-Seiten der Projekt-Bibliothek + WhatsApp mit fertigem Text (Senden drückt der Inhaber)
    ipcMain.handle('safe:open', async (_e, url: unknown) => {
      if (typeof url !== 'string' || !isAllowedOpenUrl(url, PROJECTS.map((p) => p.repo))) return { ok: false, message: 'Diese Adresse ist nicht freigegeben.' };
      const host = new URL(url).hostname;
      if (process.env.JARVIS_SMOKE === '1') {
        log(`Öffnen (Test): ${host}`);
        return { ok: true, message: '' };
      }
      log(`Geöffnet: ${host}`);
      await shell.openExternal(url);
      return { ok: true, message: '' };
    });
    ipcMain.handle('travel:open', async (_e, url: unknown) => {
      if (typeof url !== 'string' || !isSafeWebUrl(url) || !isTravelUrl(url)) return { ok: false, message: 'Diese Adresse ist nicht freigegeben.' };
      const host = new URL(url).hostname;
      if (process.env.JARVIS_SMOKE === '1') {
        log(`Wege: würde öffnen ${host} (Test)`);
        return { ok: true, message: '' };
      }
      log(`Wege: geöffnet ${host}`);
      await shell.openExternal(url);
      return { ok: true, message: '' };
    });
    ipcMain.handle('desktop:openApp', async (_e, name: unknown) => {
      const s = ctx.store.getSettings();
      if (typeof name !== 'string' || !s.desktopApps.some((a) => a.name === name)) return { ok: false, message: 'Dieses Programm steht nicht auf der Liste.' };
      return d.openApp(name);
    });
    ipcMain.handle('desktop:media', async (_e, k: unknown) => {
      if (!(MEDIA as readonly string[]).includes(String(k))) return false;
      // 0.74: Tests verstellen nie die echte Lautstärke (nur protokolliert)
      if (process.env.JARVIS_SMOKE === '1') return (log(`Test: Medientaste ${String(k)} nur protokolliert`), true);
      return d.helper.mediaKey(k as MediaKey);
    });
    // Freigabe-Aktion: nur nach Klick auf „Bestätigen“ in der Karte – und nie, solange die Handsteuerung läuft
    ipcMain.handle('desktop:guarded', async (_e, action: unknown) => {
      if (!isGuardedAction(action)) return { ok: false, message: 'Unbekannte Aktion.' };
      if (d.handActive()) {
        log(`Freigabe-Aktion verweigert (Handsteuerung an): ${action}`);
        return { ok: false, message: 'Bitte zuerst die Handsteuerung ausschalten und dann mit der Maus bestätigen – Freigaben nie per Geste.' };
      }
      return runGuarded(action);
    });
  }

  return { register, stats };
}
