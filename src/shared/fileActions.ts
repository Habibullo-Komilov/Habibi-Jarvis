// 0.93: Datei- und Web-Aktionen per Sprache – ehrlich und nur mit Nachweis.
// - Datei suchen ist nur LESEND; geöffnet wird erst nach Auswahl (Klick oder „Öffne 1“).
// - Ordner nur aus einer festen Liste (Desktop, Downloads, Dokumente, Home).
// - Websuche/Webseiten nur https; die Adresse wird im Hauptprozess geprüft.
export type FileAction =
  | { kind: 'find'; query: string }
  | { kind: 'folder'; folder: 'desktop' | 'downloads' | 'documents' | 'home' }
  | { kind: 'websearch'; query: string }
  | { kind: 'openurl'; url: string }
  | { kind: 'status' };

const clean = (t: string) =>
  t
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();

const FOLDERS: Record<string, FileAction & { kind: 'folder' }> = {
  desktop: { kind: 'folder', folder: 'desktop' },
  downloads: { kind: 'folder', folder: 'downloads' },
  download: { kind: 'folder', folder: 'downloads' },
  dokumente: { kind: 'folder', folder: 'documents' },
  'meine dateien': { kind: 'folder', folder: 'home' },
  home: { kind: 'folder', folder: 'home' },
  'benutzerordner': { kind: 'folder', folder: 'home' }
};

export const FILE_FOLDER_LABELS: Record<string, string> = {
  desktop: 'Desktop',
  downloads: 'Downloads',
  documents: 'Dokumente',
  home: 'Benutzerordner'
};

/** Nur http/https-Adressen ohne Zugangsdaten zulassen; gibt die geprüfte Adresse oder null zurück */
export function safeHttpUrl(raw: string): string | null {
  let s = (raw ?? '').trim();
  if (!s) return null;
  if (/^www\./i.test(s)) s = 'https://' + s;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.username || u.password) return null;
  if (!u.hostname.includes('.')) return null;
  return u.toString();
}

export function parseFileAction(text: string): FileAction | null {
  const t = clean(text);
  const low = t.toLowerCase();
  if (!t || low.length > 220) return null;

  // Systemstatus (vor der Frage-Sperre, weil „Wie geht es dem PC?“ eine Frage ist)
  if (/^(?:wie geht es (?:dem|meinem) (?:pc|computer|laptop|system)|systemstatus|pc-status|status des (?:pc|computers|laptops)|wie ist der (?:pc|computer|laptop)-status)$/i.test(low)) return { kind: 'status' };
  if (/^(wie|warum|was ist|was bedeutet|kann man|erklär)/i.test(low)) return null;

  // Ordner öffnen (feste Liste)
  const fm = /^(?:öffne|oeffne|zeige|zeig mir|mach auf)\s+(?:den\s+|die\s+|meinen\s+|meine\s+)?(?:ordner\s+)?(.{2,30})$/i.exec(t);
  if (fm) {
    const key = fm[1].trim().toLowerCase().replace(/\s*ordner$/, '');
    if (FOLDERS[key]) return FOLDERS[key];
  }

  // Webseite öffnen
  const um = /^(?:öffne|oeffne|gehe zu|geh zu|besuche)\s+((?:https?:\/\/|www\.)[^\s]+)$/i.exec(t);
  if (um) {
    const url = safeHttpUrl(um[1]);
    if (url) return { kind: 'openurl', url };
    return null;
  }

  // Websuche
  const wm =
    /^(?:suche|such)\s+(?:im internet\s+|im web\s+|online\s+)?(?:nach\s+)?(.{2,120})$/i.exec(t) ||
    /^(?:google|googel)\s+(?:nach\s+)?(.{2,120})$/i.exec(t) ||
    /^(?:web-?suche|internet-?suche)(?:\s+nach)?\s+(.{2,120})$/i.exec(t);
  if (wm && /\b(internet|web|online|google)\b/i.test(t)) return { kind: 'websearch', query: wm[1].trim() };

  // Datei suchen (nur lesend)
  const dm =
    /^(?:suche|such|finde|find)\s+(?:die\s+|meine\s+|eine\s+)?(?:datei\s+)?(.{2,120})$/i.exec(t) ||
    /^(?:wo ist|wo liegt)\s+(?:die\s+|meine\s+)?(?:datei\s+)?(.{2,120})$/i.exec(t);
  if (dm) {
    const q = dm[1].trim().replace(/\s+datei$/, '');
    if (q.length >= 2 && !/^(es|das|die|der)$/i.test(q)) return { kind: 'find', query: q };
  }
  return null;
}

/** „Öffne 1“ / „eins“ / „Nummer 2“ als Auswahl aus der Trefferliste */
export function parseFileChoice(text: string, count: number): number | null {
  const t = clean(text).toLowerCase();
  const words: Record<string, number> = { eins: 1, eine: 1, erste: 1, ersten: 1, zwei: 2, zweite: 2, zweiten: 2, drei: 3, dritte: 3, dritten: 3, vier: 4, vierte: 4, fünf: 5, fuenf: 5, fünfte: 5 };
  const m = /^(?:öffne|oeffne|nimm|wähle|waehle|nummer|nr\.?)?\s*(\d{1,2}|eins|eine|erste|ersten|zwei|zweite|zweiten|drei|dritte|dritten|vier|vierte|fünf|fuenf|fünfte)$/i.exec(t);
  if (!m) return null;
  const n = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : words[m[1]];
  if (!n || n < 1 || n > count) return null;
  return n - 1;
}

export function googleSearchUrl(query: string): string {
  return 'https://www.google.com/search?q=' + encodeURIComponent(query.slice(0, 200));
}
