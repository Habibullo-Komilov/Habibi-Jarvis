// 0.72: Offline-Lexikon – Wikipedia-Pakete (Kiwix, ZIM) ohne Internet nachschlagen.
// Reine Logik (testbar): Befehle erkennen, Titel finden, Artikel-HTML in lesbaren Text verwandeln, Kurzfassung zum Vorlesen.

export interface WikiSection {
  heading: string;
  text: string;
}

export interface WikiHit {
  title: string;
  /** z. B. „Wikipedia Medizin (Okt. 2026)“ */
  source: string;
  sections: WikiSection[];
  /** erster Absatz (Anzeige / Hintergrund für die Offline-KI) */
  summary: string;
  /** ein, zwei Sätze zum Vorlesen – ohne Klammern */
  spoken: string;
  /** ähnliche Titel („Meintest du …“) */
  suggestions: string[];
  /** Abschnitt, auf den eine Weiterleitung zeigt (z. B. „Dekubitusprophylaxe“ → Dekubitus, Abschnitt „Vorbeugung“) */
  section?: string;
}

const PREFIX = /^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i;
const tidy = (s: string) =>
  s
    .replace(/[„“"'»«]/g, '')
    .replace(/[?.!,;:]+$/g, '')
    .replace(/^(?:bitte|mal)\s+/i, '')
    .replace(/^(?:den|die|das|der|dem|des|ein|eine|einen|einem|einer)\s+/i, '')
    .replace(/\s+(?:bitte|mal)$/i, '')
    .trim();

/** „Schlag Dekubitus nach“ · „Schlag nach: Dekubitus“ · „Lexikon Dekubitus“ · „Offline-Lexikon“ (leer = nur Fenster öffnen) */
export function parseWikiCommand(text: string): { term: string } | null {
  const t = text.replace(PREFIX, '').trim();
  if (/^(?:öffne\s+)?(?:das\s+)?(?:offline[- ]?|medizin[- ]?)?lexikon(?:\s+öffnen)?[.!]*$/i.test(t)) return { term: '' };
  const pats = [
    /^(?:bitte\s+)?schlag(?:e)?\s+nach[:,]?\s*(?:bei|zu|über|unter|im\s+lexikon)?\s*(.+)$/i,
    /^(?:bitte\s+)?schlag(?:e)?\s+(?:mal\s+)?(?:bitte\s+)?(.+?)\s+(?:im\s+(?:offline-?)?lexikon\s+)?nach[.!?]*$/i,
    /^(?:offline[- ]?|medizin[- ]?)?lexikon[:,]?\s+(.+)$/i,
    /^nachschlagen[:,]?\s+(.+)$/i,
    /^was\s+(?:steht|sagt)\s+(?:im|das)\s+(?:offline-?|medizin-?)?lexikon\s+(?:über|zu)\s+(.+)$/i,
    /^such(?:e)?\s+(?:im\s+(?:offline-?|medizin-?)?lexikon)\s+(?:nach\s+)?(.+)$/i
  ];
  for (const p of pats) {
    const m = t.match(p);
    if (m) {
      const term = tidy(m[1]);
      if (term && term.length <= 80) return { term };
    }
  }
  return null;
}

/** „Was ist Dekubitus?“ · „Was bedeutet Anamnese“ → Begriff (nur für die Offline-KI als Hintergrund) */
export function definitionTerm(text: string): string | null {
  const t = text.replace(PREFIX, '').trim();
  const m = t.match(/^(?:was\s+(?:ist|sind|bedeutet|heißt|heisst)|was\s+versteht\s+man\s+unter|erklär(?:e)?(?:\s+mir)?(?:\s+mal)?(?:\s+bitte)?(?:\s+was)?)\s+(.+?)[?.!]*$/i);
  if (!m) return null;
  const term = tidy(m[1]).replace(/\s+(?:ist|sind|bedeutet)$/i, '');
  if (!term || term.length > 60 || term.split(/\s+/).length > 4) return null;
  if (/\b(?:uhr|heute|morgen|wetter|los|das|dein|mein|du|ich)\b/i.test(term)) return null;
  return term;
}

/** Vergleichsschlüssel: klein, ß→ss, Satzzeichen weg */
export function titleKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .replace(/[_\-–/(),.:;'"„“]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Bester Titel aus der Liste: genau → ohne Endung → Anfang → Wort im Titel (kürzester gewinnt) */
export function pickTitle(keys: string[], query: string): { index: number; suggestions: number[] } | null {
  const q = titleKey(query);
  if (!q) return null;
  const exact = new Map<string, number>();
  keys.forEach((k, i) => {
    if (!exact.has(k)) exact.set(k, i);
  });
  const variants = [q, ...['en', 'n', 'e', 's', 'er', 'es'].filter((e) => q.endsWith(e) && q.length - e.length >= 4).map((e) => q.slice(0, -e.length))];
  for (const v of variants) {
    const i = exact.get(v);
    if (i !== undefined) return { index: i, suggestions: near(keys, q, i) };
  }
  const byLen = (a: number, b: number) => keys[a].length - keys[b].length;
  const starts: number[] = [];
  const words: number[] = [];
  const wordRe = new RegExp(`(^|\\s)${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`);
  keys.forEach((k, i) => {
    if (k.startsWith(q)) starts.push(i);
    else if (q.length >= 4 && wordRe.test(k)) words.push(i);
  });
  const pool = (starts.length ? starts : words).sort(byLen);
  if (!pool.length) return null;
  return { index: pool[0], suggestions: pool.slice(1, 6) };
}

function near(keys: string[], q: string, skip: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < keys.length && out.length < 5; i++) if (i !== skip && keys[i].length > q.length && keys[i].startsWith(q)) out.push(i);
  return out;
}

const SKIP_SECTIONS = /^(?:literatur|weblinks|einzelnachweise|siehe auch|quellen|anmerkungen|weiterführende literatur|referenzen|filme|normdaten)$/i;

function decode(s: string): string {
  return s
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Artikel-HTML (Kiwix) → Abschnitte mit reinem Text. Tabellen/Infoboxen, Fußnoten, Skripte fallen weg. */
export function htmlToSections(html: string, title = ''): WikiSection[] {
  let h = html.replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, '').replace(/<sup[\s\S]*?<\/sup>/gi, '');
  // Tabellen (Infoboxen) von innen nach außen entfernen
  for (let n = 0; n < 20 && /<table/i.test(h); n++) h = h.replace(/<table(?:(?!<table)[\s\S])*?<\/table>/gi, '');
  h = h
    .replace(/<div[^>]*class="[^"]*(?:navbox|reflist|references|thumb|hatnote|metadata)[^"]*"[\s\S]*?<\/div>/gi, '')
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, _l, x) => `\n\u0001${x.replace(/<[^>]+>/g, '')}\u0002\n`)
    .replace(/<li[^>]*>/gi, '\n• ')
    .replace(/<\/(p|div|ul|ol|dd|dt|blockquote)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  h = decode(h).replace(/\{\{\{[^}]*\}\}\}/g, '');
  const sections: WikiSection[] = [];
  let cur: WikiSection = { heading: '', text: '' };
  const push = () => {
    const text = cur.text
      .split('\n')
      .map((l) => l.replace(/[ \t]+/g, ' ').trim())
      .filter((l) => l && l !== '•')
      .join('\n')
      .replace(/\n{2,}/g, '\n');
    if (text && !SKIP_SECTIONS.test(cur.heading)) sections.push({ heading: cur.heading, text });
  };
  for (const part of h.split(/(\u0001[^\u0002]*\u0002)/)) {
    if (part.startsWith('\u0001')) {
      const head = part.slice(1, -1).replace(/\s+/g, ' ').replace(/\[\s*Bearbeiten[^\]]*\]/gi, '').trim();
      if (title && titleKey(head) === titleKey(title) && !sections.length && !cur.text.trim()) continue;
      push();
      cur = { heading: head, text: '' };
    } else cur.text += part;
  }
  push();
  return sections;
}

