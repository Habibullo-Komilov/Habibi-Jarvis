// 1.2.0 (Phase 7): „100% lokal“-Status, Echte-Funktionen-Prüfungen, Video-Werkbank 4.0.
// Ehrliche Status aus echten Proben (Ollama, ADB, Wissens-Index, Tresor) – kein Fake.
// Rendern nur nach Freigabe des Schnittplans (der Plan selbst rendert nichts).
import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { app, ipcMain } from 'electron';
import type { MainCtx } from './context';
import { allChunks } from '../knowledge';
import { MailAccountsStore } from '../mailAccounts';
import { piperPaths, piperStatus } from '../piper';
import { writeFileAtomic } from '../safeWrite';
import { WhisperStt } from '../whisper';
import { evaluateLocalStatus, type LocalStatus } from '../../shared/localStatus';
import type { FunctionProbes } from '../../shared/functionStatus';
import {
  buildBeforeAfter,
  buildCutPlan,
  cuesFromTranscript,
  cuesToSrt,
  parseEditInstruction,
  type CutPlan
} from '../../shared/videoWorkbench4';
import type { WbRenderResult } from '../../shared/types';

export interface Phase7Deps {
  ask: (system: string, user: string, temperature?: number) => Promise<string>;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

function run(exe: string, args: string[], timeoutMs = 30_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(exe, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
      const code = err ? ((err as NodeJS.ErrnoException).code === 'ENOENT' ? 127 : typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

async function fetchOk(url: string, timeoutMs: number, init?: RequestInit): Promise<Response | null> {
  try {
    const ctrl = new AbortController();
    const id = setTimeout(() => ctrl.abort(), timeoutMs);
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    clearTimeout(id);
    return r;
  } catch {
    return null;
  }
}

export function registerPhase7Ipc(ctx: MainCtx, deps: Phase7Deps) {
  const { wrap, log } = ctx;

  async function ollamaReachable(): Promise<boolean> {
    const s = ctx.store.getSettings();
    const r = await fetchOk(`${s.ollamaUrl.replace(/\/$/, '')}/api/tags`, 3000);
    return !!r && r.ok;
  }

  async function adbDeviceConnected(): Promise<boolean> {
    const candidates = [
      path.join(app.getPath('documents'), 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
      path.join(app.getPath('home'), 'OneDrive', 'Dokumente', 'Jarvis-Tools', 'platform-tools', 'adb.exe'),
      'adb'
    ];
    for (const exe of candidates) {
      const r = await run(exe, ['devices'], 8000);
      if (r.code === 0 && /\tdevice\b/.test(r.stdout)) return true;
    }
    return false;
  }

  async function probes(): Promise<FunctionProbes> {
    const s = ctx.store.getSettings();
    const [ollama, keys, adb, bridge] = await Promise.all([
      ollamaReachable(),
      ctx.secrets.allStatus().catch(() => []),
      adbDeviceConnected(),
      fetchOk('http://127.0.0.1:47820/', 1500)
    ]);
    const cloudKeyPresent = keys.some((k) => k.configured);
    const groqKey = keys.some((k) => k.provider === 'groq' && k.configured);
    const whisper = new WhisperStt(undefined, log).status();
    const piper = piperStatus(piperPaths());
    let gmailConnected = false;
    try {
      gmailConnected = new MailAccountsStore(app.getPath('userData')).list().some((m) => m.connected);
    } catch {
      gmailConnected = false;
    }
    let outlookConfigured = false;
    try {
      const raw = await ctx.secrets.get('outlook_client');
      outlookConfigured = !!raw && !!JSON.parse(raw)?.id;
    } catch {
      outlookConfigured = false;
    }
    let chunks = 0;
    try {
      chunks = allChunks(path.join(app.getPath('documents'), 'Jarvis-Wissen')).length;
    } catch {
      chunks = 0;
    }
    return {
      ollamaReachable: ollama,
      cloudKeyPresent,
      internet: ctx.netOnline(),
      cameraPermission: 'unknown', // ergänzt die Oberfläche per navigator.permissions
      adbDeviceConnected: adb,
      knowledgeIndexChunks: chunks,
      whisperModelPresent: whisper.available,
      gmailConnected,
      outlookConfigured,
      phoneBridgeRunning: !!bridge,
      ttsReady: piper.available || s.ttsEngine !== 'piper',
      sttReady: whisper.available || groqKey
    };
  }

  ipcMain.handle('local:status', () =>
    wrap(async (): Promise<LocalStatus> => {
      const s = ctx.store.getSettings();
      const reachable = await ollamaReachable();
      const localOnly = s.aiMode === 'offline';
      const lastProvider = localOnly ? 'ollama' : s.aiMode === 'online' ? s.provider : reachable ? 'ollama' : s.provider;
      return evaluateLocalStatus({
        ollamaReachable: reachable,
        localModel: s.ollamaModel,
        lastProvider,
        localOnly,
        internet: ctx.netOnline()
      });
    })
  );

  ipcMain.handle('functions:probes', () => wrap(() => probes()));

  ipcMain.handle('functions:test', (_e, idRaw: unknown) =>
    wrap(async (): Promise<string> => {
      const id = str(idRaw, 40);
      const s = ctx.store.getSettings();
      const t0 = Date.now();
      switch (id) {
        case 'brain': {
          const a = await deps.ask('Antworte nur mit dem Wort OK.', 'Sag OK.');
          return `Gehirn-Test bestanden (${Date.now() - t0} ms): „${a.trim().slice(0, 40)}“.`;
        }
        case 'offline-brain': {
          const r = await fetchOk(`${s.ollamaUrl.replace(/\/$/, '')}/api/generate`, 30000, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ model: s.ollamaModel, prompt: 'Sag nur: OK', stream: false, options: { num_predict: 6 } })
          });
          if (!r || !r.ok) throw new Error(`Offline-Gehirn (${s.ollamaModel}) antwortet nicht – läuft Ollama?`);
          const j = (await r.json()) as { response?: string };
          return `Offline-Test bestanden (${Date.now() - t0} ms): ${s.ollamaModel} sagt „${String(j.response ?? '').trim().slice(0, 40)}“ – ganz ohne Internet.`;
        }
        case 'stt': {
          const w = new WhisperStt(undefined, log).status();
          return w.available
            ? `Spracherkennung bereit: Whisper-Modell „${w.model ?? 'lokal'}“ gefunden. Drücke den Diktieren-Knopf und sprich einen Satz.`
            : `Whisper-Modell fehlt (${w.reason ?? 'nicht gefunden'}). Groq-Ersatz: ${(await ctx.secrets.allStatus()).some((k) => k.provider === 'groq' && k.configured) ? 'vorhanden' : 'fehlt auch'}.`;
        }
        case 'tts':
          return 'Stimmtest: Hallo Alex, ich bin dein Jarvis. Meine Stimme funktioniert.';
        case 'knowledge': {
          const chunks = allChunks(path.join(app.getPath('documents'), 'Jarvis-Wissen'));
          if (!chunks.length) throw new Error('Die Wissensbasis ist leer – importiere zuerst ein PDF oder einen Text unter 📚 Wissen.');
          return `Wissensbasis bereit: ${chunks.length} Textstücke im Index. Frage mich z. B. „Was ist Hypoglykämie?“`;
        }
        case 'research': {
          const r = await fetchOk('https://de.wikipedia.org/wiki/Berlin', 10000);
          if (!r || !r.ok) throw new Error('Recherche-Test fehlgeschlagen: Wikipedia ist gerade nicht erreichbar (Internet prüfen).');
          return `Recherche-Test bestanden (${Date.now() - t0} ms): Wikipedia erreichbar.`;
        }
        case 'phone-bridge': {
          const r = await fetchOk('http://127.0.0.1:47820/', 2000);
          if (!r) throw new Error('Die Telefon-Brücke antwortet nicht auf Port 47820.');
          return 'Telefon-Brücke läuft (Port 47820 antwortet).';
        }
        case 'phone': {
          const ok = await adbDeviceConnected();
          if (!ok) throw new Error('Kein Handy per ADB verbunden. Einrichtung: Entwickleroptionen + USB-Debugging (Anleitung im Handy-Panel).');
          return 'Handy ist per ADB verbunden.';
        }
        case 'gmail': {
          const p = await probes();
          return p.gmailConnected ? 'Gmail ist verbunden.' : 'Gmail ist noch nicht verbunden – ⚙ Einstellungen → Konten.';
        }
        case 'outlook': {
          const p = await probes();
          return p.outlookConfigured ? 'Outlook-Client-ID ist eingetragen.' : 'Outlook braucht noch deine Microsoft-Client-ID – ⚙ Einstellungen → Konten.';
        }
        default:
          throw new Error('Unbekannter Test.');
      }
    })
  );

  // -------------------------------------------------------------------------
  // Video-Werkbank 4.0: Schnitt per Anweisung (Plan → Freigabe → Render)
  // -------------------------------------------------------------------------
  ipcMain.handle('video4:plan', (_e, instructionRaw: unknown, scenesRaw: unknown) =>
    wrap(() => {
      const instruction = parseEditInstruction(str(instructionRaw, 500));
      const sceneTexts = (Array.isArray(scenesRaw) ? scenesRaw.slice(0, 12) : [])
        .map((s) => str((s as { text?: unknown })?.text, 300).trim())
        .filter(Boolean);
      if (!sceneTexts.length) throw new Error('Bitte mindestens eine Szene mit Text angeben.');
      const plan = buildCutPlan(instruction, { durationSec: instruction.targetSeconds ?? Math.max(12, sceneTexts.length * 5), sceneTexts });
      return { plan, beforeAfter: buildBeforeAfter(plan) };
    })
  );

  ipcMain.handle('video4:render', (e, planRaw: unknown) =>
    wrap(async (): Promise<WbRenderResult & { srtName?: string }> => {
      const plan = planRaw as CutPlan;
      if (!plan || !Array.isArray(plan.scenes) || !plan.scenes.length) throw new Error('Kein gültiger Schnittplan – bitte zuerst den Plan erstellen und freigeben.');
      const ff = await resolveFfmpeg7();
      const dir = path.join(app.getPath('documents'), 'Jarvis-Projekte', 'Video-Werkbank-4');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = `video4-${Date.now()}`;
      const font = 'C\\\\:/Windows/Fonts/arial.ttf';
      const fontSize = plan.instruction.subtitleSize === 'xlarge' ? 92 : plan.instruction.subtitleSize === 'large' ? 72 : 54;
      const parts: string[] = [];
      const t0 = Date.now();
      for (let i = 0; i < plan.scenes.length; i++) {
        const sc = plan.scenes[i];
        const dur = Math.max(1, sc.endSec - sc.startSec);
        const part = path.join(dir, `${stamp}-teil${i + 1}.mp4`);
        const textFile = path.join(dir, `${stamp}-text${i + 1}.txt`);
        const wrapped = (sc.text ?? '').replace(/(.{1,26})(\s|$)/g, '$1\n').trim();
        writeFileAtomic(textFile, wrapped);
        const bg = sc.kind === 'logo' ? '0x0b1020' : sc.kind === 'hook' ? '0x111827' : '0x0f172a';
        const r = await run(ff, [
          '-y', '-f', 'lavfi', '-i', `color=c=${bg}:s=1080x1920:d=${dur}:r=30`,
          '-vf', `drawtext=fontfile='${font}':textfile='${textFile.replace(/\\/g, '/')}':fontcolor=0xf8fafc:fontsize=${fontSize}:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=16`,
          '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-t', String(dur), part
        ], 180_000);
        if (r.code !== 0) throw new Error(`Render fehlgeschlagen (Szene ${i + 1}): ${r.stderr.slice(-300)}`);
        parts.push(part);
        e.sender.send('wb:progress', Math.round(((i + 1) / plan.scenes.length) * 70));
      }
      const listFile = path.join(dir, `${stamp}-liste.txt`);
      writeFileAtomic(listFile, parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
      const silentPath = path.join(dir, `${stamp}-stumm.mp4`);
      const rc = await run(ff, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', silentPath], 180_000);
      if (rc.code !== 0) throw new Error(`Zusammenfügen fehlgeschlagen: ${rc.stderr.slice(-300)}`);

      // Untertitel aus den Szenen-Texten (ehrlich: Skript-Untertitel mit Plan-Zeiten)
      const words = plan.scenes.flatMap((sc) => {
        const ws = (sc.text ?? '').split(/\s+/).filter(Boolean);
        const span = Math.max(0.4, (sc.endSec - sc.startSec) / Math.max(1, ws.length));
        return ws.map((w, k) => ({ word: w, start: sc.startSec + k * span, end: sc.startSec + (k + 1) * span }));
      });
      const srt = cuesToSrt(cuesFromTranscript(words));
      const srtPath = path.join(dir, `${stamp}.srt`);
      writeFileAtomic(srtPath, srt);

      // Sanfter Grundton als Musik + optional eingebrannte Untertitel
      const outPath = path.join(dir, `${stamp}.mp4`);
      const vol = Math.max(0, Math.min(1, plan.instruction.musicVolume));
      const total = Math.max(1, plan.totalSeconds);
      const args = [
        '-y', '-i', silentPath,
        '-f', 'lavfi', '-i', `sine=frequency=196:duration=${total}`,
        '-f', 'lavfi', '-i', `sine=frequency=262:duration=${total}`,
        '-filter_complex', `[1:a][2:a]amix=inputs=2:duration=first,volume=${vol.toFixed(2)},afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(0, total - 1)}:d=1[a]`,
        '-map', '0:v', '-map', '[a]', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', outPath
      ];
      if (plan.instruction.subtitlesEnabled) {
        const srtEsc = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
        args.splice(args.indexOf('-map'), 0, '-vf', `subtitles='${srtEsc}':force_style='FontSize=${plan.instruction.subtitleSize === 'xlarge' ? 30 : plan.instruction.subtitleSize === 'large' ? 24 : 18},PrimaryColour=&HFFFFFF,Outline=2,Alignment=2,MarginV=60'`);
      }
      const rm = await run(ff, args, 240_000);
      if (rm.code !== 0) throw new Error(`Ton/Untertitel fehlgeschlagen: ${rm.stderr.slice(-300)}`);
      e.sender.send('wb:progress', 95);
      for (const p of [...parts, silentPath]) try { fs.unlinkSync(p); } catch { /* Teil bleibt liegen */ }
      const stat = fs.statSync(outPath);
      const probe = await run(ff, ['-hide_banner', '-nostdin', '-i', outPath], 20_000);
      const ok = /1080x1920/.test(probe.stderr) && stat.size > 10_000;
      return {
        outputName: path.basename(outPath),
        srtName: path.basename(srtPath),
        size: stat.size,
        seconds: Math.round((Date.now() - t0) / 100) / 10,
        verifyOk: ok,
        verifyMessage: ok
          ? `Geprüft: 1080×1920, ${plan.scenes.length} Szenen, ${(stat.size / 1024 / 1024).toFixed(1)} MB. Untertitel ${plan.instruction.subtitlesEnabled ? 'eingebrannt + SRT-Datei' : 'nur als SRT-Datei'} (aus dem Skript, ehrlich beschriftet). Musik: sanfter Grundton, Lautstärke ${Math.round(vol * 100)} %.`
          : 'Prüfung nicht eindeutig – bitte das Video kurz ansehen.'
      };
    })
  );

  async function resolveFfmpeg7(): Promise<string> {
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
