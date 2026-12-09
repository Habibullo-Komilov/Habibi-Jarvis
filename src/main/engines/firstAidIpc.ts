// 0.79: Freigaben der Erste-Hilfe-Karten (firstaid-approvals.json im Benutzerordner). Freigeben nur per Klick in der Oberfläche.
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { writeJsonAtomic } from '../safeWrite';
import { cleanApprovals, FIRST_AID_CARDS, today, type FirstAidApproval } from '../../shared/firstAid';

export function registerFirstAidIpc(ctx: MainCtx, dir: () => string) {
  const { log } = ctx;
  const file = () => path.join(dir(), 'firstaid-approvals.json');
  const load = (): Record<string, FirstAidApproval> => {
    try {
      return cleanApprovals(JSON.parse(fs.readFileSync(file(), 'utf8')));
    } catch {
      return {};
    }
  };
  ipcMain.handle('firstaid:list', () => load());
  ipcMain.handle('firstaid:approve', (_e, id: unknown, by: unknown) => {
    const all = load();
    const name = typeof by === 'string' ? by.trim() : '';
    if (typeof id !== 'string' || !FIRST_AID_CARDS.some((c) => c.id === id) || name.length < 2 || name.length > 60) return all;
    const next = cleanApprovals({ ...all, [id]: { by: name, day: today(new Date()) } });
    writeJsonAtomic(file(), next);
    log('Erste-Hilfe-Karte freigegeben (Klick des Inhabers)');
    return next;
  });
  ipcMain.handle('firstaid:revoke', (_e, id: unknown) => {
    const all = load();
    if (typeof id !== 'string' || !all[id]) return all;
    delete all[id];
    writeJsonAtomic(file(), all);
    log('Erste-Hilfe-Freigabe zurückgenommen');
    return all;
  });
}
