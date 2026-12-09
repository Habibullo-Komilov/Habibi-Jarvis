// 0.81: Standort-Verlauf – verschlüsselt mit dem Windows-Tresor (DPAPI), nur auf diesem Laptop, nie gesendet.
// Ohne Tresor wird gar nichts gespeichert. Löschen nur auf Wunsch des Inhabers (Befehl + zwei Klicks in der Oberfläche).
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain, safeStorage } from 'electron';
import type { MainCtx } from './context';
import { addLoc, cleanLoc, type LocEntry } from '../../shared/locHistory';

export function registerLocIpc(ctx: MainCtx, dir: () => string) {
  const { log } = ctx;
  const file = () => path.join(dir(), 'location-history.enc');
  const load = (): LocEntry[] => {
    try {
      if (!fs.existsSync(file()) || !safeStorage.isEncryptionAvailable()) return [];
      return cleanLoc(JSON.parse(safeStorage.decryptString(fs.readFileSync(file()))), Date.now());
    } catch {
      return [];
    }
  };
  const save = (list: LocEntry[]) => {
    const tmp = file() + '.tmp';
    fs.writeFileSync(tmp, safeStorage.encryptString(JSON.stringify(list)));
    fs.renameSync(tmp, file());
  };

  ipcMain.handle('loc:list', () => load());
  ipcMain.handle('loc:add', (_e, raw: unknown, auto: unknown) => {
    if (!safeStorage.isEncryptionAvailable()) return { ok: false, error: 'Der Windows-Tresor ist nicht verfügbar – unverschlüsselt speichere ich keinen Standort.' };
    const [e] = cleanLoc([{ ...(raw as object), at: Date.now() }], Date.now());
    if (!e) return { ok: false, error: 'Ungültiger Standort.' };
    const before = load();
    const after = addLoc(before, e, auto === true);
    if (after !== before) save(after);
    if (auto !== true) log('Standort gemerkt (Befehl des Inhabers)');
    return { ok: true, value: after.length };
  });
  ipcMain.handle('loc:forget', () => {
    fs.rmSync(file(), { force: true });
    log('Standort-Verlauf gelöscht (Befehl + Klick des Inhabers)');
    return true;
  });
}
