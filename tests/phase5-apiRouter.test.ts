import { describe, expect, it } from 'vitest';
import {
  ApiRouter,
  MemoryQuotaStore,
  QuotaLedger,
  TASK_PROFILES,
  detectProviderByKey,
  formatQuotaStatus,
  localDateKey,
  nextLocalMidnight,
  providerChainForProfile,
  redactSecrets,
  type Clock,
  type FetchFn,
  type FetchResponseLike,
  type KeySource,
  type ProviderId,
} from '../src/shared/apiRouter';

// ---------------------------------------------------------------------------
// Test-Hilfen
// ---------------------------------------------------------------------------

class FakeClock implements Clock {
  constructor(private current: Date) {}
  now(): Date {
    return new Date(this.current);
  }
  set(date: Date): void {
    this.current = date;
  }
}

function keySource(keys: Partial<Record<ProviderId, string>>): KeySource {
  return {
    getKey: (id) => keys[id] ?? null,
  };
}

const ALL_KEYS: Partial<Record<ProviderId, string>> = {
  groq: 'gsk_DUMMYTESTKEY0001',
  openrouter: 'sk-or-testopenrouterkey',
  gemini: 'AIzaTestGeminiKey',
  cerebras: 'csk-testcerebraskey',
  mistral: 'mistraltestkey123456',
};

