// Morgen-Routine und Briefe-Hilfe: erkennen, wann der Benutzer das will, und Jarvis passend anleiten.
import { TRAVEL_INFO } from './travel';

const MORNING = /\b(guten morgen|morgen-?briefing|morgenroutine|morgen-?routine|tages(überblick|briefing)|was steht heute an|mein tag heute)\b/i;
export const isMorningRequest = (t: string) => MORNING.test(t);

/** Text, den die App für das Morgen-Briefing selbst sendet (Knopf oder automatisch). */
export const MORNING_PROMPT = 'Guten Morgen, Jarvis! Gib mir bitte mein Morgen-Briefing.';

export function morningInstructions() {
  return [
    'MORGEN-BRIEFING: Gib ein kurzes, freundliches, gesprochenes Briefing (höchstens 10 Sätze, keine Listen-Zeichen, keine Überschriften), in dieser Reihenfolge:',
    '1. Begrüßung mit Namen. 2. Wetter heute (Temperatur, Regen ja/nein, ggf. Tipp wie Regenschirm/Jacke).',
    '3. Termine heute mit Uhrzeit (wenn keine: sag das). 4. Wichtige/ungelesene Mails (höchstens 3, nur Absender und worum es geht).',
    '5. Fällige Erinnerungen und Fristen der nächsten 7 Tage (Überfälliges zuerst). 6. Die 3 wichtigsten Schlagzeilen der Tagesschau, je ein kurzer Satz. 7. Das Wort des Tages in einem Satz. 8. Kurzer, motivierender Abschluss.',
    'Fehlt ein Bereich (nicht verbunden), überspringe ihn mit einem kurzen Hinweis, statt etwas zu erfinden. Kommentiere nicht die Uhrzeit. Schlage keine neuen Erinnerungen, Mails oder Termine vor.'
  ].join('\n');
}

// ---------- E-Mail-Antworten diktieren ----------
const DICTATE =
  /\b(antworte\w*|beantworte\w*|schreib\w*|diktier\w*|verfass\w*)\b.*\b(mail\w*|e-mail\w*|nachricht\w*|zurück)\b|\bantworte\s+\p{L}+\s*[:,]|\bdiktat\b|\bdiktier\w*\b/iu;
/** „Antworte auf die Mail von Max: …“, „Schreib Anna eine Mail, dass …“, „Ich möchte eine Antwort diktieren“ */
export const isReplyDictation = (t: string) => DICTATE.test(t) && !isChatReplyHelp(t);
/** 0.51: Anweisung für Rat zu Chat-Nachrichten/Kommentaren */
export const CHAT_REPLY_HELP =
  'CHAT-ANTWORT-HILFE (Vorrang vor allem anderen): Es geht um eine kurze Chat-Nachricht oder einen Kommentar, NICHT um eine E-Mail. Kein Betreff, keine Anrede-Floskeln, nichts speichern oder senden. ' +
  'Erkläre in 1–2 Sätzen, wie die Nachricht gemeint ist (auch Unterton, z. B. Druck). Gib dann GENAU drei Antwortvorschläge zum Kopieren, jeweils 1–2 Sätze: ' +
  '**Freundlich:** … **Sachlich:** … **Bestimmt:** … – höflich, ohne Beleidigung. Bei Druck/Drohung am Arbeitsplatz: ein Satz zu deinen Rechten (allgemein) und wer hilft (Praxisanleitung, Betriebsrat, Gewerkschaft).';
/** 0.51: „Was soll ich auf diese Nachricht/diesen Kommentar antworten?“ – Rat mit 3 Vorschlägen, KEIN E-Mail-Diktat */
export const isChatReplyHelp = (t: string) =>
  /\b(nachricht\w*|kommentar\w*|whatsapp|instagram|tiktok|facebook|sms|chat)\b/i.test(t) &&
  /\b(was (soll|kann) ich|wie (soll ich|antworte ich|reagiere ich)|antwortvorschl\w*|wie gemeint)\b/i.test(t) &&
  !/\b(e-?mail|mail)\b/i.test(t);

/** Änderungswunsch an einem Entwurf („mach es kürzer“, „freundlicher“, „ergänze …“) */
export const isDraftEdit = (t: string) =>
  /\b(kürzer|länger|freundlicher|förmlicher|lockerer|höflicher|ergänz\w*|füg\w* .*hinzu|änder\w*|ersetz\w*|streich\w*|statt|lieber|nochmal|noch mal|anders)\b/i.test(t);

