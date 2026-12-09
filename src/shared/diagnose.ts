// 0.99 (Phase 4, Punkt 7): Diagnose & sichere Reparaturen – reine Logik (testbar).
// Der Hauptprozess sammelt die Rohwerte (diagnoseIpc), hier werden sie zu Ampeln + Reparatur-Vorschlägen.
// Reparaturen sind immer sicher und umkehrbar; ausgeführt wird nur nach Bestätigung in der Oberfläche.

export type DiagnoseStatus = 'ok' | 'warn' | 'error' | 'info';
export type DiagnoseRepairId = 'voice-restart' | 'cache-clear' | 'provider-retest';

export interface DiagnoseItem {
  id: string;
  label: string;
  status: DiagnoseStatus;
  detail: string;
  /** Sichere Reparatur für dieses Problem (falls vorhanden) */
  repair?: DiagnoseRepairId;
  repairLabel?: string;
}

export interface DiagnoseReport {
  /** Zeitpunkt der Prüfung (ISO) */
  at: string;
  items: DiagnoseItem[];
  /** Deutsche Zusammenfassung für Anzeige + Sprache */
  summary: string;
  ok: boolean;
}

/** Rohwerte aus dem Hauptprozess (Geräte kommen vom Renderer) */
export interface DiagnoseRaw {
  online: boolean;
  /** Aktiver Anbieter + Schlüssel-Test */
  providerLabel: string;
  providerHasKey: boolean;
  providerReachable: boolean | null; // null = nicht geprüft (z. B. offline)
  providerDetail?: string;
  /** Freier Speicher in Bytes (null = unbekannt) */
  freeDiskBytes: number | null;
  /** Anzahl Jarvis-Prozesse (null = unbekannt) */
  jarvisProcesses: number | null;
  piperAvailable: boolean;
  piperDetail?: string;
  /** Geräte vom Renderer (navigator.mediaDevices) */
  micFound?: boolean;
  cameraFound?: boolean;
}

export const DIAGNOSE_MIN_FREE_BYTES = 5 * 1024 ** 3;

export const formatGBde = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;

