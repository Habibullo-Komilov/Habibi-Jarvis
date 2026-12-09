// 0.67: Videos bearbeiten – ffmpeg (native ARM64) unter %LOCALAPPDATA%\HabibiJarvis\ffmpeg.
// Sicherheit: Datei nur über den Windows-Dialog (oder im Test über JARVIS_SMOKE_VIDEO); der Pfad bleibt im Hauptprozess.
// Original wird nie verändert; Ergebnis = neue Datei daneben (ffmpeg -n). Nichts wird gelöscht oder hochgeladen.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, type ChildProcess } from 'node:child_process';
import { dialog, ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import { checkRange, ffmpegArgs, outputPath, parseDuration, progressPct, VIDEO_EXT, type TrimRange, type VideoOp } from '../../shared/videoEdit';

export function ffmpegExe(): string {
  const root = process.env.JARVIS_FFMPEG_ROOT || path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'ffmpeg');
  return path.join(root, 'bin', 'ffmpeg.exe');
}

const OPS: VideoOp[] = ['trim', 'small', 'mp3', 'vertical', 'mute'];

/** Länge des Videos (ffmpeg -i liefert sie auf stderr) */
function probe(exe: string, file: string): Promise<{ duration: number; hasVideo: boolean; hasAudio: boolean }> {
  return new Promise((resolve) => {
    const p = spawn(exe, ['-hide_banner', '-nostdin', '-i', file], { windowsHide: true });
    let err = '';
    p.stderr.on('data', (d: Buffer) => (err += d.toString('utf8')).length > 200_000 && p.kill());
    const t = setTimeout(() => p.kill(), 20_000);
    p.on('close', () => {
      clearTimeout(t);
      resolve({ duration: parseDuration(err), hasVideo: /Stream #.*Video:/.test(err), hasAudio: /Stream #.*Audio:/.test(err) });
    });
    p.on('error', () => resolve({ duration: 0, hasVideo: false, hasAudio: false }));
  });
}

export function registerVideoIpc(ctx: MainCtx, win: () => BrowserWindow | null) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  let current: { id: string; file: string; duration: number; size: number; hasAudio: boolean } | null = null;
  const made = new Set<string>();
  let proc: ChildProcess | null = null;

  ipcMain.handle('video:status', () => ({ available: fs.existsSync(ffmpegExe()) }));

  ipcMain.handle('video:pick', () =>
    wrap(async () => {
      const exe = ffmpegExe();
      if (!fs.existsSync(exe)) throw new Error('Das Video-Werkzeug (ffmpeg) fehlt.');
      let file = '';
      if (smoke && process.env.JARVIS_SMOKE_VIDEO) file = process.env.JARVIS_SMOKE_VIDEO;
      else {
        const w = win();
        const r = w
          ? await dialog.showOpenDialog(w, { title: 'Video auswählen', properties: ['openFile'], filters: [{ name: 'Videos', extensions: VIDEO_EXT }] })
          : null;
        if (!r || r.canceled || !r.filePaths[0]) return null;
        file = r.filePaths[0];
      }
      if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new Error('Die Datei gibt es nicht.');
      const info = await probe(exe, file);
      if (!info.hasVideo) throw new Error('Das sieht nicht nach einem Video aus.');
      current = { id: Math.random().toString(36).slice(2, 10), file, duration: info.duration, size: fs.statSync(file).size, hasAudio: info.hasAudio };
      log(`Video: Datei gewählt (${Math.round(info.duration)} s, ${Math.round(current.size / 1e6)} MB)`);
      return { id: current.id, name: path.basename(file), duration: info.duration, size: current.size, hasAudio: info.hasAudio };
    })
  );

  ipcMain.handle('video:run', (e, id: unknown, op: unknown, range: unknown) =>
    wrap(async () => {
      if (!current || current.id !== id) throw new Error('Bitte das Video neu auswählen.');
      if (typeof op !== 'string' || !OPS.includes(op as VideoOp)) throw new Error('Unbekannte Bearbeitung.');
      if (proc) throw new Error('Es läuft schon eine Bearbeitung.');
      const o = op as VideoOp;
      if ((o === 'mp3' || o === 'mute') && !current.hasAudio) throw new Error('Dieses Video hat keinen Ton.');
      let r: TrimRange | undefined;
      if (o === 'trim') {
        const x = range as TrimRange | null;
        r = { start: Number(x?.start), end: Math.min(Number(x?.end), current.duration || Infinity) };
        const bad = checkRange(r, current.duration);
        if (bad) throw new Error(bad);
      }
      const dir = path.dirname(current.file);
      const free = await fs.promises.statfs(dir).then((s) => s.bavail * s.bsize).catch(() => Infinity);
      if (free < current.size + 1_000_000_000) throw new Error('Zu wenig freier Speicher (Videogröße plus 1 GB Reserve nötig).');
      const out = outputPath(current.file, o, fs.existsSync);
      const args = ffmpegArgs(o, current.file, out, r);
      const duration = r ? r.end - r.start : current.duration;
      const t0 = Date.now();
      log(`Video: ${o} gestartet`);
      const code = await new Promise<number>((resolve) => {
        const p = spawn(ffmpegExe(), args, { windowsHide: true });
        proc = p;
        let last = -1;
        let tailErr = '';
        p.stderr?.on('data', (d: Buffer) => {
          const s = d.toString('utf8');
          tailErr = (tailErr + s).slice(-2000);
          const pct = progressPct(s, duration);
          if (pct !== null && pct !== last) {
            last = pct;
            e.sender.send('video:progress', pct);
          }
        });
        p.on('close', (c) => {
          if (c !== 0) log(`Video: ffmpeg Code ${c}: ${tailErr.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 300)}`);
          resolve(c ?? -1);
        });
        p.on('error', () => resolve(-1));
      });
      const cancelled = proc === null;
      proc = null;
      if (code !== 0) {
        // nur die eigene, unfertige Ausgabedatei aufräumen (nie das Original)
        if (out !== current.file && fs.existsSync(out)) fs.promises.rm(out, { force: true }).catch(() => undefined);
        throw new Error(cancelled ? 'Abgebrochen.' : 'ffmpeg konnte das Video nicht bearbeiten.');
      }
      made.add(out);
      const size = fs.statSync(out).size;
      log(`Video: ${o} fertig in ${Math.round((Date.now() - t0) / 1000)} s (${Math.round(size / 1e6)} MB)`);
      return { output: out, name: path.basename(out), size, seconds: Math.round((Date.now() - t0) / 1000) };
    })
  );

  ipcMain.handle('video:cancel', () => {
    const p = proc;
    proc = null;
    p?.kill();
  });

  /** Nur Ergebnisse aus dieser Sitzung im Explorer zeigen */
  ipcMain.handle('video:show', (_e, file: unknown) => {
    if (typeof file !== 'string' || !made.has(file)) return false;
    if (smoke) log('Video: Im Ordner zeigen (Test)');
    else shell.showItemInFolder(file);
    return true;
  });
}
