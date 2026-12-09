import { describe, expect, it } from 'vitest';
import { GmailClient, GoogleAuth } from '../src/main/google';

const CLIENT = { id: 'x.apps.googleusercontent.com', secret: 's' };
const TOKEN = async () => ({ refresh_token: 'R', access_token: 'TOK', expires_at: Date.now() + 3600_000 });
const quota403 = () => Response.json({ error: { message: "Quota exceeded for quota metric 'Total Query Cost' and limit 'Units per minute per user' of service 'gmail.googleapis.com'" } }, { status: 403 });
const META = (id: string) => ({ id, threadId: id, labelIds: ['UNREAD', 'CATEGORY_PROMOTIONS'], internalDate: '1764900000000', payload: { headers: [{ name: 'From', value: 'Shop <news@shop.de>' }, { name: 'Subject', value: 'Sale' }, { name: 'List-Unsubscribe', value: '<https://shop.de/u>' }] } });

function auth(fn: typeof fetch) {
  const a = new GoogleAuth(fn, async () => CLIENT, TOKEN, async () => undefined);
  const waits: number[] = [];
  a.sleep = async (ms) => void waits.push(ms);
  return { a, waits };
}

describe('0.76.2 Google bremst – ehrlich melden und langsamer wiederholen', () => {
  it('403 „Quota exceeded … per minute“ wird wiederholt und klappt dann', async () => {
    let n = 0;
    const { a, waits } = auth((async () => (++n <= 2 ? quota403() : Response.json({ ok: 1 }))) as typeof fetch);
    expect(await a.api('https://gmail.googleapis.com/x', {}, 'Gmail')).toEqual({ ok: 1 });
    expect(waits).toEqual([5000, 15000]);
  });
  it('bleibt es gebremst: ehrliche Meldung statt „Zugriff verweigert / API aktiviert?“', async () => {
    const { a, waits } = auth((async () => quota403()) as typeof fetch);
    await expect(a.api('https://gmail.googleapis.com/x', {}, 'Gmail')).rejects.toThrow(/Google bremst gerade/);
    expect(waits).toHaveLength(4);
    const { a: b } = auth((async () => quota403()) as typeof fetch);
    await expect(b.api('https://gmail.googleapis.com/x', {}, 'Gmail')).rejects.not.toThrow(/aktiviert/);
  });
  it('Senden/Speichern (POST) wird nie automatisch wiederholt', async () => {
    let n = 0;
    const { a, waits } = auth((async () => (n++, new Response('{}', { status: 429 }))) as typeof fetch);
    await expect(a.api('https://gmail.googleapis.com/send', { method: 'POST' }, 'Gmail')).rejects.toThrow(/bremst/);
    expect(n).toBe(1);
    expect(waits).toEqual([]);
  });
  it('echter „Zugriff verweigert“ (API aus) bleibt als solcher erkennbar', async () => {
    const { a } = auth((async () => Response.json({ error: { message: 'Gmail API has not been used in project 1 before or it is disabled.' } }, { status: 403 })) as typeof fetch);
    await expect(a.api('https://gmail.googleapis.com/x', {}, 'Gmail')).rejects.toThrow(/Zugriff verweigert/);
  });
  it('Postfach-Kopfzeilen: gedrosselt, mit Abmelde-Kopfzeile, eine Bremse unterwegs wird überstanden', async () => {
    let hit = 0;
    const fn = (async (url: any) => {
      const u = String(url);
      if (u.includes('/messages?')) return Response.json({ messages: Array.from({ length: 6 }, (_, i) => ({ id: 'm' + i })) });
      if (u.includes('/m3?') && hit++ === 0) return quota403();
      return Response.json(META(u.match(/messages\/(m\d)/)![1]));
    }) as typeof fetch;
    const { a } = auth(fn);
    const t0 = Date.now();
    const heads = await new GmailClient(a).heads(90, 400, undefined, 20);
    expect(heads).toHaveLength(6);
    expect(heads[0]).toMatchObject({ fromAddress: 'news@shop.de', unsubscribe: '<https://shop.de/u>', unread: true });
    expect(heads[0].labels).toContain('CATEGORY_PROMOTIONS');
    expect(Date.now() - t0).toBeGreaterThanOrEqual(90); // 6 Anfragen mit 20 ms Abstand
  });
});

import { gmailCost, UnitBudget } from '../src/main/google';
describe('0.76.4 Gmail-Budget (6.000 Einheiten/Minute pro Nutzer laut Google)', () => {
  it('Kosten wie bei Google', () => {
    const G = 'https://gmail.googleapis.com/gmail/v1/users/me';
    expect(gmailCost(`${G}/messages?q=x&maxResults=10`)).toBe(5);
    expect(gmailCost(`${G}/messages/abc?format=metadata&metadataHeaders=From`)).toBe(20);
    expect(gmailCost(`${G}/messages/abc?format=full`)).toBe(60);
    expect(gmailCost(`${G}/messages/send`, { method: 'POST' })).toBe(100);
    expect(gmailCost(`${G}/profile`)).toBe(1);
  });
  it('wartet, statt über 4.800 Einheiten pro Minute zu gehen', async () => {
    let t = 0;
    const waits: number[] = [];
    const b = new UnitBudget(4800, 60_000, () => t, async (ms) => void (waits.push(ms), (t += ms)));
    for (let i = 0; i < 240; i++) await b.take(20); // 4.800 – passt genau
    expect(waits).toEqual([]);
    await b.take(20); // 241. Anfrage muss warten, bis die erste aus dem Fenster fällt
    expect(waits.length).toBe(1);
    expect(t).toBeGreaterThanOrEqual(60_000);
    expect(b.used()).toBeLessThanOrEqual(4800);
  });
  it('alle Gmail-Anfragen laufen über das Budget, andere Google-Dienste nicht', async () => {
    const fn = (async () => Response.json({ ok: 1 })) as typeof fetch;
    const a = new GoogleAuth(fn, async () => CLIENT, TOKEN, async () => undefined);
    const booked: number[] = [];
    a.gmailBudget = { take: async (u: number) => void booked.push(u) } as unknown as UnitBudget;
    await a.api('https://gmail.googleapis.com/gmail/v1/users/me/messages/x?format=full', {}, 'Gmail');
    await a.api('https://www.googleapis.com/calendar/v3/calendars/primary/events', {}, 'Kalender');
    expect(booked).toEqual([60]);
  });
});
