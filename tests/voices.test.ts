// Phase V1 (0.32.0): Stimmen je Sprache, Rückfall, Lautstärke, Übernahme der alten Einstellungen
import { beforeEach, describe, expect, it } from 'vitest';
import { migrateVoicePrefs, piperVoiceInfo, voiceCandidates, windowsVoiceInfo, type VoiceInfo, type VoicePrefs } from '../src/shared/voices';
import { Speaker, type PiperBackend } from '../src/renderer/lib/tts';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';

// genau die Stimmen, die auf dem Laptop des Inhabers gefunden wurden (26.11.2026)
const THORSTEN = piperVoiceInfo('de_DE-thorsten-high')!;
const ALAN = piperVoiceInfo('en_GB-alan-medium')!;
const win = (name: string, lang: string) => windowsVoiceInfo({ name, lang })!;
const HEDDA = win('Microsoft Hedda - German (Germany)', 'de-DE');
const KATJA = win('Microsoft Katja - German (Germany)', 'de-DE');
const STEFAN = win('Microsoft Stefan - German (Germany)', 'de-DE');
const IRINA = win('Microsoft Irina - Russian (Russia)', 'ru-RU');
const PAVEL = win('Microsoft Pavel - Russian (Russia)', 'ru-RU');
const ALL: VoiceInfo[] = [THORSTEN, ALAN, HEDDA, KATJA, STEFAN, IRINA, PAVEL];

describe('V1: Stimmen erkennen (Name, Sprache, Geschlecht)', () => {
  it('Piper', () => {
    expect(THORSTEN).toMatchObject({ id: 'piper:de_DE-thorsten-high', engine: 'piper', name: 'Thorsten', lang: 'de', gender: 'm', piperLang: 'de_DE-thorsten-high' });
    expect(ALAN).toMatchObject({ name: 'Alan', lang: 'en', gender: 'm', note: 'britisch' });
    expect(piperVoiceInfo('ru_RU-irina-medium')).toMatchObject({ lang: 'ru', gender: 'w', piperLang: 'ru_RU-irina-medium' }); // 0.42: Kennung statt Sprache – nutzbar, sobald installiert
    expect(piperVoiceInfo('quatsch')).toBeNull();
  });
  it('Windows: weiblich/männlich', () => {
    expect([HEDDA, KATJA, STEFAN, IRINA, PAVEL].map((v) => `${v.name}:${v.gender}`)).toEqual(['Hedda:w', 'Katja:w', 'Stefan:m', 'Irina:w', 'Pavel:m']);
    expect(windowsVoiceInfo({ name: 'Microsoft Xyz', lang: 'ja-JP' })).toBeNull(); // Sprache nicht unterstützt
    expect(win('Microsoft Unbekannt - German', 'de-DE').gender).toBe('?');
  });
});

