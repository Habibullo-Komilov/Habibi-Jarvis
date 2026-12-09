import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { bearer, checkPair, cleanDeviceName, cleanPhoneText, isAllowedRemote, isPhoneCommand, isPrivateIPv4, makeCode, MAX_CODE_TRIES, newPairState } from '../src/shared/phoneBridge';

import { PhoneBridge } from '../src/main/phoneBridge';
import { simChat, simPair } from '../src/main/phoneCrypto';

describe('Handy-Brücke: Regeln', () => {
  it('Code ist 6-stellig, einmalig und läuft ab', () => {
    expect(makeCode(() => 0)).toBe('100000');
    expect(makeCode(() => 0.999999)).toMatch(/^\d{6}$/);
    const st = newPairState(1000, () => 0.5);
    expect(checkPair(st, '550000', 2000)).toEqual({ ok: true, state: null });
    expect(checkPair(st, '550 000', 2000).ok).toBe(true);
    expect(checkPair(st, '550000', 1000 + 5 * 60_000 + 1).ok).toBe(false);
    expect(checkPair(null, '550000').ok).toBe(false);
  });
  it('nach 5 Fehlversuchen ist der Code verbraucht', () => {
    let st: ReturnType<typeof newPairState> | null = newPairState(0, () => 0.5);
    for (let i = 0; i < MAX_CODE_TRIES; i++) st = checkPair(st, '111111', 10).state;
    expect(st).toBeNull();
  });
  it('nur Heimnetz-Adressen', () => {
    for (const ip of ['192.168.178.23', '10.0.0.5', '172.16.1.1', '172.31.255.1']) expect(isPrivateIPv4(ip)).toBe(true);
    for (const ip of ['8.8.8.8', '172.32.0.1', '100.64.0.1', '169.254.1.1']) expect(isPrivateIPv4(ip)).toBe(false);
    expect(isAllowedRemote('::ffff:192.168.0.10')).toBe(true);
    expect(isAllowedRemote('127.0.0.1')).toBe(true);
    expect(isAllowedRemote('::ffff:85.10.1.1')).toBe(false);
    expect(isAllowedRemote(undefined)).toBe(false);
  });
  it('prüft Eingaben', () => {
    expect(bearer('Bearer ' + 'a'.repeat(43))).toBe('a'.repeat(43));
    expect(bearer('Bearer kurz')).toBeNull();
    expect(bearer(undefined)).toBeNull();
    expect(cleanPhoneText('  Hallo  ')).toBe('Hallo');
    expect(cleanPhoneText('')).toBeNull();
    expect(cleanPhoneText('x'.repeat(2001))).toBeNull();
    expect(cleanDeviceName('<script>Pixel 8</script>')).toBe('scriptPixel 8script');
    expect(cleanDeviceName(42)).toBe('Handy');
  });
  it('erkennt den Befehl „Handy verbinden“', () => {
    for (const s of ['Handy verbinden', 'Jarvis, verbinde mein Handy.', 'Handy-Brücke', 'Verbinde mein Handy mit dir']) expect(isPhoneCommand(s), s).toBe(true);
    for (const s of ['Ruf mein Handy an', 'Wo ist mein Handy?', 'Handy']) expect(isPhoneCommand(s), s).toBe(false);
  });
});

describe('Handy-Brücke: echter Server, verschlüsselt (0.71, nur 127.0.0.1)', () => {
  let bridge: PhoneBridge | null = null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-phone-'));
  afterEach(() => bridge?.stop());
  // Test-„Tresor“: Präfix, damit man sieht, dass verschlüsselt gespeichert wird
  const cipher = { encrypt: (s: string) => 'ENC' + Buffer.from(s).reverse().toString('base64'), decrypt: (s: string) => Buffer.from(s.slice(3), 'base64').reverse().toString() };

  it('koppeln + Nachricht nur verschlüsselt; Klartext, falscher Code, Wiederholung, Manipulation abgelehnt', async () => {
    bridge = new PhoneBridge(
      () => dir,
      () => undefined,
      (m) => {
        setTimeout(() => bridge!.reply(m.id, `Antwort auf: ${m.text}`), 10);
        return true;
      },
      '9.9.9',
      '127.0.0.1',
      0,
      cipher
    );
    await bridge.start();
    const base = `http://127.0.0.1:${bridge.boundPort}`;
    const ping = await (await fetch(`${base}/api/ping`)).json();
    expect(ping).toMatchObject({ ok: true, version: '9.9.9', v: 2 });
    expect(ping.pub).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // alte Klartext-Kopplung → 426 (App aktualisieren)
    expect((await fetch(`${base}/api/pair`, { method: 'POST', body: '{"code":"123456"}' })).status).toBe(426);
    // ohne aktiven Code
    expect(await simPair(base, '123456', 'X')).toMatchObject({ status: 403 });
    const code = bridge.newCode().code!;
    const wrong = await simPair(base, code === '111111' ? '222222' : '111111', 'X');
    expect(wrong).toMatchObject({ status: 403, error: 'Der Code stimmt nicht.' });
    const dev = await simPair(base, code, 'Pixel');
    if ('error' in dev) throw new Error(dev.error);
    expect(dev.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Code ist einmalig
    expect(await simPair(base, code, 'Pixel2')).toMatchObject({ status: 403 });
    const r = await simChat(base, dev, 'Wie spät ist es?');
    expect(r).toMatchObject({ status: 200, text: 'Antwort auf: Wie spät ist es?' });
    // was im WLAN zu sehen wäre: kein Klartext, kein Schlüssel
    expect(r.raw).not.toContain('spät');
    expect(r.raw).not.toContain(dev.token);
    // Wiedereinspielen derselben Nachricht
    expect((await fetch(`${base}/api/chat`, { method: 'POST', body: r.raw })).status).toBe(401);
    // zu alte Nachricht (Uhr 10 Minuten daneben)
    expect((await simChat(base, dev, 'alt', Date.now() - 10 * 60_000)).status).toBe(401);
    // manipuliert
    const j = JSON.parse(r.raw);
    const ct = Buffer.from(j.ct, 'base64url');
    ct[0] ^= 1;
    expect((await fetch(`${base}/api/chat`, { method: 'POST', body: JSON.stringify({ ...j, ct: ct.toString('base64url') }) })).status).toBe(401);
    // unverschlüsselt / fremdes Gerät
    expect((await fetch(`${base}/api/chat`, { method: 'POST', headers: { Authorization: `Bearer ${dev.token}` }, body: '{"text":"x"}' })).status).toBe(426);
    expect((await simChat(base, { token: 'y'.repeat(43), id: dev.id }, 'x')).status).toBe(401);
    // gespeichert: nur Prüfsumme + Tresor-verschlüsselter Nachrichten-Schlüssel
    const saved = fs.readFileSync(path.join(dir, 'handy-geraete.json'), 'utf8');
    expect(saved).toContain('Pixel');
    expect(saved).not.toContain(dev.token);
    expect(JSON.parse(saved)[0].key).toMatch(/^ENC/);
    // Entkoppeln → gilt nicht mehr
    bridge.removeDevice(bridge.status().devices[0].id);
    expect((await simChat(base, dev, 'x')).status).toBe(401);
  });
});
