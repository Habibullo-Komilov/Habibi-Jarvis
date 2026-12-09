// 0.66: Standort teilen – „Teile meinen Standort“ (Link in die Zwischenablage) · „Schick meinen Standort an Mama“
// (WhatsApp öffnet sich mit fertigem Text – SENDEN drückt immer der Inhaber selbst). Reine Logik (testbar).
import { isLearnLinkUrl } from './learnLinks';
import { isSignUrl } from './signLearn';
import { PHISHING_RADAR_URL } from './scamCheck';

export function parseShareLocation(text: string): { to: string | null } | null {
  const t = text
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .toLowerCase();
  const m = t.match(/^(?:bitte\s+)?(?:teil(?:e)?|schick(?:e)?|send(?:e)?|gib)\s+(?:bitte\s+)?(?:(?:mir\s+)?(?:meinen|den|meine)\s+)?(?:standort|position|aufenthaltsort|live-standort)(?:\s+(?:an|mit|zu)\s+(?:meine[rnm]?\s+|den\s+|die\s+)?([\p{L}][\p{L} -]{1,30}))?$|^(?:mein\s+)?standort\s+teilen$/u);
  if (!m) return null;
  const to = m[1]?.trim() ?? null;
  return { to: to && !/^(mich|mir|dir|uns|ihm|ihr)$/.test(to) ? to : null };
}

export const mapsLink = (lat: number, lon: number) => `https://www.google.com/maps?q=${lat.toFixed(5)},${lon.toFixed(5)}`;

export function shareText(lat: number, lon: number, accuracyM?: number): string {
  const acc = accuracyM && accuracyM > 0 ? ` (genau auf etwa ${accuracyM < 1000 ? `${Math.round(accuracyM / 10) * 10} m` : `${(accuracyM / 1000).toFixed(1).replace('.', ',')} km`})` : '';
  return `Hier bin ich gerade${acc}: ${mapsLink(lat, lon)}`;
}

/** Telefonnummer für WhatsApp (nur Ziffern, deutsche 0… → 49…) */
export function waNumber(phone: string): string | null {
  let d = phone.replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '49' + d.slice(1);
  return /^\d{8,15}$/.test(d) ? d : null;
}

/** 0.66: Sicher öffnen – nur GitHub-Seiten aus der Projekt-Bibliothek und WhatsApp-Links mit fertigem Text */
export function isAllowedOpenUrl(url: string, repos: string[]): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== 'https:' || u.username || u.password || u.port) return false;
  if (u.hostname === 'github.com') return repos.some((r) => u.pathname.toLowerCase() === `/${r.toLowerCase()}`);
  // 0.77: nur die öffentliche Arzneimittel-Suche des BfArM (PharmNet.Bund), genau diese Seite
  if (u.hostname === 'www.pharmnet-bund.de') return u.pathname === '/PharmNet/DE/Oeffentlichkeit/Arzneimittel-Informationssystem/_node.html' && !u.search;
  // 0.79: geprüfte Lernseiten (Lernmodus D) – nur genau diese Adressen
  if (isLearnLinkUrl(url)) return true;
  // 0.81: Gebärden lernen – SignDict-Wortsuche und geprüfte Quellen
  if (isSignUrl(url)) return true;
  // 0.84: Betrugs-Check – Phishing-Radar der Verbraucherzentrale (nur genau diese Seite)
  if (url === PHISHING_RADAR_URL) return true;
  if (u.hostname === 'wa.me') return /^\/\d{8,15}$/.test(u.pathname) && [...u.searchParams.keys()].every((k) => k === 'text');
  return false;
}

export const waLink = (phone: string, text: string) => `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;

/** Kontakt nach Name oder Beziehung („Mama“, „meinem Bruder“) finden */
export function findContact<T extends { name: string; relation?: string; phone?: string }>(contacts: T[], who: string): T | null {
  const w = who.toLowerCase().replace(/^(?:meine[rnm]?|den|die|der)\s+/, '').trim();
  return contacts.find((c) => c.name.toLowerCase() === w || (c.relation ?? '').toLowerCase() === w) ?? contacts.find((c) => c.name.toLowerCase().startsWith(w) || c.name.toLowerCase().split(/\s+/).includes(w)) ?? null;
}
