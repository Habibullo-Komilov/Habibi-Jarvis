// Datei sicher speichern: erst in eine Hilfsdatei schreiben, dann umbenennen (keine halb geschriebenen Dateien).
// Unter Windows schlägt das Umbenennen gelegentlich kurz fehl (EPERM/EBUSY/EACCES), z. B. wenn der Virenscanner
// die Datei gerade prüft. Dann kurz warten und erneut versuchen.
import fs from 'node:fs';
import path from 'node:path';

const RETRY = new Set(['EPERM', 'EBUSY', 'EACCES']);

function sleepSync(ms: number) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export function writeFileAtomic(file: string, data: string, mode?: number) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, data, mode !== undefined ? { mode } : undefined);
  for (let i = 0; ; i++) {
    try {
      fs.renameSync(tmp, file);
      return;
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code ?? '';
      if (!RETRY.has(code) || i >= 8) {
        // letzter Ausweg: direkt schreiben, Hilfsdatei entfernen
        if (RETRY.has(code)) {
          fs.writeFileSync(file, data, mode !== undefined ? { mode } : undefined);
          fs.rmSync(tmp, { force: true });
          return;
        }
        fs.rmSync(tmp, { force: true });
        throw e;
      }
      sleepSync(15 * (i + 1));
    }
  }
}

export function writeJsonAtomic(file: string, value: unknown, pretty = true) {
  writeFileAtomic(file, JSON.stringify(value, null, pretty ? 2 : undefined));
}

/**
 * JSON-Datei lesen. Ein unsichtbares BOM-Zeichen am Anfang (schreibt z. B. der Windows-Editor oder PowerShell)
 * wird entfernt – sonst würde die Datei als „kaputt“ gelten und Einstellungen gingen verloren.
 */
export function readJsonFile<T = any>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '')) as T;
}
