// 0.81: Bildschirm-Video – Speichern der Aufnahme (Videos\Jarvis), danach mit ffmpeg (falls vorhanden) als MP4.
// Die Aufnahme selbst läuft in der Oberfläche (sichtbares rotes Zeichen); hier nur Bildschirm-Quelle, Datei schreiben, umwandeln.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { app, desktopCapturer, ipcMain, shell } from 'electron';
import type { MainCtx } from './context';
import { ffmpegExe } from './videoIpc';
import { REC_MIN_FREE_GB, recFileName } from '../../shared/screenRec';

/** Bildschirm-Freigabe nur kurz nach dem Befehl „Nimm meinen Bildschirm auf“ (10 s Fenster) – sonst nie */
let armedUntil = 0;
export const screenCaptureArmed = () => Date.now() < armedUntil;

export function registerScreenRecIpc(ctx: MainCtx) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  let cur: { file: string; fd: number; started: number; bytes: number } | null = null;
  const dir = () => (smoke && process.env.JARVIS_USERDATA ? path.join(process.env.JARVIS_USERDATA, 'Videos-Test') : path.join(app.getPath('videos'), 'Jarvis'));

  ipcMain.handle('rec:source', () =>
    wrap(async () => {
      const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } });
      if (!sources[0]) throw new Error('Ich finde keinen Bildschirm zum Aufnehmen.');
      armedUntil = Date.now() + 10_000;
      return sources[0].id;
    })
  );
  ipcMain.handle('rec:begin', () =>
    wrap(() => {
      if (cur) throw new Error('Es läuft schon eine Aufnahme.');
      const d = dir();
      fs.mkdirSync(d, { recursive: true });
      const free = fs.statfsSync(d);
      if ((free.bavail * free.bsize) / 1024 ** 3 < REC_MIN_FREE_GB) throw new Error(`Auf dem Laufwerk sind weniger als ${REC_MIN_FREE_GB} GB frei – ich nehme lieber nicht auf.`);
      const file = path.join(d, recFileName(new Date()));
      cur = { file, fd: fs.openSync(file, 'wx'), started: Date.now(), bytes: 0 };
      log('Bildschirm-Aufnahme gestartet (Befehl des Inhabers)');
      return true;
    })
  );
  ipcMain.handle('rec:chunk', (_e, data: unknown) => {
    if (!cur || !(data instanceof Uint8Array || data instanceof ArrayBuffer)) return false;
    const buf = Buffer.from(data instanceof ArrayBuffer ? new Uint8Array(data) : data);
    fs.writeSync(cur.fd, buf);
    cur.bytes += buf.length;
    return true;
  });
  ipcMain.handle('rec:end', () =>
    wrap(async () => {
      if (!cur) throw new Error('Es läuft keine Aufnahme.');
      const { file, fd, started, bytes } = cur;
      cur = null;
      fs.closeSync(fd);
      const seconds = (Date.now() - started) / 1000;
      if (bytes < 1000) {
        fs.rmSync(file, { force: true }); // leere Aufnahme (eigene, gerade angelegte Datei)
        throw new Error('Die Aufnahme ist leer geblieben.');
      }
      let out = file;
      const ff = ffmpegExe();
      if (fs.existsSync(ff)) {
        const mp4 = file.replace(/\.webm$/, '.mp4');
        const ok = await new Promise<boolean>((resolve) =>
          execFile(ff, ['-n', '-hide_banner', '-loglevel', 'error', '-i', file, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '26', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', mp4], { windowsHide: true, timeout: 15 * 60_000 }, (err) => resolve(!err))
        );
        if (ok && fs.existsSync(mp4) && fs.statSync(mp4).size > 1000) {
          fs.rmSync(file, { force: true }); // Zwischendatei (WebM) – das MP4 ist die Aufnahme
          out = mp4;
        }
      }
      log(`Bildschirm-Aufnahme gespeichert (${Math.round(seconds)} s, ${out.endsWith('.mp4') ? 'MP4' : 'WebM'})`);
      if (!smoke) shell.showItemInFolder(out);
      return { file: out, seconds, mp4: out.endsWith('.mp4') };
    })
  );
}
