// 0.99 (Phase 4, Punkt 7): Diagnose & Reparatur – ohne Props (Geräte werden intern erhoben).
// Prüfen → Ampeln (gut/Problem) → je Problem ein Reparatur-Knopf mit Bestätigungsdialog → ehrliches Ergebnis.
import { useState } from 'react';
import { DIAGNOSE_REPAIRS, diagnoseStatusText, type DiagnoseItem, type DiagnoseRepairId, type DiagnoseReport } from '../../shared/diagnose';

const DOT: Record<DiagnoseItem['status'], string> = { ok: '#3ecf6f', warn: '#f5c451', error: '#ff6b6b', info: '#8ab4ff' };

async function collectDevices(): Promise<{ mic: boolean; camera: boolean }> {
  try {
    const list = await navigator.mediaDevices.enumerateDevices();
    return { mic: list.some((d) => d.kind === 'audioinput'), camera: list.some((d) => d.kind === 'videoinput') };
  } catch {
    return { mic: false, camera: false };
  }
}

export function DiagnosePanel() {
  const [report, setReport] = useState<DiagnoseReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [repairBusy, setRepairBusy] = useState<DiagnoseRepairId | null>(null);
  const [confirm, setConfirm] = useState<DiagnoseRepairId | null>(null);
  const [result, setResult] = useState('');
  const [err, setErr] = useState('');

  async function run() {
    setBusy(true);
    setErr('');
    setResult('');
    setConfirm(null);
    const devices = await collectDevices();
    const r = await window.jarvis.diagnoseRun(devices);
    setBusy(false);
    if (r.ok && r.value) setReport(r.value);
    else setErr(r.error ?? 'Die Diagnose ist fehlgeschlagen.');
  }

  async function repair(id: DiagnoseRepairId) {
    setRepairBusy(id);
    setErr('');
    const r = await window.jarvis.diagnoseRepair(id);
    setRepairBusy(null);
    setConfirm(null);
    if (r.ok) {
      setResult(r.value ?? 'Erledigt.');
      await run();
    } else setErr(r.error ?? 'Die Reparatur ist fehlgeschlagen.');
  }

  return (
    <div className="diagnose-panel">
      <h3>Diagnose &amp; Reparatur</h3>
      <p className="hint">
        Jarvis prüft Internet, KI-Anbieter und Schlüssel, Speicher, Stimme, Mikrofon und Kamera. Reparaturen sind sicher und umkehrbar – ausgeführt wird nur nach deiner Bestätigung. Jarvis ändert nie seinen eigenen Programmcode.
      </p>
      <button type="button" className="btn primary" disabled={busy} onClick={() => void run()}>
        {busy ? 'Prüfe …' : report ? 'Erneut prüfen' : 'Jetzt prüfen'}
      </button>
      {err && <div className="hint warn">{err}</div>}
      {result && <div className="hint" role="status">✔ {result}</div>}
      {report && (
        <>
          <p role="status">
            <b>{report.summary}</b> <span className="muted">(geprüft {new Date(report.at).toLocaleTimeString('de-DE')})</span>
          </p>
          {report.items.map((item) => (
            <div key={item.id} style={{ border: '1px solid var(--border, #8884)', borderRadius: 10, padding: 10, marginTop: 8 }}>
              <div>
                <span aria-hidden="true" style={{ color: DOT[item.status] }}>●</span> <b>{item.label}</b> – {diagnoseStatusText(item.status)}
              </div>
              <div className="hint">{item.detail}</div>
              {item.repair && confirm !== item.repair && (
                <button type="button" className="btn small" disabled={repairBusy !== null} onClick={() => setConfirm(item.repair!)}>
                  🔧 {item.repairLabel ?? DIAGNOSE_REPAIRS[item.repair].label}
                </button>
              )}
              {item.repair && confirm === item.repair && (
                <div className="hint warn" role="alertdialog" aria-label="Reparatur bestätigen">
                  <p>
                    <b>Wirklich ausführen?</b> {DIAGNOSE_REPAIRS[item.repair].confirmText}
                  </p>
                  <div className="row">
                    <button type="button" className="btn primary small" disabled={repairBusy !== null} onClick={() => void repair(item.repair!)}>
                      {repairBusy === item.repair ? 'Führe aus …' : 'Ja, ausführen'}
                    </button>
                    <button type="button" className="btn small" disabled={repairBusy !== null} onClick={() => setConfirm(null)}>
                      Abbrechen
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  );
}
