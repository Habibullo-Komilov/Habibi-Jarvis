/**
 * Geräte-Übersicht „Verbundene Geräte“ (Phase 8, v1.3.0) für Habibi Jarvis.
 * Zeigt ehrlich, welche Geräte (Handy, ESP32, PC) gerade wirklich
 * verbunden sind und was mit welchem Gerät geht. Ehrlichkeits-Regel:
 * Eine Fähigkeit zählt nur als verfügbar, wenn das Gerät, das sie
 * anbietet, auch wirklich verbunden ist – offline heißt ehrlich
 * „gerade nicht verfügbar“, nicht „bereit“. Reine Logik ohne
 * Framework-Importe; die App liefert die Geräte-Proben.
 */

export type DeviceKind = 'phone' | 'esp32' | 'pc' | 'other';
export type DeviceStatus = 'connected' | 'offline' | 'unknown';

export interface ConnectedDevice {
  id: string;
  name: string;
  kind: DeviceKind;
  status: DeviceStatus;
  /** Fähigkeits-IDs, die dieses Gerät anbietet (z. B. 'open-app'). */
  capabilities: string[];
  /** ISO-Zeitpunkt, wann das Gerät zuletzt gesehen wurde. */
  lastSeen?: string;
}

/** Eine Fähigkeit eines Geräts, ehrlich bewertet. */
export interface DeviceCapabilityItem {
  id: string;
  label: string;
  icon: string;
  /** Nur true, wenn das Gerät verbunden ist. */
  available: boolean;
  detail: string;
}

/** Geräteübergreifende Sicht: „Was geht mit welchem Gerät?“ */
export interface DeviceCapabilityView {
  capabilityId: string;
  label: string;
  icon: string;
  /** Geräte, die diese Fähigkeit anbieten (mit ehrlichem Status). */
  devices: { id: string; name: string; kind: DeviceKind; status: DeviceStatus }[];
  /** true, wenn mindestens ein anbietendes Gerät verbunden ist. */
  available: boolean;
  detail: string;
}

export interface DeviceView {
  device: ConnectedDevice;
  kindLabel: string;
  kindIcon: string;
  statusLabel: string;
  capabilities: DeviceCapabilityItem[];
  /** Ehrlicher Kurztext zum Gerät (z. B. „verbunden – 7 Fähigkeiten bereit“). */
  detail: string;
}

export interface DevicesOverview {
  devices: DeviceView[];
  byCapability: DeviceCapabilityView[];
  connectedCount: number;
  totalCount: number;
  summary: string;
}

/**
 * Bekannte Fähigkeits-IDs mit deutschen Labels. Unbekannte IDs werden
 * nicht erfunden, sondern ehrlich mit ihrer ID als Label durchgereicht.
 */
const CAPABILITY_CATALOG: Record<string, { label: string; icon: string }> = {
  'open-app': { label: 'App öffnen', icon: '📲' },
  tap: { label: 'Tippen', icon: '👆' },
  swipe: { label: 'Wischen', icon: '↕️' },
  call: { label: 'Anruf (Doppelbestätigung)', icon: '📞' },
  screenshot: { label: 'Screenshot (ohne Speicherung)', icon: '📸' },
  back: { label: 'Zurück', icon: '⬅️' },
  home: { label: 'Home', icon: '🏠' },
  battery: { label: 'Akkustand lesen', icon: '🔋' },
  'sensor-read': { label: 'Sensorwerte lesen', icon: '🌡️' },
  'led-control': { label: 'LED steuern', icon: '💡' },
  'relay-control': { label: 'Relais schalten', icon: '🔌' },
  'pc-status': { label: 'PC-Status lesen', icon: '🖥️' },
  'open-folder': { label: 'Ordner öffnen', icon: '📁' },
  'file-search': { label: 'Dateien suchen', icon: '🔍' },
};

export function capabilityLabel(capabilityId: string): { label: string; icon: string } {
  return CAPABILITY_CATALOG[capabilityId] ?? { label: capabilityId, icon: '🧩' };
}

