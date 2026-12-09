import { describe, expect, it } from 'vitest';
import {
  buildDeviceOverview,
  capabilitiesForDevice,
  honestDeviceSummary,
  mergeDeviceProbe,
  type ConnectedDevice,
} from '../src/shared/devicesOverview';

const PHONE: ConnectedDevice = {
  id: 'phone-1',
  name: 'Redmi Note 13',
  kind: 'phone',
  status: 'connected',
  capabilities: ['open-app', 'tap', 'swipe', 'call', 'screenshot', 'back', 'home', 'battery'],
  lastSeen: '2026-12-09T10:00:00.000Z',
};

const ESP32_OFFLINE: ConnectedDevice = {
  id: 'esp32-1',
  name: 'ESP32 Werkstatt',
  kind: 'esp32',
  status: 'offline',
  capabilities: ['sensor-read', 'led-control'],
};

const PC: ConnectedDevice = {
  id: 'pc-1',
  name: 'Laptop',
  kind: 'pc',
  status: 'connected',
  capabilities: ['pc-status', 'open-folder', 'file-search', 'screenshot'],
};

describe('honestDeviceSummary', () => {
  it('keine Geräte → ehrlich „Kein Gerät verbunden“ mit nächstem Schritt', () => {
    const s = honestDeviceSummary([]);
    expect(s).toContain('Kein Gerät verbunden');
    expect(s).toContain('Einrichtungs-Assistenten');
  });

  it('ein verbundenes Gerät → Name und Zähler stimmen', () => {
    expect(honestDeviceSummary([PHONE])).toBe('1 Gerät verbunden: Redmi Note 13.');
    expect(honestDeviceSummary([PHONE, PC])).toContain('2 Geräte verbunden');
  });

  it('nur offline/unbekannt → kein „bereit“ vorgetäuscht', () => {
    const s = honestDeviceSummary([
      ESP32_OFFLINE,
      { id: 'x', name: 'Mystery', kind: 'other', status: 'unknown', capabilities: [] },
    ]);
    expect(s).toContain('Kein Gerät verbunden');
    expect(s).toContain('1 offline');
    expect(s).toContain('1 mit unbekanntem Zustand');
  });
});

describe('capabilitiesForDevice', () => {
  it('verbunden → Fähigkeiten verfügbar mit deutschen Labels', () => {
    const caps = capabilitiesForDevice(PHONE);
    expect(caps).toHaveLength(8);
    expect(caps.every((c) => c.available)).toBe(true);
    expect(caps.find((c) => c.id === 'call')!.label).toContain('Doppelbestätigung');
    expect(caps.find((c) => c.id === 'screenshot')!.label).toContain('ohne Speicherung');
  });

  it('offline → Fähigkeiten ehrlich nicht verfügbar', () => {
    const caps = capabilitiesForDevice(ESP32_OFFLINE);
    expect(caps.every((c) => !c.available)).toBe(true);
    expect(caps[0]!.detail).toContain('offline');
  });

  it('doppelte Fähigkeits-IDs erscheinen nur einmal, unbekannte IDs werden durchgereicht', () => {
    const caps = capabilitiesForDevice({
      ...PHONE,
      capabilities: ['tap', 'tap', 'future-cap'],
    });
    expect(caps.map((c) => c.id)).toEqual(['tap', 'future-cap']);
    expect(caps[1]!.label).toBe('future-cap');
  });
});

