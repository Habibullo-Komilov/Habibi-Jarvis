// Karte für einen Vorschlag von Jarvis (E-Mail, Termin oder Erinnerung). Ausgeführt wird NUR nach Klick – bei „Senden“ zusätzlich mit Rückfrage.
import { phoneForCheck } from '../../shared/personal';
import { useState } from 'react';
import type { JarvisAction } from '../../shared/types';
import { actionRepeat, reminderIcon, repeatText } from '../../shared/repeat';

interface Props {
  action: JarvisAction;
  done?: string;
  onDone: (result: string) => void;
}

function when(start: string, end?: string, allDay?: boolean) {
  const s = new Date(start.length === 10 ? start + 'T00:00' : start);
  const day = s.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  if (allDay) return `${day}, ganztägig`;
  const t = (d: Date) => d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return `${day}, ${t(s)}${end ? `–${t(new Date(end))}` : ''} Uhr`;
}

export function ActionCard({ action, done, onDone }: Props) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [text, setText] = useState(action.typ === 'email' ? action.text : '');

  async function run(mode: 'send' | 'draft' | 'add' | 'save' | 'local') {
    if (mode === 'send' && action.typ === 'email' && !confirm(`Diese E-Mail jetzt wirklich an ${action.an} senden?`)) return;
    setBusy(true);
    setErr(null);
    const a = action.typ === 'email' ? { ...action, text } : action;
    const r = await window.jarvis.runAction(a, mode, 'klick');
    setBusy(false);
    if (r.ok) onDone('✔ ' + r.value);
    else setErr(r.error ?? 'Fehlgeschlagen.');
  }

  return (
    <div className="action-card">
      {action.typ === 'email' ? (
        <>
          <div className="action-head">✉ E-MAIL-VORSCHLAG{action.antwortAuf ? ' (Antwort)' : ''}</div>
          <div className="action-row">
            <span>An</span>
            <b>{action.an}</b>
          </div>
          <div className="action-row">
            <span>Betreff</span>
            <b>{action.betreff}</b>
          </div>
          <textarea className="input action-text" value={text} disabled={!!done || busy} onChange={(e) => setText(e.target.value)} rows={5} />
        </>
      ) : action.typ === 'erinnerung' ? (
        <>
          <div className="action-head">
            {reminderIcon({ kind: action.frist ? 'frist' : 'erinnerung', category: action.art })}{' '}
            {action.frist ? 'FRIST-VORSCHLAG' : action.art === 'medikament' ? 'MEDIKAMENTEN-ERINNERUNG' : action.art === 'wasser' ? 'TRINK-ERINNERUNG' : 'ERINNERUNG-VORSCHLAG'}
          </div>
          <div className="action-row">
            <span>Was</span>
            <b>{action.text}</b>
          </div>
          <div className="action-row">
            <span>{action.wiederholen ? 'Ab' : 'Wann'}</span>
            <b>{when(action.wann.length === 10 ? action.wann + 'T09:00' : action.wann)}</b>
          </div>
          {action.wiederholen && (
            <div className="action-row">
              <span>Wiederholung</span>
              <b>{repeatText(actionRepeat(action))}</b>
            </div>
          )}
          {action.wiederholen && <div className="hint">Läuft weiter, bis du sie in der Liste mit ✕ löschst. „✓“ hakt nur das aktuelle Mal ab.</div>}
          {action.frist && <div className="hint">Jarvis warnt dich zusätzlich einen Tag vorher.</div>}
        </>
      ) : action.typ === 'kontakt' ? (
        <>
          <div className="action-head">{action.notfall ? '🆘 NOTFALLKONTAKT' : '👤 KONTAKT'} – BITTE PRÜFEN</div>
          <div className="action-row">
            <span>Name</span>
            <b>{action.name}</b>
          </div>
          {action.beziehung && (
            <div className="action-row">
              <span>Beziehung</span>
              <b>{action.beziehung}</b>
            </div>
          )}
          <div className="action-row">
            <span>Telefon</span>
            <b className="action-big">{action.telefon ? phoneForCheck(action.telefon) : '– (später in Einstellungen → Kontakte)'}</b>
          </div>
          <div className="action-row">
            <span>E-Mail</span>
            <b>{action.email ?? '–'}</b>
          </div>
          <div className="hint">Gespeichert wird verschlüsselt nur auf diesem Laptop. Falsch erkannt? „Verwerfen“ und in Einstellungen → Kontakte eintippen.</div>
        </>
      ) : (
        <>
          <div className="action-head">📅 TERMIN-VORSCHLAG</div>
          <div className="action-row">
            <span>Titel</span>
            <b>{action.titel}</b>
          </div>
          <div className="action-row">
            <span>Wann</span>
            <b>{when(action.start, action.ende, action.ganztags)}</b>
          </div>
          {action.ort && (
            <div className="action-row">
              <span>Ort</span>
              <b>{action.ort}</b>
            </div>
          )}
        </>
      )}
      {done ? (
        <div className="action-done">{done}</div>
      ) : (
        <div className="row action-buttons">
          {action.typ === 'email' ? (
            <>
              <button className="btn primary small" disabled={busy || !text.trim()} onClick={() => run('send')}>
                Senden
              </button>
              <button className="btn small" disabled={busy || !text.trim()} onClick={() => run('draft')}>
                Als Entwurf speichern
              </button>
            </>
          ) : action.typ === 'erinnerung' ? (
            <button className="btn primary small" disabled={busy} onClick={() => run('save')}>
              {action.frist ? 'Frist speichern' : 'Erinnerung speichern'}
            </button>
          ) : action.typ === 'kontakt' ? (
            <button className="btn primary small" disabled={busy} onClick={() => run('save')}>
              Kontakt speichern
            </button>
          ) : (
            <>
              <button className="btn primary small" disabled={busy} onClick={() => run('local')}>
                In Jarvis-Kalender eintragen
              </button>
              <button className="btn small" disabled={busy} onClick={() => run('add')}>
                In Google Kalender
              </button>
            </>
          )}
          <button className="btn ghost small" disabled={busy} onClick={() => onDone('Verworfen.')}>
            Verwerfen
          </button>
        </div>
      )}
      {err && <div className="hint warn">{err}</div>}
    </div>
  );
}
