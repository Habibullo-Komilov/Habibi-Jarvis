// 0.72: Offline-Lexikon – Artikel aus dem Wikipedia-Paket (ohne Internet) anzeigen und weitersuchen.
import { useEffect, useRef, useState } from 'react';
import { WIKI_HINT, type WikiHit } from '../../shared/offlineWiki';

interface Props {
  term: string;
  hit: WikiHit | null;
  onClose: () => void;
}

export function WikiPanel({ term, hit: first, onClose }: Props) {
  const [q, setQ] = useState(term);
  const [hit, setHit] = useState<WikiHit | null>(first);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(first || !term ? null : `Zu „${term}“ habe ich nichts gefunden.`);
  const [packages, setPackages] = useState<string[] | null>(null);
  const jump = useRef<HTMLElement | null>(null);

  useEffect(() => {
    void window.jarvis.wikiStatus().then((s) => setPackages(s.packages));
  }, []);
  // Weiterleitung auf einen Abschnitt → dorthin springen
  useEffect(() => {
    jump.current?.scrollIntoView({ block: 'start' });
  }, [hit]);

  async function search(t: string) {
    const x = t.trim();
    if (!x) return;
    setQ(x);
    setBusy(true);
    setMsg(null);
    const r = await window.jarvis.wikiLookup(x);
    setBusy(false);
    if (!r.ok) return setMsg(r.error ?? 'Das Lexikon ist gerade nicht lesbar.');
    if (!r.value) return setMsg(`Zu „${x}“ habe ich nichts gefunden. Versuch ein anderes Wort oder die Grundform.`);
    setHit(r.value);
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Offline-Lexikon">
      <div className="modal transfer-panel wiki-panel">
        <div className="modal-head">
          <strong>📚 Offline-Lexikon</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {packages && !packages.length && <p className="err">⚠ Es ist noch kein Lexikon-Paket geladen.</p>}
          <form
            className="wiki-search"
            onSubmit={(e) => {
              e.preventDefault();
              void search(q);
            }}
          >
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Begriff, z. B. Dekubitus" aria-label="Begriff" />
            <button className="btn small" type="submit" disabled={busy || !q.trim()}>
              Nachschlagen
            </button>
          </form>
          {busy && <p className="muted">⏳ Ich schlage nach …</p>}
          {msg && <p className="err">{msg}</p>}
          {hit && (
            <article className="wiki-article">
              <h2>{hit.title}</h2>
              <p className="muted">
                Quelle: {hit.source} · offline{hit.section ? ` · Abschnitt „${hit.section}“` : ''}
              </p>
              {hit.sections.map((s, i) => (
                <section key={i} ref={hit.section && s.heading === hit.section ? jump : undefined}>
                  {s.heading && <h3>{s.heading}</h3>}
                  {s.text.split('\n').map((line, j) => (
                    <p key={j} className={line.startsWith('•') ? 'wiki-li' : undefined}>
                      {line}
                    </p>
                  ))}
                </section>
              ))}
            </article>
          )}
          {hit && hit.suggestions.length > 0 && (
            <p className="wiki-more">
              Ähnlich:{' '}
              {hit.suggestions.map((t) => (
                <button key={t} className="btn small" type="button" onClick={() => void search(t)}>
                  {t}
                </button>
              ))}
            </p>
          )}
          <p className="hint">{WIKI_HINT}</p>
        </div>
      </div>
    </div>
  );
}
