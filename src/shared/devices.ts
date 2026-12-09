// 0.99 (Phase 4, Punkt 14): Geräte finden – Handy und Laptop über die Handy-Brücke.
// Reine Logik (testbar). Ehrlich: Der Handy-Standort kommt nur, wenn die Handy-Brücke an ist
// und die Handy-Seite im Browser offen ist und Standort teilen darf. Klingeln geht nur bei
// offener Handy-Seite (der Browser muss Ton/Vibration abspielen können). Nichts geht in eine
// Cloud – der letzte Standort bleibt nur auf dem Laptop (verschlüsselt, siehe devicesIpc.ts).
// Server-Teil: main/phoneBridge.ts · Handy-Seite: shared/phoneWeb.ts · IPC: main/engines/devicesIpc.ts.

export type DeviceKind = 'handy' | 'laptop';

export interface DeviceLocation {
  lat: number;
  lon: number;
  /** Zeitpunkt der Messung (ms) */
  at: number;
  /** Genauigkeit in Metern, wenn bekannt */
  accuracy?: number;
}

export interface DeviceInfo {
  id: string;
  kind: DeviceKind;
  name: string;
  /** Zuletzt gesehen (ms); 0 = noch nie */
  lastSeen: number;
  /** Gerade verbunden? (Handy: Handy-Seite war vor Kurzem aktiv) */
  connected: boolean;
  location?: DeviceLocation;
  /** Ehrlicher Hinweis für die Anzeige, z. B. „Standort ist alt“ */
  note?: string;
}

/** Älter als das = „alter Standort“ (ehrlich kennzeichnen statt so tun, als wäre er frisch) */
export const LOCATION_FRESH_MS = 30 * 60_000;
/** Handy gilt als verbunden, wenn es sich in dieser Zeit gemeldet hat (Poll der Handy-Seite) */
export const DEVICE_CONNECTED_MS = 45_000;

export type FindCommand = { kind: 'find' | 'ring'; device: DeviceKind };

/**
 * Sprach-/Chat-Befehl erkennen:
 * „Finde mein Handy“ · „Wo ist mein Handy/Laptop?“ · „Lass mein Handy klingeln“ ·
 * „Laptop klingeln lassen“ · „Such mein Handy“.
 */
export function parseFindCommand(text: string): FindCommand | null {
  const t = (text ?? '')
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const dev = (s: string): DeviceKind => (/laptop|notebook|computer|pc\b/.test(s) ? 'laptop' : 'handy');
  // Klingeln zuerst: „Lass mein Handy klingeln“ enthält kein „finde“, aber sicher ist sicher.
  if (/klingel|läut|laeut|piep|ton (?:machen|abspielen)/.test(t) && /handy|smartphone|telefon|laptop|notebook|computer/.test(t)) {
    return { kind: 'ring', device: dev(t) };
  }
  if (/^(?:finde|find|such(?:e)?|ort(?:e)?)\b.*\b(?:handy|smartphone|telefon|laptop|notebook|computer)\b/.test(t)) {
    return { kind: 'find', device: dev(t) };
  }
  if (/^wo ist (?:mein|meine|das|der) (?:handy|smartphone|telefon|laptop|notebook|computer)\b/.test(t)) {
    return { kind: 'find', device: dev(t) };
  }
  if (/^(?:handy|laptop) (?:finden|suchen|orten)$/.test(t)) return { kind: 'find', device: dev(t) };
  return null;
}

/** Ist der Standort frisch genug, um ihn als aktuellen Ort zu zeigen? */
export function locationFresh(loc: DeviceLocation | undefined, now = Date.now()): boolean {
  return !!loc && now - loc.at <= LOCATION_FRESH_MS && loc.at <= now + 60_000;
}

const r5 = (n: number) => Math.round(n * 100_000) / 100_000;

/** Standort vom Handy prüfen und säubern (Koordinaten auf ~1 m gerundet) */
export function cleanDeviceLocation(raw: unknown, now = Date.now()): DeviceLocation | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as { lat?: unknown; lon?: unknown; accuracy?: unknown; at?: unknown };
  const lat = Number(r.lat);
  const lon = Number(r.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  if (lat === 0 && lon === 0) return null; // „Nullinsel“ ist nie ein echter Handy-Standort
  const acc = Number(r.accuracy);
  const atRaw = Number(r.at);
  const at = Number.isFinite(atRaw) && atRaw > 0 && atRaw <= now + 60_000 ? atRaw : now;
  return { lat: r5(lat), lon: r5(lon), at, ...(Number.isFinite(acc) && acc >= 0 ? { accuracy: Math.round(acc) } : {}) };
}

/** Karten-Link ohne Schlüssel (OpenStreetMap; Google-Link als zweite Möglichkeit) */
export function mapsLink(loc: DeviceLocation): string {
  return `https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lon}#map=17/${loc.lat}/${loc.lon}`;
}

