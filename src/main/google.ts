// Google-Konto: Anmeldung (OAuth 2.0 für Desktop-Apps mit PKCE), Gmail und Google Kalender.
// - Die Anmeldung läuft im normalen Browser des Benutzers – Jarvis sieht nie das Google-Passwort.
// - Client-ID/-Geheimnis (aus dem eigenen Google-Cloud-Projekt des Benutzers) und das Anmelde-Token liegen
//   verschlüsselt im Windows-Tresor (DPAPI).
// - Rechte: Gmail lesen, Entwürfe/Senden (gmail.compose), Kalendertermine (calendar.events), YouTube hochladen + lesen (0.68). Kein Löschen.
// - Schreibende Aktionen (Senden, Entwurf, Termin) werden NUR ausgeführt, wenn der Benutzer in der App klickt.
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { FetchFn } from './providers/types';
import type { MailItem } from '../shared/types';
import { YT_SCOPES } from '../shared/youtube';
import type { MailHead } from '../shared/mailbox';
import { mailHtml, mailPlain } from '../shared/mailFormat';

export const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.compose',
  'https://www.googleapis.com/auth/calendar.events',
  // 0.68: YouTube – Videos hochladen (nur nach Klick) und eigenen Kanal lesen
  ...YT_SCOPES,
  // 0.81: Sicherung in Google Drive – nur Dateien, die Jarvis selbst anlegt (drive.file), Hochladen nur nach Klick
  'https://www.googleapis.com/auth/drive.file'
];
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const GMAIL = 'https://gmail.googleapis.com/gmail/v1/users/me';
const CAL = 'https://www.googleapis.com/calendar/v3/calendars/primary/events';

