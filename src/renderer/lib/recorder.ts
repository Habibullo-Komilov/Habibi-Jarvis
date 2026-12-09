// Mikrofon-Aufnahme als WAV (16 kHz, mono, 16 Bit) – dieses Format versteht Gemini direkt.
// Die Kamera wird hier nie angefragt (nur audio: true).
import { audioMeters, makeAnalyser } from './audioLevels';
import { NoiseFloor } from './conversation';

/** Zuhören-Reparatur: Mindestdauer gemessener Stimme, damit eine Aufnahme überhaupt erkannt wird */
export const MIN_VOICED_MS = 120; // 0.37: „Ja“/„Nein“ sind kürzer als 0,3 s – gemessen 85–256 ms

export function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + samples.length * 2, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buf;
}

/** Einfaches lineares Herunterrechnen auf die Zielrate. */
export function downsample(input: Float32Array, from: number, to: number): Float32Array {
  if (to >= from) return input;
  const ratio = from / to;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    for (let j = start; j < end; j++) sum += input[j];
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

/** Lineares Umrechnen zwischen Abtastraten (für den Vorlauf aus dem Dauer-Mikrofon) */
export function resample(input: Float32Array, from: number, to: number): Float32Array {
  if (from === to) return input;
  const n = Math.max(1, Math.round((input.length * to) / from));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * from) / to;
    const k = Math.floor(x);
    const f = x - k;
    const a = input[Math.min(k, input.length - 1)];
    const b = input[Math.min(k + 1, input.length - 1)];
    out[i] = a + (b - a) * f;
  }
  return out;
}

/** Messwerte der letzten Aufnahme – fürs Protokoll pro Äußerung (kein Ton) */
export interface RecordingInfo {
  device: string;
  rate: number;
  durationMs: number;
  prerollMs: number;
  rms: number;
  peak: number;
  voicedMs: number;
  /** 0.54: performance.now() der ersten/letzten Stimme */
  firstVoiceAt?: number;
  lastVoiceAt?: number;
  /** angewandter Pegel-Ausgleich (1 = unverändert) */
  gain?: number;
}

/** 0.37: gewählte Mikrofon-Einstellung (vom Assistenten „Mikrofon einrichten“) */
export interface MicChoice {
  deviceId: string;
  noiseSuppression: boolean;
  voiceIsolation: boolean;
  /** 0.95: Verstärkung je Gerät (1 = normal, bis 4×) – aus dem Mikrofon-Test */
  gain?: number;
}

export class Recorder {
  /** gilt für alle Aufnahmen; Änderung wirkt beim nächsten Öffnen des Mikrofons */
  static choice: MicChoice = { deviceId: '', noiseSuppression: true, voiceIsolation: true };
  /** nur für den Einrichtungs-Assistenten: eigene Einstellung für diese Aufnahme */
  override?: MicChoice;
  /** 0.37: Messwerte der zuletzt beendeten Aufnahme */
  lastInfo: RecordingInfo | null = null;
  private prerollMs = 0;
  private deviceLabel = 'unbekannt';
  private ctx?: AudioContext;
  private stream?: MediaStream;
  private node?: ScriptProcessorNode;
  private chunks: Float32Array[] = [];
  /** aktueller Pegel 0..1 für die Animation */
  level = 0;
  private silenceMs = 0;
  private heardVoice = false;
  /** Zuhören-Reparatur: wie lange insgesamt „Stimme“ gemessen wurde (unter 0,3 s → gar nicht erst erkennen lassen) */
  private voicedMs = 0;
  /** 0.54: Zeitpunkt (performance.now) der ersten und letzten Stimme – zum Zusammenkleben von Satzstücken */
  private firstVoiceAt = 0;
  private lastVoiceAt = 0;
  /** Zuhören-Reparatur: mitlernendes Grundgeräusch des Raums (bleibt zwischen Aufnahmen erhalten) */
  private noise = new NoiseFloor();
  private quietMs = 0;
  /** Stille nach dem Sprechen, ab der die Aufnahme endet */
  private endSilenceMs = 1800;
  private noSpeechMs = 0;
  private onNoSpeech?: () => void;

  constructor(private onAutoStop?: () => void) {}

