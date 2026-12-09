// Tägliche Sicherung der Jarvis-Daten nach <Datenordner>\Sicherungen\JJJJ-MM-TT (die letzten 7 Tage).
// Schlüssel (secrets.json) bleiben verschlüsselt – sie lassen sich nur mit demselben Windows-Konto auf diesem PC lesen.
import fs from 'node:fs';
import path from 'node:path';

/** Diese Dateien werden gesichert (Zwischenspeicher wie Wetter/Nachrichten nicht – die lädt Jarvis neu) */
export const BACKUP_FILES = ['settings.json', 'secrets.json', 'history.json', 'reminders.json', 'lists.json', 'parcels.json', 'deadlines.json'];
export const KEEP_DAYS = 7;

const dayName = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export interface BackupInfo {
  name: string;
  files: number;
  bytes: number;
}

export class BackupService {
  readonly root: string;
  constructor(private dataDir: string) {
    this.root = path.join(dataDir, 'Sicherungen');
  }

  list(): BackupInfo[] {
    try {
      return fs
        .readdirSync(this.root, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^\d{4}-\d{2}-\d{2}$/.test(d.name))
        .map((d) => {
          const files = fs.readdirSync(path.join(this.root, d.name));
          const bytes = files.reduce((n, f) => n + fs.statSync(path.join(this.root, d.name, f)).size, 0);
          return { name: d.name, files: files.length, bytes };
        })
        .sort((a, b) => b.name.localeCompare(a.name));
    } catch {
      return [];
    }
  }

  hasToday(now = Date.now()) {
    return this.list().some((b) => b.name === dayName(now));
  }

  /** Sicherung für heute anlegen (überschreibt die heutige), alte über 7 Tage entfernen */
  backupNow(now = Date.now()): BackupInfo {
    const name = dayName(now);
    const target = path.join(this.root, name);
    fs.mkdirSync(target, { recursive: true });
    for (const f of BACKUP_FILES) {
      const src = path.join(this.dataDir, f);
      if (fs.existsSync(src)) fs.copyFileSync(src, path.join(target, f));
    }
    for (const old of this.list().slice(KEEP_DAYS)) fs.rmSync(path.join(this.root, old.name), { recursive: true, force: true });
    return this.list().find((b) => b.name === name)!;
  }

  /**
   * Sicherung zurückspielen. Vorher wird der aktuelle Stand als „vor-Wiederherstellung“ gesichert,
   * damit nichts verloren geht. Gibt die Anzahl zurückgespielter Dateien zurück.
   */
  restore(name: string): number {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(name)) throw new Error('Ungültige Sicherung.');
    const from = path.join(this.root, name);
    if (!fs.existsSync(from)) throw new Error('Diese Sicherung gibt es nicht.');
    const safety = path.join(this.root, 'vor-Wiederherstellung');
    fs.mkdirSync(safety, { recursive: true });
    for (const f of BACKUP_FILES) {
      const cur = path.join(this.dataDir, f);
      if (fs.existsSync(cur)) fs.copyFileSync(cur, path.join(safety, f));
    }
    let n = 0;
    for (const f of BACKUP_FILES) {
      const src = path.join(from, f);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(this.dataDir, f));
        n++;
      }
    }
    return n;
  }
}