describe('buildDeviceOverview', () => {
  it('gruppiert Fähigkeiten geräteübergreifend („Was geht mit welchem Gerät“)', () => {
    const overview = buildDeviceOverview([ESP32_OFFLINE, PHONE, PC]);
    const shot = overview.byCapability.find((c) => c.capabilityId === 'screenshot')!;
    expect(shot.devices.map((d) => d.id).sort()).toEqual(['pc-1', 'phone-1']);
    expect(shot.available).toBe(true);
    expect(shot.detail).toContain('Geht mit:');
    expect(overview.connectedCount).toBe(2);
    expect(overview.totalCount).toBe(3);
  });

  it('Fähigkeit nur an offline-Gerät → ehrlich nicht verfügbar', () => {
    const overview = buildDeviceOverview([ESP32_OFFLINE, PHONE]);
    const sensor = overview.byCapability.find((c) => c.capabilityId === 'sensor-read')!;
    expect(sensor.available).toBe(false);
    expect(sensor.detail).toContain('keinem verbundenen Gerät');
    expect(sensor.devices).toEqual([
      { id: 'esp32-1', name: 'ESP32 Werkstatt', kind: 'esp32', status: 'offline' },
    ]);
  });

  it('verbundene Geräte stehen vorn, Geräte-Details sind ehrlich', () => {
    const overview = buildDeviceOverview([ESP32_OFFLINE, PHONE]);
    expect(overview.devices.map((d) => d.device.id)).toEqual(['phone-1', 'esp32-1']);
    expect(overview.devices[0]!.detail).toContain('8 von 8 Fähigkeiten bereit');
    expect(overview.devices[1]!.detail).toContain('Offline');
    expect(overview.devices[0]!.kindLabel).toBe('Handy');
    expect(overview.devices[0]!.statusLabel).toBe('verbunden');
  });

  it('leere Geräteliste → leere Übersicht mit ehrlicher Zusammenfassung', () => {
    const overview = buildDeviceOverview([]);
    expect(overview.devices).toEqual([]);
    expect(overview.byCapability).toEqual([]);
    expect(overview.summary).toContain('Kein Gerät verbunden');
  });
});

describe('mergeDeviceProbe', () => {
  it('aktualisiert Status/lastSeen, behält Name und Fähigkeiten (kein Datenverlust)', () => {
    const merged = mergeDeviceProbe([PHONE], [
      { id: 'phone-1', status: 'offline', lastSeen: '2026-12-09T11:00:00.000Z' },
    ]);
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      name: 'Redmi Note 13',
      status: 'offline',
      lastSeen: '2026-12-09T11:00:00.000Z',
    });
    expect(merged[0]!.capabilities).toEqual(PHONE.capabilities);
  });

  it('Fähigkeiten werden vereinigt statt ersetzt', () => {
    const merged = mergeDeviceProbe([PHONE], [
      { id: 'phone-1', capabilities: ['battery', 'new-cap'] },
    ]);
    expect(merged[0]!.capabilities).toContain('open-app');
    expect(merged[0]!.capabilities).toContain('new-cap');
    expect(merged[0]!.capabilities.filter((c) => c === 'battery')).toHaveLength(1);
  });

  it('neue Geräte werden ergänzt, Geräte ohne Probe bleiben erhalten', () => {
    const merged = mergeDeviceProbe([PHONE, ESP32_OFFLINE], [
      { id: 'pc-1', name: 'Laptop', kind: 'pc', status: 'connected', capabilities: ['pc-status'] },
    ]);
    expect(merged.map((d) => d.id)).toEqual(['phone-1', 'esp32-1', 'pc-1']);
    expect(merged[1]).toEqual(ESP32_OFFLINE);
  });

  it('leere Probe-Felder überschreiben nichts; Eingaben bleiben unverändert', () => {
    const base: ConnectedDevice[] = [{ ...PHONE, capabilities: [...PHONE.capabilities] }];
    const merged = mergeDeviceProbe(base, [{ id: 'phone-1', name: '   ' }]);
    expect(merged[0]!.name).toBe('Redmi Note 13');
    expect(merged[0]!.status).toBe('connected');
    expect(base[0]!.status).toBe('connected');
    expect(merged).not.toBe(base);
    expect(merged[0]).not.toBe(base[0]);
  });

  it('neues Gerät ohne Namen bekommt ehrlich seine ID als Namen', () => {
    const merged = mergeDeviceProbe([], [{ id: 'esp32-9', status: 'connected' }]);
    expect(merged[0]).toMatchObject({ name: 'esp32-9', kind: 'other', status: 'connected' });
    expect(merged[0]!.lastSeen).toBeUndefined();
  });
});