describe('V1: welche Stimme spricht welche Sprache', () => {
  const prefs: VoicePrefs = { perLang: { de: THORSTEN.id, en: ALAN.id, ru: PAVEL.id }, defaultVoice: THORSTEN.id, fallback: 'piper-windows' };
  it('gewählte Stimme je Sprache zuerst, danach Rückfall', () => {
    expect(voiceCandidates('de', prefs, ALL).map((v) => v.name)).toEqual(['Thorsten', 'Hedda', 'Katja', 'Stefan']);
    expect(voiceCandidates('en', prefs, ALL).map((v) => v.name)).toEqual(['Alan']);
    expect(voiceCandidates('ru', prefs, ALL).map((v) => v.name)).toEqual(['Pavel', 'Irina']);
  });
  it('Rückfall „erst Windows“: Windows-Stimmen vor Piper', () => {
    expect(voiceCandidates('de', { ...prefs, perLang: {}, fallback: 'windows-piper' }, ALL).map((v) => v.name)).toEqual(['Thorsten', 'Hedda', 'Katja', 'Stefan']);
    expect(voiceCandidates('de', { perLang: {}, defaultVoice: '', fallback: 'windows-piper' }, ALL)[0].name).toBe('Hedda');
  });
  it('kein Rückfall: nur die gewählte Stimme', () => {
    expect(voiceCandidates('de', { ...prefs, fallback: 'off' }, ALL).map((v) => v.name)).toEqual(['Thorsten']);
  });
  it('Standardstimme gilt für ihre Sprache, wenn dort nichts gewählt ist', () => {
    expect(voiceCandidates('de', { perLang: {}, defaultVoice: KATJA.id, fallback: 'piper-windows' }, ALL)[0].name).toBe('Katja');
    // eine deutsche Standardstimme spricht KEIN Russisch
    expect(voiceCandidates('ru', { perLang: {}, defaultVoice: KATJA.id, fallback: 'piper-windows' }, ALL)[0].name).toBe('Irina');
  });
  it('gewählte Stimme verschwunden (deinstalliert) → automatisch die nächste', () => {
    expect(voiceCandidates('de', { ...prefs, perLang: { de: 'windows:Microsoft Weg' } }, ALL)[0].name).toBe('Thorsten');
  });
  it('Tadschikisch ohne eigene Stimme → russische Stimmen; Persisch ohne Stimme → leer (Windows wählt selbst)', () => {
    expect(voiceCandidates('tg', prefs, ALL).map((v) => v.name)).toEqual(['Irina', 'Pavel']);
    expect(voiceCandidates('fa', prefs, ALL)).toEqual([]);
  });
});

describe('V1: bisherige Einstellungen bleiben erhalten', () => {
  it('Piper-Benutzer (Inhaber): Thorsten Deutsch, Alan Englisch, Rückfall Windows', () => {
    expect(migrateVoicePrefs({ ttsEngine: 'piper', voiceName: '', speechLang: 'de-DE' })).toEqual({
      perLang: { de: THORSTEN.id, en: ALAN.id },
      defaultVoice: THORSTEN.id,
      fallback: 'piper-windows'
    });
  });
  it('Windows-Benutzer mit gewählter Stimme', () => {
    expect(migrateVoicePrefs({ ttsEngine: 'windows', voiceName: 'Microsoft Katja - German (Germany)', speechLang: 'de-DE' })).toEqual({
      perLang: { de: KATJA.id },
      defaultVoice: KATJA.id,
      fallback: 'windows-piper'
    });
  });
  it('Einstellungen werden geprüft: falsche IDs und Werte fallen weg, Tempo bleibt', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, {
      voicePerLang: { de: 'piper:de_DE-thorsten-high', ru: 'boese:x', xx: 'piper:y' } as any,
      voiceFallback: 'quatsch' as any,
      voiceVolume: 7,
      piperLengthScale: 0.95,
      speechRate: 0.8
    });
    expect(s.voicePerLang).toEqual({ de: 'piper:de_DE-thorsten-high' });
    expect(s.voiceFallback).toBe('piper-windows');
    expect(s.voiceVolume).toBe(1);
    expect(s.piperLengthScale).toBe(0.95);
    expect(s.speechRate).toBe(0.8);
  });
});

// ---------- Sprachausgabe mit simulierter Piper- und Windows-Stimme ----------
class FakeUtterance {
  text: string;
  lang = '';
  voice: any = null;
  rate = 1;
  volume = 1;
  onend: null | (() => void) = null;
  onerror: null | ((e: any) => void) = null;
  constructor(t: string) {
    this.text = t;
  }
}
let webSpoken: FakeUtterance[] = [];
const winVoices = [HEDDA, KATJA, STEFAN, IRINA, PAVEL].map((v) => ({ name: v.windowsName!, lang: v.lang }));
beforeEach(() => {
  webSpoken = [];
  (globalThis as any).SpeechSynthesisUtterance = FakeUtterance;
  (globalThis as any).speechSynthesis = {
    getVoices: () => winVoices,
    speak: (u: FakeUtterance) => {
      webSpoken.push(u);
      setTimeout(() => u.onend?.(), 1);
    },
    cancel: () => undefined
  };
});
function fakePiper(fail = false) {
  const plays: { text: string; volume?: number }[] = [];
  const backend: PiperBackend = {
    async synth(text) {
      return fail ? null : (new TextEncoder().encode('RIFF' + '-'.repeat(60) + text).buffer as ArrayBuffer);
    },
    play(wav, volume) {
      plays.push({ text: new TextDecoder().decode(wav).slice(64), volume });
      return { done: Promise.resolve(), stop() {} };
    },
    cancel() {}
  };
  return { backend, plays };
}
const wait = () => new Promise((r) => setTimeout(r, 15));
const base = { lang: 'de-DE', voiceName: '', rate: 0.8, engine: 'piper' as const, piperLengthScale: 0.95 };