export function deviceKindLabel(kind: DeviceKind): { label: string; icon: string } {
  return {
    phone: { label: 'Handy', icon: '📱' },
    esp32: { label: 'ESP32', icon: '🔌' },
    pc: { label: 'PC', icon: '🖥️' },
    other: { label: 'Gerät', icon: '🧩' },
  }[kind];
}

export function deviceStatusLabel(status: DeviceStatus): string {
  return {
    connected: 'verbunden',
    offline: 'offline',
    unknown: 'unbekannt',
  }[status];
}

function capabilityDetail(device: ConnectedDevice): string {
  switch (device.status) {
    case 'connected':
      return 'Bereit – Aktionen laufen nur nach deiner Freigabe.';
    case 'offline':
      return 'Gerät ist offline – gerade nicht verfügbar.';
    default:
      return 'Gerätezustand unbekannt – erst neu prüfen.';
  }
}

/**
 * Fähigkeiten eines Geräts mit ehrlichem Status: verfügbar nur bei
 * Status 'connected'. Doppelte Fähigkeits-IDs werden nur einmal gezeigt.
 */
export function capabilitiesForDevice(device: ConnectedDevice): DeviceCapabilityItem[] {
  const unique = [...new Set(device.capabilities)];
  return unique.map((id) => {
    const { label, icon } = capabilityLabel(id);
    return {
      id,
      label,
      icon,
      available: device.status === 'connected',
      detail: capabilityDetail(device),
    };
  });
}

function deviceDetail(device: ConnectedDevice): string {
  const caps = capabilitiesForDevice(device);
  const ready = caps.filter((c) => c.available).length;
  switch (device.status) {
    case 'connected':
      return caps.length === 0
        ? 'Verbunden, meldet aber keine Fähigkeiten.'
        : `Verbunden – ${ready} von ${caps.length} Fähigkeiten bereit.`;
    case 'offline':
      return 'Offline – Fähigkeiten sind gerade nicht verfügbar.';
    default:
      return 'Zustand unbekannt – bitte neu prüfen.';
  }
}

/**
 * Baut die komplette Geräte-Übersicht: pro Gerät die Fähigkeiten und
 * geräteübergreifend gruppiert, welche Fähigkeit mit welchem Gerät geht.
 * Reihenfolge: verbundene Geräte zuerst, dann offline, dann unbekannt;
 * innerhalb gleicher Gruppe alphabetisch nach Name.
 */
