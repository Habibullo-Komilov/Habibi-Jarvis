// 0.55: Gemini-Stimmen (Google, online, im kostenlosen Kontingent des Gemini-Schlüssels).
// Quelle: offizielle Doku aistudio.google.com/docs/speech-generation (Stand 04.12.2026): 30 Studio-Stimmen,
// Modell gemini-3.8-flash-tts (über 130 Sprachen, u. a. Deutsch, Englisch, Russisch, Persisch, Tadschikisch),
// Sprache wird automatisch erkannt. Kostenloses Kontingent laut Preisseite „Free of charge“ (Standard), mit Begrenzung.

export const GEMINI_TTS_MODEL = 'gemini-3.8-flash-tts';
/**
 * 0.55: Gemessen 04.12.: kostenlos nur „10 requests per day“ je Modell (Fehlermeldung von Google). Deshalb mehrere Stimmen-Modelle
 * nacheinander (ob jedes ein eigenes Tageskontingent hat, ist noch nicht gemessen). Tadschikisch laut Doku nur beim großen 3.8-Modell.
 */
export const GEMINI_TTS_MODELS: { id: string; tajik: boolean }[] = [
  { id: 'gemini-3.8-flash-tts', tajik: true },
  { id: 'gemini-3.8-flash-lite-tts', tajik: false },
  // Tadschikisch ist nur beim großen 3.8-Modell belegt – bei den anderen sicherheitshalber nicht
  { id: 'gemini-3.1-flash-tts-preview', tajik: false },
  { id: 'gemini-2.5-flash-preview-tts', tajik: false }
];
/** Tadschikische Buchstaben (kommen im Russischen nicht vor) */
export const looksTajik = (s: string) => /[ҷҳқғӣӯҶҲҚҒӢӮ]/.test(s);

/** „Please retry in 10h50m55s“ → Millisekunden (sonst null) */
export function retryAfterMs(msg: string): number | null {
  const m = msg.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (!m || (!m[1] && !m[2] && !m[3])) return null;
  return ((Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 1000;
}

/** Wann ist ein Modell nach einer Bremse wieder frei? Tageslimit → laut Google (oder 12 h), sonst 65 s */
export function blockedUntil(msg: string, now = Date.now()): number {
  const ms = retryAfterMs(msg);
  if (ms !== null) return now + Math.min(ms, 26 * 3600_000) + 5_000;
  return now + (/per day|daily|tag/i.test(msg) ? 12 * 3600_000 : 65_000);
}

/** Erstes Modell, das gerade frei ist und den Text kann (Tadschikisch nur große Modelle) */
export function pickTtsModel(blocked: Record<string, number>, text: string, now = Date.now()): string | null {
  const tj = looksTajik(text);
  return GEMINI_TTS_MODELS.find((m) => (!tj || m.tajik) && !((blocked[m.id] ?? 0) > now))?.id ?? null;
}

/** Name → Beschreibung (Deutsch), Geschlecht der Klangfarbe (für die Auswahl) */
export const GEMINI_VOICES: { name: string; desc: string; tone: 'm' | 'w' }[] = [
  { name: 'Charon', desc: 'informativ, ruhig', tone: 'm' },
  { name: 'Orus', desc: 'fest, bestimmt', tone: 'm' },
  { name: 'Iapetus', desc: 'klar', tone: 'm' },
  { name: 'Sadaltager', desc: 'kenntnisreich', tone: 'm' },
  { name: 'Algenib', desc: 'rau, markant', tone: 'm' },
  { name: 'Alnilam', desc: 'fest', tone: 'm' },
  { name: 'Rasalgethi', desc: 'informativ', tone: 'm' },
  { name: 'Schedar', desc: 'ausgeglichen', tone: 'm' },
  { name: 'Gacrux', desc: 'reif, erfahren', tone: 'w' },
  { name: 'Enceladus', desc: 'hauchig', tone: 'm' },
  { name: 'Umbriel', desc: 'locker', tone: 'm' },
  { name: 'Algieba', desc: 'weich', tone: 'm' },
  { name: 'Fenrir', desc: 'lebhaft', tone: 'm' },
  { name: 'Puck', desc: 'fröhlich', tone: 'm' },
  { name: 'Achird', desc: 'freundlich', tone: 'm' },
  { name: 'Zubenelgenubi', desc: 'lässig', tone: 'm' },
  { name: 'Sadachbia', desc: 'lebendig', tone: 'm' },
  { name: 'Kore', desc: 'fest, klar', tone: 'w' },
  { name: 'Sulafat', desc: 'warm', tone: 'w' },
  { name: 'Achernar', desc: 'sanft', tone: 'w' },
  { name: 'Vindemiatrix', desc: 'behutsam', tone: 'w' },
  { name: 'Despina', desc: 'weich', tone: 'w' },
  { name: 'Erinome', desc: 'klar', tone: 'w' },
  { name: 'Aoede', desc: 'luftig', tone: 'w' },
  { name: 'Leda', desc: 'jugendlich', tone: 'w' },
  { name: 'Zephyr', desc: 'hell', tone: 'w' },
  { name: 'Autonoe', desc: 'hell', tone: 'w' },
  { name: 'Callirrhoe', desc: 'gelassen', tone: 'w' },
  { name: 'Laomedeia', desc: 'beschwingt', tone: 'w' },
  { name: 'Pulcherrima', desc: 'direkt', tone: 'w' }
];

export const isGeminiVoice = (name: string) => GEMINI_VOICES.some((v) => v.name === name);

/** Sprechstil für Jarvis (Anweisung an die Stimme, wird nicht vorgelesen) */
export const JARVIS_STYLE = 'calm, warm and professional, like an experienced personal assistant; natural pace';
export const TRANSLATOR_STYLE = 'clear, friendly and natural, like a professional interpreter';

/** PCM (16 Bit, mono) in eine WAV-Datei verpacken – falls Google rohe Daten statt WAV liefert */
export function pcmToWav(pcm: Uint8Array, rate = 24000): Uint8Array {
  const out = new Uint8Array(44 + pcm.length);
  const v = new DataView(out.buffer);
  const w = (o: number, s: string) => [...s].forEach((c, i) => (out[o + i] = c.charCodeAt(0)));
  w(0, 'RIFF');
  v.setUint32(4, 36 + pcm.length, true);
  w(8, 'WAVE');
  w(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  w(36, 'data');
  v.setUint32(40, pcm.length, true);
  out.set(pcm, 44);
  return out;
}

/** Base64-Audio aus der Interactions-Antwort holen (steps[] → model_output → content[] → audio) */
export function extractAudioBase64(json: any): string | null {
  const steps: any[] = Array.isArray(json?.steps) ? json.steps : [];
  for (const s of steps) {
    if (s?.type !== 'model_output' || !Array.isArray(s.content)) continue;
    for (const c of s.content) if (c?.type === 'audio' && typeof c.data === 'string') return c.data;
  }
  const direct = json?.output_audio?.data ?? json?.outputAudio?.data;
  return typeof direct === 'string' ? direct : null;
}
