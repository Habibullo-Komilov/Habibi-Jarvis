// Zweimal Klatschen → Jarvis erscheint.
// Läuft vollständig lokal: Es wird NUR die Lautstärke gemessen – nichts aufgenommen, gespeichert oder gesendet.
// 0.99 (Phase 4): Die reine Erkennungs-Logik liegt in src/shared/clapDetect.ts (testbar ohne Mikrofon).
import { ClapDetector } from '../../shared/clapDetect';

export { ClapDetector };

/**
 * Wandelt Mikrofon-Audio (z. B. 48 kHz, Float) in 16 kHz / 16 Bit um und liefert 80-ms-Stücke (1280 Samples),
 * wie sie der „Hey Jarvis“-Erkenner erwartet. Einfache Mittelung als Tiefpass – reicht für Sprache.
 */
export class Downsampler {
  private ratio: number;
  private pos = 0; // Position im Eingangssignal (Bruchteile möglich)
  private carry: number[] = [];
  private out = new Int16Array(1280);
  private n = 0;

  constructor(
    inputRate: number,
    private onChunk: (pcm: Int16Array) => void
  ) {
    this.ratio = inputRate / 16000;
  }

  push(input: Float32Array) {
    const data = this.carry.length ? Float32Array.from([...this.carry, ...input]) : input;
    let pos = this.pos;
    while (pos + this.ratio <= data.length) {
      const a = Math.floor(pos);
      const b = Math.min(data.length, Math.floor(pos + this.ratio));
      let sum = 0;
      for (let i = a; i < b; i++) sum += data[i];
      const v = b > a ? sum / (b - a) : data[a];
      this.out[this.n++] = Math.max(-32768, Math.min(32767, Math.round(v * 32767)));
      if (this.n === 1280) {
        this.onChunk(this.out.slice());
        this.n = 0;
      }
      pos += this.ratio;
    }
    const keep = Math.floor(pos);
    this.carry = Array.from(data.subarray(keep));
    this.pos = pos - keep;
  }
}

/** Hört im Hintergrund auf das Mikrofon: Doppelklatschen (nur Lautstärke) und optional Audio für „Hey Jarvis“. */
export class ClapListener {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private proc: ScriptProcessorNode | null = null;
  private paused = false;
  readonly detector: ClapDetector;
  /** Wenn gesetzt: 16-kHz-Audio für die lokale „Hey Jarvis“-Erkennung (wird nicht gespeichert) */
  onPcm16: ((pcm: Int16Array) => void) | null = null;
  /** Windows hat das Mikrofon stummgeschaltet (Mikrofon-Taste/Schnelleinstellungen) – true = es kommt nur Stille an */
  onMuteChange: ((muted: boolean) => void) | null = null;
  /** 0.37/0.54: Rückspeicher der letzten 8 s (Rohton, nur im Arbeitsspeicher) – damit der Satzanfang nach „Hey Jarvis“ nicht fehlt */
  private ring: { t: number; data: Float32Array }[] = [];
  private ringRate = 48000;
  /** Ton seit sinceMs (performance.now), höchstens maxMs zurück – oder undefined, wenn nichts da ist */
  recent(sinceMs: number, maxMs = 3500): { chunks: Float32Array[]; rate: number; peak: number } | undefined {
    const from = Math.max(sinceMs, performance.now() - maxMs);
    const chunks = this.ring.filter((c) => c.t >= from).map((c) => c.data);
    if (!chunks.length) return undefined;
    let peak = 0;
    for (const c of chunks) for (let i = 0; i < c.length; i += 8) peak = Math.max(peak, Math.abs(c[i]));
    return { chunks, rate: this.ringRate, peak };
  }

  constructor(
    private onDoubleClap: () => void,
    sensitivity = 0.5
  ) {
    this.detector = new ClapDetector(sensitivity);
  }

  get running() {
    return !!this.stream;
  }

  async start() {
    if (this.stream) return;
    // Ohne Rauschunterdrückung/Pegelautomatik – die würden das Klatschen „wegfiltern“
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false }
    });
    const track = this.stream.getAudioTracks()[0];
    if (track) {
      track.addEventListener('mute', () => this.onMuteChange?.(true));
      track.addEventListener('unmute', () => this.onMuteChange?.(false));
      if (track.muted) setTimeout(() => this.onMuteChange?.(true), 0);
    }
    this.ctx = new AudioContext();
    const src = this.ctx.createMediaStreamSource(this.stream);
    const an = this.ctx.createAnalyser();
    an.fftSize = 512;
    src.connect(an);
    // Audio für „Hey Jarvis“ (nur wenn eingeschaltet)
    const ds = new Downsampler(this.ctx.sampleRate, (pcm) => this.onPcm16?.(pcm));
    const proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this.ringRate = this.ctx.sampleRate;
    proc.onaudioprocess = (e) => {
      const ch = e.inputBuffer.getChannelData(0);
      const now = performance.now();
      this.ring.push({ t: now, data: new Float32Array(ch) });
      // 0.54: 8 s statt 4 s – während Jarvis ein Satzstück erkennt (1–3 s), soll das Weitergesprochene nicht verloren gehen
      while (this.ring.length && this.ring[0].t < now - 8000) this.ring.shift();
      if (!this.paused && this.onPcm16) ds.push(ch);
    };
    src.connect(proc);
    const mute = this.ctx.createGain();
    mute.gain.value = 0; // nichts hörbar ausgeben
    proc.connect(mute).connect(this.ctx.destination);
    this.proc = proc;
    const buf = new Float32Array(an.fftSize);
    const t0 = performance.now();
    this.timer = setInterval(() => {
      if (this.paused) return;
      an.getFloatTimeDomainData(buf);
      let peak = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = Math.abs(buf[i]);
        if (v > peak) peak = v;
      }
      if (this.detector.feed(peak, performance.now() - t0)) this.onDoubleClap();
    }, 15);
  }

  /** z. B. während Jarvis spricht oder zuhört */
  setPaused(p: boolean) {
    this.paused = p;
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.proc) this.proc.onaudioprocess = null;
    this.proc = null;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.ring = [];
    void this.ctx?.close();
    this.ctx = null;
  }
}

/** Kurzer, leiser „Bereit“-Ton nach dem Aufwecken. */
export function playChime() {
  try {
    const ac = new AudioContext();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(660, ac.currentTime);
    o.frequency.linearRampToValueAtTime(990, ac.currentTime + 0.12);
    g.gain.setValueAtTime(0.0001, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.18, ac.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + 0.25);
    o.connect(g).connect(ac.destination);
    o.start();
    o.stop(ac.currentTime + 0.3);
    setTimeout(() => void ac.close(), 600);
  } catch {
    /* ohne Ton weiter */
  }
}

