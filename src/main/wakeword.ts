// Aktivierungswort „Hey Jarvis“ – vollständig offline mit den offiziellen openWakeWord-Modellen (ONNX).
// Die Oberfläche schickt 16-kHz-Audio in 80-ms-Stücken; der Hilfsprozess meldet nur „erkannt“.
// Audio wird NUR im Arbeitsspeicher verarbeitet – nichts wird gespeichert oder gesendet.
// Modelle: github.com/dscripka/openWakeWord (Code Apache-2.0; vortrainierte Modelle CC BY-NC-SA 4.0 – privater Gebrauch).
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface WakePaths {
  python: string;
  models: string;
  worker: string;
}

export function wakePaths(
  base = process.env.JARVIS_HOME || path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis')
): WakePaths {
  return {
    // nutzt dieselbe Python-Umgebung wie Piper (enthält onnxruntime + numpy)
    python: path.join(base, 'piper', 'venv', 'Scripts', 'python.exe'),
    models: path.join(base, 'wakeword'),
    worker: path.join(base, 'wakeword', 'jarvis_wake_worker.py')
  };
}

export const WAKE_MODELS = ['melspectrogram.onnx', 'embedding_model.onnx', 'hey_jarvis_v0.1.onnx'];

export function wakeAvailable(p: WakePaths, exists: (f: string) => boolean = fs.existsSync) {
  return exists(p.python) && WAKE_MODELS.every((m) => exists(path.join(p.models, m)));
}

/** Python-Hilfsprozess: Verfahren wie openWakeWord (Mel-Spektrogramm → Sprachmerkmale → Wortmodell). */
export const WAKE_WORKER = `# HABIBI JARVIS – „Hey Jarvis“-Erkennung (automatisch erzeugt, nicht bearbeiten)
import sys, os, json, base64, collections
import numpy as np
import onnxruntime as ort

d = sys.argv[1]
opts = ort.SessionOptions(); opts.intra_op_num_threads = 1; opts.inter_op_num_threads = 1
def sess(n): return ort.InferenceSession(os.path.join(d, n), sess_options=opts, providers=["CPUExecutionProvider"])
mel = sess("melspectrogram.onnx"); emb = sess("embedding_model.onnx"); ww = sess("hey_jarvis_v0.1.onnx")
mel_in = mel.get_inputs()[0].name; emb_in = emb.get_inputs()[0].name; ww_in = ww.get_inputs()[0].name

def melspec(x):
    out = mel.run(None, {mel_in: x.astype(np.float32)[None, :]})[0]
    return np.squeeze(out) / 10 + 2

def embed(m76):
    return emb.run(None, {emb_in: m76.astype(np.float32)[None, :, :, None]})[0].reshape(96)

class Detector:
    def __init__(self):
        self.raw = collections.deque(maxlen=16000 * 10)
        self.mel = np.ones((76, 32), dtype=np.float32)
        noise = np.random.randint(-1000, 1000, 16000 * 4).astype(np.int16)
        m = melspec(noise)
        self.feat = np.array([embed(m[i:i + 76]) for i in range(0, m.shape[0] - 76, 8)], dtype=np.float32)
        self.n = 0
    def feed(self, chunk):  # chunk: 1280 Samples int16 (80 ms)
        self.raw.extend(chunk.tolist())
        x = np.array(list(self.raw)[-(1280 + 160 * 3):], dtype=np.int16)
        self.mel = np.vstack((self.mel, melspec(x)))[-970:]
        self.feat = np.vstack((self.feat, embed(self.mel[-76:])[None, :]))[-120:]
        self.n += 1
        if self.n < 5:
            return 0.0
        return float(ww.run(None, {ww_in: self.feat[-16:][None, :, :]})[0][0][0])

det = Detector()
def reply(o):
    sys.stdout.write(json.dumps(o) + "\\n"); sys.stdout.flush()
reply({"ready": True})
threshold = float(sys.argv[2]) if len(sys.argv) > 2 else 0.5
cool = 0
stat = None  # 0.85: Einmessen – höchsten Wert sammeln statt auszulösen
buf = np.zeros(0, dtype=np.int16)
for line in sys.stdin:
    line = line.strip()
    if not line:
        continue
    kind, data = line[0], line[1:]
    if kind == "T":
        threshold = float(data); continue
    if kind == "R":
        det = Detector(); buf = np.zeros(0, dtype=np.int16); continue
    if kind == "S":
        stat = 0.0; continue
    if kind == "E":
        reply({"stat": round(stat if stat is not None else -1.0, 3)}); stat = None; continue
    if kind != "A":
        continue
    buf = np.concatenate((buf, np.frombuffer(base64.b64decode(data), dtype=np.int16)))
    while len(buf) >= 1280:
        chunk, buf = buf[:1280], buf[1280:]
        s = det.feed(chunk)
        if stat is not None:
            stat = max(stat, s); continue
        if cool > 0:
            cool -= 1
        elif s >= threshold:
            cool = 25  # 2 s nicht erneut auslösen
            reply({"wake": round(s, 3)})
`;

