import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { redact, REDACTED } from '../src/shared/redact';
import { createLogger } from '../src/main/logger';
import { friendlyHttpError } from '../src/main/providers/errors';

// Alle Beispielwerte sind ERFUNDEN (keine echten Schlüssel).
const FAKE = {
  google: 'AIzaSyD3m0K3yN0tR3al_1234567890abcdef',
  gemini: 'AQ.Ab8RNzzFAKEfakeFAKEfake1234',
  groq: 'gsk_FAKEfake1234567890FAKEfake',
  openai: 'sk-proj-FAKE1234567890abcdefFAKE',
  anthropic: 'sk-ant-api03-FAKE1234567890abcdef',
  token: 'ya29.a0FAKEaccessTOKEN1234567890',
  refresh: '1//0gFAKErefreshTOKEN1234567890abc',
  secret: 'GOCSPX-FAKEsecret12345678'
};

describe('Schlüssel-Filter', () => {
  for (const [name, key] of Object.entries(FAKE)) {
    it(`entfernt ${name}-Schlüssel`, () => {
      const out = redact(`Fehler mit ${key} beim Abruf`);
      expect(out).not.toContain(key);
      expect(out).not.toContain(key.slice(4, 14));
      expect(out).toContain(REDACTED);
      expect(out).toMatch(/^Fehler mit .* beim Abruf$/);
    });
  }
  it('Fall wie am 24.11.: „API key provided: AQ.…****…“ (erfundene Zeichen)', () => {
    const line = 'OpenAI-kompatibel: Der API-Schlüssel ist ungültig oder abgelaufen. Incorrect API key provided: AQ.Xy7QW***************************************9zZz. You can find your API key at https://platform.openai.com/account/api-keys.';
    const out = redact(line);
    expect(out).not.toMatch(/Xy7QW|9zZz/);
    expect(out).toContain('Incorrect API key provided: ' + REDACTED);
    expect(out).toContain('You can find your API key');
  });
  it('Bearer, x-api-key und Schlüssel in Web-Adressen', () => {
    expect(redact('Authorization: Bearer abcdefghijklmnop12345')).toBe('Authorization: Bearer ' + REDACTED);
    expect(redact('x-api-key: FAKEFAKE12345678')).toBe('x-api-key: ' + REDACTED);
    expect(redact('GET https://x.googleapis.com/v1/models?key=SECRET123&alt=json')).toBe('GET https://x.googleapis.com/v1/models?key=' + REDACTED + '&alt=json');
  });
  it('normale Sätze bleiben unverändert', () => {
    for (const s of [
      'Messung: groq – erstes Wort 0,4 s, fertig 0,6 s',
      'Erinnerung gespeichert: morgen 09:00',
      'Schlüssel …4chA – Art passt',
      'Spracherkennung offline (whisper): 2.7 s, 30 Zeichen',
      'Desk-Skizze und Skript sind fertig',
      'https://www.tagesschau.de/inland/test.html?seite=2'
    ])
      expect(redact(s)).toBe(s);
  });
  it('das Protokoll schreibt nie einen Schlüssel – auch nicht über log.error', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-redact-'));
    const log = createLogger(() => dir);
    log('Fehler:', `kaputt ${FAKE.groq}`);
    log.error('Chat', new Error(`Key ${FAKE.gemini} falsch`));
    const text = fs.readFileSync(path.join(dir, 'jarvis.log'), 'utf8');
    expect(text).not.toContain(FAKE.groq);
    expect(text).not.toContain('Ab8RNzz');
    expect(log.recentErrors().join(' ')).not.toContain('Ab8RNzz');
    fs.rmSync(dir, { recursive: true, force: true });
  });
  it('Fehler-Detail eines Anbieters ist schon gefiltert', () => {
    const e = friendlyHttpError('OpenAI-kompatibel', 401, JSON.stringify({ error: { message: `Incorrect API key provided: ${FAKE.gemini}.` } }));
    expect(e.detail).not.toContain('Ab8RNzz');
  });
});
