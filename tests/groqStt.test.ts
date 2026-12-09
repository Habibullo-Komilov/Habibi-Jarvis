import { describe, expect, it } from 'vitest';
import { GROQ_STT_URL, groqSttForm, groqTranscribe } from '../src/main/groqStt';

describe('Groq-Spracherkennung (Teil 3b)', () => {
  it('baut die Anfrage mit Modell und fester Sprache', () => {
    const f = groqSttForm(new Uint8Array(100), 'de-DE');
    expect(f.get('model')).toBe('whisper-large-v3');
    expect(f.get('language')).toBe('de');
    expect(f.get('file')).toBeInstanceOf(Blob);
    expect(groqSttForm(new Uint8Array(1), '').get('language')).toBeNull();
  });
  it('liefert gesäuberten Text und meldet die Grenze', async () => {
    const ok = (async (url: string) => {
      expect(url).toBe(GROQ_STT_URL);
      return new Response(JSON.stringify({ text: 'Öffne Word. Danke fürs Zuschauen.' }), { status: 200 });
    }) as unknown as typeof fetch;
    expect(await groqTranscribe('k', new Uint8Array(10), 'de', 1000, ok)).toBe('Öffne Word.');
    const limit = (async () => new Response('{}', { status: 429 })) as unknown as typeof fetch;
    await expect(groqTranscribe('k', new Uint8Array(10), 'de', 1000, limit)).rejects.toMatchObject({ status: 429 });
  });
});
