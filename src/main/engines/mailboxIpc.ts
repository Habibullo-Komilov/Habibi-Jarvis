// 0.76: Postfach-Analyse + Abo-Übersicht – nur lesen. Abmelde-Seiten öffnet nur der Inhaber per Klick (geprüfte https-Adresse).
import fs from 'node:fs';
import { ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import type { GmailClient } from '../google';
import { analyzeMailbox, type MailHead, type SenderRow } from '../../shared/mailbox';

interface Deps {
  gmail: () => GmailClient | null;
  connected: () => Promise<boolean>;
}

export function registerMailboxIpc(ctx: MainCtx, win: () => BrowserWindow | null, deps: Deps) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  /** zuletzt gezeigte Abmelde-Adressen – nur diese dürfen geöffnet werden */
  let allowed = new Set<string>();

  ipcMain.handle('mailbox:analyze', () =>
    wrap(async (): Promise<{ rows: SenderRow[]; mails: number; days: number } | null> => {
      let heads: MailHead[];
      const days = 90;
      if (smoke && process.env.JARVIS_SMOKE_MAIL) {
        // Testmodus: Beispieldaten statt echtem Postfach
        heads = JSON.parse(fs.readFileSync(process.env.JARVIS_SMOKE_MAIL, 'utf8'));
      } else {
        if (!(await deps.connected())) return null;
        const g = deps.gmail();
        if (!g) return null;
        const t0 = Date.now();
        heads = await g.heads(days, 250, (done, total) => {
          if (done % 10 === 0 || done === total) win()?.webContents.send('mailbox:progress', { done, total });
        });
        log(`Postfach-Analyse: ${heads.length} Kopfzeilen in ${Math.round((Date.now() - t0) / 1000)} s gelesen (nur lesen)`);
      }
      const rows = analyzeMailbox(heads);
      allowed = new Set(rows.map((r) => r.unsubUrl).filter((u): u is string => !!u));
      log(`Postfach-Analyse: ${rows.length} Absender, ${rows.filter((r) => r.unsubUrl || r.unsubMail).length} mit Abmelde-Weg`);
      return { rows, mails: heads.length, days };
    })
  );

  // Abmelde-Seite im Browser öffnen – nur nach Klick des Inhabers, nur eine Adresse aus der letzten Analyse
  ipcMain.handle('mailbox:openUnsub', async (_e, url: unknown) => {
    if (typeof url !== 'string' || !allowed.has(url) || !/^https:\/\//i.test(url)) return false;
    log('Postfach: Abmelde-Seite geöffnet (Klick des Inhabers)');
    if (!smoke) await shell.openExternal(url);
    return true;
  });
}
