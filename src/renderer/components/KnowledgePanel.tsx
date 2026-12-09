// 0.99: Wissensbasis (Examen) – Quellen einlesen, Fragen mit Quellen, Quiz „Prüfe mich“, Lernkarten aus dem Wissen.
import { useEffect, useState } from 'react';
import type { KnowledgeCard, KnowledgeSource, QuizGrade, QuizQuestion } from '../../shared/knowledge';
import type { RagAskResult, RagStatusView, Result } from '../../shared/types';

interface KnowledgeApi {
  knowledgeList(): Promise<Result<KnowledgeSource[]>>;
  knowledgeImport(): Promise<Result<KnowledgeSource[]>>;
  knowledgeRemove(name: string): Promise<Result<KnowledgeSource[]>>;
  knowledgeAsk(question: string): Promise<Result<string>>;
  knowledgeQuizStart(count?: number): Promise<Result<QuizQuestion[]>>;
  knowledgeQuizAnswer(questionId: string, answer: string): Promise<Result<QuizGrade>>;
  knowledgeCards(): Promise<Result<KnowledgeCard[]>>;
}
const api = () => window.jarvis as unknown as KnowledgeApi;

interface Props {
  onClose: () => void;
  say: (t: string) => void;
}

export function KnowledgePanel({ onClose, say }: Props) {
  const [sources, setSources] = useState<KnowledgeSource[]>([]);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState('');
  const [quiz, setQuiz] = useState<QuizQuestion[] | null>(null);
  const [qi, setQi] = useState(0);
  const [input, setInput] = useState('');
  const [grade, setGrade] = useState<QuizGrade | null>(null);
  const [score, setScore] = useState(0);
  const [cards, setCards] = useState<KnowledgeCard[] | null>(null);
  const [flipped, setFlipped] = useState<number | null>(null);
  // 1.1.0 (Phase 6): RAG-Vektor-Suche mit Quellen-Chips
  const [rag, setRag] = useState<RagStatusView | null>(null);
  const [ragAnswer, setRagAnswer] = useState<RagAskResult | null>(null);
  const [ragQuiz, setRagQuiz] = useState<{ question: string; kind: string; options?: string[]; sourceLabel: string }[] | null>(null);
  const [ragGrade, setRagGrade] = useState<{ correct: boolean; message: string } | null>(null);

  useEffect(() => {
    void window.jarvis.ragStatus().then((r) => {
      if (r.ok && r.value) setRag(r.value);
    });
    void api().knowledgeList().then((r) => {
      if (r.ok && r.value) setSources(r.value);
      else setMsg({ text: r.error ?? 'Das Wissen ließ sich nicht laden.', ok: false });
    });
  }, []);

  async function importSources() {
    setBusy(true);
    const r = await api().knowledgeImport();
    setBusy(false);
    if (r.ok && r.value) {
      setSources(r.value);
      setMsg({ text: 'Eingelesen. Du kannst jetzt Fragen stellen oder „Prüfe mich“ starten.', ok: true });
    } else setMsg({ text: r.error ?? 'Das Einlesen hat nicht geklappt.', ok: false });
  }
  async function remove(name: string) {
    if (confirmDel !== name) return setConfirmDel(name);
    setConfirmDel(null);
    const r = await api().knowledgeRemove(name);
    if (r.ok && r.value) setSources(r.value);
    else setMsg({ text: r.error ?? 'Das Löschen hat nicht geklappt.', ok: false });
  }
  async function ask() {
    if (!question.trim()) return;
    setBusy(true);
    setAnswer('');
    setRagAnswer(null);
    // 1.1.0: RAG-Vektor-Suche mit Quellen-Chips (fällt ehrlich auf Wortsuche zurück, solange kein Index da ist)
    const r = await window.jarvis.ragAsk(question.trim());
    setBusy(false);
    if (r.ok && r.value) {
      setRagAnswer(r.value);
      setAnswer(r.value.answer);
    } else {
      const fallback = await api().knowledgeAsk(question.trim());
      if (fallback.ok && fallback.value) setAnswer(fallback.value);
      else setMsg({ text: r.error ?? fallback.error ?? 'Die Frage hat nicht geklappt.', ok: false });
    }
  }
  async function rebuildRag() {
    setBusy(true);
    setMsg({ text: 'Vektor-Index wird aufgebaut (beim ersten Mal lädt das Embedding-Modell, ca. 120 MB) …', ok: true });
    const r = await window.jarvis.ragRebuild();
    setBusy(false);
    if (r.ok && r.value) {
      setRag(r.value);
      setMsg({ text: r.value.message, ok: true });
    } else setMsg({ text: r.error ?? 'Index-Aufbau fehlgeschlagen.', ok: false });
  }
  async function startQuiz() {
    setBusy(true);
    // 1.1.0: „Prüfe mich“ nutzt die RAG-Chunks (Lücken + MC aus deinen Unterlagen)
    const r = await window.jarvis.ragQuiz(5);
    setBusy(false);
    if (r.ok && r.value?.length) {
      setRagQuiz(r.value);
      setQuiz(null);
      setQi(0);
      setScore(0);
      setRagGrade(null);
      setGrade(null);
      setInput('');
      say('Prüfe mich startet. Viel Erfolg!');
    } else {
      const fallback = await api().knowledgeQuizStart(5);
      if (fallback.ok && fallback.value?.length) {
        setQuiz(fallback.value);
        setRagQuiz(null);
        setQi(0);
        setScore(0);
        setGrade(null);
        setInput('');
        say('Prüfe mich startet. Viel Erfolg!');
      } else setMsg({ text: r.error ?? fallback.error ?? 'Kein Quiz möglich.', ok: false });
    }
  }
  async function answerQuiz(value: string) {
    if (ragQuiz) {
      if (ragGrade) return;
      const cur = ragQuiz[qi];
      const given = cur.kind === 'mc' ? String(cur.options?.indexOf(value) ?? -1) : value;
      const r = await window.jarvis.ragQuizCheck(qi, given);
      if (r.ok && r.value) {
        setRagGrade(r.value);
        if (r.value.correct) setScore((s) => s + 1);
      } else setMsg({ text: r.error ?? 'Die Bewertung hat nicht geklappt.', ok: false });
      return;
    }
    if (!quiz || grade) return;
    const r = await api().knowledgeQuizAnswer(quiz[qi].id, value);
    if (r.ok && r.value) {
      setGrade(r.value);
      if (r.value.correct) setScore((s) => s + 1);
    } else setMsg({ text: r.error ?? 'Die Bewertung hat nicht geklappt.', ok: false });
  }
  function nextQuiz() {
    const total = ragQuiz?.length ?? quiz?.length ?? 0;
    if (!total) return;
    if (qi + 1 >= total) {
      say(`Quiz fertig: ${score} von ${total} richtig.`);
      setQuiz(null);
      setRagQuiz(null);
      setGrade(null);
      setRagGrade(null);
      setMsg({ text: `Quiz fertig: ${score} von ${total} richtig.`, ok: score > 0 });
    } else {
      setQi(qi + 1);
      setGrade(null);
      setRagGrade(null);
      setInput('');
    }
  }
  async function makeCards() {
    setBusy(true);
    // 1.1.0: Lernkarten aus RAG-Chunks (mit Quelle), Rückfall: bisherige Karten
    const r = await window.jarvis.ragCards();
    setBusy(false);
    if (r.ok && r.value?.length) {
      setCards(r.value.map((c) => ({ front: c.front, back: c.back, category: c.sourceLabel })));
      setFlipped(null);
      setMsg({ text: `${r.value.length} Lernkarten aus deiner Wissensbasis erzeugt (mit Quellenangabe).`, ok: true });
    } else {
      const fallback = await api().knowledgeCards();
      if (fallback.ok && fallback.value) {
        setCards(fallback.value);
        setFlipped(null);
        setMsg({ text: `${fallback.value.length} Lernkarten erzeugt und gespeichert (Dokumente\\Jarvis-Wissen\\lernkarten.json).`, ok: true });
      } else setMsg({ text: r.error ?? fallback.error ?? 'Karten konnten nicht erzeugt werden.', ok: false });
    }
  }

  const cur = quiz?.[qi] ?? null;
  const ragCur = ragQuiz?.[qi] ?? null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Wissensbasis">
      <div className="modal transfer-panel">
        <div className="modal-head">
          <strong>📚 Wissensbasis (Examen)</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {msg && <p className={'hint ' + (msg.ok ? 'ok-text' : 'warn')}>{msg.text}</p>}

          <label className="field-label">Deine Quellen (alles bleibt in Dokumente\Jarvis-Wissen)</label>
          {sources.length === 0 && <p className="muted">Noch keine Quelle. Lies ein PDF ein.</p>}
          {sources.map((s) => (
            <div key={s.name} className="row" style={{ justifyContent: 'space-between', padding: '4px 0' }}>
              <span>
                {s.name} <span className="muted">({s.chunks} Stücke)</span>
              </span>
              <button className={'btn small' + (confirmDel === s.name ? ' danger' : ' ghost')} type="button" onClick={() => void remove(s.name)}>
                {confirmDel === s.name ? 'Wirklich löschen?' : 'Löschen'}
              </button>
            </div>
          ))}
          <div className="row" style={{ marginTop: 8, flexWrap: 'wrap' }}>
            <button className="btn primary" type="button" disabled={busy} onClick={() => void importSources()}>
              {busy ? '⏳' : 'Quelle einlesen (PDF/TXT/MD)'}
            </button>
            <button className="btn" type="button" disabled={busy} onClick={() => void startQuiz()}>
              Prüfe mich
            </button>
            <button className="btn" type="button" disabled={busy} onClick={() => void makeCards()}>
              Lernkarten erzeugen
            </button>
            <button className="btn" type="button" disabled={busy} onClick={() => void rebuildRag()}>
              🔎 Vektor-Index aufbauen
            </button>
          </div>
          {rag && (
            <p className="hint">
              Vektor-Suche: {rag.ready ? `bereit (${rag.chunks} Stücke, ${rag.engine})` : 'noch kein Index'} · Embedding: {rag.embeddingModel}. {rag.message}
            </p>
          )}

          <label className="field-label" style={{ marginTop: 14 }}>
            Frage an mein Wissen
          </label>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            <input className="input" style={{ flex: '1 1 220px' }} value={question} maxLength={500} placeholder="z. B. Was ist Dekubitus?" aria-label="Frage" onChange={(e) => setQuestion(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void ask()} />
            <button className="btn primary" type="button" disabled={busy || !question.trim()} onClick={() => void ask()}>
              Fragen
            </button>
          </div>
          {answer && (
            <div style={{ whiteSpace: 'pre-wrap', marginTop: 8, padding: 10, border: '1px solid rgba(255,255,255,.15)', borderRadius: 8 }}>
              {answer}
              {ragAnswer && ragAnswer.sources.length > 0 && (
                <div style={{ marginTop: 8, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {ragAnswer.sources.map((s, i) => (
                    <span key={i} className="chip" style={{ border: '1px solid rgba(57,194,215,.5)', borderRadius: 999, padding: '2px 8px', fontSize: 12 }}>
                      📄 {s.label}
                    </span>
                  ))}
                </div>
              )}
              {ragAnswer && <div className="hint" style={{ marginTop: 6 }}>{ragAnswer.via}</div>}
            </div>
          )}

          {ragCur && (
            <div style={{ marginTop: 14, padding: 10, border: '1px solid rgba(255,255,255,.15)', borderRadius: 8 }}>
              <p>
                <b>
                  Frage {qi + 1} von {ragQuiz!.length}
                </b>{' '}
                · Punkte: {score} · <span className="muted">{ragCur.sourceLabel}</span>
              </p>
              <p>{ragCur.question}</p>
              {ragCur.options ? (
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {ragCur.options.map((o) => (
                    <button key={o} className="btn" type="button" disabled={!!ragGrade} onClick={() => void answerQuiz(o)}>
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <input className="input" style={{ flex: '1 1 200px' }} value={input} maxLength={200} placeholder="Deine Antwort (fehlendes Wort)" aria-label="Antwort" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void answerQuiz(input)} />
                  <button className="btn primary" type="button" disabled={!!ragGrade || !input.trim()} onClick={() => void answerQuiz(input)}>
                    Prüfen
                  </button>
                </div>
              )}
              {ragGrade && (
                <>
                  <p className={ragGrade.correct ? 'ok-text' : 'warn'}>{ragGrade.correct ? '✓ ' : '✗ '}{ragGrade.message}</p>
                  <button className="btn primary" type="button" onClick={nextQuiz}>
                    {qi + 1 >= ragQuiz!.length ? 'Ergebnis' : 'Weiter'}
                  </button>
                </>
              )}
            </div>
          )}

          {cur && (
            <div style={{ marginTop: 14, padding: 10, border: '1px solid rgba(255,255,255,.15)', borderRadius: 8 }}>
              <p>
                <b>
                  Frage {qi + 1} von {quiz!.length}
                </b>{' '}
                · Punkte: {score}
              </p>
              <p>{cur.question}</p>
              {cur.options ? (
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {cur.options.map((o) => (
                    <button key={o} className="btn" type="button" disabled={!!grade} onClick={() => void answerQuiz(o)}>
                      {o}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  <input className="input" style={{ flex: '1 1 200px' }} value={input} maxLength={200} placeholder="Deine Antwort" aria-label="Antwort" onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void answerQuiz(input)} />
                  <button className="btn primary" type="button" disabled={!!grade || !input.trim()} onClick={() => void answerQuiz(input)}>
                    Prüfen
                  </button>
                </div>
              )}
              {grade && (
                <>
                  <p className={grade.correct ? 'ok-text' : 'warn'}>
                    {grade.correct ? '✓ Richtig!' : `✗ Nicht ganz. Richtig wäre: ${grade.correctAnswer}`}
                  </p>
                  <p>{grade.explanation}</p>
                  <p className="muted">{grade.source}</p>
                  <button className="btn primary" type="button" onClick={nextQuiz}>
                    {qi + 1 >= quiz!.length ? 'Ergebnis' : 'Weiter'}
                  </button>
                </>
              )}
            </div>
          )}

          {cards && (
            <>
              <label className="field-label" style={{ marginTop: 14 }}>
                Lernkarten ({cards.length}) – Klick zeigt die Antwort
              </label>
              <div style={{ maxHeight: 280, overflowY: 'auto' }}>
                {cards.map((c, i) => (
                  <div key={i} className="row" style={{ justifyContent: 'space-between', padding: '4px 0', cursor: 'pointer' }} onClick={() => setFlipped(flipped === i ? null : i)}>
                    <span>
                      <span className="muted">{c.category}: </span>
                      {flipped === i ? c.back : c.front}
                    </span>
                    <span className="muted">{flipped === i ? 'Antwort' : 'Frage'}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          <p className="hint">Antworten kommen nur aus deinen Quellen – mit Quellenangabe. Nichts wird hochgeladen.</p>
        </div>
      </div>
    </div>
  );
}
