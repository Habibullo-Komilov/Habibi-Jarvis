// Systemcheck: prüft alle wichtigen Teile von Jarvis und liefert verständliche Ergebnisse (ohne Geheimnisse).
// Ausgelagert aus main.ts (Phase 2) – alle Abhängigkeiten kommen über `deps` herein.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, systemPreferences } from 'electron';
import { checkKeys, checkPerformance, checkResources, type CheckItem } from '../shared/syscheck';
import type { PerfMeter } from './perf';
import { ALL_PROVIDERS, BRAIN_LABELS, type GoogleStatus, type ProviderId } from '../shared/types';
import type { SecretStore } from './secrets';
import type { AppStore } from './store';
import type { Logger } from './logger';
import type { QuotaMemory } from './quota';
import type { BackupService } from './backup';
import type { AIProvider } from './providers/types';
import type { WhisperStt } from './whisper';
import type { PiperService } from './piper';
import type { WakeWordService } from './wakeword';
import type { createOllama } from './providers/ollama';

export interface SysCheckDeps {
  log: Logger;
  store: AppStore;
  secrets: SecretStore;
  connectivity: { isOnline(force?: boolean): Promise<boolean> };
  registry: Record<'gemini' | 'groq' | 'openai', AIProvider>;
  quota: QuotaMemory;
  ollama: ReturnType<typeof createOllama>;
  whisper: WhisperStt;
  piper: PiperService;
  wake: WakeWordService;
  googleStatus: () => Promise<GoogleStatus>;
  backups: BackupService;
  errMsg: (e: unknown) => string;
  perf: PerfMeter;
  /** RAM aller Jarvis-Prozesse in MB */
  appMemory: () => number;
}

