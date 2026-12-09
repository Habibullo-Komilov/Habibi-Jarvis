// Dokumente per Sprache suchen – über die Windows-Suche (schon auf dem Laptop, nichts zu installieren).
// Hier nur: Sprachbefehl verstehen und die Suchanfrage SICHER zusammenbauen (nur erlaubte Zeichen).

export interface DocQuery {
  terms: string[];
  exts: string[];
  /** nur Dateien, die seit diesem Zeitpunkt geändert wurden */
  since?: number;
  until?: number;
}

export interface DocHit {
  id: string;
  name: string;
  folder: string;
  modified: number;
  ext: string;
}

export const DOC_EXTS = ['.pdf', '.docx', '.doc', '.odt', '.rtf', '.txt', '.xlsx', '.xls', '.ods', '.csv', '.pptx', '.jpg', '.jpeg', '.png', '.heic', '.webp', '.msg', '.eml'];

const TYPE_WORDS: [RegExp, string[]][] = [
  [/\bpdfs?\b/i, ['.pdf']],
  [/\b(word(-?dokument)?s?|docx?)\b/i, ['.docx', '.doc', '.odt', '.rtf']],
  [/\b(excel(-?tabelle)?s?|tabellen?|xlsx?)\b/i, ['.xlsx', '.xls', '.ods', '.csv']],
  [/\b(fotos?|bilder?|scans?|screenshots?|jpe?gs?|pngs?)\b/i, ['.jpg', '.jpeg', '.png', '.heic', '.webp']],
  [/\b(präsentation(en)?|powerpoint|folien)\b/i, ['.pptx']],
  [/\b(textdatei(en)?|notiz(en)?)\b/i, ['.txt', '.docx']]
];

const STOP = new Set(
  (
    'such suche suchen sucht durchsuch durchsuche finde finden find zeig zeige zeigen öffne öffnen mir mich mein meine meinen meinem meiner ' +
    'die der das den dem des ein eine einen einem einer nach von vom im in an am auf zu zum zur aus mit für und oder bitte jarvis hey mal noch ' +
    'wo ist sind hab habe hast ich du gespeichert abgelegt liegt liegen irgendwo gerade datei dateien dokument dokumente unterlagen ordner ' +
    'laptop computer pc rechner festplatte letzte letzten letzter letztes vergangene vergangenen woche wochen monat monaten jahr jahres jahren ' +
    'heute gestern diese dieses diesem diesen neueste neuesten aktuelle aktuellen alle alten alte pdf pdfs word excel foto fotos bild bilder scan scans tabelle tabellen ' +
    'präsentation präsentationen powerpoint folien notiz notizen textdatei textdateien seit vor über ' +
    // P4: weitere Füllwörter (u. a. „in meinen Dokumenten“ – „Dokumenten“ fehlte und wurde mitgesucht)
    'dokumenten dokuments ordnern unterlage durchsuchen nachsehen schau schaue schauen gib bring kannst könntest würdest bitte irgendwas etwas ' +
    'rein drin darin dort hier welche welcher welches gibt es da sowie auch einmal schnell sofort'
  ).split(' ')
);
/** Füllwort – auch mit typischen Endungen (Dokument-en, Datei-en, Ordner-n …) */
export function isStopWord(w: string) {
  const l = w.toLowerCase();
  return STOP.has(l) || STOP.has(l.replace(/(en|n|s|e)$/, '')) || STOP.has(l + 'e');
}

const TRIGGER =
  /^(?:(?:hey\s+)?jarvis[,!]?\s*)?(?:such\w*|find\w*|zeig\w*(?: mir)?|wo (?:ist|sind|liegt|liegen|hab ich|habe ich))\b.*?(?<!\p{L})\p{L}*(?:datei|überweisung|dokument|unterlagen|pdf|word|excel|foto|bild|scan|vertrag|verträge|rechnung|bescheid|brief|lebenslauf|zeugnis|bewerbung|kontoauszug|abrechnung|steuer|versicherung|attest|bescheinigung|ausweis|formular|antrag|präsentation|tabelle|notiz)\p{L}*/iu;

/** Sicher für die Suchanfrage: nur Buchstaben, Ziffern, Bindestrich, Punkt, Unterstrich */
export function safeTerm(t: string) {
  return t.replace(/[^\p{L}\p{N}\-_.]/gu, '').slice(0, 40);
}

