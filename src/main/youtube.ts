// 0.68: YouTube Data API v3 – eigener Kanal + Hochladen (fortsetzbares Hochladen, Datei wird gestreamt).
import fs from 'node:fs';
import { Readable } from 'node:stream';
import type { FetchFn } from './providers/types';
import { mapChannel, mapVideo, uploadMeta, type YtChannel, type YtUpload, type YtVideo } from '../shared/youtube';

const API = 'https://www.googleapis.com/youtube/v3';
const UPLOAD = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';

interface Auth {
  accessToken(): Promise<string>;
  api(url: string, init?: RequestInit, what?: string): Promise<any>;
}

export class YouTubeClient {
  constructor(
    private auth: Auth,
    private fetchFn: FetchFn
  ) {}

  /** Eigener Kanal + die letzten Videos mit Aufrufen (3 kleine Abfragen, je 1 Kontingent-Einheit) */
  async overview(max = 5): Promise<{ channel: YtChannel | null; videos: YtVideo[] }> {
    const ch = await this.auth.api(`${API}/channels?part=snippet,statistics,contentDetails&mine=true`, {}, 'YouTube');
    const c = ch?.items?.[0];
    if (!c) return { channel: null, videos: [] };
    const uploads = c.contentDetails?.relatedPlaylists?.uploads;
    let videos: YtVideo[] = [];
    if (uploads) {
      const pl = await this.auth.api(`${API}/playlistItems?part=contentDetails&maxResults=${max}&playlistId=${encodeURIComponent(uploads)}`, {}, 'YouTube');
      const ids = (pl?.items ?? []).map((i: any) => i?.contentDetails?.videoId).filter(Boolean);
      if (ids.length) {
        const vs = await this.auth.api(`${API}/videos?part=snippet,statistics,status&id=${ids.map(encodeURIComponent).join(',')}`, {}, 'YouTube');
        videos = (vs?.items ?? []).map(mapVideo).sort((a: YtVideo, b: YtVideo) => b.published - a.published);
      }
    }
    return { channel: mapChannel(c), videos };
  }

  /** Hochladen: 1) Sitzung anlegen (Metadaten) 2) Datei als Strom senden. Gibt die Video-ID zurück. */
  async upload(file: string, u: YtUpload, onProgress: (pct: number) => void, signal?: AbortSignal): Promise<{ id: string; privacy: string }> {
    const size = fs.statSync(file).size;
    const token = await this.auth.accessToken();
    const start = await this.fetchFn(UPLOAD, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
        'X-Upload-Content-Length': String(size),
        'X-Upload-Content-Type': 'video/*'
      },
      body: JSON.stringify(uploadMeta(u)),
      signal
    });
    if (!start.ok) throw new Error(await ytError(start));
    const loc = start.headers.get('location');
    if (!isUploadUrl(loc)) throw new Error('YouTube hat keine gültige Hochlade-Adresse geliefert.');
    let sent = 0;
    let last = -1;
    const stream = fs.createReadStream(file, { highWaterMark: 1024 * 1024 });
    stream.on('data', (b) => {
      sent += (b as Buffer).length;
      const pct = Math.min(99, Math.floor((sent / Math.max(1, size)) * 100));
      if (pct !== last) {
        last = pct;
        onProgress(pct);
      }
    });
    const res = await this.fetchFn(loc, {
      method: 'PUT',
      headers: { 'Content-Type': 'video/*', 'Content-Length': String(size) },
      body: Readable.toWeb(stream) as unknown as BodyInit,
      // Node/undici braucht das für gestreamte Daten
      ...({ duplex: 'half' } as object),
      signal
    });
    if (!res.ok) throw new Error(await ytError(res));
    const j: any = await res.json();
    onProgress(100);
    return { id: String(j.id), privacy: String(j?.status?.privacyStatus ?? u.privacy) };
  }
}

/** Die Datei geht nur an Googles eigene Hochlade-Adresse */
export function isUploadUrl(loc: string | null): loc is string {
  if (!loc) return false;
  try {
    const u = new URL(loc);
    return u.protocol === 'https:' && ['www.googleapis.com', 'youtube.googleapis.com'].includes(u.hostname) && u.pathname === '/upload/youtube/v3/videos' && !u.port;
  } catch {
    return false;
  }
}

async function ytError(res: Response): Promise<string> {
  let reason = '';
  let msg = '';
  try {
    const j: any = await res.json();
    reason = j?.error?.errors?.[0]?.reason ?? '';
    msg = j?.error?.message ?? '';
  } catch {
    /* egal */
  }
  if (res.status === 401) return 'YouTube: Die Google-Anmeldung ist abgelaufen – bitte unter ⚙ Einstellungen neu anmelden.';
  if (/quotaExceeded|uploadLimitExceeded/i.test(reason)) return 'YouTube: Das Tageslimit ist erreicht – morgen geht es wieder.';
  if (/insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(reason + msg))
    return 'YouTube: Die Anmeldung hat noch keine YouTube-Rechte – bitte unter ⚙ Einstellungen einmal neu mit Google anmelden.';
  if (res.status === 403) return `YouTube: Zugriff verweigert. Ist die „YouTube Data API v3“ im Google-Cloud-Projekt aktiviert? ${msg}`.trim();
  if (/youtubeSignupRequired|channelNotFound/i.test(reason)) return 'YouTube: Zu diesem Google-Konto gibt es noch keinen YouTube-Kanal.';
  return `YouTube: Fehler ${res.status}${msg ? ` (${msg})` : ''}`;
}
