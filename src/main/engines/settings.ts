// Settings Engine – Einstellungen lesen/speichern und API-Schlüssel verwalten (verschlüsselt, nie im Klartext protokolliert).
import { clipboard, ipcMain } from 'electron';
import type { Settings } from '../../shared/types';
import { keyProblem } from '../../shared/keyformat';
import { sameModel } from '../providers/ollama';
import type { MainCtx } from './context';
import { isProvider, type AiEngine } from './ai';

/** Was nach dem Speichern zusätzlich passieren muss (Autostart, „Hey Jarvis“, Infobereich) */
export interface SettingsHooks {
  applyAutoStart: (s: Settings) => void;
  applyWakeWord: (s: Settings) => void;
  refreshTray: () => void;
}

export function registerSettingsIpc(ctx: MainCtx, ai: AiEngine, hooks: SettingsHooks) {
  const { log, ollama, wrap } = ctx;
  ipcMain.handle('settings:get', () => ctx.store.getSettings());
  ipcMain.handle('settings:save', (_e, patch: Partial<Settings>) => {
    const before = ctx.store.getSettings();
    const s = ctx.store.saveSettings(patch ?? {});
    if (s.autoStart !== before.autoStart) hooks.applyAutoStart(s);
    if (s.wakeWord !== before.wakeWord || s.wakeSensitivity !== before.wakeSensitivity) hooks.applyWakeWord(s);
    hooks.refreshTray();
    if (s.aiMode === 'online' && before.aiMode !== 'online') void ai.unloadAllOllama(s);
    if (before.ollamaModel !== s.ollamaModel && !sameModel(before.ollamaModel, s.ollamaModel)) {
      void ollama.unload(s.ollamaUrl, before.ollamaModel);
    }
    return s;
  });

  ipcMain.handle('keys:status', () => ctx.secrets.allStatus());
  ipcMain.handle('keys:set', (_e, provider: unknown, key: unknown) =>
    wrap(async () => {
      if (!isProvider(provider) || typeof key !== 'string') throw new Error('Ungültige Eingabe.');
      const problem = keyProblem(provider, key);
      if (problem) throw new Error(problem);
      await ctx.secrets.set(provider, key);
      log('API-Schlüssel gespeichert für', provider);
      return ctx.secrets.status(provider);
    })
  );
  // Schlüssel direkt aus der Zwischenablage – umgeht Probleme beim Einfügen (z. B. Bild statt Text in der Zwischenablage)
  ipcMain.handle('keys:fromClipboard', (_e, provider: unknown) =>
    wrap(async () => {
      if (!isProvider(provider)) throw new Error('Ungültiger Anbieter.');
      const text = String(await clipboard.readText()).trim();
      const problem = keyProblem(provider, text);
      if (problem) {
        log('Schlüssel aus Zwischenablage abgelehnt für', provider, '–', problem.split(' – ')[0].slice(0, 60));
        throw new Error(problem);
      }
      await ctx.secrets.set(provider, text);
      await clipboard.clear(); // Schlüssel nicht in der Zwischenablage liegen lassen
      log('API-Schlüssel aus Zwischenablage gespeichert für', provider);
      return ctx.secrets.status(provider);
    })
  );
  ipcMain.handle('keys:delete', (_e, provider: unknown) =>
    wrap(async () => {
      if (!isProvider(provider)) throw new Error('Ungültiger Anbieter.');
      ctx.secrets.delete(provider);
      log('API-Schlüssel gelöscht für', provider);
      return ctx.secrets.status(provider);
    })
  );
}
