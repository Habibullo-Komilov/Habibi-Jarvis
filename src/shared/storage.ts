// 0.50: Speicher-Assistent – reine Regeln (testbar). Jarvis SCHLÄGT VOR, der Inhaber entscheidet per Klick.
// Löschen nur in den Papierkorb, Apps nur über Windows „Deinstallieren“, Speicherkarte: kopieren → prüfen → Original in den Papierkorb.

export interface StorageFile {
  path: string;
  size: number;
  mtime: number;
  /** grobe Art für die Anzeige */
  kind: 'video' | 'bild' | 'archiv' | 'installer' | 'dokument' | 'musik' | 'sonstiges';
}
export interface StorageFolder {
  name: string;
  path: string;
  size: number;
}
export interface StorageApp {
  name: string;
  sizeBytes: number;
  publisher?: string;
}
export interface RemovableDrive {
  letter: string;
  label: string;
  size: number;
  free: number;
}
export interface StorageReport {
  scannedAt: number;
  durationMs: number;
  complete: boolean;
  disk: { total: number; free: number };
  recycleBin: number;
  temp: number;
  folders: StorageFolder[];
  bigFiles: StorageFile[];
  oldDownloads: StorageFile[];
  apps: StorageApp[];
  drives: RemovableDrive[];
  /** Offline-Modelle (Ollama) – nur Hinweis, nicht zum Löschen angeboten */
  models: number;
  /** 0.50: große geschützte Bereiche – nur zur Info (nicht zum Löschen angeboten). complete=false → „mindestens“ */
  areas: { name: string; size: number; complete: boolean }[];
}

const norm = (p: string) => p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();

/**
 * Darf Jarvis diese Datei zum Papierkorb / Verschieben anbieten?
 * Nur innerhalb des Benutzerordners und NIE in geschützten Bereichen.
 */
export function isOfferable(file: string, home: string): boolean {
  const f = norm(file);
  const h = norm(home);
  if (!f.startsWith(h + '\\')) return false;
  const rel = f.slice(h.length + 1);
  const blocked = [
    /^appdata\\/, // Programme, Jarvis-Daten, Browser – nie
    /^source\\repos\\/, // Projekte (auch Jarvis selbst)
    /^\.ollama\\/, // Offline-Gehirn
    /^\.claude\\/,
    /^\.ssh\\/,
    /^onedrive[^\\]*\\/, // Cloud-Dateien: Löschen wirkt auch online
    /(^|\\)node_modules\\/,
    /(^|\\)\.git\\/,
    /^ntuser/
  ];
  if (blocked.some((r) => r.test(rel))) return false;
  if (/\.(sys|dll|ini|lnk|key|pem|kdbx)$/i.test(f)) return false;
  return true;
}

/** Ordner, die beim Durchsuchen der größten Dateien übersprungen werden */
export const SKIP_DIRS = new Set(['appdata', 'node_modules', '.git', '.ollama', '.claude', '.ssh', '$recycle.bin', 'onedrive']);

export function kindOf(name: string): StorageFile['kind'] {
  const n = name.toLowerCase();
  if (/\.(mp4|mov|mkv|avi|wmv|webm|m4v)$/.test(n)) return 'video';
  if (/\.(jpe?g|png|heic|gif|webp|bmp|tiff?|raw|cr2|nef)$/.test(n)) return 'bild';
  if (/\.(zip|7z|rar|tar|gz|iso|img)$/.test(n)) return 'archiv';
  if (/\.(exe|msi|msix|appx|msixbundle)$/.test(n)) return 'installer';
  if (/\.(pdf|docx?|xlsx?|pptx?|odt|txt)$/.test(n)) return 'dokument';
  if (/\.(mp3|wav|flac|m4a|aac|ogg)$/.test(n)) return 'musik';
  return 'sonstiges';
}

/** „1,4 GB“ */
export function bytesText(b: number): string {
  if (!Number.isFinite(b) || b <= 0) return '0 MB';
  if (b >= 1e9) return `${(b / 1e9).toLocaleString('de-DE', { maximumFractionDigits: 1 })} GB`;
  return `${Math.max(1, Math.round(b / 1e6))} MB`;
}

/** Alte Downloads: älter als 90 Tage oder Installer/Archive älter als 14 Tage */
export function isOldDownload(f: Pick<StorageFile, 'mtime' | 'kind'>, now = Date.now()): boolean {
  const days = (now - f.mtime) / 86_400_000;
  return days > 90 || ((f.kind === 'installer' || f.kind === 'archiv') && days > 14);
}

/** Zielpfad auf der Speicherkarte: <Karte>:\Jarvis-Archiv\<Pfad relativ zum Benutzerordner> */
export function cardTarget(file: string, home: string, letter: string): string | null {
  if (!/^[D-Z]$/i.test(letter)) return null;
  const f = file.replace(/\//g, '\\');
  if (!norm(f).startsWith(norm(home) + '\\')) return null;
  const rel = f.slice(home.replace(/\\+$/, '').length + 1);
  if (rel.split('\\').some((p) => p === '..' || p === '')) return null;
  return `${letter.toUpperCase()}:\\Jarvis-Archiv\\${rel}`;
}

/** Sprachbefehl „Räum meinen Speicher auf“, „Was belegt meinen Speicher?“, „Speicher voll“ */
export function isStorageCommand(text: string): boolean {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^(hey|hallo|ok(ay)?|herr|ha)?[,.!]?\s*(jarvis|jarwis|javis)[,!.:]?\s*/, '')
    .replace(/[.!?]+$/, '')
    .trim();
  return /^(räum(e)?\s+(meinen\s+|den\s+)?(speicher|laptop|festplatte|pc|computer)\s+auf|speicher\s+(aufräumen|frei\s*machen|voll|analysieren|prüfen)|was\s+(belegt|frisst|füllt)\s+(meinen\s+|den\s+)?(speicher|platz|festplatte)|mach\s+(platz|speicher\s+frei)|speicher-?assistent|zeig\s+(mir\s+)?(meinen\s+)?speicher|verschieb\w*\s+.*\s+auf\s+(die\s+)?speicherkarte)$/.test(t);
}
