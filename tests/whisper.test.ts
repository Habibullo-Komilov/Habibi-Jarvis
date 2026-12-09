// Offline-Spracherkennung (whisper.cpp) und Entfernen von Claude (0.11.0)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanWhisper, whisperLang, whisperPaths, WhisperStt } from '../src/main/whisper';
import { SecretStore, type Cipher } from '../src/main/secrets';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-wh-'));

describe('whisper: Ausgabe bereinigen', () => {
  it('nimmt nur den gesprochenen Text', () => {
    expect(cleanWhisper(' Erinnere mich morgen um 8 Uhr.\n\n')).toBe('Erinnere mich morgen um 8 Uhr.');
    expect(cleanWhisper('[00:00:00.000 --> 00:00:02.000]  Hallo Jarvis\n[00:00:02.000 --> 00:00:04.000]  wie geht es dir?')).toBe('Hallo Jarvis wie geht es dir?');
  });
  it('Stille und Geräusche → leer', () => {
    expect(cleanWhisper('[BLANK_AUDIO]')).toBe('');
    expect(cleanWhisper(' *Musik* ')).toBe('');
    expect(cleanWhisper('(Musik)')).toBe('');
  });
  it('typische Whisper-Einbildungen bei Stille → leer', () => {
    expect(cleanWhisper('Untertitel im Auftrag des ZDF, 2021')).toBe('');
    expect(cleanWhisper('Vielen Dank fürs Zuschauen!')).toBe('');
    expect(cleanWhisper('Untertitel der Amara.org-Community')).toBe('');
    // echte Sätze bleiben
    expect(cleanWhisper('Vielen Dank für die Erinnerung an den Arzttermin.')).toBe('Vielen Dank für die Erinnerung an den Arzttermin.');
  });
});

describe('whisper: Sprache und Dateien', () => {
  it('App-Sprache → whisper-Code', () => {
    expect(whisperLang('de-DE')).toBe('de');
    expect(whisperLang('ru-RU')).toBe('ru');
    expect(whisperLang('fa-IR')).toBe('fa');
    expect(whisperLang('tg-TJ')).toBe('tg');
    expect(whisperLang('xx')).toBe('auto');
  });
  it('nicht installiert → klare Meldung, kein Absturz', async () => {
    const root = tmp();
    const w = new WhisperStt(() => whisperPaths(root));
    expect(w.status()).toMatchObject({ available: false });
    expect(w.status().reason).toMatch(/nicht installiert/);
    await expect(w.transcribe(new Uint8Array(100), 'de-DE')).rejects.toThrow(/nicht installiert/);
  });
  it('wählt das beste vorhandene Modell', () => {
    const root = tmp();
    fs.writeFileSync(path.join(root, 'ggml-base-q5_1.bin'), 'x');
    expect(path.basename(whisperPaths(root).model!)).toBe('ggml-base-q5_1.bin');
    fs.writeFileSync(path.join(root, 'ggml-small-q5_1.bin'), 'x');
    expect(path.basename(whisperPaths(root).model!)).toBe('ggml-small-q5_1.bin');
    fs.writeFileSync(path.join(root, 'whisper-cli.exe'), 'x');
    expect(new WhisperStt(() => whisperPaths(root)).status()).toEqual({ available: true, model: 'ggml-small-q5_1.bin' });
  });
});

// Echter Test mit dem installierten whisper.cpp – nur, wenn es auf diesem Rechner installiert ist
const real = whisperPaths();
const testWav = process.env.JARVIS_STT_TEST_WAV;
describe.skipIf(!real.model || !fs.existsSync(real.exe) || !testWav || !fs.existsSync(testWav ?? ''))('whisper: echte Erkennung', () => {
  it('erkennt einen deutschen Satz offline', async () => {
    const text = await new WhisperStt().transcribe(new Uint8Array(fs.readFileSync(testWav!)), 'de-DE');
    expect(text.toLowerCase()).toContain('zahnarzt');
  }, 120_000);
});

describe('Claude entfernt', () => {
  const fakeCipher: Cipher = {
    isAvailable: async () => true,
    encrypt: async (s) => Buffer.from('enc:' + s),
    decrypt: async (b) => b.toString().replace(/^enc:/, '')
  };
  it('alter Claude-Schlüssel wird gelöscht, die anderen bleiben', async () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'secrets.json'), JSON.stringify({ anthropic: 'YWJj', gemini: Buffer.from('enc:g').toString('base64') }));
    const s = new SecretStore(dir, fakeCipher);
    expect(s.purgeLegacy()).toEqual(['anthropic']);
    expect(JSON.parse(fs.readFileSync(path.join(dir, 'secrets.json'), 'utf8'))).not.toHaveProperty('anthropic');
    expect(await s.get('gemini')).toBe('g');
    expect(s.purgeLegacy()).toEqual([]);
  });
});

import { cameraErrorText } from '../src/renderer/components/CameraPanel';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';

describe('Kamera', () => {
  it('ist standardmäßig aus und nur mit echtem true an', () => {
    expect(DEFAULT_SETTINGS.cameraEnabled).toBe(false);
    expect(mergeSettings(DEFAULT_SETTINGS, { cameraEnabled: 'ja' as any }).cameraEnabled).toBe(false);
    expect(mergeSettings(DEFAULT_SETTINGS, { cameraEnabled: true }).cameraEnabled).toBe(true);
  });
  it('Windows-Sperre wird erkannt und erklärt', () => {
    const e = cameraErrorText('NotAllowedError');
    expect(e.windowsBlocked).toBe(true);
    expect(e.text).toMatch(/Desktop-Apps/);
    expect(cameraErrorText('NotFoundError').windowsBlocked).toBe(false);
    expect(cameraErrorText('NotReadableError').text).toMatch(/anderen Programm/);
  });
  it('Spracherkennung: Standard offline (whisper), Unsinn → whisper', () => {
    expect(DEFAULT_SETTINGS.sttEngine).toBe('whisper');
    expect(mergeSettings(DEFAULT_SETTINGS, { sttEngine: 'x' as any }).sttEngine).toBe('whisper');
  });
});

import { visionModels } from '../src/main/providers/gemini';
import { createOllama } from '../src/main/providers/ollama';

describe('Kamera: Ersatz bei Überlastung', () => {
  it('erst das gewählte Modell, dann Ausweich-Modelle, keine Doppelten', () => {
    expect(visionModels('gemini-3.8-flash')).toEqual(['gemini-3.8-flash', 'gemini-3.7-flash', 'gemini-3.5-flash']);
    expect(visionModels('gemini-3.7-flash')).toEqual(['gemini-3.7-flash', 'gemini-3.5-flash']);
  });
  it('Ollama bekommt das Foto an der letzten Nachricht', async () => {
    let body: any = null;
    const fetchFn = async (_u: any, init: any) => {
      body = JSON.parse(init.body);
      return new Response(JSON.stringify({ message: { content: 'Eine Tasse.' }, done: true }) + '\n', { status: 200 });
    };
    const t = await createOllama(fetchFn as any).chat({ baseUrl: 'http://localhost:11434', model: 'qwen3.5:4b', system: 's', messages: [{ role: 'user', content: 'Was siehst du?' }], numCtx: 4096, keepAliveMin: 5, images: ['QUJD'] });
    expect(t).toBe('Eine Tasse.');
    expect(body.messages[1].images).toEqual(['QUJD']);
    expect(body.messages[0].images).toBeUndefined();
  });
});
