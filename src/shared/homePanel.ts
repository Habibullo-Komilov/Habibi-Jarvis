/**
 * Zuhause-Panel (Phase 8, v1.3.0) für Habibi Jarvis.
 * Nur Geräte, die Alex selbst verbindet. Ohne Geräte steht
 * ehrlich „Kein Gerät verbunden“ – keine Schein-Steuerung.
 * Sicherheit: Nur lokale Adressen (private IP/localhost) sind
 * erlaubt; öffentliche Adressen werden ehrlich abgelehnt.
 */

export type HomeDeviceKind = 'licht' | 'ventilator' | 'sensor' | 'esp32' | 'sonstiges';
export type HomeProtocol = 'mqtt' | 'http' | 'unbekannt';
export type HomeDeviceStatus = 'verbunden' | 'offline' | 'unbekannt';

export interface HomeDevice {
  id: string;
  name: string;
  kind: HomeDeviceKind;
  /** Lokale Adresse (private IP oder localhost), optional mit Port. */
  address?: string;
  protocol: HomeProtocol;
  status: HomeDeviceStatus;
}

const KINDS: HomeDeviceKind[] = ['licht', 'ventilator', 'sensor', 'esp32', 'sonstiges'];
const PROTOCOLS: HomeProtocol[] = ['mqtt', 'http', 'unbekannt'];

/**
 * Ist die Adresse lokal? Erlaubt: localhost, 127.x, 10.x, 192.168.x,
 * 172.16–31.x, ::1 – optional mit Port („192.168.1.50:8080“).
 * Öffentliche IPs und Internet-Hostnamen werden abgelehnt.
 */
export function isPrivateAddress(address: string): boolean {
  const a = (address ?? '').trim().toLowerCase();
  if (!a) return false;
  const host = a.startsWith('[')
    ? a.slice(1, a.indexOf(']') > 0 ? a.indexOf(']') : undefined)
    : a.split(':')[0].split('/')[0];
  if (host === 'localhost' || host === '::1') return true;
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const octets = [Number(m[1]), Number(m[2]), Number(m[3]), Number(m[4])];
  if (octets.some((o) => o > 255)) return false;
  const [o1, o2] = octets;
  if (o1 === 127 || o1 === 10) return true;
  if (o1 === 192 && o2 === 168) return true;
  if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;
  return false;
}

export interface AddDeviceResult {
  ok: boolean;
  devices: HomeDevice[];
  /** Ehrliche Meldung (Erfolg oder Ablehnungsgrund). */
  message: string;
}

/**
 * Fügt ein Gerät hinzu – mit Validierung:
 * Name Pflicht, bekannte Art/Protokoll, Adresse (falls angegeben)
 * muss lokal sein. Öffentliche Adressen werden ehrlich abgelehnt.
 * Neue Geräte starten ehrlich mit Status „unbekannt“.
 */
export function addHomeDevice(list: HomeDevice[], device: Omit<HomeDevice, 'status'> & { status?: HomeDeviceStatus }): AddDeviceResult {
  const devices = [...(list ?? [])];
  const name = (device.name ?? '').trim();
  if (!name) {
    return { ok: false, devices, message: 'Bitte einen Namen für das Gerät angeben.' };
  }
  if (!KINDS.includes(device.kind)) {
    return { ok: false, devices, message: `Unbekannte Geräteart „${device.kind}“ – erlaubt: ${KINDS.join(', ')}.` };
  }
  if (!PROTOCOLS.includes(device.protocol)) {
    return { ok: false, devices, message: `Unbekanntes Protokoll „${device.protocol}“ – erlaubt: ${PROTOCOLS.join(', ')}.` };
  }
  const address = (device.address ?? '').trim();
  if (address && !isPrivateAddress(address)) {
    return {
      ok: false,
      devices,
      message: `Adresse „${address}“ ist nicht lokal. Jarvis verbindet sich nur mit Geräten in deinem Heimnetz (private IP wie 192.168.x.x oder localhost) – öffentliche Adressen werden aus Sicherheitsgründen abgelehnt.`,
    };
  }
  const id = (device.id ?? '').trim() || `geraet-${devices.length + 1}-${name.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-')}`;
  if (devices.some((d) => d.id === id)) {
    return { ok: false, devices, message: `Ein Gerät mit der ID „${id}“ gibt es schon.` };
  }
  const entry: HomeDevice = {
    id,
    name,
    kind: device.kind,
    ...(address ? { address } : {}),
    protocol: device.protocol,
    status: device.status ?? 'unbekannt',
  };
  return { ok: true, devices: [...devices, entry], message: `Gerät „${name}“ hinzugefügt. Status ist noch „unbekannt“ – erst die Verbindung prüfen, dann steuern.` };
}

