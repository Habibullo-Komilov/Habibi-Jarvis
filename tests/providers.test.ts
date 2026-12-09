import { describe, expect, it } from 'vitest';
import { createGemini, toGeminiContents } from '../src/main/providers/gemini';
import { createOpenAI, isLocalUrl, normalizeBaseUrl } from '../src/main/providers/openai';
import { friendlyHttpError } from '../src/main/providers/errors';
import { readSse } from '../src/main/providers/sse';

/** Baut eine gefälschte Streaming-Antwort, so wie sie die echten APIs senden. */
function sseResponse(events: string[], status = 200) {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      // absichtlich in ungünstige Stücke zerteilt
      const all = events.map((e) => `data: ${e}\n\n`).join('');
      for (let i = 0; i < all.length; i += 7) c.enqueue(enc.encode(all.slice(i, i + 7)));
      c.close();
    }
  });
  return new Response(body, { status, headers: { 'Content-Type': 'text/event-stream' } });
}

function mockFetch(handler: (url: string, init?: RequestInit) => Response) {
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = (async (url: any, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return handler(String(url), init);
  }) as typeof fetch;
  return { fn, calls };
}

describe('SSE-Parser', () => {
  it('setzt zerstückelte Ereignisse korrekt zusammen', async () => {
    const r = sseResponse(['{"a":1}', '{"b":2}', '[DONE]']);
    const out: string[] = [];
    for await (const d of readSse(r.body!)) out.push(d);
    expect(out).toEqual(['{"a":1}', '{"b":2}', '[DONE]']);
  });
});

