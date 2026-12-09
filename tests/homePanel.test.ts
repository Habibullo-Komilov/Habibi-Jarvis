import { describe, expect, it } from 'vitest';
import {
  addHomeDevice,
  deviceCommand,
  homeSummary,
  isPrivateAddress,
  mqttTopicFor,
  removeHomeDevice,
  type HomeDevice,
} from '../src/shared/homePanel';

describe('isPrivateAddress – private-IP-Regel', () => {
  it('erlaubt private IPs und localhost', () => {
    expect(isPrivateAddress('192.168.1.50')).toBe(true);
    expect(isPrivateAddress('192.168.1.50:8080')).toBe(true);
    expect(isPrivateAddress('10.0.0.5')).toBe(true);
    expect(isPrivateAddress('172.16.0.10')).toBe(true);
    expect(isPrivateAddress('172.31.255.1')).toBe(true);
    expect(isPrivateAddress('127.0.0.1')).toBe(true);
    expect(isPrivateAddress('localhost')).toBe(true);
    expect(isPrivateAddress('[::1]:1883')).toBe(true);
  });

  it('lehnt öffentliche Adressen ehrlich ab', () => {
    expect(isPrivateAddress('8.8.8.8')).toBe(false);
    expect(isPrivateAddress('142.250.185.14')).toBe(false);
    expect(isPrivateAddress('172.32.0.1')).toBe(false); // knapp außerhalb von 172.16/12
    expect(isPrivateAddress('example.com')).toBe(false);
    expect(isPrivateAddress('')).toBe(false);
    expect(isPrivateAddress('999.1.1.1')).toBe(false);
  });
});

describe('addHomeDevice', () => {
  it('fügt ein lokales Gerät mit Status „unbekannt“ hinzu', () => {
    const r = addHomeDevice([], { id: 'esp1', name: 'ESP32 Küche', kind: 'esp32', address: '192.168.1.50', protocol: 'mqtt' });
    expect(r.ok).toBe(true);
    expect(r.devices).toHaveLength(1);
    expect(r.devices[0].status).toBe('unbekannt');
  });

  it('öffentliche Adresse wird ehrlich abgelehnt', () => {
    const r = addHomeDevice([], { id: 'x', name: 'Fremd', kind: 'licht', address: '8.8.8.8', protocol: 'http' });
    expect(r.ok).toBe(false);
    expect(r.devices).toEqual([]);
    expect(r.message).toContain('nicht lokal');
  });

  it('ohne Namen keine Aufnahme; doppelte ID abgelehnt', () => {
    expect(addHomeDevice([], { id: 'a', name: ' ', kind: 'licht', protocol: 'http' }).ok).toBe(false);
    const first = addHomeDevice([], { id: 'a', name: 'Lampe', kind: 'licht', protocol: 'http' });
    const dup = addHomeDevice(first.devices, { id: 'a', name: 'Lampe 2', kind: 'licht', protocol: 'http' });
    expect(dup.ok).toBe(false);
    expect(dup.message).toContain('gibt es schon');
  });

  it('removeHomeDevice entfernt per ID', () => {
    const r = addHomeDevice([], { id: 'a', name: 'Lampe', kind: 'licht', protocol: 'http' });
    expect(removeHomeDevice(r.devices, 'a')).toEqual([]);
  });
});

describe('homeSummary', () => {
  it('ohne Geräte ehrlich „Kein Gerät verbunden“', () => {
    expect(homeSummary([])).toContain('Kein Gerät verbunden');
  });

  it('zählt Status ehrlich', () => {
    const devices: HomeDevice[] = [
      { id: '1', name: 'Lampe', kind: 'licht', protocol: 'http', status: 'verbunden' },
      { id: '2', name: 'Sensor', kind: 'sensor', protocol: 'mqtt', status: 'offline' },
    ];
    const s = homeSummary(devices);
    expect(s).toContain('1 verbunden');
    expect(s).toContain('1 offline');
  });
});

describe('deviceCommand', () => {
  const connected: HomeDevice = { id: '1', name: 'Lampe Küche', kind: 'licht', address: '192.168.1.60', protocol: 'mqtt', status: 'verbunden' };

  it('verbunden → ausführbar mit MQTT-Befehl', () => {
    const r = deviceCommand(connected, 'an');
    expect(r.executable).toBe(true);
    expect(r.command).toContain('jarvis/zuhause/licht-lampe-kueche');
  });

  it('offline/unbekannt → ehrliche Ablehnung, keine Schein-Schaltung', () => {
    const r = deviceCommand({ ...connected, status: 'offline' }, 'an');
    expect(r.executable).toBe(false);
    expect(r.message).toContain('nicht verbunden');
    expect(r.command).toBeUndefined();
  });
});

describe('mqttTopicFor', () => {
  it('baut ein sauberes Thema aus Art + Name', () => {
    expect(mqttTopicFor({ id: '1', name: 'Lüfter Bad', kind: 'ventilator', protocol: 'mqtt', status: 'unbekannt' }))
      .toBe('jarvis/zuhause/ventilator-luefter-bad');
  });
});