/** Rohwerte → Diagnose-Bericht mit Ampeln und Reparatur-Vorschlägen */
export function buildDiagnoseReport(raw: DiagnoseRaw, now = new Date()): DiagnoseReport {
  const items: DiagnoseItem[] = [];

  items.push({
    id: 'internet',
    label: 'Internet',
    status: raw.online ? 'ok' : 'warn',
    detail: raw.online ? 'verbunden' : 'keine Verbindung – Jarvis arbeitet offline weiter'
  });

  if (!raw.providerHasKey) {
    items.push({
      id: 'provider',
      label: `KI-Anbieter (${raw.providerLabel})`,
      status: 'error',
      detail: 'kein Schlüssel hinterlegt',
      repair: 'provider-retest',
      repairLabel: 'Schlüssel erneut prüfen'
    });
  } else if (raw.providerReachable === true) {
    items.push({ id: 'provider', label: `KI-Anbieter (${raw.providerLabel})`, status: 'ok', detail: raw.providerDetail ?? 'erreichbar, Schlüssel gültig' });
  } else if (raw.providerReachable === false) {
    items.push({
      id: 'provider',
      label: `KI-Anbieter (${raw.providerLabel})`,
      status: 'error',
      detail: raw.providerDetail ?? 'nicht erreichbar oder Schlüssel ungültig',
      repair: 'provider-retest',
      repairLabel: 'Erneut testen'
    });
  } else {
    items.push({
      id: 'provider',
      label: `KI-Anbieter (${raw.providerLabel})`,
      status: 'info',
      detail: 'nicht geprüft (kein Internet)',
      repair: 'provider-retest',
      repairLabel: 'Jetzt testen'
    });
  }

  if (raw.freeDiskBytes === null) {
    items.push({ id: 'disk', label: 'Freier Speicher', status: 'info', detail: 'konnte nicht gemessen werden' });
  } else {
    const okDisk = raw.freeDiskBytes >= DIAGNOSE_MIN_FREE_BYTES;
    items.push({
      id: 'disk',
      label: 'Freier Speicher',
      status: okDisk ? 'ok' : 'error',
      detail: `${formatGBde(raw.freeDiskBytes)} frei${okDisk ? '' : ' – weniger als 5 GB! Jarvis braucht Platz für Modelle und Daten.'}`,
      ...(okDisk ? {} : { repair: 'cache-clear' as const, repairLabel: 'Cache leeren (sicher)' })
    });
  }

  items.push({
    id: 'processes',
    label: 'Jarvis-Prozesse',
    status: raw.jarvisProcesses === null ? 'info' : raw.jarvisProcesses > 0 ? 'ok' : 'warn',
    detail: raw.jarvisProcesses === null ? 'konnte nicht gezählt werden' : `${raw.jarvisProcesses} Prozesse laufen`
  });

  items.push({
    id: 'voice',
    label: 'Stimme (Piper)',
    status: raw.piperAvailable ? 'ok' : 'warn',
    detail: raw.piperAvailable ? (raw.piperDetail ?? 'bereit') : (raw.piperDetail ?? 'nicht verfügbar – Windows-Stimme als Ersatz'),
    ...(raw.piperAvailable ? {} : { repair: 'voice-restart' as const, repairLabel: 'Stimm-Dienst neu laden' })
  });

  if (raw.micFound !== undefined)
    items.push({
      id: 'mic',
      label: 'Mikrofon',
      status: raw.micFound ? 'ok' : 'error',
      detail: raw.micFound ? 'gefunden' : 'kein Mikrofon gefunden – Windows-Einstellungen → Datenschutz → Mikrofon prüfen'
    });
  if (raw.cameraFound !== undefined)
    items.push({
      id: 'camera',
      label: 'Kamera',
      status: raw.cameraFound ? 'ok' : 'warn',
      detail: raw.cameraFound ? 'gefunden' : 'keine Kamera gefunden (nur nötig für Kamera-Funktionen)'
    });

  const errors = items.filter((i) => i.status === 'error').length;
  const warns = items.filter((i) => i.status === 'warn').length;
  const summary = errors
    ? `${errors} Problem${errors > 1 ? 'e' : ''} gefunden${warns ? `, ${warns} Hinweis${warns > 1 ? 'e' : ''}` : ''}.`
    : warns
      ? `Alles Wichtige läuft – ${warns} Hinweis${warns > 1 ? 'e' : ''}.`
      : 'Alles in Ordnung.';
  return { at: now.toISOString(), items, summary, ok: errors === 0 };
}

export const DIAGNOSE_REPAIRS: Record<DiagnoseRepairId, { label: string; confirmText: string }> = {
  'voice-restart': {
    label: 'Stimm-Dienst neu laden',
    confirmText: 'Die Stimme (Piper) wird neu geladen und mit einem kurzen Test geprüft. Das ist sicher und ändert keine Einstellungen.'
  },
  'cache-clear': {
    label: 'Cache leeren',
    confirmText: 'Der Zwischenspeicher (Cache) der App wird geleert. Deine Einstellungen, Schlüssel und Kontakte bleiben unverändert.'
  },
  'provider-retest': {
    label: 'KI-Anbieter erneut testen',
    confirmText: 'Der aktive KI-Anbieter wird erneut getestet (Modellliste abrufen – verbraucht kein Kontingent).'
  }
};

export function isDiagnoseRepairId(v: unknown): v is DiagnoseRepairId {
  return v === 'voice-restart' || v === 'cache-clear' || v === 'provider-retest';
}

/** Ampel-Symbol + deutsches Wort für die Anzeige */
export function diagnoseStatusText(s: DiagnoseStatus): string {
  return s === 'ok' ? 'gut' : s === 'warn' ? 'Hinweis' : s === 'error' ? 'Problem' : 'Info';
}
