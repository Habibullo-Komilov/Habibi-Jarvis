// 1.0.0 (Phase 5): Handy-Steuerung – Jarvis steuert des Nutzers Handy per ADB, aber nur mit Freigabekarte.
// Anrufe brauchen zwei Bestätigungen. Banking-, Passwort-Apps und Notrufnummern sind immer blockiert.
// Not-Aus stoppt alles sofort. Protokoll zeigt jede Aktion (Nummern maskiert).
import { useEffect, useState } from 'react';
import type { HarnessActionInput, HarnessLogView, HarnessProposalView, HarnessStatus } from '../../shared/types';

interface Props {
  onClose: () => void;
  say: (t: string) => void;
}

const QUICK_APPS: { label: string; packageName: string }[] = [
  { label: '⏰ Uhr', packageName: 'com.google.android.deskclock' },
  { label: '⏰ Uhr (Xiaomi)', packageName: 'com.android.deskclock' },
  { label: '⚙ Einstellungen', packageName: 'com.android.settings' },
  { label: '📷 Kamera', packageName: 'com.android.camera' },
  { label: '🗓 Kalender', packageName: 'com.google.android.calendar' }
];

export function PhoneHarnessPanel({ onClose, say }: Props) {
  const [status, setStatus] = useState<HarnessStatus | null>(null);
  const [proposal, setProposal] = useState<HarnessProposalView | null>(null);
  const [log, setLog] = useState<HarnessLogView[]>([]);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [pkg, setPkg] = useState('com.google.android.deskclock');
  const [appName, setAppName] = useState('Uhr');
  const [text, setText] = useState('');
  const [number, setNumber] = useState('');
  const [tapX, setTapX] = useState('540');
  const [tapY, setTapY] = useState('1200');

  const refresh = async () => {
    const r = await window.jarvis.harnessStatus();
    if (r.ok && r.value) setStatus(r.value);
    const l = await window.jarvis.harnessLog();
    if (l.ok && l.value) setLog(l.value);
  };

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const propose = async (action: HarnessActionInput) => {
    setBusy(true);
    setMsg('');
    const r = await window.jarvis.harnessPropose(action);
    setBusy(false);
    if (!r.ok || !r.value) {
      setMsg(r.error ?? 'Das hat nicht geklappt.');
      return;
    }
    setProposal(r.value);
    if (r.value.status === 'blockiert') say(`Diese Aktion ist blockiert. ${r.value.reason ?? ''}`);
    else say(`Freigabe nötig: ${r.value.description}`);
    void refresh();
  };

  const confirm = async () => {
    if (!proposal) return;
    setBusy(true);
    const r = await window.jarvis.harnessConfirm(proposal.id);
    setBusy(false);
    if (!r.ok || !r.value) {
      setMsg(r.error ?? 'Das hat nicht geklappt.');
      return;
    }
    setProposal(r.value);
    if (r.value.status === 'anruf-vorbereitet') say('Anruf vorbereitet. Bitte noch einmal mit „Ja, wirklich anrufen“ bestätigen.');
    else if (r.value.status === 'ausgefuehrt') say('Erledigt.');
    else if (r.value.resultMessage) say(r.value.resultMessage);
    void refresh();
  };

  const abort = async () => {
    if (!proposal) return;
    const r = await window.jarvis.harnessAbort(proposal.id);
    if (r.ok && r.value) setProposal(r.value);
    void refresh();
  };

  const stop = async () => {
    const r = await window.jarvis.harnessStop();
    if (r.ok) {
      say('Not-Aus aktiv. Alle Handy-Aktionen sind gestoppt.');
      setProposal(null);
    }
    void refresh();
  };

  const resetStop = async () => {
    await window.jarvis.harnessResetStop();
    say('Not-Aus zurückgesetzt. Handy-Steuerung geht wieder.');
    void refresh();
  };

  const connected = status?.status === 'verbunden';

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Handy-Steuerung" style={{ maxWidth: 760 }}>
        <div className="panel-title">
          📱 HANDY-STEUERUNG
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>

        <div className="hint" role="status" style={{ border: '1px solid var(--border, #8884)', borderRadius: 10, padding: 10 }}>
          <b>Verbindung:</b>{' '}
          {status ? (
            <>
              {connected ? '🟢 verbunden' : status.status === 'unauthorized' ? '🟠 Bestätigung auf dem Handy nötig' : status.status === 'mehrere' ? '🟠 mehrere Handys' : '🔴 nicht verbunden'} – {status.message}
              {status.deviceId ? ` (Gerät ${status.deviceId})` : ''}
              <div>{status.hint}</div>
              {!status.adbFound && <div>ADB fehlt noch auf dem Laptop – die Anleitung erklärt die Einrichtung (5 Minuten).</div>}
            </>
          ) : (
            'prüfe …'
          )}
          <div className="row" style={{ marginTop: 6 }}>
            <button className="btn small" onClick={() => void refresh()}>
              ↻ Status prüfen
            </button>
            <button
              className="btn small"
              onClick={() =>
                void window.jarvis.harnessOpenGuide().then((r) => {
                  if (!r.ok) setMsg(r.error ?? 'Anleitung nicht gefunden.');
                })
              }
            >
              📖 Einrichtungs-Anleitung öffnen
            </button>
          </div>
        </div>

        {status?.emergencyStopped ? (
          <div className="hint warn" role="alert" style={{ marginTop: 8 }}>
            ⛔ NOT-AUS ist aktiv – keine Handy-Aktionen möglich.
            <div className="row">
              <button className="btn small primary" onClick={() => void resetStop()}>
                Not-Aus zurücksetzen
              </button>
            </div>
          </div>
        ) : (
          <button className="btn" style={{ marginTop: 8, background: '#c62828', color: '#fff', fontWeight: 700 }} onClick={() => void stop()}>
            ⛔ NOT-AUS – alles stoppen
          </button>
        )}

        {msg && <div className="hint warn">{msg}</div>}

        {proposal && proposal.status !== 'ausgefuehrt' && proposal.status !== 'abgebrochen' && (
          <div className="hint" role="alertdialog" aria-label="Freigabekarte" style={{ border: '2px solid var(--accent, #4da3ff)', borderRadius: 12, padding: 12, marginTop: 10 }}>
            <b>Freigabe nötig:</b> {proposal.description}
            {proposal.status === 'blockiert' && <div>🚫 Blockiert: {proposal.reason}</div>}
            {proposal.status === 'anruf-vorbereitet' && <div>Der Anruf ist vorbereitet. Erst der zweite Klick ruft wirklich an.</div>}
            {proposal.resultMessage && <div>{proposal.resultMessage}</div>}
            <div className="row" style={{ marginTop: 8 }}>
              {proposal.status !== 'blockiert' && (
                <button className="btn primary" disabled={busy} onClick={() => void confirm()}>
                  {proposal.confirmationLabel}
                </button>
              )}
              <button className="btn" disabled={busy} onClick={() => void abort()}>
                Abbrechen
              </button>
            </div>
          </div>
        )}
        {proposal?.status === 'ausgefuehrt' && (
          <div className="hint" role="status" style={{ marginTop: 10 }}>
            ✔ Ausgeführt: {proposal.description} {proposal.resultMessage ?? ''}
          </div>
        )}

        <h4>App öffnen</h4>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {QUICK_APPS.map((a) => (
            <button
              key={a.packageName + a.label}
              className="btn small"
              disabled={busy}
              onClick={() => {
                setPkg(a.packageName);
                setAppName(a.label.replace(/^[^ ]+ /, ''));
                void propose({ kind: 'openApp', packageName: a.packageName, appName: a.label });
              }}
            >
              {a.label}
            </button>
          ))}
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          <input className="input" value={appName} onChange={(e) => setAppName(e.target.value)} placeholder="App-Name" aria-label="App-Name" />
          <input className="input" value={pkg} onChange={(e) => setPkg(e.target.value)} placeholder="Paketname, z. B. com.android.settings" aria-label="Paketname" style={{ minWidth: 260 }} />
          <button className="btn small primary" disabled={busy || !pkg.trim()} onClick={() => void propose({ kind: 'openApp', packageName: pkg.trim(), appName: appName.trim() || undefined })}>
            Öffnen vorschlagen
          </button>
        </div>

        <h4>Schreiben & Tippen</h4>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Text, der auf dem Handy geschrieben wird" aria-label="Text" style={{ minWidth: 280 }} />
          <button className="btn small" disabled={busy || !text.trim()} onClick={() => void propose({ kind: 'type', text })}>
            Schreiben vorschlagen
          </button>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
          <label>
            X <input className="input" value={tapX} onChange={(e) => setTapX(e.target.value)} size={5} aria-label="X-Position" />
          </label>
          <label>
            Y <input className="input" value={tapY} onChange={(e) => setTapY(e.target.value)} size={5} aria-label="Y-Position" />
          </label>
          <button className="btn small" disabled={busy} onClick={() => void propose({ kind: 'tap', x: Number(tapX), y: Number(tapY) })}>
            Tippen vorschlagen
          </button>
          <button className="btn small" disabled={busy} onClick={() => void propose({ kind: 'swipe', x1: 540, y1: 1800, x2: 540, y2: 700, durationMs: 300 })}>
            Nach oben wischen
          </button>
          <button className="btn small" disabled={busy} onClick={() => void propose({ kind: 'back' })}>
            ◀ Zurück
          </button>
          <button className="btn small" disabled={busy} onClick={() => void propose({ kind: 'home' })}>
            ⌂ Startbildschirm
          </button>
        </div>

        <h4>Anrufen (doppelte Bestätigung)</h4>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          <input className="input" value={number} onChange={(e) => setNumber(e.target.value)} placeholder="Telefonnummer" aria-label="Telefonnummer" />
          <button className="btn small" disabled={busy || !number.trim()} onClick={() => void propose({ kind: 'call', number: number.trim() })}>
            Anruf vorschlagen
          </button>
        </div>
        <p className="hint">Notrufnummern (112, 110) und Banking-/Passwort-Apps sind immer blockiert. Jede Aktion erscheint erst als Freigabekarte – Jarvis führt nie etwas ohne deinen Klick aus.</p>

        <h4>Protokoll</h4>
        {log.length === 0 && <p className="hint">Noch keine Handy-Aktionen.</p>}
        {log.slice(0, 15).map((e, i) => (
          <div key={i} className="hint" style={{ borderBottom: '1px solid var(--border, #8883)', padding: '4px 0' }}>
            {new Date(e.timestamp).toLocaleTimeString('de-DE')} · {e.summary} → <b>{e.result}</b>
            {e.detail ? ` (${e.detail})` : ''}
          </div>
        ))}
      </div>
    </div>
  );
}
