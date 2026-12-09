// Sprachausgabe über die in Windows eingebauten Stimmen (z. B. „Microsoft Katja“).
// Kann jederzeit unterbrochen werden (Esc oder Stopp-Taste).
import type { VoiceInfo } from '../../shared/voices';
import { speakGerman } from '../../shared/speechText';
import { JARVIS_STYLE } from '../../shared/geminiVoices';

// ---------- 0.55: Gemini-Studio-Stimmen ----------
// Google erlaubt im kostenlosen Kontingent nur wenige Anfragen pro Minute (gemessen 04.12.: nach 5 kam die Bremse).
// Deshalb: eine Anfrage pro Antwort-Abschnitt (mehrere Sätze zusammen), nie zwei gleichzeitig, und nach einer Bremse
// 65 s lang sofort die Ersatzstimme (Piper/Windows) – Jarvis bleibt nie stumm.
export const GEMINI_MAX_CHARS = 1200;
/** Nach „Kontingent aufgebraucht“ (alle Modelle) 10 Minuten nicht mehr fragen – der Hauptprozess kennt die genaue Sperre */
export const GEMINI_PAUSE_MS = 10 * 60_000;
/** 0.55: höchstens so lange auf das Ende der Antwort warten, damit sie in EINER Anfrage gesprochen wird */
export const GEMINI_GATHER_MS = 2500;
let geminiPausedUntil = 0;
let geminiBusy = false;
export const geminiReady = () => !geminiBusy && Date.now() >= geminiPausedUntil;
/** Nur für Tests */
/** 0.75: ab so langer Pause zwischen zwei vorgelesenen Sätzen wird protokolliert */
export const PAUSE_LOG_MS = 700;

export function _resetGeminiState() {
  geminiPausedUntil = 0;
  geminiBusy = false;
}
/** Fehlertext von Google = Bremse/Kontingent? */
export const isGeminiQuotaError = (e: string) => /zu viele|kontingent|429|quota|rate/i.test(e);


