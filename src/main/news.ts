// Nachrichten (tagesschau.de, offener RSS-Feed) und „Was war heute in der Geschichte?“ (Wikipedia).
// Beides kostenlos und ohne Schlüssel. Gesendet wird nur eine Abfrage mit allgemeiner App-Kennung –
// keine Gesprächsinhalte, keine persönlichen Daten. Offline: zuletzt geladener Stand aus dem Zwischenspeicher.
import fs from 'node:fs';
import type { FetchFn } from './providers/types';
import { readJsonFile } from './safeWrite';

export const TAGESSCHAU_RSS = 'https://www.tagesschau.de/index~rss2.xml';
export const wikiOnThisDayUrl = (d: Date, kind: 'selected' | 'events' = 'selected') =>
  `https://api.wikimedia.org/feed/v1/wikipedia/de/onthisday/${kind}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
const UA = { 'User-Agent': 'HabibiJarvis/1.0 (privater Desktop-Assistent)', Accept: 'application/json, application/xml;q=0.9, */*;q=0.5' };

export interface Headline {
  title: string;
  link: string;
  summary: string;
  date: number;
}
export interface HistoryEvent {
  year: number;
  text: string;
}
export interface NewsInfo {
  items: Headline[];
  fetchedAt: number;
  stale: boolean;
  error?: string;
}

const ENT: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', shy: '' };
export function decodeEntities(s: string) {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&([a-z]+);/gi, (m, n) => ENT[n.toLowerCase()] ?? m);
}

const tag = (block: string, name: string) => {
  const m = block.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`, 'i'));
  return m ? decodeEntities(m[1].replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim() : '';
};

/** RSS → Schlagzeilen (ohne Videos, Livestreams und Einträge ohne Text) */
export function parseRss(xml: string, max = 10): Headline[] {
  const out: Headline[] = [];
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/gi)) {
    const b = m[1];
    const title = tag(b, 'title');
    const link = tag(b, 'link');
    const summary = tag(b, 'description');
    if (!title || !/^https:\/\/www\.tagesschau\.de\//.test(link)) continue;
    if (/\/(video|multimedia|audio|livestream)/i.test(link) || /^livestream/i.test(title)) continue;
    if (!summary || summary === title) continue;
    out.push({ title, link, summary: summary.slice(0, 400), date: Date.parse(tag(b, 'pubDate')) || 0 });
    if (out.length >= max) break;
  }
  return out;
}

/** Wikipedia „An diesem Tag“ → Ereignisse (neueste zuerst, ohne doppelte Jahre im Überblick) */
export function parseOnThisDay(json: any, max = 12): HistoryEvent[] {
  const list: any[] = Array.isArray(json?.selected) ? json.selected : Array.isArray(json?.events) ? json.events : [];
  return list
    .filter((e) => Number.isFinite(Number(e?.year)) && typeof e?.text === 'string')
    .map((e) => ({ year: Number(e.year), text: String(e.text).replace(/\s+/g, ' ').trim() }))
    .sort((a, b) => b.year - a.year)
    .slice(0, max);
}

