// 0.56: Handy-Brücke (Server im Heim-WLAN). Regeln siehe shared/phoneBridge.ts.
// Endpunkte: GET /api/ping · POST /api/pair · POST /api/chat
// 0.71: nur noch verschlüsselt (Protokoll v2, siehe phoneCrypto.ts) – Klartext-Anfragen werden abgelehnt (426).
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  bearer,
  checkPair,
  cleanDeviceName,
  cleanPhoneText,
  isAllowedRemote,
  isOkHost,
  isPrivateIPv4,
  isTailscaleIP,
  isWebAllowed,
  MAX_DEVICES,
  newPairState,
  PHONE_PORT,
  type PairState,
  type PhoneDevice
} from '../shared/phoneBridge';
import { phoneWebPage } from '../shared/phoneWeb';
import { cleanDeviceLocation, DEVICE_CONNECTED_MS, LAPTOP_RING_TEXT, RING_OFFLINE_TEXT, RING_SENT_TEXT, type DeviceLocation } from '../shared/devices';
import { chatKey, newLaptopKey, open, pairKey, ReplayGuard, seal, type LaptopKey } from './phoneCrypto';

/** 0.99: die eine aktive Brücke (main.ts erzeugt genau eine) – devicesIpc holt sie hier ab */
let activeBridge: PhoneBridge | null = null;
export function getActivePhoneBridge(): PhoneBridge | null {
  return activeBridge;
}

/** 0.71: Geräte-Schlüssel auf dem Laptop schützen (Windows-Tresor/DPAPI); ohne Tresor (Tests) unverändert */
export interface KeyCipher {
  encrypt(plain: string): string;
  decrypt(enc: string): string;
}
const NO_CIPHER: KeyCipher = { encrypt: (s) => s, decrypt: (s) => s };
const UPDATE_APP = 'Bitte die Jarvis-App auf dem Handy aktualisieren (verschlüsselte Verbindung) und neu koppeln.';

const sha = (s: string) => crypto.createHash('sha256').update(s).digest('hex');

export interface PhoneBridgeStatus {
  running: boolean;
  port: number;
  addresses: string[];
  /** 0.89: Tailscale-Adressen des Laptops (für die Handy-Seite unterwegs) */
  tailscale: string[];
  code: string | null;
  codeExpires: number;
  devices: { id: string; name: string; lastSeen: number; web?: boolean }[];
  error?: string;
}

export class PhoneBridge {
  private server: http.Server | null = null;
  private pair: PairState | null = null;
  private error = '';
  /** Antworten aus der Oberfläche (id → Auflösen) */
  private waiting = new Map<string, (text: string) => void>();
  private laptopKey: LaptopKey | null = null;
  private replay = new ReplayGuard();
  onChange?: () => void;

  constructor(
    private dir: () => string,
    private log: (...a: unknown[]) => void,
    /** Text an die Oberfläche geben (dort läuft er wie ein getippter Satz durch Jarvis) */
    private toRenderer: (msg: { id: string; text: string; device: string }) => boolean,
    private version: string,
    private host = '0.0.0.0',
    private port = PHONE_PORT,
    private keyCipher: KeyCipher = NO_CIPHER
  ) {
    activeBridge = this;
  }

  // ---------- 0.99: Geräte finden (Standort + Klingeln) ----------
  /** Letzte Standort-Meldung je Handy (nur Arbeitsspeicher; devicesIpc speichert verschlüsselt) */
  private locations = new Map<string, DeviceLocation>();
  /** Letztes Poll der Handy-Seite je Handy (ms) – daraus ergibt sich „verbunden“ */
  private lastPollAt = new Map<string, number>();
  /** Klingeln aktiv bis (ms) je Handy */
  private ringUntil = new Map<string, number>();
  /** Letzte Aktivität des Laptops (Chat/Poll) für die Geräte-Ansicht auf dem Handy */
  private lastActivityAt = Date.now();
  /** Neuer Handy-Standort (devicesIpc speichert ihn verschlüsselt, nur lokal) */
  onLocation?: (deviceId: string, loc: DeviceLocation) => void;
  /** Handy lässt den Laptop klingeln (devicesIpc spielt den Ton + zeigt eine Meldung) */
  onRingLaptop?: (deviceName: string) => void;

