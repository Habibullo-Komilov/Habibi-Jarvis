import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRAYER_SETTINGS,
  computePrayerDay,
  dueReminder,
  formatClockTime,
  formatCountdown,
  isSalamGreeting,
  nextPrayer,
  salamReply,
  type PrayerDay,
  type PrayerName,
  type PrayerSettings,
} from '../src/shared/prayerTimes.js';

const CET = 60; // MEZ
const CEST = 120; // MESZ

/** Lokales Datum als Date (UTC-Zeitstempel) bei gegebenem Offset. */
function localDate(year: number, month: number, day: number, hour: number, minute: number, offset: number): Date {
  return new Date(Date.UTC(year, month, day, hour, minute) - offset * 60000);
}

/** Minuten seit lokaler Mitternacht. */
function minutesOfDay(time: Date, offset: number): number {
  const shifted = new Date(time.getTime() + offset * 60000);
  return shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
}

function timeOf(day: PrayerDay, name: PrayerName): Date {
  const found = day.times.find((t) => t.name === name);
  if (!found) throw new Error(`Zeit ${name} fehlt`);
  return found.time;
}

function minutes(day: PrayerDay, name: PrayerName, offset: number): number {
  return minutesOfDay(timeOf(day, name), offset);
}

const hamelnDec = (): PrayerDay =>
  computePrayerDay(localDate(2026, 11, 9, 12, 0, CET), DEFAULT_PRAYER_SETTINGS, CET);
const hamelnJun = (): PrayerDay =>
  computePrayerDay(localDate(2026, 5, 21, 12, 0, CEST), DEFAULT_PRAYER_SETTINGS, CEST);

describe('DEFAULT_PRAYER_SETTINGS', () => {
  it('ist Berlin, MWL, hanafi, Erinnerung und Ton aus', () => {
    expect(DEFAULT_PRAYER_SETTINGS.lat).toBeCloseTo(52.52, 3);
    expect(DEFAULT_PRAYER_SETTINGS.lng).toBeCloseTo(13.405, 3);
    expect(DEFAULT_PRAYER_SETTINGS.method).toBe('MWL');
    expect(DEFAULT_PRAYER_SETTINGS.asr).toBe('hanafi');
    expect(DEFAULT_PRAYER_SETTINGS.reminderEnabled).toBe(false);
    expect(DEFAULT_PRAYER_SETTINGS.reminderMinutesBefore).toBe(10);
    expect(DEFAULT_PRAYER_SETTINGS.soundEnabled).toBe(false);
  });
});

describe('computePrayerDay – Berlin 2026-12-09 (MEZ)', () => {
  it('liefert sechs Zeiten in der Reihenfolge Fajr<Shurooq<Dhuhr<Asr<Maghrib<Isha', () => {
    const day = hamelnDec();
    expect(day.times.map((t) => t.name)).toEqual(['Fajr', 'Shurooq', 'Dhuhr', 'Asr', 'Maghrib', 'Isha']);
    for (let i = 1; i < day.times.length; i++) {
      expect(day.times[i]!.time.getTime()).toBeGreaterThan(day.times[i - 1]!.time.getTime());
    }
  });

  it('jede Zeit hat ein deutsches Label', () => {
    for (const t of hamelnDec().times) {
      expect(t.label.length).toBeGreaterThan(0);
      expect(t.label).toContain(t.name);
    }
  });

  it('Sonnenaufgang und -untergang liegen im plausiblen Dezember-Fenster', () => {
    const day = hamelnDec();
    // Berlin, 9. Dezember: Sonnenaufgang ca. 08:05, Sonnenuntergang ca. 15:52
    expect(minutes(day, 'Shurooq', CET)).toBeGreaterThanOrEqual(7 * 60 + 55);
    expect(minutes(day, 'Shurooq', CET)).toBeLessThanOrEqual(8 * 60 + 15);
    expect(minutes(day, 'Maghrib', CET)).toBeGreaterThanOrEqual(15 * 60 + 42);
    expect(minutes(day, 'Maghrib', CET)).toBeLessThanOrEqual(16 * 60 + 2);
  });

  it('Dhuhr liegt nahe am Sonnenmittag (zwischen 11:30 und 13:30, ca. 11:59)', () => {
    const day = hamelnDec();
    const dhuhr = minutes(day, 'Dhuhr', CET);
    expect(dhuhr).toBeGreaterThanOrEqual(11 * 60 + 30);
    expect(dhuhr).toBeLessThanOrEqual(13 * 60 + 30);
    expect(dhuhr).toBeGreaterThanOrEqual(11 * 60 + 50);
    expect(dhuhr).toBeLessThanOrEqual(12 * 60 + 10);
  });

  it('Dhuhr ist ungefähr die Mitte zwischen Sonnenauf- und -untergang', () => {
    const day = hamelnDec();
    const mid = (minutes(day, 'Shurooq', CET) + minutes(day, 'Maghrib', CET)) / 2;
    expect(Math.abs(minutes(day, 'Dhuhr', CET) - mid)).toBeLessThanOrEqual(3);
  });

  it('Fajr und Isha liegen im plausiblen Dämmerungsfenster', () => {
    const day = hamelnDec();
    expect(minutes(day, 'Fajr', CET)).toBeGreaterThanOrEqual(5 * 60 + 45);
    expect(minutes(day, 'Fajr', CET)).toBeLessThanOrEqual(6 * 60 + 10);
    expect(minutes(day, 'Isha', CET)).toBeGreaterThanOrEqual(17 * 60 + 40);
    expect(minutes(day, 'Isha', CET)).toBeLessThanOrEqual(18 * 60 + 5);
  });

  it('im Dezember ist keine Näherung nötig', () => {
    expect(hamelnDec().approximated).toBe(false);
  });
});

