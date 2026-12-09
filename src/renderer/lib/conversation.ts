// Gesprächsmodus: Hilfen, die ohne React testbar sind.
import type { SttVerdict } from '../../shared/sttcheck';

export type HeardAction =
  /** an die KI senden */
  | 'send'
  /** still weiter zuhören (Stille, Geräusch, Hintergrund) */
  | 'ignore'
  /** kurz nachfragen, ohne KI („Das habe ich nicht verstanden …“) */
  | 'ask-again'
  /** Gespräch beenden – nur noch Hintergrund */
  | 'end'
  /** Knopf-Aufnahme, aber unsicher: Text ins Eingabefeld zum Prüfen, nicht senden */
  | 'check';

/**
 * Stufe 1 (26.11.2026): Was tun mit dem, was die Spracherkennung geliefert hat?
 * strikes = wie oft hintereinander nur Geräusch/Hintergrund/Unverständliches kam. Ab 2 endet das Gespräch –
 * heute lief es sonst 10 Minuten mit Gesprächen anderer Personen weiter (24 unnötige KI-Anfragen).
 */
export function decideHeard(verdict: SttVerdict, conversation: boolean, strikes: number): { action: HeardAction; strikes: number } {
  if (verdict === 'ok') return { action: 'send', strikes: 0 };
  if (verdict === 'leer') return { action: 'ignore', strikes };
  if (!conversation) return { action: verdict === 'unsicher' || verdict === 'hintergrund' ? 'check' : 'ignore', strikes: 0 };
  const n = strikes + 1;
  if (n >= 2) return { action: 'end', strikes: 0 };
  return { action: verdict === 'unsicher' ? 'ask-again' : 'ignore', strikes: n };
}

/** Stufe 4: Fehlermeldung zum Vorlesen – nur der erste Satz, ohne Fachbegriffe in Klammern */
export function spokenError(message: string) {
  const first = (message.match(/^.*?[.!?](\s|$)/)?.[0] ?? message).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').replace(/\s+([.!?,])/g, '$1').trim();
  return `Entschuldige. ${first.length > 220 ? first.slice(0, 220) + ' …' : first}`;
}

export const ASK_AGAIN = 'Entschuldige, das habe ich nicht richtig verstanden. Sag es bitte noch einmal.';
export const END_NOISE = 'Ich höre gerade nur Hintergrundgeräusche, deshalb bin ich still. Sag „Hey Jarvis“, wenn du mich brauchst.';

// Zuhören-Reparatur: Nachfragen in der Sprache, die zuletzt gesprochen wurde (Deutsch bleibt Standard)
const ASK_AGAIN_BY_LANG: Record<string, string> = {
  de: ASK_AGAIN,
  en: "Sorry, I didn't catch that. Could you say it again?",
  ru: 'Извини, я не расслышал. Повтори, пожалуйста.',
  tg: 'Бубахшед, ман нафаҳмидам. Лутфан такрор кунед.',
  fa: 'ببخشید، متوجه نشدم. لطفاً دوباره بگویید.'
};
const END_NOISE_BY_LANG: Record<string, string> = {
  de: END_NOISE,
  en: 'I only hear background noise, so I will stay quiet. Say "Hey Jarvis" when you need me.',
  ru: 'Я слышу только фоновый шум, поэтому помолчу. Скажи «Hey Jarvis», когда понадоблюсь.',
  tg: 'Ман танҳо садои атрофро мешунавам, бинобар ин хомӯш мешавам. Вақте ки лозим бошад, «Hey Jarvis» гӯед.',
  fa: 'فقط صدای پس‌زمینه را می‌شنوم، پس ساکت می‌مانم. هر وقت لازم داشتید بگویید «Hey Jarvis».'
};
/** Nachfrage-Satz in der zuletzt gesprochenen Sprache; unbekannt → Deutsch */
export function askAgainText(lang?: string) {
  return ASK_AGAIN_BY_LANG[(lang ?? '').slice(0, 2)] ?? ASK_AGAIN;
}
/** „Nur Hintergrundgeräusche“-Satz in der zuletzt gesprochenen Sprache; unbekannt → Deutsch */
export function endNoiseText(lang?: string) {
  return END_NOISE_BY_LANG[(lang ?? '').slice(0, 2)] ?? END_NOISE;
}
/** Wörter mit mindestens zwei Buchstaben/Ziffern zählen – in jeder Schrift (Latein, Kyrillisch, Persisch) */
export function countRealWords(text: string) {
  return text.split(/\s+/).filter((w) => /[\p{L}\p{N}]{2,}/u.test(w)).length;
}