describe('V1: Sprachausgabe nutzt die Stimme je Sprache', () => {
  const prefs: VoicePrefs = { perLang: { de: THORSTEN.id, ru: PAVEL.id }, defaultVoice: THORSTEN.id, fallback: 'piper-windows' };
  const pick = (lang: string) => voiceCandidates((lang.slice(0, 2) as any) ?? 'de', prefs, ALL);

  it('Deutsch → Thorsten (Piper, Lautstärke 40 %), Russisch → Pavel (Windows, Tempo 0,8, Lautstärke 40 %)', async () => {
    const fp = fakePiper();
    const used: string[] = [];
    const sp = new Speaker(() => undefined, fp.backend);
    sp.onVoiceUsed = (v) => used.push(v ? v.name : 'auto');
    sp.speak('Guten Abend, Alex. Привет, как дела?', { ...base, pick, volume: 0.4 });
    await wait();
    await wait();
    expect(used).toEqual(['Thorsten', 'Pavel']);
    expect(fp.plays).toEqual([{ text: 'Guten Abend, Alex.', volume: 0.4 }]);
    expect(webSpoken[0]).toMatchObject({ text: 'Привет, как дела?', rate: 0.8, volume: 0.4 });
    expect(webSpoken[0].voice.name).toBe('Microsoft Pavel - Russian (Russia)');
  });

  it('Rückfall: Piper fällt aus → Windows-Stimme Hedda spricht', async () => {
    const fp = fakePiper(true);
    const used: string[] = [];
    const notes: string[] = [];
    const sp = new Speaker(() => undefined, fp.backend);
    sp.onVoiceUsed = (v) => used.push(v ? v.name : 'auto');
    sp.onFallback = (r) => notes.push(r);
    sp.speak('Guten Abend, Alex.', { ...base, pick });
    await wait();
    expect(used).toEqual(['Hedda']);
    expect(notes[0]).toMatch(/Thorsten konnte diesen Satz nicht sprechen – Hedda springt ein/);
  });

  it('kein Rückfall eingestellt: Piper fällt aus → nichts, aber Hinweis', async () => {
    const fp = fakePiper(true);
    const notes: string[] = [];
    const sp = new Speaker(() => undefined, fp.backend);
    sp.onFallback = (r) => notes.push(r);
    sp.speak('Guten Abend.', { ...base, pick: (l) => voiceCandidates('de', { ...prefs, fallback: 'off' }, ALL) });
    await wait();
    expect(webSpoken).toHaveLength(0);
    expect(notes[0]).toMatch(/kein Rückfall/);
    expect(sp.speaking).toBe(false); // hängt nicht
  });

  it('Hörprobe einer einzelnen Stimme (Katja) – genau diese Stimme', async () => {
    const sp = new Speaker(() => undefined, fakePiper().backend);
    sp.speak('Guten Abend.', { ...base, pick: () => [KATJA] });
    await wait();
    expect(webSpoken.map((u) => u.voice.name)).toEqual(['Microsoft Katja - German (Germany)']);
  });

  it('ohne Stimmen-Auswahl: unverändert wie bisher (Piper für Deutsch)', async () => {
    const fp = fakePiper();
    const sp = new Speaker(() => undefined, fp.backend);
    sp.speak('Guten Abend, Alex.', base);
    await wait();
    expect(fp.plays.map((p) => p.text)).toEqual(['Guten Abend, Alex.']);
  });
});
