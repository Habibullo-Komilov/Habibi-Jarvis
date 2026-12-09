// Ansicht 1 „Jarvis-Desktop“: Kacheln, Ordner, Web-Schnellzugriff und Freigabe-Aktionen (reine Logik, testbar).

export interface AppTile {
  /** Anzeigename – wird auch an den Programmstarter gegeben („öffne <name>“) */
  name: string;
  icon: string;
}
export interface WebLink {
  name: string;
  url: string;
}

export const DEFAULT_APP_TILES: AppTile[] = [
  { name: 'Chrome', icon: '🌐' },
  { name: 'Explorer', icon: '📁' },
  { name: 'Word', icon: '📝' },
  { name: 'PowerPoint', icon: '📊' },
  { name: 'CapCut', icon: '🎬' },
  { name: 'VS Code', icon: '⌨' },
  { name: 'Einstellungen', icon: '⚙' }
];

export const DEFAULT_WEB_LINKS: WebLink[] = [
  { name: 'Google', url: 'https://www.google.com' },
  { name: 'Gmail', url: 'https://mail.google.com' },
  { name: 'YouTube', url: 'https://www.youtube.com' },
  { name: 'Wikipedia', url: 'https://de.wikipedia.org' },
  { name: 'Maps', url: 'https://www.google.com/maps' },
  { name: 'Übersetzer', url: 'https://translate.google.com' }
];

/** Ordner, die der Desktop öffnen darf – nur diese festen Windows-Ordner */
export const DESKTOP_FOLDERS = ['downloads', 'documents', 'pictures', 'music', 'videos', 'desktop'] as const;
export type DesktopFolder = (typeof DESKTOP_FOLDERS)[number];
export const FOLDER_LABELS: Record<DesktopFolder, string> = {
  downloads: 'Downloads',
  documents: 'Dokumente',
  pictures: 'Bilder',
  music: 'Musik',
  videos: 'Videos',
  desktop: 'Desktop'
};
export const isDesktopFolder = (f: unknown): f is DesktopFolder => typeof f === 'string' && (DESKTOP_FOLDERS as readonly string[]).includes(f);

/** „Jarvis, öffne Downloads“, „Bilder öffnen“ → Ordner; sonst null */
export function parseFolderCommand(input: string): DesktopFolder | null {
  const t = input.trim().toLowerCase().replace(/^(hey\s+)?jarvis[,!.\s]*/, '').replace(/[?!.]+$/, '');
  const m = t.match(/^(?:öffne|zeig(?:e)?(?:\s+mir)?|mach)\s+(?:den\s+|die\s+|meine\s+|meinen\s+)?(?:ordner\s+)?(\S+)(?:\s+ordner)?(?:\s+auf)?$|^(\S+)(?:[-\s]?ordner)?\s+öffnen$/);
  const w = (m?.[1] ?? m?.[2] ?? '').replace(/-?ordner$/, '');
  const map: Record<string, DesktopFolder> = {
    downloads: 'downloads', download: 'downloads',
    dokumente: 'documents', dokument: 'documents', documents: 'documents',
    bilder: 'pictures', fotos: 'pictures', pictures: 'pictures',
    musik: 'music', music: 'music',
    videos: 'videos', video: 'videos',
    desktop: 'desktop', schreibtisch: 'desktop'
  };
  return map[w] ?? null;
}

/** „Jarvis, Desktop“ → 'desktop' · „HUD“, „normale Ansicht“ → 'hud' · sonst null */
export function parseViewCommand(input: string): 'desktop' | 'hud' | null {
  const t = input.trim().toLowerCase().replace(/^(hey\s+)?jarvis[,!.\s]*/, '').replace(/[?!.]+$/, '');
  if (/^((zeig(e)?\s+)?(den\s+)?(jarvis[-\s]?)?desktop(\s+(an|bitte|modus))?|desktop[-\s]?ansicht)$/.test(t)) return 'desktop';
  if (/^((zur(ück)?\s+zur?\s+)?(normale(n)?\s+)?ansicht|hud(\s+modus)?|normale ansicht|desktop\s+(aus|beenden|schließen))$/.test(t)) return 'hud';
  return null;
}

/** Nur sichere Web-Adressen (https, kein Benutzername/Passwort in der Adresse) */
export function isSafeWebUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' && !u.username && !u.password && u.hostname.includes('.');
  } catch {
    return false;
  }
}

/** Aktionen, die NUR nach Freigabe-Karte laufen – nie per Geste */
export const GUARDED_ACTIONS = ['emptyBin', 'lock', 'logoff', 'restart', 'shutdown'] as const;
export type GuardedAction = (typeof GUARDED_ACTIONS)[number];
export const isGuardedAction = (a: unknown): a is GuardedAction => typeof a === 'string' && (GUARDED_ACTIONS as readonly string[]).includes(a);
export const GUARDED_TEXT: Record<GuardedAction, { title: string; what: string; undo: string }> = {
  emptyBin: { title: 'Papierkorb leeren', what: 'Alle Dateien im Papierkorb werden endgültig gelöscht.', undo: 'Nicht rückgängig zu machen.' },
  lock: { title: 'Bildschirm sperren', what: 'Windows wird gesperrt. Programme laufen weiter.', undo: 'Mit deiner Anmeldung wieder entsperren.' },
  logoff: { title: 'Abmelden', what: 'Du wirst abgemeldet, offene Programme werden geschlossen.', undo: 'Nicht gespeicherte Arbeit geht verloren.' },
  restart: { title: 'Neu starten', what: 'Der Laptop startet neu, offene Programme werden geschlossen.', undo: 'Nicht gespeicherte Arbeit geht verloren.' },
  shutdown: { title: 'Herunterfahren', what: 'Der Laptop wird ausgeschaltet, offene Programme werden geschlossen.', undo: 'Nicht gespeicherte Arbeit geht verloren.' }
};

/** Größen schön anzeigen: 1536 → „1,5 KB“ */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '–';
  const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < u.length - 1) {
    n /= 1024;
    i++;
  }
  return `${n.toFixed(n < 10 && i > 0 ? 1 : 0).replace('.', ',')} ${u[i]}`;
}

/** Ein kurzer Satz für die Statuszeile, z. B. „Akku 90 Prozent, alles läuft stabil.“ (zum Vorlesen geeignet) */
export function statusSentence(s: { cpu: number; ramUsed: number; ramTotal: number; diskFree: number; battery?: { level: number; charging: boolean } | null }): string {
  const parts: string[] = [];
  if (s.battery) parts.push(`Akku ${Math.round(s.battery.level * 100)} Prozent${s.battery.charging ? ', lädt' : ''}`);
  const ramPct = s.ramTotal > 0 ? s.ramUsed / s.ramTotal : 0;
  const warn: string[] = [];
  if (s.cpu > 0.85) warn.push('der Prozessor ist stark ausgelastet');
  if (ramPct > 0.9) warn.push('der Arbeitsspeicher ist fast voll');
  if (s.diskFree < 20 * 1024 ** 3) warn.push('auf C ist wenig Platz frei');
  if (s.battery && s.battery.level < 0.15 && !s.battery.charging) warn.push('bitte bald aufladen');
  parts.push(warn.length ? warn.join(' und ') : 'alles läuft stabil');
  const txt = parts.join(', ');
  return txt.charAt(0).toUpperCase() + txt.slice(1) + '.';
}
