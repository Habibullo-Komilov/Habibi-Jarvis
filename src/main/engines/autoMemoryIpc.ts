// 0.93: Automatisches Gedächtnis (Hauptprozess) – Datei auto-memory.json im Benutzerordner.
// Lernen läuft nach jeder echten Antwort im Hintergrund: erst feste Muster, dann (nur online) ein KI-Vorschlag.
// Geheimnisse werden nie gespeichert (Filter in shared/autoMemory). Alles bleibt auf diesem Laptop.
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import {
  addEpisode,
  autoMemoryForPrompt,
  EXTRACT_SYSTEM,
  extractFactsFromText,
  isSensitiveMemory,
  mergeFacts,
  parseExtractedFacts,
  recallAnswer,
  searchMemory,
  type AutoMemoryData
} from '../../shared/autoMemory';
import { writeFileAtomic } from '../safeWrite';

let counter = 0;
const makeId = () => `m${Date.now().toString(36)}${(counter++).toString(36)}`;

export class AutoMemoryStore {
  private data: AutoMemoryData = { facts: [], episodes: [] };
  private busy = false;

  constructor(
    private file: string,
    private deps: { log: (...a: unknown[]) => void; extractOnline: (system: string, user: string) => Promise<string | null> }
  ) {
    try {
      const j = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (j && Array.isArray(j.facts) && Array.isArray(j.episodes)) {
        this.data = {
          facts: j.facts.filter((f: any) => f && typeof f.text === 'string' && !isSensitiveMemory(f.text)),
          episodes: j.episodes.filter((e: any) => e && typeof e.user === 'string')
        };
      }
    } catch {
      /* noch kein Gedächtnis */
    }
  }

  private save() {
    try {
      writeFileAtomic(this.file, JSON.stringify(this.data, null, 1), 0o600);
    } catch (e) {
      this.deps.log('Auto-Gedächtnis nicht gespeichert:', (e as Error).message);
    }
  }

  list() {
    return { facts: [...this.data.facts].sort((a, b) => b.updatedAt - a.updatedAt), episodes: this.data.episodes.length };
  }

  promptFor(query: string): string {
    return autoMemoryForPrompt(this.data, query);
  }

  recall(query: string): string {
    return recallAnswer(searchMemory(this.data, query));
  }

  deleteFact(id: string): boolean {
    const before = this.data.facts.length;
    this.data.facts = this.data.facts.filter((f) => f.id !== id);
    if (this.data.facts.length === before) return false;
    this.save();
    return true;
  }

  clearEpisodes() {
    this.data.episodes = [];
    this.save();
  }

  clearAll() {
    this.data = { facts: [], episodes: [] };
    this.save();
  }

  /** Nach einem Austausch lernen (Hintergrund, blockiert nie die Antwort) */
  learn(userText: string, assistantText: string) {
    const user = (userText ?? '').trim();
    const assistant = (assistantText ?? '').trim();
    if (!user || user.length > 600 || !assistant) return;
    if (isSensitiveMemory(user)) return;
    if (this.busy) return;
    this.busy = true;
    void (async () => {
      try {
        const now = Date.now();
        this.data = addEpisode(this.data, { id: makeId(), at: now, user: user.slice(0, 500), assistant: assistant.slice(0, 500) });
        let r = mergeFacts(this.data, extractFactsFromText(user), 'auto', now, makeId);
        this.data = r.data;
        let added = r.added;
        // KI-Vorschlag nur online und nur für Sätze, die etwas über den Inhaber verraten könnten
        if (/\b(ich|mein|meine|mir|mich)\b/i.test(user) && user.length >= 12) {
          const raw = await this.deps.extractOnline(EXTRACT_SYSTEM, `Benutzer: ${user}\nAssistent: ${assistant.slice(0, 400)}`).catch(() => null);
          if (raw) {
            r = mergeFacts(this.data, parseExtractedFacts(raw), 'ki', now, makeId);
            this.data = r.data;
            added += r.added;
          }
        }
        this.save();
        if (added) this.deps.log(`Auto-Gedächtnis: ${added} neue(r) Fakt(en) gemerkt (gesamt ${this.data.facts.length})`);
      } catch (e) {
        this.deps.log('Auto-Gedächtnis: Lernen fehlgeschlagen:', (e as Error).message);
      } finally {
        this.busy = false;
      }
    })();
  }
}

export function registerAutoMemoryIpc(ctx: MainCtx, store: AutoMemoryStore) {
  const { wrap, log } = ctx;
  ipcMain.handle('automem:list', () => wrap(() => store.list()));
  ipcMain.handle('automem:delete', (_e, id: unknown) =>
    wrap(() => {
      if (typeof id !== 'string') throw new Error('Ungültiger Eintrag.');
      const ok = store.deleteFact(id);
      if (ok) log('Auto-Gedächtnis: ein Fakt vom Inhaber gelöscht');
      return ok;
    })
  );
  ipcMain.handle('automem:recall', (_e, q: unknown) => wrap(() => store.recall(typeof q === 'string' ? q.slice(0, 200) : '')));
  ipcMain.handle('automem:clearEpisodes', () =>
    wrap(() => {
      store.clearEpisodes();
      log('Auto-Gedächtnis: Gesprächsausschnitte gelöscht (Verlauf gelöscht)');
      return true;
    })
  );
}

export function autoMemoryFile(dir: string) {
  return path.join(dir, 'auto-memory.json');
}
