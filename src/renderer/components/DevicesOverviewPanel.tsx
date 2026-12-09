// 1.3.0 (Phase 8): „Verbundene Geräte“ – ehrliche Übersicht, was mit welchem
// Gerät geht. Fähigkeiten zählen nur als bereit, wenn das Gerät wirklich
// verbunden ist. Der Laptop selbst ist immer dabei (Jarvis läuft auf ihm),
// das Handy kommt aus der echten adb-Probe.
import { useCallback, useEffect, useState } from 'react';
import {
  buildDeviceOverview,
  mergeDeviceProbe,
  type ConnectedDevice,
  type DeviceProbe,
} from '../../shared/devicesOverview';
import {
  connectionStateFromProbe,
  phoneCapabilities,
  type PhoneSetupProbe,
} from '../../shared/phoneSetup';

type ProbeResult = { ok: true; value: PhoneSetupProbe } | { ok: false; error?: string };

/** Lokale Sicht auf die Preload-API – bewusst ohne globale Deklaration. */
interface JarvisDevicesApi {
  phoneProbe?: () => Promise<ProbeResult>;
}

function jarvisApi(): JarvisDevicesApi | undefined {
  return (window as unknown as { jarvis?: JarvisDevicesApi }).jarvis;
}

interface Props {
  onClose: () => void;
  /** Öffnet den Handy-Einrichtungs-Assistenten (falls verdrahtet). */
  onOpenPhoneSetup?: () => void;
}

const STATUS_COLOR: Record<string, string> = {
  connected: '#34d399',
  offline: '#f87171',
  unknown: '#94a3b8',
};

/** Der Laptop, auf dem Jarvis läuft – PC-Status ist immer ehrlich lesbar. */
const LAPTOP_DEVICE: ConnectedDevice = {
  id: 'laptop',
  name: 'Dieser Laptop',
  kind: 'pc',
  status: 'connected',
  capabilities: ['pc-status', 'open-folder', 'file-search'],
};

function phoneProbeFromAdb(probe: PhoneSetupProbe): DeviceProbe[] {
  const connection = connectionStateFromProbe(probe);
  const ready = probe.devices.find((d) => d.state === 'device');
  const any = probe.devices[0];
  if (!any) {
    return [{ id: 'phone', name: 'Handy', kind: 'phone', status: 'offline', capabilities: [] }];
  }
  const status = connection === 'connected' ? 'connected' : connection === 'offline' ? 'offline' : 'unknown';
  const caps = phoneCapabilities(connection).map((c) => c.id);
  return [
    {
      id: 'phone',
      name: ready?.model ?? any.model ?? 'Handy',
      kind: 'phone',
      status,
      capabilities: [...caps, 'battery'],
      lastSeen: new Date().toISOString(),
    },
  ];
}

export function DevicesOverviewPanel({ onClose, onOpenPhoneSetup }: Props) {
  const [devices, setDevices] = useState<ConnectedDevice[]>([LAPTOP_DEVICE]);
  const [busy, setBusy] = useState(false);
  const [probeMissing, setProbeMissing] = useState(false);
  const [msg, setMsg] = useState('');

  const refresh = useCallback(async () => {
    const api = jarvisApi();
    if (!api?.phoneProbe) {
      setProbeMissing(true);
      return;
    }
    setProbeMissing(false);
    setBusy(true);
    const r = await api.phoneProbe();
    setBusy(false);
    if (!r.ok) {
      setMsg(r.error ?? 'Die Geräte-Prüfung ist fehlgeschlagen.');
      return;
    }
    setMsg('');
    setDevices((prev) => mergeDeviceProbe(prev, phoneProbeFromAdb(r.value)));
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const overview = buildDeviceOverview(devices);
  const phoneConnected = devices.some((d) => d.kind === 'phone' && d.status === 'connected');

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Verbundene Geräte" style={{ maxWidth: 720, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          🔌 VERBUNDENE GERÄTE <span className="hint">ehrlich geprüft – nichts vorgetäuscht</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>

        <div className="card" style={{ padding: 12, marginBottom: 10, textAlign: 'center' }}>
          <div style={{ fontSize: 17, fontWeight: 700 }}>{overview.summary}</div>
          <div className="hint">
            {overview.connectedCount} von {overview.totalCount} Geräten verbunden
          </div>
        </div>

        <div className="row">
          <button className="btn" disabled={busy} onClick={() => void refresh()}>
            {busy ? 'Prüfe …' : '🔄 Neu prüfen'}
          </button>
          {probeMissing && (
            <span className="hint" role="status">
              Prüfung nicht verfügbar – Jarvis neu starten.
            </span>
          )}
          {msg && (
            <span className="hint" role="status">
              {msg}
            </span>
          )}
        </div>

        {!phoneConnected && (
          <div className="card" style={{ padding: 14, marginTop: 10 }}>
            <div style={{ fontSize: 15, fontWeight: 700 }}>📵 Noch kein Handy verbunden</div>
            <div className="hint" style={{ marginTop: 4 }}>
              Dein Handy erscheint hier, sobald die Einrichtung abgeschlossen ist. Der Assistent führt dich Schritt für Schritt durch.
            </div>
            {onOpenPhoneSetup && (
              <div className="row" style={{ marginTop: 8 }}>
                <button className="btn" onClick={onOpenPhoneSetup}>
                  📱 Handy einrichten
                </button>
              </div>
            )}
          </div>
        )}

        {overview.devices.map((view) => (
          <div key={view.device.id} className="card" style={{ padding: 12, marginTop: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span>
                {view.kindIcon} <strong>{view.device.name}</strong> <span className="hint">({view.kindLabel})</span>
              </span>
              <span style={{ color: STATUS_COLOR[view.device.status] ?? '#94a3b8', fontWeight: 600 }}>
                {view.device.status === 'connected' ? '✅' : view.device.status === 'offline' ? '📴' : '❔'} {view.statusLabel}
              </span>
            </div>
            <div className="hint" style={{ marginTop: 4 }}>
              {view.detail}
              {view.device.lastSeen && <> · zuletzt gesehen: {new Date(view.device.lastSeen).toLocaleString('de-DE')}</>}
            </div>
            {view.capabilities.length > 0 && (
              <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {view.capabilities.map((cap) => (
                  <span
                    key={cap.id}
                    title={cap.detail}
                    style={{
                      padding: '3px 8px',
                      borderRadius: 999,
                      fontSize: 12,
                      border: '1px solid rgba(148,163,184,0.4)',
                      opacity: cap.available ? 1 : 0.55,
                    }}
                  >
                    {cap.icon} {cap.label}
                    {cap.available ? '' : ' (nicht verfügbar)'}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}

        {overview.byCapability.length > 0 && (
          <div className="card" style={{ padding: 14, marginTop: 14 }}>
            <div style={{ fontSize: 16, fontWeight: 700 }}>🧭 Was geht mit welchem Gerät?</div>
            {overview.byCapability.map((cap) => (
              <div key={cap.capabilityId} className="row" style={{ justifyContent: 'space-between', marginTop: 10 }}>
                <span>
                  {cap.icon} <strong>{cap.label}</strong>
                  <div className="hint">{cap.detail}</div>
                </span>
                <span style={{ fontWeight: 600, color: cap.available ? '#34d399' : '#94a3b8' }}>
                  {cap.available ? '✅ geht' : '— geht gerade nicht'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
