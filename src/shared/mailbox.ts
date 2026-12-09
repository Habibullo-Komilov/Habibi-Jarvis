// 0.76: Postfach-Analyse + Abo-Übersicht (Rezept „Postfach aufräumen“ aus CLAUDE.md) – NUR LESEN.
// Mails nach Absender gruppieren → Gruppen einordnen → Tabelle mit Vorschlag (behalten / abmelden / Papierkorb).
// Rechnungen, Verträge, Behörden, Bank, Versicherung, Arzt, Ausbildung, Business werden NIE zum Löschen vorgeschlagen.
// Jarvis löscht, verschiebt, sendet oder meldet hier nichts ab. Reine Logik (testbar).

export interface MailHead {
  id: string;
  from: string;
  fromAddress: string;
  subject: string;
  date: number;
  unread: boolean;
  /** Gmail-Kategorien/Labels (z. B. CATEGORY_PROMOTIONS) */
  labels: string[];
  /** Kopfzeile List-Unsubscribe (roh) */
  unsubscribe?: string;
}

export type MailGroup =
  | 'werbung'
  | 'benachrichtigung'
  | 'rechnung'
  | 'behoerde'
  | 'ausbildung'
  | 'arbeit'
  | 'privat'
  | 'spam';

export const GROUP_LABEL: Record<MailGroup, string> = {
  werbung: 'Werbung/Newsletter',
  benachrichtigung: 'Benachrichtigungen',
  rechnung: 'Rechnungen/Verträge',
  behoerde: 'Behörde/Bank/Versicherung/Arzt',
  ausbildung: 'Ausbildung/Schule',
  arbeit: 'Arbeit/Business',
  privat: 'Privat',
  spam: 'Spam-Verdacht'
};

/** Diese Gruppen werden nie zum Löschen oder Abmelden vorgeschlagen */
export const PROTECTED: ReadonlySet<MailGroup> = new Set(['rechnung', 'behoerde', 'ausbildung', 'arbeit']);

export type Suggestion = 'behalten' | 'abmelden' | 'papierkorb';

export interface SenderRow {
  address: string;
  name: string;
  domain: string;
  count: number;
  unread: number;
  last: number;
  lastSubject: string;
  group: MailGroup;
  suggestion: Suggestion;
  /** warum dieser Vorschlag (kurz) */
  why: string;
  /** Abmelde-Weg aus der Kopfzeile (nur https oder mailto) */
  unsubUrl?: string;
  unsubMail?: string;
}

const lower = (s: string) => s.toLowerCase();
const domainOf = (addr: string) => lower(addr.split('@')[1] ?? '').trim();

