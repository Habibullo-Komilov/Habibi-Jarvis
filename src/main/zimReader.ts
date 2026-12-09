// 0.72: Leser für Kiwix-ZIM-Dateien (Offline-Wikipedia) – reines TypeScript, keine nativen Module, kein Fremdprogramm.
// Format: https://wiki.openzim.org/wiki/ZIM_file_format · Cluster mit zstd (Node-zlib) oder unkomprimiert; xz wird nicht unterstützt.
// Nur lesen: die Datei wird nie verändert.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { pickTitle, titleKey } from '../shared/offlineWiki';

const MAGIC = 0x044d495a;

interface Dirent {
  ns: string;
  url: string;
  title: string;
  mime: number;
  redirect?: number;
  cluster?: number;
  blob?: number;
}

export class ZimReader {
  readonly entryCount: number;
  private fd: number;
  private urlPtrPos: number;
  private clusterPtrPos: number;
  private clusterCount: number;
  private checksumPos: number;
  private mimes: string[] = [];
  private index: { keys: string[]; ids: number[]; titles: string[] } | null = null;
  private cache = new Map<number, Buffer>();

  constructor(readonly file: string) {
    this.fd = fs.openSync(file, 'r');
    try {
      const h = this.read(0, 80);
      if (h.readUInt32LE(0) !== MAGIC) throw new Error('Das ist keine ZIM-Datei.');
      this.entryCount = h.readUInt32LE(24);
      this.clusterCount = h.readUInt32LE(28);
      this.urlPtrPos = Number(h.readBigUInt64LE(32));
      this.clusterPtrPos = Number(h.readBigUInt64LE(48));
      this.checksumPos = Number(h.readBigUInt64LE(72));
      const mimeList = this.read(Number(h.readBigUInt64LE(56)), 4096);
      for (let p = 0; p < mimeList.length; ) {
        const e = mimeList.indexOf(0, p);
        if (e <= p) break;
        this.mimes.push(mimeList.toString('utf8', p, e));
        p = e + 1;
      }
    } catch (e) {
      fs.closeSync(this.fd);
      throw e;
    }
  }

  close() {
    try {
      fs.closeSync(this.fd);
    } catch {
      /* schon zu */
    }
    this.cache.clear();
  }

  private read(pos: number, len: number): Buffer {
    const b = Buffer.alloc(len);
    const n = fs.readSync(this.fd, b, 0, len, pos);
    return n < len ? b.subarray(0, n) : b;
  }

  private parseDirent(b: Buffer): Dirent | null {
    const mime = b.readUInt16LE(0);
    const ns = String.fromCharCode(b[3]);
    if (mime === 0xfffe || mime === 0xfffd) return null; // alte Link-/Lösch-Einträge
    const redirect = mime === 0xffff;
    const u0 = redirect ? 12 : 16;
    const u1 = b.indexOf(0, u0);
    const t1 = u1 < 0 ? -1 : b.indexOf(0, u1 + 1);
    if (u1 < 0 || t1 < 0) return null;
    const url = b.toString('utf8', u0, u1);
    const title = b.toString('utf8', u1 + 1, t1) || url;
    return redirect ? { ns, url, title, mime, redirect: b.readUInt32LE(8) } : { ns, url, title, mime, cluster: b.readUInt32LE(8), blob: b.readUInt32LE(12) };
  }

  private dirent(i: number): Dirent | null {
    if (i < 0 || i >= this.entryCount) return null;
    const p = Number(this.read(this.urlPtrPos + 8 * i, 8).readBigUInt64LE(0));
    return this.parseDirent(this.read(p, 1024));
  }

  private isArticle(d: Dirent | null): d is Dirent {
    if (!d || (d.ns !== 'C' && d.ns !== 'A')) return false;
    return d.redirect !== undefined || this.mimes[d.mime] === 'text/html';
  }

  /** Titel-Verzeichnis einmal im Speicher aufbauen (alle Artikel + Weiterleitungen) */
  private buildIndex() {
    if (this.index) return this.index;
    const ptrs = this.read(this.urlPtrPos, 8 * this.entryCount);
    const at = (i: number) => Number(ptrs.readBigUInt64LE(8 * i));
    let lo = Infinity;
    let hi = 0;
    for (let i = 0; i < this.entryCount; i++) {
      const p = at(i);
      if (p < lo) lo = p;
      if (p > hi) hi = p;
    }
    // Verzeichniseinträge liegen meist an einem Stück → ein großer Lesezugriff statt zehntausender kleiner
    const span = hi - lo + 1024;
    const block = span > 0 && span < 64 * 1024 * 1024 ? this.read(lo, span) : null;
    const keys: string[] = [];
    const ids: number[] = [];
    const titles: string[] = [];
    for (let i = 0; i < this.entryCount; i++) {
      const p = at(i);
      const d = block ? this.parseDirent(block.subarray(p - lo, p - lo + 1024)) : this.dirent(i);
      if (!this.isArticle(d)) continue;
      keys.push(titleKey(d.title));
      ids.push(i);
      titles.push(d.title);
    }
    this.index = { keys, ids, titles };
    return this.index;
  }

