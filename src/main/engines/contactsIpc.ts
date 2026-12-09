// 0.99 (Phase 4, Punkt 10): Kontakte-Import + Mail-Konten-Slots – IPC.
// Kanäle: contacts:import (Dateidialog .vcf/.csv), contacts:add, mailAccounts:list/add/remove/setActive.
// Bestehende Kanäle contacts:save/remove (main.ts) bleiben unverändert.
import { dialog, ipcMain, safeStorage } from 'electron';
import type { MainCtx } from './context';
import { PersonalStore } from '../personal';
import { electronCipher } from '../secrets';
import { MailAccountsStore } from '../mailAccounts';
import { listImported, parseContactsFile, saveImported } from '../contacts';
import type { ImportedContact } from '../../shared/contacts';

export function registerContactsIpc(ctx: MainCtx, dir: () => string, sharedPersonal?: () => PersonalStore) {
  const { wrap, log } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';
  // 0.99: gemeinsame PersonalStore-Instanz aus main.ts nutzen (sonst könnte ein späteres
  // contacts:save den Import aus einem alten Cache überschreiben). Rückfall: frische Instanz.
  const personal = () => sharedPersonal?.() ?? new PersonalStore(dir(), electronCipher(safeStorage));
  const mailAccounts = new MailAccountsStore(dir());

  ipcMain.handle('contacts:import', () =>
    wrap(async () => {
      const p = personal();
      if (smoke) return listImported(p);
      const win = ctx.window();
      const opts: Electron.OpenDialogOptions = {
        title: 'Kontakte importieren (.vcf oder .csv)',
        properties: ['openFile'],
        filters: [
          { name: 'Kontakte (vCard/CSV)', extensions: ['vcf', 'csv'] },
          { name: 'Alle Dateien', extensions: ['*'] }
        ]
      };
      const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
      if (r.canceled || !r.filePaths[0]) return listImported(p);
      const parsed = parseContactsFile(r.filePaths[0]);
      if (!parsed.length) throw new Error('In dieser Datei habe ich keine Kontakte gefunden. Bitte eine .vcf- oder .csv-Datei mit Kontakten wählen.');
      const res = await saveImported(p, parsed);
      log(`Kontakte-Import: ${res.added} neu, ${res.duplicates} Dubletten übersprungen`);
      return res.list;
    })
  );

  ipcMain.handle('contacts:add', (_e, c: unknown) =>
    wrap(async () => {
      const o = (c ?? {}) as Partial<ImportedContact>;
      const name = typeof o.name === 'string' ? o.name.replace(/\s+/g, ' ').trim().slice(0, 60) : '';
      if (!name) throw new Error('Bitte einen Namen eintragen.');
      const one: ImportedContact = {
        name,
        ...(typeof o.phone === 'string' && o.phone.trim() ? { phone: o.phone.trim() } : {}),
        ...(typeof o.email === 'string' && o.email.trim() ? { email: o.email.trim() } : {}),
        ...(typeof o.note === 'string' && o.note.trim() ? { note: o.note.trim().slice(0, 200) } : {})
      };
      const res = await saveImported(personal(), [one]);
      if (!res.added) throw new Error('Dieser Kontakt ist schon vorhanden (gleiche E-Mail oder Nummer).');
      log('Kontakt manuell hinzugefügt');
      return res.list;
    })
  );

  // ---------- Mail-Konten-Slots ----------
  ipcMain.handle('mailAccounts:list', () =>
    wrap(async () => {
      // Erster Aufruf: das schon verbundene Hauptkonto als Slot zeigen (Token bleibt im Tresor)
      let email: string | undefined;
      try {
        const raw = await ctx.secrets.get('google_token');
        if (raw) email = (JSON.parse(raw) as { email?: string }).email;
      } catch {
        /* kein Token lesbar */
      }
      return mailAccounts.seed({ id: 'slot-haupt1', label: 'Hauptkonto', ...(email ? { email } : {}), connected: !!email, active: true });
    })
  );
  ipcMain.handle('mailAccounts:add', (_e, label: unknown) =>
    wrap(async () => mailAccounts.add(typeof label === 'string' ? label : ''))
  );
  ipcMain.handle('mailAccounts:remove', (_e, id: unknown) =>
    wrap(async () => {
      if (typeof id !== 'string') throw new Error('Bitte ein Konto wählen.');
      return mailAccounts.remove(id);
    })
  );
  ipcMain.handle('mailAccounts:setActive', (_e, id: unknown) =>
    wrap(async () => {
      if (typeof id !== 'string') throw new Error('Bitte ein Konto wählen.');
      return mailAccounts.setActive(id);
    })
  );
}