export function googleMapsLink(loc: DeviceLocation): string {
  return `https://www.google.com/maps/search/?api=1&query=${loc.lat},${loc.lon}`;
}

/** „vor 5 Minuten“ / „gerade eben“ / „vor 2 Stunden“ / „gestern um 21:30 Uhr“ */
export function agoText(at: number, now = Date.now()): string {
  if (!at) return 'noch nie';
  const diff = Math.max(0, now - at);
  const min = Math.floor(diff / 60_000);
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Minute${min === 1 ? '' : 'n'}`;
  const std = Math.floor(min / 60);
  if (std < 24) return `vor ${std} Stunde${std === 1 ? '' : 'n'}`;
  const d = new Date(at);
  return `am ${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' })} um ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
}

export const timeText = (at: number): string =>
  new Date(at).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';

/**
 * Deutscher Statustext für Chat und Panel.
 * Beispiel: „Handy zuletzt gesehen vor 5 Minuten, Standort von 21:30 Uhr.“
 */
export function formatDeviceStatus(d: DeviceInfo, now = Date.now()): string {
  const name = d.kind === 'laptop' ? 'Laptop' : d.name || 'Handy';
  if (d.kind === 'laptop') {
    return d.connected
      ? 'Der Laptop ist an und Jarvis läuft hier – du sprichst gerade mit ihm.'
      : 'Der Laptop ist gerade nicht erreichbar (aus, im Ruhezustand oder Jarvis läuft nicht).';
  }
  if (!d.lastSeen) {
    return 'Dieses Handy hat sich noch nie gemeldet. Öffne die Handy-Seite im Browser und koppel das Handy einmal mit dem Code vom Laptop.';
  }
  const parts: string[] = [`${name} zuletzt gesehen ${agoText(d.lastSeen, now)}`];
  if (d.connected) parts[0] += ' (gerade verbunden)';
  if (d.location) {
    parts.push(
      locationFresh(d.location, now)
        ? `Standort von ${timeText(d.location.at)}`
        : `alter Standort von ${timeText(d.location.at)} – das Handy kann inzwischen woanders sein`
    );
  } else {
    parts.push('kein Standort bekannt (Handy-Seite muss offen sein und „Standort teilen“ erlauben)');
  }
  return parts.join(', ') + '.';
}

/** Vollständige Chat-Antwort für „Finde mein Handy“ (mit Karten-Link, wenn ein Standort da ist) */
export function findAnswerText(d: DeviceInfo, now = Date.now()): string {
  const status = formatDeviceStatus(d, now);
  if (d.kind === 'handy' && d.location) {
    const fresh = locationFresh(d.location, now);
    return `${status} Karte: ${mapsLink(d.location)}${fresh ? '' : ' (alter Standort – bitte mit Vorsicht lesen)'}`;
  }
  if (d.kind === 'handy' && d.connected) {
    return `${status} Tipp: Sag „Lass mein Handy klingeln“, dann spielt die Handy-Seite einen Ton ab und vibriert.`;
  }
  return status;
}

/** Ehrliche Klingel-Antwort, wenn das Handy nicht verbunden ist */
export const RING_OFFLINE_TEXT =
  'Handy ist gerade nicht verbunden, darum kann es nicht klingeln. Klingeln geht nur, wenn die Handy-Brücke an ist und die Handy-Seite im Browser offen ist (Ton und Vibration spielt der Browser ab). Öffne die Handy-Seite auf dem Handy und versuch es noch einmal.';

export const RING_SENT_TEXT =
  'Ich habe das Klingeln geschickt. Die Handy-Seite spielt jetzt einen Ton ab und vibriert – hör hin! (Geht nur, solange die Handy-Seite im Browser offen ist.)';

export const LAPTOP_RING_TEXT =
  'Der Laptop spielt jetzt einen Ton und zeigt eine Meldung an. (Geht nur, wenn der Laptop an ist, Jarvis läuft und die Handy-Brücke verbunden ist.)';

export const LAPTOP_RING_OFFLINE_TEXT =
  'Der Laptop ist gerade nicht erreichbar, darum kann er keinen Ton spielen. Er muss an sein, Jarvis muss laufen und die Handy-Brücke muss verbunden sein.';

/** Datenschutz-Hinweis für Panel und Handy-Seite */
export const DEVICES_PRIVACY =
  'Der Standort bleibt nur auf diesem Laptop (verschlüsselt gespeichert, keine Cloud). Er kommt nur, wenn die Handy-Brücke an ist, die Handy-Seite im Browser offen ist und du dort „Standort teilen“ erlaubst. Gespeichert wird nur der letzte Standort, kein Verlauf.';