function jsonResponse(
  status: number,
  body: unknown,
): FetchResponseLike {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

function successBody(content: string) {
  return { choices: [{ message: { role: 'assistant', content } }] };
}

interface RecordedCall {
  url: string;
  body: { model?: string };
  authorization: string | undefined;
}

/**
 * Fake-Fetch: ordnet URL-Teile (Provider) einer Antwort-Warteschlange zu.
 * 'hang' = antwortet nie (für Timeout-Tests), Error = Netzwerkfehler.
 */
function fakeFetch(
  plan: Partial<
    Record<string, (FetchResponseLike | Error | 'hang')[]>
  >,
  calls: RecordedCall[] = [],
): FetchFn {
  const queues = new Map<string, (FetchResponseLike | Error | 'hang')[]>();
  for (const [k, v] of Object.entries(plan)) queues.set(k, [...(v ?? [])]);
  return (url, init) => {
    let body: { model?: string } = {};
    try {
      body = JSON.parse(init.body);
    } catch {
      body = {};
    }
    calls.push({
      url,
      body,
      authorization: init.headers['Authorization'],
    });
    for (const [needle, queue] of queues) {
      if (url.includes(needle)) {
        const next = queue.shift();
        if (next === 'hang') return new Promise(() => {});
        if (next instanceof Error) return Promise.reject(next);
        if (next) return Promise.resolve(next);
        return Promise.reject(new Error(`Keine Fake-Antwort mehr für ${needle}`));
      }
    }
    return Promise.reject(new Error(`Unerwartete URL: ${url}`));
  };
}

function makeRouter(
  overrides: Partial<ConstructorParameters<typeof ApiRouter>[0]> = {},
) {
  return new ApiRouter({
    keySource: keySource(ALL_KEYS),
    fetchFn: fakeFetch({}),
    clock: new FakeClock(new Date(2026, 11, 8, 12, 0, 0)),
    timeoutMs: 50,
    ...overrides,
  });
}

const MSG = [{ role: 'user' as const, content: 'Hallo Jarvis' }];

// ---------------------------------------------------------------------------
// Key-Erkennung & Redaktion
// ---------------------------------------------------------------------------

describe('detectProviderByKey', () => {
  it('erkennt Groq am gsk_-Präfix', () => {
    expect(detectProviderByKey('gsk_abc123')).toBe('groq');
  });

  it('erkennt OpenRouter am sk-or--Präfix', () => {
    expect(detectProviderByKey('sk-or-v1-abc')).toBe('openrouter');
  });

  it('erkennt Gemini am AIza-Präfix', () => {
    expect(detectProviderByKey('AIzaSyExample')).toBe('gemini');
  });

  it('erkennt Cerebras am csk--Präfix', () => {
    expect(detectProviderByKey('csk-abc123')).toBe('cerebras');
  });

  it('gibt null bei unbekanntem Präfix und bei leerem Key', () => {
    expect(detectProviderByKey('irgendwas123')).toBeNull();
    expect(detectProviderByKey('')).toBeNull();
    expect(detectProviderByKey('   ')).toBeNull();
  });
});

describe('redactSecrets', () => {
  it('entfernt den übergebenen Key aus dem Text', () => {
    const out = redactSecrets('Fehler mit gsk_DUMMYGEHEIM0004 passiert', [
      'gsk_DUMMYGEHEIM0004',
    ]);
    expect(out).not.toContain('gsk_DUMMYGEHEIM0004');
    expect(out).toContain('[KEY ENTFERNT]');
  });

  it('entfernt Bearer-Token und bekannte Key-Formate auch ohne Liste', () => {
    const out = redactSecrets(
      'Authorization: Bearer abc.def und AIzaSyXYZ',
      [],
    );
    expect(out).not.toContain('abc.def');
    expect(out).not.toContain('AIzaSyXYZ');
  });
});

// ---------------------------------------------------------------------------
// Anbieter-Ketten / Profile
// ---------------------------------------------------------------------------

describe('providerChainForProfile', () => {
  it('Planung: OpenRouter zuerst (Nemotron Ultra :free), Ollama zuletzt', () => {
    const chain = providerChainForProfile('planung');
    expect(chain[0].id).toBe('openrouter');
    expect(chain[0].models.planung).toBe('nvidia/nemotron-3-ultra:free');
    expect(chain[chain.length - 1].id).toBe('ollama');
  });

  it('Chat: Groq zuerst, Ollama zuletzt', () => {
    const chain = providerChainForProfile('chat');
    expect(chain[0].id).toBe('groq');
    expect(chain[chain.length - 1].id).toBe('ollama');
  });

  it('Offline: nur Ollama', () => {
    const chain = providerChainForProfile('offline');
    expect(chain.map((c) => c.id)).toEqual(['ollama']);
  });

  it('alle Profile sind definiert und Ollama steht nie in der Mitte', () => {
    for (const profile of Object.values(TASK_PROFILES)) {
      const chain = providerChainForProfile(profile.id);
      const ollamaIndex = chain.findIndex((c) => c.id === 'ollama');
      expect(ollamaIndex).toBe(chain.length - 1);
    }
  });
});

// ---------------------------------------------------------------------------
// Router: Fallback-Verhalten
// ---------------------------------------------------------------------------

describe('ApiRouter.chat – Fallback', () => {
  it('Erfolg beim ersten Anbieter', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [jsonResponse(200, successBody('Hallo!'))],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.provider).toBe('groq');
      expect(result.content).toBe('Hallo!');
      expect(result.attempts).toHaveLength(1);
    }
  });

  it('Fallback bei 429: nächster Anbieter antwortet', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [
          jsonResponse(429, { error: { message: 'rate limit' } }),
        ],
        'api.cerebras.ai': [jsonResponse(200, successBody('Von Cerebras'))],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.provider).toBe('cerebras');
      expect(result.attempts[0].outcome).toBe('http-429');
      expect(result.attempts[1].outcome).toBe('success');
    }
  });

  it('Fallback bei 5xx', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [jsonResponse(503, { error: 'down' })],
        'api.cerebras.ai': [jsonResponse(200, successBody('ok'))],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.attempts[0].outcome).toBe('http-5xx');
  });

  it('Fallback bei Timeout', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': ['hang'],
        'api.cerebras.ai': [jsonResponse(200, successBody('ok'))],
      }),
      timeoutMs: 20,
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.attempts[0].outcome).toBe('timeout');
  });

  it('Fallback bei Netzwerkfehler', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [new Error('ECONNREFUSED')],
        'api.cerebras.ai': [jsonResponse(200, successBody('ok'))],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.attempts[0].outcome).toBe('network');
  });

  it('überspringt Anbieter ohne Key', async () => {
    const router = makeRouter({
      keySource: keySource({ cerebras: 'csk-testcerebraskey' }),
      fetchFn: fakeFetch({
        'api.cerebras.ai': [jsonResponse(200, successBody('ok'))],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.provider).toBe('cerebras');
      expect(result.attempts[0].outcome).toBe('skipped-no-key');
    }
  });

  it('Ollama ist der letzte Fallback, wenn alle Cloud-Anbieter fehlen', async () => {
    const router = makeRouter({
      keySource: keySource({}),
      fetchFn: fakeFetch({
        'localhost:11434': [jsonResponse(200, successBody('Lokal!'))],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.provider).toBe('ollama');
      expect(result.content).toBe('Lokal!');
      const cloudAttempts = result.attempts.slice(0, -1);
      expect(
        cloudAttempts.every((a) => a.outcome === 'skipped-no-key'),
      ).toBe(true);
    }
  });

  it('Offline-Profil nutzt nur Ollama, auch wenn Cloud-Keys da sind', async () => {
    const calls: RecordedCall[] = [];
    const router = makeRouter({
      fetchFn: fakeFetch(
        { 'localhost:11434': [jsonResponse(200, successBody('Lokal!'))] },
        calls,
      ),
    });
    const result = await router.chat({ profile: 'offline', messages: MSG });
    expect(result.ok).toBe(true);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toContain('localhost:11434');
    expect(calls[0].authorization).toBeUndefined();
  });

  it('Planungs-Profil schickt Nemotron Ultra :free an OpenRouter', async () => {
    const calls: RecordedCall[] = [];
    const router = makeRouter({
      fetchFn: fakeFetch(
        { 'openrouter.ai': [jsonResponse(200, successBody('Plan steht'))] },
        calls,
      ),
    });
    const result = await router.chat({ profile: 'planung', messages: MSG });
    expect(result.ok).toBe(true);
    expect(calls[0].body.model).toBe('nvidia/nemotron-3-ultra:free');
    if (result.ok) expect(result.model).toBe('nvidia/nemotron-3-ultra:free');
  });

  it('ehrliche Fehlermeldung, wenn alle Anbieter fehlschlagen', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [jsonResponse(429, { error: 'limit' })],
        'api.cerebras.ai': [jsonResponse(500, { error: 'kaputt' })],
        'generativelanguage.googleapis.com': [
          jsonResponse(429, { error: 'limit' }),
        ],
        'openrouter.ai': [jsonResponse(503, { error: 'down' })],
        'api.mistral.ai': [jsonResponse(500, { error: 'kaputt' })],
        'localhost:11434': [new Error('ECONNREFUSED')],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error).toContain('Alle Anbieter sind fehlgeschlagen');
      expect(result.error).toContain('Groq');
      expect(result.error).toContain('Ollama scheint lokal nicht zu laufen');
      expect(result.attempts).toHaveLength(6);
    }
  });

  it('leere Nachrichtenliste wird ehrlich abgelehnt, ohne Anfrage', async () => {
    const calls: RecordedCall[] = [];
    const router = makeRouter({ fetchFn: fakeFetch({}, calls) });
    const result = await router.chat({ profile: 'chat', messages: [] });
    expect(result.ok).toBe(false);
    expect(calls).toHaveLength(0);
  });
});

