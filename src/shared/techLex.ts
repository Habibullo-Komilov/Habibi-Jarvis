// 0.82 (GitHub-Liste: freeCodeCamp/devdocs): Technik-Lexikon offline – die DevDocs-Pakete von Kiwix (englisch)
// unter %LOCALAPPDATA%\HabibiJarvis\kiwix\devdocs, gelesen mit dem vorhandenen Offline-Lexikon. Jarvis erklärt auf Deutsch. Reine Logik (testbar).

export interface TechPackage {
  key: string;
  label: string;
  words: string[];
}

export const TECH_PACKAGES: TechPackage[] = [
  { key: 'python', label: 'Python', words: ['python'] },
  { key: 'javascript', label: 'JavaScript', words: ['javascript', 'js'] },
  { key: 'html', label: 'HTML', words: ['html'] },
  { key: 'css', label: 'CSS', words: ['css'] },
  { key: 'powershell', label: 'PowerShell', words: ['powershell'] },
  { key: 'bash', label: 'Bash', words: ['bash', 'linux', 'shell'] },
  { key: 'git', label: 'Git', words: ['git'] }
];

export const techPackage = (w: string) => TECH_PACKAGES.find((p) => p.words.includes(w.trim().toLowerCase())) ?? null;

export type TechCommand = { kind: 'open' } | { kind: 'lookup'; pkg: string; term: string };

const PKG = '(python|javascript|js|html|css|powershell|bash|linux|shell|git)';

/** „Technik-Lexikon“ · „Technik-Lexikon Python print“ · „Schlag in CSS flex nach“ · „Was ist Get-ChildItem in PowerShell?“ · „Was macht git commit?“ */
export function parseTechCommand(text: string): TechCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .replace(/[?!]+$/, '')
    .replace(/\.$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^(?:technik-?lexikon|programmier-?lexikon|technik nachschlagen)(?: öffnen)?$/i.test(t)) return { kind: 'open' };
  const mk = (p: string, term: string): TechCommand | null => {
    const pkg = techPackage(p);
    const tm = term.trim();
    return pkg && tm.length >= 1 && tm.length <= 60 ? { kind: 'lookup', pkg: pkg.key, term: tm } : null;
  };
  let m = t.match(new RegExp(`^(?:technik-?lexikon|programmier-?lexikon|doku|dokumentation)\\s+${PKG}\\s+(.+)$`, 'i'));
  if (m) return mk(m[1], m[2]);
  m = t.match(new RegExp(`^schlag(?:e)?\\s+(?:in|bei)\\s+${PKG}\\s+(.+?)\\s+nach$`, 'i'));
  if (m) return mk(m[1], m[2]);
  m = t.match(new RegExp(`^was (?:ist|macht|bedeutet|tut)\\s+(.+?)\\s+(?:in|bei)\\s+${PKG}$`, 'i'));
  if (m) return mk(m[2], m[1]);
  m = t.match(/^was (?:macht|bedeutet|tut) (git [a-z-]+)$/i);
  if (m) return mk('git', m[1]);
  return null;
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** HTML-Ausschnitt → lesbarer Text */
export function htmlText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/(p|div|dd|dt|li|h\d|pre|tr)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** Text kürzen, möglichst am Satz-/Zeilenende */
export function clip(s: string, max = 1400): string {
  if (s.length <= max) return s;
  const cut = s.slice(0, max);
  const at = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('\n'));
  return (at > max * 0.5 ? cut.slice(0, at + 1) : cut).trim() + ' …';
}

/** Eintrag mit passender id auf einer Seite finden (z. B. Python „print“ steht auf „Built-in Functions“ als id="print") */
export function findEntry(html: string, term: string): string | null {
  const base = term.trim().replace(/\(\)$/, '').replace(/\s+/g, '-');
  if (!base || base.length > 60) return null;
  const re = new RegExp(`<([a-z0-9]+)[^>]*\\sid=["'](?:[\\w.-]*[.:])?${esc(base)}["'][^>]*>`, 'i');
  const m = re.exec(html);
  if (!m) return null;
  // nur dieser Eintrag: bis zum nächsten Eintrag (<dt id=…>) oder zur nächsten Überschrift
  const rest = html.slice(m.index + m[0].length, m.index + 8000);
  const stop = rest.search(/<dt[^>]*\sid=|<h[1-4][\s>]|<section[\s>]/i);
  const text = htmlText(html.slice(m.index, m.index + m[0].length + (stop >= 0 ? stop : rest.length)));
  return text.length >= 20 ? clip(text) : null;
}

/** Lauftext von Hinweisen zur Browser-Unterstützung und Navigation befreien (MDN „Baseline … Widely available“) */
const BOILER = /^(?:baseline\b|widely available|newly available|limited availability|this feature is (?:well established|not baseline)|see full compatibility|report feedback|browser compatibility|deprecated:|experimental:|non-standard:|try it)/i;

/** Anfang einer Seite als Erklärtext (ohne Hinweis-Kästen) */
export function docLead(html: string): string {
  const lines = htmlText(html)
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !BOILER.test(l) && !/since (?:january|february|march|april|may|june|july|august|september|october|november|december) \d{4}/i.test(l));
  return clip(lines.join('\n'));
}

export const TECH_SYSTEM =
  'Du bist HABIBI JARVIS. Der Nutzer lernt Programmieren und ist Anfänger. Erkläre den folgenden englischen Ausschnitt aus der offiziellen Dokumentation ' +
  'auf Deutsch in höchstens 4 einfachen Sätzen: was es ist und wofür man es braucht. Danach EIN kurzes Beispiel als Code in einer eigenen Zeile. ' +
  'Erfinde nichts, was nicht im Ausschnitt steht. Keine Einleitung.';

/** Für das Vorlesen: erster Satz ohne Code-Zeichen */
export function techSpoken(german: string): string {
  const first = german
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]*`/g, ' ')
    .replace(/[*#_]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s/)[0];
  return first && first.length <= 220 ? first : '';
}
