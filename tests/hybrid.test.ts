import { describe, expect, it } from 'vitest';
import { decideRoute, fitToContext, planMemory, shouldFallback, type RouteInput } from '../src/main/router';
import { createOllama, normalizeOllamaUrl, readNdjson, sameModel } from '../src/main/providers/ollama';
import { createConnectivity } from '../src/main/connectivity';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS, type OllamaStatus } from '../src/shared/types';

const GB = 1024 ** 3;
const okOllama: OllamaStatus = { reachable: true, model: 'qwen3.5:4b', installed: true, loaded: false, loadedModels: [], sizeBytes: 3.3 * GB };
const downOllama: OllamaStatus = { ...okOllama, reachable: false, installed: false };
const base: RouteInput = { mode: 'auto', online: true, onlineProvider: 'gemini', onlineKey: true, ollama: okOllama };

describe('Gehirn-Auswahl (decideRoute)', () => {
  it('AUTO + Internet + Schlüssel → Gemini', () => {
    expect(decideRoute(base)).toEqual({ brain: 'gemini' });
  });

  it('AUTO ohne Internet → automatisch Ollama mit Hinweis', () => {
    const r = decideRoute({ ...base, online: false });
    expect(r.brain).toBe('ollama');
    expect(r.message).toMatch(/Keine Internetverbindung.*offline/);
  });

  it('AUTO ohne Gemini-Schlüssel → Ollama', () => {
    expect(decideRoute({ ...base, onlineKey: false }).brain).toBe('ollama');
  });

  it('AUTO ohne Internet und ohne Ollama → verständliche Meldung', () => {
    const r = decideRoute({ ...base, online: false, ollama: downOllama });
    expect(r.brain).toBeNull();
    expect(r.message).toMatch(/Keine Internetverbindung/);
    expect(r.message).toMatch(/Ollama starten/);
  });

  it('OFFLINE nutzt nie das Internet, auch wenn es da ist', () => {
    expect(decideRoute({ ...base, mode: 'offline' }).brain).toBe('ollama');
  });

  it('OFFLINE mit fehlendem Modell nennt den pull-Befehl', () => {
    const r = decideRoute({ ...base, mode: 'offline', ollama: { ...okOllama, installed: false } });
    expect(r.brain).toBeNull();
    expect(r.message).toContain('ollama pull qwen3.5:4b');
  });

  it('ONLINE ohne Internet wechselt NICHT heimlich, sondern erklärt', () => {
    const r = decideRoute({ ...base, mode: 'online', online: false });
    expect(r.brain).toBeNull();
    expect(r.message).toMatch(/AUTO oder OFFLINE/);
  });
});

describe('Fallback nach Fehler (shouldFallback)', () => {
  it('Netzwerkfehler im AUTO-Modus → wechseln', () => {
    expect(shouldFallback('auto', { status: 0 }, false)).toBe(true);
    expect(shouldFallback('auto', { status: 503 }, false)).toBe(true);
    expect(shouldFallback('auto', { status: 429 }, false)).toBe(true);
  });
  it('kein Wechsel bei Abbruch, Schlüsselfehler, ONLINE-Modus oder angefangener Antwort', () => {
    expect(shouldFallback('auto', { status: 0, detail: 'abort' }, false)).toBe(false);
    expect(shouldFallback('auto', { status: 401 }, false)).toBe(false);
    expect(shouldFallback('online', { status: 0 }, false)).toBe(false);
    expect(shouldFallback('auto', { status: 0 }, true)).toBe(false);
  });
});

describe('Gemeinsamer Kontext für das lokale Modell (fitToContext)', () => {
  it('behält die neuesten Nachrichten, wenn das Fenster zu klein ist', () => {
    const msgs = Array.from({ length: 50 }, (_, i) => ({ role: 'user', content: `${i}:` + 'x'.repeat(400) }));
    const out = fitToContext(msgs, 2048);
    expect(out.length).toBeLessThan(50);
    expect(out.at(-1)!.content.startsWith('49:')).toBe(true);
  });
  it('lässt kurze Verläufe unverändert', () => {
    const msgs = [{ content: 'Hallo' }, { content: 'Hi' }];
    expect(fitToContext(msgs, 4096)).toEqual(msgs);
  });
  it('schickt die letzte Nachricht immer mit, auch wenn sie riesig ist', () => {
    expect(fitToContext([{ content: 'y'.repeat(100_000) }], 2048)).toHaveLength(1);
  });
});

describe('RAM-Schutz (planMemory)', () => {
  it('entlädt andere Modelle, damit nie zwei große gleichzeitig im RAM liegen', () => {
    const p = planMemory({ ...okOllama, loadedModels: ['qwen3.5:9b', 'qwen3.5:4b'], loaded: true }, 8 * GB, sameModel);
    expect(p.unload).toEqual(['qwen3.5:9b']);
    expect(p.warning).toBeUndefined();
  });
  it('warnt bei knappem freiem Speicher', () => {
    const p = planMemory(okOllama, 1 * GB, sameModel);
    expect(p.warning).toMatch(/Wenig freier Arbeitsspeicher \(1,0 GB frei/);
  });
  it('keine Warnung, wenn das Modell schon geladen ist', () => {
    expect(planMemory({ ...okOllama, loaded: true, loadedModels: ['qwen3.5:4b'] }, 0.5 * GB, sameModel).warning).toBeUndefined();
  });
});

function ndjson(lines: object[], status = 200) {
  const enc = new TextEncoder();
  const all = lines.map((l) => JSON.stringify(l) + '\n').join('');
  return new Response(
    new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < all.length; i += 5) c.enqueue(enc.encode(all.slice(i, i + 5)));
        c.close();
      }
    }),
    { status }
  );
}

