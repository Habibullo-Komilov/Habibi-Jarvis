// 0.95: Erweiterter PC-Zugriff – reine Logik (Befehle erkennen, winget-Ausgabe lesen, Aufräum-Regeln).
// Ausgeführt wird nur im Hauptprozess und nur nach Freigabe-Karte (siehe pcExtraIpc.ts).
import { kindOf } from './storage';

export interface SettingsPage {
  id: string;
  label: string;
  uri: string;
  words: string[];
}

export const SETTINGS_PAGES: SettingsPage[] = [
  { id: 'bluetooth', label: 'Bluetooth-Einstellungen', uri: 'ms-settings:bluetooth', words: ['bluetooth'] },
  { id: 'wlan', label: 'WLAN-Einstellungen', uri: 'ms-settings:network-wifi', words: ['wlan', 'wifi', 'wi-fi', 'funknetz'] },
  { id: 'anzeige', label: 'Anzeige-Einstellungen', uri: 'ms-settings:display', words: ['anzeige', 'bildschirm', 'display'] },
  { id: 'sound', label: 'Sound-Einstellungen', uri: 'ms-settings:sound', words: ['sound', 'ton', 'audio', 'lautsprecher'] },
  { id: 'apps', label: 'Apps-Einstellungen', uri: 'ms-settings:appsfeatures', words: ['apps', 'programme', 'installierte apps'] },
  { id: 'update', label: 'Windows-Update', uri: 'ms-settings:windowsupdate', words: ['update', 'windows update', 'aktualisierung'] },
  { id: 'datenschutz', label: 'Datenschutz-Einstellungen', uri: 'ms-settings:privacy', words: ['datenschutz', 'privatsphäre'] },
  { id: 'energie', label: 'Energie-Einstellungen', uri: 'ms-settings:powersleep', words: ['energie', 'akku', 'energiesparen', 'strom'] },
  { id: 'personalisierung', label: 'Personalisierung', uri: 'ms-settings:personalization', words: ['personalisierung', 'hintergrund', 'design'] }
];

export type PcExtraCommand =
  | { kind: 'settingsPage'; page: SettingsPage }
  | { kind: 'theme'; dark: boolean }
  | { kind: 'volumeSet'; pct: number }
  | { kind: 'brightnessSet'; pct: number }
  | { kind: 'winget'; query: string }
  | { kind: 'create'; what: 'folder' | 'file'; name: string; place: CreatePlace; content?: string }
  | { kind: 'cleanup' };

export type CreatePlace = 'desktop' | 'documents' | 'downloads' | 'jarvis';
export const PLACE_LABEL: Record<CreatePlace, string> = { desktop: 'Desktop', documents: 'Dokumente', downloads: 'Downloads', jarvis: 'Dokumente\\Jarvis' };

