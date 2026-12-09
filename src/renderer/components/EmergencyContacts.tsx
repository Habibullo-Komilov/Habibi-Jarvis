// 0.43: Im Notfall-Modus oben rechts: zuerst „112 selbst anrufen“, darunter die Vertrauenspersonen.
// „Anrufen“ öffnet den Anruf über Windows „Smartphone-Link“ (dort bestätigen). „E-Mail“ öffnet nur einen Entwurf – Senden per Klick im Mailprogramm.
// Knöpfe nur per echtem Mausklick (nie per Tastatur/Geste).
import { useEffect, useState } from 'react';
import type { Contact } from '../../shared/personal';
import { phoneForCheck } from '../../shared/personal';

export function EmergencyContacts() {
  const [list, setList] = useState<Contact[]>([]);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    void window.jarvis
      .personalGet()
      .then((d) => setList(d.contacts.filter((c) => c.emergency)))
      .catch(() => setList([]));
  }, []);
  const real = (e: React.MouseEvent) => e.nativeEvent.isTrusted && e.detail > 0;
  return (
    <div className="emc" role="region" aria-label="Notfallkontakte">
      <div className="emc-112">☎ 112 – ruf selbst an. Jarvis ersetzt keinen Notruf.</div>
      {list.length === 0 ? (
        <div className="emc-empty">Noch keine Vertrauensperson. Sag: „Füge Mama als Notfallkontakt hinzu, Nummer …“</div>
      ) : (
        list.map((c) => (
          <div key={c.id} className="emc-row">
            <div className="emc-name">
              <b>{c.name}</b>
              {c.phone && <span>{phoneForCheck(c.phone)}</span>}
            </div>
            <div className="emc-btns">
              {c.phone && (
                <button type="button" tabIndex={-1} className="emc-call" onClick={(e) => real(e) && void window.jarvis.contactCall(c.id).then((r) => setMsg(r.ok ? `Anruf an ${c.name} – auf dem Handy bestätigen.` : r.error ?? ''))}>
                  📞 Anrufen
                </button>
              )}
              {c.email && (
                <button type="button" tabIndex={-1} className="emc-mail" onClick={(e) => real(e) && void window.jarvis.contactMail(c.id, true).then((r) => setMsg(r.ok ? 'E-Mail-Entwurf geöffnet – dort auf Senden klicken.' : r.error ?? ''))}>
                  ✉ E-Mail
                </button>
              )}
            </div>
          </div>
        ))
      )}
      {msg && <div className="emc-msg">{msg}</div>}
    </div>
  );
}