describe('Ollama-Client', () => {
  it('normalisiert Adressen (auch …/v1 aus der OpenAI-Einstellung)', () => {
    expect(normalizeOllamaUrl('http://localhost:11434/v1/')).toBe('http://localhost:11434');
    expect(sameModel('llama3', 'llama3:latest')).toBe(true);
  });

  it('liest zerstückeltes NDJSON', async () => {
    const out: any[] = [];
    for await (const j of readNdjson(ndjson([{ a: 1 }, { b: 2 }]).body!)) out.push(j);
    expect(out).toEqual([{ a: 1 }, { b: 2 }]);
  });

  it('streamt, setzt num_ctx/keep_alive und schaltet Denken aus', async () => {
    const calls: { url: string; body: any }[] = [];
    const fn = (async (url: any, init?: RequestInit) => {
      calls.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return ndjson([{ message: { content: 'Hallo ' } }, { message: { content: 'Habibi' } }, { done: true }]);
    }) as typeof fetch;
    const chunks: string[] = [];
    const text = await createOllama(fn).chat({
      baseUrl: 'http://localhost:11434',
      model: 'qwen3.5:4b',
      system: 'S',
      messages: [{ role: 'user', content: 'Hi' }],
      numCtx: 4096,
      keepAliveMin: 5,
      onChunk: (t) => chunks.push(t)
    });
    expect(text).toBe('Hallo Habibi');
    expect(chunks).toEqual(['Hallo ', 'Habibi']);
    expect(calls[0].url).toBe('http://localhost:11434/api/chat');
    expect(calls[0].body).toMatchObject({ think: false, keep_alive: '5m', options: { num_ctx: 4096 } });
    expect(calls[0].body.messages[0]).toEqual({ role: 'system', content: 'S' });
  });

  it('meldet verständlich, wenn Ollama nicht läuft', async () => {
    const fn = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    const c = createOllama(fn);
    await expect(
      c.chat({ baseUrl: '', model: 'm', system: '', messages: [], numCtx: 2048, keepAliveMin: 1 })
    ).rejects.toThrow(/nicht erreichbar.*Ollama starten/);
    expect((await c.status('', 'm')).reachable).toBe(false);
  });

  it('meldet fehlendes Modell mit pull-Befehl', async () => {
    const fn = (async () => new Response('{"error":"model \\"x\\" not found, try pulling it first"}', { status: 404 })) as typeof fetch;
    await expect(
      createOllama(fn).chat({ baseUrl: '', model: 'x', system: '', messages: [], numCtx: 2048, keepAliveMin: 1 })
    ).rejects.toThrow(/ollama pull x/);
  });

  it('Status: installiert, geladen und Größe', async () => {
    const fn = (async (url: any) =>
      String(url).endsWith('/api/tags')
        ? Response.json({ models: [{ name: 'qwen3.5:4b', size: 3_300_000_000 }] })
        : Response.json({ models: [{ name: 'qwen3.5:4b' }] })) as typeof fetch;
    expect(await createOllama(fn).status('http://localhost:11434', 'qwen3.5:4b')).toEqual({
      reachable: true,
      model: 'qwen3.5:4b',
      installed: true,
      loaded: true,
      loadedModels: ['qwen3.5:4b'],
      sizeBytes: 3_300_000_000
    });
  });
});

describe('Internetprüfung', () => {
  it('offline, wenn Windows kein Netzwerk meldet – ohne Anfrage', async () => {
    let n = 0;
    const c = createConnectivity((async () => (n++, new Response())) as typeof fetch, () => false);
    expect(await c.isOnline()).toBe(false);
    expect(n).toBe(0);
  });
  it('online bei beliebiger HTTP-Antwort, offline bei Fehler, mit Zwischenspeicher', async () => {
    let fail = false,
      n = 0;
    const c = createConnectivity((async () => {
      n++;
      if (fail) throw new Error('x');
      return new Response(null, { status: 404 });
    }) as typeof fetch);
    expect(await c.isOnline()).toBe(true);
    fail = true;
    expect(await c.isOnline()).toBe(true); // zwischengespeichert
    expect(n).toBe(1);
    expect(await c.isOnline(true)).toBe(false);
  });
});

describe('Einstellungen', () => {
  it('Standard ist AUTO mit qwen3.5:4b und 4096er Kontext', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ aiMode: 'auto', ollamaModel: 'qwen3.5:4b', ollamaNumCtx: 4096 });
  });
  it('korrigiert ungültige Werte', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { aiMode: 'quatsch' as any, ollamaNumCtx: 999_999, ollamaKeepAliveMin: -3 });
    expect(s.aiMode).toBe('auto');
    expect(s.ollamaNumCtx).toBe(16384);
    expect(s.ollamaKeepAliveMin).toBe(0);
  });
});
