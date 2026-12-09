import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  extractPlace,
  forecastUrl,
  geoUrl,
  isWeatherQuestion,
  mapForecast,
  mapPlaces,
  WeatherService,
  weatherForPrompt,
  wmo
} from '../src/main/weather';
import { systemPrompt } from '../src/main/providers';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS, type WeatherPlace } from '../src/shared/types';

const BERLIN: WeatherPlace = { name: 'Berlin', admin: 'Land Berlin', country: 'Deutschland', latitude: 52.52, longitude: 13.41 };

/** Beispielantwort im Format von Open-Meteo (gekürzt) */
const FORECAST = {
  current: { time: '2026-11-24T08:00', temperature_2m: 3.4, apparent_temperature: 0.2, relative_humidity_2m: 88, weather_code: 61, is_day: 1, wind_speed_10m: 14.6 },
  hourly: {
    time: Array.from({ length: 24 }, (_, i) => `2026-11-24T${String(i).padStart(2, '0')}:00`),
    temperature_2m: Array.from({ length: 24 }, (_, i) => i / 2),
    weather_code: Array.from({ length: 24 }, (_, i) => (i < 12 ? 61 : 3)),
    precipitation_probability: Array.from({ length: 24 }, () => 70),
    is_day: Array.from({ length: 24 }, (_, i) => (i >= 7 && i < 17 ? 1 : 0))
  },
  daily: {
    time: ['2026-11-24', '2026-11-25', '2026-11-26'],
    weather_code: [61, 3, 0],
    temperature_2m_max: [5.2, 6.8, 8.1],
    temperature_2m_min: [1.1, 0.4, -1.6],
    precipitation_probability_max: [80, 20, 0],
    sunrise: ['2026-11-24T07:42', '2026-11-25T07:44', '2026-11-26T07:45'],
    sunset: ['2026-11-24T15:58', '2026-11-25T15:57', '2026-11-26T15:56']
  }
};

describe('Wetter: Open-Meteo', () => {
  it('Wettercodes → deutscher Text und Symbol, nachts Mond', () => {
    expect(wmo(0)).toEqual({ text: 'Sonnig', icon: '☀️' });
    expect(wmo(0, false)).toEqual({ text: 'Klar', icon: '🌙' });
    expect(wmo(63).text).toBe('Regen');
    expect(wmo(95).text).toBe('Gewitter');
    expect(wmo(1234).text).toBe('Unbekannt');
  });

  it('Adressen: Ort ist kodiert, deutsche Namen, kein Schlüssel', () => {
    expect(geoUrl('München')).toBe('https://geocoding-api.open-meteo.com/v1/search?name=M%C3%BCnchen&count=5&language=de&format=json');
    const u = new URL(forecastUrl(BERLIN));
    expect(u.host).toBe('api.open-meteo.com');
    expect(u.searchParams.get('latitude')).toBe('52.52');
    expect(u.searchParams.get('timezone')).toBe('auto');
    expect(u.search).not.toMatch(/key|appid/i);
  });

  it('Ortssuche → Orte mit Region und Land', () => {
    expect(mapPlaces({ results: [{ name: 'Berlin', admin1: 'Land Berlin', country: 'Deutschland', latitude: 52.52, longitude: 13.41 }] })).toEqual([BERLIN]);
    expect(mapPlaces({})).toEqual([]);
  });

  it('Vorhersage → Bericht: jetzt, 12 Stunden ab jetzt, Tage', () => {
    const r = mapForecast(FORECAST, BERLIN, new Date('2026-11-24T08:10:00'));
    expect(r.current).toMatchObject({ temp: 3, feelsLike: 0, wind: 15, text: 'Leichter Regen', humidity: 88 });
    expect(r.hours).toHaveLength(12);
    expect(r.hours[0].time).toBe('08:00');
    expect(r.days.map((d) => [d.min, d.max, d.text])).toEqual([
      [1, 5, 'Leichter Regen'],
      [0, 7, 'Bedeckt'],
      [-2, 8, 'Sonnig']
    ]);
    expect(r.days[0].sunset).toBe('15:58');
  });

  it('Text für die KI enthält echte Werte und Quelle', () => {
    const now = new Date('2026-11-24T08:10:00');
    const r = mapForecast(FORECAST, BERLIN, now);
    const t = weatherForPrompt(r, now);
    expect(t).toContain('Berlin, Land Berlin, Deutschland');
    expect(t).toContain('Open-Meteo');
    expect(t).toContain('Jetzt: 3 °C (gefühlt 0 °C), Leichter Regen');
    expect(t).toContain('morgen 0–7 °C, Bedeckt');
    expect(weatherForPrompt(r, new Date('2026-11-24T12:00:00'))).toContain('ÄLTERE Daten');
    expect(systemPrompt('Alex', now, false, t)).toContain('ECHTEN, aktuellen Daten');
  });
});

