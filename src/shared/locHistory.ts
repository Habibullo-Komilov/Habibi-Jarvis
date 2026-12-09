// 0.81 (GitHub-Liste E, Idee aus dawarich – auf Wunsch des Inhabers trotz Abraten, darum streng):
// Standort-Verlauf NUR auf diesem Laptop, verschlüsselt (Windows-Tresor), nie gesendet, nie in der Drive-Sicherung.
// Automatisch nur, wenn der Inhaber es einschaltet (höchstens alle 30 Minuten, nur solange Jarvis läuft); sonst nur „Merk dir, wo ich bin“.
// Einträge älter als 30 Tage werden automatisch entfernt. Reine Logik (testbar).

export interface LocEntry {
  at: number;
  lat: number;
  lon: number;
  /** Genauigkeit in Metern */
  acc: number;
  /** eigener Name („Arbeit“) – nur bei „Merk dir …“ */
  label?: string;
}

export const LOC_KEEP_DAYS = 30;
export const LOC_AUTO_MIN = 30;
export const LOC_MAX = 3000;

/** Koordinaten auf rund 10 m runden (genauer liefert der Laptop ohnehin nicht) */
const r4 = (n: number) => Math.round(n * 10_000) / 10_000;

export function cleanLoc(raw: unknown, now: number): LocEntry[] {
  if (!Array.isArray(raw)) return [];
  const min = now - LOC_KEEP_DAYS * 86_400_000;
  return raw
    .filter((e) => e && Number.isFinite(e.at) && e.at >= min && e.at <= now + 60_000 && Math.abs(e.lat) <= 90 && Math.abs(e.lon) <= 180 && Number.isFinite(e.lat) && Number.isFinite(e.lon))
    .map((e) => ({ at: Number(e.at), lat: r4(e.lat), lon: r4(e.lon), acc: Math.max(0, Math.round(Number(e.acc) || 0)), ...(typeof e.label === 'string' && e.label.trim() ? { label: e.label.trim().slice(0, 40) } : {}) }))
    .sort((a, b) => a.at - b.at)
    .slice(-LOC_MAX);
}

/** Abstand in Metern (Haversine) */
export function distM(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6_371_000;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Neuen Punkt anhängen – automatische Punkte am selben Ort (unter 150 m) werden nicht doppelt gespeichert */
export function addLoc(list: LocEntry[], e: LocEntry, auto: boolean): LocEntry[] {
  const last = list[list.length - 1];
  if (auto && last && !last.label && distM(last, e) < 150) return list;
  return [...list, e];
}

export type LocCommand = { kind: 'mark'; label?: string } | { kind: 'show'; day: 'heute' | 'gestern' | 'woche' } | { kind: 'forget' };

/** „Merk dir, wo ich bin“ · „Merk dir diesen Ort als Arbeit“ · „Wo war ich gestern?“ · „Zeig meinen Standort-Verlauf“ · „Lösch meinen Standort-Verlauf“ */
export function parseLocCommand(text: string): LocCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const m = t.match(/^merk(?:e)? dir,? (?:wo ich (?:gerade )?bin|diesen ort|meinen standort)(?: als (.{2,40}))?$/i);
  if (m) return { kind: 'mark', ...(m[1] ? { label: m[1].trim() } : {}) };
  if (/^wo war ich gestern$/i.test(t)) return { kind: 'show', day: 'gestern' };
  if (/^wo war ich heute$/i.test(t)) return { kind: 'show', day: 'heute' };
  if (/^(?:wo war ich (?:diese|in dieser|die letzte) woche|zeig(?: mir)? meinen standort-?verlauf|mein standort-?verlauf)$/i.test(t)) return { kind: 'show', day: 'woche' };
  if (/^(?:lösch|loesch|vergiss)(?:e)? (?:meinen )?standort-?verlauf$/i.test(t)) return { kind: 'forget' };
  return null;
}

/** Einträge eines Zeitraums */
export function entriesFor(list: LocEntry[], day: 'heute' | 'gestern' | 'woche', now: Date): LocEntry[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (day === 'heute') return list.filter((e) => e.at >= start);
  if (day === 'gestern') return list.filter((e) => e.at >= start - 86_400_000 && e.at < start);
  return list.filter((e) => e.at >= start - 6 * 86_400_000);
}

export const LOC_PRIVACY = 'Nur auf diesem Laptop, verschlüsselt, nie gesendet, nicht in der Drive-Sicherung. Nach 30 Tagen wird alles automatisch gelöscht.';
