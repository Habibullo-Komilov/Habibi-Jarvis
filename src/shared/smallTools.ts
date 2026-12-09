// 0.87 (GitHub-Liste: swapagarwal/JARVIS-on-Messenger – nur die Ideen, eigener Code): kleine Helfer.
// Münze werfen · würfeln · Währung umrechnen mit den Referenzkursen der Europäischen Zentralbank
// (https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml – kostenlos, ohne Anmeldung, geprüft 06.12.2026: 29 Währungen, kein Rubel/Somoni).
// Nur zur Information – kein Bank- oder Anlage-Rat. Reine Logik (testbar).

export type SmallCommand =
  | { kind: 'coin' }
  | { kind: 'dice'; count: number; sides: number }
  | { kind: 'currency'; amount: number; from: string; to: string };

const NUM: Record<string, number> = { einen: 1, ein: 1, eine: 1, einem: 1, zwei: 2, drei: 3, vier: 4, fünf: 5, sechs: 6, sieben: 7, acht: 8, neun: 9, zehn: 10 };

/** Namen und Kürzel → ISO-Code */
export const CURRENCY_WORDS: [RegExp, string][] = [
  [/^(?:euro?s?|€|eur)$/i, 'EUR'],
  [/^(?:(?:us-?)?dollars?|\$|usd)$/i, 'USD'],
  [/^(?:pfund|britische pfund|£|gbp)$/i, 'GBP'],
  [/^(?:schweizer franken|franken|chf)$/i, 'CHF'],
  [/^(?:türkische lira|lira|tl|try)$/i, 'TRY'],
  [/^(?:yen|jpy)$/i, 'JPY'],
  [/^(?:złoty|zloty|pln)$/i, 'PLN'],
  [/^(?:tschechische kronen?|czk)$/i, 'CZK'],
  [/^(?:dänische kronen?|dkk)$/i, 'DKK'],
  [/^(?:schwedische kronen?|sek)$/i, 'SEK'],
  [/^(?:norwegische kronen?|nok)$/i, 'NOK'],
  [/^(?:forint|huf)$/i, 'HUF'],
  [/^(?:lei|leu|ron)$/i, 'RON'],
  [/^(?:kanadische dollar|cad)$/i, 'CAD'],
  [/^(?:australische dollar|aud)$/i, 'AUD'],
  [/^(?:yuan|renminbi|cny)$/i, 'CNY'],
  [/^(?:rupien?|indische rupien?|inr)$/i, 'INR'],
  [/^(?:schekel|ils)$/i, 'ILS'],
  [/^(?:real|reais|brl)$/i, 'BRL'],
  [/^(?:won|krw)$/i, 'KRW'],
  [/^(?:baht|thb)$/i, 'THB'],
  [/^(?:rand|zar)$/i, 'ZAR'],
  [/^(?:mexikanische pesos?|mxn)$/i, 'MXN'],
  // nicht in der EZB-Liste – werden erkannt, damit Jarvis ehrlich „gibt es nicht“ sagen kann
  [/^(?:rubel|rub)$/i, 'RUB'],
  [/^(?:somoni|tjs)$/i, 'TJS']
];
export const CURRENCY_NAME: Record<string, string> = {
  EUR: 'Euro', USD: 'US-Dollar', GBP: 'britische Pfund', CHF: 'Schweizer Franken', TRY: 'türkische Lira', JPY: 'Yen', PLN: 'Złoty', CZK: 'tschechische Kronen',
  DKK: 'dänische Kronen', SEK: 'schwedische Kronen', NOK: 'norwegische Kronen', HUF: 'Forint', RON: 'Lei', CAD: 'kanadische Dollar', AUD: 'australische Dollar',
  CNY: 'Yuan', INR: 'indische Rupien', ILS: 'Schekel', BRL: 'Real', KRW: 'Won', THB: 'Baht', ZAR: 'Rand', MXN: 'mexikanische Pesos', RUB: 'Rubel', TJS: 'Somoni'
};

export function currencyCode(word: string): string | null {
  const w = word.trim().replace(/[.,!?]+$/, '');
  for (const [re, code] of CURRENCY_WORDS) if (re.test(w)) return code;
  return null;
}

const strip = (text: string) =>
  text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** „Wirf eine Münze“ · „Würfle zwei Würfel“ · „Wie viel sind 50 Euro in Dollar?“ · „Rechne 100 Dollar in Euro um“ · „Kurs Euro Lira“ */