describe('Wetterfragen erkennen', () => {
  it('erkennt Wetterfragen, aber keine normalen Sätze', () => {
    expect(isWeatherQuestion('Wie wird das Wetter morgen?')).toBe(true);
    expect(isWeatherQuestion('Brauche ich heute einen Regenschirm?')).toBe(true);
    expect(isWeatherQuestion("What's the weather in London?")).toBe(true);
    expect(isWeatherQuestion('Erkläre mir Photosynthese.')).toBe(false);
  });
  it('liest den Ort aus der Frage, sonst Wohnort', () => {
    expect(extractPlace('Wie ist das Wetter in Berlin morgen?')).toBe('Berlin');
    expect(extractPlace('Regnet es heute in Frankfurt am Main?')).toBe('Frankfurt');
    expect(extractPlace('Wetter für Duschanbe')).toBe('Duschanbe');
    expect(extractPlace('Wie warm wird es morgen?')).toBeNull();
    expect(extractPlace('Wie viel Grad sind es in Grad Celsius?')).toBeNull();
  });
});

describe('Wetter-Dienst: Zwischenspeicher und offline', () => {
  it('lädt einmal, nutzt dann den Zwischenspeicher; ohne Internet die letzten Daten (markiert)', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jw-')), 'weather-cache.json');
    let calls = 0;
    let offline = false;
    const fn = (async () => {
      calls++;
      if (offline) throw new TypeError('fetch failed');
      return Response.json(FORECAST);
    }) as typeof fetch;
    const svc = new WeatherService(fn, file, 15 * 60_000);
    const t0 = Date.parse('2026-11-24T08:10:00');
    const a = await svc.get(BERLIN, false, t0);
    await svc.get(BERLIN, false, t0 + 60_000);
    expect(calls).toBe(1);
    offline = true;
    const b = await svc.get(BERLIN, false, t0 + 60 * 60_000);
    expect(b.stale).toBe(true);
    expect(b.current.temp).toBe(a.current.temp);
    // neuer Start der App: Daten aus der Datei
    const svc2 = new WeatherService(fn, file);
    expect((await svc2.get(BERLIN, true)).stale).toBe(true);
  });

  it('ohne Internet und ohne gespeicherte Daten → verständliche Meldung', async () => {
    const svc = new WeatherService((async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch);
    await expect(svc.get(BERLIN)).rejects.toThrow(/keine Internetverbindung/);
    await expect(svc.search('Berlin')).rejects.toThrow(/keine Internetverbindung/);
  });

  it('Einstellung Wohnort: ungültige Werte werden verworfen', () => {
    expect(DEFAULT_SETTINGS.weatherPlace).toBeNull();
    expect(mergeSettings(DEFAULT_SETTINGS, { weatherPlace: BERLIN }).weatherPlace).toEqual(BERLIN);
    expect(mergeSettings(DEFAULT_SETTINGS, { weatherPlace: { name: 'X' } as any }).weatherPlace).toBeNull();
  });
});
