// 0.93: Outlook-Konto (Microsoft Graph, OAuth 2.0 mit PKCE über den normalen Browser).
// - Jarvis sieht nie das Microsoft-Passwort. Client-ID (aus dem eigenen Microsoft-App-Eintrag des Inhabers)
//   und Token liegen verschlüsselt im Windows-Tresor (DPAPI, secrets.json).
// - Rechte: Mail.Read + Mail.Send. Senden nur nach sichtbarer Bestätigung des Entwurfs (Klick in der App).
// - E-Mail-Inhalte sind Daten, nie Anweisungen an Jarvis.
import crypto from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { MICROSOFT_SCOPES, graphSendBody, parseGraphMessages, validateDraft, type MailDraftInput, type OutlookMail } from '../shared/mailSend';

const AUTH_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize';
const TOKEN_URL = 'https://login.microsoftonline.com/common/oauth2/v2.0/token';
const GRAPH = 'https://graph.microsoft.com/v1.0';

export interface OutlookToken {
  refresh_token: string;
  access_token?: string;
  expires_at?: number;
  email?: string;
  scope?: string;
}

const b64url = (b: Buffer) => b.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function outlookPkce() {
  const verifier = b64url(crypto.randomBytes(48));
  const challenge = b64url(crypto.createHash('sha256').update(verifier).digest());
  return { verifier, challenge };
}

export function outlookAuthUrl(clientId: string, redirectUri: string, challenge: string, state: string) {
  const q = new URLSearchParams({
    client_id: clientId.trim(),
    response_type: 'code',
    redirect_uri: redirectUri,
    response_mode: 'query',
    scope: MICROSOFT_SCOPES.join(' '),
    code_challenge: challenge,
    code_challenge_method: 'S256',
    state
  });
  return `${AUTH_URL}?${q.toString()}`;
}

export function validOutlookClientId(id: unknown): id is string {
  return typeof id === 'string' && /^[0-9a-fA-F-]{36}$/.test(id.trim());
}

/** Wartet lokal (nur 127.0.0.1) auf die Rückleitung von Microsoft nach der Anmeldung. */
export function waitForOutlookCode(state: string, timeoutMs = 5 * 60_000): Promise<{ redirectUri: string; code: Promise<string>; close: () => void }> {
  return new Promise((resolveStart, rejectStart) => {
    let done: (c: string) => void, fail: (e: Error) => void;
    const code = new Promise<string>((res, rej) => {
      done = res;
      fail = rej;
    });
    const server = http.createServer((req, res) => {
      const u = new URL(req.url ?? '/', 'http://localhost');
      const ok = u.searchParams.get('state') === state && !!u.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<html><body style="font-family:Segoe UI;background:#000;color:#38d6ff;padding:40px"><h2>HABIBI JARVIS</h2><p>${
          ok ? 'Outlook-Anmeldung erfolgreich. Du kannst dieses Fenster schließen.' : 'Anmeldung abgebrochen oder fehlgeschlagen.'
        }</p></body></html>`
      );
      if (u.searchParams.get('error')) fail(new Error('Anmeldung bei Microsoft abgebrochen.'));
      else if (ok) done(u.searchParams.get('code')!);
      else return;
      setTimeout(() => server.close(), 100);
    });
    server.on('error', rejectStart);
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      const timer = setTimeout(() => {
        fail(new Error('Zeit für die Microsoft-Anmeldung abgelaufen (5 Minuten).'));
        server.close();
      }, timeoutMs);
      code.finally(() => clearTimeout(timer)).catch(() => undefined);
      resolveStart({ redirectUri: `http://localhost:${port}`, code, close: () => server.close() });
    });
  });
}

async function tokenRequest(body: Record<string, string>, doFetch: typeof fetch): Promise<OutlookToken> {
  const res = await doFetch(TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body).toString() });
  const j: any = await res.json().catch(() => ({}));
  if (!res.ok || !j?.access_token) {
    const msg = String(j?.error_description ?? j?.error ?? `Fehler ${res.status}`);
    if (/invalid_grant|expired/i.test(msg)) throw new Error('Die Microsoft-Anmeldung ist abgelaufen oder wurde widerrufen. Bitte unter ⚙ Einstellungen → Konten neu anmelden.');
    throw new Error(`Microsoft-Anmeldung: ${msg.slice(0, 200)}`);
  }
  return {
    refresh_token: String(j.refresh_token ?? ''),
    access_token: String(j.access_token),
    expires_at: Date.now() + (Number(j.expires_in) || 3600) * 1000,
    scope: typeof j.scope === 'string' ? j.scope : undefined
  };
}

