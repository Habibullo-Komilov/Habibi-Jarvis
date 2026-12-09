import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { buildSsml, EDGE_DE_DEFAULT, EDGE_VOICES, edgeVoiceInfos, escapeSsml } from '../src/shared/edgeVoices';
import { gecToken, isTurnEnd, parseAudioFrame } from '../src/main/edgeTts';
import { applyEdgeDefault, NEW_DE_DEFAULT, voiceCandidates, type VoiceInfo, type VoicePrefs } from '../src/shared/voices';
import { detectKeyProvider, guessProvider, keyProblem, wrongKind } from '../src/shared/keyformat';
import { ClapDetector, runClapDetection } from '../src/shared/clapDetect';

describe('0.99 Edge-Stimmen: Katalog + SSML', () => {
  it('deutscher Katalog enthält die sechs geforderten Stimmen, Standard ist Conrad', () => {
    const de = EDGE_VOICES.filter((v) => v.lang === 'de').map((v) => v.shortName);
    expect(de).toEqual(
      expect.arrayContaining([
        'de-DE-KatjaNeural',
        'de-DE-ConradNeural',
        'de-DE-AmalaNeural',
        'de-DE-KillianNeural',
        'de-DE-FlorianMultilingualNeural',
        'de-DE-SeraphinaMultilingualNeural'
      ])
    );
    expect(EDGE_DE_DEFAULT).toBe('edge:de-DE-ConradNeural');
    const infos = edgeVoiceInfos();
    expect(infos.every((v) => v.engine === 'edge' && v.id.startsWith('edge:') && v.edgeVoice)).toBe(true);
    expect(infos.find((v) => v.id === EDGE_DE_DEFAULT)?.name).toBe('Conrad');
  });

  it('SSML entschärft Sonderzeichen und setzt Stimme + Sprache', () => {
    const ssml = buildSsml('Hallo <Welt> & "alle" \'hier\'', 'de-DE-ConradNeural');
    expect(ssml).toContain('xml:lang="de-DE"');
    expect(ssml).toContain('<voice name="de-DE-ConradNeural">');
    expect(ssml).toContain('Hallo &lt;Welt&gt; &amp; &quot;alle&quot; &apos;hier&apos;');
    expect(ssml).not.toContain('<Welt>');
    expect(escapeSsml('a & b < c')).toBe('a &amp; b &lt; c');
  });

  it('SSML-Tempo nur bei Abweichung von normal', () => {
    expect(buildSsml('Test', 'de-DE-KatjaNeural')).not.toContain('rate=');
    expect(buildSsml('Test', 'de-DE-KatjaNeural', 0.9)).toContain('rate="90%"');
    expect(buildSsml('Test', 'ru-RU-DmitryNeural')).toContain('xml:lang="ru-RU"');
  });
});

describe('0.99 Edge-Client: Token + Nachrichten', () => {
  it('gecToken (Generation 2): fester Zeitpunkt → bekannter Prüfwert', () => {
    const nowMs = Date.UTC(2026, 11, 8, 21, 0, 0);
    // Prüfwert der Referenz-Implementierung (CS64-SHA256) für diesen Zeitpunkt
    const expected = '6B002380A8A5F7D0-E02C9F48B1E6E625F2D6308374021D185BC9D03A95B30C8F93D984853DDF38E4';
    expect(gecToken(nowMs)).toBe(expected);
    expect(gecToken(nowMs)).toMatch(/^[0-9A-F]{16}-[0-9A-F]{64}$/);
    // SHA-Teil unabhängig nachrechnen: Vorspann + (Windows-Ticks auf 5 Minuten abgerundet + Token)
    let ticks = Math.floor((nowMs / 1000 + 11_644_473_600) * 10_000_000);
    ticks -= ticks % 3_000_000_000;
    const sha = crypto
      .createHash('sha256')
      .update('Copyright (C) Microsoft Corporation. All rights reserved.', 'ascii')
      .update(`${ticks}6A5AA1D4EAFF4E9FB37E23D68491D6F4`, 'ascii')
      .digest('hex')
      .toUpperCase();
    expect(gecToken(nowMs).split('-')[1]).toBe(sha);
    // innerhalb derselben 5 Minuten gleich, danach anders
    expect(gecToken(nowMs + 60_000)).toBe(expected);
    expect(gecToken(nowMs + 5 * 60_000)).not.toBe(expected);
  });

  it('parseAudioFrame holt Ton aus der Binär-Nachricht, isTurnEnd erkennt das Ende', () => {
    const header = Buffer.from('Path:audio\r\nContent-Type:audio/mpeg\r\n', 'utf8');
    const frame = Buffer.concat([Buffer.from([(header.length >> 8) & 0xff, header.length & 0xff]), header, Buffer.from([1, 2, 3])]);
    expect(parseAudioFrame(frame)).toEqual(Buffer.from([1, 2, 3]));
    expect(parseAudioFrame(Buffer.from([0]))).toBeNull();
    expect(isTurnEnd('Path:turn.end\r\n\r\n{}')).toBe(true);
    expect(isTurnEnd('Path:response')).toBe(false);
  });
});

