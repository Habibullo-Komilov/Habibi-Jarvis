/**
 * Gebetszeiten-Modul (Phase 7, v1.2.0) für Habibi Jarvis.
 * Reine Offline-Logik: astronomische Sonnenstands-Berechnung
 * (Julianisches Datum, Sonnendeklination, Zeitgleichung, Stundenwinkel)
 * ohne externe Pakete und ohne Netzaufrufe.
 *
 * Zeitzonen-Behandlung: Alle Funktionen arbeiten mit einem UTC-Offset
 * in Minuten (östlich von UTC positiv, z. B. MEZ = +60, MESZ = +120).
 * Der optionale Parameter `utcOffsetMinutes` macht das testbar und
 * unabhängig von der Maschinen-Zeitzone. Ohne Angabe wird der Offset
 * aus dem übergebenen Date-Objekt gelesen (`-date.getTimezoneOffset()`).
 * Das Kalenderdatum wird in dieser lokalen Zeitzone bestimmt, die
 * Ergebnis-Zeiten sind echte Date-Objekte (UTC-Zeitstempel), deren
 * lokale Uhrzeit dem Offset entspricht.
 */

export type PrayerMethod = 'MWL' | 'ISNA' | 'Egypt' | 'Diyanet';

export type AsrMethod = 'hanafi' | 'shafii';

export interface PrayerSettings {
  lat: number;
  lng: number;
  method: PrayerMethod;
  asr: AsrMethod;
  reminderEnabled: boolean;
  reminderMinutesBefore: number;
  soundEnabled: boolean;
}

/** Standard: Berlin (52.52, 13.405), MWL, hanafi, Erinnerung aus. */
export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  lat: 52.52,
  lng: 13.405,
  method: 'MWL',
  asr: 'hanafi',
  reminderEnabled: false,
  reminderMinutesBefore: 10,
  soundEnabled: false,
};

export type PrayerName = 'Fajr' | 'Shurooq' | 'Dhuhr' | 'Asr' | 'Maghrib' | 'Isha';

export interface PrayerTime {
  name: PrayerName;
  label: string;
  time: Date;
}

export interface PrayerDay {
  date: Date;
  times: PrayerTime[];
  /** true, wenn Fajr/Isha (oder Sonnenauf-/untergang) per Hochbreiten-Näherung bestimmt wurden. */
  approximated: boolean;
}

const LABELS: Record<PrayerName, string> = {
  Fajr: 'Fajr (Morgengebet)',
  Shurooq: 'Shurooq (Sonnenaufgang)',
  Dhuhr: 'Dhuhr (Mittagsgebet)',
  Asr: 'Asr (Nachmittagsgebet)',
  Maghrib: 'Maghrib (Abendgebet)',
  Isha: 'Isha (Nachtgebet)',
};

/** Dämmerungswinkel (Grad unter dem Horizont) je Methode: [Fajr, Isha]. */
const METHOD_ANGLES: Record<PrayerMethod, { fajr: number; isha: number }> = {
  MWL: { fajr: 18, isha: 17 },
  ISNA: { fajr: 15, isha: 15 },
  Egypt: { fajr: 19.5, isha: 17.5 },
  Diyanet: { fajr: 18, isha: 17 },
};

/** Schattenfaktor für Asr: hanafi = 2, shafii = 1. */
const ASR_FACTORS: Record<AsrMethod, number> = { hanafi: 2, shafii: 1 };

/** Sonnenhöhe für Auf-/Untergang (Refraktion + Sonnenradius). */
const SUN_ALTITUDE = -0.833;

const DEG = Math.PI / 180;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function fixAngle(a: number): number {
  return a - 360 * Math.floor(a / 360);
}

function fixHour(h: number): number {
  return h - 24 * Math.floor(h / 24);
}

/** Julianisches Datum für einen UTC-Zeitstempel (ms). */
function julianDate(utcMs: number): number {
  return utcMs / 86400000 + 2440587.5;
}

