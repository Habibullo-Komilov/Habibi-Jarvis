import { describe, expect, it } from 'vitest';
import {
  evaluateLocalStatus,
  isLocalProvider,
  providerLabel,
  shouldBlockCloud,
} from '../src/shared/localStatus';

describe('evaluateLocalStatus – Lokal-Modus (localOnly)', () => {
  it('localOnly + Ollama läuft → local, grüner 100%-lokal-Chip mit Modell', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: true, localModel: 'qwen3:8b',
      lastProvider: 'groq', localOnly: true, internet: true,
    });
    expect(s.mode).toBe('local');
    expect(s.chipColor).toBe('green');
    expect(s.chipText).toBe('🟢 100% lokal · qwen3:8b');
    expect(s.modelLabel).toBe('qwen3:8b');
    expect(s.honestNote).toContain('keine Cloud-Anfragen');
  });

  it('localOnly + Ollama aus → offline-unavailable, roter Chip, Cloud bleibt gesperrt', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: false, localModel: 'qwen3:8b',
      lastProvider: 'groq', localOnly: true, internet: true,
    });
    expect(s.mode).toBe('offline-unavailable');
    expect(s.chipColor).toBe('red');
    expect(s.chipText).toBe('🔴 Lokal nicht verfügbar');
    expect(s.honestNote).toContain('Cloud bleibt gesperrt');
    expect(s.honestNote).toContain('Ollama starten');
  });

  it('leeres lokales Modell fällt ehrlich auf qwen3:8b zurück', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: true, localModel: '  ',
      lastProvider: '', localOnly: true, internet: false,
    });
    expect(s.modelLabel).toBe('qwen3:8b');
    expect(s.chipText).toContain('qwen3:8b');
  });
});

describe('evaluateLocalStatus – ohne Lokal-Modus', () => {
  it('letzter Anbieter ollama + Ollama läuft → local (Cloud erlaubt, aber ungenutzt)', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: true, localModel: 'qwen3:8b',
      lastProvider: 'ollama', localOnly: false, internet: true,
    });
    expect(s.mode).toBe('local');
    expect(s.chipColor).toBe('green');
    expect(s.honestNote).toContain('nicht genutzt');
  });

  it('letzter Anbieter groq + Internet → cloud, blauer Chip mit Anbieter-Name', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: true, localModel: 'qwen3:8b',
      lastProvider: 'groq', localOnly: false, internet: true,
    });
    expect(s.mode).toBe('cloud');
    expect(s.chipColor).toBe('blue');
    expect(s.chipText).toBe('☁️ Cloud · Groq');
    expect(s.modelLabel).toBe('Groq');
    expect(s.honestNote).toContain('Anbieter');
  });

  it('Cloud-Anbieter ohne Internet + Ollama läuft → ehrlicher Lokal-Fallback', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: true, localModel: 'qwen3:8b',
      lastProvider: 'openrouter', localOnly: false, internet: false,
    });
    expect(s.mode).toBe('local');
    expect(s.honestNote).toContain('Kein Internet');
  });

  it('Cloud-Anbieter ohne Internet und ohne Ollama → offline-unavailable', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: false, localModel: 'qwen3:8b',
      lastProvider: 'gemini', localOnly: false, internet: false,
    });
    expect(s.mode).toBe('offline-unavailable');
    expect(s.chipColor).toBe('red');
  });

  it('ollama war letzter Anbieter, ist jetzt weg + Internet → Cloud-Ausweich ehrlich benannt', () => {
    const s = evaluateLocalStatus({
      ollamaReachable: false, localModel: 'qwen3:8b',
      lastProvider: 'ollama', localOnly: false, internet: true,
    });
    expect(s.mode).toBe('cloud');
    expect(s.honestNote).toContain('nicht erreichbar');
  });

  it('noch keine Antwort (leerer Anbieter): Ollama bereit → local, sonst Cloud/offline', () => {
    const base = { localModel: 'qwen3:8b', lastProvider: '', localOnly: false };
    expect(evaluateLocalStatus({ ...base, ollamaReachable: true, internet: false }).mode).toBe('local');
    expect(evaluateLocalStatus({ ...base, ollamaReachable: false, internet: true }).mode).toBe('cloud');
    expect(evaluateLocalStatus({ ...base, ollamaReachable: false, internet: false }).mode).toBe('offline-unavailable');
  });
});

describe('shouldBlockCloud / Provider-Helfer', () => {
  it('localOnly sperrt Cloud-Anbieter, erlaubt ollama/local', () => {
    expect(shouldBlockCloud(true, 'groq')).toBe(true);
    expect(shouldBlockCloud(true, 'openrouter')).toBe(true);
    expect(shouldBlockCloud(true, 'ollama')).toBe(false);
    expect(shouldBlockCloud(true, 'local')).toBe(false);
    expect(shouldBlockCloud(true, 'Ollama')).toBe(false);
  });

  it('ohne localOnly wird nichts gesperrt; leerer Anbieter wird im Lokal-Modus gesperrt', () => {
    expect(shouldBlockCloud(false, 'groq')).toBe(false);
    expect(shouldBlockCloud(false, 'ollama')).toBe(false);
    expect(shouldBlockCloud(true, '')).toBe(true); // unbekannt → lieber sperren
  });

  it('isLocalProvider / providerLabel kennen die echten Anbieter', () => {
    expect(isLocalProvider('ollama')).toBe(true);
    expect(isLocalProvider('lokal')).toBe(true);
    expect(isLocalProvider('groq')).toBe(false);
    expect(isLocalProvider('')).toBe(false);
    expect(providerLabel('openrouter')).toBe('OpenRouter');
    expect(providerLabel('gemini')).toBe('Gemini');
    expect(providerLabel('')).toBe('Cloud');
    expect(providerLabel('neu-anbieter')).toBe('Neu-anbieter');
  });
});