/** Empfänger aus dem Diktat („schreib Anna …“, „antworte auf die Mail von Max …“, „Mail an Herrn Weber …“) */
export function dictationRecipient(t: string): string | null {
  const m =
    t.match(/\b(?:[Mm]ail|[Ee]-[Mm]ail|[Nn]achricht)\s+(?:von|an)\s+((?:[Hh]errn?|[Ff]rau)\s+)?(\p{Lu}[\p{L}-]+)/u) ??
    t.match(/\b(?:schreib\w*|antworte\w*)\s+((?:herrn?|frau)\s+)?(\p{Lu}[\p{L}-]+)/u) ??
    t.match(/\b(?:schreib\w*|antworte\w*)\s+((?:herrn?|frau)\s+)?(\p{L}[\p{L}-]+)\s+(?:eine|ne|kurz)\b/iu);
  if (!m) return null;
  const name = m[2].charAt(0).toUpperCase() + m[2].slice(1);
  if (/^(auf|die|der|den|eine|ihm|ihr|mir|bitte|eine?n?)$/i.test(name)) return null;
  return ((m[1] ?? '').trim() ? m[1].trim().replace(/^\p{L}/u, (c) => c.toUpperCase()) + ' ' : '') + name;
}

export function dictationInstructions(userName: string, dictated = '', googleConnected = true) {
  const who = dictationRecipient(dictated);
  return [
    ...(dictated ? [`Diktat des Benutzers (wörtlich, maßgeblich): «${dictated.slice(0, 2000)}»`] : []),
    ...(who ? [`Empfänger laut Diktat: ${who} – genau diesen Namen verwenden, nicht abwandeln.`] : []),
    ...(googleConnected
      ? []
      : ['Es ist KEIN Google-Konto verbunden: Sag zuerst kurz, dass du die Mail deshalb nicht speichern oder senden kannst (⚙ Einstellungen → Google-Konto verbinden), und gib den Text zum Kopieren aus.']),
    'E-MAIL DIKTIEREN: Der Benutzer diktiert eine E-Mail bzw. Antwort (oft gesprochen, ohne Satzzeichen).',
    '- Übernimm seinen Inhalt vollständig und sinngemäß; korrigiere nur Grammatik, Rechtschreibung und Satzzeichen. Erfinde keine Fakten, Termine oder Zusagen.',
    '- Zeiten, Daten, Beträge und Namen exakt wie diktiert übernehmen (z. B. „eine halbe Stunde später“ bleibt eine halbe Stunde später).',
    `- Ergänze eine passende Anrede und einen Gruß (z. B. „Viele Grüße\\n${userName}“). Sieze, wenn die Mail förmlich ist, sonst wie in der ursprünglichen Mail.`,
    '- Antwort auf eine Mail aus dem Posteingang: "an" = Adresse des Absenders, "betreff" = „Re: …“, "antwortAuf" = deren id. Ohne passende Mail/Adresse: nachfragen statt raten.',
    '- Schreibe VOR dem Block in gesprochener Sprache: an wen, und lies den Entwurf vollständig vor. Frage dann: „Soll ich ihn als Entwurf speichern? Zum Senden klickst du auf Senden.“',
    '- Wünscht der Benutzer Änderungen (kürzer, freundlicher, ergänze …), erstelle einen NEUEN vollständigen Vorschlag mit allen Änderungen.'
  ].join('\n');
}

/** Offline-Diktat: kleine, klare Aufgabe für das lokale Modell (das große Briefing-Wissen würde es überfordern) */
export function offlineDictationPrompt(dictated: string, userName: string) {
  const who = dictationRecipient(dictated);
  return {
    system:
      'Du bist ein Schreibassistent. Formuliere das Diktat als kurze, höfliche E-Mail auf Deutsch in der Ich-Form des Absenders. ' +
      'Übernimm alle Fakten exakt (Zeiten, Gründe, Namen) und erfinde nichts dazu. Antworte NUR mit dem E-Mail-Text: Anrede, 1–3 Sätze, Gruß mit Namen.',
    user: `Empfänger: ${who ?? '(aus dem Diktat)'}\nAbsender: ${userName}\nDiktat: ${dictated}`
  };
}

