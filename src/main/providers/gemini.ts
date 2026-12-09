// Google Gemini über die offizielle Interactions API (REST, ohne SDK).
// Doku: https://aistudio.google.com/docs/interactions-overview.md · streaming.md · transcribe.md
//
// - Endpunkt:   POST /v1beta/interactions   (Schlüssel im Header x-goog-api-key, nie in der URL)
// - Verlauf:    zustandslos – der lokale, mit Ollama geteilte Verlauf wird als „Schritte“ mitgeschickt
// - store:false Google speichert die Unterhaltung nicht zum späteren Abruf
// - Streaming:  SSE-Ereignisse step.start / step.delta / step.stop / interaction.completed / error
import type { AIProvider, ChatOptions, FetchFn, ProviderMessage } from './types';
import { friendlyHttpError, friendlyNetworkError, ProviderError, statusFromErrorCode } from './errors';
import { readSse } from './sse';
import { extractAudioBase64, GEMINI_TTS_MODEL, pcmToWav } from '../../shared/geminiVoices';

const BASE = 'https://generativelanguage.googleapis.com/v1beta';
const INTERACTIONS = `${BASE}/interactions`;
const LABEL = 'Gemini';
/** Revision der Interactions API, wie in allen offiziellen REST-Beispielen angegeben */
export const API_REVISION = '2026-05-20';
/** Eigenes Spracherkennungsmodell von Google */
export const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
export type ThinkingLevel = 'low' | 'medium' | 'high';

function headers(apiKey: string) {
  return { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey, 'Api-Revision': API_REVISION };
}

/** Fasst aufeinanderfolgende gleiche Rollen zusammen und beginnt immer mit dem Benutzer. */
export function toGeminiContents(messages: ProviderMessage[]) {
  const out: { role: 'user' | 'model'; parts: { text: string }[] }[] = [];
  for (const m of messages) {
    const role = m.role === 'assistant' ? 'model' : 'user';
    const last = out[out.length - 1];
    if (last && last.role === role) last.parts[0].text += '\n\n' + m.content;
    else out.push({ role, parts: [{ text: m.content }] });
  }
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}

/** Verlauf → Interactions-Schritte (user_input / model_output). */
export function toInteractionSteps(messages: ProviderMessage[]) {
  return toGeminiContents(messages).map((c) => ({
    type: c.role === 'user' ? 'user_input' : 'model_output',
    content: [{ type: 'text', text: c.parts[0].text }]
  }));
}

/** Notlösung, falls Google frühere Modell-Schritte ohne Signatur ablehnt: Verlauf als Text in EINEM Schritt. */
export function toTranscriptStep(messages: ProviderMessage[]) {
  const steps = toGeminiContents(messages);
  const last = steps.pop();
  const history = steps.map((c) => `${c.role === 'user' ? 'Benutzer' : 'Jarvis'}: ${c.parts[0].text}`).join('\n\n');
  const text = history ? `Bisheriger Gesprächsverlauf:\n${history}\n\nAktuelle Nachricht des Benutzers:\n${last?.parts[0].text ?? ''}` : last?.parts[0].text ?? '';
  return [{ type: 'user_input', content: [{ type: 'text', text }] }];
}

/** Text aus einer (nicht gestreamten) Interaction: alle model_output-Schritte, nur Text, ohne Gedanken. */
export function extractInteractionText(json: any): string {
  const steps: any[] = Array.isArray(json?.steps) ? json.steps : [];
  const outputs = steps.filter((s) => s?.type === 'model_output');
  return outputs
    .flatMap((s) => (Array.isArray(s.content) ? s.content : []))
    .filter((c: any) => c?.type === 'text' && typeof c.text === 'string')
    .map((c: any) => c.text)
    .join('');
}

/** Alte generateContent-Antwort (nur noch für den Rückfall der Spracherkennung). */
function extractLegacyText(json: any): string {
  const parts = json?.candidates?.[0]?.content?.parts ?? [];
  return parts
    .filter((p: any) => typeof p.text === 'string' && !p.thought)
    .map((p: any) => p.text)
    .join('');
}

function streamError(json: any): ProviderError {
  const code = json?.error?.code;
  const status = typeof code === 'number' ? code : statusFromErrorCode(String(code ?? ''));
  return friendlyHttpError(LABEL, status, JSON.stringify(json));
}

async function postInteraction(fetchFn: FetchFn, apiKey: string, body: object, signal?: AbortSignal, stream = false) {
  try {
    return await fetchFn(stream ? `${INTERACTIONS}?alt=sse` : INTERACTIONS, {
      method: 'POST',
      headers: headers(apiKey),
      body: JSON.stringify(body),
      signal
    });
  } catch (e) {
    throw friendlyNetworkError(LABEL, e);
  }
}

