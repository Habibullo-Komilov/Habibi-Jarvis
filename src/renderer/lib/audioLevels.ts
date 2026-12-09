// Ton-Analyse in Echtzeit für den 3D-Kern: Pegel + Bass / Mitte / Höhen.
// Zwei Quellen: Mikrofon (während Jarvis zuhört) und Piper-Stimme (während Jarvis spricht).
// Es wird nichts aufgenommen oder gespeichert – nur Zahlen für die Animation.

export interface Bands {
  level: number;
  bass: number;
  mid: number;
  high: number;
}
export const SILENT: Bands = { level: 0, bass: 0, mid: 0, high: 0 };

/** Frequenzbereiche (Hz) */
export const BAND_HZ = { bass: [80, 250], mid: [250, 2000], high: [2000, 6000] } as const;

/** Aus einem Spektrum (Bytes 0…255 je Frequenz) und dem Zeitsignal (−1…1) die Bänder 0…1 berechnen */
export function computeBands(freq: Uint8Array, time: Float32Array | null, sampleRate: number, fftSize: number): Bands {
  const hzPerBin = sampleRate / fftSize;
  const avg = (lo: number, hi: number) => {
    const a = Math.max(1, Math.floor(lo / hzPerBin));
    const b = Math.min(freq.length - 1, Math.ceil(hi / hzPerBin));
    if (b < a) return 0;
    let s = 0;
    let max = 0;
    for (let i = a; i <= b; i++) {
      s += freq[i];
      if (freq[i] > max) max = freq[i];
    }
    // Mittelwert + Spitze: auch ein schmaler Ton in einem breiten Band wird sichtbar
    return ((s / (b - a + 1)) * 0.6 + max * 0.4) / 255;
  };
  // leichte Kurve: leise Stimmen sichtbar machen, laute nicht übersteuern
  const shape = (v: number) => Math.min(1, Math.pow(Math.max(0, v - 0.08) / 0.62, 0.8));
  let level = 0;
  if (time && time.length) {
    let sum = 0;
    for (let i = 0; i < time.length; i++) sum += time[i] * time[i];
    level = Math.min(1, Math.sqrt(sum / time.length) * 6);
  }
  return { level, bass: shape(avg(...BAND_HZ.bass)), mid: shape(avg(...BAND_HZ.mid)), high: shape(avg(...BAND_HZ.high)) };
}

/** Schnell hoch, langsamer runter → lebendig statt zappelig */
export function envelope(prev: number, next: number, dtSec: number, attack = 0.03, release = 0.18) {
  const tau = next > prev ? attack : release;
  return prev + (next - prev) * (1 - Math.exp(-Math.max(0, dtSec) / tau));
}

class Meter {
  private analyser: AnalyserNode | null = null;
  private freq = new Uint8Array(0);
  private time = new Float32Array(0);
  private out: Bands = { ...SILENT };
  /** Zeitpunkt der letzten Ankunft von Ton (für den Test der Verzögerung) */
  lastAttach = 0;

  attach(a: AnalyserNode | null) {
    this.analyser = a;
    if (a) {
      this.freq = new Uint8Array(a.frequencyBinCount);
      this.time = new Float32Array(a.fftSize);
      this.lastAttach = performance.now();
    } else this.out = { ...SILENT };
  }
  get active() {
    return !!this.analyser;
  }
  /** Rohe Lautstärke (RMS 0…1) genau jetzt – 0, wenn gerade nichts abgespielt wird */
  rmsNow(): number {
    const a = this.analyser;
    if (!a) return 0;
    if (this.time.length !== a.fftSize) this.time = new Float32Array(a.fftSize);
    a.getFloatTimeDomainData(this.time);
    let s = 0;
    for (let i = 0; i < this.time.length; i++) s += this.time[i] * this.time[i];
    return Math.sqrt(s / this.time.length);
  }
  /** Einmal pro Bild aufrufen */
  read(dtSec: number): Bands {
    const a = this.analyser;
    const raw = a
      ? (a.getByteFrequencyData(this.freq), a.getFloatTimeDomainData(this.time), computeBands(this.freq, this.time, a.context.sampleRate, a.fftSize))
      : SILENT;
    this.out = {
      level: envelope(this.out.level, raw.level, dtSec),
      bass: envelope(this.out.bass, raw.bass, dtSec),
      mid: envelope(this.out.mid, raw.mid, dtSec),
      high: envelope(this.out.high, raw.high, dtSec, 0.02, 0.12)
    };
    return this.out;
  }
}

/** Gemeinsame Messstellen: Mikrofon und Jarvis-Stimme (Piper) */
export const audioMeters = { mic: new Meter(), voice: new Meter() };

/** Messknoten für eine Quelle anlegen (kleines FFT → wenig Rechenzeit, ~10 ms Fenster bei 48 kHz) */
export function makeAnalyser(ctx: BaseAudioContext): AnalyserNode {
  const a = ctx.createAnalyser();
  a.fftSize = 512;
  a.smoothingTimeConstant = 0.35;
  return a;
}
