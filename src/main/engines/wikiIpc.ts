// 0.72: Offline-Lexikon – Kiwix-Pakete (*.zim) unter %LOCALAPPDATA%\HabibiJarvis\kiwix, nur lesen, ohne Internet.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { ZimReader } from '../zimReader';
import { htmlToSections, leadParagraph, sectionIndex, sourceLabel, spokenSummary, type WikiHit } from '../../shared/offlineWiki';

export function kiwixDir(): string {
  return process.env.JARVIS_KIWIX_ROOT || path.join(process.env.LOCALAPPDATA || os.homedir(), 'HabibiJarvis', 'kiwix');
}

/** Lexikon-Dienst: öffnet die Pakete erst bei der ersten Frage und hält sie offen */
export function createWiki(log: (...a: unknown[]) => void) {
  let readers: ZimReader[] | null = null;
  const files = () => {
    try {
      return fs
        .readdirSync(kiwixDir())
        .filter((f) => /\.zim$/i.test(f))
        .sort()
        .reverse()
        .map((f) => path.join(kiwixDir(), f));
    } catch {
      return [];
    }
  };
  const open = () => {
    if (readers) return readers;
    readers = [];
    for (const f of files()) {
      try {
        readers.push(new ZimReader(f));
      } catch (e) {
        log('Offline-Lexikon: Paket nicht lesbar', path.basename(f), (e as Error).message);
      }
    }
    return readers;
  };
  return {
    available: () => files().length > 0,
    status: () => ({ available: files().length > 0, packages: files().map((f) => sourceLabel(f)) }),
    lookup(term: string): WikiHit | null {
      const q = term.trim().slice(0, 80);
      if (!q) return null;
      for (const r of open()) {
        const t0 = Date.now();
        const found = r.lookup(q);
        if (!found) continue;
        const sections = htmlToSections(found.html, found.title);
        // Weiterleitung auf einen Abschnitt → von dort an zusammenfassen
        const at = sectionIndex(sections, found.anchor);
        const summary = leadParagraph(at >= 0 ? sections.slice(at) : sections);
        const section = at >= 0 ? sections[at].heading : undefined;
        log(`Offline-Lexikon: „${q}“ → „${found.title}${section ? ` · ${section}` : ''}“ (${Date.now() - t0} ms)`);
        return { title: found.title, source: sourceLabel(r.file), sections, summary, spoken: spokenSummary(summary), suggestions: found.suggestions, ...(section ? { section } : {}) };
      }
      log(`Offline-Lexikon: „${q}“ nicht gefunden`);
      return null;
    },
    close() {
      readers?.forEach((r) => r.close());
      readers = null;
    }
  };
}

export type Wiki = ReturnType<typeof createWiki>;

export function registerWikiIpc(ctx: MainCtx, wiki: Wiki) {
  ipcMain.handle('wiki:status', () => wiki.status());
  ipcMain.handle('wiki:lookup', (_e, term: unknown) =>
    ctx.wrap(() => {
      if (typeof term !== 'string') throw new Error('Ungültige Anfrage.');
      if (!wiki.available()) throw new Error('Es ist noch kein Offline-Lexikon geladen.');
      return wiki.lookup(term);
    })
  );
}
