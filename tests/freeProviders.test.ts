// Kostenlose Zusatz-Anbieter: Liste, Registrierung, Schlüsselprüfung und Ausweichkette (ohne echtes Internet)
import { describe, expect, it } from 'vitest';
import { FREE_PROVIDERS, FREE_PROVIDER_IDS, fallbackOrder, freeProvider, privacyNote } from '../src/shared/freeProviders';
import { ALL_PROVIDERS, DEFAULT_SETTINGS, PROVIDER_LABELS, isFreeProvider } from '../src/shared/types';
import { createRegistry } from '../src/main/providers';
import { keyProblem } from '../src/shared/keyformat';
import { checkKeys } from '../src/shared/syscheck';
import { nextBrain } from '../src/main/router';

describe('Anbieterliste', () => {
  it('jede ID einmalig, sichere Adressen, Modell und Hinweis vorhanden', () => {
    expect(new Set(FREE_PROVIDER_IDS).size).toBe(FREE_PROVIDERS.length);
    for (const p of FREE_PROVIDERS) {
      expect(p.baseUrl, p.id).toMatch(/^https:\/\//);
      expect(p.keyUrl, p.id).toMatch(/^https:\/\//);
      expect(p.defaultModel.length, p.id).toBeGreaterThan(0);
      expect(p.note.length, p.id).toBeGreaterThan(0);
      expect(['gemini', 'openai', 'groq', 'ollama']).not.toContain(p.id);
    }
  });
  it('alle Anbieter sind wählbar, beschriftet und haben ein Standard-Modell', () => {
    for (const id of FREE_PROVIDER_IDS) {
      expect(ALL_PROVIDERS).toContain(id);
      expect(isFreeProvider(id)).toBe(true);
      expect(PROVIDER_LABELS[id]).toBe(freeProvider(id)!.label);
      expect(DEFAULT_SETTINGS.models[id]).toBe(freeProvider(id)!.defaultModel);
    }
    expect(isFreeProvider('gemini')).toBe(false);
  });
  it('Datenschutz-Hinweis: China und kleine Anbieter mit Warnung', () => {
    expect(privacyNote(freeProvider('zai')!)).toMatch(/China/);
    expect(privacyNote(freeProvider('gonka')!)).toMatch(/Kleiner/);
    expect(privacyNote(freeProvider('mistral')!)).toMatch(/EU/);
  });
});

describe('Registrierung', () => {
  it('jeder Anbieter schickt an seine eigene Adresse – mit Schlüssel, nie an die OpenAI-Einstellung', async () => {
    const calls: { url: string; auth: string | null }[] = [];
    const fetchFn = (async (url: unknown, init?: RequestInit) => {
      calls.push({ url: String(url), auth: new Headers(init?.headers).get('Authorization') });
      return new Response(JSON.stringify({ data: [{ id: 'm1' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
    const reg = createRegistry(fetchFn);
    for (const p of FREE_PROVIDERS) {
      expect(reg[p.id].id).toBe(p.id);
      await reg[p.id].listModels('test-schluessel', 'https://falsch.example/v1');
      const last = calls.at(-1)!;
      expect(last.url).toBe(`${p.baseUrl}/models`);
      expect(last.auth).toBe('Bearer test-schluessel');
    }
  });
});

describe('Schlüsselprüfung', () => {
  it('„sk-…“-Schlüssel sind bei Zusatz-Anbietern erlaubt', () => {
    expect(keyProblem('openrouter', 'sk-or-v1-' + 'a'.repeat(40))).toBeNull();
    expect(keyProblem('siliconflow', 'sk-' + 'b'.repeat(40))).toBeNull();
    expect(keyProblem('mistral', 'A1b2C3d4' + 'E5f6G7h8I9j0K1l2M3n4O5p6' /* Test-Dummy, kein echter Key */)).toBeNull();
  });
  it('eindeutig fremde Schlüssel (Gemini, Groq) werden weiter erkannt', () => {
    expect(keyProblem('mistral', 'gsk_' + 'c'.repeat(40))).toMatch(/Groq/);
    expect(keyProblem('openrouter', 'AIza' + 'd'.repeat(35))).toMatch(/Gemini/);
  });
  it('Systemcheck meldet Zusatz-Anbieter nur, wenn ein Schlüssel da ist – und „sk-“ dort nicht als Fehler', () => {
    const items = checkKeys({ gemini: null, groq: null, openai: null, openrouter: 'sk-or-v1-' + 'e'.repeat(40) });
    expect(items.find((x) => x.label === 'OpenRouter')?.status).toBe('ok');
    expect(items.find((x) => x.label === 'Mistral AI')).toBeUndefined();
  });
});

describe('Ausweichkette', () => {
  const quota = { status: 429 };
  it('Reihenfolge: EU zuerst, dann bekannte Firmen, kleine Anbieter, China zuletzt', () => {
    expect(fallbackOrder(['zai', 'gonka', 'openrouter', 'mistral'])).toEqual(['mistral', 'openrouter', 'gonka', 'zai']);
    expect(fallbackOrder([])).toEqual([]);
  });
  it('Gemini → Groq → Zusatz-Anbieter → Ollama', () => {
    const base = { mode: 'auto' as const, err: quota, chunksSent: false, geminiReady: true, groqReady: true, online: true, extraReady: ['mistral', 'openrouter'] as const };
    expect(nextBrain({ ...base, extraReady: [...base.extraReady], failed: 'gemini' })).toBe('groq');
    expect(nextBrain({ ...base, extraReady: [...base.extraReady], failed: 'groq', tried: ['gemini'] })).toBe('mistral');
    expect(nextBrain({ ...base, extraReady: [...base.extraReady], failed: 'mistral', tried: ['gemini', 'groq'] })).toBe('openrouter');
    expect(nextBrain({ ...base, extraReady: [...base.extraReady], failed: 'openrouter', tried: ['gemini', 'groq', 'mistral'] })).toBe('ollama');
  });
  it('ohne Internet direkt zu Ollama; ONLINE-Modus ohne Ollama', () => {
    expect(nextBrain({ mode: 'auto', failed: 'gemini', err: { status: 0 }, chunksSent: false, groqReady: true, extraReady: ['mistral'], online: false })).toBe('ollama');
    expect(nextBrain({ mode: 'online', failed: 'mistral', tried: ['gemini', 'groq'], err: quota, chunksSent: false, geminiReady: true, groqReady: true, extraReady: ['mistral'], online: true })).toBeNull();
  });
});