/** Gemini-Modelle für Fotos: das gewählte zuerst, dann kostenlose Ausweich-Modelle (bei Überlastung) */
export function visionModels(selected: string) {
  return [...new Set([selected, 'gemini-3.7-flash', 'gemini-3.5-flash'])];
}

/** Brief als PDF oder Foto → Text (Gemini liest das Dokument). */
export function documentToText(fetchFn: FetchFn, apiKey: string, model: string, data: Uint8Array, mime: string): Promise<string> {
  return askAboutFile(
    fetchFn,
    apiKey,
    model,
    data,
    mime,
    'Schreibe den vollständigen Text dieses Briefes/Dokuments wortgetreu ab (inkl. Absender, Datum, Betreff, Aktenzeichen, Beträge, Fristen). Nur den Text, keine Kommentare. Unleserliches als [unleserlich].'
  );
}

/** Bild/Dokument + Frage → Antwort (z. B. Kamera: „Was siehst du?“). */
export async function askAboutFile(fetchFn: FetchFn, apiKey: string, model: string, data: Uint8Array, mime: string, prompt: string, system?: string): Promise<string> {
  const part = mime.startsWith('image/')
    ? { type: 'image', data: Buffer.from(data).toString('base64'), mime_type: mime }
    : { type: 'document', data: Buffer.from(data).toString('base64'), mime_type: mime };
  const res = await postInteraction(fetchFn, apiKey, {
    model,
    input: [
      {
        type: 'user_input',
        content: [
          part,
          { type: 'text', text: prompt }
        ]
      }
    ],
    ...(system ? { system_instruction: system } : {}),
    generation_config: { thinking_level: 'low' },
    store: false
  });
  if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
  const text = extractInteractionText(await res.json()).trim();
  if (!text) throw new ProviderError(`${LABEL}: Im Dokument wurde kein Text erkannt.`);
  return text;
}

/** 0.55: Text mit einer Gemini-Studio-Stimme sprechen lassen → WAV (24 kHz, mono, 16 Bit). Nur im kostenlosen Kontingent des Schlüssels. */
export async function geminiSpeak(fetchFn: FetchFn, apiKey: string, o: { text: string; voice: string; style?: string; model?: string; signal?: AbortSignal }): Promise<Uint8Array> {
  const post = (withStyle: boolean) => {
    const content: Record<string, unknown> = { type: 'text', text: o.text };
    if (o.style && withStyle) content.annotations = [{ type: 'speech_metadata', style: o.style }];
    return postInteraction(
      fetchFn,
      apiKey,
      {
        model: o.model ?? GEMINI_TTS_MODEL,
        input: [{ type: 'user_input', content: [content] }],
        response_format: { type: 'audio' },
        generation_config: { speech_config: [{ voice: o.voice }] },
        store: false
      },
      o.signal
    );
  };
  let res = await post(true);
  if (!res.ok) {
    const body = await res.text();
    // 0.57: ältere Stimmen-Modelle kennen keine Sprechstil-Angabe („Speech metadata is not supported“) → ohne Stil noch einmal
    if (res.status === 400 && o.style && /speech (metadata|annotations?)/i.test(body)) res = await post(false);
    else throw friendlyHttpError(LABEL, res.status, body);
    if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
  }
  const b64 = extractAudioBase64(await res.json());
  if (!b64) throw new ProviderError(`${LABEL}: Keine Audiodaten in der Antwort.`);
  const bytes = new Uint8Array(Buffer.from(b64, 'base64'));
  const isWav = bytes.length > 12 && String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF';
  return isWav ? bytes : pcmToWav(bytes, 24000);
}

