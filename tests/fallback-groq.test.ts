import { describe, expect, it } from 'vitest';
import { nextBrain, type FallbackInput } from '../src/main/router';
import { createGroq } from '../src/main/providers/openai';
import { createRegistry } from '../src/main/providers';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS, GROQ_BASE_URL } from '../src/shared/types';

const base: FallbackInput = { mode: 'auto', failed: 'gemini', err: { status: 429 }, chunksSent: false, groqReady: true, online: true };

describe('Ausweichkette Gemini → Groq → Ollama', () => {
  it('Gemini-Kontingent aufgebraucht (429) → Groq', () => {
    expect(nextBrain(base)).toBe('groq');
  });
  it('Gemini-Störung (503) → Groq, auch im ONLINE-Modus', () => {
    expect(nextBrain({ ...base, err: { status: 503 } })).toBe('groq');
    expect(nextBrain({ ...base, mode: 'online', err: { status: 503 } })).toBe('groq');
  });
  it('Groq scheitert auch → Ollama (nur AUTO)', () => {
    expect(nextBrain({ ...base, failed: 'groq' })).toBe('ollama');
    expect(nextBrain({ ...base, mode: 'online', failed: 'groq' })).toBeNull();
  });
  it('kein Groq-Schlüssel oder ausgeschaltet → direkt Ollama (wie bisher)', () => {
    expect(nextBrain({ ...base, groqReady: false })).toBe('ollama');
  });
  it('Internet weg → Groq überspringen, direkt Ollama', () => {
    expect(nextBrain({ ...base, err: { status: 0 }, online: false })).toBe('ollama');
  });
  it('nur Gemini-Server nicht erreichbar, Internet aber da → Groq', () => {
    expect(nextBrain({ ...base, err: { status: 0 }, online: true })).toBe('groq');
  });
  it('OpenAI-kompatibler Schlüssel ungültig (401) → Gemini; Gemini dann gestört → Groq; Groq-Schlüssel auch ungültig → Ollama', () => {
    const other: FallbackInput = { ...base, failed: 'openai', tried: ['openai'], err: { status: 401 }, geminiReady: true };
    expect(nextBrain(other)).toBe('gemini');
    expect(nextBrain({ ...other, failed: 'gemini', tried: ['openai', 'gemini'], err: { status: 503 } })).toBe('groq');
    expect(nextBrain({ ...other, failed: 'groq', tried: ['openai', 'gemini', 'groq'], err: { status: 401 } })).toBe('ollama');
    expect(nextBrain({ ...other, mode: 'online', failed: 'groq', tried: ['openai', 'gemini', 'groq'], err: { status: 401 } })).toBeNull();
  });
  it('Gemini selbst mit ungültigem Schlüssel → Groq (falls vorhanden), sonst Ollama', () => {
    expect(nextBrain({ ...base, err: { status: 403 }, geminiReady: true })).toBe('groq');
    expect(nextBrain({ ...base, err: { status: 401 }, groqReady: false })).toBe('ollama');
  });
  it('kein Ausweichen bei falschem Modell, Abbruch, OFFLINE oder schon angezeigtem Text', () => {
    expect(nextBrain({ ...base, err: { status: 404 } })).toBeNull();
    expect(nextBrain({ ...base, err: { status: 0, detail: 'abort' } })).toBeNull();
    expect(nextBrain({ ...base, mode: 'offline' })).toBeNull();
    expect(nextBrain({ ...base, chunksSent: true })).toBeNull();
  });
  it('ist Groq selbst das Haupt-Gehirn, wird nicht noch einmal Groq versucht', () => {
    expect(nextBrain({ ...base, failed: 'groq' })).toBe('ollama');
  });
});

function sse(lines: string[]) {
  const enc = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(enc.encode(lines.map((l) => `data: ${l}\n\n`).join('')));
        c.close();
      }
    })
  );
}

describe('Groq-Anbieter', () => {
  it('nutzt die feste Groq-Adresse, Schlüssel im Header, geringer Denkaufwand bei gpt-oss', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fn = (async (url: any, init?: RequestInit) => {
      calls.push({ url: String(url), init });
      return sse([JSON.stringify({ choices: [{ delta: { content: 'Hallo ' } }] }), JSON.stringify({ choices: [{ delta: { content: 'Habibi' } }] }), '[DONE]']);
    }) as typeof fetch;
    const text = await createGroq(fn).chat({
      apiKey: 'gsk_test',
      model: 'openai/gpt-oss-120b',
      system: 'S',
      messages: [{ role: 'user', content: 'Hi' }],
      baseUrl: 'https://falsch.example/v1' // wird bei Groq ignoriert
    });
    expect(text).toBe('Hallo Habibi');
    expect(calls[0].url).toBe(`${GROQ_BASE_URL}/chat/completions`);
    expect((calls[0].init!.headers as any).Authorization).toBe('Bearer gsk_test');
    const body = JSON.parse(String(calls[0].init!.body));
    expect(body.reasoning_effort).toBe('low');
    expect(body.model).toBe('openai/gpt-oss-120b');
  });

  it('andere Groq-Modelle ohne Denkaufwand-Feld; Fehlermeldungen heißen „Groq“', async () => {
    let body: any;
    const fn = (async (_u: any, init?: RequestInit) => {
      body = JSON.parse(String(init!.body));
      return new Response('{"error":{"message":"rate limit"}}', { status: 429 });
    }) as typeof fetch;
    const err: any = await createGroq(fn)
      .chat({ apiKey: 'k', model: 'qwen/qwen3.8-27b', system: '', messages: [{ role: 'user', content: 'x' }] })
      .catch((e) => e);
    expect(body).not.toHaveProperty('reasoning_effort');
    expect(err.message).toMatch(/^Groq: .*Kontingent/);
    expect(err.status).toBe(429);
  });

  it('ist registriert; Standard: Ausweichen an, Modell gpt-oss-120b', () => {
    expect(createRegistry().groq.id).toBe('groq');
    expect(DEFAULT_SETTINGS.cloudFallback).toBe(true);
    expect(DEFAULT_SETTINGS.models.groq).toBe('openai/gpt-oss-120b');
    expect(mergeSettings(DEFAULT_SETTINGS, { provider: 'groq' }).provider).toBe('groq');
    expect(mergeSettings(DEFAULT_SETTINGS, { cloudFallback: false }).cloudFallback).toBe(false);
  });
});