// ---------------------------------------------------------------------------
// Router: 401/403 – Key als ungültig markieren
// ---------------------------------------------------------------------------

describe('ApiRouter.chat – ungültiger Key', () => {
  it('401 markiert den Key; der nächste Versuch überspringt den Anbieter', async () => {
    const calls: RecordedCall[] = [];
    const router = makeRouter({
      fetchFn: fakeFetch(
        {
          'api.groq.com': [jsonResponse(401, { error: 'invalid api key' })],
          'api.cerebras.ai': [
            jsonResponse(200, successBody('eins')),
            jsonResponse(200, successBody('zwei')),
          ],
        },
        calls,
      ),
    });

    const first = await router.chat({ profile: 'chat', messages: MSG });
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.attempts[0].outcome).toBe('http-auth');
    expect(router.isKeyMarkedInvalid('groq')).toBe(true);

    const second = await router.chat({ profile: 'chat', messages: MSG });
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.attempts[0].outcome).toBe('skipped-invalid-key');
    }
    // Groq wurde nur einmal wirklich angefragt.
    expect(calls.filter((c) => c.url.includes('groq'))).toHaveLength(1);
  });

  it('resetInvalidKey erlaubt den Anbieter wieder', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [
          jsonResponse(403, { error: 'forbidden' }),
          jsonResponse(200, successBody('wieder da')),
        ],
        'api.cerebras.ai': [jsonResponse(200, successBody('eins'))],
      }),
    });
    await router.chat({ profile: 'chat', messages: MSG });
    expect(router.isKeyMarkedInvalid('groq')).toBe(true);
    router.resetInvalidKey('groq');
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.provider).toBe('groq');
  });
});

