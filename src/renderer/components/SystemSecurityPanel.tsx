// 1.3.0 (Phase 8): Sicherheits-Panel – nur Verteidigung, ehrliche Ampel.
// Zeigt echte Proben (netstat, Update-Status) – Auffälliges heißt „prüfen“.
import { useState } from 'react';
import {
  type ApprovalLike,
  type NetConnection,
  type SecurityReport,
  type WindowsUpdateStatus,
} from '../../shared/securityPanel';

export interface SecurityProbeData {
  connections: NetConnection[];
  updateStatus: WindowsUpdateStatus;
  approvals: ApprovalLike[];
  defenderActive?: boolean;
}

const LIGHT_STYLE: Record<SecurityReport['light'], string> = {
  grün: '#34d399',
  gelb: '#fbbf24',
  rot: '#f87171',
};

export function SystemSecurityPanel({ onProbe }: { onProbe?: () => Promise<SecurityReport> }) {
  const [report, setReport] = useState<SecurityReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const runProbe = async () => {
    if (!onProbe) return;
    setBusy(true);
    setError('');
    try {
      const data = await onProbe();
      setReport(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Die Prüfung ist fehlgeschlagen.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{ padding: 12 }}>
      <h3 style={{ marginTop: 0 }}>🛡️ Sicherheit</h3>
      <div className="hint">
        Jarvis schaut nur zu deiner Verteidigung hin: aktive Verbindungen (netstat), Windows-Updates und offene Freigaben.
        Keine Angriffs-Werkzeuge, keine Scans fremder Geräte.
      </div>

      <button onClick={runProbe} disabled={!onProbe || busy} style={{ marginTop: 10 }}>
        {busy ? 'Prüfung läuft …' : '🔍 Sicherheits-Prüfung starten'}
      </button>
      {!onProbe && <div className="hint">Die Prüfung ist in dieser Ansicht noch nicht verbunden – im fertigen Jarvis startet sie hier echte Windows-Proben.</div>}
      {error && <div style={{ color: '#f87171', marginTop: 8 }}>{error}</div>}

      {!report && !busy && (
        <div className="hint" style={{ marginTop: 10 }}>
          Noch keine Prüfung gelaufen. Starte die Prüfung, dann siehst du hier die ehrliche Ampel mit Begründung.
        </div>
      )}

      {report && (
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 20, color: LIGHT_STYLE[report.light] }}>
            {report.light === 'grün' ? '🟢' : report.light === 'gelb' ? '🟡' : '🔴'} Ampel: {report.light}
          </div>
          <p>{report.reason}</p>
          <ul style={{ paddingLeft: 18 }}>
            <li>Verbindungen: {report.summary.total} gesamt, {report.summary.established} aktiv, {report.summary.listening} lauschend, {report.summary.external} nach außen</li>
            <li>Freigaben: {report.approvals.text}</li>
          </ul>
          {report.summary.suspicious.map((s, i) => (
            <div key={i} style={{ color: '#fbbf24' }}>⚠️ Prüfen: {s.text}</div>
          ))}
          <div className="hint">{report.summary.honestNote}</div>
          <div className="hint">Ehrlich: Eine Momentaufnahme – sie ersetzt keinen Virenscan und ist keine Garantie.</div>
        </div>
      )}
    </div>
  );
}