export function parseDocSearch(input: string, now = Date.now()): DocQuery | null {
  let t = input.trim().replace(/[?!.]+$/, '');
  // P4: „Kannst du (bitte) meine Rechnung suchen?“ → „such meine Rechnung“
  const ask = t.match(/^(?:(?:hey\s+)?jarvis[,!]?\s*)?(?:kannst|könntest|würdest) du (?:mir )?(?:bitte )?(.+?) (suchen|finden|zeigen|raussuchen|heraussuchen)$/i);
  if (ask) t = `such ${ask[1]}`;
  if (!TRIGGER.test(t)) return null;
  // nicht für Mails, Pakete, Listen, Fristen (das machen andere Funktionen)
  if (/\b(mail|e-mail|postfach|posteingang|paket|sendung|einkaufsliste|aufgabenliste|fristen? in)\b/i.test(t)) return null;
  const exts = [...new Set(TYPE_WORDS.filter(([re]) => re.test(t)).flatMap(([, e]) => e))];
  let since: number | undefined;
  let until: number | undefined;
  const day = 86_400_000;
  const d0 = new Date(now);
  d0.setHours(0, 0, 0, 0);
  if (/\bheute\b/i.test(t)) since = d0.getTime();
  else if (/\bgestern\b/i.test(t)) (since = d0.getTime() - day), (until = d0.getTime());
  else if (/\b(letzte[nr]?|vergangene[nr]?|diese[rn]?) woche\b/i.test(t)) since = now - 7 * day;
  else if (/\b(letzte[nr]?|vergangene[nr]?|diese[nr]?) monat\b/i.test(t)) since = now - 31 * day;
  else if (/\b(dieses|diesem) jahr\b/i.test(t)) since = new Date(d0.getFullYear(), 0, 1).getTime();
  const year = t.match(/\b(?:aus|von|vom|im|jahr)\s+(20\d{2}|19\d{2})\b/i);
  if (year) (since = new Date(+year[1], 0, 1).getTime()), (until = new Date(+year[1] + 1, 0, 1).getTime());
  const terms = t
    .replace(/^(?:(?:hey\s+)?jarvis[,!]?\s*)/i, '')
    .split(/[\s,;:„“"'()]+/)
    .map((w) => w.replace(/^-+|-+$/g, ''))
    // Füllwörter weg – auch zusammengesetzte wie „Excel-Tabelle“, wenn alle Teile Füllwörter sind
    .filter((w) => w && !w.split('-').every((p) => isStopWord(p)) && !/^(20|19)\d{2}$/.test(w))
    .map(safeTerm)
    .filter((w) => w.length >= 2)
    .slice(0, 4);
  if (!terms.length && !exts.length) return null;
  return { terms, exts, since, until };
}

const isoDate = (t: number) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Windows-Search-SQL. Nur im eigenen Benutzerordner, ohne AppData/Temp; Suchwörter sind vorher auf
 * sichere Zeichen beschränkt (safeTerm) – keine Anführungszeichen, keine Klammern, kein Einschleusen möglich.
 */
export function buildSearchSql(q: DocQuery, userDir: string, top = 12): string {
  const scope = 'file:' + userDir.replace(/\\/g, '/');
  const exts = (q.exts.length ? q.exts : DOC_EXTS).filter((e) => /^\.[a-z0-9]{1,5}$/.test(e));
  const where = [
    `SCOPE='${scope.replace(/'/g, "''")}'`,
    `NOT System.ItemUrl LIKE '%/AppData/%'`,
    `NOT System.FileName LIKE '~$%'`, // Office-Sperrdateien
    // (die Windows-Suche kennt kein „IN (…)“ – deshalb einzelne ODER-Bedingungen)
    `(${exts.map((e) => `System.FileExtension = '${e}'`).join(' OR ')})`,
    ...q.terms.map((w) => safeTerm(w)).filter(Boolean).map((w) => `(System.FileName LIKE '%${w}%' OR CONTAINS(*, '"${w}*"'))`),
    ...(q.since ? [`System.DateModified >= '${isoDate(q.since)}'`] : []),
    ...(q.until ? [`System.DateModified < '${isoDate(q.until)}'`] : [])
  ];
  return `SELECT TOP ${Math.max(1, Math.min(20, top))} System.ItemUrl, System.ItemName, System.DateModified, System.FileExtension FROM SYSTEMINDEX WHERE ${where.join(' AND ')} ORDER BY System.Search.Rank DESC, System.DateModified DESC`;
}

/** „file:C:/Users/…/x.pdf“ → „C:\Users\…\x.pdf“ */
export function urlToPath(url: string) {
  const p = decodeURIComponent(url.replace(/^file:(\/\/\/?)?/i, ''));
  return p.replace(/\//g, '\\');
}

export function docsSpoken(q: DocQuery, hits: DocHit[]) {
  const what = q.terms.length ? `„${q.terms.join(' ')}“` : 'diesen Dateien';
  if (!hits.length) return `Zu ${what} habe ich auf deinem Laptop nichts gefunden. Versuch ein anderes Stichwort – oder die Datei liegt in einem Ordner, den Windows nicht durchsucht.`;
  const fmt = (t: number) => new Date(t).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' });
  return [
    `Zu ${what} habe ich ${hits.length === 1 ? 'eine Datei' : `${hits.length} Dateien`} gefunden:`,
    ...hits.slice(0, 5).map((h, i) => `${i + 1}. ${h.name} – ${fmt(h.modified)}, Ordner ${h.folder}`),
    'Links unter „SUCHERGEBNISSE“ kannst du sie öffnen oder dir erklären lassen.'
  ].join('\n');
}
