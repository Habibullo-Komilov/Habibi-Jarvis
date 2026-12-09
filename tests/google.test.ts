import { describe, expect, it } from 'vitest';
import {
  actionInstructions,
  authUrl,
  buildRaw,
  eventBody,
  GmailClient,
  GoogleAuth,
  GOOGLE_SCOPES,
  isMailQuestion,
  mailForPrompt,
  mailText,
  mapMail,
  pkce,
  validClient,
  waitForCode,
  type GoogleToken
} from '../src/main/google';
import { extractActions, validateAction } from '../src/shared/actions';

const CLIENT = { id: '1234-abc.apps.googleusercontent.com', secret: 'GOCSPX-testgeheimnis' };
const b64u = (s: string) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

describe('Google-Anmeldung (OAuth mit PKCE)', () => {
  it('PKCE: Prüfwert ist SHA-256 des Geheimnisses', () => {
    const { verifier, challenge } = pkce();
    expect(verifier.length).toBeGreaterThanOrEqual(43);
    const expected = require('node:crypto').createHash('sha256').update(verifier).digest('base64url');
    expect(challenge).toBe(expected);
  });

  it('Anmelde-Adresse: nur die nötigen Rechte, offline-Zugriff, PKCE, state', () => {
    const u = new URL(authUrl(CLIENT, 'http://127.0.0.1:5555', 'CH', 'ST'));
    expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
    expect(u.searchParams.get('scope')!.split(' ')).toEqual(GOOGLE_SCOPES);
    expect(u.searchParams.get('scope')).not.toMatch(/mail\.google\.com\/?$|gmail\.modify/); // kein Vollzugriff, kein Löschen
    // 0.81: Drive NUR als drive.file (eigene Dateien), nie ganzes Drive/readonly/metadata
    const drive = u.searchParams.get('scope')!.split(' ').filter((s) => /drive/.test(s));
    expect(drive).toEqual(['https://www.googleapis.com/auth/drive.file']);
    expect(u.searchParams.get('code_challenge_method')).toBe('S256');
    expect(u.searchParams.get('access_type')).toBe('offline');
    expect(u.searchParams.get('redirect_uri')).toBe('http://127.0.0.1:5555');
    expect(u.searchParams.get('state')).toBe('ST');
  });

  it('Client-Daten werden geprüft', () => {
    expect(validClient(CLIENT)).toBe(true);
    expect(validClient({ id: 'abc', secret: 'x' })).toBe(false);
  });

  it('lokale Rückleitung: nimmt nur den Code mit dem richtigen state an (nur 127.0.0.1)', async () => {
    const w = await waitForCode('richtig', 5000);
    expect(w.redirectUri).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    await fetch(`${w.redirectUri}/?state=falsch&code=boese`);
    await fetch(`${w.redirectUri}/?state=richtig&code=CODE123`);
    expect(await w.code).toBe('CODE123');
  });

  it('Abbruch im Browser → verständliche Meldung', async () => {
    const w = await waitForCode('s', 5000);
    const p = w.code.catch((e) => e.message);
    await fetch(`${w.redirectUri}/?error=access_denied&state=s`);
    expect(await p).toMatch(/abgebrochen/);
  });

  it('Code-Tausch und automatische Erneuerung des Zugangs-Tokens', async () => {
    let saved: GoogleToken | null = { refresh_token: 'R1', access_token: 'alt', expires_at: Date.now() - 1 };
    const bodies: string[] = [];
    const fn = (async (_u: any, init?: RequestInit) => {
      bodies.push(String(init?.body));
      return Response.json({ access_token: 'NEU', expires_in: 3600, refresh_token: 'R2' });
    }) as typeof fetch;
    const auth = new GoogleAuth(fn, async () => CLIENT, async () => saved, async (t) => void (saved = t));
    const t = await auth.exchange(CLIENT, 'C', 'V', 'http://127.0.0.1:1');
    expect(t.refresh_token).toBe('R2');
    expect(bodies[0]).toContain('code_verifier=V');
    expect(await auth.accessToken()).toBe('NEU');
    expect(bodies[1]).toContain('grant_type=refresh_token');
    expect(saved!.access_token).toBe('NEU');
  });

  it('widerrufene Anmeldung → Token wird gelöscht, Hinweis auf neue Anmeldung', async () => {
    let saved: GoogleToken | null = { refresh_token: 'R', expires_at: 0 };
    const fn = (async () => Response.json({ error: 'invalid_grant' }, { status: 400 })) as typeof fetch;
    const auth = new GoogleAuth(fn, async () => CLIENT, async () => saved, async (t) => void (saved = t));
    await expect(auth.accessToken()).rejects.toThrow(/neu anmelden/);
    expect(saved).toBeNull();
  });
});

