import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { catalogEntry, isPiperDownloadUrl, PIPER_CATALOG, PIPER_ID_RE, sampleUrl, voiceFileUrl } from '../src/shared/piperCatalog';
import { installedPiperVoices, resolvePiperVoice } from '../src/main/piper';
import { piperVoiceInfo } from '../src/shared/voices';

describe('0.42: weitere echte Stimmen', () => {
  it('Katalog ist sauber (Kennung, Pfad, Prüfsumme)', () => {
    for (const v of PIPER_CATALOG) {
      expect(v.id, v.id).toMatch(PIPER_ID_RE);
      expect(v.path.endsWith(`/${v.id}.onnx`), v.id).toBe(true);
      expect(v.md5).toMatch(/^[0-9a-f]{32}$/);
      expect(v.jsonMd5).toMatch(/^[0-9a-f]{32}$/);
    }
    expect(PIPER_CATALOG.filter((v) => v.id.startsWith('de_')).length).toBeGreaterThanOrEqual(6);
  });
  it('Adressen: offizielle Quelle, sonst nichts', () => {
    const k = catalogEntry('de_DE-kerstin-medium')!;
    expect(sampleUrl(k)).toBe('https://rhasspy.github.io/piper-samples/samples/de/de_DE/kerstin/medium/speaker_0.mp3');
    expect(voiceFileUrl(k)).toBe('https://huggingface.co/rhasspy/piper-voices/resolve/main/de/de_DE/kerstin/medium/de_DE-kerstin-medium.onnx');
    expect(isPiperDownloadUrl(voiceFileUrl(k))).toBe(true);
    expect(isPiperDownloadUrl('https://example.com/x.onnx')).toBe(false);
    expect(catalogEntry('..\\..\\windows')).toBeNull();
  });
  it('Jarvis spricht mit genau der gewählten, installierten Stimme', () => {
    const files = ['de_DE-thorsten-high.onnx', 'de_DE-thorsten-high.onnx.json', 'de_DE-kerstin-medium.onnx', 'de_DE-kerstin-medium.onnx.json', 'de_DE-ramona-low.onnx'];
    const p = { root: 'r', python: 'p', voices: 'v', worker: 'w' };
    const exists = (f: string) => files.includes(path.basename(f));
    const inst = installedPiperVoices(p, exists, () => files);
    expect(inst).toContain('de_DE-kerstin-medium');
    expect(inst).not.toContain('de_DE-ramona-low'); // .json fehlt → nicht vollständig
    expect(resolvePiperVoice('de', inst)).toBe('de_DE-thorsten-high');
    expect(resolvePiperVoice('de_DE-kerstin-medium', inst)).toBe('de_DE-kerstin-medium');
    expect(resolvePiperVoice('de_DE-ramona-low', inst)).toBeNull();
    expect(resolvePiperVoice('../../x', inst)).toBeNull();
    expect(piperVoiceInfo('de_DE-kerstin-medium')?.piperLang).toBe('de_DE-kerstin-medium');
  });
});
