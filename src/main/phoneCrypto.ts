// 0.71: Verschlüsselte Handy-Brücke (Protokoll v2) – Laptop-Seite mit Node-Krypto.
// Gegenstück auf dem Handy: habibi-mobile/app/src/lib/bridgeCrypto.ts (@noble, gleiche Formate).
// - Koppeln: X25519 (Laptop-Schlüssel pro Brücken-Start + Einmal-Schlüssel des Handys), HKDF-SHA256 mit dem 6-stelligen Code als Salz
//   → Wer im WLAN nur mitliest, bekommt weder Code noch Geräte-Schlüssel.
// - Nachrichten: AES-256-GCM mit einem Schlüssel aus dem Geräte-Schlüssel (HKDF), Zeitstempel + Einmal-Nonce gegen Wiedereinspielen.
// Formate: Schlüssel/Nonce/Chiffretext als base64url; Chiffretext = Daten || 16-Byte-Prüfwert (wie @noble/ciphers gcm).
import crypto from 'node:crypto';

export const PAIR_INFO = 'habibi-jarvis pair v2';
export const CHAT_INFO = 'habibi-jarvis chat v2';
/** erlaubte Uhr-Abweichung Handy ↔ Laptop */
export const MAX_SKEW_MS = 5 * 60_000;

const b64 = (b: Uint8Array) => Buffer.from(b).toString('base64url');
const unb64 = (s: unknown, len?: number): Buffer | null => {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]{1,4096}$/.test(s)) return null;
  const b = Buffer.from(s, 'base64url');
  return len !== undefined && b.length !== len ? null : b;
};

export interface LaptopKey {
  pub: string;
  priv: crypto.KeyObject;
}

export function newLaptopKey(): LaptopKey {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('x25519');
  return { pub: publicKey.export({ format: 'jwk' }).x!, priv: privateKey };
}

/** Kopplungs-Schlüssel aus Laptop-Schlüssel, Handy-Schlüssel und Code (null = ungültiger Handy-Schlüssel) */
export function pairKey(laptop: LaptopKey, phonePub: unknown, code: string): Buffer | null {
  const raw = unb64(phonePub, 32);
  if (!raw) return null;
  try {
    const pub = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: raw.toString('base64url') }, format: 'jwk' });
    const shared = crypto.diffieHellman({ privateKey: laptop.priv, publicKey: pub });
    if (shared.every((x) => x === 0)) return null; // schwacher Schlüssel
    return Buffer.from(crypto.hkdfSync('sha256', shared, Buffer.from(code, 'utf8'), Buffer.from(PAIR_INFO, 'utf8'), 32));
  } catch {
    return null;
  }
}

/** Nachrichten-Schlüssel aus dem Geräte-Schlüssel (32 Byte base64url) */
export function chatKey(token: string): Buffer {
  const t = unb64(token, 32);
  if (!t) throw new Error('Ungültiger Geräte-Schlüssel.');
  return Buffer.from(crypto.hkdfSync('sha256', t, Buffer.alloc(0), Buffer.from(CHAT_INFO, 'utf8'), 32));
}

export function seal(key: Buffer, data: object, aad: string): { iv: string; ct: string } {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv);
  c.setAAD(Buffer.from(aad, 'utf8'));
  const ct = Buffer.concat([c.update(JSON.stringify(data), 'utf8'), c.final(), c.getAuthTag()]);
  return { iv: b64(iv), ct: b64(ct) };
}

/** Entschlüsseln + prüfen; null bei falschem Schlüssel/verändertem Inhalt */
export function open<T = any>(key: Buffer, iv: unknown, ct: unknown, aad: string): T | null {
  const n = unb64(iv, 12);
  const body = unb64(ct);
  if (!n || !body || body.length < 17 || body.length > 64_000) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', key, n);
    d.setAAD(Buffer.from(aad, 'utf8'));
    d.setAuthTag(body.subarray(body.length - 16));
    const plain = Buffer.concat([d.update(body.subarray(0, body.length - 16)), d.final()]);
    return JSON.parse(plain.toString('utf8')) as T;
  } catch {
    return null;
  }
}

/** Gegen Wiedereinspielen: Zeit im Fenster und Nonce noch nie gesehen */
export class ReplayGuard {
  private seen = new Map<string, number>();
  check(id: string, iv: string, ts: unknown, now = Date.now()): boolean {
    if (typeof ts !== 'number' || Math.abs(now - ts) > MAX_SKEW_MS) return false;
    const k = `${id}:${iv}`;
    if (this.seen.has(k)) return false;
    this.seen.set(k, now);
    if (this.seen.size > 2000) for (const [key, at] of this.seen) if (now - at > 2 * MAX_SKEW_MS) this.seen.delete(key);
    return true;
  }
}

// ---------- Handy-Simulation (für Tests und den Testmodus der App; das echte Handy nutzt bridgeCrypto.ts) ----------
export async function simPair(base: string, code: string, device: string): Promise<{ token: string; id: string } | { error: string; status: number }> {
  const ping: any = await (await fetch(`${base}/api/ping`)).json();
  const me = crypto.generateKeyPairSync('x25519');
  const laptopPub = crypto.createPublicKey({ key: { kty: 'OKP', crv: 'X25519', x: String(ping.pub) }, format: 'jwk' });
  const shared = crypto.diffieHellman({ privateKey: me.privateKey, publicKey: laptopPub });
  const key = Buffer.from(crypto.hkdfSync('sha256', shared, Buffer.from(code, 'utf8'), Buffer.from(PAIR_INFO, 'utf8'), 32));
  const body = { v: 2, pub: me.publicKey.export({ format: 'jwk' }).x, ...seal(key, { device }, 'pair') };
  const r = await fetch(`${base}/api/pair`, { method: 'POST', body: JSON.stringify(body) });
  const j: any = await r.json();
  if (!r.ok) return { error: String(j.error), status: r.status };
  const inner = open<{ token: string; id: string }>(key, j.iv, j.ct, 'pair-reply');
  if (!inner) return { error: 'Antwort nicht entschlüsselbar', status: 0 };
  return inner;
}

export async function simChat(base: string, dev: { token: string; id: string }, text: string, ts = Date.now()): Promise<{ status: number; text?: string; error?: string; raw: string }> {
  const k = chatKey(dev.token);
  const sealed = seal(k, { text, ts }, `chat:${dev.id}`);
  const raw = JSON.stringify({ v: 2, id: dev.id, ...sealed });
  const r = await fetch(`${base}/api/chat`, { method: 'POST', body: raw });
  const j: any = await r.json();
  if (!r.ok) return { status: r.status, error: j.error, raw };
  const inner = open<{ text: string }>(k, j.iv, j.ct, `reply:${dev.id}`);
  return { status: r.status, text: inner?.text, raw };
}
