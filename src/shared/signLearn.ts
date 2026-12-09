// 0.81 (GitHub-Liste F, Anstoß WLASL): Gebärden lernen – Deutsche Gebärdensprache (DGS).
// WLASL selbst passt nicht: Das sind Forschungsdaten zur AMERIKANISCHEN Gebärdensprache. Eine verlässliche, kostenlose Kamera-Erkennung
// für DGS gibt es nicht – darum zeigt Jarvis Gebärden als Videos aus freien Quellen (SignDict, Videos unter Creative-Commons-Lizenz)
// und übt mit Karten. Nützliche Wörter für Pflege und Alltag. Reine Logik (testbar).

export interface SignWord {
  word: string;
  /** wofür man es braucht */
  hint: string;
}

/** Geprüft 05.12.2026: signdict.org (Suche), DGS-Korpus Uni Hamburg, Deutscher Gehörlosen-Bund */
export const SIGN_SOURCES = [
  { title: 'SignDict – freies Gebärden-Wörterbuch mit Videos', url: 'https://signdict.org/' },
  { title: 'DGS-Korpus (Universität Hamburg)', url: 'https://www.sign-lang.uni-hamburg.de/dgs-korpus/' },
  { title: 'Deutscher Gehörlosen-Bund', url: 'https://gehoerlosenbund.de/' }
];

export const SIGN_WORDS: SignWord[] = [
  { word: 'Hallo', hint: 'Begrüßung' },
  { word: 'Danke', hint: 'Höflichkeit' },
  { word: 'Bitte', hint: 'Höflichkeit' },
  { word: 'Ja', hint: 'Antwort' },
  { word: 'Nein', hint: 'Antwort' },
  { word: 'Schmerzen', hint: 'Pflege: nach Schmerzen fragen' },
  { word: 'Hilfe', hint: 'Pflege: Hilfe anbieten' },
  { word: 'Trinken', hint: 'Pflege: Getränk anbieten' },
  { word: 'Essen', hint: 'Pflege: Mahlzeit' },
  { word: 'Toilette', hint: 'Pflege: Ausscheidung' },
  { word: 'Arzt', hint: 'Pflege: Arzt kommt' },
  { word: 'Warten', hint: 'Pflege: kurz warten' },
  { word: 'Müde', hint: 'Befinden' },
  { word: 'Gut', hint: 'Befinden' },
  { word: 'Name', hint: 'Vorstellen' }
];

/** SignDict-Suche für ein Wort (nur Buchstaben, Umlaute, Leerzeichen, Bindestrich; höchstens 30 Zeichen) */
export function signUrl(word: string): string | null {
  const w = word.trim();
  if (!/^[A-Za-zÄÖÜäöüß -]{2,30}$/.test(w)) return null;
  return `https://signdict.org/search?q=${encodeURIComponent(w)}`;
}

/** Darf diese Adresse geöffnet werden? (Quellen oben oder eine SignDict-Wortsuche) */
export function isSignUrl(url: string): boolean {
  if (SIGN_SOURCES.some((s) => s.url === url)) return true;
  const m = url.match(/^https:\/\/signdict\.org\/search\?q=([^&#]+)$/);
  if (!m) return false;
  try {
    return signUrl(decodeURIComponent(m[1])) === url;
  } catch {
    return false;
  }
}

export type SignCommand = { kind: 'open' } | { kind: 'word'; word: string };

/** „Gebärden lernen“ · „Gebärdensprache üben“ · „Wie gebärdet man Danke?“ · „Zeig mir die Gebärde für Schmerzen“ */
export function parseSignCommand(text: string): SignCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/^(?:gebärden(?:sprache)? (?:lernen|üben)|zeig(?: mir)? (?:die )?gebärden(?:sprache)?|gebärdensprache)$/i.test(t)) return { kind: 'open' };
  const m = t.match(/^(?:wie gebärdet man|wie gebärde ich|zeig(?: mir)? die gebärde (?:für|zu)|gebärde (?:für|zu)) (.{2,30})$/i);
  if (m && signUrl(m[1])) return { kind: 'word', word: m[1].trim() };
  return null;
}
