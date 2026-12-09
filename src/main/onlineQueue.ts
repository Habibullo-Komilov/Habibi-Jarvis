// 0.73: Gemerkte Online-Fragen (Datei im Benutzerordner). Nachgeholt wird über die Oberfläche wie eine normale Frage.
import fs from 'node:fs';
import { addToQueue, pruneQueue, type QueueItem, type QueueKind } from '../shared/onlineQueue';

/** wie lange eine ausgegebene Frage als „läuft gerade“ gilt, bevor sie erneut ausgegeben wird */
const INFLIGHT_MS = 10 * 60_000;

export class OnlineQueue {
  private items: QueueItem[] = [];
  private inflight = new Map<string, number>();

  constructor(
    private file: string,
    private log: (...a: unknown[]) => void
  ) {
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (Array.isArray(j))
        this.items = j.filter((x) => x && typeof x.id === 'string' && typeof x.text === 'string' && typeof x.at === 'number' && ['wetter', 'mail', 'nachrichten'].includes(x.kind));
    } catch {
      /* noch nichts gemerkt */
    }
  }

  private save() {
    try {
      if (this.items.length) fs.writeFileSync(this.file, JSON.stringify(this.items), 'utf8');
      else fs.rmSync(this.file, { force: true });
    } catch (e) {
      this.log('Warteschlange nicht gespeichert:', (e as Error).message);
    }
  }

  size(now = Date.now()) {
    return pruneQueue(this.items, now).keep.length;
  }

  list(): QueueItem[] {
    return [...this.items];
  }

  add(text: string, kind: QueueKind, now = Date.now()) {
    this.items = addToQueue(this.items, text, kind, now, Math.random().toString(36).slice(2, 10));
    this.save();
    this.log(`Warteschlange: ${kind}-Frage gemerkt (${this.items.length} offen)`);
  }

  /** Fällige Fragen zum Nachholen (verfallene fliegen raus, laufende werden nicht doppelt ausgegeben) */
  take(now = Date.now()): QueueItem[] {
    const { keep, expired } = pruneQueue(this.items, now);
    if (expired.length) {
      this.items = keep;
      this.save();
      this.log(`Warteschlange: ${expired.length} alte Frage(n) verfallen`);
    }
    const due = keep.filter((x) => !(now - (this.inflight.get(x.id) ?? -Infinity) < INFLIGHT_MS));
    due.forEach((x) => this.inflight.set(x.id, now));
    return due;
  }

  /** Nachgeholt → raus */
  done(ids: string[]) {
    const set = new Set(ids);
    const before = this.items.length;
    this.items = this.items.filter((x) => !set.has(x.id));
    ids.forEach((id) => this.inflight.delete(id));
    if (this.items.length !== before) {
      this.save();
      this.log(`Warteschlange: ${before - this.items.length} Frage(n) nachgeholt`);
    }
  }

  clear() {
    const n = this.items.length;
    this.items = [];
    this.inflight.clear();
    this.save();
    return n;
  }
}