export interface GoogleClient {
  id: string;
  secret: string;
}
export interface GoogleToken {
  refresh_token: string;
  access_token?: string;
  expires_at?: number;
  email?: string;
  /** 0.68: tatsächlich erteilte Rechte (von Google gemeldet) */
  scope?: string;
}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function pkce() {
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function authUrl(client: GoogleClient, redirectUri: string, challenge: string, state: string) {
  const q = new URLSearchParams({
    client_id: client.id,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'offline',
    prompt: 'consent',
    state
  });
  return `${AUTH_URL}?${q.toString()}`;
}

export function validClient(c: Partial<GoogleClient>): c is GoogleClient {
  return !!c.id && /^[\w-]+\.apps\.googleusercontent\.com$/.test(c.id.trim()) && !!c.secret && c.secret.trim().length >= 10;
}

/** Wartet lokal (nur 127.0.0.1) auf die Rückleitung von Google nach der Anmeldung. */
export function waitForCode(state: string, timeoutMs = 5 * 60_000): Promise<{ redirectUri: string; code: Promise<string>; close: () => void }> {
  return new Promise((resolveStart, rejectStart) => {
    let done: (c: string) => void, fail: (e: Error) => void;
    const code = new Promise<string>((res, rej) => {
      done = res;
      fail = rej;
    });
    const server = http.createServer((req, res) => {
      const u = new URL(req.url ?? '/', 'http://127.0.0.1');
      const ok = u.searchParams.get('state') === state && !!u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<html><body style="font-family:Segoe UI;background:#000;color:#38d6ff;padding:40px"><h2>HABIBI JARVIS</h2><p>${
          ok ? 'Anmeldung erfolgreich. Du kannst dieses Fenster schließen.' : 'Anmeldung abgebrochen oder fehlgeschlagen.'
        }</p></body></html>`
      );
      if (u.searchParams.get('error')) fail(new Error('Anmeldung bei Google abgebrochen.'));
      else if (ok) done(u.searchParams.get('code')!);
      else return; // z. B. favicon
      setTimeout(() => server.close(), 100);
    });
    server.on('error', rejectStart);
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      const timer = setTimeout(() => {
        fail(new Error('Zeit für die Google-Anmeldung abgelaufen (5 Minuten).'));
        server.close();
      }, timeoutMs);
      code.finally(() => clearTimeout(timer)).catch(() => undefined);
      resolveStart({ redirectUri: `http://127.0.0.1:${port}`, code, close: () => server.close() });
    });
  });
}

async function googleError(res: Response, what: string): Promise<Error> {
  let msg = '';
  try {
    const j: any = await res.json();
    msg = j?.error?.message ?? j?.error_description ?? j?.error ?? '';
  } catch {
    /* egal */
  }
  if (res.status === 401 || /invalid_grant/i.test(msg)) return Object.assign(new Error(`${what}: Die Google-Anmeldung ist abgelaufen oder wurde widerrufen. Bitte unter ⚙ Einstellungen neu anmelden.`), { reauth: true });
  // 0.76.2: Google bremst (Anfragen pro Minute) – kommt als 429 ODER als 403 „Quota exceeded … per minute“. Kein Einrichtungsfehler!
  if (res.status === 429 || (res.status === 403 && /quota|rate ?limit|ratelimitexceeded|userratelimitexceeded/i.test(msg)))
    return Object.assign(new Error(`${what}: Google bremst gerade – zu viele Anfragen in kurzer Zeit. Bitte in einer Minute noch einmal versuchen.`), {
      rateLimited: true,
      retryAfterMs: Math.min(30_000, (Number(res.headers.get('retry-after')) || 0) * 1000)
    });
  if (res.status === 403) return new Error(`${what}: Zugriff verweigert. Ist die passende API (Gmail, Kalender bzw. YouTube Data API v3) im Google-Cloud-Projekt aktiviert? (${msg})`);
  if (res.status === 429) return new Error(`${what}: Zu viele Anfragen – bitte kurz warten.`);
  return new Error(`${what}: Fehler ${res.status}${msg ? ` (${msg})` : ''}`);
}

/**
 * 0.76.4: Gmail-Budget für ALLE Gmail-Anfragen zusammen. Google erlaubt pro Nutzer 6.000 Einheiten pro Minute
 * (messages.get = 20, mit format=full 60, messages.list = 5 – Stand der Google-Seite „Usage limits“, Dez. 2026).
 * Wir bleiben bei 80 % davon; was nicht passt, wartet, bis ältere Anfragen aus dem 60-s-Fenster fallen.
 */
export const GMAIL_UNITS_PER_MIN = 4800;
export function gmailCost(url: string, init: RequestInit = {}): number {
  const m = (init.method ?? 'GET').toUpperCase();
  if (/\/messages\/send/.test(url)) return 100;
  if (/\/drafts/.test(url) && m !== 'GET') return 10;
  if (/\/messages\?/.test(url) || /\/messages$/.test(url)) return 5;
  if (/\/messages\/[^/?]+\?.*format=(full|raw)/.test(url)) return 60;
  if (/\/messages\/[^/?]+/.test(url)) return 20;
  if (/\/(profile|labels)/.test(url)) return 1;
  return 20;
}
export class UnitBudget {
  private log: { at: number; units: number }[] = [];
  constructor(
    private limit = GMAIL_UNITS_PER_MIN,
    private windowMs = 60_000,
    private now = () => Date.now(),
    private sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
  ) {}
  used() {
    const t = this.now();
    this.log = this.log.filter((e) => t - e.at < this.windowMs);
    return this.log.reduce((s, e) => s + e.units, 0);
  }
  /** wartet, bis `units` ins Budget passen, und bucht sie dann */
  async take(units: number) {
    for (;;) {
      if (this.used() + units <= this.limit || !this.log.length) {
        this.log.push({ at: this.now(), units });
        return;
      }
      await this.sleep(Math.max(50, this.windowMs - (this.now() - this.log[0].at) + 20));
    }
  }
}

/** Holt Zugangs-Token (mit automatischer Erneuerung über das Refresh-Token). */
export class GoogleAuth {
  constructor(
    private fetchFn: FetchFn,
    private loadClient: () => Promise<GoogleClient | null>,
    private loadToken: () => Promise<GoogleToken | null>,
    private saveToken: (t: GoogleToken | null) => Promise<void>
  ) {}

  async exchange(client: GoogleClient, code: string, verifier: string, redirectUri: string): Promise<GoogleToken> {
    const res = await this.fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: client.id,
        client_secret: client.secret,
        code,
        code_verifier: verifier,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri
      }).toString()
    });
    if (!res.ok) throw await googleError(res, 'Google-Anmeldung');
    const j: any = await res.json();
    if (!j.refresh_token) throw new Error('Google hat kein dauerhaftes Anmelde-Token geliefert. Bitte erneut anmelden.');
    return { refresh_token: j.refresh_token, access_token: j.access_token, expires_at: Date.now() + (j.expires_in ?? 3600) * 1000, scope: typeof j.scope === 'string' ? j.scope : undefined };
  }

  async accessToken(): Promise<string> {
    const t = await this.loadToken();
    if (!t) throw new Error('Kein Google-Konto verbunden (⚙ Einstellungen → Allgemein → Google-Konto).');
    if (t.access_token && (t.expires_at ?? 0) > Date.now() + 60_000) return t.access_token;
    const c = await this.loadClient();
    if (!c) throw new Error('Google-Zugangsdaten fehlen.');
    const res = await this.fetchFn(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: c.id, client_secret: c.secret, refresh_token: t.refresh_token, grant_type: 'refresh_token' }).toString()
    });
    if (!res.ok) {
      const e = await googleError(res, 'Google');
      if ((e as { reauth?: boolean }).reauth) await this.saveToken(null);
      throw e;
    }
    const j: any = await res.json();
    const next = { ...t, access_token: j.access_token, expires_at: Date.now() + (j.expires_in ?? 3600) * 1000 };
    await this.saveToken(next);
    return next.access_token!;
  }

  async revoke() {
    const t = await this.loadToken();
    if (t) {
      try {
        await this.fetchFn(`${REVOKE_URL}?token=${encodeURIComponent(t.refresh_token)}`, { method: 'POST' });
      } catch {
        /* offline – Token wird trotzdem gelöscht */
      }
    }
    await this.saveToken(null);
  }

  /** Wartezeiten beim Wiederholen nach „Google bremst“ (nur Lese-Anfragen) – im Test austauschbar */
  // 0.76.4: Googles Bremse gilt pro Minute → länger warten (zusammen knapp zwei Minuten)
  retryDelays = [5000, 15000, 30000, 60000];
  sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  /** gemeinsames Gmail-Budget (alle Gmail-Anfragen dieser App) */
  gmailBudget = new UnitBudget();

  async api(url: string, init: RequestInit = {}, what = 'Google') {
    // 0.76.2: Lese-Anfragen (GET) bei „Google bremst“ automatisch etwas später wiederholen; Senden/Speichern nie automatisch wiederholen
    const canRetry = !init.method || init.method.toUpperCase() === 'GET';
    const gmailUnits = /gmail\.googleapis\.com/.test(url) ? gmailCost(url, init) : 0;
    for (let attempt = 0; ; attempt++) {
      if (gmailUnits) await this.gmailBudget.take(gmailUnits);
      const tok = await this.accessToken();
      let res: Response;
      try {
        res = await this.fetchFn(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${tok}` }, signal: AbortSignal.timeout(15000) });
      } catch {
        throw new Error(`${what}: keine Internetverbindung.`);
      }
      if (res.ok) return res.json() as Promise<any>;
      const err = (await googleError(res, what)) as Error & { rateLimited?: boolean; retryAfterMs?: number };
      if (!err.rateLimited || !canRetry || attempt >= this.retryDelays.length) throw err;
      await this.sleep(Math.max(err.retryAfterMs ?? 0, this.retryDelays[attempt]));
    }
  }
}

// ---------- Gmail ----------
const header = (m: any, name: string) =>
  (m?.payload?.headers ?? []).find((h: any) => String(h.name).toLowerCase() === name.toLowerCase())?.value ?? '';

export function mapMail(m: any): MailItem {
  const from = header(m, 'From');
  const fm = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  return {
    id: String(m.id),
    threadId: String(m.threadId ?? m.id),
    from: fm ? fm[1].trim() || fm[2] : from,
    fromAddress: fm ? fm[2] : from,
    subject: header(m, 'Subject') || '(kein Betreff)',
    date: Number(m.internalDate) || Date.parse(header(m, 'Date')) || 0,
    snippet: decodeEntities(String(m.snippet ?? '')),
    unread: (m.labelIds ?? []).includes('UNREAD'),
    messageId: header(m, 'Message-ID') || undefined
  };
}

function decodeEntities(s: string) {
  return s.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

/** Klartext aus einer Gmail-Nachricht (text/plain bevorzugt, sonst HTML ohne Tags). */
export function mailText(m: any, max = 4000): string {
  const parts: any[] = [];
  const walk = (p: any) => {
    if (!p) return;
    parts.push(p);
    (p.parts ?? []).forEach(walk);
  };
  walk(m?.payload);
  const dec = (d?: string) => (d ? Buffer.from(d.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8') : '');
  const plain = parts.find((p) => p.mimeType === 'text/plain' && p.body?.data);
  let text = plain ? dec(plain.body.data) : '';
  if (!text) {
    const html = parts.find((p) => p.mimeType === 'text/html' && p.body?.data);
    text = html
      ? decodeEntities(
          dec(html.body.data)
            .replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ')
            .replace(/<br\s*\/?>|<\/p>|<\/div>/gi, '\n')
            .replace(/<[^>]+>/g, ' ')
        )
      : '';
  }
  text = text.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  return text.length > max ? text.slice(0, max) + ' …' : text;
}

/** RFC-2822-Nachricht (UTF-8, Betreff kodiert, optional als Antwort) → Base64url für die Gmail-API. */
export function buildRaw(o: { to: string; subject: string; body: string; from?: string; inReplyTo?: string; formatted?: boolean; signature?: string }) {
  // 0.81: formatiert = Text- UND HTML-Teil (fett, Listen, Links, Signatur); sonst wie bisher reiner Text
  if (o.formatted) return buildRawFormatted(o);
  const enc = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`);
  const lines = [
    `To: ${o.to}`,
    ...(o.from ? [`From: ${o.from}`] : []),
    `Subject: ${enc(o.subject)}`,
    'MIME-Version: 1.0',
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    ...(o.inReplyTo ? [`In-Reply-To: ${o.inReplyTo}`, `References: ${o.inReplyTo}`] : []),
    '',
    Buffer.from(o.body.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64')
  ];
  return b64url(Buffer.from(lines.join('\r\n'), 'utf8'));
}

function buildRawFormatted(o: { to: string; subject: string; body: string; from?: string; inReplyTo?: string; signature?: string }) {
  const enc = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, 'utf8').toString('base64')}?=`);
  const b64 = (s: string) => (Buffer.from(s.replace(/\r?\n/g, '\r\n'), 'utf8').toString('base64').match(/.{1,76}/g) ?? []).join('\r\n');
  const boundary = 'jarvis_' + Math.random().toString(36).slice(2, 12);
  const lines = [
    `To: ${o.to}`,
    ...(o.from ? [`From: ${o.from}`] : []),
    `Subject: ${enc(o.subject)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ...(o.inReplyTo ? [`In-Reply-To: ${o.inReplyTo}`, `References: ${o.inReplyTo}`] : []),
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(mailPlain(o.body, o.signature)),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    b64(mailHtml(o.body, o.signature)),
    `--${boundary}--`,
    ''
  ];
  return b64url(Buffer.from(lines.join('\r\n'), 'utf8'));
}

export const validEmail = (s: string) => /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(s.trim());

export class GmailClient {
  constructor(private auth: GoogleAuth) {}

  async email(): Promise<string> {
    return (await this.auth.api(`${GMAIL}/profile`, {}, 'Gmail')).emailAddress;
  }

  /** Posteingang der letzten Tage (nur Kopfzeilen + Vorschau). */
  async inbox(max = 12, query = 'in:inbox newer_than:3d'): Promise<MailItem[]> {
    const list = await this.auth.api(`${GMAIL}/messages?q=${encodeURIComponent(query)}&maxResults=${max}`, {}, 'Gmail');
    const ids: string[] = (list.messages ?? []).map((m: any) => m.id);
    const msgs = await Promise.all(
      ids.map((id) =>
        this.auth.api(`${GMAIL}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=Message-ID`, {}, 'Gmail')
      )
    );
    return msgs.map(mapMail).sort((a, b) => b.date - a.date);
  }

  /**
   * 0.76: Kopfzeilen für die Postfach-Analyse (nur lesen): Absender, Betreff, Datum, Labels, List-Unsubscribe.
   * Höchstens `max` Mails der letzten `days` Tage. 0.76.4: gedrosselt (2 gleichzeitig, eine Anfrage alle 0,3 s = ~200 Mails/Minute = ~4.000 Einheiten),
   * weil Google sonst „zu viele Anfragen pro Minute“ meldet.
   */
  async heads(days = 90, max = 400, onProgress?: (done: number, total: number) => void, gapMs = 300): Promise<MailHead[]> {
    const ids: string[] = [];
    let page = '';
    while (ids.length < max) {
      const q = encodeURIComponent(`newer_than:${days}d -in:chats -in:sent -in:drafts`);
      const j = await this.auth.api(`${GMAIL}/messages?q=${q}&maxResults=${Math.min(500, max - ids.length)}${page ? `&pageToken=${page}` : ''}`, {}, 'Gmail');
      ids.push(...(j.messages ?? []).map((m: any) => String(m.id)));
      if (!j.nextPageToken) break;
      page = encodeURIComponent(j.nextPageToken);
    }
    const out: MailHead[] = [];
    let next = 0;
    let lastStart = 0;
    const worker = async () => {
      while (next < ids.length) {
        const id = ids[next++];
        // Abstand zwischen zwei Anfragen (über alle Arbeiter hinweg)
        const wait = lastStart + gapMs - Date.now();
        lastStart = Math.max(Date.now(), lastStart + gapMs);
        if (wait > 0) await new Promise((r) => setTimeout(r, wait));
        const m = await this.auth.api(
          `${GMAIL}/messages/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date&metadataHeaders=List-Unsubscribe`,
          {},
          'Gmail'
        );
        const it = mapMail(m);
        out.push({ id: it.id, from: it.from, fromAddress: it.fromAddress, subject: it.subject, date: it.date, unread: it.unread, labels: (m.labelIds ?? []).map(String), unsubscribe: header(m, 'List-Unsubscribe') || undefined });
        onProgress?.(out.length, ids.length);
      }
    };
    await Promise.all(Array.from({ length: Math.min(2, ids.length) }, worker));
    return out;
  }

  async unreadCount(): Promise<number> {
    const j = await this.auth.api(`${GMAIL}/labels/INBOX`, {}, 'Gmail');
    return Number(j.messagesUnread) || 0;
  }

  async read(id: string): Promise<{ item: MailItem; text: string }> {
    const m = await this.auth.api(`${GMAIL}/messages/${encodeURIComponent(id)}?format=full`, {}, 'Gmail');
    return { item: mapMail(m), text: mailText(m) };
  }

  async send(o: { to: string; subject: string; body: string; threadId?: string; inReplyTo?: string; formatted?: boolean; signature?: string }) {
    return this.auth.api(
      `${GMAIL}/messages/send`,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ raw: buildRaw(o), ...(o.threadId ? { threadId: o.threadId } : {}) }) },
      'Gmail'
    );
  }

  async draft(o: { to: string; subject: string; body: string; threadId?: string; inReplyTo?: string; formatted?: boolean; signature?: string }) {
    return this.auth.api(
      `${GMAIL}/drafts`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: { raw: buildRaw(o), ...(o.threadId ? { threadId: o.threadId } : {}) } })
      },
      'Gmail'
    );
  }
}

