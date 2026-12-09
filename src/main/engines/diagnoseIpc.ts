// 0.99 (Phase 4, Punkt 7): Diagnose-IPC – 'diagnose:run' prüft, 'diagnose:repair' repariert sicher.
// Wiederverwendung: connectivity (Internet), registry.listModels (Schlüssel-Test wie im Systemcheck),
// piperStatus (Stimme), statfs (Speicher). Reparaturen nur nach Bestätigung in der Oberfläche.
import fs from 'node:fs';
import { app, ipcMain, session } from 'electron';
import type { MainCtx } from './context';
import { buildDiagnoseReport, isDiagnoseRepairId, type DiagnoseRaw } from '../../shared/diagnose';
import { BRAIN_LABELS, type ProviderId } from '../../shared/types';
import { PiperService, piperPaths, piperStatus } from '../piper';

export function registerDiagnoseIpc(ctx: MainCtx) {
  const { wrap, log, store, secrets, connectivity, registry } = ctx;

  async function activeProvider(): Promise<{ id: ProviderId; label: string; key: string | null }> {
    const s = store.getSettings();
    const order: ProviderId[] = s.providerAuto ? ['gemini', 'groq', 'openai'] : [s.provider, 'gemini', 'groq'];
    for (const id of [...new Set(order)]) {
      const key = await secrets.get(id);
      if (key) return { id, label: BRAIN_LABELS[id], key };
    }
    return { id: s.provider, label: BRAIN_LABELS[s.provider], key: null };
  }

  async function testProvider(): Promise<{ ok: boolean; detail: string }> {
    const s = store.getSettings();
    const p = await activeProvider();
    if (!p.key) return { ok: false, detail: 'kein Schlüssel hinterlegt (⚙ Einstellungen → API-Schlüssel)' };
    try {
      const models = await registry[p.id].listModels(p.key, s.openaiBaseUrl);
      return { ok: true, detail: `erreichbar, Schlüssel gültig (${models.length} Modelle)` };
    } catch (e) {
      return { ok: false, detail: e instanceof Error ? e.message : 'nicht erreichbar' };
    }
  }

  ipcMain.handle('diagnose:run', (_e, devices: unknown) =>
    wrap(async () => {
      log('Diagnose gestartet');
      const dev = (devices ?? {}) as { mic?: unknown; camera?: unknown };
      const online = await connectivity.isOnline(true).catch(() => false);
      const p = await activeProvider();
      let providerReachable: boolean | null = null;
      let providerDetail: string | undefined;
      if (p.key && online) {
        const t = await testProvider();
        providerReachable = t.ok;
        providerDetail = t.detail;
      }
      let freeDiskBytes: number | null = null;
      try {
        const st = await fs.promises.statfs(app.getPath('userData'));
        freeDiskBytes = Number(st.bavail) * Number(st.bsize);
      } catch {
        /* unbekannt */
      }
      let jarvisProcesses: number | null = null;
      try {
        jarvisProcesses = app.getAppMetrics().length;
      } catch {
        /* unbekannt */
      }
      const ps = piperStatus(piperPaths());
      const raw: DiagnoseRaw = {
        online,
        providerLabel: p.label,
        providerHasKey: !!p.key,
        providerReachable,
        providerDetail,
        freeDiskBytes,
        jarvisProcesses,
        piperAvailable: ps.available,
        piperDetail: ps.available ? 'bereit' : ps.reason,
        ...(typeof dev.mic === 'boolean' ? { micFound: dev.mic } : {}),
        ...(typeof dev.camera === 'boolean' ? { cameraFound: dev.camera } : {})
      };
      const report = buildDiagnoseReport(raw);
      log('Diagnose fertig:', report.summary);
      return report;
    })
  );

  ipcMain.handle('diagnose:repair', (_e, actionId: unknown) =>
    wrap(async () => {
      if (!isDiagnoseRepairId(actionId)) throw new Error('Diese Reparatur kenne ich nicht.');
      log('Diagnose-Reparatur (nach Bestätigung):', actionId);
      if (actionId === 'provider-retest') {
        const t = await testProvider();
        return t.ok ? `KI-Anbieter getestet: ${t.detail}.` : `KI-Anbieter-Test: ${t.detail}. Bitte in ⚙ Einstellungen → API-Schlüssel prüfen.`;
      }
      if (actionId === 'cache-clear') {
        await session.defaultSession.clearCache();
        try {
          await session.defaultSession.clearCodeCaches({});
        } catch {
          /* optional */
        }
        return 'Cache geleert. Deine Einstellungen, Schlüssel und Kontakte sind unverändert.';
      }
      // voice-restart: Stimm-Dienst mit einem Test-Neustart prüfen (eigener, kurzlebiger Dienst;
      // der laufende Dienst lädt sich bei einem Absturz ohnehin selbst neu – siehe voice-Engine).
      const svc = new PiperService(piperPaths(), undefined, log);
      try {
        const st = svc.status();
        if (!st.available) return `Stimm-Dienst geprüft: ${st.reason ?? 'nicht verfügbar'} – die Windows-Stimme springt ein.`;
        await svc.preload('de');
        return 'Stimm-Dienst neu geladen und getestet: Die Stimme ist bereit.';
      } catch (e) {
        return `Stimm-Dienst-Test fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}. Die Windows-Stimme springt ein.`;
      } finally {
        svc.dispose();
      }
    })
  );
}
