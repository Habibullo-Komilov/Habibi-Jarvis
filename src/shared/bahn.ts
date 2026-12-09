// 0.99 (Phase 4, Punkt 9): Deutsche Bahn – reine Logik (testbar).
// Datenquelle (im Hauptprozess): DB-API v6 https://v6.db.transport.rest (kostenlos, kein Schlüssel).
// Hier: Befehl verstehen, Verbindungen deutsch anzeigen, Änderungen erkennen (Verspätung/Ausfall/Gleis).

export interface BahnJourney {
  /** Stabile Kennung (aus Abfahrt+Zügen) für die Überwachung */
  id: string;
  from: string;
  to: string;
  /** Geplante Abfahrt (ISO) */
  departure: string;
  /** Geplante Ankunft (ISO) */
  arrival: string;
  /** Verspätung in Minuten (0 = pünktlich, negativ = früher) */
  delayMin: number;
  /** Anzahl Umstiege */
  transfers: number;
  /** Abfahrtsgleis (falls bekannt) */
  platform?: string;
  /** Zug fällt aus */
  cancelled?: boolean;
  /** Züge der Verbindung, z. B. ["RE 70", "ICE 123"] */
  trains: string[];
  /** IDs der Halte für erneute Abfrage bei der Überwachung */
  fromId?: string;
  toId?: string;
}

export interface BahnWatchStatus {
  watching: boolean;
  journey?: BahnJourney;
  /** Letzte Prüfung (ISO) */
  lastChecked?: string;
  message?: string;
}

export interface BahnCommand {
  kind: 'search' | 'watch';
  from?: string;
  to: string;
  /** ISO-Datum/Zeit oder '' (jetzt) */
  when: string;
}

const cleanStation = (s: string) =>
  s
    .replace(/^(?:dem|der|den|das|die|einen|einem)\s+/i, '')
    .replace(/[?.!,]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, (c) => c.toUpperCase());

function parseWhen(text: string, now: Date): string {
  const t = text.toLowerCase();
  const timeM = t.match(/(?:um\s*)?(\d{1,2})[:.](\d{2})\s*(?:uhr)?/);
  const day = new Date(now);
  if (/\bmorgen\b/.test(t)) day.setDate(day.getDate() + 1);
  else if (/\bübermorgen\b/.test(t)) day.setDate(day.getDate() + 2);
  else if (!/\bheute\b/.test(t) && !timeM) return '';
  if (timeM) day.setHours(Math.min(23, Number(timeM[1])), Math.min(59, Number(timeM[2])), 0, 0);
  else if (/\bmorgen\b|\bübermorgen\b/.test(t)) day.setHours(8, 0, 0, 0);
  else return '';
  // Bereits vorbei (heute, Uhrzeit vergangen) → morgen zur gleichen Zeit
  if (day.getTime() < now.getTime() - 60_000 && !/\bmorgen\b|\bübermorgen\b/.test(t)) day.setDate(day.getDate() + 1);
  return day.toISOString();
}

/**
 * Bahn-Befehle verstehen:
 * „Zug von Beispielstadt nach Hannover morgen um 8:30“ · „Zug nach Hannover“ (Start = Heimatort) ·
 * „Überwache meinen Zug nach Hannover“ · „Überwache meinen Zug“ (zuletzt gesuchte Fahrt).
 */
export function parseBahnCommand(text: string, opts: { home?: string; now?: Date } = {}): BahnCommand | null {
  const now = opts.now ?? new Date();
  let t = text
    .trim()
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[?.!]+$/, '')
    .trim();
  if (!t || t.length > 160) return null;
  const low = t.toLowerCase();

  const watch = /^(?:überwache|beobachte|pass auf|warne mich(?:\s+bei)?)\b/.test(low) || /\büberwache meinen zug\b/.test(low);
  // Zeitangaben für die Stations-Erkennung entfernen, aber für when merken
  const when = parseWhen(t, now);
  t = t
    .replace(/\b(übermorgen|morgen|heute)\b/gi, ' ')
    .replace(/\bum\s*\d{1,2}[:.]\d{2}\s*(?:uhr)?\b/gi, ' ')
    .replace(/\b\d{1,2}[:.]\d{2}\s*uhr\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const vonNach = t.match(/\bvon\s+(.+?)\s+nach\s+(.+)$/i);
  if (vonNach) {
    const from = cleanStation(vonNach[1]);
    const to = cleanStation(vonNach[2]);
    if (from.length >= 2 && to.length >= 2) return { kind: watch ? 'watch' : 'search', from, to, when };
    return null;
  }
  const nach = t.match(/\bnach\s+(.+)$/i);
  const isBahn = /\b(zug|bahn|verbindung|fahre|fahren|reise)\b/i.test(low) || watch;
  if (nach && isBahn) {
    const to = cleanStation(nach[1]);
    if (to.length >= 2) return { kind: watch ? 'watch' : 'search', ...(opts.home ? { from: opts.home } : {}), to, when };
    return null;
  }
  if (watch && /\bzug\b/i.test(low)) return { kind: 'watch', to: '', when };
  return null;
}