  deviceLocation(id: string): DeviceLocation | undefined {
    return this.locations.get(id);
  }
  seedLocation(id: string, loc: DeviceLocation) {
    if (!this.locations.has(id)) this.locations.set(id, loc);
  }
  isDeviceActive(id: string, now = Date.now()): boolean {
    const poll = this.lastPollAt.get(id) ?? 0;
    return now - poll <= DEVICE_CONNECTED_MS;
  }
  laptopStatus() {
    return { connected: !!this.server?.listening, lastActivity: this.lastActivityAt, name: 'Habibi Jarvis (Laptop)', version: this.version };
  }
  /**
   * Handy klingeln lassen: Die Handy-Seite holt das Klingeln beim nächsten Poll ab
   * (höchstens ~8 s später) und spielt Ton + Vibration. Ehrlich: ohne aktive Handy-Seite
   * geht es nicht – dann kommt RING_OFFLINE_TEXT zurück statt einer falschen Erfolgsmeldung.
   */
  ringPhone(deviceId?: string): { ok: boolean; text: string } {
    const now = Date.now();
    const devs = this.devices().filter((d) => d.web);
    const target = (deviceId ? devs.find((d) => d.id === deviceId) : undefined) ?? devs.find((d) => this.isDeviceActive(d.id, now));
    if (!target || !this.isDeviceActive(target.id, now)) return { ok: false, text: RING_OFFLINE_TEXT };
    this.ringUntil.set(target.id, now + 60_000);
    this.log(`Handy-Brücke: Klingeln an ${target.name} geschickt`);
    return { ok: true, text: RING_SENT_TEXT };
  }
  private noteLocation(dev: PhoneDevice, raw: unknown) {
    const loc = cleanDeviceLocation(raw);
    if (!loc) return false;
    this.locations.set(dev.id, loc);
    this.lastActivityAt = Date.now();
    this.onLocation?.(dev.id, loc);
    return true;
  }
  private webDevice(req: http.IncomingMessage): PhoneDevice | undefined {
    const token = bearer(req.headers.authorization);
    return token ? this.devices().find((d) => d.web && d.hash === sha(token)) : undefined;
  }

  // ---------- Geräte ----------
  private file() {
    return path.join(this.dir(), 'handy-geraete.json');
  }
  devices(): PhoneDevice[] {
    try {
      const d = JSON.parse(fs.readFileSync(this.file(), 'utf8'));
      return Array.isArray(d) ? d.filter((x) => x && typeof x.hash === 'string' && typeof x.id === 'string').slice(0, MAX_DEVICES) : [];
    } catch {
      return [];
    }
  }
  private saveDevices(d: PhoneDevice[]) {
    fs.mkdirSync(this.dir(), { recursive: true });
    fs.writeFileSync(this.file(), JSON.stringify(d.slice(-MAX_DEVICES)), 'utf8');
  }
  removeDevice(id: string) {
    this.saveDevices(this.devices().filter((d) => d.id !== id));
    this.log('Handy-Brücke: Gerät entfernt');
    this.onChange?.();
  }

  /** tatsächlich belegter Port (Tests nutzen Port 0 = beliebig) */
  get boundPort(): number {
    const a = this.server?.address();
    return a && typeof a === 'object' ? a.port : this.port;
  }

