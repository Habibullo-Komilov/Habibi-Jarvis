// Spracherkennung OFFLINE mit whisper.cpp (github.com/ggml-org/whisper.cpp, MIT-Lizenz).
// Programm + Modell liegen in %LOCALAPPDATA%\HabibiJarvis\whisper (nicht im App-Paket).
// Läuft nur während der Umwandlung (~0,5 GB RAM für ein paar Sekunden) – danach ist der Speicher wieder frei.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fixMishears, STT_LANGS, stripPhantoms, stripSoundTags, WHISPER_PROMPT } from '../shared/sttcheck';

export interface WhisperPaths {
  root: string;
  exe: string;
  model: string | null;
}

/** Bevorzugte Modelle (kleinstes gutes zuerst). */
const MODELS = ['ggml-large-v3-turbo-q5_0.bin', 'ggml-small-q5_1.bin', 'ggml-small.bin', 'ggml-base-q5_1.bin', 'ggml-base.bin']; // 1.1.0: Deutsch-Turbo (q5_0) zuerst, wenn vorhanden

export function whisperPaths(root = process.env.JARVIS_WHISPER_ROOT || ''): WhisperPaths {
  if (!root) {
    // 0.96: Werkzeuge-Ablage tools\whisper zuerst, alter Ort bleibt Rückfall
    const tools = path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'tools', 'whisper');
    root = fs.existsSync(path.join(tools, 'whisper-cli.exe')) ? tools : path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'whisper');
  }
  const model = MODELS.map((m) => path.join(root, m)).find((p) => fs.existsSync(p)) ?? null;
  return { root, exe: path.join(root, 'whisper-cli.exe'), model };
}

/** App-Sprache → whisper-Sprachcode (whisper kennt auch Tadschikisch). */
export function whisperLang(lang: string): string {
  const code = String(lang || 'de').slice(0, 2).toLowerCase();
  return ['de', 'en', 'ru', 'fa', 'tg'].includes(code) ? code : 'auto';
}

/** Typische „Einbildungen“ von Whisper bei Stille/Rauschen – dann lieber nichts zurückgeben. */
const HALLUCINATION =
  /^(untertitel( im auftrag des zdf| der amara\.org-community| von stephanie geiges)?.*|vielen dank( fürs zuschauen| für ihre aufmerksamkeit)?|danke( schön| fürs zuschauen)?|thank you( for watching)?\.?|продолжение следует\.*|субтитры .*|tschüss|bis zum nächsten mal|das war('|’)?s)[.!…]*$/i;

/** Ausgabe von whisper-cli → sauberer Text. */
export function cleanWhisper(out: string): string {
  const text = stripSoundTags(
    out
      .split(/\r?\n/)
      .map((l) => l.replace(/^\[[^\]]*-->[^\]]*\]\s*/, '').trim())
      .filter((l) => l && !/^(whisper_|main:|system_info|read_audio_data|output_|ggml_|load_backend)/.test(l))
      .join(' ')
  );
  const cleaned = fixMishears(stripPhantoms(text));
  return HALLUCINATION.test(cleaned) ? '' : cleaned;
}

/** Stufe 2: Sprache automatisch erkennen, wenn Deutsch/Englisch/Russisch eingestellt ist (sonst fest) */
/**
 * Zuhören-Reparatur: Sprache für die zweite Erkennung, wenn die automatische Erkennung eine fremde Sprache geraten hat
 * (z. B. „nn“ = Norwegisch). Reihenfolge: fest eingestellte Sprache → zuletzt gesprochene erlaubte Sprache → Deutsch.
 */
export function retryLang(fixed: string, lastLang?: string): string {
  if (fixed && fixed !== 'auto') return fixed;
  const last = (lastLang ?? '').slice(0, 2).toLowerCase();
  return STT_LANGS.includes(last) ? last : 'de';
}

export function whisperLangAuto(lang: string): string {
  const code = whisperLang(lang);
  return ['de', 'en', 'ru', 'auto'].includes(code) ? 'auto' : code;
}

/**
 * Kleinerer Audio-Ausschnitt für kurze Aufnahmen (whisper rechnet sonst immer 30 s) – halbiert die Zeit.
 * Gemessen 26.11.: 2,5 s → 1,2 s bei gleichem Ergebnis. 50 Einheiten = 1 s; über 28 s: ganz (0).
 */
export function audioCtxFor(wavBytes: number): number {
  const sec = Math.max(0, wavBytes - 44) / 32000;
  if (sec > 28) return 0;
  return Math.min(1500, Math.max(512, Math.ceil(((sec + 1) * 50) / 64) * 64));
}

