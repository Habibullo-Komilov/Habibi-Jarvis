// Nachrichten (Tagesschau-RSS) und „Was war heute in der Geschichte?“ (Wikipedia) – 0.16.0
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  decodeEntities,
  historyForPrompt,
  isHistoryQuestion,
  isNewsQuestion,
  NewsService,
  newsForPrompt,
  parseOnThisDay,
  parseRss,
  wikiOnThisDayUrl,
  newsSpoken,
  historySpoken
} from '../src/main/news';
import { morningInstructions } from '../src/shared/routines';

const RSS = `<?xml version='1.0' encoding='UTF-8'?><rss><channel><title>tagesschau.de</title>
<item><title>&quot;Zutiefst schockierend&quot; - Mehr F&#228;lle</title><link>https://www.tagesschau.de/inland/gewalt-100.html</link>
<description>Fast 198.000 Frauen &amp; Mädchen …</description><pubDate>Tue, 24 Nov 2026 14:31:58 +0100</pubDate></item>
<item><title>Livestream: Die Nachrichten auf tagesschau24</title><link>https://www.tagesschau.de/multimedia/livestreams/x.html</link><description>Programm</description></item>
<item><title>Video: Haushalt</title><link>https://www.tagesschau.de/video/video-1.html</link><description>Video: Haushalt</description></item>
<item><title>Bundestag beschließt Haushalt</title><link>https://www.tagesschau.de/inland/haushalt-102.html</link><description><![CDATA[<p>Der Bundestag hat den <b>Haushalt</b> beschlossen.</p>]]></description></item>
<item><title>Fremde Seite</title><link>https://example.com/x</link><description>x</description></item>
</channel></rss>`;

const WIKI = {
  selected: [
    { year: 1859, text: 'Charles Darwin veröffentlicht „Über die Entstehung der Arten“.' },
    { year: 2011, text: 'Erste Folge von The Voice of Germany.' },
    { text: 'ohne Jahr' }
  ]
};

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-news-')), 'news-cache.json');
const ok = (body: string) => new Response(body, { status: 200 });

describe('Tagesschau-RSS lesen', () => {
  it('nur echte Meldungen, Text bereinigt', () => {
    const items = parseRss(RSS);
    expect(items.map((i) => i.title)).toEqual(['"Zutiefst schockierend" - Mehr Fälle', 'Bundestag beschließt Haushalt']);
    expect(items[0].summary).toBe('Fast 198.000 Frauen & Mädchen …');
    expect(items[1].summary).toBe('Der Bundestag hat den Haushalt beschlossen.');
    expect(items[0].date).toBe(Date.parse('Tue, 24 Nov 2026 14:31:58 +0100'));
  });
  it('HTML-Zeichen', () => {
    expect(decodeEntities('&quot;A&quot; &amp; &#252; &#x2013; &nbsp;x')).toBe('"A" & ü –  x'.replace(' ', ' '));
  });
});

describe('Wikipedia „An diesem Tag“', () => {
  it('Ereignisse mit Jahr, neueste zuerst', () => {
    expect(parseOnThisDay(WIKI)).toEqual([
      { year: 2011, text: 'Erste Folge von The Voice of Germany.' },
      { year: 1859, text: 'Charles Darwin veröffentlicht „Über die Entstehung der Arten“.' }
    ]);
    expect(parseOnThisDay({ events: [{ year: 2000, text: 'X' }] })).toEqual([{ year: 2000, text: 'X' }]);
    expect(parseOnThisDay(null)).toEqual([]);
  });
  it('Adresse mit Monat und Tag', () => {
    expect(wikiOnThisDayUrl(new Date(2026, 0, 5))).toBe('https://api.wikimedia.org/feed/v1/wikipedia/de/onthisday/selected/01/05');
  });
});

