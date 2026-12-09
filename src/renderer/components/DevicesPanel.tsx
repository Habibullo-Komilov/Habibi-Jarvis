// 0.99 (Phase 4, Punkt 14): Geräte finden – Panel ohne Props (Koordinator mountet <DevicesPanel /> im Reiter „Status“).
// Zeigt Handy + Laptop mit Verbindungsstatus, letztem Standort + Zeitpunkt, Karten-Knopf und „Klingeln lassen“.
// Ehrlich: Standort/Klingeln gehen nur, wenn die Handy-Brücke an ist und die Handy-Seite im Browser offen ist.
// preload-API: devicesList() → Result<DeviceInfo[]>, devicesFind(device) → Result<string>, devicesRing(device) → Result<string>,
// onDevicesRingLaptop(cb) → Abmelde-Funktion (Handy lässt den Laptop klingeln).
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Result } from '../../shared/types';
import { agoText, DEVICES_PRIVACY, locationFresh, mapsLink, timeText, type DeviceInfo, type DeviceKind } from '../../shared/devices';

interface DevicesApi {
  devicesList(): Promise<Result<DeviceInfo[]>>;
  devicesFind(device: DeviceKind): Promise<Result<string>>;
  devicesRing(device: DeviceKind): Promise<Result<string>>;
  onDevicesRingLaptop?(cb: (info: { at: number }) => void): () => void;
}

const api = () => window.jarvis as typeof window.jarvis & Partial<DevicesApi>;

export function DevicesPanel() {
  const [devices, setDevices] = useState<DeviceInfo[] | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [laptopRingAt, setLaptopRingAt] = useState(0);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const load = useCallback(async () => {
    const a = api();
    if (typeof a.devicesList !== 'function') {
      setMsg('Die Geräte-Anbindung ist noch nicht bereit.');
      setDevices([]);
      return;
    }
    try {
      const r = await a.devicesList();
      if (r.ok && r.value) setDevices(r.value);
      else setMsg(r.error ?? 'Geräte konnten nicht geladen werden.');
    } catch {
      setMsg('Geräte konnten nicht geladen werden.');
    }
  }, []);

  useEffect(() => {
    void load();
    timer.current = setInterval(() => void load(), 10_000);
    const off = api().onDevicesRingLaptop?.((info) => {
      setLaptopRingAt(info.at);
      setMsg('🔔 Dein Handy lässt den Laptop klingeln – hier ist er!');
    });
    return () => {
      if (timer.current) clearInterval(timer.current);
      off?.();
    };
  }, [load]);

  const act = async (fn: () => Promise<Result<string>>) => {
    setBusy(true);
    try {
      const r = await fn();
      setMsg(r.ok ? (r.value ?? '') : (r.error ?? 'Das hat nicht geklappt.'));
      await load();
    } catch {
      setMsg('Das hat nicht geklappt. Ist die Handy-Brücke an?');
    } finally {
      setBusy(false);
    }
  };

  const now = Date.now();
  return (
    <div>
      <label className="field-label">📍 Geräte finden</label>
      <p className="muted">
        Finde dein Handy oder lass es klingeln – auch per Chat: „Finde mein Handy“ oder „Lass mein Handy klingeln“. {DEVICES_PRIVACY}
      </p>
      <p className="muted">
        Ehrlich: Klingeln und Standort gehen nur, wenn die Handy-Brücke an ist und die Handy-Seite im Browser offen ist (der Browser spielt Ton und
        Vibration ab und meldet den Standort nur mit deiner Erlaubnis). Ist die Seite zu, sagt Jarvis das ehrlich statt so zu tun, als ginge es.
      </p>
      {laptopRingAt > 0 && <p className="err">🔔 Das Handy hat den Laptop klingeln lassen ({timeText(laptopRingAt)}).</p>}
      {msg && <p role="status">{msg}</p>}
      {devices === null ? (
        <p>Lade Geräte …</p>
      ) : (
        <ul className="phone-devices">
          {devices.map((d) => (
            <li key={d.id} style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '8px 0' }}>
              <span>
                {d.kind === 'laptop' ? '💻' : '📱'} <b>{d.name}</b>{' '}
                <span className={d.connected ? 'ok' : 'muted'}>{d.connected ? '· verbunden' : '· nicht verbunden'}</span>
              </span>
              <small className="muted">
                {d.kind === 'laptop'
                  ? (d.note ?? 'Dieses Gerät.')
                  : `Zuletzt gesehen: ${d.lastSeen ? agoText(d.lastSeen, now) : 'noch nie'}${d.note ? ` · ${d.note}` : ''}`}
              </small>
              {d.kind === 'handy' && (
                <small className="muted">
                  {d.location
                    ? locationFresh(d.location, now)
                      ? `Standort von ${timeText(d.location.at)}${d.location.accuracy ? ` (Genauigkeit ca. ${d.location.accuracy} m)` : ''}`
                      : `Alter Standort von ${timeText(d.location.at)} – das Handy kann inzwischen woanders sein.`
                    : 'Kein Standort bekannt (Handy-Seite offen + „Standort teilen“ erlauben).'}
                </small>
              )}
              <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className="btn small" type="button" disabled={busy} onClick={() => void act(() => api().devicesFind!(d.kind))}>
                  {d.kind === 'laptop' ? 'Laptop-Status' : 'Handy finden'}
                </button>
                <button className="btn small" type="button" disabled={busy} onClick={() => void act(() => api().devicesRing!(d.kind))}>
                  🔔 Klingeln lassen
                </button>
                {d.location && (
                  <button className="btn small" type="button" onClick={() => void window.jarvis.openNews(mapsLink(d.location!))}>
                    🗺 Auf der Karte zeigen
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
      {devices !== null && !devices.some((d) => d.kind === 'handy') && (
        <p className="muted">Noch kein Handy gekoppelt. Schalte die Handy-Brücke ein („Handy verbinden“) und koppel das Handy einmal mit dem Code.</p>
      )}
      <button className="btn small" type="button" onClick={() => void load()}>
        Aktualisieren
      </button>
    </div>
  );
}
