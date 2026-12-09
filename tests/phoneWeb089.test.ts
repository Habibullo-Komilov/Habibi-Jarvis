import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { isAllowedRemote, isOkHost, isTailscaleIP, isWebAllowed, webUrl } from '../src/shared/phoneBridge';
import { phoneWebPage } from '../src/shared/phoneWeb';
import { PhoneBridge } from '../src/main/phoneBridge';

describe('0.89 Jarvis von überall: Adressen', () => {
  it('erkennt Tailscale-Adressen', () => {
    for (const ip of ['100.64.0.1', '100.101.2.3', '100.127.255.254', '::ffff:100.100.1.1', 'fd7a:115c:a1e0:ab12::1']) expect(isTailscaleIP(ip), ip).toBe(true);
    for (const ip of ['100.63.1.1', '100.128.0.1', '192.168.1.1', '8.8.8.8', '', undefined]) expect(isTailscaleIP(ip as string), String(ip)).toBe(false);
  });
  it('Brücke: Heimnetz + Tailscale; Handy-Seite NUR über Tailscale (oder Laptop selbst)', () => {
    expect(isAllowedRemote('100.100.1.1')).toBe(true);
    expect(isAllowedRemote('192.168.178.20')).toBe(true);
    expect(isWebAllowed('192.168.178.20')).toBe(false);
    expect(isWebAllowed('::ffff:100.100.1.1')).toBe(true);
    expect(isWebAllowed('127.0.0.1')).toBe(true);
    expect(isWebAllowed('85.1.2.3')).toBe(false);
  });
  it('lässt nur eigene Adressen als Host zu (Schutz gegen fremde Webseiten)', () => {
    expect(isOkHost('100.100.1.1:47820', 47820)).toBe(true);
    expect(isOkHost('mein-laptop.tail1234.ts.net:47820', 47820)).toBe(true);
    expect(isOkHost('localhost:47820', 47820)).toBe(true);
    expect(isOkHost('evil.example.com:47820', 47820)).toBe(false);
    expect(isOkHost('100.100.1.1:1234', 47820)).toBe(false);
    expect(isOkHost(undefined, 47820)).toBe(false);
    expect(webUrl('100.100.1.1')).toBe('http://100.100.1.1:47820/handy');
  });
  it('Handy-Seite: strenge Sicherheitsregeln, Antworten nur als Text', () => {
    const html = phoneWebPage('abc123');
    expect(html).toMatch(/script-src 'nonce-abc123'/);
    expect(html).not.toMatch(/unsafe-inline|innerHTML|https?:\/\//);
    expect(html).toMatch(/textContent/);
    expect(html).toMatch(/nur über Tailscale/);
  });
});

/** Anfrage mit eigenem Host-Kopf (fetch erlaubt das nicht) */
function raw(port: number, opts: { method: string; path: string; host: string; body?: string; type?: string; auth?: string }): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const r = http.request(
      { host: '127.0.0.1', port, method: opts.method, path: opts.path, headers: { Host: opts.host, ...(opts.type ? { 'Content-Type': opts.type } : {}), ...(opts.auth ? { Authorization: opts.auth } : {}) } },
      (res) => {
        let t = '';
        res.setEncoding('utf8');
        res.on('data', (d) => (t += d));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, text: t }));
      }
    );
    r.on('error', reject);
    if (opts.body) r.write(opts.body);
    r.end();
  });
}