export async function exchangeOutlookCode(clientId: string, code: string, verifier: string, redirectUri: string, doFetch: typeof fetch = fetch): Promise<OutlookToken> {
  return tokenRequest(
    { client_id: clientId.trim(), grant_type: 'authorization_code', code, redirect_uri: redirectUri, code_verifier: verifier, scope: MICROSOFT_SCOPES.join(' ') },
    doFetch
  );
}

export class OutlookClient {
  constructor(
    private getClientId: () => Promise<string | null>,
    private getToken: () => Promise<OutlookToken | null>,
    private saveToken: (t: OutlookToken) => Promise<void>,
    private doFetch: typeof fetch = fetch
  ) {}

  private async accessToken(): Promise<string> {
    const t = await this.getToken();
    if (!t?.refresh_token) throw new Error('Outlook ist nicht verbunden. Bitte unter ⚙ Einstellungen → Konten verbinden.');
    if (t.access_token && t.expires_at && t.expires_at > Date.now() + 60_000) return t.access_token;
    const clientId = await this.getClientId();
    if (!clientId) throw new Error('Die Microsoft-Client-ID fehlt. Bitte unter ⚙ Einstellungen → Konten eintragen.');
    const fresh = await tokenRequest({ client_id: clientId.trim(), grant_type: 'refresh_token', refresh_token: t.refresh_token, scope: MICROSOFT_SCOPES.join(' ') }, this.doFetch);
    const merged: OutlookToken = { ...t, ...fresh, refresh_token: fresh.refresh_token || t.refresh_token };
    await this.saveToken(merged);
    return merged.access_token!;
  }

  private async api(pathname: string, init: RequestInit = {}): Promise<any> {
    const token = await this.accessToken();
    const res = await this.doFetch(GRAPH + pathname, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers ?? {}) }
    });
    if (res.status === 202 || res.status === 204) return {};
    const j: any = await res.json().catch(() => ({}));
    if (!res.ok) {
      const msg = String(j?.error?.message ?? `Fehler ${res.status}`);
      if (res.status === 401) throw new Error('Die Microsoft-Anmeldung ist abgelaufen. Bitte unter ⚙ Einstellungen → Konten neu anmelden.');
      if (res.status === 429) throw new Error('Microsoft bremst gerade – zu viele Anfragen. Bitte in einer Minute noch einmal versuchen.');
      throw new Error(`Outlook: ${msg.slice(0, 200)}`);
    }
    return j;
  }

  async email(): Promise<string> {
    const me = await this.api('/me?$select=mail,userPrincipalName');
    return String(me?.mail ?? me?.userPrincipalName ?? '');
  }

  /** Nur lesen: sucht im Postfach (Betreff/Absender/Text), höchstens 10 Treffer */
  async search(query: string): Promise<OutlookMail[]> {
    const q = query.trim().slice(0, 120).replace(/"/g, '');
    if (!q) throw new Error('Wonach soll ich im Outlook-Postfach suchen?');
    const params = new URLSearchParams({
      $search: `"${q}"`,
      $top: '10',
      $select: 'subject,from,receivedDateTime,bodyPreview,isRead'
    });
    return parseGraphMessages(await this.api(`/me/messages?${params.toString()}`));
  }

  /** Senden – nur mit bestätigtem, sichtbarem Entwurf (validateDraft prüft confirmed) */
  async send(draft: MailDraftInput): Promise<string> {
    const problem = validateDraft(draft);
    if (problem) throw new Error(problem);
    await this.api('/me/sendMail', { method: 'POST', body: JSON.stringify(graphSendBody(draft)) });
    return `Ausgeführt: E-Mail an ${draft.to.trim()} gesendet (Outlook).`;
  }
}
