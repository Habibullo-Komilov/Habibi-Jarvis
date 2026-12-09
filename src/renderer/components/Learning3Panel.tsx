// 1.3.0 (Phase 8): Lernen-Panel mit Wiederholung (SM-2), Wissens-Netz (SVG)
// und Lernblatt-Generator. Daten kommen über Props aus der App – ohne echte
// Daten zeigt das Panel ehrliche Leerzustände. Beispiel-Karten sind klar als
// „Beispiel“ markiert und werden nicht gespeichert.
import { useMemo, useState } from 'react';
import {
  dailyGoalProgress,
  dueCards,
  forecast,
  gradeCard,
  newCard,
  type Grade,
  type ReviewCard,
} from '../../shared/spacedRepetition';
import {
  buildKnowledgeNet,
  netSummary,
  topicDetail,
  type KnowledgeEntry,
} from '../../shared/knowledgeNet';
import {
  buildStudySheet,
  studySheetToFlashcards,
  tenTermsSheet,
  type FlashcardSuggestion,
  type StudyFact,
  type StudySheetStyle,
  type TenTerm,
} from '../../shared/studySheet';

export interface Learning3PanelProps {
  onClose: () => void;
  say: (t: string) => void;
  /** Alexs echte Lernkarten (leer = ehrlicher Leerzustand). */
  cards: ReviewCard[];
  /** Wird gerufen, wenn eine echte Karte bewertet wurde (App speichert). */
  onGrade: (cardId: string, grade: Grade) => void;
  /** Themen mit Quellen/Begriffen für das Wissens-Netz. */
  knowledgeEntries: KnowledgeEntry[];
  /** Themen mit eigenen Fakten für Lernblätter. */
  studyTopics: { topic: string; facts: StudyFact[] }[];
  /** Optional: Begriffe für das „10 Begriffe“-Bild. */
  studyTerms?: TenTerm[];
  /** Speichert Lernkarten-Vorschläge aus einem Lernblatt. */
  onSaveFlashcards: (cards: FlashcardSuggestion[]) => void;
  /** Tagesziel für Wiederholungen (Default 20). */
  dailyGoal?: number;
}

type Tab = 'review' | 'net' | 'sheet';

const GRADE_BUTTONS: { grade: Grade; label: string }[] = [
  { grade: 'vergessen', label: '😵 Vergessen' },
  { grade: 'schwer', label: '😓 Schwer' },
  { grade: 'mittel', label: '😐 Mittel' },
  { grade: 'leicht', label: '😀 Leicht' },
];

const STYLE_LABELS: { style: StudySheetStyle; label: string }[] = [
  { style: 'glas-tafel', label: '🪟 Glas-Tafel' },
  { style: 'pastell', label: '🎨 Pastell' },
  { style: 'concept-map', label: '🗺️ Concept-Map' },
  { style: 'feynman', label: '💬 Feynman (einfach)' },
  { style: 'minimal', label: '⚪ Minimal' },
];

/** Klar markierte Beispiel-Karten, nur zum Ausprobieren (werden nicht gespeichert). */
function demoCards(): ReviewCard[] {
  const now = new Date();
  return [
    newCard({ id: 'beispiel-1', topic: 'Beispiel: Vitalzeichen', front: 'Beispiel: Was misst der Puls?', back: 'Beispiel-Antwort: Die Herzschläge pro Minute (Schlagzahl).' }, now),
    newCard({ id: 'beispiel-2', topic: 'Beispiel: Hygiene', front: 'Beispiel: Wie lange dauert die Händedesinfektion in der Regel?', back: 'Beispiel-Antwort: Etwa 30 Sekunden Einwirkzeit.' }, now),
  ];
}

