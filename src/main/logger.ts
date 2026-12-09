// Protokoll (jarvis.log) mit Größenbegrenzung und Fehlerzähler.
// Ab 1 MB wird die Datei zu jarvis.old.log (die vorherige alte Datei fällt weg) – so wächst nichts unbegrenzt.
import fs from 'node:fs';
import path from 'node:path';
import { redact } from '../shared/redact';

export interface Logger {
  (...args: unknown[]): void;
  /** Fehler protokollieren und mitzählen */
  error: (where: string, e: unknown) => void;
  /** Anzahl Fehler seit dem Start */
  errorCount: () => number;
  /** letzte Fehler (für den Systemcheck), neueste zuletzt */
  recentErrors: () => string[];
}

export const MAX_LOG_BYTES = 1024 * 1024;

function describe(e: unknown): string {
  if (e instanceof Error) return `${e.name}: ${e.message}`.slice(0, 300);
  return String(e).slice(0, 300);
}

export function createLogger(dir: () => string, maxBytes = MAX_LOG_BYTES, now = () => new Date()): Logger {
  let errors = 0;
  const recent: string[] = [];
  const write = (line: string) => {
    try {
      const file = path.join(dir(), 'jarvis.log');
      try {
        if (fs.statSync(file).size > maxBytes) fs.renameSync(file, path.join(dir(), 'jarvis.old.log'));
      } catch {
        /* Datei gibt es noch nicht */
      }
      // Schlüssel-Filter: nie Schlüssel oder Anmelde-Daten ins Protokoll
      fs.appendFileSync(file, redact(line));
    } catch {
      /* Protokoll darf nie selbst einen Absturz auslösen */
    }
  };
  const log = ((...args: unknown[]) => write(`[${now().toISOString()}] ${args.map(String).join(' ')}\n`)) as Logger;
  log.error = (where, e) => {
    errors++;
    const text = redact(`${where}: ${describe(e)}`);
    recent.push(`${now().toLocaleTimeString('de-DE')} ${text}`);
    if (recent.length > 10) recent.shift();
    write(`[${now().toISOString()}] FEHLER ${text}\n`);
  };
  log.errorCount = () => errors;
  log.recentErrors = () => [...recent];
  return log;
}

/**
 * Wie oft darf die Oberfläche nach einem Absturz automatisch neu geladen werden?
 * Höchstens 3-mal in 5 Minuten – sonst Endlosschleife.
 */
export function createReloadGuard(max = 3, windowMs = 5 * 60_000, clock = () => Date.now()) {
  const times: number[] = [];
  return () => {
    const t = clock();
    while (times.length && t - times[0] > windowMs) times.shift();
    if (times.length >= max) return false;
    times.push(t);
    return true;
  };
}