// ---------------------------------------------------------------------------
// Quota-Ledger
// ---------------------------------------------------------------------------

describe('QuotaLedger', () => {
  it('zählt Anfragen pro Anbieter und Tag', async () => {
    const clock = new FakeClock(new Date(2026, 11, 8, 9, 0, 0));
    const ledger = new QuotaLedger(new MemoryQuotaStore(), clock);
    await ledger.record('groq');
    await ledger.record('groq');
    await ledger.record('gemini');
    expect(await ledger.countToday('groq')).toBe(2);
    expect(await ledger.countToday('gemini')).toBe(1);
    expect(await ledger.countToday('mistral')).toBe(0);
  });

  it('Tageswechsel setzt den Zähler zurück', async () => {
    const clock = new FakeClock(new Date(2026, 11, 8, 23, 59, 0));
    const ledger = new QuotaLedger(new MemoryQuotaStore(), clock);
    await ledger.record('groq');
    expect(await ledger.countToday('groq')).toBe(1);
    clock.set(new Date(2026, 11, 9, 0, 1, 0));
    expect(await ledger.countToday('groq')).toBe(0);
    const snapshot = await ledger.snapshot();
    expect(snapshot.days['2026-12-08']?.groq).toBe(1);
  });

  it('lädt und speichert über das Speicher-Interface', async () => {
    const store = new MemoryQuotaStore();
    const clock = new FakeClock(new Date(2026, 11, 8, 9, 0, 0));
    const first = new QuotaLedger(store, clock);
    await first.record('openrouter');
    await first.record('openrouter');
    const second = new QuotaLedger(store, clock);
    expect(await second.countToday('openrouter')).toBe(2);
  });

  it('Status zeigt verbraucht/Limit und Reset um Mitternacht Ortszeit', async () => {
    const clock = new FakeClock(new Date(2026, 11, 8, 15, 30, 0));
    const ledger = new QuotaLedger(new MemoryQuotaStore(), clock);
    await ledger.record('groq');
    const status = await ledger.status();
    const groq = status.find((s) => s.provider === 'groq');
    expect(groq).toBeDefined();
    expect(groq?.usedToday).toBe(1);
    expect(groq?.dailyLimit).toBe(1000);
    expect(groq?.remaining).toBe(999);
    expect(new Date(groq?.resetsAt ?? '').getTime()).toBe(
      nextLocalMidnight(clock.now()).getTime(),
    );
    const line = formatQuotaStatus(groq!);
    expect(line).toContain('1/1000');
    expect(line).toContain('Mitternacht Ortszeit');
  });

  it('localDateKey nutzt das lokale Datum', () => {
    expect(localDateKey(new Date(2026, 0, 5, 23, 0, 0))).toBe('2026-01-05');
  });
});

