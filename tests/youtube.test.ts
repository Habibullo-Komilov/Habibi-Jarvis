import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { channelSay, checkUpload, hasYouTubeScope, mapChannel, parseYouTubeCommand, titleFromFile, uploadMeta, YT_SCOPES } from '../src/shared/youtube';
import { isUploadUrl, YouTubeClient } from '../src/main/youtube';
import { GOOGLE_SCOPES } from '../src/main/google';
import { parseVideoCommand } from '../src/shared/videoEdit';

describe('0.68 YouTube – Befehle', () => {
  it('erkennt Kanal und Hochladen', () => {
    expect(parseYouTubeCommand('Mein YouTube-Kanal')).toEqual({ mode: 'stats' });
    expect(parseYouTubeCommand('Jarvis, wie läuft mein YouTube?')).toEqual({ mode: 'stats' });
    expect(parseYouTubeCommand('Wie viele Aufrufe habe ich auf YouTube')).toEqual({ mode: 'stats' });
    expect(parseYouTubeCommand('Lade das Video auf YouTube hoch')).toEqual({ mode: 'upload' });
    expect(parseYouTubeCommand('YouTube hochladen')).toEqual({ mode: 'upload' });
    expect(parseYouTubeCommand('Stell das Video auf YouTube')).toEqual({ mode: 'upload' });
  });
  it('lässt anderes in Ruhe', () => {
    expect(parseYouTubeCommand('Öffne YouTube')).toBeNull();
    expect(parseYouTubeCommand('Lösch mein YouTube-Video')).toBeNull();
    expect(parseYouTubeCommand('Mein Kanal')).toBeNull();
    // Video-Befehle mit YouTube gehen an YouTube, nicht an den Video-Schnitt
    expect(parseVideoCommand('Lade das Video auf YouTube hoch')).toBeNull();
  });
});

describe('0.68 YouTube – Angaben', () => {
  const ok = { title: 'Mein Video', description: 'Hallo', privacy: 'private' as const, madeForKids: false };
  it('prüft wie YouTube', () => {
    expect(checkUpload(ok)).toBeNull();
    expect(checkUpload({ ...ok, title: '  ' })).toMatch(/Titel/);
    expect(checkUpload({ ...ok, title: 'x'.repeat(101) })).toMatch(/100/);
    expect(checkUpload({ ...ok, title: 'a <b>' })).toMatch(/Klammern/);
    expect(checkUpload({ ...ok, description: 'ä'.repeat(2501) })).toMatch(/zu lang/);
    expect(checkUpload({ ...ok, privacy: 'jeder' as never })).toMatch(/Sichtbarkeit/);
    expect(checkUpload({ ...ok, madeForKids: undefined })).toMatch(/Kinder/);
  });
  it('setzt die Sichtbarkeit immer ausdrücklich', () => {
    const m = uploadMeta(ok);
    expect(m.status).toEqual({ privacyStatus: 'private', selfDeclaredMadeForKids: false });
    expect(m.snippet.title).toBe('Mein Video');
  });
  it('Titel aus Dateiname, Zahlen, Rechte', () => {
    expect(titleFromFile('Urlaub_2026-gekuerzt.mp4')).toBe('Urlaub 2026 gekuerzt');
    const c = mapChannel({ snippet: { title: 'Habibi' }, statistics: { subscriberCount: '1200', viewCount: '45000', videoCount: '12' } });
    expect(channelSay(c)).toBe('Habibi: 1.200 Abonnenten, 45.000 Aufrufe insgesamt bei 12 Videos.');
    expect(mapChannel({ statistics: { hiddenSubscriberCount: true } }).subscribers).toBeNull();
    expect(hasYouTubeScope(undefined)).toBeNull();
    expect(hasYouTubeScope('https://www.googleapis.com/auth/gmail.readonly')).toBe(false);
    expect(hasYouTubeScope(YT_SCOPES.join(' ') + ' x')).toBe(true);
    for (const s of YT_SCOPES) expect(GOOGLE_SCOPES).toContain(s);
  });
  it('Datei geht nur an Googles Hochlade-Adresse', () => {
    expect(isUploadUrl('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=abc')).toBe(true);
    expect(isUploadUrl('https://youtube.googleapis.com/upload/youtube/v3/videos?upload_id=abc')).toBe(true);
    expect(isUploadUrl('https://evil.example.com/upload/youtube/v3/videos')).toBe(false);
    expect(isUploadUrl('http://www.googleapis.com/upload/youtube/v3/videos')).toBe(false);
    expect(isUploadUrl(null)).toBe(false);
  });
});