const ABBR = /\b(?:z|d|u|o|s|bzw|ca|lat|griech|engl|vgl|evtl|ggf|inkl|bzgl|sog|usw|etc|Dr|Prof|Nr|St|Jh|Abk|v|n|Chr|med|bspw|zB)\.$/i;

/** Text in Sätze teilen (Abkürzungen wie „z. B.“ bleiben ganz) */
export function sentences(text: string): string[] {
  const out: string[] = [];
  let buf = '';
  for (const piece of text.replace(/\s+/g, ' ').split(/(?<=[.!?])\s+/)) {
    buf = buf ? `${buf} ${piece}` : piece;
    if (!ABBR.test(buf) && !/(?:^|[\s(])\p{L}\.$/u.test(buf) && /[.!?]$/.test(buf)) {
      out.push(buf.trim());
      buf = '';
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/** erster echter Absatz (kein Listenpunkt, nicht zu kurz) */
export function leadParagraph(sections: WikiSection[]): string {
  for (const s of sections) {
    for (const line of s.text.split('\n')) if (!line.startsWith('•') && line.length >= 60) return line;
  }
  return sections[0]?.text.split('\n')[0] ?? '';
}

/** Index des Abschnitts zu einem Sprungziel (Überschrift), sonst -1 */
export function sectionIndex(sections: WikiSection[], anchor: string | undefined): number {
  if (!anchor) return -1;
  const k = titleKey(anchor);
  return sections.findIndex((s) => s.heading && titleKey(s.heading) === k);
}

/** Zum Vorlesen: höchstens zwei Sätze, ohne Klammern, Lautschrift und Fußnoten */
export function spokenSummary(lead: string, max = 320): string {
  const clean = lead
    .replace(/^•\s*/, '')
    .replace(/\s*\([^()]*\)/g, '')
    .replace(/\s*\([^()]*\)/g, '')
    .replace(/\s*\[[^\]]*\]/g, '')
    .replace(/\s+([,.])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  const s = sentences(clean);
  let out = s[0] ?? clean;
  // zweiter Satz nur, wenn der erste kurz ist – sonst wird es zum Vortrag
  if (s[1] && out.length < 120 && out.length + s[1].length < max) out += ' ' + s[1];
  return out.length > max ? out.slice(0, out.lastIndexOf(' ', max)) + ' …' : out;
}

/** Hintergrund für die Offline-KI (begrenzt, damit das kleine Modell schnell bleibt) */
export function wikiForPrompt(hit: WikiHit, max = 1500): string {
  const body = hit.sections
    .map((s) => (s.heading ? `${s.heading}: ` : '') + s.text.replace(/\n/g, ' '))
    .join('\n')
    .slice(0, max);
  return `Aus dem Offline-Lexikon (${hit.source}), Artikel „${hit.title}“ – nur das verwenden, nichts dazuerfinden, Dosierungen nie als Anweisung:\n${body}`;
}

/** Name des Pakets aus dem Dateinamen: wikipedia_de_medicine_nopic_2026-10.zim → „Wikipedia Medizin (Okt. 2026)“ */
export function sourceLabel(file: string): string {
  const base = file.replace(/^.*[\\/]/, '').replace(/\.zim$/i, '');
  const m = base.match(/^(wikipedia|wiktionary|wikibooks|wikivoyage)_([a-z]{2})_(.+?)_(?:(?:nopic|maxi|mini)_)?(\d{4})-(\d{2})$/i);
  const MON = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
  const TOPIC: Record<string, string> = { medicine: 'Medizin', top: 'Top-Artikel', all: 'komplett' };
  if (!m) return base;
  const name = m[1][0].toUpperCase() + m[1].slice(1).toLowerCase();
  const topic = m[3].replace(/_(?:nopic|maxi|mini)$/i, '');
  return `${name} ${TOPIC[topic] ?? topic} (${MON[Number(m[5]) - 1] ?? m[5]} ${m[4]})`;
}

export const WIKI_HINT = 'Nur zum Lernen – kein Ersatz für Lehrbuch, Praxisanleitung oder Arztanordnung. Dosierungen nie aus dem Lexikon übernehmen.';