describe('computePrayerDay – Berlin 2026-06-21 (MESZ, Sommersonnenwende)', () => {
  it('Reihenfolge bleibt Fajr<Shurooq<Dhuhr<Asr<Maghrib<Isha', () => {
    const day = hamelnJun();
    for (let i = 1; i < day.times.length; i++) {
      expect(day.times[i]!.time.getTime()).toBeGreaterThan(day.times[i - 1]!.time.getTime());
    }
  });

  it('langer Tag: Sonnenaufgang ca. 04:43, Sonnenuntergang ca. 21:33', () => {
    const day = hamelnJun();
    expect(minutes(day, 'Shurooq', CEST)).toBeGreaterThanOrEqual(4 * 60 + 35);
    expect(minutes(day, 'Shurooq', CEST)).toBeLessThanOrEqual(4 * 60 + 55);
    expect(minutes(day, 'Maghrib', CEST)).toBeGreaterThanOrEqual(21 * 60 + 25);
    expect(minutes(day, 'Maghrib', CEST)).toBeLessThanOrEqual(21 * 60 + 45);
  });

  it('Dhuhr liegt am frühen Nachmittag (ca. 13:08 MESZ)', () => {
    const dhuhr = minutes(hamelnJun(), 'Dhuhr', CEST);
    expect(dhuhr).toBeGreaterThanOrEqual(13 * 60);
    expect(dhuhr).toBeLessThanOrEqual(13 * 60 + 20);
  });

  it('Fajr/Isha sind wegen fehlender Dämmerung als Näherung markiert', () => {
    const day = hamelnJun();
    expect(day.approximated).toBe(true);
    // Winkelbasierte Nachtteilung: Fajr deutlich vor Sonnenaufgang, Isha nach Sonnenuntergang.
    expect(minutes(day, 'Shurooq', CEST) - minutes(day, 'Fajr', CEST)).toBeGreaterThanOrEqual(60);
    expect(minutes(day, 'Isha', CEST) - minutes(day, 'Maghrib', CEST)).toBeGreaterThanOrEqual(60);
  });
});

