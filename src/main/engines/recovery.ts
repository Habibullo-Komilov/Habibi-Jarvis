// Error Recovery – Jarvis repariert sich selbst:
// Ollama (Offline-Gehirn) starten, wenn es nicht läuft · nach Start/Aufwachen kurz aufs Internet warten.
import type { Settings } from '../../shared/types';
import { createOllamaStarter, isLocalOllama } from '../ollamaStarter';
import type { MainCtx } from './context';

/** So lange nach Start/Aufwachen gilt „gerade aufgewacht“ (WLAN oft noch nicht verbunden) */
export const WAKE_GRACE_MS = 90_000;

export function createRecovery(ctx: Pick<MainCtx, 'log' | 'ollama' | 'connectivity' | 'store'>, clock = () => Date.now()) {
  const { ollama } = ctx;
  // Höchstens 1× pro Minute starten (siehe ollamaStarter)
  const ensureOllama = createOllamaStarter(async () => {
    const cur = ctx.store.getSettings();
    return (await ollama.status(cur.ollamaUrl, cur.ollamaModel)).reachable;
  }, (...a) => ctx.log(...a));
  let lastWake = clock();

  return {
    ensureOllama,
    /** Ollama-Status – wenn nötig vorher Ollama starten und bis 20 s warten */
    async ollamaReady(s: Settings) {
      const st = await ollama.status(s.ollamaUrl, s.ollamaModel);
      if (st.reachable || !isLocalOllama(s.ollamaUrl)) return st;
      return (await ensureOllama()) ? ollama.status(s.ollamaUrl, s.ollamaModel) : st;
    },
    /** Nach Start/Aufwachen: Ollama-Server schon starten, wenn er gebraucht werden kann (nicht im ONLINE-Modus) */
    prewarm(s: Settings) {
      // Profi-Umbau Teil 5: RAM ist knapp → Ollama nur vorladen, wenn wirklich offline gearbeitet wird
      if (s.aiMode === 'offline' && isLocalOllama(s.ollamaUrl)) void ensureOllama();
    },
    /** Laptop aufgewacht */
    markWake() {
      lastWake = clock();
      ctx.log('Laptop aufgewacht');
    },
    recentlyWoke() {
      return clock() - lastWake < WAKE_GRACE_MS;
    },
    /** Bis maxMs aufs Internet warten (nur sinnvoll kurz nach Start/Aufwachen) */
    waitOnline(maxMs = 15_000) {
      return ctx.connectivity.waitOnline(maxMs);
    }
  };
}
export type Recovery = ReturnType<typeof createRecovery>;