const timeDe = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
};
const dayDe = (iso: string, now = new Date()) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const same = d.toDateString() === now.toDateString();
  const tom = new Date(now);
  tom.setDate(tom.getDate() + 1);
  if (same) return 'heute';
  if (d.toDateString() === tom.toDateString()) return 'morgen';
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
};

/** Eine Verbindung als deutscher Satz (Anzeige + Sprache) */
export function formatJourney(j: BahnJourney, now = new Date()): string {
  if (j.cancelled) return `Der Zug von ${j.from} nach ${j.to} um ${timeDe(j.departure)} fällt aus.`;
  const arrivalKnown = !!j.arrival && !Number.isNaN(Date.parse(j.arrival)) && j.arrival !== j.departure;
  const parts = [
    `${dayDe(j.departure, now)} um ${timeDe(j.departure)} ab ${j.from}${j.platform ? `, Gleis ${j.platform}` : ''}`,
    arrivalKnown ? `Ankunft ${timeDe(j.arrival)} in ${j.to}` : `nach ${j.to} (Ankunftszeit siehe Aushang)`,
    j.transfers === 0 ? 'ohne Umsteigen' : `${j.transfers} Umstieg${j.transfers > 1 ? 'e' : ''}`
  ];
  if (j.trains.length) parts.push(j.trains.join(' → '));
  if (j.delayMin >= 1) parts.push(`Verspätung ${j.delayMin} Minuten`);
  else if (j.delayMin <= -1) parts.push(`${Math.abs(j.delayMin)} Minuten früher`);
  else parts.push('pünktlich');
  return parts.join(' · ') + '.';
}

/** Mehrere Verbindungen als Antworttext (Chat + Sprache: erste ausführlich, Rest kurz) */
export function formatJourneys(list: BahnJourney[], now = new Date()): string {
  if (!list.length) return 'Ich habe keine Verbindung gefunden. Prüfe bitte die Stationsnamen oder die Uhrzeit.';
  const head = list[0];
  const lines = [`Verbindungen von ${head.from} nach ${head.to}:`];
  list.slice(0, 5).forEach((j, i) => lines.push(`${i + 1}. ${formatJourney(j, now)}`));
  return lines.join('\n');
}

/**
 * Änderung zwischen alter und neuer Lage derselben Fahrt → deutsche Meldung oder null.
 * Meldet: Ausfall, Verspätung ab 5 Minuten (oder Änderung um 5+ Minuten), Gleiswechsel.
 */
export function diffJourney(oldJ: BahnJourney, newJ: BahnJourney): string | null {
  if (!oldJ.cancelled && newJ.cancelled) return `Achtung: Dein Zug von ${newJ.from} nach ${newJ.to} um ${timeDe(newJ.departure)} fällt aus. Ich suche dir gern eine Alternative.`;
  if (oldJ.cancelled && !newJ.cancelled) return `Gute Nachricht: Dein Zug von ${newJ.from} nach ${newJ.to} um ${timeDe(newJ.departure)} fährt wieder.`;
  const dDelay = newJ.delayMin - oldJ.delayMin;
  if (newJ.delayMin >= 5 && (oldJ.delayMin < 5 || dDelay >= 5))
    return `Dein Zug nach ${newJ.to} hat jetzt ${newJ.delayMin} Minuten Verspätung. Neue Abfahrt ${timeDe(newJ.departure)}${newJ.platform ? `, Gleis ${newJ.platform}` : ''}.`;
  if (oldJ.delayMin >= 5 && newJ.delayMin < 5) return `Dein Zug nach ${newJ.to} ist wieder fast pünktlich (Verspätung ${Math.max(0, newJ.delayMin)} Minuten).`;
  if (oldJ.platform && newJ.platform && oldJ.platform !== newJ.platform)
    return `Gleiswechsel: Dein Zug nach ${newJ.to} fährt jetzt von Gleis ${newJ.platform} statt Gleis ${oldJ.platform}.`;
  return null;
}

