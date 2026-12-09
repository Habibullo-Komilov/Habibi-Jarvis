// 1.2.0 (Phase 7): Echte Funktionen – ehrlicher Status aus echten Prüfungen, kein Fake.
// „Testen“ führt die echte Prüfung aus oder öffnet die echte Funktion.
import { useCallback, useEffect, useState } from 'react';
import { evaluateFunctions, summarizeFunctions, type FunctionCheck, type FunctionProbes } from '../../shared/functionStatus';

interface Props {
  onClose: () => void;
  say: (t: string) => void;
  onOpenCamera: () => void;
  onOpenPhone: () => void;
  onOpenKnowledge: () => void;
  onOpenSettings: () => void;
}

const STATE_CHIP: Record<string, { label: string; color: string }> = {
  ready: { label: '✅ bereit', color: '#34d399' },
  'needs-setup': { label: '🛠️ Einrichtung fehlt', color: '#fbbf24' },
  offline: { label: '📴 offline', color: '#f87171' },
  unknown: { label: '❔ ungeprüft', color: '#94a3b8' }
};

async function cameraPermission(): Promise<FunctionProbes['cameraPermission']> {
  try {
    const p = await navigator.permissions.query({ name: 'camera' as PermissionName });
    return p.state === 'granted' ? 'granted' : p.state === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'unknown';
  }
}

export function FunctionsPanel({ onClose, say, onOpenCamera, onOpenPhone, onOpenKnowledge, onOpenSettings }: Props) {
  const [checks, setChecks] = useState<FunctionCheck[] | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState('');

  const refresh = useCallback(async () => {
    setBusy('refresh');
    const [r, cam] = await Promise.all([window.jarvis.functionsProbes(), cameraPermission()]);
    setBusy('');
    if (!r.ok || !r.value) {
      setMsg(r.error ?? 'Prüfungen konnten nicht laufen.');
      return;
    }
    setChecks(evaluateFunctions({ ...r.value, cameraPermission: cam }));
    setMsg('');
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function test(c: FunctionCheck) {
    if (c.testAction === 'test-camera') return onOpenCamera();
    if (c.testAction === 'test-phone') return onOpenPhone();
    if (c.testAction === 'test-knowledge') return onOpenKnowledge();
    if (c.testAction === 'test-gmail' || c.testAction === 'test-outlook') return onOpenSettings();
    setBusy(c.id);
    const r = await window.jarvis.functionsTest(c.id);
    setBusy('');
    if (r.ok && r.value) {
      setMsg(r.value);
      say(r.value);
    } else {
      setMsg(r.error ?? 'Test fehlgeschlagen.');
    }
    void refresh();
  }

  const summary = checks ? summarizeFunctions(checks) : null;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Echte Funktionen" style={{ maxWidth: 720, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          ✅ ECHTE FUNKTIONEN <span className="hint">ehrlich geprüft – nichts vorgetäuscht</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        {summary && (
          <div className="card" style={{ padding: 12, marginBottom: 10, textAlign: 'center' }}>
            <div style={{ fontSize: 20, fontWeight: 700 }}>{summary.headline}</div>
            <div className="hint">
              {summary.ready} bereit · {summary.needsSetup} brauchen Einrichtung · {summary.offline} offline
            </div>
          </div>
        )}
        <div className="row">
          <button className="btn" disabled={busy === 'refresh'} onClick={() => void refresh()}>
            🔄 Neu prüfen
          </button>
          {msg && (
            <span className="hint" role="status">
              {msg}
            </span>
          )}
        </div>
        {!checks && <div className="hint" style={{ marginTop: 10 }}>Prüfungen laufen …</div>}
        {checks?.map((c) => (
          <div key={c.id} className="card" style={{ padding: 12, marginTop: 10 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span>
                {c.icon} <strong>{c.label}</strong>
              </span>
              <span style={{ color: STATE_CHIP[c.state]?.color ?? '#94a3b8', fontWeight: 600 }}>{STATE_CHIP[c.state]?.label ?? c.state}</span>
            </div>
            <div className="hint" style={{ marginTop: 4 }}>
              {c.detail}
            </div>
            <div className="row" style={{ marginTop: 8 }}>
              <button className="btn small" disabled={busy === c.id} onClick={() => void test(c)}>
                {busy === c.id ? 'Teste …' : '▶ Testen'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
