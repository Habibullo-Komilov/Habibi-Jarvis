// 0.99 (Phase 4): Microsoft-Edge-Online-Stimmen (Read-Aloud-Dienst, kostenlos, braucht Internet).
// Der Text geht an Microsoft – nur der zu sprechende Satz, sonst nichts. Ohne Internet/bei Fehlern
// meldet der Dienst ehrlich einen Fehler und die Oberfläche nimmt die Offline-Stimme (Piper).
import crypto from 'node:crypto';
import { ipcMain } from 'electron';
import { buildSsml, edgeShortNameOf, edgeVoiceByShortName } from '../shared/edgeVoices';
import { errMsg, type MainCtx } from './engines/context';

const TRUSTED_CLIENT_TOKEN = '6A5AA1D4EAFF4E9FB37E23D68491D6F4';
// 0.99: Microsoft verlangt seit Oktober 2026 die Token-Generation 2 („2-…“, CS64-SHA256) – Generation 1 bekommt 403
const SEC_MS_GEC_VERSION = '2-143.0.3650.75';
const CHROMIUM_VERSION = '143.0.3650.75';
const WS_BASE = 'wss://speech.platform.bing.com/consumer/speech/synthesize/readaloud/edge/v1';
export const EDGE_TIMEOUT_MS = 15_000;
const EDGE_MAX_CHARS = 3000;

// --- Sec-MS-GEC Generation 2 (CS64-SHA256), wie sie der Edge-Client seit Oktober 2026 nutzt ---
const GEC_PREFIX = Buffer.from('Copyright (C) Microsoft Corporation. All rights reserved.', 'ascii');
const CS64_COEFFICIENTS: ReadonlyArray<readonly [number, number]> = [
  [0xe82e91b1, 0xb32700d0], [0x44de24c6, 0x88dff51d], [0x3beb65bc, 0x29514038], [0xc89c5933, 0xb328cbdf],
  [0x8d1ec211, 0xd405b4d5], [0x314ef5d5, 0x26e55f3c], [0xe92491b1, 0x607801c6], [0xf0a5b9d5, 0x82b2c1fb],
  [0x06064cf3, 0xfa51a3da], [0xda79fa60, 0x207cc464], [0xbed20560, 0x3c3c74f3], [0x89f9c9f8, 0xd2d14b61],
  [0x35fa38c6, 0xbb04a2c1], [0xcb49e3c6, 0xc5626167]
];
const rol16 = (x: number) => ((x << 16) | (x >>> 16)) >>> 0;

/** 64-Bit-Prüfsumme (CS64) über den Token-Daten – Teil der Generation-2-Prüfung */
function cs64Digest(data: Buffer, shaDigest: Buffer): Buffer {
  const mul = Math.imul;
  const keyA = (shaDigest.readUInt32LE(0) | 1) >>> 0;
  const keyB = (shaDigest.readUInt32LE(4) | 1) >>> 0;
  const factors = [mul(keyA, 0x82893933) >>> 0, mul(keyB, 0x82893933) >>> 0];
  const terms = CS64_COEFFICIENTS.map(([coefficient], i) => mul(coefficient, factors[i % 2]) >>> 0);
  const offsets = CS64_COEFFICIENTS.map(([, offset]) => offset);
  const padded = Buffer.alloc(Math.ceil((data.length + 1) / 8) * 8);
  padded.set(data, 1);
  for (let i = 0; i < padded.length / 4; i++) {
    const word = padded.readUInt32LE(i * 4);
    let term = mul(word, i % 2 === 0 ? keyA : keyB);
    let offset = mul(rol16(word), i % 2 === 0 ? 0xef0569fb : 0xc31713db);
    if (i === 0) {
      term = (term + mul(0xf2f90b1a, factors[0])) >>> 0;
      offset = (offset + 0x0b1a0000) >>> 0;
    }
    terms.push(term >>> 0);
    offsets.push(offset >>> 0);
  }
  let swapAcc = 0;
  let swapLast = 0;
  let state = 0;
  let acc = 0;
  for (let i = 0; i < terms.length; i += 2) {
    const x = terms[i];
    const y = terms[i + 1];
    let t = rol16((offsets[i] + x) >>> 0);
    let q = mul(t, 0x76f50f34);
    swapAcc += (mul(rol16(q), 0xc3efea97) + q) >>> 0;
    t = rol16((offsets[i + 1] + y) >>> 0);
    q = mul(t, 0x1881ce3c);
    swapLast = (mul(rol16(q), 0x35bd1ec9) + q) >>> 0;
    swapAcc = (swapAcc + swapLast) >>> 0;
    state = (mul(state, keyA) + x) >>> 0;
    for (const k of [0xcf98b111, 0x87085b9f, 0x12ceb96d, 0x257e1d83]) state = mul(rol16(state), k) >>> 0;
    acc += state;
    t = (mul(state, keyB) + y) >>> 0;
    t = mul(rol16(t), 0xa27416f5) >>> 0;
    t = mul(rol16(t), 0xd38396ff) >>> 0;
    state = mul(rol16(mul(rol16(t), 0x7c932b89)), 0xbfa49f69) >>> 0;
    acc = (acc + state) >>> 0;
  }
  const result = Buffer.allocUnsafe(8);
  result.writeUInt32LE((swapLast ^ state) >>> 0, 0);
  result.writeUInt32LE((swapAcc ^ acc) >>> 0, 4);
  return result;
}

