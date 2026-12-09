import type { ProviderId } from '../../shared/types';
import { GROQ_BASE_URL } from '../../shared/types';
import type { AIProvider, ChatOptions, FetchFn } from './types';
import { friendlyHttpError, friendlyNetworkError, ProviderError } from './errors';
import { readSse } from './sse';

/** Groq: OpenAI-kompatibel mit fester Adresse; gpt-oss-Modelle mit geringem Denkaufwand (schnelle Antworten). */
export function createGroq(fetchFn: FetchFn = fetch): AIProvider {
  return createOpenAI(fetchFn, {
    id: 'groq',
    label: 'Groq',
    baseUrl: GROQ_BASE_URL,
    extraBody: (model) => (/gpt-oss/i.test(model) ? { reasoning_effort: 'low' } : {})
  });
}

export function normalizeBaseUrl(url: string | undefined) {
  return (url || 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
}

/** Lokale Server (z. B. Ollama) brauchen keinen Schlüssel. */
export function isLocalUrl(url: string) {
  try {
    const h = new URL(url).hostname;
    return h === 'localhost' || h === '127.0.0.1' || h === '::1' || h === '[::1]';
  } catch {
    return false;
  }
}

function headers(apiKey: string) {
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) h.Authorization = `Bearer ${apiKey}`;
  return h;
}

export interface OpenAICompatConfig {
  id?: ProviderId;
  label?: string;
  /** feste Adresse (z. B. Groq) – überschreibt die Einstellung */
  baseUrl?: string;
  /** zusätzliche Felder je Modell (z. B. Denkaufwand bei gpt-oss) */
  extraBody?: (model: string) => Record<string, unknown>;
}

export function createOpenAI(fetchFn: FetchFn = fetch, cfg: OpenAICompatConfig = {}): AIProvider {
  const LABEL = cfg.label ?? 'OpenAI-kompatibel';
  return {
    id: cfg.id ?? 'openai',
    label: LABEL,

    async chat({ apiKey, model, system, messages, signal, onChunk, baseUrl, webSearch }: ChatOptions) {
      const base = normalizeBaseUrl(cfg.baseUrl ?? baseUrl);
      let res: Response;
      try {
        res = await fetchFn(`${base}/chat/completions`, {
          method: 'POST',
          headers: headers(apiKey),
          body: JSON.stringify({
            model,
            stream: true,
            ...(cfg.extraBody?.(model) ?? {}),
            // Groq: eingebaute Websuche (nur gpt-oss); das Modell entscheidet, wann es sucht
            ...(webSearch ? { tools: [{ type: 'browser_search' }], tool_choice: 'required' } : {}),
            messages: [{ role: 'system', content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))]
          }),
          signal
        });
      } catch (e) {
        throw friendlyNetworkError(LABEL, e);
      }
      if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
      if (!res.body) throw new ProviderError(`${LABEL}: Leere Antwort vom Server.`);
      let full = '';
      try {
        for await (const data of readSse(res.body)) {
          if (data === '[DONE]') break;
          let json: any;
          try {
            json = JSON.parse(data);
          } catch {
            continue;
          }
          if (json.error) throw friendlyHttpError(LABEL, 500, JSON.stringify(json));
          const t = json.choices?.[0]?.delta?.content;
          if (typeof t === 'string' && t) {
            full += t;
            onChunk?.(t);
          }
        }
      } catch (e) {
        throw friendlyNetworkError(LABEL, e);
      }
      if (!full) throw new ProviderError(`${LABEL}: Das Modell hat keine Antwort geliefert.`);
      return full;
    },

    async listModels(apiKey: string, baseUrl?: string) {
      let res: Response;
      try {
        res = await fetchFn(`${normalizeBaseUrl(cfg.baseUrl ?? baseUrl)}/models`, { headers: headers(apiKey) });
      } catch (e) {
        throw friendlyNetworkError(LABEL, e);
      }
      if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
      const json: any = await res.json();
      return (json.data ?? []).map((m: any) => String(m.id)).sort();
    }
  };
}
