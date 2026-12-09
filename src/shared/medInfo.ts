// 0.77: Medikament nachschlagen (Lernmodus) – Lexikon-Artikel zum Wirkstoff OHNE Dosierungen + offizielle Datenbank des BfArM.
// Jarvis nennt nie Dosierungen als Anweisung. Reine Logik (testbar).
import { hasDosing } from './learn';
import type { WikiHit } from './offlineWiki';

/** Öffentliche Arzneimittel-Suche des BfArM (PharmNet.Bund) – kostenlos, ohne Anmeldung (geprüft 05.12.2026) */
export const BFARM_URL = 'https://www.pharmnet-bund.de/PharmNet/DE/Oeffentlichkeit/Arzneimittel-Informationssystem/_node.html';

/** „Beipackzettel Ibuprofen“ · „Packungsbeilage von Pantoprazol“ · „Was ist das Medikament Metamizol?“ · „Medikament Ramipril nachschlagen“ */
export function parseMedCommand(text: string): { name: string } | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .replace(/[?.!]+$/, '')
    .trim();
  const pats = [
    /^(?:zeig(?:e)?\s+(?:mir\s+)?(?:den\s+|die\s+)?)?(?:beipackzettel|packungsbeilage|gebrauchsinformation)\s+(?:zu[mr]?\s+|von\s+|für\s+|über\s+)?(.+)$/i,
    /^was\s+ist\s+das\s+(?:medikament|arzneimittel)\s+(.+)$/i,
    /^(?:medikament|arzneimittel|wirkstoff)\s+(.+?)\s+nachschlagen$/i,
    /^(?:infos?|informationen)\s+(?:zu[mr]?|über)\s+(?:dem\s+)?(?:medikament|arzneimittel|wirkstoff)\s+(.+)$/i,
    /^(?:schlag(?:e)?\s+)?(?:das\s+)?(?:medikament|arzneimittel|wirkstoff)\s+(.+?)(?:\s+nach)?$/i
  ];
  for (const p of pats) {
    const m = t.match(p);
    if (m) {
      const name = m[1].replace(/^(?:dem|den|der|die|das)\s+/i, '').trim();
      if (name.length >= 3 && name.length <= 60 && !/\s{2,}/.test(name)) return { name };
    }
  }
  return null;
}

const DOSE_HEADINGS = /^(dosierung|dosis|anwendung und dosierung|überdosierung|darreichungsformen und dosierung)/i;

/** Lexikon-Artikel ohne Dosierungs-Abschnitte und ohne Zeilen mit Mengenangaben */
export function withoutDosing<T extends Pick<WikiHit, 'sections' | 'summary' | 'spoken'>>(hit: T): T {
  const sections = hit.sections
    .filter((s) => !DOSE_HEADINGS.test(s.heading))
    .map((s) => ({ ...s, text: s.text.split('\n').filter((l) => !hasDosing(l)).join('\n') }))
    .filter((s) => s.text.trim());
  const clean = (x: string) => (hasDosing(x) ? '' : x);
  return { ...hit, sections, summary: clean(hit.summary), spoken: clean(hit.spoken) };
}

export const MED_HINT = 'Lernwissen ohne Dosierungen. Im Dienst gilt die ärztliche Anordnung und euer Standard; maßgeblich ist der offizielle Beipackzettel.';

/** Antwort zum Vorlesen */
export function medReply(name: string, found: boolean, spoken: string): string {
  const lex = found
    ? `${spoken ? spoken + ' ' : ''}Den Lexikon-Artikel ohne Dosierungen habe ich dir ins Fenster gelegt.`
    : `Zu ${name} habe ich im Offline-Lexikon nichts gefunden.`;
  return `${lex} Den offiziellen Beipackzettel findest du in der Datenbank des Bundesinstituts für Arzneimittel, die Seite ist offen und der Name liegt in der Zwischenablage. Dosierungen gelten immer nur nach ärztlicher Anordnung.`;
}
