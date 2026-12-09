// 0.93: Outlook-Konto (Hauptprozess) – verbinden, suchen (nur lesen), senden (nur nach Bestätigung).
// Client-ID + Token liegen im DPAPI-Tresor. Verbinden öffnet den normalen Browser (Microsoft-Anmeldung).
import { ipcMain, shell } from 'electron';
import type { MainCtx } from './context';
import { exchangeOutlookCode, outlookAuthUrl, outlookPkce, validOutlookClientId, waitForOutlookCode, OutlookClient, type OutlookToken } from '../outlook';
import type { MailDraftInput } from '../../shared/mailSend';
import crypto from 'node:crypto';

export interface OutlookStatus {
  connected: boolean;
  email?: string;
  clientSet: boolean;
}

export function registerOutlookIpc(ctx: MainCtx) {
  const { wrap, log, secrets } = ctx;
  const smoke = process.env.JARVIS_SMOKE === '1';

  const readJson = async <T>(name: 'outlook_client' | 'outlook_token'): Promise<T | null> => {
    const v = await secrets.get(name);
    if (!v) return null;
    try {
      return JSON.parse(v) as T;
    } catch {
      return null;
    }
  };
  const client = new OutlookClient(
    async () => (await readJson<{ id: string }>('outlook_client'))?.id ?? null,
    () => readJson<OutlookToken>('outlook_token'),
    async (t) => {
      await secrets.set('outlook_token', JSON.stringify(t));
    }
  );

  const status = async (): Promise<OutlookStatus> => {
    const [c, t] = await Promise.all([readJson<{ id: string }>('outlook_client'), readJson<OutlookToken>('outlook_token')]);
    return { connected: !!t?.refresh_token, email: t?.email, clientSet: !!c?.id };
  };

  ipcMain.handle('outlook:status', () => wrap(status));

  ipcMain.handle('outlook:setClient', (_e, id: unknown) =>
    wrap(async () => {
      if (!validOutlookClientId(id)) throw new Error('Die Microsoft-Client-ID sieht nicht richtig aus (sie hat die Form 12345678-1234-1234-1234-123456789abc).');
      await secrets.set('outlook_client', JSON.stringify({ id: (id as string).trim() }));
      log('Outlook: Client-ID gespeichert (im Tresor)');
      return status();
    })
  );

  ipcMain.handle('outlook:connect', () =>
    wrap(async () => {
      const c = await readJson<{ id: string }>('outlook_client');
      if (!c?.id) throw new Error('Bitte zuerst die Microsoft-Client-ID eintragen (⚙ Einstellungen → Konten → Outlook).');
      const { verifier, challenge } = outlookPkce();
      const state = crypto.randomBytes(16).toString('hex');
      const wait = await waitForOutlookCode(state);
      try {
        if (smoke) {
          log('Outlook verbinden (Testmodus, Browser nicht geöffnet)');
          wait.close();
          throw new Error('Im Testmodus wird kein Browser geöffnet.');
        }
        await shell.openExternal(outlookAuthUrl(c.id, wait.redirectUri, challenge, state));
        const code = await wait.code;
        const token = await exchangeOutlookCode(c.id, code, verifier, wait.redirectUri);
        await secrets.set('outlook_token', JSON.stringify(token));
        const email = await client.email().catch(() => '');
        if (email) await secrets.set('outlook_token', JSON.stringify({ ...token, email }));
        log('Outlook verbunden (Microsoft-Anmeldung erfolgreich)');
        return status();
      } finally {
        wait.close();
      }
    })
  );

  ipcMain.handle('outlook:disconnect', () =>
    wrap(async () => {
      await secrets.delete('outlook_token');
      log('Outlook getrennt (Token gelöscht)');
      return status();
    })
  );

  ipcMain.handle('outlook:search', (_e, q: unknown) =>
    wrap(async () => {
      const query = typeof q === 'string' ? q.slice(0, 120) : '';
      const mails = await client.search(query);
      log(`Outlook-Suche: ${mails.length} Treffer (nur lesen)`);
      return mails;
    })
  );

  ipcMain.handle('outlook:send', (_e, draft: unknown) =>
    wrap(async () => {
      const d = draft as MailDraftInput;
      const msg = await client.send(d);
      log('Outlook: E-Mail gesendet (nach Bestätigung des sichtbaren Entwurfs)');
      return msg;
    })
  );
}