/** Roh-Antwort der DB-API v6 (/journeys) → BahnJourney (reine Abbildung, testbar) */
export function mapApiJourney(raw: any, fromName: string, toName: string): BahnJourney | null {
  const legs: any[] = Array.isArray(raw?.legs) ? raw.legs.filter((l: any) => l && !l.walking) : [];
  if (!legs.length) return null;
  const first = legs[0];
  const last = legs[legs.length - 1];
  const dep = first.departure ?? first.plannedDeparture;
  const arr = last.arrival ?? last.plannedArrival;
  if (!dep || !arr) return null;
  const plannedDep = first.plannedDeparture ?? dep;
  const delayMin = Math.round((Date.parse(dep) - Date.parse(plannedDep)) / 60_000) || 0;
  const trains = legs.map((l: any) => String(l.line?.name ?? l.line?.productName ?? 'Zug')).filter(Boolean);
  const cancelled = legs.some((l: any) => l.cancelled === true);
  return {
    id: `${plannedDep}|${trains.join('-')}|${toName}`,
    from: String(first.origin?.name ?? fromName),
    to: String(last.destination?.name ?? toName),
    departure: dep,
    arrival: arr,
    delayMin,
    transfers: Math.max(0, legs.length - 1),
    ...(first.departurePlatform ? { platform: String(first.departurePlatform) } : {}),
    ...(cancelled ? { cancelled: true } : {}),
    trains,
    ...(first.origin?.id ? { fromId: String(first.origin.id) } : {}),
    ...(last.destination?.id ? { toId: String(last.destination.id) } : {})
  };
}

const normStation = (s: string) =>
  s
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/\bhbf\b/g, '')
    .replace(/[^a-z0-9]/g, '');

/**
 * Rückfall-Quelle DBF (dbf.finalrewind.org): Abfahrt → Direktverbindung, wenn das Ziel
 * auf der Route nach dem Startbahnhof liegt. Ankunftszeit kennt DBF nicht (arrival = '').
 */
export function mapDbfDeparture(raw: any, fromName: string, toName: string, day: Date): BahnJourney | null {
  const route: any[] = Array.isArray(raw?.route) ? raw.route : [];
  const names = route.map((r: any) => String(r?.name ?? ''));
  const fromIdx = names.findIndex((n) => normStation(n) === normStation(fromName) || normStation(n).includes(normStation(fromName)));
  const toIdx = names.findIndex((n, i) => i > Math.max(0, fromIdx) && (normStation(n) === normStation(toName) || normStation(n).startsWith(normStation(toName))));
  const destMatch = normStation(String(raw?.destination ?? '')).startsWith(normStation(toName));
  if (toIdx < 0 && !destMatch) return null;
  const dep = String(raw?.scheduledDeparture ?? '');
  const m = dep.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const d = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(m[1]), Number(m[2]), 0, 0);
  const train = String(raw?.train ?? 'Zug');
  const toStation = toIdx >= 0 ? names[toIdx] : String(raw?.destination ?? toName);
  return {
    id: `${d.toISOString()}|${train}|${toStation}`,
    from: fromIdx >= 0 ? names[fromIdx] : fromName,
    to: toStation,
    departure: d.toISOString(),
    arrival: '',
    delayMin: Number.isFinite(raw?.delayDeparture) ? Math.round(raw.delayDeparture) : 0,
    transfers: 0,
    ...(raw?.platform ? { platform: String(raw.platform) } : {}),
    ...(raw?.isCancelled === 1 || raw?.isCancelled === true ? { cancelled: true } : {}),
    trains: [train]
  };
}

/** Dieselbe Fahrt in einer neuen Liste finden (für die Überwachung) */
export function findSameJourney(list: BahnJourney[], ref: BahnJourney): BahnJourney | null {
  return list.find((j) => j.id === ref.id) ?? list.find((j) => j.trains.join('-') === ref.trains.join('-') && Math.abs(Date.parse(j.departure) - Date.parse(ref.departure)) < 30 * 60_000) ?? null;
}
