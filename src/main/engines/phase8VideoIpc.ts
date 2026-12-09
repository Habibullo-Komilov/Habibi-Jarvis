// 1.3.0 (Phase 8, Gruppe D): Video-Werkbank 5.0 – Pläne + Render nur mit Freigabe.
// Muster wie Phase 7 (video4:plan/video4:render), angepasst an Werkbank 5.0:
// „video5:plan“ liefert nur Plan-Objekte aus den Shared-Funktionen und rendert
// nichts. „video5:render“ läuft ausschließlich mit approved:true – sonst ehrliche
// Ablehnung. Der Plan wird im Main-Prozess aus den Roh-Parametern neu gebaut
// (kein ungeprüfter Filter-String aus dem Renderer). Alles lokal per FFmpeg, 0 €.
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { app, ipcMain } from 'electron';
import type { MainCtx } from './context';
import { writeFileAtomic } from '../safeWrite';
import {
  applyCameraMove,
  buildStoryboard,
  cameraMoves,
  freezePlan,
  hookVariants,
  pickHookVariant,
  sfxCatalog,
  sfxFilter,
  shortPlan,
  speedRampPlan,
  storyRenderPlan,
  storyToScenes,
  storyboardApproval,
  suggestShortMoment,
  type EnergySegment,
  type HookVariant,
  type SpeedRampSegmentInput,
  type StoryScene,
} from '../../shared/videoWorkbench5';

export interface Video5RenderResult {
  outputName: string;
  size: number;
  seconds: number;
  verifyOk: boolean;
  verifyMessage: string;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

function run(exe: string, args: string[], timeoutMs = 30_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(exe, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err ? ((err as NodeJS.ErrnoException).code === 'ENOENT' ? 127 : typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

function parseRampSegments(raw: unknown): SpeedRampSegmentInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 20).map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    return { start: num(o.start), end: num(o.end), from: num(o.from, 1), to: num(o.to, 1) };
  });
}

function parseEnergySegments(raw: unknown): EnergySegment[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 60).map((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    return { start: num(o.start), end: num(o.end), energy: num(o.energy), label: str(o.label, 60) };
  });
}