describe('Methoden und Asr', () => {
  it('Hanafi-Asr ist später als Shafi‘i-Asr (Dezember)', () => {
    const hanafi = hamelnDec();
    const shafii = computePrayerDay(
      localDate(2026, 11, 9, 12, 0, CET),
      { ...DEFAULT_PRAYER_SETTINGS, asr: 'shafii' },
      CET,
    );
    expect(minutes(hanafi, 'Asr', CET)).toBeGreaterThan(minutes(shafii, 'Asr', CET) + 10);
  });

  it('Hanafi-Asr ist auch im Juni später als Shafi‘i-Asr', () => {
    const hanafi = hamelnJun();
    const shafii = computePrayerDay(
      localDate(2026, 5, 21, 12, 0, CEST),
      { ...DEFAULT_PRAYER_SETTINGS, asr: 'shafii' },
      CEST,
    );
    expect(minutes(hanafi, 'Asr', CEST)).toBeGreaterThan(minutes(shafii, 'Asr', CEST) + 10);
  });

  it('Fajr: Egypt (19,5°) früher als MWL (18°) früher als ISNA (15°)', () => {
    const at = (method: PrayerSettings['method']): number =>
      minutes(
        computePrayerDay(localDate(2026, 11, 9, 12, 0, CET), { ...DEFAULT_PRAYER_SETTINGS, method }, CET),
        'Fajr',
        CET,
      );
    expect(at('Egypt')).toBeLessThan(at('MWL'));
    expect(at('MWL')).toBeLessThan(at('ISNA'));
  });

  it('Isha: ISNA (15°) früher als MWL (17°) früher als Egypt (17,5°)', () => {
    const at = (method: PrayerSettings['method']): number =>
      minutes(
        computePrayerDay(localDate(2026, 11, 9, 12, 0, CET), { ...DEFAULT_PRAYER_SETTINGS, method }, CET),
        'Isha',
        CET,
      );
    expect(at('ISNA')).toBeLessThan(at('MWL'));
    expect(at('MWL')).toBeLessThan(at('Egypt'));
  });

  it('Diyanet (18°/17°) liefert dieselben Fajr/Isha wie MWL', () => {
    const diyanet = computePrayerDay(
      localDate(2026, 11, 9, 12, 0, CET),
      { ...DEFAULT_PRAYER_SETTINGS, method: 'Diyanet' },
      CET,
    );
    const mwl = hamelnDec();
    expect(minutes(diyanet, 'Fajr', CET)).toBe(minutes(mwl, 'Fajr', CET));
    expect(minutes(diyanet, 'Isha', CET)).toBe(minutes(mwl, 'Isha', CET));
  });

  it('östlicherer Ort (Warschau, 21° Ost) hat früheren Dhuhr als Berlin', () => {
    const berlin = computePrayerDay(
      localDate(2026, 11, 9, 12, 0, CET),
      { ...DEFAULT_PRAYER_SETTINGS, lat: 52.23, lng: 21.01 },
      CET,
    );
    const diff = minutes(hamelnDec(), 'Dhuhr', CET) - minutes(berlin, 'Dhuhr', CET);
    expect(diff).toBeGreaterThanOrEqual(27); // ca. 7,6° Länge ≈ 30 Minuten
    expect(diff).toBeLessThanOrEqual(34);
  });
});

describe('nextPrayer', () => {
  it('morgens vor Fajr ist Fajr das nächste Gebet', () => {
    const now = localDate(2026, 11, 9, 5, 0, CET);
    const next = nextPrayer(now, DEFAULT_PRAYER_SETTINGS, CET);
    expect(next?.prayer.name).toBe('Fajr');
    expect(next?.inMinutes).toBeGreaterThan(45);
    expect(next?.inMinutes).toBeLessThan(75);
  });

  it('Shurooq wird übersprungen: nach Fajr folgt Dhuhr', () => {
    const now = localDate(2026, 11, 9, 7, 0, CET); // nach Fajr (06:14), vor Sonnenaufgang
    const next = nextPrayer(now, DEFAULT_PRAYER_SETTINGS, CET);
    expect(next?.prayer.name).toBe('Dhuhr');
  });

  it('nachmittags folgt Asr, inMinutes stimmt mit der Zeitdifferenz überein', () => {
    const now = localDate(2026, 11, 9, 13, 0, CET);
    const next = nextPrayer(now, DEFAULT_PRAYER_SETTINGS, CET);
    expect(next?.prayer.name).toBe('Asr');
    const expected = Math.round((timeOf(hamelnDec(), 'Asr').getTime() - now.getTime()) / 60000);
    expect(next?.inMinutes).toBe(expected);
  });

  it('nach Isha ist Fajr des Folgetags das nächste Gebet (über Mitternacht)', () => {
    const now = localDate(2026, 11, 9, 22, 30, CET);
    const next = nextPrayer(now, DEFAULT_PRAYER_SETTINGS, CET);
    expect(next?.prayer.name).toBe('Fajr');
    expect(next!.prayer.time.getTime()).toBeGreaterThan(now.getTime());
    expect(minutesOfDay(next!.prayer.time, CET)).toBeGreaterThanOrEqual(5 * 60 + 45);
    expect(minutesOfDay(next!.prayer.time, CET)).toBeLessThanOrEqual(6 * 60 + 10);
    expect(next?.inMinutes).toBeGreaterThan(7 * 60);
  });
});

