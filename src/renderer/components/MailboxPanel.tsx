// 0.76: Postfach-Analyse + Abo-Übersicht – nur lesen. Abmelde-Seite öffnet sich nur nach zwei Klicks des Inhabers.
import { useEffect, useMemo, useState } from 'react';
import { GROUP_LABEL, mailboxSpoken, subscriptions, type MailGroup, type SenderRow } from '../../shared/mailbox';

interface Props {
  view: 'alle' | 'abos';
  /** 0.76.3: gleich nach Gruppe filtern (z. B. „Lösch die Werbung“ → Werbung zeigen) */
  group?: MailGroup;
  onClose: () => void;
  /** Kurzfassung zum Vorlesen, sobald die Analyse fertig ist */
  onResult: (spoken: string) => void;
}

const SUG: Record<SenderRow['suggestion'], string> = { behalten: '✔ behalten', abmelden: '✉ abmelden', papierkorb: '🗑 Papierkorb' };
const day = (t: number) => (t ? new Date(t).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '–');

export function MailboxPanel({ view: first, group: firstGroup, onClose, onResult }: Props) {
  const [view, setView] = useState(first);
  const [rows, setRows] = useState<SenderRow[] | null>(null);
  const [mails, setMails] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [noAccount, setNoAccount] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [group, setGroup] = useState<MailGroup | ''>(firstGroup ?? '');
  const [arm, setArm] = useState<string | null>(null);
  const [opened, setOpened] = useState<Set<string>>(new Set());

  useEffect(() => {
    const off = window.jarvis.onMailboxProgress(setProgress);
    void window.jarvis.mailboxAnalyze().then((r) => {
      setProgress(null);
      if (!r.ok) {
        setErr(r.error ?? 'Das Postfach konnte ich nicht lesen.');
        onResult('Das Postfach konnte ich gerade nicht lesen.');
        return;
      }
      if (!r.value) {
        setNoAccount(true);
        onResult('Dafür muss erst dein Google-Konto verbunden sein. Wie das geht, steht im Fenster.');
        return;
      }
      setRows(r.value.rows);
      setMails(r.value.mails);
      onResult(mailboxSpoken(r.value.rows, r.value.mails));
    });
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const shown = useMemo(() => {
    const base = rows ? (view === 'abos' ? subscriptions(rows) : rows) : [];
    return group ? base.filter((r) => r.group === group) : base;
  }, [rows, view, group]);

  async function unsub(url: string) {
    if (arm !== url) return setArm(url); // erster Klick: nur nachfragen
    setArm(null);
    if (await window.jarvis.mailboxOpenUnsub(url)) setOpened((s) => new Set(s).add(url));
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Postfach-Analyse">
      <div className="modal transfer-panel mailbox-panel">
        <div className="modal-head">
          <strong>📬 Postfach {view === 'abos' ? '– Abos und Newsletter' : '– Übersicht'}</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {noAccount && (
            <p className="err">
              ⚠ Es ist noch kein Google-Konto verbunden: ⚙ Einstellungen → Allgemein → Google-Konto. Jarvis liest dann nur – er löscht und sendet nichts.
            </p>
          )}
          {err && <p className="err">⚠ {err}</p>}
          {!rows && !noAccount && !err && (
            <p className="muted">⏳ Ich lese die Kopfzeilen deiner Mails der letzten 90 Tage{progress ? ` … ${progress.done} von ${progress.total}` : ' …'}</p>
          )}
          {rows && (
            <>
              <div className="mailbox-tools">
                <span className="transfer-drives">
                  <label className={view === 'alle' ? 'active' : ''}>
                    <input type="radio" checked={view === 'alle'} onChange={() => setView('alle')} /> Alle Absender ({rows.length})
                  </label>
                  <label className={view === 'abos' ? 'active' : ''}>
                    <input type="radio" checked={view === 'abos'} onChange={() => setView('abos')} /> Abos ({subscriptions(rows).length})
                  </label>
                </span>
                <select value={group} onChange={(e) => setGroup(e.target.value as MailGroup | '')} aria-label="Gruppe">
                  <option value="">Alle Gruppen</option>
                  {(Object.keys(GROUP_LABEL) as MailGroup[]).map((g) => (
                    <option key={g} value={g}>
                      {GROUP_LABEL[g]} ({rows.filter((r) => r.group === g).length})
                    </option>
                  ))}
                </select>
              </div>
              <p className="muted">
                {mails} Mails · {rows.length} Absender · letzte 90 Tage
              </p>
              <table className="mailbox-table">
                <thead>
                  <tr>
                    <th>Absender</th>
                    <th>Anzahl</th>
                    <th>Letzte Mail</th>
                    <th>Gruppe</th>
                    <th>Vorschlag</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((r) => (
                    <tr key={r.address}>
                      <td>
                        <b>{r.name}</b>
                        <br />
                        <small className="muted">{r.address}</small>
                      </td>
                      <td>
                        {r.count}
                        {r.unread ? <small className="muted"> ({r.unread} ungelesen)</small> : null}
                      </td>
                      <td title={r.lastSubject}>{day(r.last)}</td>
                      <td>{GROUP_LABEL[r.group]}</td>
                      <td>
                        <span className={`sug sug-${r.suggestion}`}>{SUG[r.suggestion]}</span>
                        {r.why && <small className="muted"> – {r.why}</small>}
                        {r.suggestion === 'abmelden' || view === 'abos' ? (
                          r.unsubUrl ? (
                            <div>
                              {opened.has(r.unsubUrl) ? (
                                <small className="muted">Abmelde-Seite geöffnet – dort selbst bestätigen.</small>
                              ) : (
                                <button className="btn small" type="button" onClick={() => void unsub(r.unsubUrl!)}>
                                  {arm === r.unsubUrl ? 'Wirklich die Abmelde-Seite öffnen?' : 'Abmelde-Seite öffnen'}
                                </button>
                              )}
                            </div>
                          ) : r.unsubMail ? (
                            <div>
                              <small className="muted">Abmeldung per Mail an {r.unsubMail} (sende ich nicht selbst)</small>
                            </div>
                          ) : null
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!shown.length && <p className="muted">Hier gibt es nichts.</p>}
            </>
          )}
          <OutlookSection />
          <p className="hint">
            Nur gelesen: Jarvis hat nichts gelöscht, verschoben, gesendet oder abgemeldet. Rechnungen, Verträge, Behörden, Bank, Arzt, Ausbildung und Business werden nie zum
            Löschen vorgeschlagen. Die Einordnung ist automatisch – bitte kurz drüberschauen.
          </p>
        </div>
      </div>
    </div>
  );
}

// 0.93: Outlook – suchen (nur lesen) und senden (nur nach Bestätigung des sichtbaren Entwurfs)
function OutlookSection() {
  const [status, setStatus] = useState<{ connected: boolean; email?: string; clientSet: boolean } | null>(null);
  const [q, setQ] = useState('');
  const [hits, setHits] = useState<import('../../shared/mailSend').OutlookMail[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [draft, setDraft] = useState({ to: '', subject: '', body: '' });
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    void window.jarvis.outlookStatus().then((r) => setStatus(r.ok ? r.value! : null));
  }, []);

  async function search() {
    setBusy(true);
    setMsg('');
    const r = await window.jarvis.outlookSearch(q);
    setBusy(false);
    if (r.ok) setHits(r.value!);
    else setMsg(r.error ?? 'Suche fehlgeschlagen.');
  }

  async function send() {
    setBusy(true);
    const r = await window.jarvis.outlookSend({ ...draft, confirmed: true });
    setBusy(false);
    if (r.ok) {
      setMsg(r.value!);
      setDraft({ to: '', subject: '', body: '' });
      setConfirming(false);
    } else setMsg(`Nicht ausgeführt: ${r.error ?? 'Die E-Mail konnte nicht gesendet werden.'}`);
  }

  return (
    <>
      <div className="kv-head" style={{ marginTop: 24 }}>Outlook</div>
      {status && !status.connected && (
        <p className="muted">Outlook ist noch nicht verbunden: ⚙ Einstellungen → Konten → Outlook-Konto. Dort steht die Anleitung zur Client-ID.</p>
      )}
      {status?.connected && (
        <>
          <p className="muted">Verbunden{status.email ? ` · ${status.email}` : ''} – Suchen liest nur, gesendet wird erst nach deiner Bestätigung.</p>
          <div className="row">
            <input className="input" placeholder="Im Outlook-Postfach suchen …" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && q.trim() && search()} />
            <button className="btn primary" disabled={busy || !q.trim()} onClick={() => void search()}>
              Suchen
            </button>
          </div>
          {hits && (
            <>
              {hits.length === 0 && <p className="muted">Keine Treffer.</p>}
              {hits.map((m) => (
                <div key={m.id} style={{ padding: '6px 0', borderBottom: '1px solid var(--border, #234)' }}>
                  <b>{m.subject}</b> {m.unread && <span className="badge">ungelesen</span>}
                  <br />
                  <small className="muted">
                    {m.from} · {m.date ? new Date(m.date).toLocaleString('de-DE') : ''}
                  </small>
                  <br />
                  <small>{m.preview}</small>
                </div>
              ))}
            </>
          )}
          <div className="kv-head" style={{ marginTop: 16 }}>E-Mail mit Outlook senden</div>
          {!confirming ? (
            <>
              <input className="input" placeholder="Empfänger (E-Mail-Adresse)" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
              <input className="input" placeholder="Betreff" value={draft.subject} onChange={(e) => setDraft({ ...draft, subject: e.target.value })} style={{ marginTop: 6 }} />
              <textarea className="input" placeholder="Text der E-Mail" rows={5} value={draft.body} onChange={(e) => setDraft({ ...draft, body: e.target.value })} style={{ marginTop: 6 }} />
              <div className="row" style={{ marginTop: 6 }}>
                <button className="btn primary" disabled={!draft.to.trim() || !draft.subject.trim() || !draft.body.trim()} onClick={() => setConfirming(true)}>
                  Entwurf prüfen
                </button>
              </div>
            </>
          ) : (
            <>
              <p>
                <b>An:</b> {draft.to}
                <br />
                <b>Betreff:</b> {draft.subject}
              </p>
              <p style={{ whiteSpace: 'pre-wrap' }}>{draft.body}</p>
              <div className="row">
                <button className="btn" onClick={() => setConfirming(false)}>
                  Zurück zum Ändern
                </button>
                <button className="btn primary" disabled={busy} onClick={() => void send()}>
                  Wirklich senden
                </button>
              </div>
            </>
          )}
        </>
      )}
      {msg && <p className="hint">{msg}</p>}
    </>
  );
}
