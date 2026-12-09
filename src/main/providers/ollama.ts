// Offline-Gehirn: Ollama über seine native API (http://localhost:11434/api/…).
// Native statt OpenAI-kompatibel, weil nur hier Arbeitsspeicher-Steuerung möglich ist:
//   - num_ctx:    Größe des Kontextfensters (größer = mehr RAM)
//   - keep_alive: wie lange das Modell nach der Antwort im RAM bleibt
//   - Entladen:   keep_alive = 0 wirft ein Modell sofort aus dem RAM
import type { OllamaStatus } from '../../shared/types';
import type { FetchFn, ProviderMessage } from './types';
import { friendlyHttpError, ProviderError } from './errors';

const LABEL = 'Offline-Gehirn (Ollama)';

export interface OllamaChatOptions {
  baseUrl: string;
  model: string;
  system: string;
  messages: ProviderMessage[];
  numCtx: number;
  keepAliveMin: number;
  signal?: AbortSignal;
  onChunk?: (text: string) => void;
  /** Bilder (Base64) zur letzten Nachricht – nur für Modelle mit „vision“ (z. B. qwen3.5) */
  images?: string[];
  /** 0 … 1 (niedrig = genauer, weniger erfunden) */
  temperature?: number;
}

export function normalizeOllamaUrl(url: string | undefined) {
  return (url || 'http://localhost:11434').trim().replace(/\/+$/, '').replace(/\/v1$/, '');
}

/** Liest eine NDJSON-Antwort (eine JSON-Zeile pro Stück), wie Ollama sie streamt. */
export async function* readNdjson(body: ReadableStream<Uint8Array>): AsyncGenerator<any> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) yield JSON.parse(line);
    }
  }
  if (buf.trim()) yield JSON.parse(buf.trim());
}

function offlineError(e: unknown): ProviderError {
  if (e instanceof ProviderError) return e;
  const err = e as { name?: string; message?: string };
  if (err?.name === 'AbortError') return new ProviderError('Abgebrochen.', 0, 'abort');
  if (err?.name === 'TimeoutError') {
    return new ProviderError(`${LABEL}: Ollama antwortet nicht rechtzeitig.`, 0, 'timeout');
  }
  return new ProviderError(
    `${LABEL} ist nicht erreichbar. Bitte Ollama starten (Startmenü → „Ollama“) und es noch einmal versuchen.`,
    0,
    err?.message ?? String(e)
  );
}

function modelMissing(model: string) {
  return new ProviderError(
    `${LABEL}: Das Modell „${model}“ ist nicht installiert. Mit Internet einmalig in PowerShell ausführen: ollama pull ${model}`,
    404,
    'model-missing'
  );
}

/** Ollama nennt Modelle mal mit, mal ohne „:latest“. */
export function sameModel(a: string, b: string) {
  const n = (s: string) => (s.includes(':') ? s : `${s}:latest`).toLowerCase();
  return n(a) === n(b);
}

