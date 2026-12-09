// 0.82: Technik-Lexikon (DevDocs-Pakete von Kiwix, offline) – Paket wählen, Begriff suchen, deutsche Erklärung + englischer Originaltext.
import { useEffect, useState } from 'react';
import { TECH_PACKAGES } from '../../shared/techLex';

export interface TechResult {
  pkg: string;
  title: string;
  text: string;
  german: string;
  suggestions: string[];
}

interface Props {
  initial: { pkg: string; term: string; hit: TechResult | null } | null;
  onClose: () => void;
}

export function TechPanel({ initial, onClose }: Props) {
  const [have, setHave] = useState<string[]>([]);
  const [pkg, setPkg] = useState(initial?.pkg ?? 'python');
  const [term, setTerm] = useState(initial?.term ?? '');
  const [hit, setHit] = useState<TechResult | null>(initial?.hit ?? null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(initial && !initial.hit ? `Zu „${initial.term}“ habe ich nichts gefunden.` : null);

  useEffect(() => {
    void window.jarvis.techStatus().then(setHave);
  }, []);

  async function search(p = pkg, t = term) {
    if (!t.trim()) return;
    setBusy(true);
    setMsg(null);
    const r = await window.jarvis.techLookup(p, t.trim(), true);
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? 'Fehler.');
    setHit(r.value ?? null);
    if (!r.value) setMsg(`Zu „${t}“ habe ich in ${TECH_PACKAGES.find((x) => x.key === p)?.label} nichts gefunden.`);
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Technik-Lexikon">
      <div className="modal transfer-panel tech-panel">
        <div className="modal-head">
          <strong>💻 Technik-Lexikon (offline)</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          <div className="learn-chips">
            {TECH_PACKAGES.map((p) => (
              <button key={p.key} type="button" className={pkg === p.key ? 'active' : ''} disabled={!have.includes(p.key)} onClick={() => setPkg(p.key)}>
                {p.label}
              </button>
            ))}
          </div>
          <form
            className="wiki-search"
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
          >
            <input value={term} onChange={(e) => setTerm(e.target.value)} placeholder="z. B. print, flex, Get-ChildItem, commit" aria-label="Begriff" maxLength={60} />
            <button className="btn small" type="submit" disabled={busy || !term.trim()}>
              {busy ? '⏳' : 'Suchen'}
            </button>
          </form>
          {msg && <p className="muted">{msg}</p>}
          {hit && (
            <div className="tech-hit">
              <h3>{hit.title}</h3>
              {hit.german && <div className="tech-german">{hit.german}</div>}
              <details>
                <summary>Originaltext (englisch)</summary>
                <pre className="tech-orig">{hit.text}</pre>
              </details>
              {hit.suggestions.length > 0 && (
                <div className="learn-chips">
                  {hit.suggestions.slice(0, 6).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => {
                        setTerm(s);
                        void search(pkg, s);
                      }}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          <p className="hint">
            Quelle: DevDocs (freeCodeCamp) als Kiwix-Pakete, Stand Okt. 2026, englisch. Die deutsche Erklärung schreibt die KI – im Zweifel gilt der Originaltext.
            <br />
            KI selbst bauen lernen (englisch, kostenlos):{' '}
            <button className="link" type="button" onClick={() => void window.jarvis.safeOpen('https://github.com/mlabonne/llm-course')}>
              LLM-Kurs von Maxime Labonne
            </button>
            <br />
            JavaScript gründlich verstehen (englisch, kostenloses Buch):{' '}
            <button className="link" type="button" onClick={() => void window.jarvis.safeOpen('https://github.com/getify/You-Dont-Know-JS')}>
              You Don't Know JS
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}