/** whisper-JSON (-ojf) → Text, Sprache, mittlere Wort-Sicherheit */
export function parseWhisperJson(json: any): { text: string; lang: string; confidence: number } {
  const segs: any[] = Array.isArray(json?.transcription) ? json.transcription : [];
  const raw = segs.map((s) => String(s?.text ?? '')).join(' ');
  const toks = segs.flatMap((s) => (Array.isArray(s?.tokens) ? s.tokens : [])).filter((t: any) => typeof t?.p === 'number' && !/^\[_/.test(String(t.text)) && String(t.text).trim());
  const confidence = toks.length ? toks.reduce((a: number, t: any) => a + t.p, 0) / toks.length : 0;
  return { text: cleanWhisper(raw), lang: String(json?.result?.language ?? ''), confidence };
}

export class WhisperStt {
  constructor(
    private paths: () => WhisperPaths = () => whisperPaths(),
    private log: (...a: unknown[]) => void = () => undefined
  ) {}

  status(): { available: boolean; model: string | null; reason?: string } {
    const p = this.paths();
    if (!fs.existsSync(p.exe)) return { available: false, model: null, reason: 'whisper.cpp ist nicht installiert.' };
    if (!p.model) return { available: false, model: null, reason: 'Kein whisper-Sprachmodell gefunden.' };
    return { available: true, model: path.basename(p.model) };
  }

  available() {
    return this.status().available;
  }

  /** WAV (16 kHz Mono) → Text. Wirft bei Fehlern; leerer Text = nichts verstanden. */
  async transcribe(wav: Uint8Array, lang: string, timeoutMs = 90_000): Promise<string> {
    return (await this.transcribeDetailed(wav, lang, { timeoutMs })).text;
  }

  /**
   * Stufe 1/2: Text + erkannte Sprache + Sicherheit. auto=true: Sprache selbst erkennen (Deutsch/Englisch/Russisch),
   * sonst fest die App-Sprache. Erkennt whisper eine fremde Sprache (z. B. Niederländisch statt Deutsch), wird mit der
   * App-Sprache wiederholt.
   */
  async transcribeDetailed(
    wav: Uint8Array,
    lang: string,
    opts: { auto?: boolean; timeoutMs?: number; lastLang?: string; prompt?: string } = {}
  ): Promise<{ text: string; lang: string; confidence: number }> {
    const fixed = whisperLang(lang);
    const first = opts.auto ? whisperLangAuto(lang) : fixed;
    // 0.85: Wortliste nur bei fest deutscher Erkennung (sonst zieht der deutsche Hinweis andere Sprachen ins Deutsche)
    const r = await this.run(wav, first, opts.timeoutMs ?? 90_000, first === 'de' && opts.prompt ? opts.prompt : WHISPER_PROMPT);
    if (first === 'auto' && r.text && !STT_LANGS.includes(r.lang) && /\p{L}{2}/u.test(r.text)) {
      // Zuhören-Reparatur: nicht immer Deutsch erzwingen, sondern die zuletzt gesprochene erlaubte Sprache
      const retry = retryLang(fixed, opts.lastLang);
      this.log(`Spracherkennung: Sprache „${r.lang}“ unerwartet – noch einmal mit ${retry}`);
      const again = await this.run(wav, retry, opts.timeoutMs ?? 90_000);
      return { ...again, lang: again.lang || retry };
    }
    return r;
  }

  private async run(wav: Uint8Array, code: string, timeoutMs: number, prompt = WHISPER_PROMPT): Promise<{ text: string; lang: string; confidence: number }> {
    const p = this.paths();
    if (!p.model || !fs.existsSync(p.exe)) throw new Error('Die Offline-Spracherkennung (whisper.cpp) ist nicht installiert.');
    const base = path.join(os.tmpdir(), `jarvis-stt-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    const file = base + '.wav';
    fs.writeFileSync(file, wav);
    const threads = Math.max(2, Math.min(6, os.cpus().length - 2));
    const started = Date.now();
    const ac = audioCtxFor(wav.length);
    // -sns: Geräusch-Zeichen unterdrücken (Musik → leer statt „(upbeat music)“) · -ojf: Sprache + Sicherheit als JSON
    // -nf: keine Wiederholungs-Versuche bei Rauschen (gemessen 22 s → 4,5 s, Sprache gleich gut)
    // --prompt Jarvis: Name richtig schreiben (vorher „Hi Abis“/„Hi Javis“; mit Rauschen vorher Unsinn, jetzt „Ja, Jarvis, wie geht es dir?“)
    const args = ['-m', p.model!, '-f', file, '-l', code, '-t', String(threads), '-np', '-sns', '-nf', '--prompt', prompt, '-ojf', '-of', base, ...(ac ? ['-ac', String(ac)] : [])];
    try {
      const out = await new Promise<string>((resolve, reject) => {
        const child = spawn(p.exe, args, {
          cwd: p.root,
          windowsHide: true
        });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (d) => (stdout += d.toString('utf8')));
        child.stderr.on('data', (d) => (stderr += d.toString('utf8')));
        const timer = setTimeout(() => {
          child.kill();
          reject(new Error('Die Offline-Spracherkennung hat zu lange gebraucht.'));
        }, timeoutMs);
        child.on('error', (e) => {
          clearTimeout(timer);
          reject(new Error('whisper.cpp konnte nicht gestartet werden: ' + e.message));
        });
        child.on('close', (code) => {
          clearTimeout(timer);
          if (code === 0) resolve(stdout);
          else reject(new Error(`whisper.cpp ist mit Fehler ${code} beendet: ${stderr.split(/\r?\n/).filter(Boolean).slice(-2).join(' ')}`));
        });
      });
      let res: { text: string; lang: string; confidence: number };
      try {
        res = parseWhisperJson(JSON.parse(fs.readFileSync(base + '.json', 'utf8')));
        if (code !== 'auto' && !res.lang) res.lang = code;
      } catch {
        // ältere whisper-Version ohne JSON → normale Textausgabe
        res = { text: cleanWhisper(out), lang: code === 'auto' ? '' : code, confidence: -1 };
      }
      this.log(
        `Spracherkennung offline (whisper): ${((Date.now() - started) / 1000).toFixed(1)} s, ${res.text.length} Zeichen, Sprache ${res.lang || '?'}${res.confidence >= 0 ? `, Sicherheit ${Math.round(res.confidence * 100)} %` : ''}`
      );
      return res;
    } finally {
      fs.rm(file, { force: true }, () => undefined);
      fs.rm(base + '.json', { force: true }, () => undefined);
    }
  }
}
