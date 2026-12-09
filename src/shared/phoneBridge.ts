// 0.56: Handy-Brücke – das Handy (Jarvis-App) spricht im Heim-WLAN mit dem Laptop-Jarvis.
// Reine Logik (testbar). Server: main/phoneBridge.ts. Sicherheit:
// - aus, bis der Inhaber sie einschaltet; nur private Netz-Adressen (Heim-WLAN)
// - Kopplung nur mit 6-stelligem Code, der auf dem Laptop steht (5 Minuten gültig, höchstens 5 Fehlversuche)
// - danach ein langer Geräte-Schlüssel; gespeichert wird nur dessen Prüfsumme (+ 0.71 der Nachrichten-Schlüssel, DPAPI-verschlüsselt)
// - 0.71: alles verschlüsselt (X25519 + AES-256-GCM, siehe main/phoneCrypto.ts)
// - Freigaben (Ja/Nein, Löschen, Senden, Herunterfahren) gibt es NUR am Laptop

export const PHONE_PORT = 47820;
export const CODE_TTL_MS = 5 * 60_000;
export const MAX_CODE_TRIES = 5;
export const MAX_TEXT = 2000;
export const MAX_DEVICES = 5;

export interface PairState {
  code: string;
  expires: number;
  tries: number;
}
export interface PhoneDevice {
  id: string;
  name: string;
  /** SHA-256 des Geräte-Schlüssels (hex) */
  hash: string;
  /** 0.71: Nachrichten-Schlüssel (mit dem Windows-Tresor verschlüsselt) */
  key?: string;
  /** 0.89: gekoppelt über die Handy-Seite im Browser (nur über Tailscale) */
  web?: boolean;
  created: number;
  lastSeen: number;
}

/** „Handy verbinden“ · „Verbinde mein Handy“ · „Handy-Brücke“ → Fenster öffnen */
export function isPhoneCommand(text: string): boolean {
  const t = text.trim().replace(/^(?:hey\s+)?(?:jarvis[,.!]?\s*)/i, '').replace(/[.!?]+$/, '').trim().toLowerCase();
  return /^(?:(?:bitte\s+)?(?:handy|smartphone|telefon)\s+(?:verbinden|koppeln)|verbinde\s+(?:mein|das)\s+(?:handy|smartphone)(?:\s+mit\s+(?:dir|dem laptop))?|handy[- ]?brücke(?:\s+(?:öffnen|zeigen))?)$/.test(t);
}

/** 6-stelliger Code (ohne führende Null, gut vorlesbar) */
export function makeCode(rnd: () => number = Math.random): string {
  return String(100000 + Math.floor(rnd() * 900000));
}

export function newPairState(now = Date.now(), rnd?: () => number): PairState {
  return { code: makeCode(rnd), expires: now + CODE_TTL_MS, tries: 0 };
}

/** Kopplungsversuch prüfen. Nach zu vielen Fehlversuchen ist der Code verbraucht (neuer Code am Laptop nötig). */
export function checkPair(st: PairState | null, code: unknown, now = Date.now()): { ok: boolean; state: PairState | null; reason?: string } {
  if (!st) return { ok: false, state: null, reason: 'Am Laptop ist gerade kein Kopplungscode aktiv.' };
  if (now > st.expires) return { ok: false, state: null, reason: 'Der Code ist abgelaufen. Bitte am Laptop einen neuen Code anzeigen lassen.' };
  if (st.tries >= MAX_CODE_TRIES) return { ok: false, state: null, reason: 'Zu viele Fehlversuche. Bitte am Laptop einen neuen Code anzeigen lassen.' };
  if (typeof code !== 'string' || code.replace(/\s/g, '') !== st.code) {
    const tries = st.tries + 1;
    return { ok: false, state: tries >= MAX_CODE_TRIES ? null : { ...st, tries }, reason: 'Der Code stimmt nicht.' };
  }
  return { ok: true, state: null }; // Code ist einmalig
}

/** Gerätenamen säubern */
export const cleanDeviceName = (v: unknown) =>
  (typeof v === 'string' ? v : '')
    .replace(/[^\p{L}\p{N} ._()-]/gu, '')
    .trim()
    .slice(0, 40) || 'Handy';

/** Text vom Handy prüfen */
export function cleanPhoneText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const t = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim();
  if (!t || t.length > MAX_TEXT) return null;
  return t;
}

/** „Bearer abc…“ → Schlüssel oder null */
export function bearer(header: unknown): string | null {
  if (typeof header !== 'string') return null;
  const m = header.match(/^Bearer\s+([A-Za-z0-9_-]{32,128})$/);
  return m ? m[1] : null;
}

/** Nur private IPv4-Adressen (Heimnetz) anzeigen: 10.x, 172.16–31.x, 192.168.x */
export function isPrivateIPv4(ip: string): boolean {
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

/** 0.89: Tailscale-Adressen (100.64.0.0/10 und fd7a:115c:a1e0::/48) – das private, verschlüsselte Netz des Inhabers */
export function isTailscaleIP(addr: string | undefined): boolean {
  if (!addr) return false;
  const ip = addr.replace(/^::ffff:/, '').toLowerCase();
  if (ip.startsWith('fd7a:115c:a1e0:')) return true;
  const m = ip.match(/^(\d{1,3})\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  return !!m && Number(m[1]) === 100 && Number(m[2]) >= 64 && Number(m[2]) <= 127;
}

const isLoopback = (ip: string) => ip === '127.0.0.1' || ip === '::1';

/** Anfragen nur aus dem Heimnetz, über Tailscale (0.89) oder vom Laptop selbst annehmen */
export function isAllowedRemote(addr: string | undefined): boolean {
  if (!addr) return false;
  const ip = addr.replace(/^::ffff:/, '');
  return isLoopback(ip) || isPrivateIPv4(ip) || isTailscaleIP(ip);
}

/** 0.89: die Handy-Seite im Browser nur über Tailscale (dort ist die Verbindung verschlüsselt) – nie im WLAN im Klartext */
export function isWebAllowed(addr: string | undefined): boolean {
  if (!addr) return false;
  const ip = addr.replace(/^::ffff:/, '');
  return isLoopback(ip) || isTailscaleIP(ip);
}

/** Schutz gegen fremde Webseiten (DNS-Rebinding): nur IP-Adresse, localhost oder Tailscale-Name (*.ts.net) als Host */
export function isOkHost(host: unknown, port: number): boolean {
  if (typeof host !== 'string') return false;
  const m = host.toLowerCase().match(/^(\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::(\d+))?$/);
  if (!m || (m[2] && Number(m[2]) !== port)) return false;
  const h = m[1];
  return /^\d{1,3}(?:\.\d{1,3}){3}$/.test(h) || h.startsWith('[') || h === 'localhost' || /^[a-z0-9-]+(?:\.[a-z0-9-]+)*\.ts\.net$/.test(h);
}

/** Adresse der Handy-Seite */
export const webUrl = (ip: string, port = PHONE_PORT) => `http://${ip}:${port}/handy`;
