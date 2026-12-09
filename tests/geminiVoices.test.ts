import { describe, expect, it } from 'vitest';
import { extractAudioBase64, GEMINI_VOICES, isGeminiVoice, pcmToWav } from '../src/shared/geminiVoices';
import { geminiVoiceInfos, voiceCandidates, type VoiceInfo } from '../src/shared/voices';
import { parseSelfCommand } from '../src/shared/selfCommands';

const S = { speechRate: 1, piperLengthScale: 1.15, voiceVolume: 1 };

describe('Gemini-Stimmen: Grundlagen', () => {
  it('kennt 30 Stimmen, nur bekannte Namen sind erlaubt', () => {
    expect(GEMINI_VOICES).toHaveLength(30);
    expect(new Set(GEMINI_VOICES.map((v) => v.name)).size).toBe(30);
    expect(isGeminiVoice('Charon')).toBe(true);
    expect(isGeminiVoice('..\\x')).toBe(false);
    expect(isGeminiVoice('charon')).toBe(false);
  });
  it('verpackt rohe Tondaten als WAV (24 kHz, mono, 16 Bit)', () => {
    const wav = pcmToWav(new Uint8Array([1, 2, 3, 4]), 24000);
    const txt = (a: number, b: number) => String.fromCharCode(...wav.slice(a, b));
    expect(txt(0, 4)).toBe('RIFF');
    expect(txt(8, 12)).toBe('WAVE');
    const v = new DataView(wav.buffer);
    expect(v.getUint32(24, true)).toBe(24000);
    expect(v.getUint16(22, true)).toBe(1);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(4);
    expect(wav.length).toBe(48);
  });
  it('findet die Tondaten in der Antwort', () => {
    expect(extractAudioBase64({ steps: [{ type: 'user_input' }, { type: 'model_output', content: [{ type: 'text', text: 'x' }, { type: 'audio', data: 'QUJD' }] }] })).toBe('QUJD');
    expect(extractAudioBase64({ output_audio: { data: 'WFla' } })).toBe('WFla');
    expect(extractAudioBase64({ steps: [] })).toBeNull();
    expect(extractAudioBase64(null)).toBeNull();
  });
});

describe('Gemini-Stimmen: Auswahl und Ersatz', () => {
  const gem = geminiVoiceInfos(GEMINI_VOICES);
  const thorsten: VoiceInfo = { id: 'piper:de_DE-thorsten-high', engine: 'piper', name: 'Thorsten', lang: 'de', gender: 'm', piperLang: 'de_DE-thorsten-high' };
  const karlsson: VoiceInfo = { id: 'piper:de_DE-karlsson-low', engine: 'piper', name: 'Karlsson', lang: 'de', gender: 'm', piperLang: 'de_DE-karlsson-low' };
  const pavel: VoiceInfo = { id: 'windows:Microsoft Pavel', engine: 'windows', name: 'Pavel', lang: 'ru', gender: 'm', windowsName: 'Microsoft Pavel' };
  const all = [karlsson, thorsten, pavel, ...gem];

  it('jede Gemini-Stimme gibt es in allen 5 Sprachen', () => {
    expect(gem).toHaveLength(150);
    expect(gem.filter((v) => v.id === 'gemini:Charon').map((v) => v.lang)).toEqual(['de', 'en', 'ru', 'fa', 'tg']);
  });
  it('gewählte Gemini-Stimme zuerst, dann die bisherige Stimme als Ersatz, Gemini nie als Rückfall', () => {
    const prefs = { perLang: { de: 'gemini:Charon', ru: 'gemini:Charon', tg: 'gemini:Charon' }, defaultVoice: 'gemini:Charon', fallback: 'piper-windows' as const, backup: { de: 'piper:de_DE-thorsten-high' } };
    const de = voiceCandidates('de', prefs, all);
    expect(de.map((v) => v.id)).toEqual(['gemini:Charon', 'piper:de_DE-thorsten-high', 'piper:de_DE-karlsson-low']);
    expect(de[0].lang).toBe('de');
    const ru = voiceCandidates('ru', prefs, all);
    expect(ru[0]).toMatchObject({ id: 'gemini:Charon', lang: 'ru' });
    expect(ru.map((v) => v.engine)).toEqual(['gemini', 'windows']);
    // Tadschikisch: jetzt mit eigener (Gemini-)Stimme statt russischer Ersatzstimme
    expect(voiceCandidates('tg', prefs, all)[0]).toMatchObject({ id: 'gemini:Charon', lang: 'tg' });
  });
});

