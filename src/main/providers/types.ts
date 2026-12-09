import type { ChatRole, ProviderId } from '../../shared/types';

export interface ProviderMessage {
  role: ChatRole;
  content: string;
}

export interface ChatOptions {
  apiKey: string;
  model: string;
  system: string;
  messages: ProviderMessage[];
  signal?: AbortSignal;
  onChunk?: (text: string) => void;
  /** nur für OpenAI-kompatibel */
  baseUrl?: string;
  /** nur für Gemini: Denkstufe (ersetzt temperature) */
  thinkingLevel?: 'low' | 'medium' | 'high';
  /** Groq: eingebaute Internetsuche (browser_search) für gpt-oss-Modelle */
  webSearch?: boolean;
}

/**
 * Jeder KI-Anbieter implementiert diese Schnittstelle.
 * Neue Anbieter (z. B. lokal über Ollama) werden einfach als weitere Datei ergänzt.
 */
export interface AIProvider {
  id: ProviderId;
  label: string;
  chat(opts: ChatOptions): Promise<string>;
  listModels(apiKey: string, baseUrl?: string): Promise<string[]>;
  /** Optional: Audio (WAV) in Text umwandeln */
  transcribe?(apiKey: string, model: string, wav: Uint8Array, lang: string): Promise<string>;
}

export type FetchFn = typeof fetch;
