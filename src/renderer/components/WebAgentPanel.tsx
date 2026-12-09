// 0.64: Fenster „Web-Hilfe“ – Seite öffnen, Aufgabe sagen, Jarvis schlägt EINEN Schritt vor, Ausführen nur per Klick.
import { useState } from 'react';

type Proposal = { action: string; explain: string; target: string; text: string; risk: 'ok' | 'confirm' | 'forbidden'; why: string };

export function WebAgentPanel({ initialUrl, initialTask, userName, onClose }: { initialUrl: string | null; initialTask: string; userName: string; onClose: () => void }) {
  const [url, setUrl] = useState(initialUrl ?? '');
  const [task, setTask] = useState(initialTask);
  const [opened, setOpened] = useState<string | null>(null);
  const [prop, setProp] = useState<Proposal | null>(null);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    setError(null);
    setBusy('Öffne die Seite …');
    const r = await window.jarvis.webAgentOpen(url.trim());
    setBusy(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Die Seite ließ sich nicht öffnen.');
    setOpened(r.value.title || r.value.url);
    setLog((l) => [...l, `Seite geöffnet: ${r.value!.title || r.value!.url}`]);
  };
  const suggest = async () => {
    setError(null);
    setProp(null);
    setSure(false);
    setBusy('Ich schaue mir die Seite an …');
    const r = await window.jarvis.webAgentSuggest(task.trim(), userName);
    setBusy(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Kein Vorschlag.');
    setProp(r.value);
  };
  const run = async () => {
    if (!prop) return;
    setBusy('Führe aus …');
    const r = await window.jarvis.webAgentRun(prop.risk === 'confirm' ? sure : false);
    setBusy(null);
    if (!r.ok) return setError(r.error ?? 'Das ging nicht.');
    setLog((l) => [...l, `${r.value?.ok === false ? '✗' : '✓'} ${prop.explain}`]);
    setProp(null);
    setSure(false);
  };

  return (
    <div className="webagent-panel" role="region" aria-label="Web-Hilfe">
      <div className="webagent-head">
        <strong>🧭 WEB-HILFE</strong>
        <span className="hint">eigener Browser · jeder Schritt erst nach deinem Klick</span>
        <button
          className="btn small"
          type="button"
          onClick={() => {
            void window.jarvis.webAgentClose();
            onClose();
          }}
        >
          Beenden
        </button>
      </div>
      <form
        className="webagent-row"
        onSubmit={(e) => {
          e.preventDefault();
          void open();
        }}
      >
        <input className="input" value={url} placeholder="Adresse, z. B. www.beispiel.de" onChange={(e) => setUrl(e.target.value)} />
        <button className="btn small" type="submit" disabled={!url.trim() || !!busy}>
          Öffnen
        </button>
      </form>
      {opened && <small className="muted">Offen: {opened}</small>}
      <form
        className="webagent-row"
        onSubmit={(e) => {
          e.preventDefault();
          void suggest();
        }}
      >
        <input className="input" value={task} placeholder="Was soll ich erledigen? z. B. Kontaktformular mit meinem Namen ausfüllen" onChange={(e) => setTask(e.target.value)} />
        <button className="btn small primary" type="submit" disabled={!opened || !task.trim() || !!busy}>
          Nächster Schritt
        </button>
      </form>
      {busy && <p className="muted">⏳ {busy}</p>}
      {error && <p className="err">⚠ {error}</p>}
      {prop && (
        <div className={`webagent-prop risk-${prop.risk}`}>
          <p>
            <b>Vorschlag:</b> {prop.explain}
            {prop.target && <small> · Element: „{prop.target}“</small>}
            {prop.text && <small> · Text: „{prop.text}“</small>}
          </p>
          {prop.risk === 'forbidden' ? (
            <p className="err">⛔ {prop.why}</p>
          ) : prop.action === 'done' || prop.action === 'ask' ? (
            <button className="btn small" type="button" onClick={() => setProp(null)}>
              OK
            </button>
          ) : (
            <>
              {prop.risk === 'confirm' && (
                <label className="webagent-sure">
                  <input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> {prop.why} Ich habe alles geprüft.
                </label>
              )}
              <button className="btn small primary" type="button" disabled={prop.risk === 'confirm' && !sure} onClick={() => void run()}>
                Ausführen
              </button>
              <button className="btn small" type="button" onClick={() => setProp(null)}>
                Nein
              </button>
            </>
          )}
        </div>
      )}
      {log.length > 0 && (
        <ol className="webagent-log">
          {log.slice(-8).map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ol>
      )}
    </div>
  );
}