  /** 0.37: läuft gerade eine Aufnahme? (Das Mikrofon selbst kann im Gespräch offen bleiben) */
  private recording = false;
  /** 0.37: Mikrofon zwischen den Sätzen offen lassen (Öffnen dauert auf diesem Laptop ~1,3 s – sonst fehlt der Satzanfang) */
  private keep = false;
  /** 0.37: höchste Aufnahmedauer – Hintergrund-Gespräche (Fernseher) ließen Aufnahmen sonst 20–30 s laufen */
  private maxMs = 120_000;
  private src?: MediaStreamAudioSourceNode;
  get active() {
    return this.recording;
  }
  /** Mikrofon ganz schließen (Gesprächsende) – danach ist die Windows-Mikrofonanzeige aus */
  release() {
    this.keep = false;
    if (this.recording) return;
    this.stream?.getTracks().forEach((t) => t.stop());
    void this.ctx?.close().catch(() => undefined);
    this.stream = undefined;
    this.ctx = undefined;
    this.src = undefined;
  }

  /** Windows liefert nur Stille (Mikrofon stummgeschaltet) */
  get muted() {
    return !!this.stream?.getAudioTracks()[0]?.muted;
  }

  /**
   * Aufnahme starten.
   * silenceMs: so lange Stille nach dem Sprechen beendet die Aufnahme (Standard 1,8 s; Gesprächsmodus 1,2 s)
   * noSpeechMs + onNoSpeech: sagt der Benutzer so lange gar nichts, wird onNoSpeech aufgerufen (Gesprächsende)
   */
  async start(opts: { silenceMs?: number; noSpeechMs?: number; onNoSpeech?: () => void; preroll?: { chunks: Float32Array[]; rate: number }; keepAlive?: boolean; maxMs?: number } = {}) {
    this.maxMs = opts.maxMs ?? 120_000;
    this.keep = !!opts.keepAlive;
    this.endSilenceMs = opts.silenceMs ?? 1800;
    this.noSpeechMs = opts.noSpeechMs ?? 0;
    this.onNoSpeech = opts.onNoSpeech;
    this.quietMs = 0;
    const alive = this.stream && this.ctx && this.src && this.stream.getAudioTracks()[0]?.readyState === 'live';
    if (!alive) {
      // 0.37: OHNE Pegel-Automatik – gemessen hob sie in Pausen das Raumrauschen 20-fach an (Ø 0,056 statt 0,0027).
      // Den Pegel gleicht Jarvis danach selbst aus (begrenzt, siehe stop()).
      this.stream = await navigator.mediaDevices.getUserMedia({
        // voiceIsolation: Sprach-Isolation des Geräts (z. B. Windows Studio Effects „Voice Clarity“), falls vorhanden
        audio: (() => {
          const c = this.override ?? Recorder.choice;
          return {
            ...(c.deviceId ? { deviceId: { exact: c.deviceId } } : {}),
            echoCancellation: true,
            noiseSuppression: c.noiseSuppression,
            autoGainControl: false,
            channelCount: 1,
            voiceIsolation: c.voiceIsolation
          } as MediaTrackConstraints;
        })(),
        video: false
      });
      this.ctx = new AudioContext();
      this.src = this.ctx.createMediaStreamSource(this.stream);
    }
    this.recording = true;
    const src = this.src!;
    const ctx = this.ctx!;
    this.node = ctx.createScriptProcessor(4096, 1, 1);
    this.chunks = [];
    this.prerollMs = 0;
    this.silenceMs = 0;
    this.heardVoice = false;
    this.voicedMs = 0;
    this.firstVoiceAt = 0;
    this.lastVoiceAt = 0;
    const rate = ctx.sampleRate;
    // Vorlauf (Dazwischenreden): schon Gesagtes übernehmen, wenn die Abtastrate passt
    if (opts.preroll && opts.preroll.chunks.length) {
      // 0.37: Vorlauf auch bei anderer Abtastrate übernehmen (linear umrechnen)
      this.chunks = opts.preroll.rate === rate ? [...opts.preroll.chunks] : opts.preroll.chunks.map((c) => resample(c, opts.preroll!.rate, rate));
      this.prerollMs = (this.chunks.reduce((n, c) => n + c.length, 0) / rate) * 1000;
      this.heardVoice = true;
      this.voicedMs = MIN_VOICED_MS; // der Wächter hat schon Stimme gemessen
      this.firstVoiceAt = performance.now() - this.prerollMs;
      this.lastVoiceAt = performance.now();
    }
    this.node.onaudioprocess = (e) => {
      const data = new Float32Array(e.inputBuffer.getChannelData(0));
      this.chunks.push(data);
      let sum = 0;
      for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
      const rms = Math.sqrt(sum / data.length);
      this.level = Math.min(1, rms * 8);
      // Automatisches Stoppen nach ~1,8 s Stille, sobald gesprochen wurde
      const ms = (data.length / rate) * 1000;
      // Zuhören-Reparatur: Schwelle passt sich dem Grundgeräusch an (vorher fest 0,02). Leise Sprache im ruhigen Raum
      // zählt jetzt mit; ob es wirklich Sprache war, entscheiden danach Spracherkennung und Prüfungen.
      if (this.noise.push(rms, ms)) {
        const now = performance.now();
        if (!this.firstVoiceAt) this.firstVoiceAt = now - ms;
        this.lastVoiceAt = now;
        this.heardVoice = true;
        this.voicedMs += ms;
        this.silenceMs = 0;
      } else if (this.heardVoice) {
        this.silenceMs += ms;
        if (this.silenceMs > this.endSilenceMs) this.onAutoStop?.();
      } else if (this.noSpeechMs) {
        this.quietMs += ms;
        if (this.quietMs > this.noSpeechMs) {
          const cb = this.onNoSpeech;
          this.onNoSpeech = undefined;
          cb?.();
        }
      }
      // Sicherheitsgrenze: max. 2 Minuten
      if (this.chunks.length * ms > this.maxMs) this.onAutoStop?.();
    };
    src.connect(this.node);
    this.node.connect(ctx.destination);
    // 3D-Kern: Echtzeit-Messung (Pegel + Frequenzen) – nur Zahlen, nichts wird gespeichert
    const an = makeAnalyser(ctx);
    src.connect(an);
    audioMeters.mic.attach(an);
  }