describe('0.68 YouTube – Client (nachgebauter Server, nichts wird gesendet)', () => {
  const auth = (answers: Record<string, unknown>) => ({
    accessToken: async () => 'TOKEN',
    api: async (url: string) => {
      const k = Object.keys(answers).find((x) => url.includes(x));
      return k ? answers[k] : {};
    }
  });

  it('Kanal + letzte Videos', async () => {
    const yt = new YouTubeClient(
      auth({
        '/channels?': { items: [{ snippet: { title: 'K' }, statistics: { viewCount: '10', videoCount: '2', subscriberCount: '3' }, contentDetails: { relatedPlaylists: { uploads: 'UU1' } } }] },
        '/playlistItems?': { items: [{ contentDetails: { videoId: 'a' } }, { contentDetails: { videoId: 'b' } }] },
        '/videos?': {
          items: [
            { id: 'a', snippet: { title: 'Alt', publishedAt: '2026-01-01T00:00:00Z' }, statistics: { viewCount: '5' }, status: { privacyStatus: 'public' } },
            { id: 'b', snippet: { title: 'Neu', publishedAt: '2026-06-01T00:00:00Z' }, statistics: { viewCount: '7' }, status: { privacyStatus: 'private' } }
          ]
        }
      }),
      fetch
    );
    const r = await yt.overview();
    expect(r.channel?.title).toBe('K');
    expect(r.videos.map((v) => v.title)).toEqual(['Neu', 'Alt']);
  });

  it('Hochladen: Sitzung mit Metadaten, dann Datei an die Location-Adresse', async () => {
    const file = path.join(os.tmpdir(), `yt-test-${Date.now()}.mp4`);
    fs.writeFileSync(file, Buffer.alloc(300_000, 1));
    const calls: { url: string; method: string; headers: Record<string, string>; body: unknown; bytes?: number }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      const h = init.headers as Record<string, string>;
      if (init.method === 'POST') {
        calls.push({ url, method: 'POST', headers: h, body: JSON.parse(String(init.body)) });
        return new Response('', { status: 200, headers: { location: 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&upload_id=X' } });
      }
      const bytes = (await new Response(init.body as BodyInit).arrayBuffer()).byteLength;
      calls.push({ url, method: String(init.method), headers: h, body: null, bytes });
      return new Response(JSON.stringify({ id: 'vid123', status: { privacyStatus: 'private' } }), { status: 200 });
    }) as unknown as typeof fetch;
    const pcts: number[] = [];
    try {
      const r = await new YouTubeClient(auth({}), fake).upload(file, { title: 'T', description: '', privacy: 'private', madeForKids: false }, (p) => pcts.push(p));
      expect(r).toEqual({ id: 'vid123', privacy: 'private' });
      expect(calls[0].url).toContain('uploadType=resumable');
      expect(calls[0].headers.Authorization).toBe('Bearer TOKEN');
      expect(calls[0].headers['X-Upload-Content-Length']).toBe('300000');
      expect((calls[0].body as { status: { privacyStatus: string } }).status.privacyStatus).toBe('private');
      expect(calls[1].method).toBe('PUT');
      expect(calls[1].bytes).toBe(300000);
      expect(calls[1].headers.Authorization).toBeUndefined();
      expect(pcts[pcts.length - 1]).toBe(100);
    } finally {
      fs.rmSync(file, { force: true });
    }
  });

  it('Fremde Hochlade-Adresse → abgebrochen, Datei wird nicht gesendet', async () => {
    const file = path.join(os.tmpdir(), `yt-test2-${Date.now()}.mp4`);
    fs.writeFileSync(file, Buffer.alloc(1000));
    let puts = 0;
    const fake = (async (_u: string, init: RequestInit) => {
      if (init.method === 'PUT') puts++;
      return new Response('', { status: 200, headers: { location: 'https://evil.example.com/x' } });
    }) as unknown as typeof fetch;
    try {
      await expect(new YouTubeClient(auth({}), fake).upload(file, { title: 'T', description: '', privacy: 'private', madeForKids: false }, () => undefined)).rejects.toThrow(/Hochlade-Adresse/);
      expect(puts).toBe(0);
    } finally {
      fs.rmSync(file, { force: true });
    }
  });

  it('verständliche Fehler (Tageslimit, fehlende Rechte)', async () => {
    const file = path.join(os.tmpdir(), `yt-test3-${Date.now()}.mp4`);
    fs.writeFileSync(file, Buffer.alloc(10));
    const answer = (reason: string, status: number) =>
      (async () => new Response(JSON.stringify({ error: { message: 'm', errors: [{ reason }] } }), { status })) as unknown as typeof fetch;
    const u = { title: 'T', description: '', privacy: 'private' as const, madeForKids: false };
    try {
      await expect(new YouTubeClient(auth({}), answer('quotaExceeded', 403)).upload(file, u, () => undefined)).rejects.toThrow(/Tageslimit/);
      await expect(new YouTubeClient(auth({}), answer('insufficientPermissions', 403)).upload(file, u, () => undefined)).rejects.toThrow(/neu mit Google anmelden/);
    } finally {
      fs.rmSync(file, { force: true });
    }
  });
});