interface SunPosition {
  /** Sonnendeklination in Grad. */
  declination: number;
  /** Zeitgleichung in Stunden (wahre minus mittlere Sonnenzeit, Näherung nach USNO). */
  equationOfTime: number;
}

/**
 * Sonnenstand für ein Julianisches Datum (Näherungsformeln des
 * U.S. Naval Observatory, Genauigkeit ca. 1 Bogenminute – für
 * Gebetszeiten auf Minutenbasis ausreichend).
 */
function sunPosition(jd: number): SunPosition {
  const d = jd - 2451545.0; // Tage seit J2000.0
  const g = fixAngle(357.529 + 0.98560028 * d); // mittlere Anomalie
  const q = fixAngle(280.459 + 0.98564736 * d); // mittlere Länge
  const l = fixAngle(q + 1.915 * Math.sin(g * DEG) + 0.02 * Math.sin(2 * g * DEG)); // ekliptikale Länge
  const e = 23.439 - 0.00000036 * d; // Schiefe der Ekliptik
  const ra = Math.atan2(Math.cos(e * DEG) * Math.sin(l * DEG), Math.cos(l * DEG)) / DEG / 15; // Rektaszension (Stunden)
  const declination = Math.asin(Math.sin(e * DEG) * Math.sin(l * DEG)) / DEG;
  let eqt = q / 15 - ra;
  // Zeitgleichung auf [-12, 12] normalisieren.
  eqt = eqt - 24 * Math.round(eqt / 24);
  return { declination, equationOfTime: eqt };
}

/**
 * Stundenwinkel (in Stunden) für eine Sonnenhöhe `altitude` (Grad).
 * Gibt null zurück, wenn die Sonne diese Höhe an dem Tag nie erreicht
 * (Hochbreiten-Fall: keine ausreichende Dämmerung).
 */
function hourAngleHours(lat: number, declination: number, altitude: number): number | null {
  const cosH =
    (Math.sin(altitude * DEG) - Math.sin(lat * DEG) * Math.sin(declination * DEG)) /
    (Math.cos(lat * DEG) * Math.cos(declination * DEG));
  if (cosH < -1 || cosH > 1) return null;
  return Math.acos(cosH) / DEG / 15;
}

/** Asr-Sonnenhöhe aus dem Schattenfaktor. */
function asrAltitude(lat: number, declination: number, factor: number): number {
  return Math.atan(1 / (factor + Math.tan(Math.abs(lat - declination) * DEG))) / DEG;
}

interface DayParts {
  year: number;
  month: number; // 0-basiert
  day: number;
  utcOffsetMinutes: number;
}

/** Lokale Datumsteile eines Zeitstempels bei gegebenem Offset. */
function localParts(date: Date, utcOffsetMinutes?: number): DayParts {
  const offset = utcOffsetMinutes ?? -date.getTimezoneOffset();
  const shifted = new Date(date.getTime() + offset * 60000);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth(),
    day: shifted.getUTCDate(),
    utcOffsetMinutes: offset,
  };
}

/** UTC-Zeitstempel (ms) für lokale Mitternacht des angegebenen Tages. */
function localMidnightUtcMs(parts: DayParts): number {
  return Date.UTC(parts.year, parts.month, parts.day) - parts.utcOffsetMinutes * 60000;
}

/** Lokale Dezimalstunde → Date (auf die nächste Minute gerundet). */
function hourToDate(parts: DayParts, localHour: number): Date {
  const minutes = Math.round(localHour * 60);
  return new Date(localMidnightUtcMs(parts) + minutes * 60000);
}

interface RawTimes {
  fajr: number;
  shurooq: number;
  dhuhr: number;
  asr: number;
  maghrib: number;
  isha: number;
  approximated: boolean;
}

/**
 * Ein Berechnungslauf: Sonnenstand wird am jeweils geschätzten
 * Ereigniszeitpunkt ausgewertet (zwei Iterationen verfeinern das Ergebnis).
 */