/** Entfernt ein Gerät per ID (reine Funktion). */
export function removeHomeDevice(list: HomeDevice[], id: string): HomeDevice[] {
  return (list ?? []).filter((d) => d.id !== id);
}

/** Ehrliche Zusammenfassung. Ohne Geräte: „Kein Gerät verbunden“. */
export function homeSummary(devices: HomeDevice[]): string {
  const list = devices ?? [];
  if (list.length === 0) {
    return 'Kein Gerät verbunden. Du kannst eigene Geräte (z. B. ESP32, smarte Lampe) mit ihrer lokalen Adresse hinzufügen – Jarvis steuert nur, was du selbst verbindest.';
  }
  const connected = list.filter((d) => d.status === 'verbunden').length;
  const offline = list.filter((d) => d.status === 'offline').length;
  const unknown = list.filter((d) => d.status === 'unbekannt').length;
  const parts = [`${list.length} Gerät${list.length === 1 ? '' : 'e'} eingetragen: ${connected} verbunden, ${offline} offline, ${unknown} noch ungeprüft.`];
  if (connected === 0) {
    parts.push('Aktuell ist kein Gerät verbunden – Steuerung ist erst nach erfolgreicher Verbindungsprüfung möglich.');
  }
  return parts.join(' ');
}

export type DeviceAction = 'an' | 'aus' | 'status';

export interface DeviceCommandResult {
  executable: boolean;
  /** Ehrliche Meldung: ausführbar oder Ablehnung mit Grund. */
  message: string;
  /** Beschriebener Befehl (wird hier nur beschrieben, nicht gesendet). */
  command?: string;
}

/**
 * Bereitet einen Gerätebefehl vor. Ausführbar nur bei Status
 * „verbunden“ – sonst ehrliche Ablehnung. Das Senden selbst
 * übernimmt die Main-Seite nach Freigabe.
 */
export function deviceCommand(device: HomeDevice, action: DeviceAction): DeviceCommandResult {
  if (!device || !(device.name ?? '').trim()) {
    return { executable: false, message: 'Kein Gerät ausgewählt – bitte zuerst ein Gerät verbinden.' };
  }
  if (device.status !== 'verbunden') {
    return {
      executable: false,
      message: `„${device.name}“ ist nicht verbunden (Status: ${device.status}). Bitte zuerst die Verbindung prüfen – Jarvis tut nicht so, als wäre etwas geschaltet worden.`,
    };
  }
  const command = device.protocol === 'mqtt'
    ? `MQTT → ${mqttTopicFor(device)} : ${action}`
    : device.protocol === 'http'
      ? `HTTP → http://${device.address ?? '[Adresse fehlt]'}/${action}`
      : `Befehl „${action}“ an „${device.name}“ (Protokoll unbekannt – bitte Protokoll eintragen)`;
  return {
    executable: true,
    message: `Befehl „${action}“ für „${device.name}“ ist vorbereitet und kann nach deiner Freigabe gesendet werden.`,
    command,
  };
}

/** MQTT-Themen-Vorschlag für ein Gerät, z. B. „jarvis/zuhause/licht-kueche“. */
export function mqttTopicFor(device: HomeDevice): string {
  const slug = (device.name ?? 'geraet')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'geraet';
  return `jarvis/zuhause/${device.kind}-${slug}`;
}
