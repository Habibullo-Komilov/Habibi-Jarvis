import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSelfCommand } from '../src/shared/selfCommands';
import { phoneWebPage } from '../src/shared/phoneWeb';
import { PhoneBridge } from '../src/main/phoneBridge';

describe('0.90 Designs und Foto vom Handy', () => {
  it('schaltet Komplett-Designs per Satz um', () => {
    const t = (s: string) => (parseSelfCommand(s, { speechRate: 1, piperLengthScale: 1, voiceVolume: 1 }) as { patch?: { theme?: string } } | null)?.patch?.theme;
    expect(t('Design Iron Man')).toBe('ironman');
    expect(t('Mach das Iron-Man-Design')).toBe('ironman');
    expect(t('Neon-Design')).toBe('neon');
    expect(t('Glas-Design bitte')).toBe('glass');
    expect(t('Edles Design')).toBe('edel');
    expect(t('Design klassisch')).toBe('blue');
    expect(t('Mach die Farbe grün')).toBe('green');
  });
  it('Handy-Seite: Foto-Knopf und Link zur sicheren Adresse', () => {
    const html = phoneWebPage('n1', 'https://laptop-x.tail1234.ts.net/handy');
    expect(html).toMatch(/id="cam"/);
    expect(html).toMatch(/capture="environment"/);
    expect(html).toMatch(/href="https:\/\/laptop-x\.tail1234\.ts\.net\/handy"/);
    expect(phoneWebPage('n1', 'https://evil.example.com/handy')).not.toMatch(/evil/);
  });
  it('Foto geht nur mit Schlüssel an den Laptop', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-photo-'));
    const bridge = new PhoneBridge(() => dir, () => undefined, () => true, '9.9.9', '127.0.0.1', 0);
    const got: string[] = [];
    bridge.onPhoto = async (jpeg, q, dev) => {
      got.push(`${dev}:${q}:${jpeg.slice(0, 4)}`);
      return 'Ein Testbild.';
    };
    await bridge.start();
    try {
      const base = `http://127.0.0.1:${bridge.boundPort}`;
      const code = bridge.newCode().code!;
      const pair = await (await fetch(`${base}/web/pair`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, device: 'Pixel' }) })).json();
      const jpeg = '/9j/' + 'A'.repeat(200);
      const send = (auth?: string, body: object = { jpeg, question: 'Was ist das?' }) =>
        fetch(`${base}/web/photo`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(auth ? { Authorization: `Bearer ${auth}` } : {}) }, body: JSON.stringify(body) });
      expect((await send()).status).toBe(401);
      expect((await send(pair.token, { jpeg: 'kein bild' })).status).toBe(400);
      const ok = await send(pair.token);
      expect(await ok.json()).toEqual({ ok: true, text: 'Ein Testbild.' });
      expect(got).toEqual(['Pixel:Was ist das?:/9j/']);
    } finally {
      bridge.stop();
    }
  });
});
