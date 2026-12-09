// 0.78: Wenn-Dann-Regeln speichern (rules.json im Benutzerordner). Ausgeführt werden sie in der Oberfläche,
// damit jede Aktion durch dieselben Sicherheitsprüfungen läuft wie ein getippter Satz.
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { writeJsonAtomic } from '../safeWrite';
import { cleanRules, isSafeRuleText, RULES_MAX, type Rule } from '../../shared/rules';

export function registerRulesIpc(ctx: MainCtx, dir: () => string) {
  const { wrap, log } = ctx;
  const file = () => path.join(dir(), 'rules.json');
  const load = (): Rule[] => {
    try {
      return cleanRules(JSON.parse(fs.readFileSync(file(), 'utf8')));
    } catch {
      return [];
    }
  };
  const save = (rules: Rule[]) => writeJsonAtomic(file(), rules);

  ipcMain.handle('rules:list', () => load());
  ipcMain.handle('rules:add', (_e, raw: unknown) =>
    wrap(() => {
      const r = raw as Omit<Rule, 'id' | 'createdAt'>;
      const [clean] = cleanRules([{ ...r, id: Math.random().toString(36).slice(2, 10), createdAt: Date.now() }]);
      if (!clean) throw new Error('Diese Regel ist ungültig oder nicht erlaubt.');
      if (clean.action.kind !== 'briefing' && !isSafeRuleText(clean.action.text)) throw new Error('Diese Aktion ist in Regeln nicht erlaubt.');
      const all = load();
      if (all.length >= RULES_MAX) throw new Error(`Mehr als ${RULES_MAX} Regeln gehen nicht – lösch zuerst eine.`);
      save([...all, clean]);
      log(`Regel angelegt (${clean.trigger.kind} → ${clean.action.kind})`);
      return clean;
    })
  );
  ipcMain.handle('rules:toggle', (_e, id: unknown, on: unknown) => {
    const all = load().map((r) => (r.id === id ? { ...r, on: on === true } : r));
    save(all);
    return all;
  });
  ipcMain.handle('rules:delete', (_e, id: unknown) => {
    const all = load().filter((r) => r.id !== id);
    save(all);
    log('Regel gelöscht (Klick des Inhabers)');
    return all;
  });
  ipcMain.handle('rules:ran', (_e, id: unknown, day: unknown) => {
    if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    save(load().map((r) => (r.id === id ? { ...r, lastRun: day } : r)));
  });
}
