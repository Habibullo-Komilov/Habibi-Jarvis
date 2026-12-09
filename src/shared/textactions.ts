// Teil B – Texte schreiben, als Word-Datei speichern, in Programme einfügen, markierten Text bearbeiten.
// Reine Logik (Befehle erkennen, Textblöcke finden, Sperrliste) – gut testbar, ohne Windows-Zugriff.

const LEAD = /^(?:(?:hey\s+)?jarvis[,!:]?\s*)?(?:(?:kannst|könntest|würdest)\s+du\s+)?(?:bitte\s+|mal\s+)*/i;

const TEXT_NOUNS =
  String.raw`brief|text|einladung|nachricht|bewerbung|kündigung|entschuldigung|gedicht|glückwunsch\p{L}*|geburtstagsgruß|gruß\p{L}*|beschwerde|anschreiben|antrag|widerspruch|absage|zusage|rede|notiz|beitrag|post|kommentar|zusammenfassung|lebenslauf|anfrage|mitteilung|danksagung|rezept|liste|aufsatz|artikel|beschreibung|vorlage`;
const WRITE_FRONT = new RegExp(
  String.raw`^(?:schreib\p{L}*|verfass\p{L}*|formulier\p{L}*|entwirf|entwerfe?n?|erstell\p{L}*)\s+(?:mir\s+|uns\s+|bitte\s+)*(?:einen?|eine[nm]?|ein\s+kurze[ns]?|den|die|das)\s+(?:\p{L}+\s+){0,2}?(?:${TEXT_NOUNS})\b`,
  'iu'
);
// „Kannst du mir einen Widerspruch schreiben?“ – Verb am Ende
const WRITE_BACK = new RegExp(String.raw`^(?:mir\s+|uns\s+|bitte\s+)*(?:einen?|eine[nm]?|ein\s+kurze[ns]?)\s+(?:\p{L}+\s+){0,2}?(?:${TEXT_NOUNS})\b.*\b(?:schreiben|verfassen|formulieren|entwerfen)\b`, 'iu');

/** „Schreib mir einen Brief an …“, „Kannst du mir eine Einladung schreiben?“ → Jarvis liefert den fertigen Text als Textkarte */
export function isWriteRequest(input: string) {
  const t = input.trim().replace(LEAD, '');
  if (/\b(e-?mail|mail)\b/i.test(t)) return false; // E-Mails haben ihr eigenes Diktat mit Senden-Karte
  return WRITE_FRONT.test(t) || WRITE_BACK.test(t);
}

export function writeInstructions() {
  return [
    'SCHREIBAUFTRAG: Der Benutzer möchte einen fertigen Text. Schreibe davor höchstens EINEN kurzen Satz,',
    'dann den vollständigen Text in genau einem Block, der mit ```jarvis-text beginnt und mit ``` endet.',
    'Im Block nur der Text selbst (kein Markdown wie ** oder #), Absätze mit Leerzeilen. Unbekanntes als [Platzhalter in eckigen Klammern].',
    'Nach dem Block nichts mehr. Der Benutzer kann den Text danach kopieren, als Word-Datei speichern oder in ein Programm einfügen lassen.'
  ].join('\n');
}

/** Textblöcke ```jarvis-text … ``` aus einer Antwort holen */
export function extractTextBlocks(content: string): { clean: string; texts: string[] } {
  const texts: string[] = [];
  const clean = content
    .replace(/```\s*jarvis-text[^\n]*\n([\s\S]*?)```/gi, (_m, body: string) => {
      const t = body.replace(/\s+$/, '');
      if (t.trim()) texts.push(t);
      return '';
    })
    .trim();
  return { clean, texts };
}

/** Text für „Schreib das in Word“: der letzte Textblock – sonst die ganze letzte Antwort ohne Markdown */
export function lastWrittenText(content: string) {
  const { clean, texts } = extractTextBlocks(content);
  if (texts.length) return texts[texts.length - 1];
  return plainText(clean.replace(/```[\s\S]*?```/g, ''));
}

