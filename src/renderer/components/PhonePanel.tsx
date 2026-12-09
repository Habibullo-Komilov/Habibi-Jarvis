// 0.56: Fenster „Handy verbinden“ – Handy-Brücke ein/aus, Adresse + Kopplungscode, gekoppelte Geräte.
import { useEffect, useState } from 'react';
import type { PhoneBridgeStatus } from '../../main/phoneBridge';
import { webUrl } from '../../shared/phoneBridge';

export function PhonePanel({ onClose }: { onClose: () => void }) {
  const [st, setSt] = useState<PhoneBridgeStatus | null>(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    void window.jarvis.phoneStatus().then(setSt);
    const off = window.jarvis.onPhoneStatus(setSt);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      off();
      clearInterval(t);
    };
  }, []);
  const left = st?.code ? Math.max(0, Math.round((st.codeExpires - now) / 1000)) : 0;
  const addr = st?.addresses[0];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Handy verbinden">
      <div className="modal phone-panel">
        <div className="modal-head">
          <strong>📱 HANDY VERBINDEN</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {!st ? (
            <p>Lade …</p>
          ) : (
            <>
              <div className="phone-row">
                <span>
                  Handy-Brücke (Heim-WLAN und unterwegs über Tailscale): <b className={st.running ? 'ok' : ''}>{st.running ? 'AN' : 'AUS'}</b>
                </span>
                <button className={'btn small' + (st.running ? '' : ' primary')} type="button" onClick={() => void window.jarvis.phoneSet(!st.running).then(setSt)}>
                  {st.running ? 'Ausschalten' : 'Einschalten'}
                </button>
              </div>
              {st.error && <p className="err">⚠ {st.error}</p>}
              {st.running && (
                <>
                  <div className="phone-box">
                    <div>
                      <small>Adresse in der Handy-App</small>
                      <div className="phone-big">{addr ?? 'kein WLAN gefunden'}</div>
                      {st.addresses.length > 1 && <small>weitere: {st.addresses.slice(1).join(', ')}</small>}
                    </div>
                    <div>
                      <small>Kopplungscode</small>
                      {st.code ? (
                        <>
                          <div className="phone-big code">{st.code.replace(/(\d{3})(\d{3})/, '$1 $2')}</div>
                          <small>noch {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')} Minuten gültig</small>
                        </>
                      ) : (
                        <button className="btn small primary" type="button" onClick={() => void window.jarvis.phoneNewCode().then(setSt)}>
                          Code anzeigen
                        </button>
                      )}
                    </div>
                  </div>
                  <ol className="phone-steps">
                    <li>Handy im selben WLAN wie der Laptop.</li>
                    <li>Jarvis-App öffnen → ⚙ → „Laptop verbinden“.</li>
                    <li>Adresse und Code eintippen → „Koppeln“.</li>
                    <li>Fragt Windows, ob Jarvis im Netzwerk erreichbar sein darf: nur „Private Netzwerke“ erlauben.</li>
                  </ol>
                  {/* 0.89: unterwegs über Tailscale – Handy-Seite im Browser */}
                  <div className="phone-box">
                    <div>
                      <small>🌍 Unterwegs (Tailscale) – im Handy-Browser öffnen</small>
                      {st.tailscale?.length ? (
                        <div className="phone-big" style={{ fontSize: '1.05em', wordBreak: 'break-all' }}>
                          {webUrl(st.tailscale[0], st.port)}
                        </div>
                      ) : (
                        <div className="muted">Tailscale ist auf dem Laptop gerade nicht verbunden.</div>
                      )}
                    </div>
                  </div>
                  <ol className="phone-steps">
                    <li>Auf dem Handy die App „Tailscale“ aus dem Play Store installieren und mit demselben Konto anmelden wie am Laptop.</li>
                    <li>Im Handy-Browser die Adresse oben öffnen, den Kopplungscode eingeben → „Koppeln“.</li>
                    <li>Tipp: Seite zum Startbildschirm hinzufügen. Der Laptop muss an sein und Jarvis laufen.</li>
                  </ol>
                </>
              )}
              <h4>Gekoppelte Handys</h4>
              {st.devices.length === 0 ? (
                <p className="muted">Noch keins.</p>
              ) : (
                <ul className="phone-devices">
                  {st.devices.map((d) => (
                    <li key={d.id}>
                      <span>
                        {d.web ? '🌐' : '📱'} {d.name} {d.web && <small>(Browser, Tailscale)</small>} <small>· zuletzt {new Date(d.lastSeen).toLocaleString('de-DE', { dateStyle: 'short', timeStyle: 'short' })}</small>
                      </span>
                      <button className="btn small" type="button" onClick={() => void window.jarvis.phoneRemove(d.id).then(setSt)}>
                        Entkoppeln
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="hint">
                🔒 Nur im Heim-WLAN (Handy-App, verschlüsselt) oder über Tailscale (Handy-Seite, verschlüsselt). Bestätigen (Ja/Nein), Löschen, Senden und Herunterfahren gehen weiterhin nur direkt am Laptop. Antworten auf Handy-Nachrichten liest
                der Laptop nicht laut vor.
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
