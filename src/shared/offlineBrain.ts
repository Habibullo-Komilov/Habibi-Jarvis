/**
 * Offline-Gehirn & Stimme (Phase 6, Paket 2) für Habibi Jarvis.
 * Reine Logik: kein Electron, Netzwerk über injizierbare FetchFn,
 * RAM-Werte über injizierbare Funktionen. Ehrlichkeits-Regeln:
 * fehlendes Modell / zu wenig RAM wird offen gemeldet, nie vorgetäuscht.
 */

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}
export type FetchFn = (
  url: string,
  init: { method: string; headers: Record<string, string>; body?: string },
) => Promise<FetchResponseLike>;

export type ModelRole = 'standard' | 'schnell' | 'vision';

export interface ModelProfile {
  role: ModelRole;
  model: string;
  label: string;
  /** Geschätzter RAM-Bedarf in GB (Modell Q4_K_M + KV-Cache bei maxContext). */
  ramNeedGb: number;
  downloadGb: number;
  maxContext: number;
  note: string;
}

export const MODEL_PROFILES: ModelProfile[] = [
  { role: 'standard', model: 'qwen3:8b', label: 'Standard (gutes Deutsch)', ramNeedGb: 7.5, downloadGb: 5.2, maxContext: 8192, note: 'Q4_K_M, ca. 12–20 tok/s auf Snapdragon X (CPU).' },
  { role: 'schnell', model: 'qwen3:4b', label: 'Schnell (wenig RAM)', ramNeedGb: 4.2, downloadGb: 2.5, maxContext: 8192, note: 'Für kurze Fragen und schwache Momente (viele Apps offen).' },
  { role: 'vision', model: 'gemma3:4b', label: 'Vision (Kamera-Bilder)', ramNeedGb: 4.5, downloadGb: 3.3, maxContext: 4096, note: 'Nur für Bilder; Text-Chat bleibt bei qwen3.' },
];

export interface RamCheck {
  ok: boolean;
  model: string;
  needGb: number;
  availableGb: number;
  /** Empfohlenes Kontext-Limit (Token), bei knappem RAM reduziert. */
  recommendedContext: number;
  message: string;
  /** Ehrliche Alternative, wenn es nicht reicht. */
  fallbackModel: string | null;
}

/** RAM-Wächter: prüft ehrlich, ob ein Modell in den freien RAM passt. */
export function checkRam(profile: ModelProfile, availableGb: number): RamCheck {
  const need = profile.ramNeedGb;
  if (availableGb >= need) {
    return { ok: true, model: profile.model, needGb: need, availableGb, recommendedContext: profile.maxContext, message: `${profile.model} passt in den freien RAM (${availableGb.toFixed(1)} GB frei, ca. ${need} GB nötig).`, fallbackModel: null };
  }
  // Knapp: halber Kontext senkt den KV-Cache – grobe Schätzung: 25 % Ersparnis.
  const reducedNeed = need * 0.75;
  if (availableGb >= reducedNeed) {
    return { ok: true, model: profile.model, needGb: need, availableGb, recommendedContext: Math.floor(profile.maxContext / 2), message: `${profile.model} läuft nur mit halbem Kontext (${availableGb.toFixed(1)} GB frei). Lange Gespräche werden gekürzt.`, fallbackModel: null };
  }
  const smaller = MODEL_PROFILES.filter((p) => p.ramNeedGb < need && p.role !== 'vision').sort((a, b) => a.ramNeedGb - b.ramNeedGb)[0];
  return { ok: false, model: profile.model, needGb: need, availableGb, recommendedContext: 0, message: `Nicht genug freier RAM für ${profile.model}: ${availableGb.toFixed(1)} GB frei, ca. ${need} GB nötig. Bitte Apps schließen${smaller ? ` oder ${smaller.model} nutzen` : ''}.`, fallbackModel: smaller?.model ?? null };
}

export interface OllamaStatus {
  reachable: boolean;
  models: string[];
  missing: string[];
  /** Download-Vorschläge als Ollama-Befehle (werden NICHT automatisch ausgeführt). */
  downloadHints: string[];
  message: string;
}

