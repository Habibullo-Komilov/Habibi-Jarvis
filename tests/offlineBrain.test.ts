import { describe, expect, it } from 'vitest';
import { MODEL_PROFILES, checkOllama, checkRam, chooseStt, compareStt, offlineModelForProfile, piperVoiceStatus, wordErrorRate, type FetchFn } from '../src/shared/offlineBrain';

describe('offlineBrain', () => {
  it('RAM-Wächter: genug RAM → ok mit vollem Kontext', () => {
    const r = checkRam(MODEL_PROFILES[0]!, 12);
    expect(r.ok).toBe(true);
    expect(r.recommendedContext).toBe(8192);
  });
  it('RAM-Wächter: knapp → halber Kontext, zu wenig → ehrlich nein mit Fallback', () => {
    expect(checkRam(MODEL_PROFILES[0]!, 6).recommendedContext).toBe(4096);
    const r = checkRam(MODEL_PROFILES[0]!, 3);
    expect(r.ok).toBe(false);
    expect(r.fallbackModel).toBe('qwen3:4b');
    expect(r.message).toContain('Nicht genug');
  });
  it('Ollama-Check: fehlendes Modell → Download-Vorschlag, kein Fake', async () => {
    const fetchFn: FetchFn = async () => ({ ok: true, status: 200, json: async () => ({ models: [{ name: 'qwen3:8b' }] }), text: async () => '' });
    const s = await checkOllama(fetchFn);
    expect(s.reachable).toBe(true);
    expect(s.missing).toContain('gemma3:4b');
    expect(s.downloadHints).toContain('ollama pull gemma3:4b');
  });
  it('Ollama nicht erreichbar → ehrliche Meldung', async () => {
    const fetchFn: FetchFn = async () => { throw new Error('refused'); };
    const s = await checkOllama(fetchFn);
    expect(s.reachable).toBe(false);
    expect(s.message).toContain('nicht erreichbar');
  });
  it('Router-Zuordnung offline → qwen3:8b, Vision → gemma3:4b', () => {
    expect(offlineModelForProfile('offline')).toBe('qwen3:8b');
    expect(offlineModelForProfile('vision')).toBe('gemma3:4b');
  });
  it('WER: perfekt 0, ein Wort falsch von vier = 0.25', () => {
    expect(wordErrorRate('der patient braucht ruhe', 'der patient braucht ruhe')).toBe(0);
    expect(wordErrorRate('der patient braucht ruhe', 'der patient braucht wasser')).toBeCloseTo(0.25);
    expect(wordErrorRate('', '')).toBe(0);
  });
  it('A/B: lokales whisper gewinnt bei kleinerem WER', () => {
    const r = compareStt('der patient braucht ruhe', 'der patient braucht ruhe', 'der patient braucht wasser');
    expect(r.winner).toBe('whisper-lokal');
    expect(r.localWer).toBe(0);
  });
  it('STT-Wahl: lokal Standard, ohne Modell ehrlicher Groq-Hinweis', () => {
    expect(chooseStt(true, true).source).toBe('whisper-lokal');
    const g = chooseStt(false, true);
    expect(g.source).toBe('groq');
    expect(g.message).toContain('fehlt');
    expect(chooseStt(false, false).message).toContain('nicht verfügbar');
  });
  it('Piper: Standardstimme fehlt → Download-Hinweis mit Freigabe', () => {
    const s = piperVoiceStatus('de_DE-thorsten-high', []);
    expect(s.ready).toBe(false);
    expect(s.message).toContain('Freigabe');
    expect(piperVoiceStatus('de_DE-thorsten-high', ['de_DE-thorsten-high']).ready).toBe(true);
  });
});