/**
 * Sec-MS-GEC-Token (Generation 2) wie der Edge-Read-Aloud-Client:
 * Windows-Zeit in 100-ns-Schritten, auf 5 Minuten abgerundet, + TrustedClientToken →
 * SHA-256 mit festem Vorspann, davor die CS64-Prüfsumme: „CS64-SHA256“ als große Hex-Schreibweise.
 */
export function gecToken(nowMs: number = Date.now()): string {
  const epochSeconds = BigInt(Math.floor(nowMs / 1000)) + 11_644_473_600n;
  const ticks = (epochSeconds - (epochSeconds % 300n)) * 10_000_000n;
  const data = Buffer.from(`${ticks}${TRUSTED_CLIENT_TOKEN}`, 'ascii');
  const sha = crypto.createHash('sha256').update(new Uint8Array(GEC_PREFIX)).update(new Uint8Array(data)).digest();
  return `${cs64Digest(data, sha).toString('hex').toUpperCase()}-${sha.toString('hex').toUpperCase()}`;
}

/** Verbindungs-Adresse inkl. Token (reine Funktion, testbar) */
export function buildEdgeUrl(nowMs: number = Date.now()): string {
  return `${WS_BASE}?TrustedClientToken=${TRUSTED_CLIENT_TOKEN}&Sec-MS-GEC=${gecToken(nowMs)}&Sec-MS-GEC-Version=${SEC_MS_GEC_VERSION}`;
}

/** Zeitstempel im Format des Edge-Clients („Tue Dec 08 2026 21:00:00 GMT+0000 (Coordinated Universal Time)“) */
export function edgeTimestamp(d: Date = new Date()): string {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p = (n: number) => String(n).padStart(2, '0');
  return `${days[d.getUTCDay()]} ${months[d.getUTCMonth()]} ${p(d.getUTCDate())} ${d.getUTCFullYear()} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} GMT+0000 (Coordinated Universal Time)`;
}

/** Binär-Nachricht des Dienstes → Ton-Daten (oder null, wenn es keine Ton-Nachricht ist). Reine Funktion. */
export function parseAudioFrame(data: Buffer): Buffer | null {
  if (data.length < 2) return null;
  const headerLen = data.readUInt16BE(0);
  if (data.length < 2 + headerLen) return null;
  const header = data.subarray(2, 2 + headerLen).toString('utf8');
  if (!/Path:audio/i.test(header)) return null;
  const audio = data.subarray(2 + headerLen);
  return audio.length ? Buffer.from(audio) : null;
}

/** Text-Nachricht = Ende der Übertragung? */
export const isTurnEnd = (text: string) => /Path:turn\.end/i.test(text);

const configMessage = () =>
  `X-Timestamp:${edgeTimestamp()}\r\nContent-Type:application/json; charset=utf-8\r\nPath:speech.config\r\n\r\n` +
  JSON.stringify({
    context: {
      synthesis: {
        audio: {
          metadataoptions: { sentenceBoundaryEnabled: 'false', wordBoundaryEnabled: 'false' },
          outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
        }
      }
    }
  });

const ssmlMessage = (text: string, shortName: string, rate?: number) =>
  `X-RequestId:${crypto.randomUUID().replace(/-/g, '')}\r\nContent-Type:application/ssml+xml\r\nX-Timestamp:${edgeTimestamp()}Z\r\nPath:ssml\r\n\r\n` +
  buildSsml(text, shortName, rate);

// Gleiche Sätze nicht doppelt holen (z. B. Begrüßung, Hörprobe) – höchstens 50 Einträge
const cache = new Map<string, Buffer>();
function cacheGet(key: string): Buffer | undefined {
  const v = cache.get(key);
  if (v) {
    cache.delete(key);
    cache.set(key, v);
  }
  return v;
}
function cacheSet(key: string, v: Buffer) {
  cache.set(key, v);
  while (cache.size > 50) cache.delete(cache.keys().next().value as string);
}