// Wörter in Absender/Domain/Betreff → Gruppe (Reihenfolge = Vorrang; geschützte Gruppen zuerst)
const RULES: { group: MailGroup; re: RegExp }[] = [
  { group: 'behoerde', re: /\b(finanzamt|elster|bundesagentur|arbeitsagentur|jobcenter|krankenkasse|\baok\b|tk\.de|techniker krankenkasse|barmer|dak|ikk|knappschaft|rentenversicherung|stadt\s|landkreis|bürgeramt|buergeramt|polizei|gericht|zoll|bafög|bafoeg|kindergeld|familienkasse|sparkasse|volksbank|raiffeisen|commerzbank|deutsche bank|postbank|\bing\b|ing\.de|dkb|comdirect|n26|paypal|versicherung|allianz|huk|ergo|axa|debeka|signal iduna|arzt|ärzt|praxis|klinik|krankenhaus|apotheke|doctolib|labor|zahnarzt|termin bestätigt)/i },
  { group: 'ausbildung', re: /\b(schule|pflegeschule|berufsfachschule|ausbildung|azubi|praxisanleitung|praxisanleiter|stundenplan|klausur|prüfung|pruefung|zeugnis|moodle|ilias|lernplattform|kurs|unterricht|dozent|lehrer|akademie|bildungszentrum|campus|hochschule|universität|universitaet)/i },
  { group: 'rechnung', re: /\b(rechnung|invoice|beleg|quittung|zahlungseingang|zahlungserinnerung|mahnung|lastschrift|abbuchung|vertrag|kündigung|kuendigung|vertragsbestätigung|tarif|abrechnung|kontoauszug|steuer|stromanbieter|stadtwerke|vodafone|telekom|o2|1&1|congstar|miete|vermieter|hausverwaltung)/i },
  { group: 'arbeit', re: /\b(auftrag|anfrage|geschäft|gewerbe|handelsregister|ihk|steuerberater|lieferant|großhandel|b2b|meeting|besprechung|dienstplan|schichtplan)/i },
  { group: 'spam', re: /(gewinn|gewonnen|lottery|lotterie|bitcoin|krypto|crypto|viagra|casino|erbschaft|inheritance|nigeria|dringende? (zahlung|überweisung)|konto gesperrt|verify your account|bestätigen sie ihr konto)/i },
  { group: 'benachrichtigung', re: /\b(no-?reply|noreply|donotreply|notification|benachrichtigung|alert|security|sicherheit|anmeldung|login|passwort|password|code|bestätigung|versand|sendung|paket|lieferung|dhl|hermes|dpd|gls|ups|amazon|google|microsoft|apple|whatsapp|facebook|instagram|tiktok|linkedin|github|youtube)/i },
  { group: 'werbung', re: /\b(newsletter|angebot der woche|sale|rabatt|gutschein|% ?off|prozent|deal|aktion|exklusiv|jetzt kaufen|neu im shop|marketing|news|info@|mailing|promo)/i }
];

/** Gruppe für einen Absender (alle seine Mails zusammen betrachtet) */
export function classify(name: string, address: string, subjects: string[], labels: string[], hasUnsub: boolean): MailGroup {
  const text = `${name} ${address} ${domainOf(address)} ${subjects.slice(0, 5).join(' ')}`;
  for (const r of RULES) if (r.re.test(text)) {
    // Mit Abmelde-Link UND von Gmail als Werbung einsortiert → Werbung (z. B. Shop-Newsletter mit „Rechnung“ oder „Anfrage“ im Betreff).
    // Behörde/Bank/Versicherung/Arzt bleibt trotzdem geschützt.
    if (r.group !== 'behoerde' && r.group !== 'spam' && hasUnsub && labels.includes('CATEGORY_PROMOTIONS')) return 'werbung';
    return r.group;
  }
  if (labels.includes('SPAM')) return 'spam';
  if (labels.includes('CATEGORY_PROMOTIONS') || hasUnsub) return 'werbung';
  if (labels.includes('CATEGORY_UPDATES') || labels.includes('CATEGORY_SOCIAL')) return 'benachrichtigung';
  return 'privat';
}