/** Markdown & Emojis entfernen, damit nichts Komisches vorgelesen wird. */
export function cleanForSpeech(text: string, raw = false): string {
  const out = text
    .replace(/```\s*jarvis-aktion[\s\S]*?```/gi, ' ') // Aktions-Vorschläge nicht vorlesen (stehen als Karte im Chat)
    .replace(/```[\s\S]*?```/g, ' Den Code habe ich dir ins Fenster gelegt. ')
    .replace(/^\s*\|.*\|\s*$/gm, ' ') // Tabellenzeilen nie vorlesen
    .replace(/\[\d{1,2}:\d{2}(:\d{2})?\]/g, '') // Zeitstempel [12:30]
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, '$1')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/https?:\/\/\S+|www\.\S+/g, '')
    .replace(/\b[A-Za-z]:\\[^\s,;]+|%[A-Z]+%\\[^\s,;]*|(?:\/[A-Za-z][\w.-]*){2,}/g, '') // Dateipfade
    .replace(/\([^()]{0,120}\)/g, '') // Klammern
    .replace(/[⚠✓✔✗✕•→←#|]/g, ' ')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
  // 0.36: deutsche Texte so aufbereiten, wie ein Mensch sie vorliest (Listen, Uhrzeiten, Abkürzungen, keine Zeichen)
  if (raw || /[Ѐ-ӿ؀-ۿ]/.test(out)) return out.replace(/\s+/g, ' ').replace(/\s+([.,!?])/g, '$1').trim();
  return looksEnglish(out) ? out.replace(/\s+/g, ' ').trim() : speakGerman(out);
}

/** Erkennt grob die Schrift: Arabisch → Persisch, Kyrillisch mit tadschikischen Buchstaben → Tadschikisch, sonst Kyrillisch → Russisch. */
export function detectLang(text: string, fallback: string): string {
  if (/[؀-ۿ]/.test(text)) return 'fa-IR';
  if (/[ӣӯҳқҷғӢӮҲҚҶҒ]/.test(text)) return 'tg-TJ';
  if (/[Ѐ-ӿ]/.test(text)) return 'ru-RU';
  if (fallback.startsWith('de') && looksEnglish(text)) return 'en-GB';
  return fallback;
}

const EN_WORDS = new Set('the and is are you i to of in it that for with this what how good sir have be can will your my we me not do does please thank thanks morning evening all systems'.split(' '));
const DE_WORDS = new Set('der die das und ist ich nicht ein eine zu mit sie du es wie was auf für den dem bitte danke guten habe bin sind wir ihr'.split(' '));

/** Grobe Erkennung, ob ein Satz englisch ist (für die britische Stimme). */
export function looksEnglish(text: string): boolean {
  if (/[äöüßÄÖÜ]/.test(text)) return false;
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (!words.length) return false;
  let en = 0,
    de = 0;
  for (const w of words) {
    if (EN_WORDS.has(w)) en++;
    if (DE_WORDS.has(w)) de++;
  }
  return en > de && (en >= 2 || (words.length <= 4 && en >= 1));
}

/** Welche Piper-Stimme passt zur erkannten Sprache? (null = keine → Windows-Stimme) */
export function piperLangFor(lang: string): 'de' | 'en' | null {
  if (lang.startsWith('de')) return 'de';
  if (lang.startsWith('en')) return 'en';
  return null;
}

/** 0.99: Nach einem Edge-Fehler (z. B. offline) so lange nicht erneut versuchen – Piper spricht sofort */
export const EDGE_PAUSE_MS = 60_000;
/** 0.99: Höchstens so lange auf die Online-Stimme warten, dann spricht die Ersatzstimme */
export const EDGE_SYNTH_TIMEOUT_MS = 8_000;
let edgePausedUntil = 0;
export const edgeReady = () => Date.now() >= edgePausedUntil;
/** Nur für Tests */
export function _resetEdgeState() {
  edgePausedUntil = 0;
}

/** Schnittstelle zur Piper-Stimme (im Programm: Hauptprozess + Web Audio; im Test: Ersatz). */
export interface PiperBackend {
  /** Satz erzeugen lassen; null = fehlgeschlagen (→ Windows-Stimme) */
  synth(text: string, lang: string, lengthScale: number): Promise<ArrayBuffer | null>;
  /** 0.99: Satz mit Microsoft-Edge-Online-Stimme erzeugen (MP3); null = fehlgeschlagen (→ nächste Stimme) */
  synthEdge?(text: string, shortName: string): Promise<ArrayBuffer | null>;
  /** Abspielen; done erfüllt sich am Ende, stop() bricht sofort ab. volume 0…1 (V1) */
  play(wav: ArrayBuffer, volume?: number): { done: Promise<void>; stop(): void };
  /** wartende Sätze im Hilfsprozess verwerfen */
  cancel(): void;
  /** Zuhören-Reparatur: leiser stellen (true) bzw. wieder normal (false), ohne abzubrechen */
  duck?(on: boolean): void;
}

export interface SpeakOptions {
  lang: string;
  voiceName: string;
  rate: number;
  /** 'piper' = natürliche Offline-Stimme (Deutsch/Englisch), sonst Windows-Stimmen */
  engine?: 'piper' | 'windows';
  piperLengthScale?: number;
  /**
   * V1: Stimmen-Auswahl je Sprache (gewählte Stimme zuerst, dann Rückfall). Gesetzt → diese Reihenfolge gilt,
   * egal welcher KI-Anbieter antwortet. Nicht gesetzt → bisheriges Verhalten.
   */
  pick?: (lang: string) => VoiceInfo[];
  /** V1: Lautstärke 0…1 */
  volume?: number;
  /** Profi-Umbau 3c: höchstens so viele Sätze vorlesen (Rest steht nur im Fenster); 0/undefiniert = alle */
  maxSentences?: number;
  /** 0.57: Text nicht für deutsches Vorlesen umschreiben (Dolmetscher: Türkisch, Französisch …) */
  rawSpeech?: boolean;
}

/** Lange Texte in Sätze aufteilen (Chromium bricht sehr lange Äußerungen sonst manchmal ab). */
export function splitSentences(text: string, max = 220): string[] {
  const parts = text.match(/[^.!?。؟]+[.!?。؟]*\s*/g) ?? [text];
  const out: string[] = [];
  let cur = '';
  for (const p of parts) {
    if ((cur + p).length > max && cur) {
      out.push(cur.trim());
      cur = '';
    }
    cur += p;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

// Abkürzungen, nach denen KEIN Satzende ist („z. B.“, „Dr.“, „usw.“ …)
const ABBREV = /(?:^|[\s(])(?:z|d|u|o|s|v|i|bzw|ca|Dr|Mr|Mrs|Hr|Fr|Prof|Nr|St|usw|etc|evtl|ggf|inkl|vgl|bspw|sog|Mio|Mrd|Jh|ebd|Abs|Tel|max|min|ff|ggü|zzgl|z\.\s?B|d\.\s?h|u\.\s?a|o\.\s?ä|i\.\s?d\.\s?R)\.$/i;

/**
 * Zerlegt eine gestreamte Antwort in sprechbare Sätze – sobald ein Satz fertig ist, kann er vorgelesen werden.
 * Beachtet Abkürzungen, Zahlen (3.5 / 1. Platz), Zeilenumbrüche (Listen) und Codeblöcke (werden erst komplett ausgegeben).
 */
export class SentenceStreamer {
  private buf = '';
  private pending = '';
  constructor(private minChars = 12) {}

  /** Neues Textstück hinzufügen; liefert alle Sätze, die jetzt fertig sind. */
  push(chunk: string): string[] {
    this.buf += chunk;
    const out: string[] = [];
    let start = 0;
    for (let i = 0; i < this.buf.length; i++) {
      // Innerhalb eines offenen ```-Codeblocks nicht trennen
      if (this.inCode(i)) continue;
      const ch = this.buf[i];
      const next = this.buf[i + 1];
      let end = -1;
      if (ch === '\n') {
        end = i + 1;
      } else if (/[.!?…؟。]/.test(ch)) {
        if (next === undefined) break; // Ende des bisherigen Textes: auf mehr warten
        // nach dem Satzzeichen dürfen schließende Anführungszeichen/Klammern stehen
        let j = i + 1;
        while (j < this.buf.length && /["'»«“”‘’)\]*_]/.test(this.buf[j])) j++;
        if (j >= this.buf.length) break;
        if (!/\s/.test(this.buf[j])) continue; // „3.5“, „z.B“
        const before = this.buf.slice(start, i + 1);
        if (ch === '.' && (ABBREV.test(before) || /(?:^|\s)\d{1,3}\.$/.test(before))) continue; // Abkürzung, „1. Platz“
        end = j;
      }
      if (end > 0) {
        const piece = this.buf.slice(start, end);
        start = end;
        this.add(piece, out);
      }
    }
    this.buf = this.buf.slice(start);
    return out;
  }

  /** Antwort ist komplett: Rest ausgeben. */
  flush(): string[] {
    const out: string[] = [];
    const rest = this.pending + this.buf;
    this.buf = '';
    this.pending = '';
    if (rest.trim()) out.push(rest.trim());
    return out;
  }

  private inCode(i: number) {
    const fences = this.buf.slice(0, i).match(/```/g);
    return !!fences && fences.length % 2 === 1;
  }

  /** Sehr kurze Stücke („Gut.“) mit dem nächsten Satz zusammenfassen – klingt flüssiger. */
  private add(piece: string, out: string[]) {
    this.pending += piece;
    if (this.pending.trim().length >= this.minChars) {
      out.push(this.pending.trim());
      this.pending = '';
    }
  }
}

export function voicesFor(lang: string): SpeechSynthesisVoice[] {
  const all = speechSynthesis.getVoices();
  const pre = lang.slice(0, 2);
  return all.filter((v) => v.lang.toLowerCase().startsWith(pre));
}

export function pickVoice(lang: string, preferred: string): SpeechSynthesisVoice | undefined {
  const all = speechSynthesis.getVoices();
  if (preferred) {
    const p = all.find((v) => v.name === preferred && v.lang.slice(0, 2) === lang.slice(0, 2));
    if (p) return p;
  }
  let list = voicesFor(lang);
  // Für Tadschikisch gibt es in Windows meist keine Stimme → Russisch als Ersatz
  if (!list.length && lang.startsWith('tg')) list = voicesFor('ru-RU');
  return list.find((v) => /natural|online/i.test(v.name)) ?? list[0];
}

type QueueItem =
  | { kind: 'piper'; pl: 'de' | 'en'; scale: number; audio?: Promise<ArrayBuffer | null>; text: string; lang: string }
  | { kind: 'web'; text: string; lang: string }
  /** V1: Satz mit Stimmen-Reihenfolge (gewählte Stimme, dann Rückfall) */
  | { kind: 'voice'; cands: VoiceInfo[]; scale: number; audio?: Promise<ArrayBuffer | null>; text: string; lang: string; gatherSince?: number };

/** P2: so viele Piper-Sätze werden im Voraus bestellt (während der aktuelle Satz läuft) */
export const PIPER_AHEAD = 2;

interface StreamState {
  token: number;
  opts: SpeakOptions;
  queued: number;
  ended: boolean;
}

/**
 * Sprachausgabe mit zwei Wegen:
 *  - Windows-Stimmen: Sätze gehen direkt in die Warteschlange von Windows (bisheriges Verhalten)
 *  - Piper: jeder Satz wird sofort beim Hilfsprozess bestellt (läuft parallel zum Abspielen)
 *    und streng der Reihe nach abgespielt. Sprachen ohne Piper-Stimme und Fehler → Windows-Stimme.
 * stop() macht in beiden Fällen sofort still.
 */
export class Speaker {
  speaking = false;
  private token = 0;
  private stream: StreamState | null = null;
  /** Profi-Umbau 3c: in dieser gestreamten Antwort schon vorgelesene Sätze */
  private spoken = 0;
  private queue: QueueItem[] = [];
  private playing = false;
  private current: { stop(): void } | null = null;
  private gatherTimer: ReturnType<typeof setTimeout> | null = null;
  /** 0.55: ein Satz wartet gerade auf das Ende der Antwort → keine eigene Anfrage für die Folgesätze */
  private geminiWaiting = false;
  /** Wird aufgerufen, wenn Piper ausfällt und eine Windows-Stimme einspringt */
  onFallback?: (reason: string) => void;
  /** V1: diese Stimme hat gerade einen Satz gesprochen (null = Windows hat selbst gewählt) */
  onVoiceUsed?: (voice: VoiceInfo | null, text: string) => void;

  constructor(
    private onChange: (speaking: boolean) => void,
    private piper?: PiperBackend
  ) {
    // Stimmen werden asynchron geladen
    speechSynthesis.getVoices();
  }

  private usePiper(opts: SpeakOptions) {
    // V1: mit Stimmen-Auswahl läuft alles über die Warteschlange (Piper UND Windows, mit Rückfall)
    return (opts.engine === 'piper' || !!opts.pick) && !!this.piper;
  }

  /** Ganzen Text vorlesen (z. B. Begrüßung, 🔊-Knopf). */
  speak(text: string, opts: SpeakOptions) {
    if (this.usePiper(opts)) {
      // Satz für Satz bestellen → der erste Satz ist schnell da, der Rest wird währenddessen erzeugt
      this.beginStream(opts);
      const ss = new SentenceStreamer(1);
      for (const s of [...ss.push(text + '\n'), ...ss.flush()]) this.enqueue(s);
      this.endStream();
      return;
    }
    this.stop();
    const clean = cleanForSpeech(text, opts.rawSpeech);
    if (!clean) return;
    const lang = detectLang(clean, opts.lang);
    const voice = pickVoice(lang, opts.voiceName);
    const my = ++this.token;
    const all = splitSentences(clean);
    const parts = opts.maxSentences ? all.slice(0, opts.maxSentences) : all;
    this.speaking = true;
    this.onChange(true);
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = voice?.lang ?? lang;
      if (voice) u.voice = voice;
      u.rate = opts.rate;
      u.volume = opts.volume ?? 1;
      if (i === parts.length - 1) {
        u.onend = u.onerror = () => {
          if (my === this.token) {
            this.speaking = false;
            this.onChange(false);
          }
        };
      }
      speechSynthesis.speak(u);
    });
  }

  // ---------- Satz-für-Satz während die Antwort noch entsteht ----------

  /** Beginnt eine neue gestreamte Antwort (bricht laufende Sprachausgabe ab). */
  beginStream(opts: SpeakOptions) {
    this.stop();
    this.stream = { token: this.token, opts, queued: 0, ended: false };
    this.spoken = 0;
  }

  /** Ist gerade eine gestreamte Ausgabe aktiv (nicht unterbrochen)? */
  get streaming() {
    return !!this.stream && this.stream.token === this.token;
  }

  /** Einen fertigen Satz ausgeben – ohne Lücke nach dem vorherigen. */
  enqueue(sentence: string) {
    const st = this.stream;
    if (!st || st.token !== this.token) return; // unterbrochen → ignorieren
    const clean = cleanForSpeech(sentence, st.opts.rawSpeech);
    if (!clean) return;
    if (st.opts.maxSentences && this.spoken >= st.opts.maxSentences) return; // Rest nur im Fenster
    this.spoken++;
    const lang = detectLang(clean, st.opts.lang);
    if (!this.speaking) {
      this.speaking = true;
      this.onChange(true);
    }

    if (this.usePiper(st.opts) && st.opts.pick) {
      // V1: Stimmen-Reihenfolge für die erkannte Sprache dieses Satzes
      const cands = st.opts.pick(lang);
      for (const part of splitSentences(clean)) {
        st.queued++;
        this.queue.push({ kind: 'voice', cands, scale: st.opts.piperLengthScale ?? 1.15, text: part, lang });
      }
      this.prefetch();
      void this.pump(st);
      return;
    }
    if (this.usePiper(st.opts)) {
      const pl = piperLangFor(lang);
      for (const part of splitSentences(clean)) {
        st.queued++;
        if (pl) {
          // P2: noch NICHT bestellen – prefetch() bestellt höchstens PIPER_AHEAD Sätze im Voraus.
          // (Vorher: alle Sätze auf einmal → bei langen Antworten liefen hintere Sätze in Piper ab, Zeitüberschreitung)
          this.queue.push({ kind: 'piper', pl, scale: st.opts.piperLengthScale ?? 1.15, text: part, lang });
        } else {
          this.queue.push({ kind: 'web', text: part, lang });
        }
      }
      this.prefetch();
      void this.pump(st);
      return;
    }

    // Windows-Stimmen: direkt in die Warteschlange von Windows (bisheriges Verhalten)
    const voice = pickVoice(lang, st.opts.voiceName);
    for (const part of splitSentences(clean)) {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = voice?.lang ?? lang;
      if (voice) u.voice = voice;
      u.rate = st.opts.rate;
      u.volume = st.opts.volume ?? 1;
      st.queued++;
      u.onend = u.onerror = () => {
        if (st.token !== this.token) return;
        st.queued--;
        this.maybeFinish(st);
      };
      speechSynthesis.speak(u);
    }
  }

  /** 0.55: Gemini-Stimme bestellen. Danach sofort den nächsten Abschnitt (während dieser abgespielt wird). */
  private synthGemini(text: string, voice: string): Promise<ArrayBuffer | null> {
    geminiBusy = true;
    const my = this.token;
    return window.jarvis
      .ttsGemini(text, voice, JARVIS_STYLE)
      .then((r) => {
        if (r.ok && r.value && r.value.byteLength > 44) return r.value;
        const err = (!r.ok && r.error) || 'keine Audiodaten';
        if (isGeminiQuotaError(err)) {
          geminiPausedUntil = Date.now() + GEMINI_PAUSE_MS;
          this.onFallback?.('Die Gemini-Stimme ist gerade gebremst (zu viele Anfragen) – für eine Minute spricht die Ersatzstimme.');
        } else this.onFallback?.(`Gemini-Stimme nicht erreichbar (${err.slice(0, 80)}) – die Ersatzstimme spricht.`);
        return null;
      })
      .catch(() => null)
      .finally(() => {
        geminiBusy = false;
        if (my === this.token) this.prefetch();
      });
  }

  /** 0.99: Edge-Satz bestellen – mit Zeitgrenze; bei Fehler 60 s Pause für Edge (Piper spricht sofort, kein Hängen) */
  private synthEdge(text: string, shortName: string): Promise<ArrayBuffer | null> {
    if (!this.piper?.synthEdge || !edgeReady()) return Promise.resolve(null);
    const timeout = new Promise<null>((r) => setTimeout(() => r(null), EDGE_SYNTH_TIMEOUT_MS));
    return Promise.race([this.piper.synthEdge(text, shortName).catch(() => null), timeout]).then((audio) => {
      if (!audio || audio.byteLength <= 100) {
        edgePausedUntil = Date.now() + EDGE_PAUSE_MS;
        return null;
      }
      return audio;
    });
  }

  /** 0.55: Den vordersten Gemini-Satz mit allen direkt folgenden Sätzen derselben Stimme zu EINER Anfrage zusammenfassen */
  private prefetchGemini() {
    const head = this.queue[0];
    if (!head || head.kind !== 'voice' || head.audio) return;
    const v = head.cands[0];
    if (v?.engine !== 'gemini' || !v.geminiVoice) return;
    if (this.geminiWaiting) return; // der vordere Satz nimmt die Folgesätze gleich mit
    if (!geminiReady()) {
      // gebremst → Ersatzstimme (Piper) schon bestellen, damit keine Pause entsteht
      const alt = Date.now() < geminiPausedUntil ? head.cands.find((c) => c.engine === 'piper' && c.piperLang) : undefined;
      if (alt?.piperLang) {
        head.cands = head.cands.filter((c) => c.engine !== 'gemini');
        head.audio = this.piper!.synth(head.text, alt.piperLang, head.scale).catch(() => null);
      }
      return;
    }
    // 0.55: Kontingent sparen – solange die Antwort noch entsteht, kurz sammeln (höchstens GEMINI_GATHER_MS), dann EINE Anfrage
    const st = this.stream;
    if (st && !st.ended && st.token === this.token) {
      const since = (head.gatherSince ??= Date.now());
      if (Date.now() - since < GEMINI_GATHER_MS) {
        if (!this.gatherTimer) this.gatherTimer = setTimeout(() => {
          this.gatherTimer = null;
          this.prefetch();
        }, GEMINI_GATHER_MS - (Date.now() - since) + 20);
        return;
      }
    }
    while (this.queue.length > 1) {
      const nx = this.queue[1];
      if (nx.kind !== 'voice' || nx.audio || nx.cands[0]?.id !== v.id || head.text.length + nx.text.length > GEMINI_MAX_CHARS) break;
      head.text += ' ' + nx.text;
      this.queue.splice(1, 1);
      if (this.stream) this.stream.queued--;
    }
    head.audio = this.synthGemini(head.text, v.geminiVoice);
  }

  /** 0.55: warten, bis die Antwort komplett ist (höchstens GEMINI_GATHER_MS) */
  private async waitForGather(st: StreamState) {
    const t0 = Date.now();
    this.geminiWaiting = true;
    try {
      while (!st.ended && st.token === this.token && Date.now() - t0 < GEMINI_GATHER_MS) await new Promise((r) => setTimeout(r, 80));
    } finally {
      this.geminiWaiting = false;
    }
  }

  /** 0.55: Folgesätze derselben Gemini-Stimme in diesen Satz übernehmen (eine Anfrage statt vieler) */
  private absorbQueued(item: Extract<QueueItem, { kind: 'voice' }>, id: string): string {
    while (this.queue.length) {
      const nx = this.queue[0];
      if (nx.kind !== 'voice' || nx.audio || nx.cands[0]?.id !== id || item.text.length + nx.text.length > GEMINI_MAX_CHARS) break;
      item.text += ' ' + nx.text;
      this.queue.shift();
      if (this.stream) this.stream.queued--;
    }
    return item.text;
  }

  /** Die nächsten PIPER_AHEAD Sätze bei Piper bestellen (nicht mehr – sonst laufen hintere Sätze in Piper ab). */
  private prefetch() {
    if (!this.piper) return;
    this.prefetchGemini();
    for (const item of this.queue.slice(0, PIPER_AHEAD)) {
      if (item.kind === 'piper' && !item.audio) item.audio = this.piper!.synth(item.text, item.pl, item.scale).catch(() => null);
      const first = item.kind === 'voice' ? item.cands[0] : undefined;
      if (item.kind === 'voice' && !item.audio && first?.engine === 'piper' && first.piperLang)
        item.audio = this.piper!.synth(item.text, first.piperLang, item.scale).catch(() => null);
      // 0.99: Edge-Stimme schon bestellen, während der vorige Satz läuft (sonst entsteht eine Pause)
      if (item.kind === 'voice' && !item.audio && first?.engine === 'edge' && first.edgeVoice && edgeReady() && this.piper?.synthEdge)
        item.audio = this.synthEdge(item.text, first.edgeVoice);
    }
  }

  /** Spielt die Piper-Warteschlange streng der Reihe nach ab. */
  /** 0.75: Ende des zuletzt gespielten Satzes – um Pausen zwischen Sätzen zu messen (Stocken bei vollem Speicher) */
  private lastEnd = 0;
  private notePause() {
    const gap = this.lastEnd ? performance.now() - this.lastEnd : 0;
    if (gap > PAUSE_LOG_MS && gap < 60_000) this.onPause?.(Math.round(gap));
  }
  /** wird bei spürbaren Pausen zwischen zwei Sätzen aufgerufen (ms) */
  onPause?: (ms: number) => void;

  private async pump(st: StreamState) {
    if (this.playing) return;
    this.playing = true;
    this.lastEnd = 0;
    try {
      while (this.queue.length && st.token === this.token) {
        this.prefetch();
        const item = this.queue.shift()!;
        // den übernächsten Satz schon bestellen, während dieser abgespielt wird
        this.prefetch();
        if (item.kind === 'voice') {
          await this.speakWithFallback(item, st);
        } else if (item.kind === 'piper') {
          const wav = await (item.audio ?? this.piper!.synth(item.text, item.pl, item.scale).catch(() => null));
          if (st.token !== this.token) return;
          if (wav && wav.byteLength > 44) {
            this.notePause();
            const h = this.piper!.play(wav, st.opts.volume);
            this.current = h;
            await h.done;
            this.current = null;
            this.lastEnd = performance.now();
          } else {
            this.onFallback?.('Piper hat diesen Satz nicht erzeugt – Windows-Stimme springt ein.');
            await this.speakWeb(item.text, item.lang, st);
          }
        } else {
          await this.speakWeb(item.text, item.lang, st);
        }
        if (st.token !== this.token) return;
        st.queued--;
      }
    } finally {
      if (st.token === this.token) {
        this.playing = false;
        this.maybeFinish(st);
      }
    }
  }

  /**
   * V1: Satz mit der ersten Stimme der Reihenfolge sprechen; klappt es nicht, die nächste (Rückfall).
   * Keine Stimme für die Sprache → bisheriges Verhalten (Windows wählt selbst).
   */
  private async speakWithFallback(item: Extract<QueueItem, { kind: 'voice' }>, st: StreamState) {
    if (!item.cands.length) {
      this.onVoiceUsed?.(null, item.text);
      await this.speakWeb(item.text, item.lang, st);
      return;
    }
    for (let i = 0; i < item.cands.length; i++) {
      const v = item.cands[i];
      if (st.token !== this.token) return;
      if (v.engine === 'piper' && v.piperLang) {
        const wav = await ((i === 0 && item.audio) || this.piper!.synth(item.text, v.piperLang, item.scale).catch(() => null));
        if (st.token !== this.token) return;
        if (wav && wav.byteLength > 44) {
          this.onVoiceUsed?.(v, item.text);
          this.notePause();
          const h = this.piper!.play(wav, st.opts.volume);
          this.current = h;
          await h.done;
          this.current = null;
          this.lastEnd = performance.now();
          return;
        }
      } else if (v.engine === 'edge' && v.edgeVoice) {
        // 0.99: Online-Stimme; klappt sie nicht (offline/Fehler), spricht sofort die nächste Stimme (Kerstin/Piper)
        const mp3 = edgeReady() ? await ((i === 0 && item.audio) || this.synthEdge(item.text, v.edgeVoice)) : null;
        if (st.token !== this.token) return;
        if (mp3 && mp3.byteLength > 100) {
          this.onVoiceUsed?.(v, item.text);
          this.notePause();
          const h = this.piper!.play(mp3, st.opts.volume);
          this.current = h;
          await h.done;
          this.current = null;
          this.lastEnd = performance.now();
          return;
        }
      } else if (v.engine === 'gemini' && v.geminiVoice) {
        // nur die vorab bestellte Anfrage verwenden (sonst würden zu viele Anfragen gestellt)
        if (i === 0 && !item.audio && geminiReady()) await this.waitForGather(st); // ganze Antwort abwarten → EINE Anfrage
        if (st.token !== this.token) return;
        const pending = i === 0 ? (item.audio ?? (geminiReady() ? this.synthGemini(this.absorbQueued(item, v.id), v.geminiVoice) : null)) : null;
        const wav = pending ? await pending : null;
        if (st.token !== this.token) return;
        if (wav && wav.byteLength > 44) {
          this.onVoiceUsed?.(v, item.text);
          this.notePause();
          const h = this.piper!.play(wav, st.opts.volume);
          this.current = h;
          await h.done;
          this.current = null;
          this.lastEnd = performance.now();
          return;
        }
        continue; // still zur Ersatzstimme (Meldung kam schon von synthGemini)
      } else if (v.engine === 'windows') {
        if (await this.speakWeb(item.text, item.lang, st, v.windowsName)) {
          this.onVoiceUsed?.(v, item.text);
          return;
        }
      }
      const next = item.cands[i + 1];
      if (next) this.onFallback?.(`${v.name} konnte diesen Satz nicht sprechen – ${next.name} springt ein.`);
      else if (v.engine !== 'gemini') this.onFallback?.(`${v.name} konnte diesen Satz nicht sprechen (kein Rückfall eingestellt).`);
    }
    // 0.57: Es gab NUR eine Gemini-Stimme (z. B. Dolmetscher für Türkisch) und die ging nicht → Windows-Stimme der Sprache
    if (st.token !== this.token || !item.cands.every((c) => c.engine === 'gemini' || c.engine === 'edge')) return;
    this.onVoiceUsed?.(null, item.text);
    await this.speakWeb(item.text, item.lang, st);
  }

  /** Einen Satz mit einer Windows-Stimme sprechen und auf das Ende warten. true = gesprochen (oder gestoppt) */
  private speakWeb(text: string, lang: string, st: StreamState, voiceName?: string): Promise<boolean> {
    return new Promise((resolve) => {
      if (st.token !== this.token) return resolve(true);
      const voice = voiceName ? speechSynthesis.getVoices().find((v) => v.name === voiceName) : pickVoice(lang, st.opts.voiceName);
      if (voiceName && !voice) return resolve(false); // Stimme gibt es nicht (mehr) → Rückfall
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice?.lang ?? lang;
      if (voice) u.voice = voice;
      u.rate = st.opts.rate;
      u.volume = st.opts.volume ?? 1;
      u.onend = () => resolve(true);
      // abgebrochen (Stopp) ist kein Fehler; echte Fehler → Rückfall
      u.onerror = (e) => resolve(e.error === 'interrupted' || e.error === 'canceled');
      this.current = { stop: () => resolve(true) };
      speechSynthesis.speak(u);
    });
  }

  /** Antwort komplett: Sprechen endet, sobald die Warteschlange leer ist. */
  endStream() {
    const st = this.stream;
    if (!st || st.token !== this.token) return;
    st.ended = true;
    // 0.55: Antwort komplett → wartende Gemini-Sätze jetzt gebündelt bestellen
    if (this.gatherTimer) {
      clearTimeout(this.gatherTimer);
      this.gatherTimer = null;
    }
    if (this.piper) this.prefetch();
    this.maybeFinish(st);
  }

  private maybeFinish(st: StreamState) {
    if (st.ended && st.queued <= 0 && st.token === this.token) {
      this.stream = null;
      if (this.speaking) {
        this.speaking = false;
        this.onChange(false);
      }
    }
  }

  /**
   * Zuhören-Reparatur: Bei einem möglichen Dazwischenreden NICHT abbrechen, sondern leiser werden (Piper)
   * bzw. kurz innehalten (Windows-Stimme kann die Lautstärke mitten im Satz nicht ändern).
   * hold(false) stellt den normalen Zustand wieder her.
   */
  hold(on: boolean) {
    this.piper?.duck?.(on);
    try {
      if (on && speechSynthesis.speaking) speechSynthesis.pause();
      else if (!on && speechSynthesis.paused) speechSynthesis.resume();
    } catch {
      /* Windows-Stimme nicht verfügbar */
    }
  }

  /** Sofort still: laufender Satz stoppt, wartende Sätze werden verworfen. */
  stop() {
    this.hold(false);
    this.token++;
    if (this.gatherTimer) {
      clearTimeout(this.gatherTimer);
      this.gatherTimer = null;
    }
    this.stream = null;
    this.queue = [];
    this.playing = false;
    const cur = this.current;
    this.current = null;
    cur?.stop();
    this.piper?.cancel();
    speechSynthesis.cancel();
    if (this.speaking) {
      this.speaking = false;
      this.onChange(false);
    }
  }
}