export function createGemini(fetchFn: FetchFn = fetch): AIProvider {
  async function streamChat(opts: ChatOptions, input: object[]): Promise<{ res: Response; text?: string }> {
    const { apiKey, model, system, signal, thinkingLevel } = opts;
    const res = await postInteraction(
      fetchFn,
      apiKey,
      {
        model,
        input,
        system_instruction: system,
        // Denkstufe statt temperature (temperature/top_p/top_k sind ab Gemini 3.6 abgeschafft)
        generation_config: { thinking_level: thinkingLevel ?? 'low' },
        store: false,
        stream: true
      },
      signal,
      true
    );
    return { res };
  }

  return {
    id: 'gemini',
    label: 'Google Gemini',

    async chat(opts: ChatOptions) {
      const { messages, onChunk } = opts;
      let { res } = await streamChat(opts, toInteractionSteps(messages));

      if (!res.ok) {
        const body = await res.text();
        // Ältere Modell-Antworten aus dem lokalen Verlauf haben keine „Gedanken-Signatur“.
        // Lehnt Google das ab, wird der Verlauf einmalig als Text in einem Schritt geschickt.
        if (res.status === 400 && /signature|model_output|step/i.test(body) && messages.length > 1) {
          ({ res } = await streamChat(opts, toTranscriptStep(messages)));
          if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
        } else {
          throw friendlyHttpError(LABEL, res.status, body);
        }
      }
      if (!res.body) throw new ProviderError(`${LABEL}: Leere Antwort vom Server.`);

      const stepTypes = new Map<number, string>();
      let full = '';
      let finalStatus = '';
      try {
        for await (const data of readSse(res.body)) {
          if (data === '[DONE]') break;
          let ev: any;
          try {
            ev = JSON.parse(data);
          } catch {
            continue;
          }
          if (ev.error || ev.event_type === 'error') throw streamError(ev);
          switch (ev.event_type) {
            case 'step.start':
              stepTypes.set(Number(ev.index), String(ev.step?.type ?? ''));
              break;
            case 'step.delta': {
              const type = stepTypes.get(Number(ev.index));
              // Nur sichtbarer Text der Antwort – Gedanken (thought) und Signaturen werden übersprungen
              if (ev.delta?.type === 'text' && typeof ev.delta.text === 'string' && (!type || type === 'model_output')) {
                full += ev.delta.text;
                onChunk?.(ev.delta.text);
              }
              break;
            }
            case 'interaction.completed':
              finalStatus = String(ev.interaction?.status ?? '');
              break;
          }
        }
      } catch (e) {
        throw friendlyNetworkError(LABEL, e);
      }
      if (!full && (finalStatus === 'failed' || finalStatus === 'incomplete')) {
        throw new ProviderError(`${LABEL}: Die Antwort konnte nicht erzeugt werden (Status: ${finalStatus}).`, 500, finalStatus);
      }
      if (!full) throw new ProviderError(`${LABEL}: Das Modell hat keine Antwort geliefert.`);
      return full;
    },

    async listModels(apiKey: string) {
      let res: Response;
      try {
        res = await fetchFn(`${BASE}/models?pageSize=1000`, { headers: { 'x-goog-api-key': apiKey } });
      } catch (e) {
        throw friendlyNetworkError(LABEL, e);
      }
      if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
      const json: any = await res.json();
      // Nur Gesprächsmodelle anzeigen (keine Stimmen, Bilder, Videos, Einbettungen, Spracherkennung …)
      return (json.models ?? [])
        .map((m: any) => String(m.name).replace(/^models\//, ''))
        .filter((n: string) => /^gemini-/i.test(n))
        .filter((n: string) => !/tts|image|banana|embedding|live|native-audio|transcribe|omni|decision|robotics|computer-use|translate/i.test(n))
        .filter((n: string) => !/^gemini-(1\.|2\.0)/.test(n))
        .sort();
    },

    async transcribe(apiKey: string, model: string, wav: Uint8Array, lang: string) {
      const audio = Buffer.from(wav).toString('base64');
      // 1. Weg: Googles eigenes Spracherkennungsmodell über die Interactions API
      try {
        const res = await postInteraction(fetchFn, apiKey, {
          model: TRANSCRIBE_MODEL,
          input: [{ type: 'audio', data: audio, mime_type: 'audio/wav' }],
          generation_config: { transcription_config: { language_codes: lang && lang !== 'tg-TJ' ? [lang] : [] } },
          store: false
        });
        if (res.ok) {
          const text = extractInteractionText(await res.json()).trim();
          return text;
        }
        // Schlüssel ungültig / gesperrt → kein Rückfall, sondern klare Meldung
        if ([401, 403].includes(res.status)) throw friendlyHttpError(LABEL, res.status, await res.text());
      } catch (e) {
        if (e instanceof ProviderError && (e.status === 401 || e.status === 403 || e.status === 0)) throw e;
      }
      // 2. Weg (Rückfall, bisheriges Verfahren): Chat-Modell transkribiert per Prompt
      const url = `${BASE}/models/${encodeURIComponent(model)}:generateContent`;
      const prompt =
        `Transkribiere diese Sprachaufnahme wortgetreu. Erwartete Sprache: ${lang} ` +
        '(es kann auch Deutsch, Russisch, Persisch oder Tadschikisch sein). ' +
        'Gib NUR den gesprochenen Text zurück, ohne Kommentar. Wenn nichts Verständliches gesagt wurde, gib eine leere Antwort zurück.';
      let res: Response;
      try {
        res = await fetchFn(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: prompt }, { inlineData: { mimeType: 'audio/wav', data: audio } }] }]
          })
        });
      } catch (e) {
        throw friendlyNetworkError(LABEL, e);
      }
      if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
      return extractLegacyText(await res.json()).trim();
    }
  };
}