export function registerPhase8VideoIpc(ctx: MainCtx) {
  const { wrap } = ctx;

  // -------------------------------------------------------------------------
  // video5:plan – nur Pläne, kein Render. Art über payload.kind.
  // -------------------------------------------------------------------------
  ipcMain.handle('video5:plan', (_e, payloadRaw: unknown) =>
    wrap(() => {
      const p = (payloadRaw ?? {}) as Record<string, unknown>;
      switch (str(p.kind, 40)) {
        case 'speed-ramp':
          return { plan: speedRampPlan(parseRampSegments(p.segments)) };
        case 'freeze':
          return { plan: freezePlan(num(p.atSeconds), num(p.durationSeconds)) };
        case 'story': {
          const scenes = storyToScenes(str(p.story, 4000));
          return { scenes, plan: storyRenderPlan(scenes) };
        }
        case 'hooks':
          return { hooks: hookVariants(str(p.topic, 200), str(p.baseScript, 2000)) };
        case 'hook-pick': {
          const variants = (Array.isArray(p.variants) ? p.variants.slice(0, 3) : []) as HookVariant[];
          return { pick: pickHookVariant(variants, str(p.id, 40)) };
        }
        case 'camera':
          return { moves: cameraMoves() };
        case 'camera-apply':
          return { prompt: applyCameraMove(str(p.prompt, 500), str(p.moveId, 40)) };
        case 'short': {
          const moment = suggestShortMoment(parseEnergySegments(p.segments), num(p.targetSeconds, 30) || 30);
          return { moment, plan: shortPlan(moment) };
        }
        case 'storyboard': {
          const board = buildStoryboard(storyToScenes(str(p.story, 4000)));
          return { board, card: storyboardApproval(board) };
        }
        case 'sfx':
          return { catalog: sfxCatalog() };
        case 'sfx-filter':
          return { filter: sfxFilter(str(p.id, 40)) };
        default:
          throw new Error('Unbekannte Plan-Art – bitte eine Werkbank-5.0-Funktion wählen.');
      }
    })
  );

  // -------------------------------------------------------------------------
  // video5:render – nur mit approved:true, sonst ehrliche Ablehnung.
  // Der Plan wird hier aus den Roh-Parametern neu gebaut (Shared-Funktionen),
  // damit kein ungeprüfter FFmpeg-Filter aus dem Renderer ausgeführt wird.
  // -------------------------------------------------------------------------
  ipcMain.handle('video5:render', (e, payloadRaw: unknown) =>
    wrap(async (): Promise<Video5RenderResult> => {
      const p = (payloadRaw ?? {}) as Record<string, unknown>;
      if (p.approved !== true) {
        throw new Error('Rendern abgelehnt: keine Freigabe. Bitte zuerst den Plan ansehen und die Freigabe-Karte bestätigen.');
      }
      const kind = str(p.kind, 40);
      const ff = await resolveFfmpeg8();
      const dir = path.join(app.getPath('documents'), 'Jarvis-Projekte', 'Video-Werkbank-5');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = `video5-${Date.now()}`;
      const t0 = Date.now();

      if (kind === 'story' || kind === 'storyboard') {
        const scenes = storyToScenes(str(p.story, 4000));
        const plan = storyRenderPlan(scenes); // wirft ehrlich, wenn keine Szene da ist
        const outPath = await renderStoryScenes(ff, dir, stamp, scenes, (pct) => e.sender.send('wb:progress', pct));
        return verifyOutput(ff, outPath, t0, `${plan.scenes.length} Szenen, ca. ${plan.totalSeconds} s geplant`);
      }

      if (kind === 'speed-ramp' || kind === 'freeze' || kind === 'short') {
        const inputPath = resolveInputVideo(p.inputPath);
        let filterComplex: string;
        let label: string;
        if (kind === 'speed-ramp') {
          const plan = speedRampPlan(parseRampSegments(p.segments));
          filterComplex = plan.filterComplex;
          label = `Speed-Ramp: ${plan.originalSeconds} s → ${plan.resultSeconds} s`;
        } else if (kind === 'freeze') {
          const plan = freezePlan(num(p.atSeconds), num(p.durationSeconds));
          filterComplex = plan.filterComplex;
          label = `Freeze bei ${plan.atSeconds} s für ${plan.freezeSeconds} s`;
        } else {
          const moment = suggestShortMoment(parseEnergySegments(p.segments), num(p.targetSeconds, 30) || 30);
          const plan = shortPlan(moment);
          filterComplex = plan.ffmpegFilter;
          label = `Short ${moment.start}–${moment.end} s (${moment.seconds} s)`;
        }
        const outPath = path.join(dir, `${stamp}-${kind}.mp4`);
        e.sender.send('wb:progress', 10);
        const r = await run(ff, [
          '-y', '-i', inputPath,
          '-filter_complex', filterComplex,
          '-map', '[vout]', '-map', '[aout]',
          '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', outPath
        ], 240_000);
        if (r.code !== 0) throw new Error(`Render fehlgeschlagen (${label}): ${r.stderr.slice(-300)}`);
        e.sender.send('wb:progress', 95);
        return verifyOutput(ff, outPath, t0, label);
      }

      throw new Error(`Render-Art „${kind}“ gibt es nicht – Hooks, Kamera und SFX sind Plan-Hilfen und rendern kein eigenes Video.`);
    })
  );

  /** Ausgangs-Video ehrlich prüfen: muss existieren und ein Video sein. */
  function resolveInputVideo(raw: unknown): string {
    const inputPath = str(raw, 1000);
    if (!inputPath) throw new Error('Für Speed-Ramp, Freeze und Short brauche ich eine Ausgangs-Videodatei – bitte zuerst ein Video wählen.');
    const resolved = path.resolve(inputPath);
    if (!/\.(mp4|mov|mkv|webm)$/i.test(resolved)) throw new Error('Die Ausgangsdatei ist kein unterstütztes Video (mp4, mov, mkv, webm).');
    if (!fs.existsSync(resolved)) throw new Error('Die Ausgangs-Videodatei wurde nicht gefunden – bitte neu wählen.');
    return resolved;
  }

  /** Story-Szenen als faceless Farb-Szenen mit Text rendern (Muster: Werkbank 4.0). */
  async function renderStoryScenes(
    ff: string,
    dir: string,
    stamp: string,
    scenes: StoryScene[],
    onProgress: (pct: number) => void
  ): Promise<string> {
    const font = 'C\\\\:/Windows/Fonts/arial.ttf';
    const parts: string[] = [];
    for (let i = 0; i < scenes.length; i++) {
      const sc = scenes[i]!;
      const dur = Math.max(1, sc.durationSeconds);
      const part = path.join(dir, `${stamp}-teil${i + 1}.mp4`);
      const textFile = path.join(dir, `${stamp}-text${i + 1}.txt`);
      const wrapped = sc.text.replace(/(.{1,26})(\s|$)/g, '$1\n').trim();
      writeFileAtomic(textFile, wrapped);
      const r = await run(ff, [
        '-y', '-f', 'lavfi', '-i', `color=c=0x0f172a:s=1080x1920:d=${dur}:r=30`,
        '-vf', `drawtext=fontfile='${font}':textfile='${textFile.replace(/\\/g, '/')}':fontcolor=0xf8fafc:fontsize=54:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=16`,
        '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-t', String(dur), part
      ], 180_000);
      if (r.code !== 0) throw new Error(`Render fehlgeschlagen (Szene ${i + 1}): ${r.stderr.slice(-300)}`);
      parts.push(part);
      onProgress(Math.round(((i + 1) / scenes.length) * 70));
    }
    const listFile = path.join(dir, `${stamp}-liste.txt`);
    writeFileAtomic(listFile, parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
    const silentPath = path.join(dir, `${stamp}-stumm.mp4`);
    const rc = await run(ff, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', silentPath], 180_000);
    if (rc.code !== 0) throw new Error(`Zusammenfügen fehlgeschlagen: ${rc.stderr.slice(-300)}`);

    // Sanfter, selbst erzeugter Grundton (kein fremder Sound), ehrlich beschriftet.
    const total = Math.max(1, scenes.reduce((s, sc) => s + sc.durationSeconds, 0));
    const outPath = path.join(dir, `${stamp}-story.mp4`);
    const rm = await run(ff, [
      '-y', '-i', silentPath,
      '-f', 'lavfi', '-i', `sine=frequency=196:duration=${total}`,
      '-filter_complex', `[1:a]volume=0.12,afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(0, total - 1)}:d=1[a]`,
      '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', outPath
    ], 240_000);
    if (rm.code !== 0) throw new Error(`Ton fehlgeschlagen: ${rm.stderr.slice(-300)}`);
    onProgress(95);
    for (const p of [...parts, silentPath]) try { fs.unlinkSync(p); } catch { /* Teil bleibt liegen */ }
    return outPath;
  }

  /** Ergebnis ehrlich prüfen: Datei da, groß genug, Format lesbar. */
  async function verifyOutput(ff: string, outPath: string, t0: number, label: string): Promise<Video5RenderResult> {
    const stat = fs.statSync(outPath);
    const probe = await run(ff, ['-hide_banner', '-nostdin', '-i', outPath], 20_000);
    const ok = /Video:/.test(probe.stderr) && stat.size > 10_000;
    return {
      outputName: path.basename(outPath),
      size: stat.size,
      seconds: Math.round((Date.now() - t0) / 100) / 10,
      verifyOk: ok,
      verifyMessage: ok
        ? `Geprüft: ${label}, ${(stat.size / 1024 / 1024).toFixed(1)} MB. Lokal gerendert für 0 €. Vor dem Posten bitte ansehen und KI-Kennzeichnung setzen.`
        : 'Prüfung nicht eindeutig – bitte das Video kurz ansehen.'
    };
  }

  async function resolveFfmpeg8(): Promise<string> {
    const candidates = [
      path.join(app.getPath('documents'), 'Jarvis-Tools', 'ffmpeg', 'ffmpeg.exe'),
      path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
      'ffmpeg'
    ];
    for (const c of candidates) {
      if (c === 'ffmpeg' || fs.existsSync(c)) {
        const r = await run(c, ['-version'], 10_000);
        if (r.code === 0) return c;
      }
    }
    throw new Error('FFmpeg fehlt – Video-Rendering ist nicht möglich (winget install Gyan.FFmpeg).');
  }
}