const KERSTIN: VoiceInfo = { id: 'piper:de_DE-kerstin-medium', engine: 'piper', name: 'Kerstin', lang: 'de', gender: 'w', piperLang: 'de_DE-kerstin-medium' };
const WIN: VoiceInfo = { id: 'windows:Microsoft Katja', engine: 'windows', name: 'Katja', lang: 'de', gender: 'w', windowsName: 'Microsoft Katja' };
const THORSTEN: VoiceInfo = { id: 'piper:de_DE-thorsten-high', engine: 'piper', name: 'Thorsten', lang: 'de', gender: 'm', piperLang: 'de_DE-thorsten-high' };
const ALL_DE: VoiceInfo[] = [...edgeVoiceInfos().filter((v) => v.lang === 'de'), KERSTIN, THORSTEN, WIN];
const prefs = (p: Partial<VoicePrefs>): VoicePrefs => ({ perLang: {}, defaultVoice: '', fallback: 'piper-windows', ...p });

describe('0.99 Stimmen-Reihenfolge mit Edge', () => {
  it('piper-windows: gewählte Edge-Stimme zuerst, dann Kerstin-Ersatz, dann Edge vor Piper', () => {
    const c = voiceCandidates('de', prefs({ perLang: { de: EDGE_DE_DEFAULT }, backup: { de: KERSTIN.id } }), ALL_DE);
    expect(c[0].id).toBe(EDGE_DE_DEFAULT);
    expect(c[1].id).toBe(KERSTIN.id);
    const rest = c.slice(2).map((v) => v.engine);
    expect(rest).toContain('piper');
    expect(rest.indexOf('piper')).toBeGreaterThan(rest.lastIndexOf('edge'));
  });

  it('windows-piper: Windows zuerst, dann Edge, dann Piper', () => {
    const c = voiceCandidates('de', prefs({ fallback: 'windows-piper' }), ALL_DE);
    const engines = c.map((v) => v.engine);
    expect(engines[0]).toBe('windows');
    expect(engines.indexOf('edge')).toBeLessThan(engines.indexOf('piper'));
  });

  it('eigene Piper-Wahl bleibt erste Stimme', () => {
    const c = voiceCandidates('de', prefs({ perLang: { de: KERSTIN.id } }), ALL_DE);
    expect(c[0].id).toBe(KERSTIN.id);
    expect(c[1].engine).toBe('edge');
  });
});

describe('0.99 applyEdgeDefault', () => {
  it('Kerstin-Standard → Conrad + Kerstin als Offline-Ersatz', () => {
    const r = applyEdgeDefault({ voicePerLang: { de: NEW_DE_DEFAULT }, voiceDefault: NEW_DE_DEFAULT, voiceBackup: {} });
    expect(r.changed).toBe(true);
    expect(r.voicePerLang.de).toBe(EDGE_DE_DEFAULT);
    expect(r.voiceDefault).toBe(EDGE_DE_DEFAULT);
    expect(r.voiceBackup.de).toBe(NEW_DE_DEFAULT);
  });

  it('Thorsten-Standard → Conrad, vorhandener Ersatz bleibt', () => {
    const r = applyEdgeDefault({ voicePerLang: { de: 'piper:de_DE-thorsten-high' }, voiceDefault: 'piper:de_DE-thorsten-high', voiceBackup: { de: 'piper:de_DE-thorsten-high' } });
    expect(r.voicePerLang.de).toBe(EDGE_DE_DEFAULT);
    expect(r.voiceBackup.de).toBe('piper:de_DE-thorsten-high');
  });

  it('Charon (von der App gesetzt) → Conrad + Kerstin als Ersatz; andere Sprachen bleiben Charon', () => {
    const r = applyEdgeDefault({
      voicePerLang: { de: 'gemini:Charon', en: 'gemini:Charon', ru: 'gemini:Charon' },
      voiceDefault: 'gemini:Charon',
      voiceBackup: {}
    });
    expect(r.changed).toBe(true);
    expect(r.voicePerLang.de).toBe(EDGE_DE_DEFAULT);
    expect(r.voicePerLang.en).toBe('gemini:Charon');
    expect(r.voicePerLang.ru).toBe('gemini:Charon');
    expect(r.voiceDefault).toBe(EDGE_DE_DEFAULT);
    expect(r.voiceBackup.de).toBe(NEW_DE_DEFAULT);
  });

  it('echte eigene Wahlen bleiben: Ramona, Windows, andere Gemini-Stimme', () => {
    for (const own of ['piper:de_DE-ramona-medium', 'windows:Microsoft Katja - German (Germany)', 'gemini:Kore']) {
      const r = applyEdgeDefault({ voicePerLang: { de: own }, voiceDefault: own, voiceBackup: {} });
      expect(r.changed).toBe(false);
      expect(r.voicePerLang.de).toBe(own);
      expect(r.voiceDefault).toBe(own);
    }
  });

  it('nur Standard ist Kerstin, Deutsch-Wahl ist eigene → nur Standard wechselt', () => {
    const r = applyEdgeDefault({ voicePerLang: { de: 'piper:de_DE-ramona-medium' }, voiceDefault: NEW_DE_DEFAULT, voiceBackup: {} });
    expect(r.changed).toBe(true);
    expect(r.voicePerLang.de).toBe('piper:de_DE-ramona-medium');
    expect(r.voiceDefault).toBe(EDGE_DE_DEFAULT);
  });

  it('schon Conrad → keine Änderung (wiederholbar)', () => {
    const r = applyEdgeDefault({ voicePerLang: { de: EDGE_DE_DEFAULT }, voiceDefault: EDGE_DE_DEFAULT, voiceBackup: { de: NEW_DE_DEFAULT } });
    expect(r.changed).toBe(false);
  });
});

