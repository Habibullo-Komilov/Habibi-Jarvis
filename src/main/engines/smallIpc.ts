// 0.87: Währungskurse der Europäischen Zentralbank (kostenlos, ohne Anmeldung) – höchstens alle 6 Stunden neu geladen,
// offline wird der zuletzt geladene Stand benutzt (mit Datum in der Antwort). Es werden keine persönlichen Daten gesendet.
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { parseEcbXml, type EcbRates } from '../../shared/smallTools';

export const ECB_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

export function registerSmallIpc(ctx: MainCtx, dir: () => string) {
  const { wrap, log } = ctx;
  const file = () => path.join(dir(), 'ecb-rates.json');
  let mem: { at: number; rates: EcbRates } | null = null;
  const loadCache = (): { at: number; rates: EcbRates } | null => {
    try {
      const j = JSON.parse(fs.readFileSync(file(), 'utf8'));
      return j && typeof j.at === 'number' && j.rates?.date ? j : null;
    } catch {
      return null;
    }
  };

  ipcMain.handle('small:rates', () =>
    wrap(async (): Promise<EcbRates> => {
      mem ??= loadCache();
      if (mem && Date.now() - mem.at < 6 * 3600_000) return mem.rates;
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 8000);
        const res = await fetch(ECB_URL, { signal: ctrl.signal });
        clearTimeout(t);
        const r = res.ok ? parseEcbXml(await res.text()) : null;
        if (!r) throw new Error('unbrauchbar');
        mem = { at: Date.now(), rates: r };
        fs.mkdirSync(dir(), { recursive: true });
        fs.writeFileSync(file(), JSON.stringify(mem), 'utf8');
        log(`EZB-Kurse geladen (${r.date}, ${Object.keys(r.rates).length} Währungen)`);
        return r;
      } catch {
        if (mem) return mem.rates;
        throw new Error('Ich komme gerade nicht an die Kurse der Europäischen Zentralbank. Bitte prüf die Internetverbindung.');
      }
    })
  );
}
