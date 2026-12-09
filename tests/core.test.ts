import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SecretStore, type Cipher } from '../src/main/secrets';
import { AppStore, buildContext, mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';
import { encodeWav, downsample } from '../src/renderer/lib/recorder';
import { cleanForSpeech, detectLang, splitSentences } from '../src/renderer/lib/tts';
import { renderMarkdown } from '../src/renderer/lib/markdown';
import { systemPrompt } from '../src/main/providers';

// Ersatz für Windows-DPAPI im Test: einfache umkehrbare Verschlüsselung
const fakeCipher: Cipher = {
  isAvailable: async () => true,
  encrypt: async (s) => Buffer.from('ENC:' + Buffer.from(s).toString('hex')),
  decrypt: async (b) => Buffer.from(b.toString().slice(4), 'hex').toString()
};
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'hj-'));

describe('Schlüssel-Tresor', () => {
  it('speichert Schlüssel nie im Klartext', async () => {
    const dir = tmp();
    const s = new SecretStore(dir, fakeCipher);
    await s.set('gemini', '  AIzaSECRET1234 ');
    const raw = fs.readFileSync(path.join(dir, 'secrets.json'), 'utf8');
    expect(raw).not.toContain('AIzaSECRET1234');
    expect(await s.get('gemini')).toBe('AIzaSECRET1234');
    expect(await s.status('gemini')).toEqual({ provider: 'gemini', configured: true, hint: '…1234' });
    s.delete('gemini');
    expect(await s.get('gemini')).toBeNull();
  });

  it('verweigert Speichern ohne Verschlüsselung', async () => {
    const s = new SecretStore(tmp(), { ...fakeCipher, isAvailable: async () => false });
    await expect(s.set('gemini', 'abc')).rejects.toThrow(/nicht verfügbar/);
  });

  it('lehnt leere Schlüssel und Leerzeichen ab', async () => {
    const s = new SecretStore(tmp(), fakeCipher);
    await expect(s.set('gemini', '   ')).rejects.toThrow(/leer/);
    await expect(s.set('gemini', 'ab cd')).rejects.toThrow(/Leerzeichen/);
    await expect(s.set('gemini', '{kaputt json')).rejects.toThrow(/Leerzeichen/);
  });

  it('0.76.1: Google-Zugang (JSON mit „scope“ voller Leerzeichen) wird gespeichert', async () => {
    const s = new SecretStore(tmp(), fakeCipher);
    const token = JSON.stringify({ refresh_token: 'r', access_token: 'a', expires_at: 1, scope: 'https://x/gmail.readonly https://x/youtube.upload' });
    await s.set('google_token', token);
    expect(JSON.parse((await s.get('google_token'))!).scope).toContain(' ');
  });
});

describe('Einstellungen & Verlauf', () => {
  it('füllt fehlende Werte mit Standardwerten und begrenzt Zahlen', () => {
    const m = mergeSettings(DEFAULT_SETTINGS, { contextMessages: 9999, speechRate: 0, models: { gemini: 'x' } as any });
    expect(m.contextMessages).toBe(200);
    expect(m.speechRate).toBe(1);
    expect(m.models.gemini).toBe('x');
    expect(m.models.groq).toBe(DEFAULT_SETTINGS.models.groq);
    expect((mergeSettings(DEFAULT_SETTINGS, { provider: 'anthropic' as any, models: { anthropic: 'c' } as any }) as any).models.anthropic).toBeUndefined();
    expect(mergeSettings(DEFAULT_SETTINGS, { provider: 'anthropic' as any }).provider).toBe('gemini');
  });

  it('behält gültige Designstile und migriert alte oder ungültige Werte zur Hologramm-Zentrale', () => {
    expect(mergeSettings(DEFAULT_SETTINGS, { designStyle: 'light' }).designStyle).toBe('light');
    expect(mergeSettings(DEFAULT_SETTINGS, { designStyle: 'hud' as any }).designStyle).toBe('hologram');
    expect(mergeSettings(DEFAULT_SETTINGS, { designStyle: 'unknown' as any }).designStyle).toBe('hologram');
  });

  it('speichert und lädt', () => {
    const st = new AppStore(tmp());
    expect(st.getSettings().provider).toBe('gemini');
    st.saveSettings({ provider: 'openai' });
    expect(st.getSettings().provider).toBe('openai');
    st.saveHistory([{ id: '1', role: 'user', content: 'Hi', createdAt: 1 }]);
    expect(st.loadHistory()).toHaveLength(1);
    st.clearHistory();
    expect(st.loadHistory()).toHaveLength(0);
  });

  it('Kontext: nur letzte N, ohne Fehler und leere Nachrichten', () => {
    const msgs = [
      { role: 'user', content: 'a' },
      { role: 'assistant', content: 'Fehler', error: true },
      { role: 'assistant', content: '' },
      { role: 'user', content: 'b' },
      { role: 'assistant', content: 'c' }
    ];
    expect(buildContext(msgs, 2).map((m) => m.content)).toEqual(['b', 'c']);
  });
});