/** „Als Entwurf speichern“, „Entwurf“, „Speicher den Entwurf“ */
export const isDraftCommand = (t: string) =>
  /^(ja,? )?((als )?entwurf( speichern)?|speicher\w*( (ihn|sie|es|das))?( als entwurf)?|in (die )?entwürfe)[.!]*$/i.test(t.trim());

/** „Senden“, „Schick sie ab“ – per Sprache NICHT erlaubt, nur per Klick */
export const isSendCommand = (t: string) => /^(ja,? )?(senden|absenden|abschicken|verschick\w*|schick\w*( (sie|es|ihn|die mail))?( ab| los)?)( bitte)?[.!]*$/i.test(t.trim());

// ---------- Internet-Recherche ----------
const RESEARCH =
  /\b(recherchier\w*|im internet|im netz|online (nach)?such\w*|google\w*|schau (mal )?(im internet )?nach|such (mal )?(im internet|online|im netz)|was kostet|wie ?viel kostet|preis(e)? (für|von)|öffnungszeit\w*|hat .* (heute )?(geöffnet|offen)|neueste[nr]?|aktuelle[nr]? (stand|version|preis|kurs|ergebnis\w*|lage)|wer hat .*gewonnen|ergebnis(se)? (von|vom)|wie steht es|kurs (von|der|des)|wechselkurs|bewertung\w* (von|für))\b/i;
/** Fragen, für die Jarvis im Internet suchen sollte */
export const isResearchRequest = (t: string) => RESEARCH.test(t) || TRAVEL_INFO.test(t);

// ---------- Sprach-Bestätigung ----------
/** „Ja“, „Ja bitte“, „Speichern“, „OK“ … – bestätigt offene Erinnerungs-Vorschläge */
export function isVoiceConfirm(t: string) {
  return /^(ja|jawohl|ja bitte|ja,? (bitte )?speicher(n|e es|e sie)?|speicher(n|e es|e sie)?|ok(ay)?|ok(ay)?,? speichern|mach das|passt|genau|richtig|ja,? passt)[.!]*$/i.test(t.trim());
}

// ---------- Abend-Zusammenfassung ----------
const EVENING = /\b(guten abend|abend-?zusammenfassung|abend-?routine|abendroutine|abend-?briefing|tages-?(rückblick|zusammenfassung)|wie war mein tag|was steht morgen an)\b/i;
export const isEveningRequest = (t: string) => EVENING.test(t);

/** Text, den die App für die Abend-Zusammenfassung selbst sendet (Knopf oder automatisch). */
export const EVENING_PROMPT = 'Guten Abend, Jarvis! Gib mir bitte meine Abend-Zusammenfassung.';

export function eveningInstructions() {
  return [
    'ABEND-ZUSAMMENFASSUNG: Gib eine kurze, ruhige, gesprochene Zusammenfassung (höchstens 8 Sätze, keine Listen-Zeichen, keine Überschriften), in dieser Reihenfolge:',
    '1. Abendgruß mit Namen. 2. Rückblick heute: Termine von heute, heute erledigte Erinnerungen (kurz loben), was noch offen oder überfällig ist.',
    '3. Vorschau morgen: Termine morgen mit Uhrzeit, Wetter morgen (mit Tipp), Erinnerungen und Fristen für morgen und die nächsten Tage.',
    '4. Ungelesene Mails, die noch eine Antwort brauchen (höchstens 3). 5. Ruhiger Abschluss (z. B. schönen Abend / gute Nacht).',
    'Fehlt ein Bereich (nicht verbunden), überspringe ihn mit einem kurzen Hinweis, statt etwas zu erfinden. Kommentiere nicht die Uhrzeit. Schlage keine neuen Erinnerungen, Mails oder Termine vor.'
  ].join('\n');
}

/** Automatisch einmal am Tag beim ersten Öffnen zwischen 18 und 23 Uhr. */
export function shouldAutoEvening(lastDay: string | null, now = new Date()) {
  const h = now.getHours();
  return h >= 18 && h < 23 && lastDay !== now.toDateString();
}

/** Automatisch einmal am Tag beim ersten Öffnen zwischen 5 und 11 Uhr. */
export function shouldAutoMorning(lastDay: string | null, now = new Date()) {
  const h = now.getHours();
  return h >= 5 && h < 11 && lastDay !== now.toDateString();
}

