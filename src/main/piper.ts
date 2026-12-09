// Offline-Stimme „Piper“ (https://github.com/OHF-Voice/piper1-gpl).
// Piper läuft als kleiner, dauerhaft geöffneter Python-Hilfsprozess: Stimmen werden EINMAL geladen,
// danach liefert er pro Satz eine WAV-Datei (als Base64) – schneller als Echtzeit auf dem Snapdragon X.
// Text geht nur über stdin (JSON), nie über die Kommandozeile → keine Einschleusung von Befehlen möglich.
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const PIPER_VOICES = {
  de: 'de_DE-thorsten-high',
  en: 'en_GB-alan-medium'
} as const;
export type PiperLang = keyof typeof PIPER_VOICES;

export interface PiperPaths {
  root: string;
  python: string;
  voices: string;
  worker: string;
}

/** Standard-Ort der Installation (außerhalb des Projekts, später auf SSD verschiebbar). */
export function piperPaths(root = process.env.JARVIS_PIPER_ROOT || path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'piper')): PiperPaths {
  return {
    root,
    python: path.join(root, 'venv', 'Scripts', 'python.exe'),
    voices: path.join(root, 'voices'),
    worker: path.join(root, 'jarvis_piper_worker.py')
  };
}

export interface PiperStatus {
  available: boolean;
  voices: { lang: string; id: string; installed: boolean }[];
  reason?: string;
}

const VOICE_ID_RE = /^[a-z]{2}_[A-Z]{2}-[a-z0-9_]+-(x_low|low|medium|high)$/;

/** 0.42: alle vollständig installierten Stimmen im Ordner (Thorsten/Alan immer zuerst) */
export function installedPiperVoices(p: PiperPaths, exists: (f: string) => boolean = fs.existsSync, list: (d: string) => string[] = (d) => (fs.existsSync(d) ? fs.readdirSync(d) : [])): string[] {
  const ids = new Set<string>(Object.values(PIPER_VOICES));
  for (const f of list(p.voices)) if (f.endsWith('.onnx')) ids.add(f.slice(0, -5));
  return [...ids].filter((id) => VOICE_ID_RE.test(id) && exists(path.join(p.voices, id + '.onnx')) && exists(path.join(p.voices, id + '.onnx.json')));
}

/** „de“/„en“ (alte Aufrufe) oder eine Stimm-Kennung → Stimme, die der Hilfsprozess laden soll */
export function resolvePiperVoice(ref: string, installed: string[]): string | null {
  if (ref === 'de' || ref === 'en') return PIPER_VOICES[ref];
  return VOICE_ID_RE.test(ref) && installed.includes(ref) ? ref : null;
}

export function piperStatus(p: PiperPaths, exists: (f: string) => boolean = fs.existsSync, list?: (d: string) => string[]): PiperStatus {
  const inst = installedPiperVoices(p, exists, list);
  const all = new Set<string>([...Object.values(PIPER_VOICES), ...inst]);
  const voices = [...all].map((id) => ({ lang: id.slice(0, 2), id, installed: inst.includes(id) }));
  if (!exists(p.python)) return { available: false, voices, reason: 'Piper ist nicht installiert (Python-Umgebung fehlt).' };
  if (!voices.some((v) => v.installed)) return { available: false, voices, reason: 'Keine Piper-Stimme gefunden.' };
  return { available: true, voices };
}