describe('ApiRouter.chat – Quota', () => {
  it('erreichtes Tageslimit überspringt den Anbieter', async () => {
    const router = makeRouter({
      dailyLimitOverrides: { groq: 1 },
      fetchFn: fakeFetch({
        'api.groq.com': [jsonResponse(200, successBody('eins'))],
        'api.cerebras.ai': [jsonResponse(200, successBody('zwei'))],
      }),
    });
    const first = await router.chat({ profile: 'chat', messages: MSG });
    expect(first.ok).toBe(true);
    const second = await router.chat({ profile: 'chat', messages: MSG });
    expect(second.ok).toBe(true);
    if (second.ok) {
      expect(second.attempts[0].outcome).toBe('skipped-quota');
      expect(second.provider).toBe('cerebras');
    }
  });

  it('Tageswechsel im Router macht den Anbieter wieder verfügbar', async () => {
    const clock = new FakeClock(new Date(2026, 11, 8, 23, 0, 0));
    const router = makeRouter({
      clock,
      dailyLimitOverrides: { groq: 1 },
      fetchFn: fakeFetch({
        'api.groq.com': [
          jsonResponse(200, successBody('eins')),
          jsonResponse(200, successBody('neuer Tag')),
        ],
        'api.cerebras.ai': [jsonResponse(200, successBody('zwei'))],
      }),
    });
    await router.chat({ profile: 'chat', messages: MSG });
    clock.set(new Date(2026, 11, 9, 0, 5, 0));
    const result = await router.chat({ profile: 'chat', messages: MSG });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.provider).toBe('groq');
  });

  it('fehlgeschlagene Versuche zählen ehrlich im Ledger mit', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [jsonResponse(429, { error: 'limit' })],
        'api.cerebras.ai': [jsonResponse(200, successBody('ok'))],
      }),
    });
    await router.chat({ profile: 'chat', messages: MSG });
    expect(await router.ledger.countToday('groq')).toBe(1);
    expect(await router.ledger.countToday('cerebras')).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Keine Keys in Ausgaben
// ---------------------------------------------------------------------------

describe('Key-Sicherheit', () => {
  it('keine Keys in Fehlermeldungen, selbst wenn der Anbieter sie zurückschickt', async () => {
    const secret = ALL_KEYS.groq as string;
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [
          jsonResponse(401, {
            error: { message: `Key ${secret} ist ungültig` },
          }),
        ],
        'api.cerebras.ai': [jsonResponse(500, { error: 'kaputt' })],
        'generativelanguage.googleapis.com': [
          jsonResponse(500, { error: 'kaputt' }),
        ],
        'openrouter.ai': [jsonResponse(500, { error: 'kaputt' })],
        'api.mistral.ai': [jsonResponse(500, { error: 'kaputt' })],
        'localhost:11434': [new Error('ECONNREFUSED')],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(secret);
    for (const key of Object.values(ALL_KEYS)) {
      expect(serialized).not.toContain(key as string);
    }
    if (!result.ok) {
      expect(result.error).toContain('[KEY ENTFERNT]');
    }
  });

  it('getStatus zeigt nur hasKey, niemals den Key', async () => {
    const router = makeRouter();
    const status = await router.getStatus();
    const groq = status.find((s) => s.provider === 'groq');
    expect(groq?.hasKey).toBe(true);
    const serialized = JSON.stringify(status);
    for (const key of Object.values(ALL_KEYS)) {
      expect(serialized).not.toContain(key as string);
    }
  });

  it('Erfolg-Ergebnis enthält keine Keys', async () => {
    const router = makeRouter({
      fetchFn: fakeFetch({
        'api.groq.com': [jsonResponse(200, successBody('Hallo!'))],
      }),
    });
    const result = await router.chat({ profile: 'chat', messages: MSG });
    const serialized = JSON.stringify(result);
    for (const key of Object.values(ALL_KEYS)) {
      expect(serialized).not.toContain(key as string);
    }
  });
});