// ---------- Google Kalender: Termin eintragen ----------
export function eventBody(e: { title: string; start: string; end?: string; location?: string; allDay?: boolean }, tz = 'Europe/Berlin') {
  if (e.allDay) {
    const d = e.start.slice(0, 10);
    const endD = e.end ? e.end.slice(0, 10) : new Date(Date.parse(d + 'T12:00:00Z') + 86400000).toISOString().slice(0, 10);
    return { summary: e.title, location: e.location, start: { date: d }, end: { date: endD } };
  }
  const start = e.start.length === 16 ? e.start + ':00' : e.start;
  const end = e.end ? (e.end.length === 16 ? e.end + ':00' : e.end) : new Date(Date.parse(start + 'Z') + 3600000).toISOString().slice(0, 19);
  return { summary: e.title, location: e.location, start: { dateTime: start, timeZone: tz }, end: { dateTime: end, timeZone: tz } };
}

export class GoogleCalendarClient {
  constructor(private auth: GoogleAuth) {}
  async insert(e: { title: string; start: string; end?: string; location?: string; allDay?: boolean }) {
    return this.auth.api(CAL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(eventBody(e)) }, 'Google Kalender');
  }
}

// ---------- Für die KI ----------
const MAIL_WORDS =
  // „antworte“ allein ist KEINE Mail-Frage („Antworte nur mit der Zahl“) – nur „antworte ihm / darauf / auf die Nachricht …“
  /\b(e-?mails?|mails?|posteingang|gmail|ungelesen\w*|nachrichten im postfach|wer hat (mir )?geschrieben|hat .{1,30} geschrieben|(be)?antworte(n)? (ihm|ihr|ihnen|darauf|(auf )?(die|seine|ihre|diese|meine) (nachricht|anfrage)|(der|dem) (absender\w*|herrn?|frau|firma))|inbox|email)\b/i;