/** Das Python-Skript des Hilfsprozesses. Liest JSON-Zeilen, antwortet mit JSON-Zeilen. */
export const WORKER_SCRIPT = `# HABIBI JARVIS – Piper-Hilfsprozess (automatisch erzeugt, nicht bearbeiten)
import sys, json, io, wave, base64, os, threading, queue
from piper import PiperVoice, SynthesisConfig

# 0.36: immer UTF-8 (Windows liest sonst cp1252 → Umlaute wurden zu Zeichensalat)
sys.stdin.reconfigure(encoding='utf-8', errors='replace')
sys.stdout.reconfigure(encoding='utf-8')
voices_dir = sys.argv[1]
cache = {}
jobs = queue.Queue()
lock = threading.Lock()

def voice(name):
    if name not in cache:
        cache[name] = PiperVoice.load(os.path.join(voices_dir, name + ".onnx"))
    return cache[name]

def reply(obj):
    with lock:
        sys.stdout.write(json.dumps(obj) + "\\n")
        sys.stdout.flush()

def reader():
    # liest Aufträge sofort mit – so kann "cancel" wartende Sätze verwerfen, ohne zu warten
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            req = json.loads(line)
        except Exception:
            continue
        if req.get("cancel"):
            kept = []
            while True:
                try:
                    j = jobs.get_nowait()
                except queue.Empty:
                    break
                if j is not None and j.get("preload"):
                    kept.append(j)
            for j in kept:
                jobs.put(j)
            continue
        jobs.put(req)
    jobs.put(None)

threading.Thread(target=reader, daemon=True).start()
reply({"ready": True})
while True:
    req = jobs.get()
    if req is None:
        break
    rid = req.get("id")
    try:
        v = voice(req["voice"])
        if req.get("preload"):
            reply({"id": rid, "ok": True})
            continue
        cfg = SynthesisConfig(length_scale=float(req.get("length_scale", 1.0)))
        buf = io.BytesIO()
        with wave.open(buf, "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(v.config.sample_rate)
            for chunk in v.synthesize(req["text"], syn_config=cfg):
                wf.writeframes(chunk.audio_int16_bytes)
        reply({"id": rid, "ok": True, "wav": base64.b64encode(buf.getvalue()).decode("ascii")})
    except Exception as e:
        reply({"id": rid, "ok": False, "error": str(e)[:300]})
`;

type Pending = { resolve: (b: Buffer) => void; reject: (e: Error) => void; timer: NodeJS.Timeout; keepOnCancel?: boolean };

export type SpawnFn = (cmd: string, args: string[]) => ChildProcessWithoutNullStreams;

/**
 * Verwaltet den Piper-Hilfsprozess: startet ihn bei Bedarf, verteilt Antworten nach id,
 * startet nach einem Absturz beim nächsten Satz neu, bricht wartende Sätze bei „Stopp“ ab.
 */
