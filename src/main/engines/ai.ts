// AI Engine – welches KI-Gehirn ist erreichbar (Groq/Gemini online, Ollama offline), Schlüssel, Speicher für Ollama.
// Die Gesprächs-Steuerung (chat:send) nutzt diese Funktionen.
import { ipcMain } from 'electron';
import os from 'node:os';
import type { AiStatus, ProviderId, Settings } from '../../shared/types';
import { ALL_PROVIDERS, PROVIDER_LABELS } from '../../shared/types';
import { FREE_PROVIDER_IDS, fallbackOrder } from '../../shared/freeProviders';
import { isLocalUrl } from '../providers/openai';
import { ProviderError } from '../providers/errors';
import { sameModel } from '../providers/ollama';
import { isLocalOllama } from '../ollamaStarter';
import { decideRoute, planMemory } from '../router';
import type { MainCtx } from './context';
import type { Recovery } from './recovery';

/** Wie lange das Offline-Modell nach einer Antwort im Speicher bleibt: im ONLINE-Modus gar nicht (RAM sparen) */
export const keepAliveFor = (s: Pick<Settings, 'aiMode' | 'ollamaKeepAliveMin'>) => (s.aiMode === 'online' ? 0 : s.ollamaKeepAliveMin);

export const isProvider = (p: unknown): p is ProviderId => typeof p === 'string' && (ALL_PROVIDERS as string[]).includes(p);

export function createAiEngine(ctx: MainCtx, recovery: Recovery) {
  const { log, ollama, connectivity } = ctx;

  async function keyFor(provider: ProviderId, s: Settings): Promise<string> {
    const k = await ctx.secrets.get(provider);
    if (k) return k;
    if (provider === 'openai' && isLocalUrl(s.openaiBaseUrl)) return '';
    throw new ProviderError(
      `Für ${PROVIDER_LABELS[provider]} ist noch kein API-Schlüssel hinterlegt. Öffne ⚙ Einstellungen → API-Schlüssel.`
    );
  }

  async function hasOnlineKey(s: Settings) {
    if (await ctx.secrets.get(s.provider)) return true;
    return s.provider === 'openai' && isLocalUrl(s.openaiBaseUrl);
  }

  /**
   * Profi-Umbau Teil 5: „Automatisch“ – erster Anbieter mit Schlüssel, dessen Modell heute nicht als
   * aufgebraucht/hängend gemerkt ist. Groq zuerst (schnell), dann Gemini, dann Zusatz-Anbieter, dann OpenAI.
   */
  async function autoProvider(s: Settings): Promise<ProviderId | null> {
    const order: ProviderId[] = ['groq', 'gemini', ...fallbackOrder(FREE_PROVIDER_IDS as string[]), 'openai'];
    for (const p of order) {
      if (!(await ctx.secrets.get(p))) continue;
      if (ctx.quota.isExhausted(s.models[p])) continue;
      return p;
    }
    return null;
  }

  async function aiStatus(forceOnline = false): Promise<AiStatus> {
    let s = ctx.store.getSettings();
    if (s.providerAuto) {
      const p = await autoProvider(s);
      if (p && p !== s.provider) s = { ...s, provider: p };
    }
    // Im OFFLINE-Modus wird das Internet gar nicht erst angefragt.
    const [online, selectedKey, geminiKey, ollamaStatus] = await Promise.all([
      s.aiMode === 'offline' ? Promise.resolve(ctx.netOnline()) : connectivity.isOnline(forceOnline),
      hasOnlineKey(s),
      ctx.secrets.get('gemini').then(Boolean),
      ollama.status(s.ollamaUrl, s.ollamaModel)
    ]);
    // Fehlt der Schlüssel des gewählten Anbieters, nimmt Jarvis automatisch Gemini
    const useGemini = !selectedKey && geminiKey && s.provider !== 'gemini';
    const onlineProvider: ProviderId = useGemini ? 'gemini' : s.provider;
    const onlineKey = selectedKey || useGemini;
    if (!ollamaStatus.reachable && isLocalOllama(s.ollamaUrl)) void recovery.ensureOllama();
    const route = decideRoute({ mode: s.aiMode, online, onlineProvider, onlineKey, ollama: ollamaStatus });
    // Bei automatischer Anbieterwahl ist der Wechsel normal – dann kein Hinweis.
    const note = useGemini && !s.providerAuto && route.brain === 'gemini' ?`Kein ${PROVIDER_LABELS[s.provider]}-Schlüssel – ich nutze Gemini.` : undefined;
    return {
      mode: s.aiMode,
      online,
      onlineProvider,
      onlineKey,
      ollama: ollamaStatus,
      active: route.brain,
      message: route.message ?? note,
      memFree: os.freemem(),
      memTotal: os.totalmem()
    };
  }

  /** Vor dem Laden: fremde Modelle aus dem RAM werfen, bei knappem Speicher warnen. */
  async function prepareOllama(s: Settings, st: AiStatus['ollama']) {
    const plan = planMemory(st, os.freemem(), sameModel);
    for (const m of plan.unload) {
      log('Entlade Ollama-Modell, um RAM zu sparen:', m);
      await ollama.unload(s.ollamaUrl, m);
    }
    return plan.warning;
  }

  /** Im reinen ONLINE-Modus braucht niemand das lokale Modell im RAM. */
  async function unloadAllOllama(s: Settings) {
    try {
      for (const m of await ollama.loaded(s.ollamaUrl)) {
        log('ONLINE-Modus: entlade', m);
        await ollama.unload(s.ollamaUrl, m);
      }
    } catch {
      /* Ollama läuft nicht – nichts zu tun */
    }
  }

  return { keyFor, hasOnlineKey, aiStatus, prepareOllama, unloadAllOllama };
}
export type AiEngine = ReturnType<typeof createAiEngine>;

