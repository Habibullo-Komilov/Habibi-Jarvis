// 0.99 (Phase 4, Punkt 9): Bahn-IPC – Kanäle bahn:search/journeys/watch/watchLast/unwatch/status,
// Änderungen als Ereignis 'bahn:alert' (deutscher Text) ans Fenster.
import { ipcMain, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import { BahnWatcher, bahnJourneys } from '../bahn';
import { formatJourney, formatJourneys, type BahnJourney } from '../../shared/bahn';

export function registerBahnIpc(ctx: MainCtx, win: () => BrowserWindow | null) {
  const { wrap, log } = ctx;
  let lastJourneys: BahnJourney[] = [];
  const watcher = new BahnWatcher(
    (url, init) => fetch(url, init),
    (text) => {
      win()?.webContents.send('bahn:alert', text);
    },
    log
  );

  const homeStation = (): string => ctx.store.getSettings().weatherPlace?.name?.trim() ?? '';

  async function search(from: unknown, to: unknown, when: unknown): Promise<BahnJourney[]> {
    const toName = typeof to === 'string' ? to.trim() : '';
    if (toName.length < 2) throw new Error('Wohin soll es gehen? Bitte ein Ziel nennen.');
    let fromName = typeof from === 'string' ? from.trim() : '';
    if (!fromName) fromName = homeStation();
    if (!fromName) throw new Error('Von wo soll es losgehen? Bitte einen Startbahnhof nennen (oder den Wohnort in den Einstellungen festlegen).');
    const whenIso = typeof when === 'string' ? when : '';
    const list = await bahnJourneys((url, init) => fetch(url, init), fromName, toName, whenIso);
    lastJourneys = list;
    log(`Bahn: ${list.length} Verbindungen ${fromName} → ${toName}`);
    return list;
  }

  ipcMain.handle('bahn:search', (_e, from: unknown, to: unknown, when: unknown) =>
    wrap(async () => formatJourneys(await search(from, to, when)))
  );
  ipcMain.handle('bahn:journeys', (_e, from: unknown, to: unknown, when: unknown) => wrap(() => search(from, to, when)));

  ipcMain.handle('bahn:watch', (_e, journey: unknown) =>
    wrap(async () => {
      const j = journey as BahnJourney | null;
      if (!j || typeof j !== 'object' || typeof j.from !== 'string' || typeof j.to !== 'string' || typeof j.departure !== 'string')
        throw new Error('Bitte zuerst eine Verbindung suchen und dann überwachen.');
      const safe: BahnJourney = {
        id: String(j.id ?? `${j.departure}|${j.to}`),
        from: j.from.slice(0, 80),
        to: j.to.slice(0, 80),
        departure: j.departure,
        arrival: typeof j.arrival === 'string' ? j.arrival : j.departure,
        delayMin: Number.isFinite(j.delayMin) ? Math.round(j.delayMin) : 0,
        transfers: Number.isFinite(j.transfers) ? Math.max(0, Math.round(j.transfers)) : 0,
        ...(typeof j.platform === 'string' ? { platform: j.platform.slice(0, 10) } : {}),
        ...(j.cancelled === true ? { cancelled: true } : {}),
        trains: Array.isArray(j.trains) ? j.trains.map((t) => String(t).slice(0, 30)).slice(0, 6) : [],
        ...(typeof j.fromId === 'string' ? { fromId: j.fromId } : {}),
        ...(typeof j.toId === 'string' ? { toId: j.toId } : {})
      };
      return watcher.watch(safe) + ' ' + formatJourney(safe);
    })
  );

  ipcMain.handle('bahn:watchLast', () =>
    wrap(async () => {
      const j = lastJourneys[0];
      if (!j) throw new Error('Es gibt noch keine gesuchte Fahrt. Frag mich zuerst: „Zug von … nach …“, dann überwache ich sie.');
      return watcher.watch(j) + ' ' + formatJourney(j);
    })
  );

  ipcMain.handle('bahn:unwatch', () => wrap(async () => watcher.stop()));
  ipcMain.handle('bahn:status', () => wrap(async () => watcher.status()));
}