  // ---------- Status ----------
  status(): PhoneBridgeStatus {
    const v4 = Object.values(os.networkInterfaces())
      .flat()
      .filter((n): n is os.NetworkInterfaceInfo => !!n && n.family === 'IPv4' && !n.internal);
    const addresses = v4.filter((n) => isPrivateIPv4(n.address)).map((n) => n.address);
    const tailscale = v4.filter((n) => isTailscaleIP(n.address)).map((n) => n.address);
    const live = this.pair && this.pair.expires > Date.now() ? this.pair : null;
    return {
      running: !!this.server?.listening,
      port: this.boundPort,
      addresses,
      tailscale,
      code: live?.code ?? null,
      codeExpires: live?.expires ?? 0,
      devices: this.devices().map((d) => ({ id: d.id, name: d.name, lastSeen: d.lastSeen, ...(d.web ? { web: true } : {}) })),
      error: this.error || undefined
    };
  }
  newCode() {
    this.pair = newPairState(Date.now(), () => crypto.randomInt(0, 1_000_000) / 1_000_000);
    this.log('Handy-Brücke: neuer Kopplungscode (5 Minuten gültig)');
    this.onChange?.();
    return this.status();
  }

  // ---------- Antwort der Oberfläche ----------
  reply(id: string, text: string) {
    const r = this.waiting.get(id);
    if (r) {
      this.waiting.delete(id);
      r(text);
    }
  }

  // ---------- Server ----------
  start(): Promise<void> {
    if (this.server) return Promise.resolve();
    this.error = '';
    // 0.71: neuer Laptop-Schlüssel pro Start (nur für das Koppeln)
    this.laptopKey = newLaptopKey();
    const srv = http.createServer((req, res) => void this.handle(req, res));
    srv.requestTimeout = 200_000;
    this.server = srv;
    return new Promise((resolve) => {
      srv.once('error', (e: NodeJS.ErrnoException) => {
        this.error = e.code === 'EADDRINUSE' ? `Port ${this.port} ist schon belegt.` : e.message;
        this.log('Handy-Brücke: Start fehlgeschlagen –', this.error);
        this.server = null;
        this.onChange?.();
        resolve();
      });
      srv.listen(this.port, this.host, () => {
        this.log(`Handy-Brücke: läuft (Port ${this.boundPort})`);
        this.onChange?.();
        resolve();
      });
    });
  }
  stop() {
    const s = this.server;
    this.server = null;
    this.pair = null;
    for (const r of this.waiting.values()) r('Die Handy-Brücke wurde am Laptop ausgeschaltet.');
    this.waiting.clear();
    if (s) s.close();
    this.log('Handy-Brücke: aus');
    this.onChange?.();
  }

  private send(res: http.ServerResponse, code: number, body: object) {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  }

