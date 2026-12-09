// Wetter über Open-Meteo (https://open-meteo.com) – kostenlos, ohne Anmeldung und ohne API-Schlüssel.
// Wetterdaten: Open-Meteo, Lizenz CC BY 4.0 (Quellenangabe wird angezeigt).
// Es werden nur Ortsname bzw. Koordinaten gesendet – keine Gesprächsinhalte.
import fs from 'node:fs';
import path from 'node:path';
import type { FetchFn } from './providers/types';
import type { WeatherDay, WeatherHour, WeatherPlace, WeatherReport } from '../shared/types';
import { readJsonFile } from './safeWrite';

export const GEO_URL = 'https://geocoding-api.open-meteo.com/v1/search';
export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';

/** WMO-Wettercodes → deutscher Text + Symbol (Tag/Nacht). */
export function wmo(code: number, isDay = true): { text: string; icon: string } {
  const c = Number(code);
  if (c === 0) return { text: isDay ? 'Sonnig' : 'Klar', icon: isDay ? '☀️' : '🌙' };
  if (c === 1) return { text: isDay ? 'Überwiegend sonnig' : 'Überwiegend klar', icon: isDay ? '🌤️' : '🌙' };
  if (c === 2) return { text: 'Teilweise bewölkt', icon: '⛅' };
  if (c === 3) return { text: 'Bedeckt', icon: '☁️' };
  if (c === 45 || c === 48) return { text: 'Nebel', icon: '🌫️' };
  if (c >= 51 && c <= 55) return { text: 'Nieselregen', icon: '🌦️' };
  if (c === 56 || c === 57) return { text: 'Gefrierender Nieselregen', icon: '🌧️' };
  if (c === 61) return { text: 'Leichter Regen', icon: '🌦️' };
  if (c === 63) return { text: 'Regen', icon: '🌧️' };
  if (c === 65) return { text: 'Starker Regen', icon: '🌧️' };
  if (c === 66 || c === 67) return { text: 'Gefrierender Regen', icon: '🌧️' };
  if (c === 71) return { text: 'Leichter Schneefall', icon: '🌨️' };
  if (c === 73) return { text: 'Schneefall', icon: '🌨️' };
  if (c === 75) return { text: 'Starker Schneefall', icon: '❄️' };
  if (c === 77) return { text: 'Schneegriesel', icon: '🌨️' };
  if (c >= 80 && c <= 82) return { text: c === 82 ? 'Heftige Regenschauer' : 'Regenschauer', icon: '🌦️' };
  if (c === 85 || c === 86) return { text: 'Schneeschauer', icon: '🌨️' };
  if (c === 95) return { text: 'Gewitter', icon: '⛈️' };
  if (c === 96 || c === 99) return { text: 'Gewitter mit Hagel', icon: '⛈️' };
  return { text: 'Unbekannt', icon: '🌡️' };
}

export function geoUrl(name: string, count = 5) {
  return `${GEO_URL}?name=${encodeURIComponent(name.trim())}&count=${count}&language=de&format=json`;
}

export function forecastUrl(p: Pick<WeatherPlace, 'latitude' | 'longitude'>) {
  const q = new URLSearchParams({
    latitude: String(p.latitude),
    longitude: String(p.longitude),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m',
    hourly: 'temperature_2m,weather_code,precipitation_probability,is_day',
    daily: 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset',
    timezone: 'auto',
    forecast_days: '7'
  });
  return `${FORECAST_URL}?${q.toString()}`;
}

/** Antwort der Ortssuche → Orte */
export function mapPlaces(json: any): WeatherPlace[] {
  return (json?.results ?? []).map((r: any) => ({
    name: String(r.name),
    admin: r.admin1 ? String(r.admin1) : undefined,
    country: r.country ? String(r.country) : undefined,
    latitude: Number(r.latitude),
    longitude: Number(r.longitude)
  }));
}

/** Antwort der Vorhersage → kompakter Bericht (nächste 12 Stunden, 7 Tage). */
export function mapForecast(json: any, place: WeatherPlace, now = new Date()): WeatherReport {
  const cur = json.current ?? {};
  const isDay = cur.is_day !== 0;
  const c = wmo(cur.weather_code, isDay);
  const h = json.hourly ?? {};
  const times: string[] = h.time ?? [];
  // Erste Stunde ab der aktuellen (Ortszeit kommt als „YYYY-MM-DDTHH:MM“, Vergleich über den Stunden-Text)
  const curHour = String(cur.time ?? '').slice(0, 13);
  let start = times.findIndex((t) => t.slice(0, 13) >= curHour);
  if (start < 0) start = 0;
  const hours: WeatherHour[] = [];
  for (let i = start; i < Math.min(times.length, start + 12); i++) {
    const w = wmo(h.weather_code?.[i], h.is_day?.[i] !== 0);
    hours.push({
      time: times[i].slice(11, 16),
      temp: Math.round(h.temperature_2m?.[i]),
      precip: h.precipitation_probability?.[i] ?? null,
      text: w.text,
      icon: w.icon
    });
  }
  const d = json.daily ?? {};
  const days: WeatherDay[] = (d.time ?? []).map((t: string, i: number) => {
    const w = wmo(d.weather_code?.[i]);
    return {
      date: t,
      weekday: new Date(t + 'T12:00:00').toLocaleDateString('de-DE', { weekday: 'long' }),
      min: Math.round(d.temperature_2m_min?.[i]),
      max: Math.round(d.temperature_2m_max?.[i]),
      precip: d.precipitation_probability_max?.[i] ?? null,
      text: w.text,
      icon: w.icon,
      sunrise: String(d.sunrise?.[i] ?? '').slice(11, 16),
      sunset: String(d.sunset?.[i] ?? '').slice(11, 16)
    };
  });
  return {
    place,
    fetchedAt: now.getTime(),
    current: {
      temp: Math.round(cur.temperature_2m),
      feelsLike: Math.round(cur.apparent_temperature),
      humidity: cur.relative_humidity_2m ?? null,
      wind: Math.round(cur.wind_speed_10m),
      text: c.text,
      icon: c.icon,
      isDay
    },
    hours,
    days
  };
}