describe('Fragen erkennen', () => {
  it('Nachrichten', () => {
    for (const t of ['Was gibt es Neues?', 'Lies mir die Nachrichten vor', 'Was sind die Schlagzeilen?', 'Was sagt die Tagesschau?']) expect(isNewsQuestion(t), t).toBe(true);
    expect(isNewsQuestion('Hast du neue Mails?')).toBe(false);
  });
  it('Geschichte', () => {
    for (const t of ['Was war heute in der Geschichte?', 'Was geschah heute in der Geschichte?', 'Was ist an diesem Tag passiert?']) expect(isHistoryQuestion(t), t).toBe(true);
    expect(isHistoryQuestion('Erzähl mir eine Geschichte')).toBe(false);
  });
});

describe('Dienst mit Zwischenspeicher', () => {
  it('lädt, speichert und nutzt offline den letzten Stand', async () => {
    const file = tmp();
    let calls = 0;
    const online = new NewsService(async () => (calls++, ok(RSS)), file);
    const a = await online.headlines(false, 1_000_000);
    expect(a.items).toHaveLength(2);
    await online.headlines(false, 1_000_000 + 60_000); // innerhalb 20 min → kein neuer Abruf
    expect(calls).toBe(1);
    const offline = new NewsService(async () => {
      throw new Error('offline');
    }, file);
    const b = await offline.headlines(true, 9_000_000);
    expect(b.stale).toBe(true);
    expect(b.items).toHaveLength(2);
    expect(newsForPrompt(b)).toMatch(/offline – nicht ganz aktuell/);
  });
  it('ohne Netz und ohne Speicher: ehrliche Meldung', async () => {
    const s = new NewsService(async () => new Response('', { status: 503 }), tmp());
    const n = await s.headlines();
    expect(n.items).toEqual([]);
    expect(newsForPrompt(n)).toMatch(/erfinde keine Meldungen/);
  });
  it('Geschichte einmal pro Tag, Ersatzquelle „events“', async () => {
    const urls: string[] = [];
    const s = new NewsService(async (u: any) => {
      urls.push(String(u));
      return String(u).includes('/selected/') ? new Response('{}', { status: 404 }) : ok(JSON.stringify({ events: WIKI.selected }));
    }, tmp());
    const d = new Date(2026, 10, 24);
    expect(await s.onThisDay(d)).toHaveLength(2);
    await s.onThisDay(d);
    expect(urls.filter((u) => u.includes('/events/'))).toHaveLength(1);
    expect(historyForPrompt(await s.onThisDay(d), d)).toMatch(/24\. November.*Wikipedia/s);
  });
});

describe('Offline-Antworten direkt aus der Quelle', () => {
  it('Schlagzeilen wörtlich mit erstem Satz', () => {
    const t = newsSpoken({ items: parseRss(RSS), fetchedAt: 0, stale: false });
    expect(t).toMatch(/^Die Tagesschau meldet:/);
    expect(t).toContain('2. Bundestag beschließt Haushalt. Der Bundestag hat den Haushalt beschlossen.');
    expect(newsSpoken({ items: [], fetchedAt: 0, stale: true, error: 'offline' })).toMatch(/nicht abrufen/);
  });
  it('drei Ereignisse quer durch die Zeit, mit Quelle', () => {
    const ev = [2020, 1990, 1950, 1900, 1800, 1700].map((y) => ({ year: y, text: `Ereignis ${y}` }));
    const t = historySpoken(ev, new Date(2026, 10, 24));
    expect(t).toContain('24. November');
    expect(t).toContain('2020: Ereignis 2020');
    expect(t).toContain('1700: Ereignis 1700');
    expect(t.split('\n').filter((l) => /^\d{4}:/.test(l))).toHaveLength(3);
    expect(t).toContain('Wikipedia');
  });
});

describe('Morgen-Briefing', () => {
  it('enthält jetzt die Schlagzeilen', () => {
    expect(morningInstructions()).toMatch(/Schlagzeilen der Tagesschau/);
  });
});