export function createOllama(fetchFn: FetchFn = fetch) {
  async function getJson(url: string, timeoutMs: number) {
    const res = await fetchFn(url, { signal: AbortSignal.timeout(timeoutMs) });
    if (!res.ok) throw friendlyHttpError(LABEL, res.status, await res.text());
    return res.json() as Promise<any>;
  }

  return {
    label: LABEL,

    /** Installierte Modelle mit Größe in Bytes */
    async installed(baseUrl: string): Promise<{ name: string; size: number }[]> {
      try {
        const j = await getJson(`${normalizeOllamaUrl(baseUrl)}/api/tags`, 2000);
        return (j.models ?? []).map((m: any) => ({ name: String(m.name ?? m.model), size: Number(m.size) || 0 }));
      } catch (e) {
        throw offlineError(e);
      }
    },

    /** Modelle, die gerade im Arbeitsspeicher liegen */
    async loaded(baseUrl: string): Promise<string[]> {
      try {
        const j = await getJson(`${normalizeOllamaUrl(baseUrl)}/api/ps`, 2000);
        return (j.models ?? []).map((m: any) => String(m.name ?? m.model));
      } catch (e) {
        throw offlineError(e);
      }
    },

    /** Modell sofort aus dem RAM entfernen */
    async unload(baseUrl: string, model: string): Promise<void> {
      try {
        await fetchFn(`${normalizeOllamaUrl(baseUrl)}/api/generate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, keep_alive: 0 }),
          signal: AbortSignal.timeout(5000)
        });
      } catch {
        /* Ollama läuft nicht – dann ist auch nichts geladen */
      }
    },

    async status(baseUrl: string, model: string): Promise<OllamaStatus> {
      const base: OllamaStatus = { reachable: false, model, installed: false, loaded: false, loadedModels: [], sizeBytes: 0 };
      try {
        const [inst, load] = await Promise.all([this.installed(baseUrl), this.loaded(baseUrl)]);
        const mine = inst.find((m) => sameModel(m.name, model));
        return {
          reachable: true,
          model,
          installed: !!mine,
          loaded: load.some((m) => sameModel(m, model)),
          loadedModels: load,
          sizeBytes: mine?.size ?? 0
        };
      } catch {
        return base;
      }
    },

    async chat({ baseUrl, model, system, messages, numCtx, keepAliveMin, signal, onChunk, images, temperature }: OllamaChatOptions) {
      let res: Response;
      try {
        res = await fetchFn(`${normalizeOllamaUrl(baseUrl)}/api/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model,
            stream: true,
            // „Nachdenken“ aus: auf der CPU kostet es viele Sekunden ohne sichtbaren Nutzen
            think: false,
            keep_alive: `${Math.max(0, Math.round(keepAliveMin))}m`,
            options: { num_ctx: numCtx, ...(temperature !== undefined ? { temperature } : {}) },
            messages: [
              { role: 'system', content: system },
              ...messages.map((m, i) => ({ role: m.role, content: m.content, ...(images?.length && i === messages.length - 1 ? { images } : {}) }))
            ]
          }),
          signal
        });
      } catch (e) {
        throw offlineError(e);
      }
      if (!res.ok) {
        const body = await res.text();
        // 0.47: Ollama selbst ist unvollständig (z. B. „llama-server binary not found“) – NICHT als „Modell fehlt“ melden (gemessen 04.12.)
        if (/llama-server|binary not found|runner/i.test(body)) {
          throw new ProviderError(
            `${LABEL}: Das Programm Ollama ist unvollständig (ein Bestandteil fehlt). Bitte Ollama neu installieren – kostenlos von ollama.com. Das Modell „${model}“ bleibt dabei erhalten.`,
            res.status,
            body.slice(0, 300)
          );
        }
        if (res.status === 404 || /not found|pull/i.test(body)) throw modelMissing(model);
        if (/memory|RAM/i.test(body)) {
          throw new ProviderError(
            `${LABEL}: Nicht genug Arbeitsspeicher für „${model}“. Bitte andere Programme schließen oder ein kleineres Modell wählen.`,
            res.status,
            body.slice(0, 300)
          );
        }
        throw friendlyHttpError(LABEL, res.status, body);
      }
      if (!res.body) throw new ProviderError(`${LABEL}: Leere Antwort.`);
      let full = '';
      try {
        for await (const j of readNdjson(res.body)) {
          if (j.error) throw new ProviderError(`${LABEL}: ${j.error}`, 500, String(j.error));
          const t = j.message?.content;
          if (typeof t === 'string' && t) {
            full += t;
            onChunk?.(t);
          }
          if (j.done) break;
        }
      } catch (e) {
        throw offlineError(e);
      }
      if (!full) throw new ProviderError(`${LABEL}: Das Modell hat keine Antwort geliefert.`);
      return full;
    }
  };
}

export type OllamaClient = ReturnType<typeof createOllama>;
