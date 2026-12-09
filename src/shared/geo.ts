// 0.40: Karte im Jarvis-Fenster – gemeinsame Regeln (ohne Electron, testbar).
// Karten: OpenStreetMap (Kachel-Richtlinie: sichtbare Quellenangabe, eigene Kennung, kein Massen-/Offline-Download).
// Ortssuche: Nominatim (Richtlinie: höchstens 1 Anfrage pro Sekunde, eigene Kennung, Ergebnisse zwischenspeichern).

export interface GeoPoint {
  lat: number;
  lon: number;
  /** kurzer Name für die Anzeige */
  name: string;
}

export const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
export const OSM_ATTRIBUTION = '© OpenStreetMap-Mitwirkende';
export const NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search';

/** Kennung für OSM-Dienste (Pflicht laut Richtlinie: eindeutig, nicht der Standard eines Programms) */
export function osmUserAgent(version: string): string {
  return `HabibiJarvis/${version} (privater Desktop-Assistent, Einzelnutzer)`;
}

/** Suchtext säubern: nur eine Zeile, kurz, keine Steuerzeichen */
export function cleanGeoQuery(q: string): string {
  return q
    .replace(/[\u0000-\u001f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 150);
}

export function nominatimUrl(q: string): string {
  return `${NOMINATIM_URL}?format=jsonv2&limit=1&accept-language=de&q=${encodeURIComponent(cleanGeoQuery(q))}`;
}

/** Antwort von Nominatim → Punkt (oder null) */
export function parseNominatim(json: unknown): GeoPoint | null {
  if (!Array.isArray(json) || !json.length) return null;
  const r = json[0] as { lat?: unknown; lon?: unknown; display_name?: unknown; name?: unknown };
  const lat = Number(r.lat);
  const lon = Number(r.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  const full = typeof r.display_name === 'string' ? r.display_name : '';
  const name = (typeof r.name === 'string' && r.name) || full.split(',').slice(0, 2).join(',').trim() || 'Ziel';
  return { lat, lon, name: name.slice(0, 80) };
}

/** Luftlinie in Metern (Haversine) */
export function distanceM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** „1,2 km“ / „350 m“ */
export function distanceText(m: number): string {
  if (!Number.isFinite(m)) return '';
  if (m < 1000) return `${Math.round(m / 10) * 10} m`;
  return `${(m / 1000).toLocaleString('de-DE', { maximumFractionDigits: m < 10_000 ? 1 : 0 })} km`;
}

/** Wartezeit bis zur nächsten erlaubten Nominatim-Anfrage (≥ 1,1 s Abstand) */
export function nominatimWait(lastAt: number, now: number): number {
  return Math.max(0, lastAt + 1100 - now);
}