/** Abmelde-Weg aus List-Unsubscribe: „<mailto:x@y>, <https://…>“ → https bevorzugt, nur sichere Formen */
export function parseUnsubscribe(raw: string | undefined): { url?: string; mail?: string } {
  if (!raw) return {};
  const parts = [...raw.matchAll(/<([^>]{1,500})>/g)].map((m) => m[1].trim());
  const url = parts.find((p) => /^https:\/\/[^\s"'<>]+$/i.test(p));
  const mail = parts.find((p) => /^mailto:[^\s"'<>]+$/i.test(p))?.replace(/^mailto:/i, '').split('?')[0];
  return { ...(url ? { url } : {}), ...(mail && /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(mail) ? { mail } : {}) };
}

/** Vorschlag für eine Gruppe – geschützte Gruppen bleiben immer „behalten“ */
export function suggest(group: MailGroup, count: number, unread: number, hasUnsub: boolean, last: number, now: number): { suggestion: Suggestion; why: string } {
  if (PROTECTED.has(group)) return { suggestion: 'behalten', why: 'wichtig – wird nie zum Löschen vorgeschlagen' };
  if (group === 'spam') return { suggestion: 'papierkorb', why: 'sieht nach Spam aus – nichts anklicken' };
  if (group === 'werbung') {
    const ignored = count >= 3 && unread / count >= 0.7;
    if (hasUnsub && ignored) return { suggestion: 'abmelden', why: `du liest ${unread} von ${count} nicht` };
    if (hasUnsub && count >= 6) return { suggestion: 'abmelden', why: `${count} Mails in kurzer Zeit` };
    if (now - last > 60 * 86400_000) return { suggestion: 'papierkorb', why: 'alte Werbung' };
    return { suggestion: 'behalten', why: 'liest du offenbar' };
  }
  if (group === 'benachrichtigung' && count >= 10 && unread / count >= 0.8) return { suggestion: 'papierkorb', why: 'viele ungelesene Benachrichtigungen' };
  return { suggestion: 'behalten', why: '' };
}

/** Kopfzeilen → eine Zeile pro Absender, sortiert nach Anzahl */
export function analyzeMailbox(heads: MailHead[], now = Date.now()): SenderRow[] {
  const by = new Map<string, MailHead[]>();
  for (const h of heads) {
    const key = lower(h.fromAddress || h.from).trim();
    if (!key) continue;
    (by.get(key) ?? by.set(key, []).get(key)!).push(h);
  }
  const rows: SenderRow[] = [];
  for (const [address, list] of by) {
    list.sort((a, b) => b.date - a.date);
    const labels = [...new Set(list.flatMap((h) => h.labels))];
    const unsub = parseUnsubscribe(list.find((h) => h.unsubscribe)?.unsubscribe);
    const hasUnsub = !!(unsub.url || unsub.mail);
    const unread = list.filter((h) => h.unread).length;
    const group = classify(list[0].from, address, list.map((h) => h.subject), labels, hasUnsub);
    const s = suggest(group, list.length, unread, hasUnsub, list[0].date, now);
    rows.push({
      address,
      name: list[0].from || address,
      domain: domainOf(address),
      count: list.length,
      unread,
      last: list[0].date,
      lastSubject: list[0].subject,
      group,
      ...s,
      ...(unsub.url ? { unsubUrl: unsub.url } : {}),
      ...(unsub.mail ? { unsubMail: unsub.mail } : {})
    });
  }
  return rows.sort((a, b) => b.count - a.count || b.last - a.last);
}

/** Abos = Absender mit Abmelde-Weg, die nicht geschützt sind */
export function subscriptions(rows: SenderRow[]): SenderRow[] {
  return rows.filter((r) => (r.unsubUrl || r.unsubMail) && !PROTECTED.has(r.group));
}

/** Ehrliche Antwort auf „Lösch die Werbung“ – Jarvis darf das Postfach nur lesen */
export const DELETE_WISH_REPLY =
  'Löschen kann ich Mails nicht – ich darf dein Postfach nur lesen. Ich zeige dir die Werbung im Fenster, mit Abmelde-Links. Löschen kannst du sie in Gmail selbst, oder sag: „Merk dir als Wunsch: Werbung in den Papierkorb“.';

/**
 * Ehrlichkeits-Wächter für Mails: Behauptet eine KI-Antwort, Mails gelöscht, verschoben, archiviert oder abgemeldet zu haben
 * (oder bietet es an), wird ein klarer Hinweis angehängt – Jarvis kann das gar nicht.
 */
export function mailActionGuard(reply: string): string {
  const mailCtx = /\b(mails?|e-?mails?|postfach|posteingang|werbe-?mails?|werbung|newsletter|spam|nachrichten in gmail|gmail)\b/i;
  const action = /\b(gelöscht|lösche|löschen|entfernt|entferne|in den papierkorb|verschoben|verschiebe|archiviert|archiviere|abgemeldet|melde dich ab|melde ich dich|räume? (?:dein|das) postfach auf|aufgeräumt)\b/i;
  if (!mailCtx.test(reply) || !action.test(reply)) return reply;
  if (/kann (?:ich )?(?:keine )?mails? nicht löschen|löschen kann ich (?:mails )?nicht/i.test(reply)) return reply;
  return (
    reply.trimEnd() +
    '\n\n⚠ Richtigstellung: Jarvis kann keine Mails löschen, verschieben oder abmelden – er darf dein Postfach nur lesen. Es wurde nichts verändert. Für eine Übersicht sag: „Räum mein Postfach auf“.'
  );
}

/** Kurze Zusammenfassung zum Vorlesen (ohne Zahlenkolonnen) */
export function mailboxSpoken(rows: SenderRow[], mails: number): string {
  if (!rows.length) return 'In den letzten Wochen habe ich keine Mails gefunden.';
  const abos = subscriptions(rows);
  const unsub = rows.filter((r) => r.suggestion === 'abmelden').length;
  const trash = rows.filter((r) => r.suggestion === 'papierkorb').length;
  const parts = [`Ich habe ${mails} Mails von ${rows.length} Absendern angeschaut.`];
  const aboText = abos.length === 1 ? 'Einer davon ist ein Newsletter oder Abo' : `${abos.length} davon sind Newsletter oder Abos`;
  parts.push(abos.length ? `${aboText}${unsub ? `, bei ${unsub === 1 ? 'einem' : unsub} würde ich mich abmelden` : ''}.` : 'Abos habe ich keine gefunden.');
  if (trash) parts.push(trash === 1 ? 'Ein Absender könnte in den Papierkorb.' : `${trash} Absender könnten in den Papierkorb.`);
  parts.push('Die Tabelle liegt im Fenster. Gelöscht oder abgemeldet habe ich nichts.');
  return parts.join(' ');
}

/** „Räum mein Postfach auf“ · „Analysiere meine Mails“ · „Zeig meine Abos“ · „Welche Newsletter habe ich?“ */
export function parseMailboxCommand(text: string): { view: 'alle' | 'abos'; group?: MailGroup; deleteWish?: boolean } | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    // 0.76.3: Anführungszeichen und angehängtes „noch einmal?“ (z. B. aus einem kopierten Knopf-Text) stören nicht
    .replace(/[„“”"'«»]/g, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+(?:noch\s*(?:ein)?mal|nochmal|bitte|jetzt)[?.!]*$/i, '')
    .replace(/[?.!]+$/, '')
    .trim()
    .toLowerCase();
  // 0.76.3: „Lösch alle Werbung“ · „nur alle Werbungen löschen“ – Löschen kann Jarvis nicht; er zeigt ehrlich die Werbung
  if (
    /\b(?:lösch\w*|losch\w*|entfern\w*|weg(?:machen|werfen)?|papierkorb|aufräumen)\b/.test(t) &&
    /\b(?:werbung\w*|werbe-?mails?|newsletter\w*|spam|reklame|promo\w*)\b/.test(t) &&
    t.length <= 80
  )
    return { view: 'alle', group: /\bspam\b/.test(t) ? 'spam' : 'werbung', deleteWish: true };
  if (/^(?:zeig(?:e)?(?: mir)?|welche|liste)\s+(?:meine\s+|alle\s+)?(?:abos|abonnements|newsletter)(?:\s+habe ich)?$|^welche (?:abos|abonnements|newsletter) habe ich(?: abonniert)?$|^(?:meine\s+)?(?:abo|newsletter)[- ]?übersicht$/.test(t))
    return { view: 'abos' };
  if (/^(?:räum(?:e)?|raeum(?:e)?|analysier(?:e)?|prüf(?:e)?|check(?:e)?|sortier(?:e)?)\s+(?:mal\s+)?(?:bitte\s+)?(?:mein(?:e|en)?\s+)?(?:postfach|posteingang|e-?mails?|mails?|gmail)(?:\s+auf)?(?:\s+bitte)?$|^(?:postfach|posteingang)[- ]?(?:analyse|aufräumen|übersicht)$/.test(t))
    return { view: 'alle' };
  return null;
}