/** Wartezeit nach einer Antwort (Einstellung, Sekunden) → Millisekunden, auf 3…30 s begrenzt; Standard 6 s */
export function followUpMs(seconds: unknown) {
  const s = Number(seconds);
  return Math.round(Math.max(3, Math.min(30, Number.isFinite(s) && s > 0 ? s : 6)) * 1000);
}

/**
 * Zuhören-Reparatur: Grundgeräusch des Raums mitlernen. Als „Stimme“ zählt ein Abschnitt, der deutlich über dem
 * Grundgeräusch liegt. Die Untergrenze ist bewusst NIEDRIG (leise Sprache in ruhigen Räumen wird erkannt).
 * Ob es wirklich Ihre Sprache war, entscheidet NICHT die Lautstärke, sondern danach die Spracherkennung und die Prüfungen.
 * Dauerndes, gleichmäßiges Geräusch (Fernseher, Lüfter, Musik) hebt das Grundgeräusch an und hält die Aufnahme nicht endlos offen.
 */
export class NoiseFloor {
  floor: number;
  constructor(
    private minFloor = 0.004,
    private factor = 2.5,
    private minThreshold = 0.008,
    initial = 0.006
  ) {
    this.floor = initial;
  }
  /** Schwelle für „Stimme“ beim aktuellen Grundgeräusch */
  get threshold() {
    return Math.max(this.minThreshold, this.floor * this.factor);
  }
  /** einen Messwert verarbeiten; liefert true, wenn er als Stimme zählt */
  push(rms: number, ms: number): boolean {
    const voice = rms > this.threshold;
    // Grundgeräusch: sinkt schnell (Stille, 0,3 s), steigt bei leisem Geräusch mäßig (1,5 s) und während „Stimme“ nur sehr
    // langsam (20 s) – so werden lange Sätze nicht abgeschnitten, ein Dauergeräusch (Fernseher) wird aber mit der Zeit Grundgeräusch.
    const tau = rms < this.floor ? 300 : voice ? 20_000 : 1500;
    const k = Math.min(1, ms / tau);
    this.floor = Math.max(this.minFloor, this.floor + (rms - this.floor) * k);
    return voice;
  }
}

/** Sätze, mit denen der Benutzer das Gespräch beendet („Danke Jarvis“, „Stopp“, „Tschüss“ …) */
/** Anteil der gehörten Wörter, die auch in Jarvis' letzter Antwort vorkommen (0…1). Hoch = Jarvis hört sich selbst. */
export function echoOverlap(heard: string, lastAnswer: string) {
  // Zuhören-Reparatur: alle Schriften (vorher nur Latein → russisches/tadschikisches Echo wurde übersehen)
  const words = (t: string) => t.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu) ?? [];
  const h = words(heard);
  if (h.length < 3) return 0;
  const a = new Set(words(lastAnswer));
  return h.filter((w) => a.has(w)).length / h.length;
}

export function isConversationEnd(text: string) {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/[.!?,;:…]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // whisper schreibt den Namen oft anders („Javis“, „Jarwis“, „Charvis“ …)
    .replace(/\b(javis|jarwis|jawis|charvis|tscharvis|dschawis|dschavis|jervis|jarvi|jarvs|jarviss)\b/g, 'jarvis');
  return /^(danke|danke schön|dankeschön|vielen dank|danke dir|danke sehr)?( (jarvis|dir))?$/.test(t) && t.length > 0
    ? true
    : /^(stopp?|stop jarvis|stopp jarvis|halt|tschüss( jarvis)?|tschüs( jarvis)?|bis später( jarvis)?|ende|gespräch beenden|das war('?s| es| alles)( jarvis)?|danke( jarvis)? das war('?s| es| alles)|ok danke( jarvis)?|okay danke( jarvis)?|gute nacht( jarvis)?)$/.test(t);
}

/**
 * Erkennt, ob der Benutzer Jarvis ins Wort fällt – während Jarvis spricht.
 * Das Mikrofon läuft dabei MIT Echo-Unterdrückung; Jarvis' eigene Stimme kommt trotzdem leise an.
 * Deshalb: erst den Grundpegel messen (Jarvis' Echo), dann nur auslösen, wenn es deutlich lauter ist
 * und das eine Weile anhält.
 */
export class BargeInDetector {
  private samples: number[] = [];
  private baseline = 0;
  private loudMs = 0;
  private elapsed = 0;

  constructor(
    /** Mindestpegel (RMS), egal wie leise das Echo ist */
    private minLevel = 0.045,
    /** so viel lauter als das Echo */
    private factor = 3,
    /** so lange muss es laut sein */
    private holdMs = 300,
    /** Zeit zum Einmessen */
    private calibrateMs = 600
  ) {}