/** Status, Modell-Listen und Verbindungstests für die Einstellungen */
export function registerAiIpc(ctx: MainCtx, ai: AiEngine) {
  const { ollama, registry, wrap } = ctx;
  ipcMain.handle('ai:status', () => ai.aiStatus());
  ipcMain.handle('ollama:models', () =>
    wrap(async () => {
      const s = ctx.store.getSettings();
      return (await ollama.installed(s.ollamaUrl)).map((m) => m.name).sort();
    })
  );
  ipcMain.handle('ollama:test', () =>
    wrap(async () => {
      const s = ctx.store.getSettings();
      const st = await ollama.status(s.ollamaUrl, s.ollamaModel);
      if (!st.reachable || !st.installed) throw new Error(decideRoute({ mode: 'offline', online: false, onlineProvider: s.provider, onlineKey: false, ollama: st }).message);
      await ai.prepareOllama(s, st);
      const text = await ollama.chat({
        baseUrl: s.ollamaUrl,
        model: s.ollamaModel,
        numCtx: s.ollamaNumCtx,
        keepAliveMin: keepAliveFor(s),
        system: 'Antworte mit genau einem kurzen Satz auf Deutsch.',
        messages: [{ role: 'user', content: 'Sag kurz Hallo und nenne dein Modell.' }]
      });
      return text.trim();
    })
  );
  ipcMain.handle('provider:models', (_e, provider: unknown) =>
    wrap(async () => {
      if (!isProvider(provider)) throw new Error('Ungültiger Anbieter.');
      const s = ctx.store.getSettings();
      return registry[provider].listModels(await ai.keyFor(provider, s), s.openaiBaseUrl);
    })
  );
  ipcMain.handle('provider:test', (_e, provider: unknown) =>
    wrap(async () => {
      if (!isProvider(provider)) throw new Error('Ungültiger Anbieter.');
      const s = ctx.store.getSettings();
      const text = await registry[provider].chat({
        apiKey: await ai.keyFor(provider, s),
        model: s.models[provider],
        baseUrl: s.openaiBaseUrl,
        thinkingLevel: s.geminiThinking,
        system: 'Antworte mit genau einem kurzen Satz auf Deutsch.',
        messages: [{ role: 'user', content: 'Sag kurz Hallo und nenne dein Modell.' }]
      });
      return text.trim();
    })
  );
}
