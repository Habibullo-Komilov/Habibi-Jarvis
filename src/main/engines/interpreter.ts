// 0.57: Dolmetscher – ein gesprochener Satz → Übersetzung in die andere Sprache (KI, online zuerst, sonst Ollama).
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { INTERP_LANGS, interpPrompt, parseInterp } from '../../shared/interpreter';

type Ask = (system: string, user: string, temperature?: number) => Promise<string>;

export function registerInterpreterIpc(ctx: MainCtx, ask: Ask) {
  ipcMain.handle('interp:translate', (_e, text: unknown, a: unknown, b: unknown) =>
    ctx.wrap(async () => {
      if (typeof text !== 'string' || !text.trim() || text.length > 2000) throw new Error('Kein Text zum Übersetzen.');
      if (typeof a !== 'string' || typeof b !== 'string' || !INTERP_LANGS[a] || !INTERP_LANGS[b] || a === b) throw new Error('Unbekannte Sprachen.');
      const t0 = Date.now();
      const r = parseInterp(await ask(interpPrompt(a, b), text.trim(), 0.2), a, b);
      if (!r) throw new Error('Die Übersetzung hat nicht geklappt. Bitte noch einmal sagen.');
      ctx.log(`Dolmetscher: ${a}↔${b} → ${r.target} in ${Date.now() - t0} ms`);
      return r;
    })
  );
}
