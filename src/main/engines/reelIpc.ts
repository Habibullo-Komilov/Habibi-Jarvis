// 0.96 (Phase 3B): Video-Werkbank – Reel-Erzeugung mit FFmpeg (externer Prozess aus tools\ffmpeg, GPL-Lizenzhinweis in docs).
// Ablauf immer: Clip wählen (Datei-Suche oder Dialog) → Freigabe-Karte mit Einstellungen → Verarbeitung mit Fortschritt
// → Ergebnis-Karte mit Ausgabepfad, „Ordner öffnen“, „Video öffnen“. Kein automatisches Posten. Originale bleiben unverändert.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { dialog, ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import { parseDuration, progressPct } from '../../shared/videoEdit';
import {
  agentReelArgs,
  assFromWords,
  emphasisWindows,
  keepRanges,
  musicVolumeFactor,
  parseSilenceDetect,
  reelArgs,
  reelOutputName,
  srtFromSegments,
  type ReelSettings,
  type ReelTemplate,
  type SttSegment,
  type SttWord
} from '../../shared/videoReel';
import { groqTranscribeWords } from '../groqStt';
import { searchUserFiles } from './fileIpc';

export function toolsRoot(): string {
  return process.env.JARVIS_TOOLS_ROOT || path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'tools');
}

export function ffmpegExe096(): string {
  const inTools = path.join(toolsRoot(), 'ffmpeg', 'bin', 'ffmpeg.exe');
  if (fs.existsSync(inTools)) return inTools;
  return path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'ffmpeg', 'bin', 'ffmpeg.exe');
}

export function ffprobeExe096(): string {
  return path.join(path.dirname(ffmpegExe096()), 'ffprobe.exe');
}

export function signFontFile(): string {
  const candidates = ['C:\\Windows\\Fonts\\ariblk.ttf', 'C:\\Windows\\Fonts\\impact.ttf', 'C:\\Windows\\Fonts\\arialbd.ttf'];
  return candidates.find((c) => fs.existsSync(c)) ?? candidates[2];
}

export function reelOutDir(): string {
  const docs = path.join(os.homedir(), 'Documents', 'Jarvis-Videos');
  fs.mkdirSync(docs, { recursive: true });
  return docs;
}

interface ClipInfo {
  id: string;
  file: string;
  name: string;
  duration: number;
  size: number;
  hasAudio: boolean;
  width: number;
  height: number;
}

function runFf(exe: string, args: string[], timeoutMs = 30_000): Promise<{ code: number; stderr: string; stdout: string }> {
  return new Promise((resolve) => {
    const p = spawn(exe, args, { windowsHide: true });
    let stderr = '';
    let stdout = '';
    const t = setTimeout(() => p.kill(), timeoutMs);
    p.stderr.on('data', (d: Buffer) => (stderr += d.toString('utf8')).length > 400_000 && p.kill());
    p.stdout.on('data', (d: Buffer) => (stdout += d.toString('utf8')));
    p.on('close', (c) => {
      clearTimeout(t);
      resolve({ code: c ?? -1, stderr, stdout });
    });
    p.on('error', () => {
      clearTimeout(t);
      resolve({ code: -1, stderr, stdout });
    });
  });
}

async function probeClip(file: string): Promise<ClipInfo> {
  const r = await runFf(ffprobeExe096(), ['-v', 'error', '-show_entries', 'format=duration', '-show_entries', 'stream=codec_type,width,height', '-of', 'json', file]);
  let duration = 0;
  let width = 0;
  let height = 0;
  let hasAudio = false;
  let hasVideo = false;
  try {
    const j = JSON.parse(r.stdout);
    duration = Number(j?.format?.duration) || 0;
    for (const s of j?.streams ?? []) {
      if (s.codec_type === 'video') {
        hasVideo = true;
        width = Number(s.width) || 0;
        height = Number(s.height) || 0;
      }
      if (s.codec_type === 'audio') hasAudio = true;
    }
  } catch {
    const r2 = await runFf(ffmpegExe096(), ['-hide_banner', '-nostdin', '-i', file]);
    duration = parseDuration(r2.stderr);
    hasVideo = /Stream #.*Video:/.test(r2.stderr);
    hasAudio = /Stream #.*Audio:/.test(r2.stderr);
  }
  if (!hasVideo) throw new Error('Das sieht nicht nach einem Video aus.');
  return { id: Math.random().toString(36).slice(2, 10), file, name: path.basename(file), duration, size: fs.statSync(file).size, hasAudio, width, height };
}