export const OLLAMA_BASE = 'http://localhost:11434';

/** Prüft Ollama über /api/tags. Fehlende Modelle → ehrliche Meldung + Download-Vorschlag. */
export async function checkOllama(fetchFn: FetchFn, baseUrl: string = OLLAMA_BASE): Promise<OllamaStatus> {
  try {
    const res = await fetchFn(`${baseUrl}/api/tags`, { method: 'GET', headers: {} });
    if (!res.ok) return { reachable: false, models: [], missing: MODEL_PROFILES.map((p) => p.model), downloadHints: [], message: `Ollama antwortet mit Fehler ${res.status}. Bitte Ollama neu starten.` };
    const data = (await res.json()) as { models?: { name?: string }[] };
    const models = (data.models ?? []).map((m) => m.name ?? '').filter(Boolean);
    const has = (want: string) => models.some((m) => m === want || m.startsWith(`${want.split(':')[0]}:`) && m === want);
    const missing = MODEL_PROFILES.map((p) => p.model).filter((m) => !has(m));
    const hints = missing.map((m) => `ollama pull ${m}`);
    return { reachable: true, models, missing, downloadHints: hints, message: missing.length === 0 ? 'Ollama läuft, alle drei Modelle sind da. Jarvis kann offline denken.' : `Ollama läuft, aber diese Modelle fehlen noch: ${missing.join(', ')}. Download (nur mit deiner Freigabe): ${hints.join(' · ')}` };
  } catch {
    return { reachable: false, models: [], missing: MODEL_PROFILES.map((p) => p.model), downloadHints: [], message: 'Ollama ist nicht erreichbar (localhost:11434). Bitte Ollama installieren/starten – ohne Ollama gibt es kein Offline-Gehirn, Jarvis nutzt dann die Cloud-Anbieter.' };
  }
}

/** Router-Zuordnung: welches Ollama-Modell bedient welches Aufgaben-Profil. */
export function offlineModelForProfile(profile: 'planung' | 'chat' | 'code' | 'offline' | 'vision'): string {
  return profile === 'vision' ? 'gemma3:4b' : 'qwen3:8b';
}

// ---------------------------------------------------------------------------
// STT: whisper.cpp lokal (Standard) vs. Groq (Fallback), A/B mit WER
// ---------------------------------------------------------------------------

export type SttSource = 'whisper-lokal' | 'groq';

export interface SttChoice {
  source: SttSource;
  message: string;
}

/** Wählt die STT-Quelle ehrlich: lokal wenn Modell da, sonst Groq mit Hinweis. */
export function chooseStt(localModelPresent: boolean, groqKeyPresent: boolean, preferLocal = true): SttChoice {
  if (preferLocal && localModelPresent) return { source: 'whisper-lokal', message: 'Offline-Spracherkennung aktiv (whisper.cpp, deutsches Turbo-Modell). Nichts verlässt deinen Laptop.' };
  if (groqKeyPresent) return { source: 'groq', message: localModelPresent ? 'Groq-Cloud gewählt (lokales Modell wäre auch da).' : 'Lokales whisper-Modell fehlt – Groq-Cloud wird genutzt (Audio geht an Groq). Download-Vorschlag: ggml-q5_0 Deutsch-Turbo (ca. 574 MB).' };
  if (localModelPresent) return { source: 'whisper-lokal', message: 'Offline-Spracherkennung aktiv (whisper.cpp).' };
  return { source: 'groq', message: 'Weder lokales whisper-Modell noch Groq-Key vorhanden – Spracherkennung ist nicht verfügbar. Bitte Modell laden oder Groq-Key hinterlegen.' };
}

function normalizeWords(text: string): string[] {
  return text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
}