describe('Gemini', () => {
  it('fasst Rollen zusammen und beginnt mit user', () => {
    const c = toGeminiContents([
      { role: 'assistant', content: 'Hallo' },
      { role: 'user', content: 'A' },
      { role: 'user', content: 'B' },
      { role: 'assistant', content: 'C' }
    ]);
    expect(c).toEqual([
      { role: 'user', parts: [{ text: 'A\n\nB' }] },
      { role: 'model', parts: [{ text: 'C' }] }
    ]);
  });

  it('streamt Text über die Interactions API, Schlüssel im Header (nicht in der URL)', async () => {
    const { fn, calls } = mockFetch(() =>
      sseResponse([
        JSON.stringify({ event_type: 'interaction.created', interaction: { id: 'v1_x', status: 'in_progress' } }),
        JSON.stringify({ event_type: 'step.start', index: 0, step: { type: 'thought' } }),
        JSON.stringify({ event_type: 'step.delta', index: 0, delta: { type: 'thought_summary', content: { type: 'text', text: 'GEHEIM' } } }),
        JSON.stringify({ event_type: 'step.stop', index: 0 }),
        JSON.stringify({ event_type: 'step.start', index: 1, step: { type: 'model_output' } }),
        JSON.stringify({ event_type: 'step.delta', index: 1, delta: { type: 'text', text: 'Hallo ' } }),
        JSON.stringify({ event_type: 'step.delta', index: 1, delta: { type: 'text', text: 'Welt' } }),
        JSON.stringify({ event_type: 'step.stop', index: 1 }),
        JSON.stringify({ event_type: 'interaction.completed', interaction: { id: 'v1_x', status: 'completed' } }),
        '[DONE]'
      ])
    );
    const chunks: string[] = [];
    const text = await createGemini(fn).chat({
      apiKey: 'KEY123',
      model: 'gemini-test',
      system: 'sys',
      messages: [{ role: 'user', content: 'Hi' }],
      onChunk: (t) => chunks.push(t)
    });
    expect(text).toBe('Hallo Welt');
    expect(chunks).toEqual(['Hallo ', 'Welt']);
    expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions?alt=sse');
    expect(calls[0].url).not.toContain('KEY123');
    expect((calls[0].init!.headers as any)['x-goog-api-key']).toBe('KEY123');
    expect((calls[0].init!.headers as any)['Api-Revision']).toBe('2026-05-20');
    const body = JSON.parse(calls[0].init!.body as string);
    expect(body).toMatchObject({ model: 'gemini-test', system_instruction: 'sys', store: false, stream: true });
    expect(body.generation_config).toEqual({ thinking_level: 'low' });
    expect(body).not.toHaveProperty('temperature');
    expect(JSON.stringify(body)).not.toContain('temperature');
    expect(body.input).toEqual([{ type: 'user_input', content: [{ type: 'text', text: 'Hi' }] }]);
  });

  it('meldet ungültigen Schlüssel verständlich', async () => {
    const { fn } = mockFetch(
      () => new Response(JSON.stringify({ error: { code: 400, message: 'API key not valid. Please pass a valid API key.' } }), { status: 400 })
    );
    await expect(
      createGemini(fn).chat({ apiKey: 'x', model: 'm', system: '', messages: [{ role: 'user', content: 'Hi' }] })
    ).rejects.toThrow(/API-Schlüssel ist ungültig/);
  });

  it('meldet fehlendes Modell (404) mit Hinweis', async () => {
    const { fn } = mockFetch(() => new Response('{"error":{"message":"not found"}}', { status: 404 }));
    await expect(
      createGemini(fn).chat({ apiKey: 'x', model: 'm', system: '', messages: [{ role: 'user', content: 'Hi' }] })
    ).rejects.toThrow(/Modell wurde nicht gefunden/);
  });

  it('meldet Netzwerkfehler verständlich', async () => {
    const fn = (async () => {
      throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'ENOTFOUND' } });
    }) as unknown as typeof fetch;
    await expect(
      createGemini(fn).chat({ apiKey: 'x', model: 'm', system: '', messages: [{ role: 'user', content: 'Hi' }] })
    ).rejects.toThrow(/Keine Verbindung/);
  });

  it('listet nur Chat-Modelle', async () => {
    const { fn } = mockFetch(
      () =>
        new Response(
          JSON.stringify({
            models: [
              { name: 'models/gemini-3.6-flash', supportedGenerationMethods: ['generateContent'] },
              { name: 'models/gemini-embedding-2', supportedGenerationMethods: ['embedContent'] },
              { name: 'models/gemini-3.1-flash-tts-preview', supportedGenerationMethods: ['generateContent'] }
            ]
          })
        )
    );
    expect(await createGemini(fn).listModels('k')).toEqual(['gemini-3.6-flash']);
  });

  it('transkribiert Audio mit gemini-3.5-transcribe über die Interactions API', async () => {
    const { fn, calls } = mockFetch(() =>
      Response.json({ status: 'completed', steps: [{ type: 'model_output', content: [{ type: 'text', text: ' Hallo Jarvis \n' }] }] })
    );
    const t = await createGemini(fn).transcribe!('k', 'gemini-x', new Uint8Array([1, 2, 3]), 'de-DE');
    expect(t).toBe('Hallo Jarvis');
    expect(calls[0].url).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    const body = JSON.parse(calls[0].init!.body as string);
    expect(body.model).toBe('gemini-3.5-transcribe');
    expect(body.input[0]).toEqual({ type: 'audio', data: 'AQID', mime_type: 'audio/wav' });
    expect(body.generation_config.transcription_config.language_codes).toEqual(['de-DE']);
  });

  it('Spracherkennung fällt auf das bisherige Verfahren zurück, wenn das Transkriptionsmodell scheitert', async () => {
    const { fn, calls } = mockFetch((url) =>
      url.endsWith('/interactions')
        ? new Response('{"error":{"code":"not_found","message":"model not found"}}', { status: 404 })
        : new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: ' Hallo Jarvis \n' }] } }] }))
    );
    const t = await createGemini(fn).transcribe!('k', 'gemini-x', new Uint8Array([1, 2, 3]), 'de-DE');
    expect(t).toBe('Hallo Jarvis');
    expect(calls).toHaveLength(2);
    expect(calls[1].url).toContain('models/gemini-x:generateContent');
    const body = JSON.parse(calls[1].init!.body as string);
    expect(body.contents[0].parts[1].inlineData).toEqual({ mimeType: 'audio/wav', data: 'AQID' });
  });
});

describe('OpenAI-kompatibel', () => {
  it('streamt und stoppt bei [DONE], ohne Schlüssel für Ollama', async () => {
    const { fn, calls } = mockFetch(() =>
      sseResponse([
        JSON.stringify({ choices: [{ delta: { content: 'Sal' } }] }),
        JSON.stringify({ choices: [{ delta: { content: 'om' } }] }),
        '[DONE]'
      ])
    );
    const text = await createOpenAI(fn).chat({
      apiKey: '',
      model: 'llama3',
      system: 's',
      baseUrl: 'http://localhost:11434/v1/',
      messages: [{ role: 'user', content: 'Hi' }]
    });
    expect(text).toBe('Salom');
    expect(calls[0].url).toBe('http://localhost:11434/v1/chat/completions');
    expect((calls[0].init!.headers as any).Authorization).toBeUndefined();
    const body = JSON.parse(calls[0].init!.body as string);
    expect(body.messages[0]).toEqual({ role: 'system', content: 's' });
  });

  it('erkennt lokale Adressen', () => {
    expect(isLocalUrl('http://localhost:11434/v1')).toBe(true);
    expect(isLocalUrl('http://127.0.0.1:1234')).toBe(true);
    expect(isLocalUrl('https://api.openai.com/v1')).toBe(false);
    expect(normalizeBaseUrl('')).toBe('https://api.openai.com/v1');
  });

  it('429 → Kontingent-Hinweis', () => {
    expect(friendlyHttpError('X', 429, '').message).toMatch(/Kontingent/);
  });
});