/** Tonspur als WAV (16 kHz Mono) für Groq-STT herausziehen */
async function extractWav(file: string, tmp: string): Promise<Uint8Array> {
  const r = await runFf(ffmpegExe096(), ['-hide_banner', '-nostdin', '-y', '-i', file, '-vn', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', tmp], 120_000);
  if (r.code !== 0 || !fs.existsSync(tmp)) throw new Error('Die Tonspur konnte nicht gelesen werden.');
  return new Uint8Array(await fs.promises.readFile(tmp));
}

export function registerReelIpc(ctx: MainCtx, win: () => BrowserWindow | null) {
  const { wrap, log } = ctx;
  const clips = new Map<string, ClipInfo>();
  const made = new Set<string>();
  let busy = false;

  ipcMain.handle('reel:status', () => ({
    ffmpeg: fs.existsSync(ffmpegExe096()),
    ffprobe: fs.existsSync(ffprobeExe096()),
    font: path.basename(signFontFile()),
    outDir: reelOutDir()
  }));

  /** Clip per Datei-Dialog wählen (Pfad bleibt im Hauptprozess) */
  ipcMain.handle('reel:pick', (_e, kind: unknown) =>
    wrap(async () => {
      if (!fs.existsSync(ffmpegExe096())) throw new Error('FFmpeg fehlt (tools\\ffmpeg). Die Werkbank kann noch nicht arbeiten.');
      const w = win();
      const isMusic = kind === 'music';
      const r = w
        ? await dialog.showOpenDialog(w, {
            title: isMusic ? 'Musikdatei auswählen (nur deine eigene Musik)' : 'Video auswählen',
            properties: ['openFile'],
            filters: isMusic ? [{ name: 'Musik', extensions: ['mp3', 'wav', 'm4a', 'ogg', 'flac'] }] : [{ name: 'Videos', extensions: ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v'] }]
          })
        : null;
      if (!r || r.canceled || !r.filePaths[0]) return null;
      const file = r.filePaths[0];
      if (!fs.existsSync(file)) throw new Error('Die Datei gibt es nicht.');
      if (isMusic) return { id: 'music', name: path.basename(file), duration: 0, size: fs.statSync(file).size, hasAudio: true, file };
      const info = await probeClip(file);
      clips.set(info.id, info);
      log(`Werkbank: Clip gewählt (${Math.round(info.duration)} s, ${info.width}×${info.height})`);
      return { id: info.id, name: info.name, duration: info.duration, size: info.size, hasAudio: info.hasAudio };
    })
  );

  /** Clip über die vorhandene Datei-Suche finden („Mache ein Reel aus Urlaub“) */
  ipcMain.handle('reel:find', (_e, hint: unknown) =>
    wrap(async () => {
      if (typeof hint !== 'string' || hint.trim().length < 2) return null;
      const hits = searchUserFiles(hint.trim());
      const video = hits.find((h) => /\.(mp4|mov|mkv|avi|webm|m4v)$/i.test(h.path));
      if (!video) return null;
      const info = await probeClip(video.path);
      clips.set(info.id, info);
      return { id: info.id, name: info.name, duration: info.duration, size: info.size, hasAudio: info.hasAudio };
    })
  );

  interface ReelRunOpts {
    template: ReelTemplate;
    clip1: string;
    clip2?: string;
    signText?: string;
    musicFile?: string | null;
    musicPercent?: number;
    loopBackSec?: number;
    settings: ReelSettings;
  }

  ipcMain.handle('reel:run', (e, raw: unknown) =>
    wrap(async () => {
      if (busy) throw new Error('Es läuft schon eine Verarbeitung.');
      const o = raw as ReelRunOpts;
      const c1 = clips.get(o?.clip1);
      if (!c1) throw new Error('Bitte Clip 1 neu auswählen.');
      const c2 = o.clip2 ? clips.get(o.clip2) : undefined;
      if (o.template === 'agenten-reel' && !c2) throw new Error('Für das Agenten-Reel bitte auch Clip 2 auswählen.');
      const exe = ffmpegExe096();
      if (!fs.existsSync(exe)) throw new Error('FFmpeg fehlt (tools\\ffmpeg).');
      const outDir = reelOutDir();
      const free = await fs.promises.statfs(outDir).then((s) => s.bavail * s.bsize).catch(() => Infinity);
      if (free < 2_000_000_000) throw new Error('Zu wenig freier Speicher (mindestens 2 GB Reserve nötig).');
      const outName = reelOutputName(c1.name, o.template, (n) => fs.existsSync(path.join(outDir, n)));
      const out = path.join(outDir, outName);
      busy = true;
      const t0 = Date.now();
      const tmpFiles: string[] = [];
      try {
        e.sender.send('reel:progress', { pct: 2, phase: 'Vorbereitung' });
        let args: string[];
        let duration = c1.duration;
        if (o.template === 'agenten-reel' && c2) {
          const music = o.musicFile && fs.existsSync(o.musicFile) ? o.musicFile : null;
          const plan = agentReelArgs(c1.file, c2.file, out, {
            signText: (o.signText || 'MEIN JARVIS').slice(0, 90),
            fontFile: signFontFile(),
            clip1Dur: c1.duration,
            clip2Dur: c2.duration,
            loopBackSec: o.loopBackSec,
            musicFile: music,
            musicVolume: musicVolumeFactor(o.musicPercent ?? 25)
          });
          args = plan.args;
          duration = plan.duration;
          log(`Werkbank: Agenten-Reel gestartet (Schild, ${music ? 'mit Musik' : 'ohne Musik'}, Loop-Schnitt)`);
        } else {
          // Sprech-Video / einfaches Reel: Stille erkennen, STT für Untertitel, dann ein FFmpeg-Lauf
          let keep: { start: number; end: number }[] | undefined;
          let silences: { start: number; end: number }[] = [];
          if (o.settings.cutSilence && c1.hasAudio) {
            e.sender.send('reel:progress', { pct: 8, phase: 'Pausen suchen' });
            const det = await runFf(exe, ['-hide_banner', '-nostdin', '-i', c1.file, '-af', 'silencedetect=noise=-35dB:d=0.6', '-f', 'null', '-'], 180_000);
            silences = parseSilenceDetect(det.stderr);
            keep = keepRanges(silences, c1.duration);
            log(`Werkbank: ${silences.length} Pausen gefunden, ${keep.length} Stücke bleiben`);
          }
          let subtitleFile: string | null = null;
          let words: SttWord[] = [];
          if (o.settings.subtitles && c1.hasAudio) {
            e.sender.send('reel:progress', { pct: 18, phase: 'Sprache erkennen (Groq)' });
            const key = await ctx.secrets.get('groq').catch(() => null);
            if (!key) log('Werkbank: Kein Groq-Schlüssel – Untertitel werden ehrlich ausgelassen');
            else {
              const wavPath = path.join(os.tmpdir(), `jarvis-reel-${Date.now()}.wav`);
              tmpFiles.push(wavPath);
              const wav = await extractWav(c1.file, wavPath);
              const stt = await groqTranscribeWords(key, wav, 'de');
              words = stt.words;
              const subPath = path.join(os.tmpdir(), `jarvis-reel-${Date.now()}.${o.settings.wordSubtitles && words.length ? 'ass' : 'srt'}`);
              tmpFiles.push(subPath);
              if (o.settings.wordSubtitles && words.length) await fs.promises.writeFile(subPath, assFromWords(words), 'utf8');
              else await fs.promises.writeFile(subPath, srtFromSegments(stt.segments as SttSegment[]), 'utf8');
              subtitleFile = subPath;
              log(`Werkbank: Untertitel erzeugt (${words.length} Wörter, ${stt.segments.length} Abschnitte)`);
            }
          }
          const punch = o.settings.punchIn && words.length ? emphasisWindows(words, silences, c1.duration) : [];
          const plan = reelArgs(c1.file, out, { keep, subtitleFile, punch });
          args = plan.args;
          duration = plan.duration || c1.duration;
          log(`Werkbank: ${o.template === 'sprech-video' ? 'Sprech-Video' : 'Reel'} gestartet (Punch-ins: ${punch.length})`);
        }
        e.sender.send('reel:progress', { pct: 25, phase: 'Video wird erzeugt' });
        const code = await new Promise<number>((resolve) => {
          const p = spawn(exe, args, { windowsHide: true });
          let last = -1;
          let tail = '';
          p.stderr?.on('data', (d: Buffer) => {
            const s = d.toString('utf8');
            tail = (tail + s).slice(-3000);
            const pct = progressPct(s, duration);
            if (pct !== null && pct !== last) {
              last = pct;
              e.sender.send('reel:progress', { pct: 25 + Math.round(pct * 0.7), phase: 'Video wird erzeugt' });
            }
          });
          p.on('close', (c) => {
            if (c !== 0) log(`Werkbank: FFmpeg Code ${c}: ${tail.split('\n').filter(Boolean).slice(-2).join(' | ').slice(0, 400)}`);
            resolve(c ?? -1);
          });
          p.on('error', () => resolve(-1));
        });
        if (code !== 0) {
          if (fs.existsSync(out)) await fs.promises.rm(out, { force: true }).catch(() => undefined);
          throw new Error('Nicht ausgeführt: FFmpeg konnte das Reel nicht erzeugen. Das Original ist unverändert.');
        }
        const check = await probeClip(out);
        made.add(out);
        const size = fs.statSync(out).size;
        log(`Werkbank: Reel fertig in ${Math.round((Date.now() - t0) / 1000)} s (${check.width}×${check.height}, ${Math.round(size / 1e6)} MB)`);
        e.sender.send('reel:progress', { pct: 100, phase: 'Fertig' });
        return { output: out, name: outName, size, seconds: Math.round((Date.now() - t0) / 1000), width: check.width, height: check.height, duration: check.duration, hasAudio: check.hasAudio };
      } finally {
        busy = false;
        for (const f of tmpFiles) await fs.promises.rm(f, { force: true }).catch(() => undefined);
      }
    })
  );

  ipcMain.handle('reel:openFolder', (_e, file: unknown) => {
    if (typeof file !== 'string' || !made.has(file)) return false;
    shell.showItemInFolder(file);
    return true;
  });

  ipcMain.handle('reel:openVideo', (_e, file: unknown) => {
    if (typeof file !== 'string' || !made.has(file)) return false;
    void shell.openPath(file);
    return true;
  });
}