export function parseSmallCommand(text: string): SmallCommand | null {
  const t = strip(text);
  if (/^(?:wirf|werfe|wirft)\s+(?:mal\s+)?(?:eine\s+)?münze$|^kopf oder zahl$|^münzwurf$/i.test(t)) return { kind: 'coin' };
  let m = t.match(/^(?:würfle|würfel|wirf|werfe)\s+(?:mal\s+)?(?:(?:mit\s+)?(\d{1,2}|einen|einem|ein|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)\s+)?(?:würfeln?|w(\d{1,3}))?$/i);
  if (m && /würf|w\d/i.test(t)) {
    const count = m[1] ? (/^\d+$/.test(m[1]) ? Number(m[1]) : NUM[m[1].toLowerCase()] ?? 1) : 1;
    const sides = m[2] ? Number(m[2]) : 6;
    if (count >= 1 && count <= 10 && sides >= 2 && sides <= 100) return { kind: 'dice', count, sides };
  }
  if (/^(?:würfle|würfel|würfeln)$/i.test(t)) return { kind: 'dice', count: 1, sides: 6 };
  // Währung: Betrag + Währung „in/nach/zu“ Währung
  const CUR = String.raw`([a-zäöüß€$£.-]+(?:\s[a-zäöüß]+)?)`;
  // „… in Euro um(rechnen)“: das Schlusswort zuerst abtrennen (sonst hält die Erkennung „Euro um“ für einen Währungsnamen)
  const tc = t.replace(/\s+um(?:rechnen)?$/i, '');
  m = tc.match(new RegExp(String.raw`^(?:wie\s?viel\s+(?:sind|ist|wären|kosten)|rechne|umrechnen|tausche|was\s+sind)?\s*(\d+(?:[.,]\d+)?)\s*` + CUR + String.raw`\s+(?:in|nach|zu|auf)\s+` + CUR + '$', 'i'));
  if (m) {
    const amount = Number(m[1].replace(',', '.'));
    const from = currencyCode(m[2]);
    const to = currencyCode(m[3]);
    if (from && to && from !== to && amount > 0 && amount < 1e9) return { kind: 'currency', amount, from, to };
  }
  m = t.match(new RegExp(String.raw`^(?:wie\s+(?:ist|steht)\s+)?(?:der\s+)?(?:wechsel)?kurs\s+(?:von\s+)?` + CUR + String.raw`\s+(?:zu|in|zum|gegen)\s+` + CUR + '$', 'i'));
  if (m) {
    const from = currencyCode(m[1]);
    const to = currencyCode(m[2]);
    if (from && to && from !== to) return { kind: 'currency', amount: 1, from, to };
  }
  return null;
}

/** Zufallszahl 1…n aus einer Zufallsquelle (Standard: Kryptozufall des Systems) */
export function roll(n: number, rnd: () => number = cryptoRandom): number {
  return 1 + Math.floor(rnd() * n);
}
export function cryptoRandom(): number {
  const a = new Uint32Array(1);
  globalThis.crypto.getRandomValues(a);
  return a[0] / 2 ** 32;
}

const WORD = ['null', 'eine Eins', 'eine Zwei', 'eine Drei', 'eine Vier', 'eine Fünf', 'eine Sechs'];
export function diceText(values: number[], sides: number): string {
  if (values.length === 1) return sides === 6 ? `${WORD[values[0]].charAt(0).toUpperCase() + WORD[values[0]].slice(1)}.` : `Eine ${values[0]}.`;
  const sum = values.reduce((a, b) => a + b, 0);
  return `${values.slice(0, -1).join(', ')} und ${values[values.length - 1]} – zusammen ${sum}.`;
}

// ---------- EZB-Kurse ----------
export interface EcbRates {
  /** Datum der Kurse (JJJJ-MM-TT) */
  date: string;
  /** 1 Euro = rate[Code] */
  rates: Record<string, number>;
}

/** XML der EZB → Kurse; null, wenn unbrauchbar */
export function parseEcbXml(xml: string): EcbRates | null {
  const date = xml.match(/time=['"](\d{4}-\d{2}-\d{2})['"]/)?.[1];
  if (!date) return null;
  const rates: Record<string, number> = { EUR: 1 };
  for (const m of xml.matchAll(/currency=['"]([A-Z]{3})['"]\s+rate=['"]([\d.]+)['"]/g)) {
    const v = Number(m[2]);
    if (Number.isFinite(v) && v > 0) rates[m[1]] = v;
  }
  return Object.keys(rates).length > 5 ? { date, rates } : null;
}

const fmt = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: n >= 100 ? 0 : 2, maximumFractionDigits: n >= 100 ? 0 : 2 });
const dateDe = (d: string) => {
  const [y, m, day] = d.split('-').map(Number);
  return `${day}.${m}.${y}`;
};

/** Umrechnen über den Euro; Text für Antwort und Vorlesen */
export function convertCurrency(r: EcbRates, amount: number, from: string, to: string): { ok: boolean; value?: number; text: string } {
  const missing = [from, to].filter((c) => !r.rates[c]);
  if (missing.length)
    return { ok: false, text: `Für ${missing.map((c) => CURRENCY_NAME[c] ?? c).join(' und ')} gibt die Europäische Zentralbank keinen Kurs heraus. Da kann ich nur online nachsehen – sag zum Beispiel: Recherchiere den Kurs.` };
  const value = (amount / r.rates[from]) * r.rates[to];
  const a = amount === 1 ? `1 ${CURRENCY_NAME[from] ?? from}` : `${fmt(amount)} ${CURRENCY_NAME[from] ?? from}`;
  return {
    ok: true,
    value,
    text: `${a} sind etwa ${fmt(value)} ${CURRENCY_NAME[to] ?? to} (Referenzkurs der Europäischen Zentralbank vom ${dateDe(r.date)}; Banken und Wechselstuben rechnen mit eigenen Kursen und Gebühren).`
  };
}
