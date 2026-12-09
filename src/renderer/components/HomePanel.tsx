// 1.3.0 (Phase 8): Zuhause-Panel – nur Geräte, die Alex selbst verbindet.
// Ohne Geräte ehrlich „Kein Gerät verbunden“. Nur lokale Adressen erlaubt.
import { useMemo, useState } from 'react';
import {
  addHomeDevice,
  deviceCommand,
  homeSummary,
  mqttTopicFor,
  removeHomeDevice,
  type DeviceAction,
  type HomeDevice,
  type HomeDeviceKind,
  type HomeProtocol,
} from '../../shared/homePanel';

export function HomePanel({ onProbe }: { onProbe?: (devices: HomeDevice[]) => Promise<HomeDevice[]> }) {
  const [devices, setDevices] = useState<HomeDevice[]>([]);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<HomeDeviceKind>('esp32');
  const [address, setAddress] = useState('');
  const [protocol, setProtocol] = useState<HomeProtocol>('mqtt');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const summary = useMemo(() => homeSummary(devices), [devices]);

  const add = () => {
    const r = addHomeDevice(devices, { id: '', name, kind, address: address || undefined, protocol });
    setMessage(r.message);
    if (r.ok) {
      setDevices(r.devices);
      setName('');
      setAddress('');
    }
  };

  const probe = async () => {
    if (!onProbe) return;
    setBusy(true);
    try {
      setDevices(await onProbe(devices));
    } finally {
      setBusy(false);
    }
  };

  const runCommand = (device: HomeDevice, action: DeviceAction) => {
    const r = deviceCommand(device, action);
    setMessage(r.executable && r.command ? `${r.message} (${r.command})` : r.message);
  };

  return (
    <div className="card" style={{ padding: 12 }}>
      <h3 style={{ marginTop: 0 }}>🏠 Zuhause</h3>
      <p>{summary}</p>

      <h4>Eigenes Gerät hinzufügen</h4>
      <div className="hint">Nur Geräte in deinem Heimnetz (private IP wie 192.168.x.x oder localhost) – öffentliche Adressen werden ehrlich abgelehnt.</div>
      <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
        <label>Name: <input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. ESP32 Küche" /></label>
        <label>
          Art:{' '}
          <select value={kind} onChange={(e) => setKind(e.target.value as HomeDeviceKind)}>
            <option value="licht">Licht</option>
            <option value="ventilator">Ventilator</option>
            <option value="sensor">Sensor</option>
            <option value="esp32">ESP32</option>
            <option value="sonstiges">Sonstiges</option>
          </select>
        </label>
        <label>Lokale Adresse: <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="z. B. 192.168.1.50" /></label>
        <label>
          Protokoll:{' '}
          <select value={protocol} onChange={(e) => setProtocol(e.target.value as HomeProtocol)}>
            <option value="mqtt">MQTT</option>
            <option value="http">HTTP</option>
            <option value="unbekannt">Unbekannt</option>
          </select>
        </label>
      </div>
      <button onClick={add} style={{ marginTop: 10 }}>Gerät hinzufügen</button>
      {message && <div className="hint" style={{ marginTop: 8 }}>{message}</div>}

      {devices.length > 0 && (
        <>
          <h4>Deine Geräte</h4>
          {onProbe && <button onClick={probe} disabled={busy}>{busy ? 'Verbindung wird geprüft …' : '🔌 Verbindungen prüfen'}</button>}
          <ul style={{ paddingLeft: 18 }}>
            {devices.map((d) => (
              <li key={d.id} style={{ marginBottom: 8 }}>
                {d.name} ({d.kind}) – Status: {d.status}
                {d.address ? ` · ${d.address}` : ''}
                <div className="hint">MQTT-Thema-Vorschlag: {mqttTopicFor(d)}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                  <button disabled={d.status !== 'verbunden'} onClick={() => runCommand(d, 'an')}>An</button>
                  <button disabled={d.status !== 'verbunden'} onClick={() => runCommand(d, 'aus')}>Aus</button>
                  <button onClick={() => setDevices((list) => removeHomeDevice(list, d.id))}>Entfernen</button>
                </div>
                {d.status !== 'verbunden' && <div className="hint">Steuerung erst nach erfolgreicher Verbindungsprüfung – Jarvis tut nicht so, als wäre etwas geschaltet.</div>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
