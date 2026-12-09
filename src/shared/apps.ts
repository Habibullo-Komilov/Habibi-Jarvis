// Programme per Sprache öffnen: Befehl erkennen („öffne Word“) und das passende Programm aus dem Startmenü finden.
// Reine Logik ohne Windows-Zugriff – deshalb gut testbar.

export interface AppEntry {
  /** Anzeigename, z. B. „Word“ */
  name: string;
  /** Verknüpfung (.lnk) oder fester Befehl (z. B. ms-settings:) */
  target: string;
}

const LEAD = /^(?:(?:hey\s+)?jarvis[,!:]?\s*)?(?:(?:kannst|könntest|würdest)\s+du\s+)?(?:bitte\s+|mal\s+|mir\s+)*/i;
const ARTICLE = /^(?:die|das|den|dem|der|mein(?:e|en)?)\s+/i;
const KIND = /^(?:app(?:likation)?|programm|anwendung|software)\s+/i;
/** Dinge, die Jarvis anders öffnet (Dateien, Pakete, Kamera …) – nicht als Programm behandeln */
const NOT_APP = /\b(datei|dateien von|dokument|ordner|brief|rechnung|pdf|foto|bild|mail|e-mail|nachricht|paket|sendung|liste|einkaufsliste|kamera|fenster|tür|licht|einstellungen)\b/i;

/** „öffne Word“, „starte bitte Telegram“, „mach Excel auf“, „kannst du Chrome öffnen“ → „Word“ … sonst null */
export function parseOpenApp(input: string): string | null {
  let t = input.trim().replace(/[?!.]+$/, '').replace(LEAD, '');
  let m = t.match(/^(?:öffne|öffnen|starte|starten|start)\s+(.+)$/i);
  let rest = m?.[1];
  if (!rest) {
    // „mach/ruf Excel auf“, „Excel öffnen“, „Chrome starten“
    m = t.match(/^(?:mach|mache|ruf|rufe)\s+(.+?)\s+auf$/i) ?? t.match(/^(.+?)\s+(?:öffnen|starten|aufmachen)(?:\s+bitte)?$/i);
    rest = m?.[1];
  }
  if (!rest) return null;
  rest = rest
    .split(/\s+und\s+/i)[0] // „öffne Word und schreib …“ → erst einmal nur öffnen
    .replace(/^(?:bitte\s+|mal\s+|mir\s+|für\s+mich\s+)+/i, '')
    .replace(/(?:\s+(?:bitte|mal|für mich|auf|an|öffnen|starten))+$/i, '')
    .replace(ARTICLE, '')
    .replace(KIND, '')
    .replace(/\s+(?:app|programm)$/i, '')
    .trim();
  if (rest.length < 2 || rest.length > 40) return null;
  if (/^windows[\s-]*einstellungen$/i.test(rest)) return 'Windows-Einstellungen';
  if (NOT_APP.test(rest)) return null;
  return rest;
}

/** Vergleichbare Form: klein, ohne Umlaute, ohne Zusätze wie „(Preview)“ oder „Desktop“ */
export function normalizeAppName(name: string) {
  return name
    .toLowerCase()
    .replace(/\.(lnk|exe)$/i, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9а-яё]+/g, ' ')
    .replace(/\b(desktop|app|microsoft|classic|preview|new)\b/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Andere Wörter für dasselbe Programm (Spracherkennung schreibt oft anders) */
const ALIASES: [RegExp, string[]][] = [
  [/^(browser|internet|webbrowser)$/, ['google chrome', 'edge', 'opera browser']],
  [/^(chrome|google)$/, ['google chrome']],
  [/^(rechner|taschenrechner)$/, ['rechner']],
  [/^(editor|notepad|texteditor|notizblock)$/, ['editor']],
  [/^(explorer|datei ?explorer|dateimanager|file explorer)$/, ['explorer', 'file explorer']],
  [/^(mail|e ?mail|mailprogramm|outlook)$/, ['outlook']],
  [/^(vs ?code|visual studio code|code)$/, ['visual studio code']],
  [/^(powerpoint|power point)$/, ['powerpoint']],
  [/^(onenote|one note)$/, ['onenote']],
  [/^(notizen|haftnotizen|sticky notes)$/, ['sticky notes']],
  [/^(fotos|bilder ?app)$/, ['photos']]
];

function lev(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 2) return 9;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

function score(q: string, n: string) {
  if (!q || !n) return 0;
  if (n === q) return 100;
  const nw = n.split(' ');
  const qw = q.split(' ');
  if (n.startsWith(q + ' ')) return 85;
  if (qw.every((w) => nw.includes(w))) return 75;
  if (q.length >= 4 && lev(q, n) <= 1) return 70; // „exel“ → „excel“
  if (q.length >= 5 && nw.some((w) => w.length >= 5 && lev(q, w) <= 1)) return 55;
  return 0;
}

/** Passende Programme finden. Mehrere gleich gute → alle zurück (dann fragt Jarvis nach). */
export function findApps(query: string, apps: AppEntry[]): AppEntry[] {
  const q = normalizeAppName(query);
  const wanted = [q, ...ALIASES.filter(([re]) => re.test(q)).flatMap(([, names]) => names)];
  let best = 0;
  let hits: AppEntry[] = [];
  for (const a of apps) {
    const n = normalizeAppName(a.name);
    const s = Math.max(...wanted.map((w, i) => score(w, n) - (i ? 1 : 0)));
    if (s > best) (best = s), (hits = [a]);
    else if (s === best && s > 0) hits.push(a);
  }
  // gleiche Namen nur einmal (Startmenü des Benutzers und für alle Benutzer)
  const seen = new Set<string>();
  return hits.filter((a) => {
    const k = normalizeAppName(a.name);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/** „nein“, „keins“, „abbrechen“, „falsch“ … → nichts öffnen */
export const isCancel = (input: string) => /\b(nein|nee|keins?|keine[ns]?|nichts|abbrechen|abbruch|stopp?|falsch|egal|vergiss es|lass es)\b/i.test(input);

/** Antwort auf die Rückfrage „Welches meinst du?“: Zahl/„das erste“ oder ein Name – nur kurze, eindeutige Antworten */
export function pickChoice(input: string, options: AppEntry[]): AppEntry | null {
  const t = input.trim().toLowerCase().replace(/[?!.]+$/, '');
  if (isCancel(t) || t.split(/\s+/).length > 5) return null;
  const nums: [RegExp, number][] = [
    [/\b(1|eins|erste[nrs]?)\b/, 0],
    [/\b(2|zwei|zweite[nrs]?)\b/, 1],
    [/\b(3|drei|dritte[nrs]?)\b/, 2],
    [/\b(4|vier|vierte[nrs]?)\b/, 3]
  ];
  for (const [re, i] of nums) if (re.test(t) && options[i]) return options[i];
  const byName = findApps(t.replace(/^(das|den|die|der)\s+/, ''), options);
  return byName.length === 1 ? byName[0] : null;
}

/** Ausschließen: Deinstallieren, Hilfe, Webseiten … */
export const isUsefulShortcut = (name: string) => !/uninstall|deinstall|entfernen|readme|liesmich|help|hilfe|website|documentation|dokumentation|release notes|license|lizenz|support|feedback/i.test(name);