const norm = (t: string) =>
  t
    .toLowerCase()
    .replace(/^(hey\s+)?jarvis[,!.:]?\s*/, '')
    .replace(/[.!?,]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

function cleanName(raw: string): string {
  return raw.replace(/[<>:"/\\|?*]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function parsePcExtra(text: string): PcExtraCommand | null {
  const t = norm(text);
  if (!t || t.length > 160) return null;
  if (/^(wie|warum|was ist|kann man|erklär)/.test(t)) return null;

  // Aufräum-Assistent
  if (/^(räum(?:e)?( bitte)?( den| meinen| mein)? (laptop|pc|computer|speicher|festplatte)? ?auf|aufräumen|was füllt (meine|die) festplatte|was füllt meinen speicher|festplatte aufräumen|speicher aufräumen)$/.test(t)) return { kind: 'cleanup' };

  // Dunkel-/Hellmodus
  if (/^(mach(?:e)? (den )?dunkelmodus( an)?|dunkelmodus (an|einschalten|aktivieren)|schalt(?:e)? (den )?dunkelmodus ein|mach(?:e)? (es|alles) dunkel)$/.test(t)) return { kind: 'theme', dark: true };
  if (/^(mach(?:e)? (den )?hellmodus( an)?|hellmodus (an|einschalten|aktivieren)|schalt(?:e)? (den )?hellmodus ein|mach(?:e)? (es|alles) hell|dunkelmodus aus)$/.test(t)) return { kind: 'theme', dark: false };

  // Lautstärke auf festen Wert
  const vol = /^(?:stell(?:e)? (?:die )?lautstärke auf|lautstärke auf|mach(?:e)? (?:die )?lautstärke auf) (\d{1,3})(?: prozent| %)?$/.exec(t);
  if (vol) return { kind: 'volumeSet', pct: Math.max(0, Math.min(100, Number(vol[1]))) };

  // Helligkeit
  const bri = /^(?:stell(?:e)? (?:die )?helligkeit auf|helligkeit auf|mach(?:e)? (?:den )?bildschirm (?:auf|heller auf)) (\d{1,3})(?: prozent| %)?$/.exec(t);
  if (bri) return { kind: 'brightnessSet', pct: Math.max(0, Math.min(100, Number(bri[1]))) };

  // Windows-Einstellungen öffnen
  const sp = /^(?:öffne|mach(?:e)? auf|zeig(?:e)? mir|geh(?:e)? zu) (?:die |das |den )?(.+?)(?:-einstellungen| einstellungen)?$/.exec(t);
  if (sp && /einstellungen|bluetooth|wlan|update|datenschutz|personalisierung/.test(t)) {
    const what = sp[1].replace(/-?einstellungen$/, '').trim();
    const page = SETTINGS_PAGES.find((p) => p.words.some((w) => what === w || what.startsWith(w + ' ') || what.endsWith(' ' + w)));
    if (page) return { kind: 'settingsPage', page };
  }

  // App installieren (winget) – nur der Suchbegriff, installiert wird erst nach Karte
  const inst = /^(?:installiere?|installier|lade? (?:die app )?herunter und installiere?) (.+)$/.exec(t);
  if (inst) {
    const q = cleanName(inst[1].replace(/^(die app|das programm|app)\s+/, ''));
    if (q.length >= 2 && q.length <= 60 && !/^(etwas|was|alles)$/.test(q)) return { kind: 'winget', query: q };
  }

  // Ordner/Datei erstellen
  const placeOf = (s: string): CreatePlace => (/downloads/.test(s) ? 'downloads' : /dokumente|dokumenten/.test(s) ? 'documents' : 'desktop');
  const folder = /^erstelle? (?:einen |einen neuen )?ordner (.+?)(?: auf dem desktop| in (?:den )?dokumenten| in (?:den )?downloads)?$/.exec(t);
  if (folder) {
    const name = cleanName(folder[1].replace(/\s+(auf dem desktop|in den dokumenten|in den downloads)$/, ''));
    if (name) return { kind: 'create', what: 'folder', name, place: placeOf(t) };
  }
  const file = /^erstelle? (?:eine )?(?:text)?datei (.+?)(?: mit(?: dem inhalt)? (.+))?$/.exec(t);
  if (file) {
    const name = cleanName(file[1].replace(/\s+(auf dem desktop|in den dokumenten|in den downloads)$/, ''));
    if (name) return { kind: 'create', what: 'file', name: /\.[a-z0-9]{2,4}$/i.test(name) ? name : name + '.txt', place: placeOf(t), ...(file[2] ? { content: file[2].slice(0, 2000) } : {}) };
  }
  return null;
}

// ---------- winget ----------
export interface WingetPackage {
  name: string;
  id: string;
  version: string;
  source: string;
}

export const WINGET_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,120}$/;

/** winget-search-Tabelle lesen (Spalten Name/Id/Version/Source, Trennlinie aus Bindestrichen) */
export function parseWingetSearch(out: string): WingetPackage[] {
  const lines = String(out).split(/\r?\n/);
  const sep = lines.findIndex((l) => /^-{3,}/.test(l.trim()));
  if (sep < 0) return [];
  const header = lines.slice(0, sep).join(' ');
  if (!/\bId\b/i.test(header)) return [];
  const outPkgs: WingetPackage[] = [];
  for (const line of lines.slice(sep + 1)) {
    const m = /^(.{2,}?)\s{2,}(\S+)\s{2,}(\S+)\s{2,}(\S+)\s*$/.exec(line.trimEnd());
    if (!m) continue;
    const [, name, id, version, source] = m;
    if (!WINGET_ID_RE.test(id)) continue;
    outPkgs.push({ name: name.trim().slice(0, 80), id, version: version.slice(0, 40), source: source.slice(0, 30) });
    if (outPkgs.length >= 8) break;
  }
  return outPkgs;
}

/** Bestes Paket: exakte ID > Name beginnt mit Suche > erstes */
export function pickWingetPackage(pkgs: WingetPackage[], query: string): WingetPackage | null {
  if (!pkgs.length) return null;
  const q = query.toLowerCase();
  return pkgs.find((p) => p.id.toLowerCase() === q) ?? pkgs.find((p) => p.name.toLowerCase().startsWith(q)) ?? pkgs.find((p) => p.name.toLowerCase().includes(q)) ?? pkgs[0];
}

// ---------- Aufräum-Assistent ----------
export type CleanupKind = 'jarvis-installer' | 'jarvis-build' | 'temp' | 'download-installer' | 'backup' | 'bin' | 'telegram-cache';
export interface CleanupCandidate {
  id: string;
  kind: CleanupKind;
  label: string;
  path: string;
  bytes: number;
  /** darf gelöscht werden (nur nach Freigabe)? Telegram-Cache: nur Hinweis */
  deletable: boolean;
  warn?: string;
}

const normPath = (p: string) => p.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase();

/** Persönliche Dateien werden NIE vorgeschlagen: Videos, Bilder, Dokumente, Musik, Telegram-Medien */
export function isPersonalFile(filePath: string): boolean {
  const f = normPath(filePath);
  if (/\\telegram desktop\\/.test(f)) return true;
  const k = kindOf(f);
  return k === 'video' || k === 'bild' || k === 'dokument' || k === 'musik';
}

/** Darf dieser Kandidat überhaupt auf die Liste? (Schutz persönlicher Ordner + AppData) */
export function cleanupAllowed(c: Pick<CleanupCandidate, 'kind' | 'path'>, home: string): boolean {
  const f = normPath(c.path);
  const h = normPath(home);
  if (/\\appdata\\roaming\\habibi jarvis\\/.test(f) || f.includes('\\appdata\\roaming\\habibi-jarvis\\')) return false; // Jarvis-Daten nie
  if (c.kind === 'bin') return true;
  if (c.kind === 'telegram-cache') return /\\telegram desktop\\/.test(f) && /cache/.test(f);
  if (isPersonalFile(f) && c.kind === 'download-installer') return false;
  if (c.kind === 'download-installer') return f.startsWith(h + '\\downloads\\') && kindOf(f) === 'installer';
  if (c.kind === 'temp') return f.includes('\\appdata\\local\\temp') || f.includes('\\windows\\temp');
  if (c.kind === 'jarvis-installer' || c.kind === 'jarvis-build' || c.kind === 'backup') return f.startsWith(h + '\\');
  return false;
}

/** Alte Jarvis-Installer: alles außer der laufenden Version */
export function isOldJarvisInstaller(fileName: string, currentVersion: string): boolean {
  const m = /^habibi-jarvis-(?:setup-)?(\d+\.\d+\.\d+)(?:-arm64|-x64)?\.(exe|zip)$/i.exec(fileName.trim());
  return !!m && m[1] !== currentVersion;
}

export function cleanupSummary(cands: CleanupCandidate[]): { deletableBytes: number; count: number } {
  const d = cands.filter((c) => c.deletable);
  return { deletableBytes: d.reduce((s, c) => s + Math.max(0, c.bytes), 0), count: d.length };
}