const LETTER = /\b(brief(e|en|es)?\b|schreiben vom|bescheid|behörde\w*|amt\b|jobcenter|finanzamt|krankenkasse|vermieter|mahnung|rechnung|vertrag|kündigung|einfach erklär\w*|erklär\w* (mir )?(das|den|die|diese)|was bedeutet|antwort\w* (entwerf|schreib)|entwurf|nachricht|kommentar|wie (soll ich )?(darauf |da )?antworten|was (soll|kann) ich (darauf |da )?antworten|meine rechte|darf (der|die|mein) (chef|arbeitgeber|vermieter|schule|pflegeschule))\b/i;
export const isLetterRequest = (t: string) => LETTER.test(t) || /^📄/.test(t.trim());

export function letterInstructions() {
  return [
    'BRIEFE-HILFE: Der Benutzer bekommt Hilfe mit Briefen und Mails (Behörden, Rechnungen, Verträge). Deutsch ist nicht seine Muttersprache – schreibe einfach, kurze Sätze, keine Fachwörter (oder erkläre sie).',
    'Wenn ein Brief/eine Mail vorliegt, antworte in dieser Struktur:',
    '1. **Worum geht es?** (1–2 Sätze)  2. **Einfach erklärt** (3–5 kurze Sätze)',
    '3. **Wichtig:** Fristen (mit Datum), Beträge, Aktenzeichen/Kundennummer, Absender',
    '4. **Was du tun solltest** (konkrete Schritte)  5. Biete an, eine Antwort zu entwerfen.',
    'Bei „lies vor“ gib den Text vollständig und wortgetreu wieder. Wenn der Benutzer eine Antwort möchte: für E-Mails als E-Mail-Vorschlag, für Papierbriefe als fertiger Brief',
    '(Absender, Empfänger, Ort/Datum, Betreff, Bezug auf Aktenzeichen, Anrede, Text, Gruß, Unterschrift-Zeile) – Platzhalter in [eckigen Klammern] für Unbekanntes.',
    'Für jede Frist schlage eine Erinnerung mit "frist":true vor. Gib keine Rechtsberatung als sicher aus – bei rechtlichen oder Geld-Fragen empfiehl im Zweifel eine Beratungsstelle (z. B. Verbraucherzentrale, Sozialberatung).',
    // 0.51: Rechte, Beratungsstellen, Nachrichten/Kommentare, Antwort als Datei
    'Wenn es um Rechte geht (Arbeit, Ausbildung, Miete, Verträge, Behörden, Steuern): 6. **Deine Rechte (allgemein)** – nenne die Grundregel in 1–3 Sätzen, wenn du sie sicher kennst, mit Gesetz/Quelle,',
    'und sag klar: „Das ist keine Rechtsberatung im Einzelfall.“ Nenne dann passende Stellen für echte Hilfe: Verbraucherzentrale (Verträge, Rechnungen, Inkasso), Beratungshilfe beim Amtsgericht',
    '(bei wenig Einkommen fast kostenlos zum Anwalt), Sozialberatung von Caritas, Diakonie oder AWO (Jobcenter, Behörden), Mieterverein (Miete), Gewerkschaft z. B. ver.di und die Pflegeschule/Praxisanleitung',
    '(Ausbildung, Arbeit in der Pflege), Lohnsteuerhilfeverein oder Steuerberater (Steuer). Erfinde keine Paragrafen.',
    'Bei kurzen Nachrichten oder Kommentaren (WhatsApp, Instagram, E-Mail): erkläre kurz, wie sie gemeint sind, und schlage 3 Antworten vor – **freundlich**, **sachlich**, **bestimmt** – jeweils 1–3 Sätze.',
    'Gesendet wird nie von dir. Biete am Ende an: „Soll ich die Antwort als Word-Datei speichern?“ (Befehl: „Schreib das in Word“) oder bei E-Mails einen E-Mail-Vorschlag (Senden nur per Klick).'
  ].join('\n');
}

/** Erlaubte Briefe-Dateien */
export const LETTER_TYPES: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.txt': 'text/plain'
};
export const LETTER_MAX_BYTES = 15 * 1024 * 1024;

/** Nachricht, die die App nach dem Öffnen eines Briefes in den Chat stellt. */
export function letterMessage(name: string, text: string) {
  return `📄 Brief „${name}“ – bitte einfach erklären:\n\n---\n${text.trim()}\n---`;
}
