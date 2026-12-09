import { describe, expect, it } from 'vitest';
import { createOllama } from '../src/main/providers/ollama';

const opts = { baseUrl: 'http://localhost:11434', model: 'qwen3.5:4b', system: 's', messages: [{ role: 'user' as const, content: 'hi' }], numCtx: 2048, keepAliveMin: 5, onChunk: () => undefined };

describe('0.47: Ollama-Fehler richtig benennen', () => {
  it('fehlender llama-server ist KEIN fehlendes Modell', async () => {
    const o = createOllama((async () => new Response('{"error":"error starting llama-server: llama-server binary not found"}', { status: 500 })) as never);
    await expect(o.chat(opts as never)).rejects.toThrow(/Programm Ollama ist unvollständig/);
  });
  it('echtes fehlendes Modell bleibt erkannt', async () => {
    const o = createOllama((async () => new Response('{"error":"model \\"qwen3.5:4b\\" not found, try pulling it first"}', { status: 404 })) as never);
    await expect(o.chat(opts as never)).rejects.toThrow(/nicht installiert/);
  });
});