export function buildDeviceOverview(devices: ConnectedDevice[]): DevicesOverview {
  const statusRank: Record<DeviceStatus, number> = {
    connected: 0,
    offline: 1,
    unknown: 2,
  };
  const sorted = [...devices].sort((a, b) => {
    const rank = statusRank[a.status] - statusRank[b.status];
    return rank !== 0 ? rank : a.name.localeCompare(b.name, 'de');
  });

  const deviceViews: DeviceView[] = sorted.map((device) => {
    const kind = deviceKindLabel(device.kind);
    return {
      device,
      kindLabel: kind.label,
      kindIcon: kind.icon,
      statusLabel: deviceStatusLabel(device.status),
      capabilities: capabilitiesForDevice(device),
      detail: deviceDetail(device),
    };
  });

  const byCap = new Map<string, DeviceCapabilityView>();
  for (const device of sorted) {
    for (const capId of new Set(device.capabilities)) {
      let view = byCap.get(capId);
      if (!view) {
        const { label, icon } = capabilityLabel(capId);
        view = { capabilityId: capId, label, icon, devices: [], available: false, detail: '' };
        byCap.set(capId, view);
      }
      view.devices.push({
        id: device.id,
        name: device.name,
        kind: device.kind,
        status: device.status,
      });
    }
  }
  const byCapability = [...byCap.values()]
    .map((view) => {
      const available = view.devices.some((d) => d.status === 'connected');
      const connectedNames = view.devices
        .filter((d) => d.status === 'connected')
        .map((d) => d.name);
      return {
        ...view,
        available,
        detail: available
          ? `Geht mit: ${connectedNames.join(', ')}.`
          : 'Gerade mit keinem verbundenen Gerät verfügbar.',
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label, 'de'));

  return {
    devices: deviceViews,
    byCapability,
    connectedCount: devices.filter((d) => d.status === 'connected').length,
    totalCount: devices.length,
    summary: honestDeviceSummary(devices),
  };
}

/**
 * Ehrlicher deutscher Satz zur Gerätelage – kein „bereit“, wenn nichts
 * verbunden ist.
 */
export function honestDeviceSummary(devices: ConnectedDevice[]): string {
  if (devices.length === 0) {
    return 'Kein Gerät verbunden. Verbinde dein Handy über den Einrichtungs-Assistenten, dann erscheint es hier.';
  }
  const connected = devices.filter((d) => d.status === 'connected');
  const offline = devices.filter((d) => d.status === 'offline');
  const unknown = devices.filter((d) => d.status === 'unknown');

  if (connected.length === 0) {
    const parts: string[] = [];
    if (offline.length > 0) parts.push(`${offline.length} offline`);
    if (unknown.length > 0) parts.push(`${unknown.length} mit unbekanntem Zustand`);
    return `Kein Gerät verbunden (${parts.join(', ')}). Prüfe die Verbindung und versuche es erneut.`;
  }

  const names = connected.map((d) => d.name).join(', ');
  const rest: string[] = [];
  if (offline.length > 0) rest.push(`${offline.length} offline`);
  if (unknown.length > 0) rest.push(`${unknown.length} unbekannt`);
  const suffix = rest.length > 0 ? ` Außerdem: ${rest.join(', ')}.` : '';
  return connected.length === 1
    ? `1 Gerät verbunden: ${names}.${suffix}`
    : `${connected.length} Geräte verbunden: ${names}.${suffix}`;
}

/** Teil-Aktualisierung eines Geräts aus einer frischen Probe. */
export interface DeviceProbe {
  id: string;
  name?: string;
  kind?: DeviceKind;
  status?: DeviceStatus;
  capabilities?: string[];
  lastSeen?: string;
}

/**
 * Aktualisiert die Geräteliste mit frischen Proben, ohne Daten zu
 * verlieren:
 * - Fehlende Probe-Felder lassen die bisherigen Werte stehen.
 * - Fähigkeiten werden vereinigt (nie stillschweigend entfernt), weil
 *   eine Probe, die eine Fähigkeit nicht meldet, sie nicht widerlegt.
 * - Neue Geräte aus der Probe werden ergänzt, Geräte ohne Probe
 *   bleiben unverändert erhalten.
 * Die Eingabe-Arrays werden nicht verändert.
 */
export function mergeDeviceProbe(
  base: ConnectedDevice[],
  probe: DeviceProbe[],
): ConnectedDevice[] {
  const result: ConnectedDevice[] = base.map((d) => ({
    ...d,
    capabilities: [...d.capabilities],
  }));
  const indexById = new Map(result.map((d, i) => [d.id, i]));

  for (const p of probe) {
    const idx = indexById.get(p.id);
    if (idx === undefined) {
      indexById.set(p.id, result.length);
      result.push({
        id: p.id,
        name: p.name?.trim() ? p.name : p.id,
        kind: p.kind ?? 'other',
        status: p.status ?? 'unknown',
        capabilities: [...new Set(p.capabilities ?? [])],
        ...(p.lastSeen ? { lastSeen: p.lastSeen } : {}),
      });
      continue;
    }
    const current = result[idx]!;
    result[idx] = {
      id: current.id,
      name: p.name?.trim() ? p.name : current.name,
      kind: p.kind ?? current.kind,
      status: p.status ?? current.status,
      capabilities: [...new Set([...current.capabilities, ...(p.capabilities ?? [])])],
      lastSeen: p.lastSeen ?? current.lastSeen,
    };
    if (result[idx]!.lastSeen === undefined) delete result[idx]!.lastSeen;
  }
  return result;
}