export async function runSystemCheck(deps: SysCheckDeps): Promise<CheckItem[]> {
  const { log, store, secrets, connectivity, registry, quota, ollama, whisper, piper, wake, googleStatus, backups, errMsg, perf, appMemory } = deps;
  log('Systemcheck gestartet');
  const items: CheckItem[] = [];
  const s = store.getSettings();
  items.push({ area: 'App', label: 'Version', status: 'info', detail: `HABIBI JARVIS ${app.getVersion()} · Daten: ${path.basename(app.getPath('userData'))}` });
  // Schlüssel (nur Art + letzte 4 Zeichen)
  const keys: Partial<Record<ProviderId, string | null>> = {};
  for (const p of ALL_PROVIDERS) keys[p] = await secrets.get(p);
  items.push(...checkKeys(keys));
  // Internet
  const online = await connectivity.isOnline(true);
  items.push({ area: 'System', label: 'Internet', status: online ? 'ok' : 'warn', detail: online ? 'verbunden' : 'keine Verbindung – Jarvis arbeitet offline' });
  // Online-Gehirne: Schlüssel gültig? (Modellliste abrufen – verbraucht kein Kontingent)
  for (const p of ['gemini', 'groq'] as const) {
    const k = keys[p];
    if (!k || !online) continue;
    try {
      const models = await registry[p].listModels(k, s.openaiBaseUrl);
      items.push({ area: 'KI', label: p === 'gemini' ? 'Gemini' : 'Groq', status: 'ok', detail: `Schlüssel gültig (${models.length} Modelle)${p === 'gemini' ? ' – Hinweis: kostenlos nur ca. 20 Anfragen/Tag beim Hauptmodell' : ''}` });
    } catch (e) {
      items.push({ area: 'KI', label: p === 'gemini' ? 'Gemini' : 'Groq', status: 'error', detail: errMsg(e), fix: '⚙ → API-Schlüssel: neuen Schlüssel mit „📋 Aus Zwischenablage“ eintragen.' });
    }
  }
  for (const q of quota.list())
    items.push({
      area: 'KI',
      label: `Gemini ${q.model}`,
      status: 'info',
      detail: `Tageskontingent aufgebraucht – wird bis ${new Date(q.until).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr übersprungen`
    });
  items.push({ area: 'KI', label: 'Hauptgehirn', status: 'info', detail: `${BRAIN_LABELS[s.provider]} · Modus ${s.aiMode.toUpperCase()} · Ausweichen über Groq ${s.cloudFallback ? 'an' : 'aus'}` });
  const ost = await ollama.status(s.ollamaUrl, s.ollamaModel);
  items.push({
    area: 'KI',
    label: 'Offline-KI (Ollama)',
    status: ost.reachable && ost.installed ? 'ok' : 'warn',
    detail: ost.reachable ? (ost.installed ? `${s.ollamaModel} bereit${ost.loaded ? ' (im Speicher)' : ''}` : `Modell ${s.ollamaModel} fehlt`) : 'Ollama läuft nicht'
  });
  // Sprache
  const stt = whisper.status();
  items.push({ area: 'Sprache', label: 'Spracherkennung offline (whisper)', status: stt.available ? 'ok' : 'warn', detail: stt.available ? String(stt.model) : stt.reason ?? 'fehlt' });
  const ps = piper.status();
  items.push({ area: 'Sprache', label: 'Stimme (Piper)', status: ps.available ? 'ok' : 'warn', detail: ps.available ? 'bereit' : ps.reason ?? 'nicht verfügbar – Windows-Stimme als Ersatz' });
  items.push({ area: 'Sprache', label: '„Hey Jarvis“', status: wake.available() ? (wake.running ? 'ok' : 'info') : 'warn', detail: wake.available() ? (wake.running ? 'hört zu' : 'bereit (gerade aus)') : 'nicht installiert' });
  // Geräte (Windows-Datenschutz)
  for (const [k, label] of [['microphone', 'Mikrofon-Erlaubnis'], ['camera', 'Kamera-Erlaubnis']] as const) {
    let st = 'unknown';
    try {
      st = systemPreferences.getMediaAccessStatus(k);
    } catch {
      /* unbekannt */
    }
    items.push({
      area: 'Geräte',
      label,
      status: st === 'granted' ? 'ok' : st === 'denied' || st === 'restricted' ? 'error' : 'info',
      detail: st === 'granted' ? 'erlaubt' : st === 'denied' ? 'von Windows blockiert' : st,
      fix: st === 'denied' ? `Windows-Einstellungen → Datenschutz → ${k === 'camera' ? 'Kamera' : 'Mikrofon'} → Desktop-Apps erlauben.` : undefined
    });
  }
  items.push({ area: 'Geräte', label: 'Kamera in Jarvis', status: 'info', detail: s.cameraEnabled ? 'eingeschaltet (nur nach Klick/Zuruf)' : 'ausgeschaltet' });
  // Google
  const gs = await googleStatus();
  items.push({
    area: 'Google',
    label: 'Google-Konto (Gmail, Kalender)',
    status: gs.connected ? 'ok' : 'warn',
    detail: gs.connected ? `verbunden${gs.email ? ' · ' + gs.email : ''}` : gs.clientSet ? 'Zugangsdaten gespeichert, aber nicht angemeldet' : 'nicht eingerichtet',
    fix: gs.connected ? undefined : '⚙ → Allgemein → Google-Konto (Anleitung: docs/ANLEITUNG-Google-Konto.md)'
  });
  // Speicher
  let freeDisk: number | null = null;
  try {
    const st = await fs.promises.statfs(app.getPath('userData'));
    freeDisk = Number(st.bavail) * Number(st.bsize);
  } catch {
    /* unbekannt */
  }
  items.push(...checkResources(freeDisk, os.freemem(), os.totalmem()));
  items.push(...checkPerformance(perf.startupMs, perf.byBrain(), appMemory()));
  const bl = backups.list();
  items.push({
    area: 'App',
    label: 'Datensicherung',
    status: bl.length ? 'ok' : 'warn',
    detail: bl.length ? `${bl.length} Sicherung${bl.length > 1 ? 'en' : ''}, neueste vom ${bl[0].name.split('-').reverse().join('.')}` : 'noch keine – „Jetzt sichern“ unten',
  });
  const errs = log.errorCount();
  items.push({
    area: 'App',
    label: 'Fehler seit dem Start',
    status: errs ? 'warn' : 'ok',
    detail: errs ? `${errs} – zuletzt: ${log.recentErrors().slice(-1)[0] ?? ''}` : 'keine',
    fix: errs ? 'Steht im Protokoll jarvis.log (Ordner %APPDATA%\\Habibi Jarvis). Jarvis läuft trotzdem weiter.' : undefined
  });
  log('Systemcheck fertig:', items.filter((i) => i.status === 'error').length, 'Probleme');
  return items;
}
