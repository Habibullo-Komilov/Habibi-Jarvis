// Profi-Umbau Teil 3b: Online-Spracherkennung über Groq Whisper (nur wenn der Inhaber den Schalter einschaltet).
// Die Aufnahme geht an Groq. Offline (whisper.cpp) bleibt immer der Rückfall.
// Grenzen laut console.groq.com/docs (27.11.2026): 25 MB je Datei, 20 Anfragen/Minute, 2 000/Tag, 28 800 Audio-Sekunden/Tag.
import { fixMishears, GROQ_PROMPT, stripPhantoms } from '../shared/sttcheck';

export const GROQ_STT_URL = 'https://api.groq.com/openai/v1/audio/transcriptions';
// 0.37.1: genaueres Modell (laut Groq WER 10,3 % statt 12 %) – „turbo“ schrieb Akzent-Deutsch nordisch („kompjútar herundar“)
export const GROQ_STT_MODEL = 'whisper-large-v3';
export const GROQ_STT_MAX_BYTES = 25 * 1024 * 1024;

/** Mehrteilige Anfrage bauen (rein, gut testbar) */
export function groqSttForm(wav: Uint8Array, lang: string, prompt = GROQ_PROMPT): FormData {
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'aufnahme.wav');
  form.append('model', GROQ_STT_MODEL);
  // leer = Sprache von Groq erkennen lassen
  const code = String(lang || '').slice(0, 2).toLowerCase();
  if (/^[a-z]{2}$/.test(code)) form.append('language', code);
  // 0.57: deutscher Hinweistext nur bei fester Sprache – bei automatischer Erkennung würde er ins Deutsche ziehen
  if (code) form.append('prompt', prompt);
  // 0.85: mit Abschnitts-Werten (avg_logprob, no_speech_prob) → erkennt, wenn Groq selbst unsicher ist
  form.append('response_format', 'verbose_json');
  form.append('temperature', '0');
  return form;
}

/** 0.37: Rohtext der letzten Groq-Antwort VOR den Filtern – nur fürs Protokoll (Fehlersuche „nichts verstanden“) */
export let lastGroqRaw = '';

export class GroqSttError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/** WAV → Text über Groq. Wirft GroqSttError (Status 429 = Grenze erreicht). Der Schlüssel wird nie protokolliert. */
export async function groqTranscribe(apiKey: string, wav: Uint8Array, lang: string, timeoutMs = 15_000, doFetch: typeof fetch = fetch, prompt?: string): Promise<string> {
  return (await groqTranscribeDetailed(apiKey, wav, lang, timeoutMs, doFetch, prompt)).text;
}

/** 0.85: Text + schlechtester Abschnitt (niedrigste mittlere Log-Wahrscheinlichkeit, höchste „keine Sprache“-Wahrscheinlichkeit) */
export async function groqTranscribeDetailed(
  apiKey: string,
  wav: Uint8Array,
  lang: string,
  timeoutMs = 15_000,
  doFetch: typeof fetch = fetch,
  prompt?: string
): Promise<{ text: string; avgLogprob?: number; noSpeech?: number }> {
  if (wav.byteLength > GROQ_STT_MAX_BYTES) throw new GroqSttError('Die Aufnahme ist für Groq zu groß.', 413);
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await doFetch(GROQ_STT_URL, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: groqSttForm(wav, lang, prompt), signal: ctrl.signal });
    if (!res.ok) throw new GroqSttError(res.status === 429 ? 'Groq-Grenze für Spracherkennung erreicht.' : `Groq-Spracherkennung: Fehler ${res.status}.`, res.status);
    const json = (await res.json()) as { text?: unknown; segments?: unknown };
    lastGroqRaw = String(json?.text ?? '');
    const segs = Array.isArray(json?.segments) ? (json.segments as Record<string, unknown>[]) : [];
    const nums = (k: string) => segs.map((s) => s?.[k]).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
    const lp = nums('avg_logprob');
    const ns = nums('no_speech_prob');
    return {
      text: fixMishears(stripPhantoms(String(json?.text ?? '').trim())),
      ...(lp.length ? { avgLogprob: Math.min(...lp) } : {}),
      ...(ns.length ? { noSpeech: Math.max(...ns) } : {})
    };
  } catch (e) {
    if (e instanceof GroqSttError) throw e;
    throw new GroqSttError(ctrl.signal.aborted ? 'Groq hat zu lange gebraucht.' : 'Groq ist gerade nicht erreichbar.', 0);
  } finally {
    clearTimeout(timer);
  }
}

/** 0.96: Wort-Zeitstempel für die Video-Werkbank (Wort-für-Wort-Untertitel als ASS) */
export async function groqTranscribeWords(
  apiKey: string,
  wav: Uint8Array,
  lang: string,
  timeoutMs = 120_000,
  doFetch: typeof fetch = fetch
): Promise<{ text: string; segments: { start: number; end: number; text: string }[]; words: { start: number; end: number; word: string }[] }> {
  if (wav.byteLength > GROQ_STT_MAX_BYTES) throw new GroqSttError('Die Aufnahme ist für Groq zu groß.', 413);
  const form = new FormData();
  form.append('file', new Blob([new Uint8Array(wav)], { type: 'audio/wav' }), 'aufnahme.wav');
  form.append('model', GROQ_STT_MODEL);
  const code = String(lang || '').slice(0, 2).toLowerCase();
  if (/^[a-z]{2}$/.test(code)) form.append('language', code);
  form.append('response_format', 'verbose_json');
  form.append('timestamp_granularities[]', 'word');
  form.append('timestamp_granularities[]', 'segment');
  form.append('temperature', '0');
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await doFetch(GROQ_STT_URL, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}` }, body: form, signal: ctrl.signal });
    if (!res.ok) throw new GroqSttError(res.status === 429 ? 'Groq-Grenze für Spracherkennung erreicht.' : `Groq-Spracherkennung: Fehler ${res.status}.`, res.status);
    const json = (await res.json()) as { text?: unknown; segments?: unknown; words?: unknown };
    const segments = (Array.isArray(json?.segments) ? (json.segments as Record<string, unknown>[]) : []).map((sg) => ({ start: Number(sg?.start) || 0, end: Number(sg?.end) || 0, text: String(sg?.text ?? '') }));
    const words = (Array.isArray(json?.words) ? (json.words as Record<string, unknown>[]) : []).map((w) => ({ start: Number(w?.start) || 0, end: Number(w?.end) || 0, word: String(w?.word ?? '') }));
    return { text: String(json?.text ?? ''), segments, words };
  } catch (e) {
    if (e instanceof GroqSttError) throw e;
    throw new GroqSttError(ctrl.signal.aborted ? 'Groq hat zu lange gebraucht.' : 'Groq ist gerade nicht erreichbar.', 0);
  } finally {
    clearTimeout(timer);
  }
}