/** Wortfehlerrate (WER) über Levenshtein auf Wort-Ebene. 0 = perfekt. */
export function wordErrorRate(reference: string, hypothesis: string): number {
  const ref = normalizeWords(reference);
  const hyp = normalizeWords(hypothesis);
  if (ref.length === 0) return hyp.length === 0 ? 0 : 1;
  const dp: number[][] = Array.from({ length: ref.length + 1 }, (_, i) => [i, ...Array(hyp.length).fill(0)]);
  for (let j = 0; j <= hyp.length; j++) dp[0]![j] = j;
  for (let i = 1; i <= ref.length; i++) {
    for (let j = 1; j <= hyp.length; j++) {
      dp[i]![j] = Math.min(dp[i - 1]![j]! + 1, dp[i]![j - 1]! + 1, dp[i - 1]![j - 1]! + (ref[i - 1] === hyp[j - 1] ? 0 : 1));
    }
  }
  return dp[ref.length]![hyp.length]! / ref.length;
}

export interface SttAbResult {
  localWer: number;
  groqWer: number;
  winner: SttSource | 'gleichstand';
  message: string;
}

/** A/B-Vergleich lokales whisper vs. Groq an derselben Referenz. */
export function compareStt(reference: string, localHypothesis: string, groqHypothesis: string): SttAbResult {
  const localWer = wordErrorRate(reference, localHypothesis);
  const groqWer = wordErrorRate(reference, groqHypothesis);
  const diff = Math.abs(localWer - groqWer);
  const winner = diff < 0.02 ? 'gleichstand' : localWer < groqWer ? 'whisper-lokal' : 'groq';
  const pct = (w: number) => `${(w * 100).toFixed(1)} %`;
  return { localWer, groqWer, winner, message: `Lokal: ${pct(localWer)} Wortfehler · Groq: ${pct(groqWer)}. ${winner === 'gleichstand' ? 'Praktisch gleich gut – lokal bleibt Standard (privat, ohne Limits).' : winner === 'whisper-lokal' ? 'Lokal ist genauer – Standard bestätigt.' : 'Groq ist hier genauer. Du kannst Groq als Standard wählen; lokal bleibt als Offline-Fallback.'}` };
}

// ---------------------------------------------------------------------------
// Piper-Stimmen (offline TTS)
// ---------------------------------------------------------------------------

export interface PiperVoice {
  id: string;
  label: string;
  quality: 'high' | 'medium' | 'low';
  license: string;
  sizeMb: number;
}

export const PIPER_VOICES_DE: PiperVoice[] = [
  { id: 'de_DE-thorsten-high', label: 'Thorsten (männlich, klar)', quality: 'high', license: 'CC0', sizeMb: 110 },
  { id: 'de_DE-kerstin-low', label: 'Kerstin (weiblich)', quality: 'low', license: 'CC0', sizeMb: 60 },
  { id: 'de_DE-eva_k-x_low', label: 'Eva (weiblich)', quality: 'low', license: 'CC0', sizeMb: 60 },
  { id: 'de_DE-karlsson-low', label: 'Karlsson (männlich)', quality: 'low', license: 'CC0', sizeMb: 60 },
  { id: 'de_DE-pavoque-low', label: 'Pavoque (männlich)', quality: 'low', license: 'CC0', sizeMb: 60 },
  { id: 'de_DE-ramona-low', label: 'Ramona (weiblich)', quality: 'low', license: 'CC0', sizeMb: 60 },
  { id: 'de_DE-thorsten_emotional-medium', label: 'Thorsten emotional', quality: 'medium', license: 'CC0', sizeMb: 75 },
  { id: 'de_DE-mls-medium', label: 'MLS (mehrere Sprecher)', quality: 'medium', license: 'CC BY 4.0', sizeMb: 75 },
];

export const DEFAULT_PIPER_VOICE = 'de_DE-thorsten-high';

export function piperVoiceStatus(voiceId: string, installed: string[]): { ready: boolean; message: string } {
  const voice = PIPER_VOICES_DE.find((v) => v.id === voiceId);
  if (!voice) return { ready: false, message: `Stimme „${voiceId}“ ist nicht in der Liste bekannter deutscher Piper-Stimmen.` };
  if (installed.includes(voiceId)) return { ready: true, message: `Stimme ${voice.label} ist installiert und offline nutzbar.` };
  return { ready: false, message: `Stimme ${voice.label} fehlt noch (ca. ${voice.sizeMb} MB). Download nur mit deiner Freigabe: python -m piper.download_voices ${voiceId}` };
}