describe('formatCountdown', () => {
  it('0 oder negativ → „jetzt"', () => {
    expect(formatCountdown(0)).toBe('jetzt');
    expect(formatCountdown(-5)).toBe('jetzt');
  });

  it('unter einer Stunde → Minuten', () => {
    expect(formatCountdown(1)).toBe('in 1 Min.');
    expect(formatCountdown(5)).toBe('in 5 Min.');
    expect(formatCountdown(59)).toBe('in 59 Min.');
  });

  it('ab einer Stunde → Stunden und Minuten', () => {
    expect(formatCountdown(60)).toBe('in 1 Std.');
    expect(formatCountdown(65)).toBe('in 1 Std. 5 Min.');
    expect(formatCountdown(135)).toBe('in 2 Std. 15 Min.');
    expect(formatCountdown(600)).toBe('in 10 Std.');
  });
});

describe('isSalamGreeting', () => {
  it('erkennt gängige Begrüßungen', () => {
    expect(isSalamGreeting('Salam')).toBe(true);
    expect(isSalamGreeting('salam!')).toBe(true);
    expect(isSalamGreeting('Selam')).toBe(true);
    expect(isSalamGreeting('Assalamu alaikum')).toBe(true);
    expect(isSalamGreeting('assalamualaikum Bruder')).toBe(true);
    expect(isSalamGreeting('Salam aleikum, wie geht es dir?')).toBe(true);
    expect(isSalamGreeting('Wa alaikum assalam')).toBe(true);
  });

  it('lehnt andere Texte ab (Wortgrenzen)', () => {
    expect(isSalamGreeting('Hallo')).toBe(false);
    expect(isSalamGreeting('Salami ist lecker')).toBe(false);
    expect(isSalamGreeting('Salamander')).toBe(false);
    expect(isSalamGreeting('Wie spät ist es?')).toBe(false);
    expect(isSalamGreeting('')).toBe(false);
  });
});

describe('salamReply', () => {
  it('enthält Begrüßung, Namen, nächstes Gebet und Uhrzeit', () => {
    const now = localDate(2026, 11, 9, 13, 0, CET); // nächstes Gebet: Asr 14:05
    const reply = salamReply(now, DEFAULT_PRAYER_SETTINGS, 'Alex', CET);
    expect(reply).toContain('Wa alaikum assalam, Alex.');
    expect(reply).toContain('Asr');
    expect(reply).toContain('14:05 Uhr');
    expect(reply).toContain('in 1 Std. 5 Min.');
  });

  it('nutzt Alex als Standardnamen', () => {
    const reply = salamReply(localDate(2026, 11, 9, 13, 0, CET), DEFAULT_PRAYER_SETTINGS, undefined, CET);
    expect(reply).toContain('Alex');
  });

  it('abends nennt sie Fajr des Folgetags', () => {
    const reply = salamReply(localDate(2026, 11, 9, 22, 30, CET), DEFAULT_PRAYER_SETTINGS, 'Alex', CET);
    expect(reply).toContain('Fajr');
  });
});

describe('dueReminder', () => {
  const withReminder: PrayerSettings = { ...DEFAULT_PRAYER_SETTINGS, reminderEnabled: true, reminderMinutesBefore: 10 };

  it('ohne aktivierte Erinnerung immer null', () => {
    const now = localDate(2026, 11, 9, 14, 1, CET); // 4 Min. vor Asr
    expect(dueReminder(now, DEFAULT_PRAYER_SETTINGS, CET)).toBeNull();
  });

  it('innerhalb des Zeitfensters wird das Gebet zurückgegeben', () => {
    const now = localDate(2026, 11, 9, 14, 1, CET); // Asr 14:05
    expect(dueReminder(now, withReminder, CET)?.name).toBe('Asr');
  });

  it('genau an der Fenstergrenze (10 Minuten vorher) fällig', () => {
    const now = localDate(2026, 11, 9, 13, 55, CET);
    expect(dueReminder(now, withReminder, CET)?.name).toBe('Asr');
  });

  it('außerhalb des Zeitfensters null', () => {
    const now = localDate(2026, 11, 9, 13, 0, CET); // 65 Min. vor Asr
    expect(dueReminder(now, withReminder, CET)).toBeNull();
  });
});

describe('formatClockTime', () => {
  it('formatiert HH:MM in der angegebenen Zeitzone', () => {
    const day = hamelnDec();
    expect(formatClockTime(timeOf(day, 'Dhuhr'), CET)).toBe('11:59');
    expect(formatClockTime(timeOf(day, 'Fajr'), CET)).toMatch(/^\d{2}:\d{2}$/);
  });
});