const NEWS_WORDS = /\b(nachrichten|schlagzeilen?|tagesschau|news|neuigkeiten|was gibt('?s| es) neues|was ist (heute )?passiert|was ist los in der welt|aktuelle(n)? (lage|meldungen))\b/i;
export const isNewsQuestion = (t: string) => NEWS_WORDS.test(t);
const HISTORY_WORDS = /\b(heute in der geschichte|an diesem tag|was (war|geschah|passierte) (heute|am heutigen tag) (in der geschichte|vor)|was war heute (früher|in der geschichte)|historische(s|n)? ereignis\w*|geschichte heute|jahrestag\w* heute)\b/i;
export const isHistoryQuestion = (t: string) => HISTORY_WORDS.test(t);

export function newsForPrompt(n: NewsInfo | null, max = 6) {
  if (!n || !n.items.length) return `Nachrichten: ${n?.error ?? 'gerade nicht abrufbar'}. Sag das ehrlich, erfinde keine Meldungen.`;
  const when = new Date(n.fetchedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return [
    `Aktuelle Schlagzeilen von tagesschau.de (Stand ${when}${n.stale ? ', offline – nicht ganz aktuell' : ''}). Nenne die Quelle „Tagesschau“, fasse neutral zusammen, erfinde nichts dazu:`,
    ...n.items.slice(0, max).map((h, i) => `${i + 1}. ${h.title} – ${h.summary}`)
  ].join('\n');
}

export function historyForPrompt(ev: HistoryEvent[] | null, d = new Date(), max = 8) {
  const day = d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
  if (!ev || !ev.length) return `Geschichte: Für den ${day} konnte ich gerade nichts bei Wikipedia abrufen. Sag das ehrlich.`;
  return [
    `Was am ${day} in der Geschichte geschah (Quelle: Wikipedia, CC BY-SA). Wähle 2–3 interessante Ereignisse, nenne jeweils das Jahr, erfinde nichts dazu:`,
    ...ev.slice(0, max).map((e) => `- ${e.year}: ${e.text}`)
  ].join('\n');
}

const firstSentence = (s: string) => (s.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? s).trim();

/** Offline-Antwort ohne KI: Schlagzeilen wörtlich (schnell, nichts erfunden) */
export function newsSpoken(n: NewsInfo, max = 5) {
  if (!n.items.length) return `Die Nachrichten kann ich gerade nicht abrufen${n.error ? ` (${n.error})` : ''}.`;
  const when = new Date(n.fetchedAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return [
    `Die Tagesschau meldet${n.stale ? ` (Stand ${when}, ich bin gerade offline)` : ''}:`,
    ...n.items.slice(0, max).map((h, i) => `${i + 1}. ${h.title}. ${firstSentence(h.summary)}`)
  ].join('\n');
}

/** Offline-Antwort ohne KI: drei Ereignisse quer durch die Zeit */
export function historySpoken(ev: HistoryEvent[] | null, d = new Date(), count = 3) {
  const day = d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' });
  if (!ev || !ev.length) return `Zum ${day} habe ich gerade keine Einträge aus Wikipedia.`;
  const pick =
    ev.length <= count ? ev : [ev[0], ...Array.from({ length: count - 1 }, (_, i) => ev[Math.round(((i + 1) * (ev.length - 1)) / (count - 1))])];
  const uniq = pick.filter((e, i, a) => a.indexOf(e) === i);
  return [`Heute vor vielen Jahren – am ${day}:`, ...uniq.map((e) => `${e.year}: ${e.text}`), '(Quelle: Wikipedia)'].join('\n');
}

interface Cache {
  news?: NewsInfo;
  history?: { day: string; events: HistoryEvent[] };
}

export class NewsService {
  constructor(
    private fetchFn: FetchFn,
    private cacheFile: string,
    private maxAgeMs = 20 * 60_000
  ) {}

  private read(): Cache {
    try {
      return readJsonFile(this.cacheFile);
    } catch {
      return {};
    }
  }
  private write(c: Cache) {
    try {
      fs.writeFileSync(this.cacheFile, JSON.stringify(c));
    } catch {
      /* Zwischenspeicher ist nur ein Komfort */
    }
  }

  /** Schlagzeilen (alle 20 min neu, offline aus dem Zwischenspeicher) */
  async headlines(force = false, now = Date.now()): Promise<NewsInfo> {
    const c = this.read();
    if (!force && c.news && now - c.news.fetchedAt < this.maxAgeMs) return { ...c.news, stale: false };
    try {
      const res = await this.fetchFn(TAGESSCHAU_RSS, { headers: UA, signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`tagesschau.de antwortet mit ${res.status}`);
      const items = parseRss(await res.text());
      if (!items.length) throw new Error('keine Meldungen im Feed');
      const news: NewsInfo = { items, fetchedAt: now, stale: false };
      this.write({ ...c, news });
      return news;
    } catch (e) {
      if (c.news) return { ...c.news, stale: true };
      return { items: [], fetchedAt: now, stale: true, error: 'Nachrichten gerade nicht abrufbar (' + (e as Error).message + ')' };
    }
  }

  /** „Was war heute in der Geschichte?“ (einmal pro Tag geladen) */
  async onThisDay(d = new Date()): Promise<HistoryEvent[] | null> {
    const c = this.read();
    const day = d.toDateString();
    if (c.history?.day === day && c.history.events.length) return c.history.events;
    for (const kind of ['selected', 'events'] as const) {
      try {
        const res = await this.fetchFn(wikiOnThisDayUrl(d, kind), { headers: UA, signal: AbortSignal.timeout(10_000) });
        if (!res.ok) continue;
        const events = parseOnThisDay(await res.json());
        if (events.length) {
          this.write({ ...this.read(), history: { day, events } });
          return events;
        }
      } catch {
        /* nächste Quelle versuchen */
      }
    }
    return null;
  }
}