function computeRaw(parts: DayParts, settings: PrayerSettings): RawTimes {
  const lat = clamp(settings.lat, -90, 90);
  const lng = clamp(settings.lng, -180, 180);
  const tzHours = parts.utcOffsetMinutes / 60;
  const angles = METHOD_ANGLES[settings.method];
  const asrFactor = ASR_FACTORS[settings.asr];
  const midnightUtcMs = localMidnightUtcMs(parts);

  // Startschätzung: lokaler Mittag.
  let guess: Record<keyof Omit<RawTimes, 'approximated'>, number> = {
    fajr: 5, shurooq: 6, dhuhr: 12, asr: 15, maghrib: 18, isha: 19,
  };
  let approximated = false;

  for (let iteration = 0; iteration < 2; iteration++) {
    const sunAt = (localHour: number): SunPosition =>
      sunPosition(julianDate(midnightUtcMs + localHour * 3600000));
    const noonSun = sunAt(guess.dhuhr);
    // Sonnenmittag in lokaler Uhrzeit: 12 − Zeitgleichung − Länge/15 + Zeitzone.
    const dhuhr = fixHour(12 - noonSun.equationOfTime - lng / 15 + tzHours);

    const event = (altitude: number, beforeNoon: boolean, atHour: number): number | null => {
      const sun = sunAt(atHour);
      const h = hourAngleHours(lat, sun.declination, altitude);
      if (h === null) return null;
      return beforeNoon ? dhuhr - h : dhuhr + h;
    };

    let shurooq = event(SUN_ALTITUDE, true, guess.shurooq);
    let maghrib = event(SUN_ALTITUDE, false, guess.maghrib);
    let fajr = event(-angles.fajr, true, guess.fajr);
    let isha = event(-angles.isha, false, guess.isha);
    const asrAlt = asrAltitude(lat, sunAt(guess.asr).declination, asrFactor);
    let asr = event(asrAlt, false, guess.asr);

    approximated = false;
    if (shurooq === null || maghrib === null) {
      // Polarer Tag/Nacht: ehrliche Näherung mit 12-Stunden-Tag um den Sonnenmittag.
      approximated = true;
      shurooq = dhuhr - 6;
      maghrib = dhuhr + 6;
    }
    if (asr === null) {
      approximated = true;
      asr = dhuhr + (maghrib - dhuhr) / 2;
    }
    // Hochbreiten-Fallback (winkelbasierte Nachtteilung):
    // Fajr/Isha liegen um (Winkel/60) der Nacht vor Sonnenauf- bzw. nach Sonnenuntergang.
    const nightLength = 24 - (maghrib - shurooq);
    if (fajr === null) {
      approximated = true;
      fajr = shurooq - (angles.fajr / 60) * nightLength;
    }
    if (isha === null) {
      approximated = true;
      isha = maghrib + (angles.isha / 60) * nightLength;
    }

    guess = { fajr, shurooq, dhuhr, asr, maghrib, isha };
  }

  return { ...guess, approximated };
}

/**
 * Berechnet alle sechs Zeiten eines Tages (Fajr, Shurooq, Dhuhr, Asr,
 * Maghrib, Isha) in lokaler Zeit. `utcOffsetMinutes` optional
 * (Default: Offset des übergebenen Datums).
 */
export function computePrayerDay(date: Date, settings: PrayerSettings, utcOffsetMinutes?: number): PrayerDay {
  const parts = localParts(date, utcOffsetMinutes);
  const raw = computeRaw(parts, settings);
  const mk = (name: PrayerName, hour: number): PrayerTime => ({
    name,
    label: LABELS[name],
    time: hourToDate(parts, hour),
  });
  return {
    date: new Date(localMidnightUtcMs(parts)),
    times: [
      mk('Fajr', raw.fajr),
      mk('Shurooq', raw.shurooq),
      mk('Dhuhr', raw.dhuhr),
      mk('Asr', raw.asr),
      mk('Maghrib', raw.maghrib),
      mk('Isha', raw.isha),
    ],
    approximated: raw.approximated,
  };
}

