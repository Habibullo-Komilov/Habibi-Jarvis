// 0.60: Webseite sicher laden (nur öffentliche Adressen, max. 2 MB, 15 s, höchstens 3 Weiterleitungen) → Text.
import dns from 'node:dns/promises';
import { checkUrl, htmlToText, isPrivateAddress } from '../shared/webRead';

const MAX_BYTES = 2 * 1024 * 1024;

export async function assertPublic(u: URL) {
  const addrs = await dns.lookup(u.hostname, { all: true }).catch(() => []);
  if (!addrs.length) throw new Error(`Die Adresse ${u.hostname} gibt es nicht (oder kein Internet).`);
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new Error('Adressen im Heimnetz oder auf dem Laptop lese ich aus Sicherheitsgründen nicht.');
}

export async function fetchPage(raw: string, fetchFn: typeof fetch = fetch): Promise<{ url: string; host: string; title: string; text: string }> {
  let u = checkUrl(raw);
  if (!u) throw new Error('Das ist keine gültige Internetadresse (nur http/https).');
  for (let hop = 0; hop < 4; hop++) {
    await assertPublic(u);
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15_000);
    let res: Response;
    try {
      res = await fetchFn(u.toString(), {
        redirect: 'manual',
        signal: ctrl.signal,
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; ARM64) HabibiJarvis/1.0', Accept: 'text/html,text/plain;q=0.9,*/*;q=0.1', 'Accept-Language': 'de-DE,de;q=0.9,en;q=0.7' }
      });
    } catch {
      clearTimeout(timer);
      throw new Error(ctrl.signal.aborted ? 'Die Seite hat zu lange gebraucht.' : 'Die Seite ist nicht erreichbar.');
    }
    if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
      clearTimeout(timer);
      const next = checkUrl(new URL(res.headers.get('location')!, u).toString());
      if (!next) throw new Error('Die Seite leitet auf eine ungültige Adresse weiter.');
      u = next;
      continue;
    }
    try {
      if (!res.ok) throw new Error(`Die Seite antwortet mit Fehler ${res.status}.`);
      const type = res.headers.get('content-type') ?? '';
      if (!/text\/html|text\/plain|application\/xhtml/i.test(type)) throw new Error('Das ist keine normale Webseite (z. B. PDF oder Bild).');
      // höchstens 2 MB lesen
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let size = 0;
      if (reader) {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          size += value.length;
          chunks.push(value);
          if (size > MAX_BYTES) {
            await reader.cancel().catch(() => undefined);
            break;
          }
        }
      }
      const charset = type.match(/charset=([\w-]+)/i)?.[1] ?? 'utf-8';
      let body: string;
      try {
        body = new TextDecoder(charset).decode(Buffer.concat(chunks));
      } catch {
        body = new TextDecoder('utf-8').decode(Buffer.concat(chunks));
      }
      const page = /text\/plain/i.test(type) ? { title: '', text: body.slice(0, 15000) } : htmlToText(body);
      if (page.text.length < 80) throw new Error('Auf der Seite steht kaum Text (vielleicht braucht sie JavaScript oder eine Anmeldung).');
      return { url: u.toString(), host: u.hostname.replace(/^www\./, ''), ...page };
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error('Zu viele Weiterleitungen.');
}