export function placeLabel(p: WeatherPlace) {
  return [p.name, p.admin && p.admin !== p.name ? p.admin : '', p.country].filter(Boolean).join(', ');
}

/** Wetterbericht als Text für die KI (damit Jarvis mit echten Daten antwortet). */
export function weatherForPrompt(r: WeatherReport, now = new Date()) {
  const ageMin = Math.round((now.getTime() - r.fetchedAt) / 60000);
  const stand = new Date(r.fetchedAt).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' });
  const lines = [
    `Echte Wetterdaten für ${placeLabel(r.place)} (Quelle: Open-Meteo, Stand ${stand}${ageMin > 90 ? ', ÄLTERE Daten – ohne Internet nicht aktualisiert' : ''}):`,
    `Jetzt: ${r.current.temp} °C (gefühlt ${r.current.feelsLike} °C), ${r.current.text}, Wind ${r.current.wind} km/h` +
      (r.current.humidity != null ? `, Luftfeuchte ${r.current.humidity} %` : ''),
    `Nächste Stunden: ` + r.hours.slice(0, 8).map((h) => `${h.time} ${h.temp}°${h.precip != null ? ` ${h.precip}%Regen` : ''} ${h.text}`).join('; '),
    'Tage: ' +
      r.days
        .map((d, i) => `${i === 0 ? 'heute' : i === 1 ? 'morgen' : d.weekday} ${d.min}–${d.max} °C, ${d.text}${d.precip != null ? `, Regen ${d.precip} %` : ''}`)
        .join('; ')
  ];
  return lines.join('\n');
}

const WEATHER_WORDS =
  /\b(wetter|regnet|regen|regenschirm|schnee|schneit|gewitter|sonnig|sonne scheint|temperatur|grad|warm|kalt|wind|nebel|vorhersage|weather|rain|snow|forecast|temperature|sunny|umbrella)\b/i;

/** Ist das eine Wetterfrage? */
export function isWeatherQuestion(text: string) {
  return WEATHER_WORDS.test(text);
}

/** Ort aus der Frage herauslesen („Wetter in Berlin morgen?“ → „Berlin“). null = Wohnort verwenden. */
export function extractPlace(text: string): string | null {
  const m = text.match(/\b(?:in|für|fuer|bei|nach|in der nähe von|at|in the)\s+([A-ZÄÖÜ][\p{L}\-']+(?:[\s-][A-ZÄÖÜ][\p{L}\-']+)*)/u);
  if (!m) return null;
  const name = m[1].replace(/\s+(heute|morgen|übermorgen|am|diese|nächste|today|tomorrow)$/i, '').trim();
  const skip = /^(Grad|Celsius|Fahrenheit|Ordnung|Zukunft|Moment|Wohnung|Stadt|Woche|Nacht)$/i;
  return name && !skip.test(name.split(/[\s-]/)[0]) ? name : null;
}

/** Holt Wetter, speichert das Ergebnis (für offline) und liefert bei Netzfehler die letzten Daten. */
export class WeatherService {
  private mem = new Map<string, WeatherReport>();
  constructor(
    private fetchFn: FetchFn,
    private cacheFile?: string,
    private ttlMs = 15 * 60_000
  ) {
    try {
      if (cacheFile && fs.existsSync(cacheFile)) {
        const saved = readJsonFile(cacheFile) as WeatherReport[];
        for (const r of saved) this.mem.set(this.key(r.place), r);
      }
    } catch {
      /* Cache unlesbar → neu */
    }
  }

  private key(p: WeatherPlace) {
    return `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
  }

  private save() {
    if (!this.cacheFile) return;
    try {
      fs.mkdirSync(path.dirname(this.cacheFile), { recursive: true });
      fs.writeFileSync(this.cacheFile, JSON.stringify([...this.mem.values()].slice(-10)));
    } catch {
      /* egal */
    }
  }

  async search(name: string): Promise<WeatherPlace[]> {
    if (!name.trim()) return [];
    let res: Response;
    try {
      res = await this.fetchFn(geoUrl(name), { signal: AbortSignal.timeout(8000) });
    } catch {
      throw new Error('Ortssuche nicht möglich – keine Internetverbindung.');
    }
    if (!res.ok) throw new Error(`Ortssuche fehlgeschlagen (HTTP ${res.status}).`);
    return mapPlaces(await res.json());
  }

  /** Wetter für einen Ort; force = Zwischenspeicher ignorieren. */
  async get(place: WeatherPlace, force = false, now = Date.now()): Promise<WeatherReport & { stale?: boolean }> {
    const k = this.key(place);
    const cached = this.mem.get(k);
    if (!force && cached && now - cached.fetchedAt < this.ttlMs) return cached;
    try {
      const res = await this.fetchFn(forecastUrl(place), { signal: AbortSignal.timeout(10000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const r = mapForecast(await res.json(), place, new Date(now));
      this.mem.set(k, r);
      this.save();
      return r;
    } catch (e) {
      if (cached) return { ...cached, stale: true }; // offline: letzte Daten
      throw new Error('Wetter nicht abrufbar – keine Internetverbindung und noch keine gespeicherten Daten.');
    }
  }
}
