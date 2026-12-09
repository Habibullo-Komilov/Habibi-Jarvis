// 0.99 (Phase 4, Punkt 9): Zug-Panel – Verbindungen suchen, anzeigen, überwachen.
// Daten: DB-API v6 über den Hauptprozess (bahn:journeys). Änderungen kommen als 'bahn:alert'.
import { useEffect, useState } from 'react';
import { formatJourney, type BahnJourney, type BahnWatchStatus } from '../../shared/bahn';

interface Props {
  onClose: () => void;
  say: (t: string) => void;
}

export function BahnPanel({ onClose, say }: Props) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [list, setList] = useState<BahnJourney[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [status, setStatus] = useState<BahnWatchStatus | null>(null);
  const [alert, setAlert] = useState('');

  const refreshStatus = () =>
    void window.jarvis.bahnStatus().then((r) => {
      if (r.ok) setStatus(r.value ?? null);
    });

  useEffect(() => {
    refreshStatus();
    const off = window.jarvis.onBahnAlert((text) => {
      setAlert(text);
      say(text);
      refreshStatus();
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function search() {
    setBusy(true);
    setMsg('');
    setAlert('');
    let when = '';
    if (date) {
      const d = new Date(`${date}T${time || '08:00'}:00`);
      if (!Number.isNaN(d.getTime())) when = d.toISOString();
    } else if (time) {
      const d = new Date();
      const [h, m] = time.split(':').map(Number);
      d.setHours(h || 0, m || 0, 0, 0);
      if (d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
      when = d.toISOString();
    }
    const r = await window.jarvis.bahnJourneys(from.trim(), to.trim(), when);
    setBusy(false);
    if (!r.ok) {
      setMsg(r.error ?? 'Die Bahn-Daten sind gerade nicht erreichbar.');
      setList([]);
      return;
    }
    const journeys = r.value ?? [];
    setList(journeys);
    if (!journeys.length) setMsg('Keine Verbindung gefunden. Prüfe bitte die Stationsnamen oder die Uhrzeit.');
    else say(`Ich habe ${journeys.length} Verbindungen gefunden. Die erste: ${formatJourney(journeys[0])}`);
  }

  async function watch(j: BahnJourney) {
    const r = await window.jarvis.bahnWatch(j);
    setMsg(r.ok ? (r.value ?? '') : (r.error ?? 'Überwachung fehlgeschlagen.'));
    if (r.ok) say(r.value ?? '');
    refreshStatus();
  }

  async function unwatch() {
    const r = await window.jarvis.bahnUnwatch();
    setMsg(r.ok ? (r.value ?? '') : (r.error ?? 'Fehlgeschlagen.'));
    refreshStatus();
  }

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Zugverbindungen">
        <div className="panel-title">
          🚆 ZUG
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          <input className="input" value={from} onChange={(e) => setFrom(e.target.value)} placeholder="Von (leer = Wohnort)" aria-label="Startbahnhof" />
          <input className="input" value={to} onChange={(e) => setTo(e.target.value)} placeholder="Nach" aria-label="Zielbahnhof" />
          <input className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Datum" />
          <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Uhrzeit" />
          <button className="btn primary" disabled={busy || to.trim().length < 2} onClick={() => void search()}>
            {busy ? 'Suche …' : 'Verbindungen suchen'}
          </button>
        </div>
        <p className="hint">Oder sag einfach: „Zug von Beispielstadt nach Hannover morgen um 8:30“ – und „Überwache meinen Zug“.</p>
        {alert && (
          <div className="hint warn" role="alert">
            🔔 {alert}
          </div>
        )}
        {msg && <div className="hint">{msg}</div>}
        {status?.watching && status.journey && (
          <div className="hint" role="status" style={{ border: '1px solid var(--border, #8884)', borderRadius: 10, padding: 10 }}>
            <b>Überwachte Fahrt:</b> {formatJourney(status.journey)}
            <div>{status.message ?? ''}</div>
            {status.lastChecked && <div className="muted">Letzte Prüfung: {new Date(status.lastChecked).toLocaleTimeString('de-DE')} · Prüfung alle 5 Minuten, solange Jarvis läuft.</div>}
            <button className="btn small" type="button" onClick={() => void unwatch()}>
              Überwachung beenden
            </button>
          </div>
        )}
        {list.map((j) => (
          <div key={j.id} style={{ border: '1px solid var(--border, #8884)', borderRadius: 10, padding: 10, marginTop: 8 }}>
            <div>
              <b>
                {new Date(j.departure).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} {j.from}
                {j.platform ? ` · Gleis ${j.platform}` : ''} → {new Date(j.arrival).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} {j.to}
              </b>
            </div>
            <div className="hint">
              {j.cancelled ? '❌ Fällt aus' : j.delayMin >= 1 ? `⏱ ${j.delayMin} Min Verspätung` : '✔ pünktlich'} · {j.transfers === 0 ? 'ohne Umsteigen' : `${j.transfers} Umstieg${j.transfers > 1 ? 'e' : ''}`} · {j.trains.join(' → ')}
            </div>
            <div className="row">
              <button className="btn small" type="button" onClick={() => say(formatJourney(j))}>
                🔊 Vorlesen
              </button>
              <button className="btn small primary" type="button" onClick={() => void watch(j)}>
                👁 Überwachen
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