describe('Gmail', () => {
  const META = {
    id: 'm1',
    threadId: 't1',
    internalDate: String(Date.parse('2026-11-24T07:30:00Z')),
    labelIds: ['INBOX', 'UNREAD'],
    snippet: 'Ihre Rechnung f&uuml;r November &amp; mehr',
    payload: {
      headers: [
        { name: 'From', value: '"sim.de Kundenservice" <service@sim.de>' },
        { name: 'Subject', value: 'Ihre Rechnung' },
        { name: 'Message-ID', value: '<abc@sim.de>' }
      ]
    }
  };
  it('Kopfzeilen → Mail-Eintrag (Name, Adresse, ungelesen)', () => {
    expect(mapMail(META)).toMatchObject({ id: 'm1', threadId: 't1', from: 'sim.de Kundenservice', fromAddress: 'service@sim.de', subject: 'Ihre Rechnung', unread: true, messageId: '<abc@sim.de>' });
  });

  it('Text: text/plain bevorzugt, sonst HTML ohne Tags', () => {
    const plain = { payload: { mimeType: 'multipart/alternative', parts: [{ mimeType: 'text/plain', body: { data: b64u('Hallo Alex,\r\nIhre Rechnung.') } }, { mimeType: 'text/html', body: { data: b64u('<b>x</b>') } }] } };
    expect(mailText(plain)).toBe('Hallo Alex,\nIhre Rechnung.');
    const html = { payload: { mimeType: 'text/html', body: { data: b64u('<style>.a{}</style><p>Betrag: 19,99&nbsp;€</p><p>Danke &amp; Gruß</p>') } } };
    expect(mailText(html)).toMatch(/Betrag: 19,99/);
    expect(mailText(html)).toContain('Danke & Gruß');
    expect(mailText(html)).not.toContain('<');
  });

  it('E-Mail aufbauen: UTF-8-Betreff kodiert, Antwort-Kopfzeilen, Text lesbar', () => {
    const raw = buildRaw({ to: 'service@sim.de', subject: 'Beschwerde über Rechnung', body: 'Sehr geehrte Damen und Herren,\nbitte prüfen.', inReplyTo: '<abc@sim.de>' });
    const msg = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    expect(msg).toContain('To: service@sim.de');
    expect(msg).toMatch(/Subject: =\?UTF-8\?B\?/);
    expect(msg).toContain('In-Reply-To: <abc@sim.de>');
    const body = msg.split('\r\n\r\n')[1];
    expect(Buffer.from(body, 'base64').toString('utf8')).toBe('Sehr geehrte Damen und Herren,\r\nbitte prüfen.');
  });

  it('Posteingang laden (Liste + Details) mit Zugangs-Token im Header', async () => {
    const urls: string[] = [];
    const fn = (async (url: any, init?: RequestInit) => {
      urls.push(String(url));
      expect((init?.headers as any).Authorization).toBe('Bearer TOK');
      if (String(url).includes('/messages?')) return Response.json({ messages: [{ id: 'm1' }] });
      return Response.json(META);
    }) as typeof fetch;
    const auth = new GoogleAuth(fn, async () => CLIENT, async () => ({ refresh_token: 'R', access_token: 'TOK', expires_at: Date.now() + 3600_000 }), async () => undefined);
    const items = await new GmailClient(auth).inbox();
    expect(items[0].subject).toBe('Ihre Rechnung');
    expect(decodeURIComponent(urls[0])).toContain('q=in:inbox newer_than:3d');
  });

  it('Mail-Fragen erkennen und Posteingang für die KI aufbereiten', () => {
    expect(isMailQuestion('Habe ich neue Mails?')).toBe(true);
    expect(isMailQuestion('Was steht in meinem Posteingang?')).toBe(true);
    expect(isMailQuestion('Wer hat mir geschrieben?')).toBe(true);
    expect(isMailQuestion('Wie spät ist es?')).toBe(false);
    const t = mailForPrompt([mapMail(META)], 3, Date.parse('2026-11-24T09:00:00Z'));
    expect(t).toContain('ungelesen insgesamt: 3');
    expect(t).toContain('[id:m1] (UNGELESEN)');
    expect(t).toContain('<service@sim.de>');
  });
});

