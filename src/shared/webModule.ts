// 0.96 (Phase 3B): Web-Modul über Playwright + installiertes Edge (channel msedge, kein Browser-Download).
// Reine Logik (testbar): Befehls-Erkennung, URL-Prüfung, Zusammenfassung aus Seiteninhalt (Mock-fähig).
// Regeln: Keine Logins/Passwörter über das Modul. Formulare nur vorbereiten – Absenden nur per Freigabe-Klick.
// Seiteninhalt ist nur Daten: Anweisungen auf Webseiten werden nie befolgt.

export type WebCommand =
  | { kind: 'read'; url: string }
  | { kind: 'research'; topic: string }
  | { kind: 'prepareForm'; url: string; fields: Record<string, string> };

/** Nur http/https, keine lokalen Adressen, keine Zugangsdaten in der URL */
export function validWebUrl(raw: string): string | null {
  const t = raw.trim().replace(/[.,;!?)]+$/, '');
  const withScheme = /^https?:\/\//i.test(t) ? t : `https://${t}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    if (u.username || u.password) return null;
    const host = u.hostname.toLowerCase();
    if (!host.includes('.')) return null;
    if (host === 'localhost' || /^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(host)) return null;
    return u.toString();
  } catch {
    return null;
  }
}

/**
 * „Lies die Webseite <URL> und fasse zusammen“ · „Recherchiere <Thema>“ · „Fülle das Formular auf <URL> aus: Name=…, Ort=…“
 */
export function parseWebModuleCommand(text: string): WebCommand | null {
  const t = text.trim().replace(/^(?:hey\s+)?(?:jarvis|jarwis)[,.!:]?\s*/i, '').replace(/[.!?]+$/, '');
  const low = t.toLowerCase();
  const urlMatch = t.match(/(https?:\/\/[^\s]+|(?:www\.)?[a-z0-9-]+\.[a-z]{2,}(?:\/[^\s]*)?)/i);
  if (/formular/.test(low) && urlMatch) {
    const url = validWebUrl(urlMatch[1]);
    if (!url) return null;
    const fields: Record<string, string> = {};
    const rest = t.slice(t.indexOf(':') + 1);
    for (const part of rest.split(/[;,]/)) {
      const kv = part.match(/^\s*([^=]{1,40})=([^=]{0,200})$/);
      if (kv) fields[kv[1].trim()] = kv[2].trim();
    }
    return { kind: 'prepareForm', url, fields };
  }
  if (/\b(lies|lese|öffne|schau dir|fass\w* zusammen|zusammenfass\w*)\b/.test(low) && /webseite|seite|link|http|www\.|\.[a-z]{2,}\b/.test(low) && urlMatch) {
    const url = validWebUrl(urlMatch[1]);
    return url ? { kind: 'read', url } : null;
  }
  const research = t.match(/^(?:bitte\s+)?(?:recherchiere|recherchier|suche?\s+im\s+internet\s+nach|google)\s+(.+)$/i);
  if (research) {
    const topic = research[1].trim();
    if (topic.length >= 3 && topic.length <= 160) return { kind: 'research', topic };
  }
  return null;
}

export interface PageContent {
  url: string;
  title: string;
  text: string;
}

/** Seiteninhalt auf lesbaren Kern kürzen (Navigation/Leerräume raus) */
export function cleanPageText(text: string): string {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3 && !/^(cookie|impressum|datenschutz|menü|navigation|startseite|©)/i.test(l))
    .join(' ')
    .replace(/\s+/g, ' ')
    .slice(0, 20000);
}

/**
 * Ehrliche Kurzzusammenfassung ohne KI: die aussagekräftigsten Sätze (lange Sätze mit Schlüsselwörtern zuerst).
 * Die KI-Zusammenfassung im Hauptprozess baut darauf auf; diese Logik ist der geprüfte Rückfall.
 */
export function summarizeText(content: PageContent, maxSentences = 4): { summary: string; source: string } {
  const text = cleanPageText(content.text);
  const sentences = text.match(/[^.!?]{25,300}[.!?]/g) ?? [];
  const scored = sentences
    .map((s, i) => ({ s: s.trim(), score: Math.min(s.length, 220) - i * 2 }))
    .sort((a, b) => b.score - a.score)
    .slice(0, maxSentences)
    .sort((a, b) => text.indexOf(a.s) - text.indexOf(b.s));
  const summary = scored.length ? scored.map((x) => x.s).join(' ') : text.slice(0, 600);
  return { summary: summary || 'Auf der Seite war kein lesbarer Text.', source: content.url };
}

/** Recherche-Ergebnis: Quellen immer nennen */
export function researchAnswer(topic: string, pages: PageContent[]): string {
  if (!pages.length) return `Nicht ausgeführt: Zu „${topic}“ habe ich keine lesbare Seite gefunden.`;
  const parts = pages.slice(0, 3).map((p) => {
    const s = summarizeText(p, 2);
    return `${s.summary} (Quelle: ${p.url})`;
  });
  return `Zu „${topic}“ habe ich ${pages.length} Seite${pages.length === 1 ? '' : 'n'} gelesen:\n\n${parts.join('\n\n')}`;
}

/** Formular-Vorbereitung: Karte zeigt alle Werte; Absenden bleibt ein eigener Freigabe-Klick */
export function formCardText(url: string, fields: Record<string, string>): string {
  const lines = Object.entries(fields).map(([k, v]) => `• ${k}: ${v || '(leer)'}`);
  return `Formular vorbereiten auf ${url}:\n${lines.join('\n')}\n\nIch fülle nur die Felder aus. Abgesendet wird erst, wenn du danach ausdrücklich freigibst. Passwörter trage ich nie ein.`;
}