  private readBody(req: http.IncomingMessage, max = 16_384): Promise<any> {
    return new Promise((resolve) => {
      let size = 0;
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => {
        size += c.length;
        if (size > max) req.destroy();
        else chunks.push(c);
      });
      req.on('end', () => {
        try {
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
        } catch {
          resolve(null);
        }
      });
      req.on('error', () => resolve(null));
    });
  }

  /** 0.90: Foto vom Handy verarbeiten (main.ts: speichern + Bild-KI) */
  onPhoto?: (jpeg: string, question: string, device: string) => Promise<string>;
  /** 0.90: sichere Adresse (https über Tailscale serve) – die Handy-Seite verlinkt sie für das Mikrofon */
  secureUrl?: string;

  /** 0.89.2: letzte Antworten je Handy (nur im Arbeitsspeicher, höchstens 30, 30 Minuten) */
  private answers = new Map<string, { cid: string; text: string; at: number }[]>();
  private remember(devId: string, cid: string, text: string) {
    const now = Date.now();
    const list = (this.answers.get(devId) ?? []).filter((a) => now - a.at < 30 * 60_000 && a.cid !== cid);
    list.push({ cid, text, at: now });
    this.answers.set(devId, list.slice(-30));
  }

  /** Text an die Oberfläche geben und auf die Antwort warten (0.89.1: höchstens 170 s – Quiz/Buch-Antworten mit der Offline-KI brauchen bis ~90 s) */
  private askJarvis(text: string, device: string): Promise<string> {
    const id = crypto.randomBytes(8).toString('hex');
    return new Promise<string>((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        resolve('Der Laptop hat nicht rechtzeitig geantwortet.');
      }, 170_000);
      this.waiting.set(id, (t) => {
        clearTimeout(timer);
        resolve(t);
      });
      if (!this.toRenderer({ id, text, device })) {
        clearTimeout(timer);
        this.waiting.delete(id);
        resolve('Jarvis-Fenster ist gerade nicht bereit.');
      }
    });
  }

  /** 0.89: Handy-Seite im Browser – nur über Tailscale (verschlüsselt) oder vom Laptop selbst */
  private async handleWeb(req: http.IncomingMessage, res: http.ServerResponse, url: string) {
    if (!isWebAllowed(req.socket.remoteAddress)) return this.send(res, 403, { error: 'Die Handy-Seite gibt es nur über Tailscale (verschlüsselt).' });
    if (!isOkHost(req.headers.host, this.boundPort)) return this.send(res, 403, { error: 'Unbekannte Adresse.' });
    if (req.method === 'GET' && url === '/handy') {
      const nonce = crypto.randomBytes(16).toString('base64');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' });
      return res.end(phoneWebPage(nonce, this.secureUrl));
    }
    // nur JSON: fremde Webseiten können so nicht unbemerkt Anfragen schicken (Browser fragt erst nach)
    if (req.method !== 'POST' || !/^application\/json\b/i.test(String(req.headers['content-type'] ?? ''))) return this.send(res, 415, { error: 'Unbekannt.' });
    // 0.90: Foto vom Handy (bis ~6 MB als JPEG) → Laptop speichert es und die Bild-KI erklärt es
    if (url === '/web/photo') {
      const token = bearer(req.headers.authorization);
      const dev = token ? this.devices().find((d) => d.web && d.hash === sha(token)) : undefined;
      if (!dev) return this.send(res, 401, { error: 'Dieses Handy ist nicht (mehr) gekoppelt.' });
      const p = await this.readBody(req, 9_000_000);
      const jpeg = typeof p?.jpeg === 'string' ? p.jpeg.replace(/^data:image\/jpeg;base64,/, '') : '';
      if (!/^[A-Za-z0-9+/=]{100,8500000}$/.test(jpeg) || !jpeg.startsWith('/9j/')) return this.send(res, 400, { error: 'Das Foto ist zu groß oder kein JPEG.' });
      if (!this.onPhoto) return this.send(res, 503, { error: 'Fotos gehen gerade nicht.' });
      const q = cleanPhoneText(p?.question) ?? 'Was siehst du auf diesem Bild? Erkläre es kurz.';
      const text = await this.onPhoto(jpeg, q, dev.name);
      return this.send(res, 200, { ok: true, text });
    }
    const b = await this.readBody(req);
    if (url === '/web/pair') {
      const r = checkPair(this.pair, typeof b?.code === 'string' ? b.code : '-', Date.now());
      this.pair = r.state;
      if (!r.ok) {
        this.log('Handy-Brücke: Kopplung über die Handy-Seite abgelehnt');
        this.onChange?.();
        return this.send(res, 403, { error: r.reason ?? 'Kopplung abgelehnt.' });
      }
      const token = crypto.randomBytes(32).toString('base64url');
      const name = cleanDeviceName(b?.device);
      const dev: PhoneDevice = { id: crypto.randomBytes(6).toString('hex'), name: name === 'Handy' ? 'Handy (Browser)' : name, hash: sha(token), web: true, created: Date.now(), lastSeen: Date.now() };
      this.saveDevices([...this.devices(), dev]);
      this.log(`Handy-Brücke: Handy-Seite gekoppelt (${dev.name}, über Tailscale)`);
      this.onChange?.();
      return this.send(res, 200, { ok: true, token });
    }
    if (url === '/web/chat') {
      const token = bearer(req.headers.authorization);
      const all = this.devices();
      const dev = token ? all.find((d) => d.web && d.hash === sha(token)) : undefined;
      if (!dev) return this.send(res, 401, { error: 'Dieses Handy ist nicht (mehr) gekoppelt. Bitte am Laptop einen neuen Code anzeigen lassen.' });
      const text = cleanPhoneText(b?.text);
      if (!text) return this.send(res, 400, { error: 'Leere oder zu lange Nachricht.' });
      dev.lastSeen = Date.now();
      this.lastPollAt.set(dev.id, Date.now());
      this.lastActivityAt = Date.now();
      this.saveDevices(all);
      // 0.89.2: Antwort merken – verlässt der Inhaber Chrome während Jarvis denkt, holt die Seite sie später ab
      const cid = typeof b?.cid === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(b.cid) ? b.cid : null;
      const answer = await this.askJarvis(text, dev.name);
      if (cid) this.remember(dev.id, cid, answer);
      this.log(`Handy-Brücke: Nachricht von ${dev.name} (Handy-Seite) beantwortet`);
      return this.send(res, 200, { ok: true, text: answer });
    }
    if (url === '/web/history') {
      const token = bearer(req.headers.authorization);
      const dev = token ? this.devices().find((d) => d.web && d.hash === sha(token)) : undefined;
      if (!dev) return this.send(res, 401, { error: 'Dieses Handy ist nicht (mehr) gekoppelt.' });
      const want: string[] = Array.isArray(b?.cids) ? b.cids.filter((c: unknown): c is string => typeof c === 'string').slice(0, 20) : [];
      const have = this.answers.get(dev.id) ?? [];
      return this.send(res, 200, { ok: true, answers: have.filter((a) => want.includes(a.cid)).map((a) => ({ cid: a.cid, text: a.text })) });
    }
    // 0.99: Geräte finden – Standort melden, Klingeln abholen, Laptop-Status, Laptop klingeln lassen
    if (url === '/web/location' || url === '/web/poll' || url === '/web/ringAck' || url === '/web/ringLaptop' || url === '/web/devices') {
      const dev = this.webDevice(req);
      if (!dev) return this.send(res, 401, { error: 'Dieses Handy ist nicht (mehr) gekoppelt.' });
      const now = Date.now();
      this.lastPollAt.set(dev.id, now);
      this.lastActivityAt = now;
      if (now - dev.lastSeen > 30_000) {
        dev.lastSeen = now;
        this.saveDevices(this.devices().map((d) => (d.id === dev.id ? dev : d)));
      }
      if (url === '/web/location') {
        if (!this.noteLocation(dev, b)) return this.send(res, 400, { error: 'Ungültiger Standort.' });
        return this.send(res, 200, { ok: true });
      }
      if (url === '/web/ringAck') {
        this.ringUntil.delete(dev.id);
        return this.send(res, 200, { ok: true });
      }
      if (url === '/web/ringLaptop') {
        this.log(`Handy-Brücke: ${dev.name} lässt den Laptop klingeln`);
        this.onRingLaptop?.(dev.name);
        return this.send(res, 200, { ok: true, text: LAPTOP_RING_TEXT });
      }
      const ring = (this.ringUntil.get(dev.id) ?? 0) > now;
      const loc = this.locations.get(dev.id);
      return this.send(res, 200, {
        ok: true,
        ring,
        laptop: this.laptopStatus(),
        ownLocation: loc ? { at: loc.at, accuracy: loc.accuracy ?? null } : null
      });
    }
    return this.send(res, 404, { error: 'Unbekannt.' });
  }

  private async handle(req: http.IncomingMessage, res: http.ServerResponse) {
    try {
      if (!isAllowedRemote(req.socket.remoteAddress)) return this.send(res, 403, { error: 'Nur im Heimnetz oder über Tailscale erlaubt.' });
      const url = (req.url ?? '').split('?')[0];
      if (url === '/handy' || url.startsWith('/web/')) return await this.handleWeb(req, res, url);
      if (req.method === 'GET' && url === '/api/ping') return this.send(res, 200, { ok: true, name: 'Habibi Jarvis', version: this.version, v: 2, pub: this.laptopKey?.pub });
      if (req.method === 'POST' && url === '/api/pair') {
        const b = await this.readBody(req);
        if (b?.v !== 2) return this.send(res, 426, { error: UPDATE_APP });
        // Code nie im Klartext: nur wer den Code kennt, kann den Inhalt mit dem richtigen Schlüssel verschlüsseln
        const key = this.pair && this.laptopKey ? pairKey(this.laptopKey, b.pub, this.pair.code) : null;
        const inner = key ? open<{ device?: string }>(key, b.iv, b.ct, 'pair') : null;
        const r = checkPair(this.pair, inner ? this.pair!.code : '-', Date.now());
        this.pair = r.state;
        if (!r.ok || !key || !inner) {
          this.log('Handy-Brücke: Kopplung abgelehnt');
          this.onChange?.();
          return this.send(res, 403, { error: r.reason ?? 'Kopplung abgelehnt.' });
        }
        const token = crypto.randomBytes(32).toString('base64url');
        const dev: PhoneDevice = {
          id: crypto.randomBytes(6).toString('hex'),
          name: cleanDeviceName(inner.device),
          hash: sha(token),
          key: this.keyCipher.encrypt(chatKey(token).toString('base64url')),
          created: Date.now(),
          lastSeen: Date.now()
        };
        this.saveDevices([...this.devices(), dev]);
        this.log(`Handy-Brücke: Gerät gekoppelt (${dev.name}, verschlüsselt)`);
        this.onChange?.();
        return this.send(res, 200, { ok: true, ...seal(key, { token, id: dev.id, name: 'Habibi Jarvis' }, 'pair-reply') });
      }
      if (req.method === 'POST' && url === '/api/chat') {
        const b = await this.readBody(req);
        if (b?.v !== 2) return this.send(res, 426, { error: UPDATE_APP });
        const all = this.devices();
        const dev = typeof b.id === 'string' ? all.find((d) => d.id === b.id && d.key) : undefined;
        let k: Buffer | null = null;
        try {
          k = dev ? Buffer.from(this.keyCipher.decrypt(dev.key!), 'base64url') : null;
        } catch {
          k = null;
        }
        const msg = dev && k ? open<{ text?: string; ts?: number; location?: unknown }>(k, b.iv, b.ct, `chat:${dev.id}`) : null;
        if (!dev || !k || !msg) return this.send(res, 401, { error: 'Dieses Handy ist nicht (mehr) gekoppelt.' });
        if (!this.replay.check(dev.id, String(b.iv), msg.ts)) return this.send(res, 401, { error: 'Nachricht zu alt oder doppelt – bitte die Uhrzeit am Handy prüfen.' });
        const text = cleanPhoneText(msg.text);
        if (!text) return this.send(res, 400, { error: 'Leere oder zu lange Nachricht.' });
        dev.lastSeen = Date.now();
        this.saveDevices(all);
        // 0.99: Die App darf den Standort mitschicken (nur wenn der Inhaber es in der App erlaubt hat)
        if (msg.location) this.noteLocation(dev, msg.location);
        const answer = await this.askJarvis(text, dev.name);
        this.log(`Handy-Brücke: Nachricht von ${dev.name} beantwortet`);
        // 0.99: Klingeln-Wunsch an die App mitgeben (sie klingelt dann bei dieser Antwort)
        const ring = (this.ringUntil.get(dev.id) ?? 0) > Date.now();
        return this.send(res, 200, { ok: true, ...seal(k, { text: answer, ...(ring ? { ring: true } : {}) }, `reply:${dev.id}`) });
      }
      return this.send(res, 404, { error: 'Unbekannt.' });
    } catch (e) {
      this.log('Handy-Brücke: Fehler', e instanceof Error ? e.message : String(e));
      try {
        this.send(res, 500, { error: 'Fehler am Laptop.' });
      } catch {
        /* Verbindung schon zu */
      }
    }
  }
}