  // Mit Bezugssignal (Piper): wie stark kommt Jarvis' eigene Stimme im Mikrofon an?
  private refHist: { v: number; ms: number }[] = [];
  private ratios: number[] = [];
  private calMs = 0;
  private coupling = 0;

  /**
   * Neuer Messwert; true = Benutzer spricht dazwischen.
   * ref = Lautstärke (RMS) der Piper-Stimme, die gerade aus dem Lautsprecher kommt (undefined = unbekannt, z. B. Windows-Stimme).
   * Mit ref wird nur eingemessen, solange Jarvis WIRKLICH Ton abspielt (früher: auch in der Stille vor dem ersten Satz →
   * Schwelle zu niedrig → Jarvis unterbrach sich selbst).
   */
  push(rms: number, ms: number, ref?: number): boolean {
    if (ref !== undefined) return this.pushWithRef(rms, ms, ref);
    this.elapsed += ms;
    if (this.elapsed <= this.calibrateMs) {
      this.samples.push(rms);
      const sorted = [...this.samples].sort((a, b) => a - b);
      this.baseline = sorted[Math.floor(sorted.length * 0.8)] ?? 0; // eher hoch ansetzen (Echo-Spitzen)
      return false;
    }
    const threshold = Math.max(this.minLevel, this.baseline * this.factor);
    if (rms > threshold) this.loudMs += ms;
    else this.loudMs = Math.max(0, this.loudMs - ms * 0.5);
    return this.loudMs >= this.holdMs;
  }

  private pushWithRef(rms: number, ms: number, ref: number): boolean {
    // Echo kommt verzögert und hallt nach → größte Stimm-Lautstärke der letzten ~450 ms als Bezug
    this.refHist.push({ v: ref, ms });
    let span = 0;
    for (let i = this.refHist.length - 1; i >= 0; i--) {
      span += this.refHist[i].ms;
      if (span > 450) {
        this.refHist.splice(0, i);
        break;
      }
    }
    const refMax = Math.max(0, ...this.refHist.map((r) => r.v));
    if (this.calMs < this.calibrateMs + 200) {
      // nur einmessen, solange Jarvis hörbar spricht
      if (refMax > 0.01) {
        this.ratios.push(rms / refMax);
        this.calMs += ms;
        const sorted = [...this.ratios].sort((a, b) => a - b);
        this.coupling = sorted[Math.floor(sorted.length * 0.9)] ?? 0; // vorsichtig hoch
      }
      return false;
    }
    const threshold = Math.max(this.minLevel, this.coupling * refMax * this.factor);
    if (rms > threshold) this.loudMs += ms;
    else this.loudMs = Math.max(0, this.loudMs - ms * 0.5);
    return this.loudMs >= this.holdMs + 100;
  }

  get threshold() {
    return Math.max(this.minLevel, this.baseline * this.factor);
  }
}

/** Mikrofon-Wächter während Jarvis spricht (eigener Stream mit Echo-Unterdrückung).
 * Hält die letzten ~1,5 s Audio vor, damit beim Dazwischenreden die ersten Wörter nicht verloren gehen. */
export class BargeInMonitor {
  private stream?: MediaStream;
  private ctx?: AudioContext;
  private node?: ScriptProcessorNode;
  private ring: Float32Array[] = [];

  /** reference: liefert die aktuelle Lautstärke der Piper-Stimme (oder undefined = keine Bezugsmessung, altes Verfahren) */
  constructor(private reference?: () => number | undefined) {}

  async start(onBargeIn: (preroll: { chunks: Float32Array[]; rate: number }) => void) {
    this.stop();
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false, channelCount: 1 }
    });
    const ctx = (this.ctx = new AudioContext());
    const src = ctx.createMediaStreamSource(this.stream);
    const node = (this.node = ctx.createScriptProcessor(2048, 1, 1));
    const det = new BargeInDetector();
    const keep = Math.ceil((1.5 * ctx.sampleRate) / 2048);
    this.ring = [];
    node.onaudioprocess = (e) => {
      const data = new Float32Array(e.inputBuffer.getChannelData(0));
      this.ring.push(data);
      if (this.ring.length > keep) this.ring.shift();
      let q = 0;
      for (const x of data) q += x * x;
      if (det.push(Math.sqrt(q / data.length), (data.length / ctx.sampleRate) * 1000, this.reference?.())) {
        const pre = { chunks: this.ring, rate: ctx.sampleRate };
        this.ring = [];
        this.stop();
        onBargeIn(pre);
      }
    };
    src.connect(node);
    node.connect(ctx.destination);
  }

  stop() {
    if (this.node) this.node.onaudioprocess = null;
    this.node?.disconnect();
    this.node = undefined;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = undefined;
    void this.ctx?.close().catch(() => undefined);
    this.ctx = undefined;
  }
}
