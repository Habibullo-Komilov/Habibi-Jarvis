// Profi-Umbau Teil 4: Selbst-Reparatur und Fehlerberichte.
// Jarvis repariert nur Einstellungen/Dienste – er ändert NIE seinen eigenen Programmcode.
// Fehlerberichte landen im Datenordner (%APPDATA%\Habibi Jarvis\fehlerberichte), immer geschwärzt (redact).
import fs from 'node:fs';
import path from 'node:path';
import { redact } from '../shared/redact';

/** Ist die Datei gültiges JSON (ein Objekt)? */
function validJsonObject(file: string): boolean {
  try {
    const v = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^﻿/, ''));
    return !!v && typeof v === 'object' && !Array.isArray(v);
  } catch {
    return false;
  }
}

/**
 * Vor dem Laden: Ist settings.json beschädigt, die neueste gültige Sicherung zurückholen.
 * Die kaputte Datei bleibt als „settings.json.defekt“ liegen. Rückgabe: Name der Sicherung oder null.
 */
export function restoreDamagedSettings(dataDir: string, log: (...a: unknown[]) => void = () => undefined): string | null {
  const file = path.join(dataDir, 'settings.json');
  if (!fs.existsSync(file) || validJsonObject(file)) return null;
  const root = path.join(dataDir, 'Sicherungen');
  let days: string[] = [];
  try {
    days = fs.readdirSync(root).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort().reverse();
  } catch {
    /* keine Sicherungen */
  }
  for (const d of days) {
    const src = path.join(root, d, 'settings.json');
    if (!fs.existsSync(src) || !validJsonObject(src)) continue;
    try {
      const keep = `${file}.defekt`;
      if (!fs.existsSync(keep)) fs.copyFileSync(file, keep);
      fs.copyFileSync(src, file);
      log(`Selbst-Reparatur: settings.json war beschädigt – Sicherung vom ${d} geladen`);
      return d;
    } catch (e) {
      log('Selbst-Reparatur: Sicherung konnte nicht geladen werden:', e);
      return null;
    }
  }
  log('Selbst-Reparatur: settings.json beschädigt, keine gültige Sicherung gefunden – Standardwerte');
  return null;
}

/** Letzte n Zeilen einer Textdatei (leer, wenn sie fehlt) */
export function tailLines(file: string, n = 40): string[] {
  try {
    const text = fs.readFileSync(file, 'utf8');
    return text.split(/\r?\n/).filter(Boolean).slice(-n);
  } catch {
    return [];
  }
}

export interface ReportInput {
  what: string;
  version: string;
  logLines: string[];
  steps?: string[];
  now?: Date;
}

/** Fehlerbericht als Markdown – alles geschwärzt (Schlüssel, Tokens, E-Mail-Adressen …). */
export function buildReport(r: ReportInput): string {
  const now = r.now ?? new Date();
  return [
    `# Fehlerbericht HABIBI JARVIS`,
    '',
    `- Zeit: ${now.toLocaleString('de-DE')}`,
    `- Version: ${r.version}`,
    `- Was ist passiert: ${redact(r.what).replace(/\s+/g, ' ').slice(0, 400)}`,
    '',
    '## Schritte',
    ...(r.steps?.length ? r.steps.map((s) => `- ${redact(s)}`) : ['- (automatisch erkannt)']),
    '',
    `## Letzte ${r.logLines.length} Protokollzeilen (geschwärzt)`,
    '```',
    ...r.logLines.map((l) => redact(l).slice(0, 400)),
    '```',
    '',
    'Bitte diesen Text an Claude Code geben. Jarvis ändert seinen Programmcode nie selbst.'
  ].join('\n');
}

/** Dateiname JJJJ-MM-TT-HHMM.md */
export function reportName(now = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.md`;
}

/** Bericht schreiben (höchstens einer pro Minute; ältere als 30 Berichte werden nicht angetastet). Gibt den Pfad zurück. */
export function writeReport(dataDir: string, text: string, now = new Date()): string | null {
  try {
    const dir = path.join(dataDir, 'fehlerberichte');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, reportName(now));
    if (fs.existsSync(file)) return file;
    fs.writeFileSync(file, text, 'utf8');
    return file;
  } catch {
    return null;
  }
}