/** Verwaltet den Erkennungs-Prozess. */
export class WakeWordService {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private buf = '';
  /** 0.85: wartet auf das Ergebnis einer Messung („Hey Jarvis einmessen“) */
  private statDone: ((v: number | null) => void) | null = null;
  onWake: (score: number) => void = () => undefined;
  /** Prozess unerwartet beendet (nicht durch stop()) */
  onCrash: (why: string) => void = () => undefined;

  constructor(
    private paths: WakePaths,
    private log: (...a: unknown[]) => void = () => undefined,
    private spawnFn: (cmd: string, args: string[]) => ChildProcessWithoutNullStreams = (cmd, args) =>
      spawn(cmd, args, { windowsHide: true })
  ) {}

  available() {
    return wakeAvailable(this.paths);
  }

  get running() {
    return !!this.proc;
  }

  start(threshold: number) {
    if (this.proc) return;
    try {
      if (!fs.existsSync(this.paths.worker) || fs.readFileSync(this.paths.worker, 'utf8') !== WAKE_WORKER) {
        fs.writeFileSync(this.paths.worker, WAKE_WORKER, 'utf8');
      }
    } catch (e) {
      this.log('Wake-Skript konnte nicht geschrieben werden:', e);
    }
    const p = this.spawnFn(this.paths.python, ['-I', '-u', this.paths.worker, this.paths.models, String(threshold)]);
    this.proc = p;
    this.buf = '';
    p.stdout.setEncoding('utf8');
    p.stdout.on('data', (d: string) => {
      this.buf += d;
      let nl: number;
      while ((nl = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, nl).trim();
        this.buf = this.buf.slice(nl + 1);
        try {
          const m = JSON.parse(line);
          if (typeof m.wake === 'number') this.onWake(m.wake);
          if (typeof m.stat === 'number') this.statDone?.(m.stat >= 0 ? m.stat : null);
        } catch {
          /* ignorieren */
        }
      }
    });
    p.stderr.on('data', (d: Buffer) => this.log('Wake stderr:', String(d).slice(0, 200)));
    p.on('exit', (code) => {
      this.log('Wake-Prozess beendet', code);
      if (this.proc === p) {
        this.proc = null;
        this.onCrash(`Code ${code}`);
      }
    });
    p.on('error', (e) => {
      this.log('Wake-Prozess Fehler', e.message);
      if (this.proc === p) {
        this.proc = null;
        this.onCrash(e.message);
      }
    });
  }

  /** 16-kHz-Audio (Int16) an den Erkenner – wird nicht gespeichert. */
  feed(pcm: Uint8Array) {
    if (!this.proc) return;
    try {
      // „A“ = Audio, „T“ = Schwelle, „R“ = Zurücksetzen
      this.proc.stdin.write('A' + Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength).toString('base64') + '\n');
    } catch {
      /* Prozess weg */
    }
  }

  /** 0.85: höchsten „Hey Jarvis“-Wert der nächsten ms Millisekunden messen (löst dabei nicht aus) */
  measure(ms: number): Promise<number | null> {
    const p = this.proc;
    if (!p || this.statDone) return Promise.resolve(null);
    return new Promise((resolve) => {
      let done = false;
      const finish = (v: number | null) => {
        if (done) return;
        done = true;
        this.statDone = null;
        resolve(v);
      };
      this.statDone = finish;
      try {
        p.stdin.write('S\n');
      } catch {
        return finish(null);
      }
      setTimeout(() => {
        try {
          this.proc?.stdin.write('E\n');
        } catch {
          return finish(null);
        }
        setTimeout(() => finish(null), 3000);
      }, ms);
    });
  }

  setThreshold(t: number) {
    this.proc?.stdin.write(`T${t}\n`);
  }

  /** Nach dem Aufwecken Zustand zurücksetzen (sonst löst der Nachhall erneut aus). */
  reset() {
    this.proc?.stdin.write('R\n');
  }

  stop() {
    const p = this.proc;
    this.proc = null;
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
      }, 1000);
    }
  }
}

/** Schwelle aus der Empfindlichkeit (0…1): empfindlicher = niedrigere Schwelle. */
export function wakeThreshold(sensitivity: number) {
  return Math.round((0.75 - 0.5 * Math.max(0, Math.min(1, sensitivity))) * 100) / 100; // 0.75 … 0.25
}