/** Einen Satz mit einer Edge-Stimme erzeugen → MP3. Fehler werden ehrlich gemeldet (nie hängen). */
export function synthEdgeMp3(text: string, shortName: string, timeoutMs = EDGE_TIMEOUT_MS): Promise<Buffer> {
  const clean = text.trim().slice(0, EDGE_MAX_CHARS);
  if (!clean) return Promise.reject(new Error('Kein Text zum Vorlesen.'));
  if (!edgeVoiceByShortName(shortName)) return Promise.reject(new Error(`Unbekannte Edge-Stimme: ${shortName}`));
  const key = `${shortName}\n${clean}`;
  const hit = cacheGet(key);
  if (hit) return Promise.resolve(hit);

  return new Promise<Buffer>((resolve, reject) => {
    let done = false;
    const chunks: Buffer[] = [];
    let ws: WebSocket | null = null;
    const finish = (err: Error | null, audio?: Buffer) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        ws?.close();
      } catch {
        /* schon zu */
      }
      if (err) reject(err);
      else if (audio && audio.length > 0) {
        cacheSet(key, audio);
        resolve(audio);
      } else reject(new Error('Die Online-Stimme hat keinen Ton geliefert.'));
    };
    const timer = setTimeout(() => finish(new Error('Die Online-Stimme hat nicht rechtzeitig geantwortet (15 Sekunden).')), timeoutMs);
    try {
      // Node/Electron: WebSocket mit Zusatz-Kopfzeilen (wie der echte Edge-Browser)
      const WS = WebSocket as unknown as new (url: string, opts?: { headers?: Record<string, string> }) => WebSocket;
      ws = new WS(buildEdgeUrl(), {
        headers: {
          'User-Agent': `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${CHROMIUM_VERSION} Safari/537.36 Edg/${CHROMIUM_VERSION}`,
          Origin: 'chrome-extension://jdiccldimpdaibmpdkjnbmckianbfold',
          Cookie: `MUID=${crypto.randomBytes(16).toString('hex').toUpperCase()};`
        }
      });
    } catch (e) {
      finish(new Error(`Online-Stimme nicht erreichbar: ${errMsg(e)}`));
      return;
    }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => {
      try {
        ws!.send(configMessage());
        ws!.send(ssmlMessage(clean, shortName));
      } catch (e) {
        finish(new Error(`Online-Stimme nicht erreichbar: ${errMsg(e)}`));
      }
    };
    ws.onmessage = (ev: MessageEvent) => {
      if (typeof ev.data === 'string') {
        if (isTurnEnd(ev.data)) finish(null, Buffer.concat(chunks));
        return;
      }
      const buf = ev.data instanceof ArrayBuffer ? Buffer.from(ev.data) : null;
      if (!buf) return;
      const audio = parseAudioFrame(buf);
      if (audio) chunks.push(audio);
    };
    ws.onerror = () => finish(new Error('Die Online-Stimme ist nicht erreichbar (Internet oder Microsoft-Dienst).'));
    ws.onclose = () => {
      if (chunks.length) finish(null, Buffer.concat(chunks));
      else finish(new Error('Die Online-Stimme hat die Verbindung geschlossen, ohne Ton zu liefern.'));
    };
  });
}

/**
 * IPC: 'edge:synth' (text, voiceId=ShortName) → Result<ArrayBuffer> (MP3),
 * 'edge:test' → Result<string> (kurzer Verbindungstest).
 */
export function registerEdgeTtsIpc(ctx: MainCtx) {
  const { log, wrap } = ctx;
  ipcMain.handle('edge:synth', (_e, text: unknown, voiceId: unknown) =>
    wrap(async () => {
      if (typeof text !== 'string' || typeof voiceId !== 'string') throw new Error('Ungültige Eingabe.');
      const shortName = edgeShortNameOf(voiceId);
      if (!edgeVoiceByShortName(shortName)) throw new Error(`Unbekannte Edge-Stimme: ${voiceId}`);
      if (!ctx.netOnline()) throw new Error('Keine Internetverbindung – die Online-Stimme kann gerade nicht sprechen.');
      const t0 = Date.now();
      const mp3 = await synthEdgeMp3(text, shortName);
      log(`Edge-Stimme ${shortName}: ${mp3.length} Bytes MP3 in ${Date.now() - t0} ms`);
      return mp3.buffer.slice(mp3.byteOffset, mp3.byteOffset + mp3.byteLength) as ArrayBuffer;
    })
  );
  ipcMain.handle('edge:test', () =>
    wrap(async () => {
      if (!ctx.netOnline()) throw new Error('Keine Internetverbindung – die Online-Stimme ist gerade nicht erreichbar.');
      const mp3 = await synthEdgeMp3('Test.', 'de-DE-ConradNeural');
      return `Online-Stimme erreichbar (Conrad, ${mp3.length} Bytes Test-Ton).`;
    })
  );
}
