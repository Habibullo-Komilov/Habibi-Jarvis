// 0.82: Technik-Lexikon – DevDocs-Pakete (Kiwix) offline lesen, auf Deutsch erklären lassen (Offline- oder Online-KI).
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { ZimReader } from '../zimReader';
import { kiwixDir } from './wikiIpc';
import { titleKey } from '../../shared/offlineWiki';
import { docLead, findEntry, TECH_PACKAGES, TECH_SYSTEM } from '../../shared/techLex';

type Ask = (system: string, user: string, temperature?: number) => Promise<string>;

export interface TechHit {
  pkg: string;
  title: string;
  text: string;
  german: string;
  suggestions: string[];
}

export function registerTechIpc(ctx: MainCtx, ask: Ask) {
  const { wrap, log } = ctx;
  const dir = () => path.join(kiwixDir(), 'devdocs');
  const readers = new Map<string, ZimReader>();
  const fileFor = (pkg: string) => {
    try {
      return (
        fs
          .readdirSync(dir())
          .filter((f) => f.startsWith(`devdocs_en_${pkg}_`) && f.endsWith('.zim'))
          .sort()
          .pop() ?? null
      );
    } catch {
      return null;
    }
  };
  const reader = (pkg: string) => {
    if (readers.has(pkg)) return readers.get(pkg)!;
    const f = fileFor(pkg);
    if (!f) return null;
    const r = new ZimReader(path.join(dir(), f));
    readers.set(pkg, r);
    return r;
  };

  ipcMain.handle('tech:status', () => TECH_PACKAGES.filter((p) => fileFor(p.key)).map((p) => p.key));
  ipcMain.handle('tech:lookup', (_e, pkgRaw: unknown, termRaw: unknown, explain: unknown) =>
    wrap(async (): Promise<TechHit | null> => {
      const pkg = TECH_PACKAGES.find((p) => p.key === pkgRaw)?.key;
      const term = typeof termRaw === 'string' ? termRaw.trim().slice(0, 60) : '';
      if (!pkg || !term) throw new Error('Ungültige Anfrage.');
      const r = reader(pkg);
      if (!r) throw new Error('Dieses Technik-Paket ist nicht auf dem Laptop.');
      const t0 = Date.now();
      const found = r.lookup(term);
      let hit: { title: string; text: string; suggestions: string[] } | null = null;
      const exact = found && titleKey(found.title).replace(/^git /, '') === titleKey(term).replace(/^git /, '');
      if (found && exact) hit = { title: found.title, text: docLead(found.html), suggestions: found.suggestions };
      if (!hit || hit.text.length < 20) {
        // Eintrag steckt auf einer Sammelseite (z. B. Python „print“ auf „Built-in Functions“)
        const e = r.scan((title, html) => {
          const x = findEntry(html, term);
          return x ? { title: `${term} · ${title}`, text: x } : null;
        });
        if (e) hit = { ...e, suggestions: found?.suggestions ?? [] };
      }
      if (!hit && found) hit = { title: found.title, text: docLead(found.html), suggestions: found.suggestions };
      log(`Technik-Lexikon: ${pkg} „${term}“ → ${hit ? 'gefunden' : 'nichts'} (${Date.now() - t0} ms)`);
      if (!hit) return null;
      let german = '';
      if (explain !== false && hit.text.length >= 20) {
        try {
          german = (await ask(TECH_SYSTEM, `Dokumentation ${pkg}, Eintrag „${hit.title}“:\n${hit.text}`, 0.3)).trim().slice(0, 1500);
        } catch {
          german = '';
        }
      }
      return { pkg, ...hit, german };
    })
  );
}