describe('0.99 Schlüssel-Erkennung', () => {
  const OR = 'sk-or-v1-' + 'a'.repeat(40);
  const OAI = 'sk-' + 'b'.repeat(40);
  const GROQ = 'gsk_' + 'c'.repeat(40);
  const GEM = 'AIza' + 'd'.repeat(35);

  it('guessProvider erkennt OpenRouter vor OpenAI', () => {
    expect(guessProvider(OR)).toBe('openrouter');
    expect(guessProvider(OAI)).toBe('openai');
    expect(guessProvider(GROQ)).toBe('groq');
    expect(guessProvider(GEM)).toBe('gemini');
    expect(guessProvider('irgendwas')).toBeNull();
  });

  it('detectKeyProvider: sk- ohne or- ist mehrdeutig, Rest eindeutig', () => {
    expect(detectKeyProvider(OR)).toEqual({ provider: 'openrouter', ambiguous: false });
    expect(detectKeyProvider(GROQ)).toEqual({ provider: 'groq', ambiguous: false });
    expect(detectKeyProvider(GEM)).toEqual({ provider: 'gemini', ambiguous: false });
    expect(detectKeyProvider(OAI)).toEqual({ provider: 'openai', ambiguous: true });
    expect(detectKeyProvider('')).toEqual({ provider: null, ambiguous: false });
    expect(detectKeyProvider('kein-schluessel')).toEqual({ provider: null, ambiguous: false });
  });

  it('OpenRouter-Schlüssel im falschen Feld → ehrliche Meldung; plain sk- bei OpenRouter → Hinweis', () => {
    expect(keyProblem('openai', OR)).toContain('OpenRouter');
    expect(keyProblem('openrouter', OR)).toBeNull();
    expect(keyProblem('openrouter', OAI)).toContain('sk-or-');
    expect(wrongKind('openrouter', 'openai')).toBe(false); // sk- ist bei Gratis-Anbietern kein Fremd-Schlüssel
    expect(wrongKind('openai', 'openrouter')).toBe(true);
    expect(wrongKind('groq', 'openrouter')).toBe(true);
  });
});

describe('0.99 Klatsch-Erkennung (reine Logik)', () => {
  const CLAP = [0.8, 0.5, 0.2, 0.08, 0.03];
  const SPEECH = Array.from({ length: 40 }, (_, i) => 0.3 + 0.2 * Math.sin(i));
  const samples = (events: { at: number; shape: number[] }[], totalMs = 4000) => {
    const out: { level: number; t: number }[] = [];
    for (let t = 0; t <= totalMs; t += 15) {
      let level = 0.01;
      for (const e of events) {
        const i = Math.floor((t - e.at) / 15);
        if (i >= 0 && i < e.shape.length) level = Math.max(level, e.shape[i]);
      }
      out.push({ level, t });
    }
    return out;
  };

  it('Doppelklatschen löst genau einmal aus', () => {
    expect(runClapDetection(samples([{ at: 1000, shape: CLAP }, { at: 1400, shape: CLAP }]))).toHaveLength(1);
  });

  it('ein Klatscher oder Sprache löst nicht aus', () => {
    expect(runClapDetection(samples([{ at: 1000, shape: CLAP }]))).toHaveLength(0);
    expect(runClapDetection(samples([{ at: 500, shape: SPEECH }, { at: 1500, shape: SPEECH }]))).toHaveLength(0);
  });

  it('ClapDetector direkt: Empfindlichkeit steuert leise Klatscher', () => {
    const soft = [{ at: 1000, shape: [0.3, 0.15, 0.05, 0.02] }, { at: 1450, shape: [0.3, 0.15, 0.05, 0.02] }];
    expect(runClapDetection(samples(soft), 0.1)).toHaveLength(0);
    expect(runClapDetection(samples(soft), 0.9)).toHaveLength(1);
    expect(new ClapDetector(0.5)).toBeInstanceOf(ClapDetector);
  });
});