  /** Stoppt die Aufnahme und liefert WAV-Daten. */
  async stop(): Promise<ArrayBuffer | null> {
    const rate = this.ctx?.sampleRate ?? 48000;
    this.deviceLabel = this.stream?.getAudioTracks()[0]?.label?.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/i, '').slice(0, 60) || 'unbekannt';
    audioMeters.mic.attach(null);
    this.node?.disconnect();
    this.recording = false;
    if (!this.keep) this.release();
    this.level = 0;
    const len = this.chunks.reduce((n, c) => n + c.length, 0);
    if (!len) return null;
    const all = new Float32Array(len);
    let o = 0;
    for (const c of this.chunks) {
      all.set(c, o);
      o += c.length;
    }
    this.chunks = [];
    let sq = 0;
    let peak = 0;
    for (let i = 0; i < all.length; i++) {
      const v = all[i];
      sq += v * v;
      if (Math.abs(v) > peak) peak = Math.abs(v);
    }
    this.lastInfo = {
      device: this.deviceLabel,
      rate,
      durationMs: Math.round((all.length / rate) * 1000),
      prerollMs: Math.round(this.prerollMs),
      rms: Math.round(Math.sqrt(sq / all.length) * 1000) / 1000,
      peak: Math.round(peak * 1000) / 1000,
      voicedMs: Math.round(this.voicedMs),
      firstVoiceAt: this.firstVoiceAt,
      lastVoiceAt: this.lastVoiceAt
    };
    if (!this.heardVoice) return null;
    // 0.54: praktisch stumme Aufnahme (z. B. nur stiller Vorlauf) nie erkennen lassen – die Online-Erkennung erfand daraus
    // im Test ganze Sätze („E-Mail-Adresse www…“ bei Pegel 0). Echte Stimme hatte im Protokoll Spitzen ab etwa 0,03.
    if (peak < 0.012) return null;
    // 0.37: eigener Pegel-Ausgleich mit Grenzen – leise Stimme anheben (höchstens 8-fach), nie übersteuern
    // 0.95: Geräte-Verstärkung aus dem Mikrofon-Test kommt dazu (begrenzt, nie übersteuern)
    const devGain = Math.max(1, Math.min(4, (this.override ?? Recorder.choice).gain ?? 1));
    const gain = Math.min(10, (peak > 0.005 ? Math.min(8, 0.6 / peak) : 1) * devGain);
    if (gain > 1.05 || gain < 0.95) for (let i = 0; i < all.length; i++) all[i] *= gain;
    this.lastInfo.gain = Math.round(gain * 100) / 100;
    // Zuhören-Reparatur: kaum Stimme (unter 0,3 s) → nicht erkennen lassen (spart 3–4 s Rechenzeit pro leerer Aufnahme)
    if (this.voicedMs < MIN_VOICED_MS) return null;
    return encodeWav(downsample(all, rate, 16000), 16000);
  }

  cancel() {
    this.heardVoice = false;
    const keep = this.keep;
    void this.stop().then(() => {
      if (!keep) this.release();
    });
  }
}