describe('Audio', () => {
  it('erzeugt gültigen WAV-Kopf', () => {
    const wav = new DataView(encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 16000));
    const str = (o: number) => String.fromCharCode(...[0, 1, 2, 3].map((i) => wav.getUint8(o + i)));
    expect(str(0)).toBe('RIFF');
    expect(str(8)).toBe('WAVE');
    expect(wav.getUint32(24, true)).toBe(16000);
    expect(wav.getUint32(40, true)).toBe(8);
    expect(wav.getInt16(50, true)).toBe(32767);
  });

  it('rechnet 48 kHz auf 16 kHz herunter', () => {
    expect(downsample(new Float32Array(4800), 48000, 16000).length).toBe(1600);
  });
});

describe('Sprache', () => {
  it('entfernt Markdown für die Sprachausgabe', () => {
    expect(cleanForSpeech('**Hallo** `x` [Link](https://a.de) 🚀\n- Punkt')).toBe('Hallo x Link, Punkt');
  });
  it('erkennt Schrift/Sprache', () => {
    expect(detectLang('Привет', 'de-DE')).toBe('ru-RU');
    expect(detectLang('Ман ҳастам', 'de-DE')).toBe('tg-TJ');
    expect(detectLang('سلام', 'de-DE')).toBe('fa-IR');
    expect(detectLang('Hallo', 'de-DE')).toBe('de-DE');
  });
  it('teilt lange Texte in Sätze', () => {
    const parts = splitSentences('Eins. Zwei! Drei? '.repeat(30), 50);
    expect(parts.length).toBeGreaterThan(5);
    expect(parts.every((p) => p.length <= 60)).toBe(true);
  });
});

describe('Markdown-Sicherheit', () => {
  it('maskiert HTML aus KI-Antworten', () => {
    const html = renderMarkdown('<img src=x onerror=alert(1)> **fett**');
    expect(html).not.toContain('<img');
    expect(html).toContain('&lt;img');
    expect(html).toContain('<strong>fett</strong>');
  });
  it('erlaubt nur https-Links', () => {
    expect(renderMarkdown('[a](javascript:alert(1))')).not.toContain('<a');
    expect(renderMarkdown('[a](https://x.de)')).toContain('href="https://x.de"');
  });
  it('rendert Listen und Codeblöcke', () => {
    const h = renderMarkdown('- a\n- b\n```js\nlet x = 1 < 2;\n```');
    expect(h).toContain('<ul><li>a</li><li>b</li></ul>');
    expect(h).toContain('<pre><code>let x = 1 &lt; 2;</code></pre>');
  });
});

describe('System-Prompt', () => {
  it('enthält Name, Sprachen und Ehrlichkeitsregel', () => {
    const p = systemPrompt('Alex', new Date('2026-11-23T18:00:00Z'));
    expect(p).toContain('Alex');
    expect(p).toContain('Tadschikisch');
    expect(p).toMatch(/Behaupte nie/);
  });
});

describe('Teil 3c: Vorlese-Säuberung', () => {
  it('liest keine Pfade, Links, Tabellen, Klammern, Zeitstempel', () => {
    expect(cleanForSpeech('Gespeichert unter C:\\Users\\User\\brief.docx und fertig.')).toBe('Gespeichert unter und fertig.');
    expect(cleanForSpeech('Schau auf https://wetter.de nach (Quelle: DWD).')).toBe('Schau auf nach.');
    expect(cleanForSpeech('[12:30] Termin\n| A | B |\n| 1 | 2 |\n1. Erstens')).toBe('Termin, Erstens');
    expect(cleanForSpeech('Es sind 5 km/h Wind.')).toBe('Es sind 5 Kilometer pro Stunde Wind.');
  });
});

import { asciiJson } from '../src/main/piper';
describe('0.36: Piper bekommt Umlaute sicher', () => {
  it('nur ASCII, aber gleicher Inhalt', () => {
    const s = asciiJson({ text: 'Präsentation 3,5 °C – Grüße' });
    expect(/^[\x00-\x7e]*$/.test(s)).toBe(true);
    expect(JSON.parse(s).text).toBe('Präsentation 3,5 °C – Grüße');
  });
});
