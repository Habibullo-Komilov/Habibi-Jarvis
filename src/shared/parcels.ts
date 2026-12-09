// Paket-Tracking ohne Kosten: Sendungsnummern erkennen und die offizielle Verfolgungsseite des Paketdienstes öffnen.
// Echte Live-Daten (Schnittstellen von DHL & Co.) gibt es nur mit Anmeldung/Schlüssel – deshalb hier bewusst nicht.

export type Carrier = 'dhl' | 'post' | 'hermes' | 'dpd' | 'gls' | 'ups' | 'amazon';

export const CARRIER_LABEL: Record<Carrier, string> = {
  dhl: 'DHL',
  post: 'Deutsche Post',
  hermes: 'Hermes',
  dpd: 'DPD',
  gls: 'GLS',
  ups: 'UPS',
  amazon: 'Amazon'
};

export interface Parcel {
  id: string;
  carrier: Carrier;
  number: string;
  /** Wofür (Betreff/Absender der Mail oder vom Benutzer genannt) */
  label: string;
  source: 'sprache' | 'mail' | 'hand';
  addedAt: number;
  done: boolean;
}

/** Offizielle Verfolgungsseiten (nur diese werden geöffnet) */
export function trackingUrl(c: Carrier, n: string): string {
  const q = encodeURIComponent(n);
  switch (c) {
    case 'dhl':
      return `https://www.dhl.de/de/privatkunden/pakete-empfangen/verfolgen.html?piececode=${q}`;
    case 'post':
      return `https://www.deutschepost.de/de/s/sendungsverfolgung.html?piececode=${q}`;
    case 'hermes':
      return `https://www.myhermes.de/empfangen/sendungsverfolgung/sendungsinformation#${q}`;
    case 'dpd':
      return `https://tracking.dpd.de/status/de_DE/parcel/${q}`;
    case 'gls':
      return `https://gls-group.com/DE/de/paketverfolgung?match=${q}`;
    case 'ups':
      return `https://www.ups.com/track?loc=de_DE&tracknum=${q}`;
    case 'amazon':
      return 'https://www.amazon.de/gp/your-account/order-history';
  }
}

const HINTS: [Carrier, RegExp][] = [
  ['dhl', /\bdhl\b/i],
  ['hermes', /\bhermes\b/i],
  ['dpd', /\bdpd\b/i],
  ['gls', /\bgls\b/i],
  ['ups', /\bups\b/i],
  ['amazon', /\bamazon\b/i],
  ['post', /deutsche post|einschreiben|warenpost|brief(sendung)?\b/i]
];

/** Welcher Paketdienst wird im Text genannt? (zur Zuordnung reiner Ziffernfolgen) */
export function carrierHint(text: string): Carrier | null {
  for (const [c, re] of HINTS) if (re.test(text)) return c;
  return null;
}

/**
 * Sendungsnummern in einem Text. Eindeutige Formate werden direkt zugeordnet;
 * reine Ziffernfolgen nur, wenn das Wort „Sendung/Paket/Tracking“ oder ein Paketdienst in der Nähe steht.
 */