/** Markdown grob entfernen (für Word/Einfügen) */
export function plainText(md: string) {
  return md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|[^*])\*(?!\s)(.+?)\*/g, '$1$2')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** „Schreib das in Word“, „Füg den Text in den Editor ein“, „füg das hier ein“ → { app } (app null = zuletzt benutztes Fenster) */
export function parseInsertCommand(input: string): { app: string | null } | null {
  const t = input.trim().replace(/[?!.]+$/, '').replace(LEAD, '');
  const m =
    t.match(/^(?:schreib\w*|füg\w*|kopier\w*|setz\w*|trag\w*|pack\w*)\s+(?:mir\s+)?(?:das|den\s+text|diesen\s+text|ihn|es|den\s+brief|die\s+antwort)\s+(?:bitte\s+)?(?:in|ins|nach)\s+(?:das\s+|den\s+|die\s+)?(.+?)(?:\s+(?:ein|rein|hinein))?$/i) ??
    t.match(/^(?:füg\w*|schreib\w*)\s+(?:das|den\s+text|ihn|es)\s+(?:hier\s+|dort\s+|da\s+)?(?:ein|rein|hinein)$/i);
  if (!m) return null;
  const app = (m[1] ?? '')
    .replace(/\s+(?:ein|rein|hinein|bitte)$/i, '')
    .replace(/^(?:programm|app|fenster)\s+/i, '')
    .replace(/\s+(?:programm|app|fenster|dokument)$/i, '')
    .trim();
  if (!app || /^(hier|dort|da|fenster|programm|app|das fenster|das programm|aktuelle fenster|offene fenster)$/i.test(app)) return { app: null };
  if (/\b(liste|einkaufsliste|aufgabenliste|kalender|erinnerung)\b/i.test(app)) return null; // macht Jarvis selbst
  return { app };
}

export type EditOp = 'verbessern' | 'korrigieren' | 'kürzen' | 'höflicher' | 'formeller' | 'einfacher' | 'übersetzen';
const LANGS: [RegExp, string][] = [
  [/englisch/i, 'Englisch'],
  [/deutsch/i, 'Deutsch'],
  [/russisch/i, 'Russisch'],
  [/persisch|farsi/i, 'Persisch'],
  [/tadschikisch/i, 'Tadschikisch'],
  [/französisch/i, 'Französisch'],
  [/spanisch/i, 'Spanisch'],
  [/türkisch/i, 'Türkisch'],
  [/arabisch/i, 'Arabisch'],
  [/italienisch/i, 'Italienisch'],
  [/ukrainisch/i, 'Ukrainisch']
];

/** „Verbessere den markierten Text“, „übersetze das Markierte ins Englische“, „mach den markierten Text kürzer“ */
export function parseEditSelection(input: string): { op: EditOp; lang?: string } | null {
  const t = input.trim().replace(/[?!.]+$/, '').replace(LEAD, '');
  if (!/\b(markiert\w*|ausgewählt\w*|auswahl|markierung)\b/i.test(t)) return null;
  if (/übersetz/i.test(t)) {
    const lang = LANGS.find(([re]) => re.test(t))?.[1] ?? 'Englisch';
    return { op: 'übersetzen', lang };
  }
  if (/kürz|kürzer|kurz fass|zusammenfass/i.test(t)) return { op: 'kürzen' };
  if (/höflich|freundlich/i.test(t)) return { op: 'höflicher' };
  if (/formell|förmlich|offiziell|professionell/i.test(t)) return { op: 'formeller' };
  if (/einfach|verständlich|leicht/i.test(t)) return { op: 'einfacher' };
  if (/korrigier|rechtschreib|fehler/i.test(t)) return { op: 'korrigieren' };
  if (/verbesser|besser|überarbeit|optimier|schöner/i.test(t)) return { op: 'verbessern' };
  return null;
}