/** JSON nur aus ASCII-Zeichen (Umlaute als ä-Folge) – kommt unabhängig vom Windows-Zeichensatz richtig an */
export function asciiJson(obj: unknown): string {
  return JSON.stringify(obj).replace(/[\u007f-￿]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

export class PiperService {
  private proc: ChildProcessWithoutNullStreams | null = null;
  /** Prozess unerwartet beendet (nicht durch dispose()) */
  onCrash: (why: string) => void = () => undefined;
  private pending = new Map<number, Pending>();
  private nextId = 1;
  private buf = '';

  constructor(
    private paths: PiperPaths,
    private spawnFn: SpawnFn = (cmd, args) => spawn(cmd, args, { windowsHide: true }),
    private log: (...a: unknown[]) => void = () => undefined,
    private timeoutMs = 30_000
  ) {}

  status(): PiperStatus {
    return piperStatus(this.paths);
  }

  private ensureWorkerScript() {
    try {
      if (!fs.existsSync(this.paths.worker) || fs.readFileSync(this.paths.worker, 'utf8') !== WORKER_SCRIPT) {
        fs.writeFileSync(this.paths.worker, WORKER_SCRIPT, 'utf8');
      }
    } catch (e) {
      this.log('Piper-Skript konnte nicht geschrieben werden:', e);
    }
  }

  private start() {
    if (this.proc) return this.proc;
    this.ensureWorkerScript();
    // -I: isolierter Modus (keine fremden Module aus dem aktuellen Ordner), -u: ungepuffert
    const p = this.spawnFn(this.paths.python, ['-I', '-u', this.paths.worker, this.paths.voices]);
    this.proc = p;
    this.buf = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d: string) => this.onData(d));
    p.stderr.on('data', (d: Buffer) => this.log('Piper stderr:', String(d).slice(0, 300)));
    const dead = (why: string) => {
      if (this.proc !== p) return;
      this.proc = null;
      this.failAll(new Error(why));
      this.log(why);
      this.onCrash(why);
    };
    p.on('exit', (code) => dead(`Piper-Prozess beendet (Code ${code}).`));
    p.on('error', (e) => dead(`Piper konnte nicht gestartet werden: ${e.message}`));
    return p;
  }

  private onData(d: string) {
    this.buf += d;
    let nl: number;
    while ((nl = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, nl).trim();
      this.buf = this.buf.slice(nl + 1);
      if (!line) continue;
      let msg: any;
      try {
        msg = JSON.parse(line);
      } catch {
        continue;
      }
      if (msg.ready) continue;
      const job = this.pending.get(msg.id);
      if (!job) continue; // abgebrochen
      this.pending.delete(msg.id);
      clearTimeout(job.timer);
      if (msg.ok) job.resolve(msg.wav ? Buffer.from(msg.wav, 'base64') : Buffer.alloc(0));
      else job.reject(new Error(`Piper: ${msg.error ?? 'unbekannter Fehler'}`));
    }
  }

  private request(payload: object, keepOnCancel = false): Promise<Buffer> {
    const p = this.start();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('Piper antwortet nicht (Zeitüberschreitung).'));
      }, this.timeoutMs);
      this.pending.set(id, { resolve, reject, timer, keepOnCancel });
      p.stdin.write(asciiJson({ id, ...payload }) + '\n');
    });
  }

  /** Einen Satz sprechen lassen → WAV-Datei. */
  synth(text: string, voiceRef: string, lengthScale: number): Promise<Buffer> {
    const voice = resolvePiperVoice(voiceRef, installedPiperVoices(this.paths));
    if (!voice) return Promise.reject(new Error('Diese Piper-Stimme ist nicht installiert.'));
    return this.request({ text: text.slice(0, 2000), voice, length_scale: lengthScale });
  }

  /** 0.42: Ordner der Stimmen (für den Download) */
  get voicesDir(): string {
    return this.paths.voices;
  }

  /** Stimme vorab laden (beim Start), damit der erste Satz schnell kommt. */
  preload(ref: string): Promise<void> {
    // Laden einer Stimme dauert beim ersten Mal länger als ein Satz → großzügige Zeitgrenze, wird durch „Stopp“ nicht abgebrochen
    // 0.49: auch eine gewählte Stimm-Kennung („de_DE-kerstin-medium“), nicht nur „de“/„en“
    const voice = resolvePiperVoice(ref, installedPiperVoices(this.paths)) ?? PIPER_VOICES.de;
    return this.request({ voice, preload: true, text: '' }, true).then(() => undefined);
  }

  /** „Stopp“: noch nicht gelieferte Sätze verwerfen – hier UND im Hilfsprozess (dort wartende Aufträge löschen). */
  cancelAll() {
    if (this.proc) {
      try {
        this.proc.stdin.write(JSON.stringify({ cancel: true }) + '\n');
      } catch {
        /* Prozess schon weg */
      }
    }
    this.failAll(new Error('Abgebrochen.'), true);
  }

  private failAll(e: Error, onlyCancellable = false) {
    for (const [id, job] of this.pending) {
      if (onlyCancellable && job.keepOnCancel) continue;
      clearTimeout(job.timer);
      job.reject(e);
      this.pending.delete(id);
    }
  }

  /** Beim Beenden der App: stdin schließen → Hilfsprozess beendet sich selbst. */
  dispose() {
    const p = this.proc;
    this.proc = null;
    this.failAll(new Error('Beendet.'));
    if (p) {
      try {
        p.stdin.end();
      } catch {
        /* egal */
      }
      setTimeout(() => {
        try {
          p.kill();
        } catch {
          /* schon beendet */
        }
      }, 1500);
    }
  }
}