export function findTrackingNumbers(text: string): { carrier: Carrier; number: string }[] {
  const out: { carrier: Carrier; number: string }[] = [];
  const add = (carrier: Carrier, number: string) => {
    const n = number.replace(/\s+/g, '').toUpperCase();
    if (!out.some((o) => o.number === n)) out.push({ carrier, number: n });
  };
  const t = text.replace(/ /g, ' ');
  // eindeutige Formate
  for (const m of t.matchAll(/\b1Z[0-9A-Z]{16}\b/gi)) add('ups', m[0]);
  for (const m of t.matchAll(/\bJJD\d{10,20}\b/gi)) add('dhl', m[0]);
  for (const m of t.matchAll(/\bTBA\d{9,13}\b/gi)) add('amazon', m[0]);
  // internationale Postsendungen (UPU S10): 2 Buchstaben, 9 Ziffern, Länderkennung – z. B. RR123456789DE
  for (const m of t.matchAll(/\b([A-Z]{2})(\d{9})(DE|AT|CH|[A-Z]{2})\b/g)) add(m[3] === 'DE' && /^(R|L|C|V|E|U)/.test(m[1]) ? 'post' : carrierHint(t) ?? 'post', m[0]);
  // Ziffernfolgen (auch mit Leerzeichen in 4er-Gruppen) nur mit Paket-Kontext
  const context = /sendung|paket|tracking|sendungsnummer|paketnummer|verfolg|zustellung|lieferung|versand/i.test(t) || !!carrierHint(t);
  if (context) {
    // (kein Teil einer Zahl wie „1.234“ oder „49,90 €“ – ein Satzpunkt danach ist aber erlaubt)
    for (const m of t.matchAll(/(?<![\dA-Za-z€]|\d[,.])(\d[\d ]{10,30}\d)(?![\dA-Za-z]|[,.]\d|\s?€)/g)) {
      const n = m[1].replace(/ /g, '');
      if (n.length < 11 || n.length > 22) continue;
      if (/^0?(1|49)\d{9,12}$/.test(n) && /tel|fon|mobil|whatsapp|\+49/i.test(t.slice(Math.max(0, m.index! - 25), m.index!))) continue; // Telefonnummer
      if (/^(DE)?\d{2}\d{18}$/.test(n) && /iban/i.test(t.slice(Math.max(0, m.index! - 25), m.index!))) continue; // IBAN-Ziffern
      const hint = carrierHint(t);
      let c: Carrier;
      if (hint && hint !== 'amazon' && hint !== 'ups') c = hint;
      else if (n.length === 20 || n.length === 12) c = 'dhl'; // 00340… (20) oder 12-stellig
      else if (n.length === 14 && /^0/.test(n)) c = 'dpd';
      else if (n.length === 14 || n.length === 16) c = 'hermes';
      else if (n.length === 11) c = 'gls';
      else c = 'dhl';
      add(c, n);
    }
  }
  return out.slice(0, 5);
}

// ---------- Sprachbefehle ----------
export type ParcelCommand =
  | { op: 'show' }
  | { op: 'track'; numbers: { carrier: Carrier; number: string }[]; label: string }
  | { op: 'done'; which: string };

export function parseParcelCommand(input: string): ParcelCommand | null {
  const t = input.trim().replace(/^(jarvis|hey jarvis)[,!]?\s*/i, '');
  if (/^(wo (ist|sind|bleibt|bleiben) mein(e)? (paket|pakete|sendung(en)?|lieferung(en)?)|welche pakete (erwarte|bekomme) ich|zeig\w* (mir )?(meine )?pakete|paketstatus|was ist mit meinem paket)\b/i.test(t))
    return { op: 'show' };
  if (/\b(paket|sendung|lieferung)\b.*\b(ist (angekommen|da|zugestellt)|habe ich (bekommen|erhalten))\b|\bpaket(e)? erledigt\b/i.test(t)) {
    return { op: 'done', which: t.replace(/\b(mein|das|die|paket|pakete|sendung|ist|sind|angekommen|da|zugestellt|habe|ich|bekommen|erhalten|erledigt|von|vom)\b/gi, ' ').replace(/\s+/g, ' ').trim() };
  }
  if (/\b(verfolg\w*|track\w*|sendungsnummer|paketnummer|wo ist (das )?paket)\b/i.test(t)) {
    const numbers = findTrackingNumbers(t.includes('paket') || t.includes('Paket') ? t : t + ' Paket');
    if (numbers.length) {
      const label = (t.match(/\b(?:von|vom|bei)\s+([\p{L}\d][\p{L}\d .&-]{1,40}?)(?=\s+(?:mit|nummer|sendungsnummer|\d)|[,.]|$)/iu)?.[1] ?? '').trim();
      return { op: 'track', numbers, label };
    }
  }
  return null;
}

export const isParcelQuestion = (t: string) => /\b(paket\w*|sendung\w*|lieferung\w*|zusteller|dhl|hermes|dpd|gls|ups)\b/i.test(t);

/** Gmail-Suche: Versand-/Sendungsmails der letzten 14 Tage */
export const PARCEL_QUERY =
  'newer_than:14d -in:sent (Sendungsnummer OR Sendungsverfolgung OR "Ihr Paket" OR "Dein Paket" OR versandt OR verschickt OR "unterwegs zu" OR Trackingnummer OR "Tracking-Nummer" OR Zustellung OR DHL OR Hermes OR DPD OR GLS OR UPS)';