/**
 * Nächstes der fünf Gebete (ohne Shurooq) ab `now`; nach Isha ist es
 * Fajr des Folgetags. `inMinutes` ist auf ganze Minuten gerundet.
 */
export function nextPrayer(
  now: Date,
  settings: PrayerSettings,
  utcOffsetMinutes?: number,
): { prayer: PrayerTime; inMinutes: number } | null {
  const prayersOf = (day: PrayerDay): PrayerTime[] => day.times.filter((t) => t.name !== 'Shurooq');
  const today = computePrayerDay(now, settings, utcOffsetMinutes);
  for (const prayer of prayersOf(today)) {
    if (prayer.time.getTime() > now.getTime()) {
      return { prayer, inMinutes: Math.round((prayer.time.getTime() - now.getTime()) / 60000) };
    }
  }
  const tomorrow = computePrayerDay(new Date(now.getTime() + 86400000), settings, utcOffsetMinutes);
  const fajr = prayersOf(tomorrow)[0];
  if (!fajr) return null;
  return { prayer: fajr, inMinutes: Math.round((fajr.time.getTime() - now.getTime()) / 60000) };
}

/** Deutscher Countdown-Text: „jetzt", „in 5 Min.", „in 2 Std. 15 Min.". */
export function formatCountdown(inMinutes: number): string {
  const total = Math.round(inMinutes);
  if (total <= 0) return 'jetzt';
  if (total < 60) return `in ${total} Min.`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes === 0 ? `in ${hours} Std.` : `in ${hours} Std. ${minutes} Min.`;
}

/** Uhrzeit als „HH:MM" in der angegebenen lokalen Zeitzone. */
export function formatClockTime(time: Date, utcOffsetMinutes?: number): string {
  const offset = utcOffsetMinutes ?? -time.getTimezoneOffset();
  const shifted = new Date(time.getTime() + offset * 60000);
  const hh = String(shifted.getUTCHours()).padStart(2, '0');
  const mm = String(shifted.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Freundliche Antwort auf eine Salam-Begrüßung, inkl. nächstem Gebet.
 * Respektvoll und neutral, ohne Belehrung.
 */
export function salamReply(now: Date, settings: PrayerSettings, name = 'Alex', utcOffsetMinutes?: number): string {
  const next = nextPrayer(now, settings, utcOffsetMinutes);
  if (!next) return `Wa alaikum assalam, ${name}.`;
  const clock = formatClockTime(next.prayer.time, utcOffsetMinutes);
  const countdown = formatCountdown(next.inMinutes);
  const when = countdown === 'jetzt' ? 'jetzt' : `(${countdown})`;
  return `Wa alaikum assalam, ${name}. Das nächste Gebet ist ${next.prayer.name} um ${clock} Uhr ${when}.`;
}

/** Erkennt Salam-Begrüßungen (case-insensitiv, mit Wortgrenzen). */
export function isSalamGreeting(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!normalized) return false;
  const pattern =
    /\b(assalamu\s?alaikum|assalamu\s?aleykum|salamun\s?alaikum|selamun\s?aleykum|salam\s?alaikum|salam\s?aleikum|salam\s?aleykum|alaikum\s?assalam|salam|selam)\b/u;
  return pattern.test(normalized);
}

/**
 * Fällige Erinnerung: gibt das nächste Gebet zurück, wenn Erinnerungen
 * aktiviert sind und es in höchstens `reminderMinutesBefore` Minuten beginnt.
 */
export function dueReminder(now: Date, settings: PrayerSettings, utcOffsetMinutes?: number): PrayerTime | null {
  if (!settings.reminderEnabled) return null;
  const next = nextPrayer(now, settings, utcOffsetMinutes);
  if (!next) return null;
  return next.inMinutes >= 0 && next.inMinutes <= settings.reminderMinutesBefore ? next.prayer : null;
}
