import { describe, expect, it } from 'vitest';
import { createGemini, extractInteractionText, toInteractionSteps, toTranscriptStep } from '../src/main/providers/gemini';
import { statusFromErrorCode } from '../src/main/providers/errors';
import { shouldFallback } from '../src/main/router';
import { migrateSettings, mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';

function sse(events: object[]) {
  const enc = new TextEncoder();
  const all = events.map((e: any) => `event: ${e.event_type ?? 'message'}\ndata: ${JSON.stringify(e)}\n\n`).join('') + 'event: done\ndata: [DONE]\n\n';
  return new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < all.length; i += 9) c.enqueue(enc.encode(all.slice(i, i + 9)));
        c.close();
      }
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } }
  );
}

const chatOpts = (fn: typeof fetch) => ({
  gem: createGemini(fn),
  base: { apiKey: 'k', model: 'gemini-3.8-flash', system: 'S' }
});

describe('Gemini Interactions API', () => {
  it('wandelt den gemeinsamen Verlauf in Schritte um (Rollen zusammengefasst, beginnt mit Benutzer)', () => {
    expect(
      toInteractionSteps([
        { role: 'assistant', content: 'Begrüßung' },
        { role: 'user', content: 'A' },
        { role: 'user', content: 'B' },
        { role: 'assistant', content: 'C' },
        { role: 'user', content: 'D' }
      ])
    ).toEqual([
      { type: 'user_input', content: [{ type: 'text', text: 'A\n\nB' }] },
      { type: 'model_output', content: [{ type: 'text', text: 'C' }] },
      { type: 'user_input', content: [{ type: 'text', text: 'D' }] }
    ]);
  });

  it('Notlösung: Verlauf als Text in einem Schritt', () => {
    const [step] = toTranscriptStep([
      { role: 'user', content: 'Wie heiße ich?' },
      { role: 'assistant', content: 'Alex.' },
      { role: 'user', content: 'Danke' }
    ]);
    expect(step.type).toBe('user_input');
    expect(step.content[0].text).toContain('Benutzer: Wie heiße ich?');
    expect(step.content[0].text).toContain('Jarvis: Alex.');
    expect(step.content[0].text).toMatch(/Aktuelle Nachricht des Benutzers:\nDanke$/);
  });

  it('liest Text aus einer fertigen Interaction (ohne Gedanken)', () => {
    expect(
      extractInteractionText({
        steps: [
          { type: 'user_input', content: [{ type: 'text', text: 'X' }] },
          { type: 'thought', signature: 's' },
          { type: 'model_output', content: [{ type: 'text', text: 'Teil 1 ' }, { type: 'text', text: 'Teil 2' }] }
        ]
      })
    ).toBe('Teil 1 Teil 2');
  });

  it('übernimmt die eingestellte Denkstufe', async () => {
    let body: any;
    const fn = (async (_u: any, init?: RequestInit) => {
      body = JSON.parse(String(init?.body));
      return sse([{ event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'ok' } }]);
    }) as typeof fetch;
    const { gem, base } = chatOpts(fn);
    await gem.chat({ ...base, thinkingLevel: 'high', messages: [{ role: 'user', content: 'Hi' }] });
    expect(body.generation_config.thinking_level).toBe('high');
  });

  it('Fehler-Ereignis im Stream → verständliche Meldung mit Status, der den Ollama-Wechsel erlaubt', async () => {
    const fn = (async () =>
      sse([{ event_type: 'error', error: { code: 'gateway_timeout', message: 'Deadline expired before operation could complete.' } }])) as typeof fetch;
    const { gem, base } = chatOpts(fn);
    const err: any = await gem.chat({ ...base, messages: [{ role: 'user', content: 'Hi' }] }).catch((e) => e);
    expect(err.message).toMatch(/überlastet oder gestört \(504\)/);
    expect(shouldFallback('auto', err, false)).toBe(true);
  });

  it('Kontingent aufgebraucht (429) → Meldung + automatischer Wechsel erlaubt', async () => {
    const fn = (async () => new Response('{"error":{"code":"resource_exhausted","message":"Quota exceeded"}}', { status: 429 })) as typeof fetch;
    const { gem, base } = chatOpts(fn);
    const err: any = await gem.chat({ ...base, messages: [{ role: 'user', content: 'Hi' }] }).catch((e) => e);
    expect(err.message).toMatch(/Kontingent/);
    expect(shouldFallback('auto', err, false)).toBe(true);
  });

  it('ungültiger Schlüssel → KEIN automatischer Wechsel (Benutzer soll den Schlüssel korrigieren)', async () => {
    const fn = (async () => new Response('{"error":{"code":"unauthenticated","message":"API key not valid"}}', { status: 401 })) as typeof fetch;
    const { gem, base } = chatOpts(fn);
    const err: any = await gem.chat({ ...base, messages: [{ role: 'user', content: 'Hi' }] }).catch((e) => e);
    expect(err.message).toMatch(/Schlüssel ist ungültig/);
    expect(shouldFallback('auto', err, false)).toBe(false);
  });

  it('lehnt Google frühere Antworten ohne Signatur ab, wird einmal mit Text-Verlauf wiederholt', async () => {
    const bodies: any[] = [];
    const fn = (async (_u: any, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      if (bodies.length === 1) return new Response('{"error":{"code":"invalid_argument","message":"model_output step requires a thought signature"}}', { status: 400 });
      return sse([{ event_type: 'step.start', index: 0, step: { type: 'model_output' } }, { event_type: 'step.delta', index: 0, delta: { type: 'text', text: 'Ja' } }]);
    }) as typeof fetch;
    const { gem, base } = chatOpts(fn);
    const text = await gem.chat({
      ...base,
      messages: [
        { role: 'user', content: 'Hallo' },
        { role: 'assistant', content: 'Hi (von Ollama)' },
        { role: 'user', content: 'Noch da?' }
      ]
    });
    expect(text).toBe('Ja');
    expect(bodies).toHaveLength(2);
    expect(bodies[1].input).toHaveLength(1);
    expect(bodies[1].input[0].content[0].text).toContain('Jarvis: Hi (von Ollama)');
  });

  it('meldet abgebrochene/fehlgeschlagene Interaction ohne Text', async () => {
    const fn = (async () => sse([{ event_type: 'interaction.completed', interaction: { status: 'failed' } }])) as typeof fetch;
    const { gem, base } = chatOpts(fn);
    await expect(gem.chat({ ...base, messages: [{ role: 'user', content: 'Hi' }] })).rejects.toThrow(/Status: failed/);
  });

  it('Modellliste: nur Gesprächsmodelle, keine Stimmen/Bilder/Spracherkennung/Altmodelle', async () => {
    const fn = (async () =>
      Response.json({
        models: [
          { name: 'models/gemini-3.8-flash' },
          { name: 'models/gemini-4-hydrogen' },
          { name: 'models/gemini-3.8-flash-tts' },
          { name: 'models/gemini-3.5-transcribe' },
          { name: 'models/gemini-nano-banana-2.1' },
          { name: 'models/gemini-embedding-2' },
          { name: 'models/gemini-omni-1.2-flash' },
          { name: 'models/gemini-1.5-flash' },
          { name: 'models/gemma-4-31b-it' }
        ]
      })) as typeof fetch;
    expect(await createGemini(fn).listModels('k')).toEqual(['gemini-3.8-flash', 'gemini-4-hydrogen']);
  });
});

