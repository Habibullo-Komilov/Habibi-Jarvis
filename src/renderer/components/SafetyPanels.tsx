// 0.84: Betrugs-Check („Ist das Betrug?“) und Sicherheits-Check für den Laptop (nur lesen).
import { useEffect, useState } from 'react';
import { LEVEL_TEXT, PHISHING_RADAR_URL, type ScamLevel, type ScamResult } from '../../shared/scamCheck';
import type { SecItem } from '../../shared/securityCheck';

export type ScamFull = ScamResult & { ai: { level: ScamLevel; reason: string; tip: string; where: 'offline' | 'online' } | null };

const LEVEL_COLOR: Record<ScamLevel, string> = { gruen: '#2ee66b', gelb: '#f5a524', rot: '#f04452' };
const LEVEL_ICON: Record<ScamLevel, string> = { gruen: '🟢', gelb: '🟡', rot: '🔴' };

interface ScamProps {
  /** autoAi: Ergebnis der festen Regeln liegt schon vor – KI-Einschätzung jetzt im Fenster nachholen */
  initial: { text: string; result: ScamFull | null; autoAi?: boolean } | null;
  onClose: () => void;
}

export function ScamPanel({ initial, onClose }: ScamProps) {
  const [text, setText] = useState(initial?.text ?? '');
  const [res, setRes] = useState<ScamFull | null>(initial?.result ?? null);
  const [busy, setBusy] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function withAi(t: string) {
    setAiBusy(true);
    const full = await window.jarvis.scamCheck(t, true);
    setAiBusy(false);
    if (full.ok && full.value) setRes(full.value);
  }
  async function check() {
    if (text.trim().length < 5) return;
    setErr(null);
    setBusy(true);
    // erst die festen Regeln (sofort), dann die KI-Einschätzung
    const quick = await window.jarvis.scamCheck(text, false);
    setBusy(false);
    if (!quick.ok || !quick.value) return setErr(quick.error ?? 'Das hat nicht geklappt.');
    setRes(quick.value);
    await withAi(text);
  }
  useEffect(() => {
    if (initial?.autoAi && initial.text) void withAi(initial.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function paste() {
    const t = await window.jarvis.scamClipboard();
    if (t.trim()) setText(t);
    else setErr('In der Zwischenablage ist kein Text.');
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Betrugs-Check">
      <div className="modal transfer-panel scam-panel">
        <div className="modal-head">
          <strong>🛡 Ist das Betrug?</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          <textarea
            className="input"
            rows={5}
            maxLength={8000}
            value={text}
            placeholder="Nachricht hier einfügen (SMS, WhatsApp, E-Mail) – Links werden nicht geöffnet."
            aria-label="Nachricht"
            onChange={(e) => setText(e.target.value)}
          />
          <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            <button className="btn small" type="button" onClick={() => void paste()}>
              Aus Zwischenablage einfügen
            </button>
            <button className="btn small primary" type="button" disabled={busy || text.trim().length < 5} onClick={() => void check()}>
              {busy ? '⏳' : 'Prüfen'}
            </button>
          </div>
          {err && <p className="hint warn">{err}</p>}
          {res && (
            <div className="scam-result" style={{ marginTop: 12 }}>
              <div style={{ fontSize: 18, fontWeight: 700, color: LEVEL_COLOR[res.level] }}>
                {LEVEL_ICON[res.level]} {LEVEL_TEXT[res.level]}
              </div>
              {res.signs.length > 0 && (
                <>
                  <div className="field-label">Warnzeichen</div>
                  <ul>
                    {res.signs.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </>
              )}
              {res.links.length > 0 && (
                <>
                  <div className="field-label">Links in der Nachricht (nicht geöffnet)</div>
                  <ul>
                    {res.links.map((l) => (
                      <li key={l.url}>
                        <code>{l.host || l.url}</code>
                        {l.warn.length ? <span style={{ color: LEVEL_COLOR.gelb }}> – {l.warn.join(' · ')}</span> : <span className="muted"> – nichts Auffälliges an der Adresse</span>}
                      </li>
                    ))}
                  </ul>
                </>
              )}
              <div className="field-label">Einschätzung der KI</div>
              {aiBusy ? (
                <p className="muted">⏳ Die KI denkt noch nach …</p>
              ) : res.ai ? (
                <p>
                  {LEVEL_ICON[res.ai.level]} {res.ai.reason} {res.ai.tip && <i>{res.ai.tip}</i>}{' '}
                  <span className="muted">({res.ai.where === 'offline' ? 'Offline-KI, die Nachricht blieb auf dem Laptop' : 'Online-KI'})</span>
                </p>
              ) : (
                <p className="muted">Keine KI erreichbar – das Ergebnis oben kommt nur aus den festen Regeln.</p>
              )}
              <div className="field-label">Was du tun solltest</div>
              <ul>
                {res.advice.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
              <p className="hint ok-text">
                Aktuelle Warnungen:{' '}
                <button className="link" type="button" onClick={() => void window.jarvis.safeOpen(PHISHING_RADAR_URL)}>
                  Phishing-Radar der Verbraucherzentrale
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const STATUS_ICON: Record<SecItem['status'], string> = { ok: '✅', warn: '⚠️', bad: '❌', unknown: '❔' };

interface SecProps {
  initial: { items: SecItem[]; level: 'ok' | 'warn' | 'bad' } | null;
  onClose: () => void;
}

export function SecurityPanel({ initial, onClose }: SecProps) {
  const [items, setItems] = useState<SecItem[] | null>(initial?.items ?? null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setErr(null);
    const r = await window.jarvis.securityCheck();
    setBusy(false);
    if (!r.ok || !r.value) return setErr(r.error ?? 'Das hat nicht geklappt.');
    setItems(r.value.items);
  }
  useEffect(() => {
    if (!initial) void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Sicherheits-Check">
      <div className="modal transfer-panel security-panel">
        <div className="modal-head">
          <strong>🔒 Sicherheits-Check</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {busy && !items && <p className="muted">⏳ Ich frage Windows (dauert ein paar Sekunden) …</p>}
          {err && <p className="hint warn">{err}</p>}
          {items && (
            <ul className="sec-list" style={{ listStyle: 'none', padding: 0 }}>
              {items.map((i) => (
                <li key={i.key} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '8px 0', borderBottom: '1px solid rgba(255,255,255,.08)' }}>
                  <span style={{ fontSize: 18 }}>{STATUS_ICON[i.status]}</span>
                  <span style={{ flex: 1 }}>
                    <b>{i.label}</b>
                    <br />
                    <span className="muted">{i.text}</span>
                  </span>
                  {i.open && i.status !== 'ok' && (
                    <button className="btn small" type="button" onClick={() => void window.jarvis.securityOpen(i.open!)}>
                      {i.open === 'update' ? 'Windows Update' : 'Windows-Sicherheit'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <div className="row" style={{ marginTop: 8 }}>
            <button className="btn small" type="button" disabled={busy} onClick={() => void run()}>
              {busy ? '⏳' : 'Neu prüfen'}
            </button>
          </div>
          <p className="hint">Jarvis liest nur nach und ändert nichts an Windows. Einschalten machst du selbst in „Windows-Sicherheit“ oder „Windows Update“.</p>
        </div>
      </div>
    </div>
  );
}