describe('0.89 Handy-Seite: echter Server (nur 127.0.0.1)', () => {
  let bridge: PhoneBridge | null = null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-phoneweb-'));
  afterEach(() => bridge?.stop());

  it('Seite, Koppeln mit Code, Fragen mit Schlüssel – alles andere abgelehnt', async () => {
    const seen: string[] = [];
    bridge = new PhoneBridge(
      () => dir,
      () => undefined,
      (m) => {
        seen.push(`${m.device}: ${m.text}`);
        setTimeout(() => bridge!.reply(m.id, `Antwort auf: ${m.text}`), 10);
        return true;
      },
      '9.9.9',
      '127.0.0.1',
      0
    );
    await bridge.start();
    const port = bridge.boundPort;
    const host = `127.0.0.1:${port}`;
    const page = await raw(port, { method: 'GET', path: '/handy', host });
    expect(page.status).toBe(200);
    expect(page.text).toMatch(/HABIBI JARVIS/);
    // fremder Host-Name (DNS-Rebinding) → abgelehnt
    expect((await raw(port, { method: 'GET', path: '/handy', host: `evil.example.com:${port}` })).status).toBe(403);
    // ohne JSON → abgelehnt
    expect((await raw(port, { method: 'POST', path: '/web/pair', host, body: '{"code":"123456"}', type: 'text/plain' })).status).toBe(415);
    // ohne aktiven Code
    expect((await raw(port, { method: 'POST', path: '/web/pair', host, body: '{"code":"123456"}', type: 'application/json' })).status).toBe(403);
    const code = bridge.newCode().code!;
    const wrong = await raw(port, { method: 'POST', path: '/web/pair', host, body: JSON.stringify({ code: code === '111111' ? '222222' : '111111' }), type: 'application/json' });
    expect(wrong.status).toBe(403);
    expect(JSON.parse(wrong.text).error).toBe('Der Code stimmt nicht.');
    const ok = await raw(port, { method: 'POST', path: '/web/pair', host, body: JSON.stringify({ code, device: 'Pixel' }), type: 'application/json' });
    expect(ok.status).toBe(200);
    const token = JSON.parse(ok.text).token as string;
    expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // Code ist einmalig
    expect((await raw(port, { method: 'POST', path: '/web/pair', host, body: JSON.stringify({ code }), type: 'application/json' })).status).toBe(403);
    const chat = await raw(port, { method: 'POST', path: '/web/chat', host, body: JSON.stringify({ text: 'Wie spät ist es?' }), type: 'application/json', auth: `Bearer ${token}` });
    expect(chat.status).toBe(200);
    expect(JSON.parse(chat.text)).toEqual({ ok: true, text: 'Antwort auf: Wie spät ist es?' });
    expect(seen[0]).toBe('Pixel: Wie spät ist es?');
    expect((await raw(port, { method: 'POST', path: '/web/chat', host, body: '{"text":"x"}', type: 'application/json', auth: `Bearer ${'x'.repeat(43)}` })).status).toBe(401);
    expect((await raw(port, { method: 'POST', path: '/web/chat', host, body: '{"text":"x"}', type: 'application/json' })).status).toBe(401);
    // 0.89.2: Antwort mit Kennung merken und später abholen (Chrome verlassen während Jarvis denkt)
    const c2 = await raw(port, { method: 'POST', path: '/web/chat', host, body: JSON.stringify({ text: 'Zweite Frage', cid: 'abc123xyz' }), type: 'application/json', auth: `Bearer ${token}` });
    expect(c2.status).toBe(200);
    const hist = await raw(port, { method: 'POST', path: '/web/history', host, body: JSON.stringify({ cids: ['abc123xyz', 'gibtsnicht'] }), type: 'application/json', auth: `Bearer ${token}` });
    expect(JSON.parse(hist.text)).toEqual({ ok: true, answers: [{ cid: 'abc123xyz', text: 'Antwort auf: Zweite Frage' }] });
    expect((await raw(port, { method: 'POST', path: '/web/history', host, body: '{"cids":["abc123xyz"]}', type: 'application/json' })).status).toBe(401);
    // gespeichert wird nur die Prüfsumme des Schlüssels
    const saved = fs.readFileSync(path.join(dir, 'handy-geraete.json'), 'utf8');
    expect(saved).not.toContain(token);
    expect(bridge.status().devices).toEqual([expect.objectContaining({ name: 'Pixel', web: true })]);
  });
});