  private blob(cluster: number, blob: number): Buffer {
    let data = this.cache.get(cluster);
    if (!data) {
      if (cluster >= this.clusterCount) throw new Error('Beschädigter Eintrag.');
      const ptr = this.read(this.clusterPtrPos + 8 * cluster, 16);
      const start = Number(ptr.readBigUInt64LE(0));
      // letzter Cluster endet dort, wo die Prüfsumme beginnt (Kopf, Feld 72)
      const end = cluster + 1 < this.clusterCount ? Number(ptr.readBigUInt64LE(8)) : this.checksumPos;
      if (end <= start || end - start > 256 * 1024 * 1024) throw new Error('Beschädigter Eintrag.');
      const raw = this.read(start, end - start);
      const comp = raw[0] & 0x0f;
      const extended = (raw[0] & 0x10) !== 0;
      let body: Buffer;
      if (comp === 5) body = zlib.zstdDecompressSync(raw.subarray(1));
      else if (comp === 0 || comp === 1) body = raw.subarray(1);
      else throw new Error('Dieses Lexikon-Paket ist im alten xz-Format gepackt – bitte ein neueres Paket laden.');
      data = Buffer.from(body);
      (data as Buffer & { ext?: boolean }).ext = extended;
      this.cache.set(cluster, data);
      if (this.cache.size > 8) this.cache.delete(this.cache.keys().next().value as number);
    }
    const ext = (data as Buffer & { ext?: boolean }).ext;
    const size = ext ? 8 : 4;
    const off = (k: number) => (ext ? Number(data!.readBigUInt64LE(k * size)) : data!.readUInt32LE(k * size));
    const a = off(blob);
    const b = off(blob + 1);
    if (b < a || b > data.length) throw new Error('Beschädigter Eintrag.');
    return data.subarray(a, b);
  }

  /** Eintrag über seine Adresse finden (Einträge sind nach Namensraum + Adresse sortiert) */
  private findUrl(ns: string, url: string): number {
    const want = Buffer.from(ns + '/' + url, 'utf8');
    let lo = 0;
    let hi = this.entryCount - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const d = this.dirent(mid);
      const c = d ? Buffer.compare(Buffer.from(d.ns + '/' + d.url, 'utf8'), want) : -1;
      if (c === 0) return mid;
      if (c < 0) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }

  /** Weiterleitungen folgen (Eintrags-Weiterleitung oder HTML-Weiterleitung „meta refresh“) */
  private resolve(i: number): { d: Dirent; html: string; anchor?: string } | null {
    let d = this.dirent(i);
    let anchor: string | undefined;
    for (let n = 0; n < 6 && d; n++) {
      if (d.redirect !== undefined) {
        d = this.dirent(d.redirect);
        continue;
      }
      if (d.cluster === undefined || d.blob === undefined) return null;
      const html = this.blob(d.cluster, d.blob).toString('utf8');
      const m = html.length < 4000 ? html.match(/http-equiv=["']refresh["'][^>]*url=['"]?\.?\/?([^'"#>]+)(?:#([^'">]+))?/i) : null;
      if (!m) return { d, html, anchor };
      let target = m[1];
      try {
        target = decodeURIComponent(target);
      } catch {
        /* so lassen */
      }
      if (m[2]) anchor = m[2];
      const j = this.findUrl(d.ns, target);
      if (j < 0) return { d, html, anchor };
      d = this.dirent(j);
    }
    return null;
  }

  /** Artikel suchen: bester Titel + ähnliche Titel; null = nichts gefunden */
  lookup(query: string): { title: string; html: string; suggestions: string[]; anchor?: string } | null {
    const idx = this.buildIndex();
    const pick = pickTitle(idx.keys, query);
    if (!pick) return null;
    const res = this.resolve(idx.ids[pick.index]);
    if (!res) return null;
    const { d, html } = res;
    let anchor = res.anchor;
    if (anchor) {
      try {
        anchor = decodeURIComponent(anchor);
      } catch {
        /* so lassen */
      }
      anchor = anchor.replace(/_/g, ' ');
    }
    const seen = new Set([titleKey(d.title)]);
    const suggestions: string[] = [];
    for (const i of pick.suggestions) {
      const t = idx.titles[i];
      if (!seen.has(titleKey(t))) suggestions.push(t), seen.add(titleKey(t));
    }
    return { title: d.title, html, suggestions, ...(anchor ? { anchor } : {}) };
  }

  /** 0.82: alle Artikel (ohne Weiterleitungen) durchgehen, bis fn etwas liefert – Volltextsuche im Technik-Lexikon */
  scan<T>(fn: (title: string, html: string) => T | null): T | null {
    for (const id of this.buildIndex().ids) {
      const d = this.dirent(id);
      if (!d || d.redirect !== undefined || d.cluster === undefined || d.blob === undefined) continue;
      const r = fn(d.title, this.blob(d.cluster, d.blob).toString('utf8'));
      if (r) return r;
    }
    return null;
  }

  /** Anzahl der Artikel (inkl. Weiterleitungen) */
  articleCount(): number {
    return this.buildIndex().ids.length;
  }
}