export function Learning3Panel({
  onClose,
  say,
  cards,
  onGrade,
  knowledgeEntries,
  studyTopics,
  studyTerms,
  onSaveFlashcards,
  dailyGoal = 20,
}: Learning3PanelProps) {
  const [tab, setTab] = useState<Tab>('review');
  const [showDemo, setShowDemo] = useState(false);
  const [demoState, setDemoState] = useState<ReviewCard[]>([]);
  const [flipped, setFlipped] = useState(false);
  const [gradedCount, setGradedCount] = useState(0);
  const [selectedTopic, setSelectedTopic] = useState<string | null>(null);
  const [sheetTopic, setSheetTopic] = useState<string>(studyTopics[0]?.topic ?? '');
  const [sheetStyle, setSheetStyle] = useState<StudySheetStyle>('pastell');
  const [savedMsg, setSavedMsg] = useState('');

  const now = useMemo(() => new Date(), [gradedCount]);
  const activeCards = showDemo ? demoState : cards;
  const due = useMemo(() => dueCards(activeCards, now), [activeCards, now]);
  const current = due[0];
  const progress = useMemo(() => dailyGoalProgress(activeCards, now, dailyGoal), [activeCards, now, dailyGoal]);
  const nextDays = useMemo(() => forecast(activeCards, 7, now), [activeCards, now]);

  const net = useMemo(() => buildKnowledgeNet(knowledgeEntries), [knowledgeEntries]);
  const detail = selectedTopic ? topicDetail(net, knowledgeEntries, selectedTopic) : null;

  const sheetFacts = studyTopics.find((t) => t.topic === sheetTopic)?.facts ?? [];
  const sheet = useMemo(() => buildStudySheet(sheetTopic || 'Ohne Thema', sheetFacts, sheetStyle), [sheetTopic, sheetFacts, sheetStyle]);
  const tenTerms = useMemo(() => (studyTerms && studyTerms.length > 0 ? tenTermsSheet(studyTerms) : null), [studyTerms]);

  const startDemo = () => {
    setDemoState(demoCards());
    setShowDemo(true);
    setFlipped(false);
    setGradedCount(0);
  };

  const handleGrade = (grade: Grade) => {
    if (!current) return;
    if (showDemo) {
      setDemoState((prev) => prev.map((c) => (c.id === current.id ? gradeCard(c, grade, new Date()) : c)));
    } else {
      onGrade(current.id, grade);
    }
    setFlipped(false);
    setGradedCount((n) => n + 1);
  };

  const saveSheetCards = () => {
    const suggestions = studySheetToFlashcards(sheet);
    if (suggestions.length === 0) {
      setSavedMsg('Keine Karten möglich: Das Blatt ist leer. Füge zuerst Fakten mit Quelle hinzu.');
      return;
    }
    onSaveFlashcards(suggestions);
    setSavedMsg(`${suggestions.length} Lernkarten-Vorschläge gespeichert. Du findest sie im Tab „Wiederholung“.`);
    say(`${suggestions.length} Lernkarten gespeichert.`);
  };

  // SVG-Positionen: Knoten gleichmäßig auf einem Kreis.
  const netSize = 420;
  const center = netSize / 2;
  const radius = netSize / 2 - 60;
  const positions = new Map<string, { x: number; y: number }>();
  net.nodes.forEach((node, i) => {
    const angle = (i / Math.max(1, net.nodes.length)) * Math.PI * 2 - Math.PI / 2;
    positions.set(node.topic, { x: center + radius * Math.cos(angle), y: center + radius * Math.sin(angle) });
  });

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Lernen" style={{ maxWidth: 820, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          🎓 LERNEN <span className="hint">Wiederholung, Wissens-Netz und Lernblätter – ersetzt keine Ausbildung</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        <div className="tabs" role="tablist">
          <button className={'tab' + (tab === 'review' ? ' active' : '')} onClick={() => setTab('review')}>
            🔁 Wiederholung {due.length > 0 ? `(${due.length} fällig)` : ''}
          </button>
          <button className={'tab' + (tab === 'net' ? ' active' : '')} onClick={() => setTab('net')}>
            🕸️ Wissens-Netz
          </button>
          <button className={'tab' + (tab === 'sheet' ? ' active' : '')} onClick={() => setTab('sheet')}>
            📄 Lernblatt
          </button>
        </div>

        {tab === 'review' && (
          <div style={{ marginTop: 10 }}>
            <div className="card" style={{ padding: 12 }}>
              <strong>Tagesziel:</strong> {progress.doneToday} von {progress.goal} Karten heute wiederholt ({progress.percent} %)
              {progress.reached ? ' – Ziel erreicht, stark! 🎉' : ` – noch ${progress.remaining} bis zum Ziel.`}
              <div style={{ height: 8, background: 'rgba(128,128,128,0.25)', borderRadius: 4, marginTop: 6 }}>
                <div style={{ height: 8, width: `${progress.percent}%`, background: '#34d399', borderRadius: 4 }} />
              </div>
              <div className="hint" style={{ marginTop: 6 }}>
                Vorschau (7 Tage): {nextDays.map((d) => `${d.date.slice(5)}: ${d.count}`).join(' · ')}
              </div>
            </div>

            {activeCards.length === 0 ? (
              <div className="card" style={{ padding: 14, marginTop: 10 }}>
                <strong>Noch keine Lernkarten vorhanden.</strong>
                <p className="hint">
                  Jarvis erfindet keine Karten. Erstelle ein Lernblatt im Tab „Lernblatt“ und speichere es als Lernkarten – oder
                  probiere die Wiederholung mit Beispiel-Karten aus.
                </p>
                <button className="btn" onClick={startDemo}>
                  Beispiel-Karten ausprobieren (wird nicht gespeichert)
                </button>
              </div>
            ) : !current ? (
              <div className="card" style={{ padding: 14, marginTop: 10 }}>
                <strong>🎉 Alles wiederholt!</strong>
                <p className="hint">
                  Keine Karten mehr fällig. {gradedCount > 0 ? `Du hast in dieser Runde ${gradedCount} Karten bewertet. ` : ''}
                  Komm später wieder – die Vorschau oben zeigt, wann die nächsten Karten fällig werden.
                </p>
                {showDemo && (
                  <button className="btn" onClick={() => setShowDemo(false)}>
                    Beispiel beenden
                  </button>
                )}
              </div>
            ) : (
              <div className="card" style={{ padding: 14, marginTop: 10 }}>
                {showDemo && <div className="hint">⚠️ Beispiel-Karte – nur zum Ausprobieren, wird nicht gespeichert.</div>}
                <div className="hint">
                  Thema: {current.topic} · noch {due.length} fällig · Intervall: {current.intervalDays} Tage
                  {current.lapses > 0 ? ` · ${current.lapses}× vergessen` : ''}
                </div>
                <div style={{ fontSize: 20, margin: '10px 0' }}>{current.front}</div>
                {flipped ? (
                  <>
                    <div style={{ fontSize: 17, padding: 10, background: 'rgba(128,128,128,0.12)', borderRadius: 8 }}>{current.back}</div>
                    <div className="hint" style={{ marginTop: 8 }}>
                      Wie gut wusstest du es? „Vergessen“ heißt: Die Karte kommt heute noch einmal.
                    </div>
                    <div className="row" style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }}>
                      {GRADE_BUTTONS.map((b) => (
                        <button key={b.grade} className="btn" onClick={() => handleGrade(b.grade)}>
                          {b.label}
                        </button>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="row">
                    <button className="btn primary" onClick={() => setFlipped(true)}>
                      Antwort zeigen
                    </button>
                    <button className="btn" onClick={() => say(current.front)}>
                      🔊 Frage vorlesen
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'net' && (
          <div style={{ marginTop: 10 }}>
            <div className="hint">{netSummary(net)}</div>
            {net.nodes.length === 0 ? (
              <div className="card" style={{ padding: 14, marginTop: 10 }}>
                <strong>Noch keine Themen im Wissens-Netz.</strong>
                <p className="hint">
                  Lege Themen mit Quellen und Begriffen an (zum Beispiel aus deinen Lehrbuch-Kapiteln). Themen mit gleicher Quelle
                  oder mindestens zwei gemeinsamen Begriffen werden automatisch verbunden.
                </p>
              </div>
            ) : (
              <>
                <svg viewBox={`0 0 ${netSize} ${netSize}`} style={{ width: '100%', maxWidth: netSize, display: 'block', margin: '10px auto' }} role="img" aria-label="Wissens-Netz Karte">
                  {net.edges.map((e, i) => {
                    const a = positions.get(e.a);
                    const b = positions.get(e.b);
                    if (!a || !b) return null;
                    return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#818cf8" strokeWidth={Math.min(5, 1 + e.weight)} opacity={0.55} />;
                  })}
                  {net.nodes.map((node) => {
                    const p = positions.get(node.topic);
                    if (!p) return null;
                    const selected = selectedTopic === node.topic;
                    return (
                      <g key={node.topic} onClick={() => setSelectedTopic(node.topic)} style={{ cursor: 'pointer' }}>
                        <circle cx={p.x} cy={p.y} r={selected ? 26 : 20} fill={selected ? '#34d399' : '#38bdf8'} opacity={0.9} />
                        <text x={p.x} y={p.y + 38} textAnchor="middle" fontSize={11} fill="currentColor">
                          {node.topic}
                        </text>
                      </g>
                    );
                  })}
                </svg>
                <div className="hint">Tippe auf ein Thema, um Quellen, Begriffe und Karten zu sehen.</div>
                {detail && (
                  <div className="card" style={{ padding: 14, marginTop: 10 }}>
                    <strong style={{ fontSize: 17 }}>{detail.topic}</strong>
                    <p>
                      <strong>Quellen:</strong> {detail.sources.length > 0 ? detail.sources.join(', ') : 'keine eingetragen'}
                    </p>
                    <p>
                      <strong>Begriffe:</strong> {detail.terms.length > 0 ? detail.terms.join(', ') : 'keine eingetragen'}
                    </p>
                    <p>
                      <strong>Lernkarten:</strong> {detail.cardIds.length} zugeordnet
                    </p>
                    {detail.neighbors.length > 0 && (
                      <>
                        <strong>Verbundene Themen:</strong>
                        <ul>
                          {detail.neighbors.map((n) => (
                            <li key={n.topic}>
                              <button className="link" onClick={() => setSelectedTopic(n.topic)}>
                                {n.topic}
                              </button>{' '}
                              – {n.reasons.join('; ')}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {tab === 'sheet' && (
          <div style={{ marginTop: 10 }}>
            {studyTopics.length === 0 ? (
              <div className="card" style={{ padding: 14 }}>
                <strong>Noch keine Themen mit Fakten vorhanden.</strong>
                <p className="hint">
                  Ein Lernblatt entsteht nur aus deinen eigenen Fakten mit Quellen – Jarvis erfindet keine Inhalte. Füge Fakten aus
                  deinem Lehrbuch hinzu, dann erscheint hier dein Lernblatt.
                </p>
              </div>
            ) : (
              <>
                <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  <label>
                    Thema:{' '}
                    <select value={sheetTopic} onChange={(e) => setSheetTopic(e.target.value)}>
                      {studyTopics.map((t) => (
                        <option key={t.topic} value={t.topic}>
                          {t.topic} ({t.facts.length} Fakten)
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Stil:{' '}
                    <select value={sheetStyle} onChange={(e) => setSheetStyle(e.target.value as StudySheetStyle)}>
                      {STYLE_LABELS.map((s) => (
                        <option key={s.style} value={s.style}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="card" style={{ padding: 14, marginTop: 10 }}>
                  <div style={{ fontSize: 20, fontWeight: 700 }}>📄 {sheet.topic}</div>
                  {sheet.sections.map((section) => (
                    <div key={section.heading} style={{ marginTop: 10, borderLeft: `5px solid ${section.color}`, paddingLeft: 10 }}>
                      <strong>{section.heading}</strong>
                      <ul style={{ margin: '4px 0' }}>
                        {section.bullets.map((b, i) => (
                          <li key={i}>{b}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                  {sheet.diagram.kind !== 'none' && (
                    <div style={{ marginTop: 10 }}>
                      <strong>{sheet.diagram.kind === 'cycle' ? '🔄 Kreislauf:' : '➡️ Ablauf:'}</strong>{' '}
                      {sheet.diagram.items.join(sheet.diagram.kind === 'cycle' ? ' → ' : ' → ')}
                      {sheet.diagram.kind === 'cycle' ? ' → (von vorne)' : ''}
                    </div>
                  )}
                  {sheet.mnemonics.map((m, i) => (
                    <p key={i} className="hint" style={{ marginTop: 8 }}>
                      🧠 {m}
                    </p>
                  ))}
                  <p className="hint" style={{ marginTop: 8 }}>
                    {sheet.summary}
                  </p>
                  {sheet.sources.length > 0 && (
                    <p className="hint">Quellen: {sheet.sources.join(' · ')}</p>
                  )}
                </div>
                <div className="row" style={{ marginTop: 10 }}>
                  <button className="btn primary" onClick={saveSheetCards}>
                    💾 Als Lernkarte speichern
                  </button>
                  <button className="btn" onClick={() => say(sheet.summary)}>
                    🔊 Zusammenfassung vorlesen
                  </button>
                </div>
                {savedMsg && <div className="hint" style={{ marginTop: 6 }}>{savedMsg}</div>}
              </>
            )}

            {tenTerms && (
              <div className="card" style={{ padding: 14, marginTop: 12 }}>
                <strong style={{ fontSize: 17 }}>🔟 10 Begriffe</strong>
                <div className="hint" style={{ marginTop: 4 }}>{tenTerms.note}</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8, marginTop: 8 }}>
                  {tenTerms.terms.map((t) => (
                    <div key={t.term} style={{ padding: 8, background: 'rgba(128,128,128,0.1)', borderRadius: 8 }}>
                      <strong>{t.term}</strong>
                      <div>{t.short}</div>
                      {t.source && <div className="hint">Quelle: {t.source}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