describe('Gemini-Stimmen: Sprachbefehl', () => {
  it('wählt eine Stimme per Name', () => {
    expect(parseSelfCommand('Jarvis, nimm die Stimme Orus', S)).toEqual({ kind: 'voiceNamed', name: 'Orus' });
    expect(parseSelfCommand('Sprich als Kore.', S)).toEqual({ kind: 'voiceNamed', name: 'Kore' });
    expect(parseSelfCommand('Wechsle zu Sulafat', S)).toEqual({ kind: 'voiceNamed', name: 'Sulafat' });
    expect(parseSelfCommand('Stimme Thorsten', S)).toEqual({ kind: 'voiceNamed', name: 'Thorsten' });
  });
  it('bisherige Befehle bleiben', () => {
    expect(parseSelfCommand('Andere Stimme', S)).toEqual({ kind: 'voiceNext', gender: undefined });
    expect(parseSelfCommand('Stimme wechseln', S)?.kind).toBe('voiceNext');
    expect(parseSelfCommand('Frauenstimme', S)).toEqual({ kind: 'voiceNext', gender: 'w' });
    expect(parseSelfCommand('Sprich Deutsch', S)?.kind).not.toBe('voiceNamed');
    expect(parseSelfCommand('Nimm Milch mit', S)).toBeNull();
  });
});

import { blockedUntil, pickTtsModel, retryAfterMs } from '../src/shared/geminiVoices';
describe('Gemini-Stimmen: Tageskontingent', () => {
  const msg = 'Rate limit exceeded for model gemini-3.8-flash-tts (limit: 10 requests per day on Free Tier). Please retry in 10h50m55s or upgrade';
  it('liest die Wartezeit aus Googles Meldung', () => {
    expect(retryAfterMs(msg)).toBe((10 * 3600 + 50 * 60 + 55) * 1000);
    expect(retryAfterMs('Please retry in 41.5s')).toBe(41500);
    expect(retryAfterMs('irgendein Fehler')).toBeNull();
    expect(blockedUntil(msg, 0)).toBe((10 * 3600 + 50 * 60 + 55) * 1000 + 5000);
    expect(blockedUntil('429 zu viele Anfragen', 0)).toBe(65000);
  });
  it('nimmt das nächste freie Modell, Tadschikisch nur das große', () => {
    const now = 1000;
    expect(pickTtsModel({}, 'Hallo', now)).toBe('gemini-3.8-flash-tts');
    expect(pickTtsModel({ 'gemini-3.8-flash-tts': 5000 }, 'Hallo', now)).toBe('gemini-3.8-flash-lite-tts');
    expect(pickTtsModel({ 'gemini-3.8-flash-tts': 5000 }, 'Ман Ҷарвис ҳастам', now)).toBeNull();
    expect(pickTtsModel({ 'gemini-3.8-flash-tts': 500 }, 'Ман Ҷарвис ҳастам', now)).toBe('gemini-3.8-flash-tts');
    const all = { 'gemini-3.8-flash-tts': 9e9, 'gemini-3.8-flash-lite-tts': 9e9, 'gemini-3.1-flash-tts-preview': 9e9, 'gemini-2.5-flash-preview-tts': 9e9 };
    expect(pickTtsModel(all, 'Hallo', now)).toBeNull();
  });
});

describe('0.65: Gesprächston per Stimme', () => {
  it('professionell, locker, Butler, normal', () => {
    expect(parseSelfCommand('Sprich professioneller', S)).toMatchObject({ kind: 'patch', patch: { talkStyle: 'professionell', butlerStyle: false } });
    expect(parseSelfCommand('Jarvis, sei etwas lockerer.', S)).toMatchObject({ kind: 'patch', patch: { talkStyle: 'locker' } });
    expect(parseSelfCommand('Butler-Stil', S)).toMatchObject({ kind: 'patch', patch: { butlerStyle: true } });
    expect(parseSelfCommand('Sprich wieder normal', S)).toMatchObject({ kind: 'patch', patch: { talkStyle: 'normal', butlerStyle: false } });
    expect(parseSelfCommand('Sprich lauter', S)?.kind).not.toBe('voiceNamed');
  });
});

describe('0.65: Rüstungs-Hologramm per Stimme', () => {
  it('Rüstung an/aus', () => {
    expect(parseSelfCommand('Zeig die Rüstung', S)).toMatchObject({ kind: 'patch', patch: { desktopAvatar: 'ruestung' } });
    expect(parseSelfCommand('Jarvis, zieh deine Rüstung an', S)).toMatchObject({ kind: 'patch', patch: { desktopAvatar: 'ruestung' } });
    expect(parseSelfCommand('Rüstung aus', S)).toMatchObject({ kind: 'patch', patch: { desktopAvatar: 'gesicht' } });
    expect(parseSelfCommand('Zeig das Gesicht', S)).toMatchObject({ kind: 'patch', patch: { desktopAvatar: 'gesicht' } });
  });
});