export function editInstruction(op: EditOp, lang?: string) {
  const task: Record<EditOp, string> = {
    verbessern: 'Verbessere Rechtschreibung, Grammatik und Stil. Bedeutung und Sprache bleiben gleich.',
    korrigieren: 'Korrigiere nur Rechtschreib-, Grammatik- und Zeichensetzungsfehler. Sonst nichts ändern.',
    kürzen: 'Kürze den Text auf etwa die Hälfte. Das Wichtige bleibt erhalten.',
    höflicher: 'Formuliere den Text höflicher und freundlicher. Inhalt bleibt gleich.',
    formeller: 'Formuliere den Text formell und professionell (z. B. für Behörden oder Firmen). Inhalt bleibt gleich.',
    einfacher: 'Formuliere den Text in einfacher Sprache: kurze Sätze, keine Fachwörter. Inhalt bleibt gleich.',
    übersetzen: `Übersetze den Text ins ${lang ?? 'Englische'}. Ton und Absätze bleiben gleich.`
  };
  return [
    'Du bearbeitest einen Text, den der Benutzer in einem anderen Programm markiert hat.',
    `Aufgabe: ${task[op]}`,
    'Gib NUR den bearbeiteten Text aus – ohne Einleitung, ohne Erklärung, ohne Anführungszeichen, ohne Markdown. Absätze beibehalten.'
  ].join('\n');
}

export const EDIT_LABEL: Record<EditOp, string> = {
  verbessern: 'verbessert',
  korrigieren: 'korrigiert',
  kürzen: 'gekürzt',
  höflicher: 'höflicher formuliert',
  formeller: 'formeller formuliert',
  einfacher: 'in einfacher Sprache',
  übersetzen: 'übersetzt'
};

/** Fenster, in die Jarvis nie schreibt und aus denen er nie kopiert */
export const BLOCKED_WINDOW =
  /passwort|kennwort|password|anmeld|login|log in|sign in|einloggen|\bpin\b|\btan\b|bank|überweisung|zahlung|payment|kreditkarte|paypal|wallet|2fa|bestätigungscode|verification/i;
export const isBlockedWindow = (title: string) => BLOCKED_WINDOW.test(title);

/** Dateiname aus der ersten Zeile: „Brief-an-die-Krankenkasse-2026-11-25-0915.docx“ */
export function docxFileName(text: string, now = new Date()) {
  const first =
    text
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.length > 2) ?? 'Text';
  const base =
    first
      .replace(/[^\p{L}\p{N} ]+/gu, ' ')
      .trim()
      .split(/\s+/)
      .slice(0, 6)
      .join('-')
      .slice(0, 40) || 'Text';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${base}-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}.docx`;
}

/** Das Fenster eines Programms finden (Prozessname oder Fenstertitel) */
const PROC: Record<string, string[]> = {
  word: ['winword'],
  excel: ['excel'],
  powerpoint: ['powerpnt'],
  outlook: ['outlook', 'olk'],
  editor: ['notepad'],
  notepad: ['notepad'],
  'google chrome': ['chrome'],
  chrome: ['chrome'],
  edge: ['msedge'],
  'microsoft edge': ['msedge'],
  opera: ['opera'],
  telegram: ['telegram'],
  'telegram desktop': ['telegram'],
  onenote: ['onenote'],
  notion: ['notion'],
  discord: ['discord'],
  'visual studio code': ['code']
};
export interface WinInfo {
  hwnd: number;
  title: string;
  proc: string;
}
export function matchWindow(app: string, windows: WinInfo[]): WinInfo | null {
  const a = app.toLowerCase().replace(/^microsoft\s+/, '').trim();
  const procs = PROC[a] ?? [a.replace(/\s+/g, '')];
  return (
    windows.find((w) => procs.includes(w.proc.toLowerCase())) ??
    windows.find((w) => w.title.toLowerCase().endsWith(' - ' + a) || w.title.toLowerCase().endsWith(' – ' + a)) ??
    null
  );
}
/** Word-Fenster mit offenem Dokument (nicht der Startbildschirm „Word“) */
export const isWordDocumentWindow = (w: WinInfo) => w.proc.toLowerCase() === 'winword' && /\s[-–]\s*word$/i.test(w.title);
