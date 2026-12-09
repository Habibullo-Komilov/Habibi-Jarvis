// Gemeinsamer „Werkzeugkasten“ für alle Bausteine (Engines) des Hauptprozesses.
// Jeder Baustein bekommt nur diesen Kontext – so bleiben die Bausteine voneinander unabhängig.
import type { BrowserWindow } from 'electron';
import type { Logger } from '../logger';
import type { AppStore } from '../store';
import type { SecretStore } from '../secrets';
import type { OllamaClient } from '../providers/ollama';
import type { createConnectivity } from '../connectivity';
import type { AIProvider } from '../providers/types';
import type { QuotaMemory } from '../quota';
import type { ProviderError } from '../providers/errors';
import type { ProviderId, Result } from '../../shared/types';

export type Connectivity = ReturnType<typeof createConnectivity>;

export interface MainCtx {
  log: Logger;
  /** Einstellungen/Verlauf – erst nach dem App-Start vorhanden (deshalb als Getter) */
  readonly store: AppStore;
  /** Verschlüsselter Schlüssel-Tresor – erst nach dem App-Start vorhanden */
  readonly secrets: SecretStore;
  ollama: OllamaClient;
  connectivity: Connectivity;
  registry: Record<ProviderId, AIProvider>;
  quota: QuotaMemory;
  /** Meldet Windows überhaupt ein Netzwerk? */
  netOnline: () => boolean;
  /** Das Jarvis-Fenster (kann fehlen) */
  window: () => BrowserWindow | null;
  wrap: <T>(fn: () => Promise<T> | T) => Promise<Result<T>>;
}

export function errMsg(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}

/** Fehler abfangen, protokollieren und als { ok:false } an die Oberfläche geben – nie abstürzen. */
export function createWrap(log: Logger) {
  return async function wrap<T>(fn: () => Promise<T> | T): Promise<Result<T>> {
    try {
      return { ok: true, value: await fn() };
    } catch (e) {
      log('Fehler:', errMsg(e), (e as ProviderError)?.detail ?? '');
      return { ok: false, error: errMsg(e) };
    }
  };
}