describe('Kalender eintragen', () => {
  it('Termin mit Uhrzeit (Zeitzone Berlin) und ganztägig', () => {
    expect(eventBody({ title: 'Zahnarzt', start: '2026-11-26T14:00', end: '2026-11-26T15:00', location: 'Praxis' })).toEqual({
      summary: 'Zahnarzt',
      location: 'Praxis',
      start: { dateTime: '2026-11-26T14:00:00', timeZone: 'Europe/Berlin' },
      end: { dateTime: '2026-11-26T15:00:00', timeZone: 'Europe/Berlin' }
    });
    expect(eventBody({ title: 'Urlaub', start: '2026-12-24', allDay: true })).toMatchObject({ start: { date: '2026-12-24' }, end: { date: '2026-12-25' } });
    expect(eventBody({ title: 'Kurz', start: '2026-11-26T14:00' }).end).toEqual({ dateTime: '2026-11-26T15:00:00', timeZone: 'Europe/Berlin' });
  });
});

describe('Vorschläge von Jarvis – Sicherheitsregeln', () => {
  it('Block wird als Vorschlag erkannt und aus dem Text entfernt', () => {
    const r = extractActions('Ich habe eine Antwort vorbereitet:\n```jarvis-aktion\n{"typ":"email","an":"service@sim.de","betreff":"Re: Rechnung","text":"Danke.","antwortAuf":"m1"}\n```\nBitte prüfen.');
    expect(r.clean).toBe('Ich habe eine Antwort vorbereitet:\n\nBitte prüfen.');
    expect(r.actions).toEqual([{ typ: 'email', an: 'service@sim.de', betreff: 'Re: Rechnung', text: 'Danke.', antwortAuf: 'm1' }]);
  });

  it('ungültige Vorschläge werden verworfen (keine Adresse, falsches Datum, Ende vor Start, kaputtes JSON, unbekannter Typ)', () => {
    expect(validateAction({ typ: 'email', an: 'kein-adresse', betreff: 'x', text: 'y' })).toBeNull();
    expect(validateAction({ typ: 'email', an: 'a@b.de', betreff: 'x', text: '   ' })).toBeNull();
    expect(validateAction({ typ: 'termin', titel: 'X', start: 'morgen 14 Uhr' })).toBeNull();
    expect(validateAction({ typ: 'termin', titel: 'X', start: '2026-11-26T15:00', ende: '2026-11-26T14:00' })).toBeNull();
    expect(validateAction({ typ: 'loeschen', id: 'm1' })).toBeNull();
    expect(validateAction({ typ: 'email', an: 'a@b.de, c@d.de', betreff: 'x', text: 'y' })).toBeNull(); // keine Sammel-Empfänger
    expect(extractActions('```jarvis-aktion\n{kaputt\n```').invalid).toBe(1);
  });

  it('Antwort-ID nur mit sicheren Zeichen; ganztags aus reinem Datum', () => {
    expect(validateAction({ typ: 'email', an: 'a@b.de', betreff: 'x', text: 'y', antwortAuf: '../etc' })).not.toHaveProperty('antwortAuf');
    expect(validateAction({ typ: 'termin', titel: 'Geburtstag', start: '2026-12-05' })).toMatchObject({ ganztags: true });
  });

  it('Anleitung für die KI: nur vorschlagen, nie selbst ausführen, keine Adressen erfinden', () => {
    const t = actionInstructions(new Date('2026-11-24T09:00:00Z'));
    expect(t).toMatch(/NIE selbst aus/);
    expect(t).toMatch(/Erfinde keine E-Mail-Adressen/);
    expect(t).toContain('jarvis-aktion');
  });
});