export const isMailQuestion = (t: string) => MAIL_WORDS.test(t);

export function mailForPrompt(items: MailItem[], unread: number, now = Date.now()) {
  if (!items.length) return `Gmail-Posteingang (letzte 3 Tage): keine Mails. Ungelesen insgesamt: ${unread}.`;
  const when = (t: number) => {
    const d = new Date(t);
    const sameDay = d.toDateString() === new Date(now).toDateString();
    return sameDay ? d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' });
  };
  return [
    `Gmail-Posteingang des Benutzers (letzte 3 Tage, neueste zuerst; ungelesen insgesamt: ${unread}):`,
    ...items.map((m) => `- [id:${m.id}] ${m.unread ? '(UNGELESEN) ' : ''}${when(m.date)} – von ${m.from} <${m.fromAddress}> – „${m.subject}“: ${m.snippet.slice(0, 160)}`)
  ].join('\n');
}

/**
 * Anleitung für die KI, wie sie Aktionen VORSCHLAGEN darf (ausgeführt wird erst nach Klick des Benutzers).
 * withGoogle=false: nur Erinnerungen (lokal) – E-Mail/Termin brauchen ein verbundenes Google-Konto.
 */
export function actionInstructions(now = new Date(), withGoogle = true) {
  return [
    `Du kannst ${withGoogle ? 'E-Mails, Kalendertermine und ' : ''}Erinnerungen/Fristen VORSCHLAGEN. Du führst sie NIE selbst aus – der Benutzer muss in der App bestätigen.`,
    'Füge für jeden Vorschlag GENAU EINEN Block an (mehrere Blöcke sind erlaubt) und schreibe davor kurz, was du vorbereitet hast:',
    ...(withGoogle
      ? [
          '```jarvis-aktion',
          '{"typ":"email","an":"name@beispiel.de","betreff":"…","text":"…","antwortAuf":"<id aus dem Posteingang, nur bei Antworten>"}',
          '```',
          '```jarvis-aktion',
          '{"typ":"termin","titel":"…","start":"JJJJ-MM-TTTHH:MM","ende":"JJJJ-MM-TTTHH:MM","ort":"…","ganztags":false}',
          '```'
        ]
      : []),
    '```jarvis-aktion',
    '{"typ":"erinnerung","text":"…","wann":"JJJJ-MM-TTTHH:MM","frist":false}',
    '```',
    'Wiederkehrend (z. B. Medikamente, Wasser trinken): zusätzlich "wiederholen":"täglich"|"wöchentlich"|"stündlich"; bei "stündlich" auch "stunden":2, "von":"08:00", "bis":"20:00"; "art":"medikament" oder "wasser". „wann“ ist dann der erste Termin.',
    'Beispiele: {"typ":"erinnerung","text":"Blutdrucktablette nehmen","wann":"JJJJ-MM-TTT08:00","wiederholen":"täglich","art":"medikament"} · {"typ":"erinnerung","text":"Ein Glas Wasser trinken","wann":"JJJJ-MM-TTT09:00","wiederholen":"stündlich","stunden":2,"von":"08:00","bis":"20:00","art":"wasser"}',
    'Aufgaben- und Einkaufsliste verwaltet die App selbst: Wenn der Benutzer etwas darauf setzen will, sag ihm, er kann z. B. „Setz Milch auf die Einkaufsliste“ sagen – erfinde keine Einträge.',
    'Gib bei Medikamenten keine medizinischen Ratschläge zu Dosis oder Einnahme – übernimm nur, was der Benutzer sagt.',
    '(„frist“:true für Abgabe-/Zahlungsfristen aus Briefen oder Mails – dann wird zusätzlich einen Tag vorher erinnert.)',
    `Zeiten in deutscher Ortszeit. Heute ist ${now.toLocaleDateString('de-DE', { weekday: 'long', year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Europe/Berlin' })}.`,
    'Erfinde keine E-Mail-Adressen: nimm sie aus dem Posteingang oder frage nach. Behaupte nie, etwas gesendet oder eingetragen zu haben.'
  ].join('\n');
}
