// 0.88: „Meine Bücher“ – Bücher (PDF) einlesen, Fragen mit Fundstellen, Seite ansehen, Quiz aus dem Buch.
import { useEffect, useRef, useState } from 'react';
import { booksSummary, type BookLibrary, type BookMeta } from '../../shared/books';
import type { BookAnswer } from '../../shared/types';

export interface BooksStart {
  nonce: number;
  /** gleich nach dem Öffnen „Buch hinzufügen“ (Befehl „Lerne mein Pflegebuch“) */
  add?: boolean;
  question?: string;
  answer?: BookAnswer;
}

interface Props {
  start: BooksStart;
  onQuiz: (topic: string) => void;
  onClose: () => void;
}

type Lib = BookLibrary & { reading: string | null };

export function BooksPanel({ start, onQuiz, onClose }: Props) {
  const [lib, setLib] = useState<Lib | null>(null);
  const [q, setQ] = useState(start.question ?? '');
  const [ans, setAns] = useState<{ q: string; a: BookAnswer } | null>(start.answer ? { q: start.question ?? '', a: start.answer } : null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [view, setView] = useState<{ src: string; title: string; page: number } | null>(null);
  const added = useRef(false);

  const reload = async () => {
    const r = await window.jarvis.booksList();
    if (r.ok && r.value) setLib(r.value);
  };
  useEffect(() => {
    void reload();
    const off = window.jarvis.onBooksProgress((p) => {
      setLib((l) => (l ? { ...l, reading: p.status === 'reading' ? p.id : null, books: l.books.map((b) => (b.id === p.id ? { ...b, done: p.done, pages: p.pages, status: p.status } : b)) } : l));
      if (p.error) setErr(p.error);
      if (p.status !== 'reading') void reload();
    });
    if (start.add && !added.current) {
      added.current = true;
      void add();
    }
    return off;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add() {
    setErr(null);
    const r = await window.jarvis.booksAdd();
    if (!r.ok) setErr(r.error ?? 'Das hat nicht geklappt.');
    await reload();
  }
  async function ask(e?: React.FormEvent) {
    e?.preventDefault();
    const question = q.trim();
    if (!question || busy) return;
    setErr(null);
    setBusy('Ich suche in deinen Büchern …');
    const r = await window.jarvis.booksAsk(question);
    setBusy(null);
    if (!r.ok || !r.value) return setErr(r.error ?? 'Das hat nicht geklappt.');
    setAns({ q: question, a: r.value });
  }
  async function show(id: string, title: string, page: number) {
    setErr(null);
    setBusy(`Ich öffne Seite ${page} …`);
    const r = await window.jarvis.booksPage(id, page);
    setBusy(null);
    if (!r.ok || !r.value) return setErr(r.error ?? 'Die Seite ließ sich nicht anzeigen.');
    setView({ src: r.value, title, page });
  }
  async function remove(b: BookMeta) {
    if (removeId !== b.id) return setRemoveId(b.id);
    setRemoveId(null);
    await window.jarvis.booksRemove(b.id);
    await reload();
  }

  const books = lib?.books ?? [];
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Meine Bücher">
      <div className="modal transfer-panel books-panel">
        <div className="modal-head">
          <strong>📚 Meine Bücher</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          <p className="muted">{lib ? booksSummary(lib) : 'Lade …'} Alles bleibt auf diesem Laptop – die PDF-Dateien werden nie verändert.</p>
          <div className="row">
            <button className="btn primary" type="button" onClick={() => void add()} disabled={!!lib?.reading}>
              ＋ Buch hinzufügen (PDF)
            </button>
          </div>
          {books.map((b) => {
            const pct = b.pages ? Math.round((b.done / b.pages) * 100) : 0;
            const reading = lib?.reading === b.id;
            return (
              <div key={b.id} className="book-row" style={{ borderTop: '1px solid rgba(255,255,255,0.08)', padding: '8px 0' }}>
                <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                  <span>
                    <strong>{b.title}</strong>{' '}
                    <span className="muted">
                      {b.status === 'ready' ? `· ${b.pages} Seiten` : reading ? `· lese Seite ${b.done} von ${b.pages || '…'}` : `· angehalten bei Seite ${b.done} von ${b.pages || '?'}`}
                    </span>
                  </span>
                  <span className="row" style={{ gap: 6 }}>
                    {reading && (
                      <button className="btn small" type="button" onClick={() => void window.jarvis.booksCancel()}>
                        Anhalten
                      </button>
                    )}
                    {!reading && b.status !== 'ready' && (
                      <button className="btn small primary" type="button" disabled={!!lib?.reading} onClick={() => void window.jarvis.booksResume(b.id).then((r) => (r.ok ? reload() : setErr(r.error ?? 'Das hat nicht geklappt.')))}>
                        Weiterlesen
                      </button>
                    )}
                    <button className="btn small" type="button" onClick={() => void remove(b)}>
                      {removeId === b.id ? 'Wirklich entfernen? (PDF bleibt)' : 'Entfernen'}
                    </button>
                  </span>
                </div>
                {b.status !== 'ready' && (
                  <div style={{ height: 6, background: 'rgba(255,255,255,0.1)', borderRadius: 3, marginTop: 6 }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: '#29d3ff', borderRadius: 3, transition: 'width .4s' }} />
                  </div>
                )}
              </div>
            );
          })}
          <form className="row" onSubmit={(e) => void ask(e)} style={{ marginTop: 12, gap: 8 }}>
            <input className="input" style={{ flex: 1 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Frag deine Bücher, z. B. „Unterschied zwischen Bobath und Kinästhetik“" aria-label="Frage an deine Bücher" />
            <button className="btn primary" type="submit" disabled={!q.trim() || !!busy || !books.some((b) => b.done > 0)}>
              Fragen
            </button>
          </form>
          {busy && <p className="muted">{busy}</p>}
          {err && <p className="hint" style={{ color: '#f5a524' }}>{err}</p>}
          {ans && (
            <div className="book-answer" style={{ marginTop: 10 }}>
              <p className="muted">Frage: {ans.q}</p>
              {ans.a.found && ans.a.answer ? <p style={{ whiteSpace: 'pre-wrap' }}>{ans.a.answer}</p> : !ans.a.found ? <p>Dazu steht in deinen Büchern nichts Passendes.</p> : <p>{ans.a.spoken}</p>}
              {ans.a.line && <p className="muted">{ans.a.line}{ans.a.where ? ` · ${ans.a.where === 'offline' ? 'offline beantwortet' : 'online beantwortet'}` : ''}</p>}
              {ans.a.sources.length > 0 && (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {ans.a.sources.map((s) => (
                    <li key={`${s.bookId}:${s.page}`} style={{ margin: '6px 0' }}>
                      <button className="btn small" type="button" onClick={() => void show(s.bookId, s.title, s.page)}>
                        [{s.n}] Seite {s.page} ansehen
                      </button>{' '}
                      <span className="muted">„{s.title}“: {s.snippet}</span>
                    </li>
                  ))}
                </ul>
              )}
              <div className="row" style={{ marginTop: 6 }}>
                <button className="btn small" type="button" onClick={() => onQuiz(ans.q)}>
                  Quiz dazu aus meinen Büchern
                </button>
              </div>
            </div>
          )}
          <label className="check" style={{ marginTop: 12, display: 'block' }}>
            <input type="checkbox" checked={!!lib?.online} onChange={(e) => void window.jarvis.booksOnline(e.target.checked).then(() => reload())} /> Antworten mit der Online-KI (schneller; schickt nur die gefundenen Stellen, nie das ganze Buch)
          </label>
          <p className="hint">Lernwissen aus deinen Büchern. Im Dienst gilt die ärztliche Anordnung und euer Standard. „Seite“ = Seite in der PDF-Datei.</p>
        </div>
      </div>
      {view && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={`Seite ${view.page}`} onClick={() => setView(null)}>
          <div className="modal" style={{ maxWidth: 'min(92vw, 900px)', maxHeight: '92vh', overflow: 'auto' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>
                „{view.title}“ – Seite {view.page}
              </strong>
              <button className="btn small" type="button" onClick={() => setView(null)}>
                Schließen
              </button>
            </div>
            <img src={view.src} alt={`Seite ${view.page} aus ${view.title}`} style={{ width: '100%', background: '#fff' }} />
          </div>
        </div>
      )}
    </div>
  );
}