describe('Fehlercodes der Interactions API', () => {
  it('bildet Text-Codes auf HTTP-Status ab', () => {
    expect(statusFromErrorCode('not_found')).toBe(404);
    expect(statusFromErrorCode('resource_exhausted')).toBe(429);
    expect(statusFromErrorCode('gateway_timeout')).toBe(504);
    expect(statusFromErrorCode('https://errors.example/permission_denied')).toBe(403);
    expect(statusFromErrorCode('irgendwas')).toBe(500);
  });
});

describe('Einstellungen 0.3.0', () => {
  it('neuer Standard: gemini-3.8-flash mit Denkstufe low', () => {
    expect(DEFAULT_SETTINGS.models.gemini).toBe('gemini-3.8-flash');
    expect(DEFAULT_SETTINGS.geminiThinking).toBe('low');
    expect(mergeSettings(DEFAULT_SETTINGS, { geminiThinking: 'egal' as any }).geminiThinking).toBe('low');
  });
  it('stellt den alten Standard einmalig um, lässt bewusst gewählte Modelle in Ruhe', () => {
    expect(migrateSettings({ models: { gemini: 'gemini-3.6-flash', openai: 'x' } })).toEqual({
      models: { gemini: 'gemini-3.8-flash', openai: 'x' },
      migratedGemini38: true
    });
    expect(migrateSettings({ models: { gemini: 'gemini-4-hydrogen' } })!.models.gemini).toBe('gemini-4-hydrogen');
    expect(migrateSettings({ migratedGemini38: true, models: { gemini: 'gemini-3.6-flash' } })).toBeNull();
  });
});
