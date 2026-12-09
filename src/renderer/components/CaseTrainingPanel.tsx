// 1.3.0 (Phase 8): Fall-Training und Lernspiele. Sechs Übungsfälle mit
// Entscheidungsschritten plus vier Spiel-Stationen. Alle Inhalte kommen aus
// shared/caseTraining.ts und shared/careGames.ts. Ehrlich: Übungen mit
// erfundenen Personen – ersetzen keine Ausbildung. Echter Notfall: 112.
import { useMemo, useState } from 'react';
import {
  answerCaseStep,
  caseList,
  caseResult,
  getCase,
  CASE_DISCLAIMER,
  type CaseResult,
  type StepAnswerResult,
} from '../../shared/caseTraining';
import {
  answerStation,
  gameProgress,
  gameStations,
  startStation,
  GAME_NOTE,
  type GameStationId,
  type StationResult,
  type StationRun,
} from '../../shared/careGames';

export interface CaseTrainingPanelProps {
  onClose: () => void;
  say: (t: string) => void;
  /** Optional: öffnet die passende Notfall-Anleitung in Jarvis. */
  onOpenEmergencyGuide?: (guideId: string) => void;
}

type Tab = 'cases' | 'games';

export function CaseTrainingPanel({ onClose, say, onOpenEmergencyGuide }: CaseTrainingPanelProps) {
  const [tab, setTab] = useState<Tab>('cases');

  // --- Fall-Training ---
  const cases = useMemo(() => caseList(), []);
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [stepFeedback, setStepFeedback] = useState<StepAnswerResult | null>(null);
  const [result, setResult] = useState<CaseResult | null>(null);

  const activeCase = activeCaseId ? getCase(activeCaseId) : undefined;
  const currentStep = activeCase?.steps[stepIndex];

  const startCase = (id: string) => {
    setActiveCaseId(id);
    setStepIndex(0);
    setAnswers([]);
    setStepFeedback(null);
    setResult(null);
  };

  const chooseOption = (optionId: string) => {
    if (!activeCase || stepFeedback) return;
    const feedback = answerCaseStep(activeCase.id, stepIndex, optionId);
    if (!feedback) return;
    setAnswers((prev) => [...prev, optionId]);
    setStepFeedback(feedback);
  };

  const nextStep = () => {
    if (!activeCase || !stepFeedback) return;
    if (stepFeedback.isLast) {
      setResult(caseResult(activeCase.id, answers));
    } else if (stepFeedback.nextStepIndex !== null) {
      setStepIndex(stepFeedback.nextStepIndex);
    }
    setStepFeedback(null);
  };

  // --- Lernspiele ---
  const stations = useMemo(() => gameStations(), []);
  const [run, setRun] = useState<StationRun | null>(null);
  const [orderPicks, setOrderPicks] = useState<Record<string, string[]>>({});
  const [singlePicks, setSinglePicks] = useState<Record<string, string>>({});
  const [multiPicks, setMultiPicks] = useState<Record<string, string[]>>({});
  const [stationResult, setStationResult] = useState<StationResult | null>(null);
  const [playedResults, setPlayedResults] = useState<{ stationId: GameStationId; points: number; maxPoints: number }[]>([]);

  const progress = useMemo(() => gameProgress(playedResults), [playedResults]);

  const startGame = (id: GameStationId) => {
    setRun(startStation(id));
    setOrderPicks({});
    setSinglePicks({});
    setMultiPicks({});
    setStationResult(null);
  };

  const toggleOrder = (taskId: string, optionId: string) => {
    setOrderPicks((prev) => {
      const current = prev[taskId] ?? [];
      const next = current.includes(optionId) ? current.filter((x) => x !== optionId) : [...current, optionId];
      return { ...prev, [taskId]: next };
    });
  };

  const toggleMulti = (taskId: string, optionId: string) => {
    setMultiPicks((prev) => {
      const current = prev[taskId] ?? [];
      const next = current.includes(optionId) ? current.filter((x) => x !== optionId) : [...current, optionId];
      return { ...prev, [taskId]: next };
    });
  };

  const submitGame = () => {
    if (!run) return;
    const combined: Record<string, string | string[]> = { ...singlePicks, ...multiPicks, ...orderPicks };
    const res = answerStation(run.stationId, combined);
    if (!res) return;
    setStationResult(res);
    setPlayedResults((prev) => [
      ...prev.filter((r) => r.stationId !== res.stationId),
      { stationId: res.stationId, points: res.points, maxPoints: res.maxPoints },
    ]);
    say(`Station ${run.title}: ${res.points} von ${res.maxPoints} Punkten.`);
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Fall-Training" style={{ maxWidth: 800, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          🚑 FALL-TRAINING <span className="hint">Üben wie in der Ausbildung – im echten Notfall immer 112</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        <div className="hint" style={{ margin: '6px 0' }}>
          ⚠️ {CASE_DISCLAIMER}
        </div>
        <div className="tabs" role="tablist">
          <button className={'tab' + (tab === 'cases' ? ' active' : '')} onClick={() => setTab('cases')}>
            📋 Übungsfälle
          </button>
          <button className={'tab' + (tab === 'games' ? ' active' : '')} onClick={() => setTab('games')}>
            🎮 Lernspiele
          </button>
        </div>

        {tab === 'cases' && (
          <div style={{ marginTop: 10 }}>
            {!activeCase && (
              <>
                <p className="hint">Wähle einen Fall. Du entscheidest Schritt für Schritt und bekommst sofort ehrliches Feedback.</p>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10 }}>
                  {cases.map((c) => (
                    <button key={c.id} className="card" style={{ padding: 12, textAlign: 'left', cursor: 'pointer' }} onClick={() => startCase(c.id)}>
                      <strong>{c.title}</strong>
                      <div className="hint">
                        {c.stepCount} Entscheidungsschritte · Notfall-Anleitung: {c.emergencyGuideId}
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}

            {activeCase && !result && currentStep && (
              <div>
                <div className="card" style={{ padding: 12 }}>
                  <strong style={{ fontSize: 17 }}>{activeCase.title}</strong>
                  <p style={{ marginTop: 6 }}>{activeCase.situation}</p>
                  <div className="hint">
                    Schritt {stepIndex + 1} von {activeCase.steps.length}
                  </div>
                </div>
                <div className="card" style={{ padding: 12, marginTop: 10 }}>
                  <strong>{currentStep.prompt}</strong>
                  <div style={{ marginTop: 8 }}>
                    {currentStep.options.map((option) => {
                      const chosen = answers[stepIndex] === option.id;
                      return (
                        <button
                          key={option.id}
                          className="btn"
                          style={{
                            display: 'block',
                            width: '100%',
                            textAlign: 'left',
                            marginTop: 6,
                            background:
                              stepFeedback && option.correct
                                ? 'rgba(52,211,153,0.35)'
                                : stepFeedback && chosen
                                  ? 'rgba(244,63,94,0.3)'
                                  : undefined,
                          }}
                          onClick={() => chooseOption(option.id)}
                          disabled={stepFeedback !== null}
                        >
                          {stepFeedback && option.correct ? '✅ ' : stepFeedback && chosen ? '❌ ' : ''}
                          {option.text}
                        </button>
                      );
                    })}
                  </div>
                  {stepFeedback && (
                    <div style={{ marginTop: 10 }}>
                      <div className="hint">
                        {stepFeedback.correct ? 'Richtig! ' : 'Nicht ganz. '}
                        {stepFeedback.explanation}
                      </div>
                      <div className="hint" style={{ marginTop: 4 }}>
                        🚨 {stepFeedback.emergencyHint}
                      </div>
                      <button className="btn primary" style={{ marginTop: 8 }} onClick={nextStep}>
                        {stepFeedback.isLast ? 'Zur Auswertung' : 'Nächster Schritt'}
                      </button>
                    </div>
                  )}
                </div>
                <button className="btn small" style={{ marginTop: 10 }} onClick={() => setActiveCaseId(null)}>
                  Fall abbrechen
                </button>
              </div>
            )}

            {activeCase && result && (
              <div className="card" style={{ padding: 14 }}>
                <div style={{ fontSize: 20, fontWeight: 700 }}>
                  {result.passed ? '🎉 Gut gemacht!' : '💪 Weiter üben!'} {result.correctCount} von {result.total} Schritten richtig (
                  {result.percent} %)
                </div>
                {result.feedback.map((f) => (
                  <div key={f.stepIndex} style={{ marginTop: 8 }}>
                    {f.correct ? '✅' : '❌'} <strong>Schritt {f.stepIndex + 1}:</strong> {f.explanation}
                    {!f.correct && (
                      <div className="hint">Richtig wäre gewesen: {f.correctOptionText}</div>
                    )}
                  </div>
                ))}
                <p style={{ marginTop: 10 }}>
                  <strong>Zusammenfassung:</strong> {result.summary}
                </p>
                <p className="hint">{result.note}</p>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <button className="btn" onClick={() => startCase(activeCase.id)}>
                    Fall noch einmal üben
                  </button>
                  {onOpenEmergencyGuide && (
                    <button className="btn" onClick={() => onOpenEmergencyGuide(activeCase.emergencyGuideId)}>
                      📖 Notfall-Anleitung „{activeCase.emergencyGuideId}“ öffnen
                    </button>
                  )}
                  <button className="btn" onClick={() => setActiveCaseId(null)}>
                    Anderen Fall wählen
                  </button>
                  <button className="btn" onClick={() => say(result.summary)}>
                    🔊 Zusammenfassung vorlesen
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'games' && (
          <div style={{ marginTop: 10 }}>
            <div className="card" style={{ padding: 12 }}>
              <strong>
                Dein Spielstand: {progress.totalPoints} von {progress.maxPoints} Punkten ({progress.percent} %) · Level {progress.level}:{' '}
                {progress.levelLabel}
              </strong>
              <div className="hint">
                {progress.note} {GAME_NOTE}
              </div>
            </div>
            {!run && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 10, marginTop: 10 }}>
                {stations.map((s) => (
                  <button key={s.id} className="card" style={{ padding: 12, textAlign: 'left', cursor: 'pointer' }} onClick={() => startGame(s.id)}>
                    <strong>{s.title}</strong>
                    <div className="hint">{s.description}</div>
                  </button>
                ))}
              </div>
            )}
            {run && (
              <div style={{ marginTop: 10 }}>
                <div className="card" style={{ padding: 12 }}>
                  <strong style={{ fontSize: 17 }}>{run.title}</strong>
                  <p className="hint">{run.instructions}</p>
                </div>
                {run.tasks.map((task) => (
                  <div key={task.id} className="card" style={{ padding: 12, marginTop: 10 }}>
                    <strong>{task.prompt}</strong>
                    {task.kind === 'order' && (
                      <>
                        <div className="hint" style={{ marginTop: 4 }}>
                          Tippe die Schritte in der richtigen Reihenfolge an. Nochmal tippen nimmt einen Schritt zurück.
                        </div>
                        {task.options.map((option) => {
                          const picks = orderPicks[task.id] ?? [];
                          const position = picks.indexOf(option.id);
                          return (
                            <button
                              key={option.id}
                              className="btn"
                              style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6 }}
                              onClick={() => toggleOrder(task.id, option.id)}
                              disabled={stationResult !== null}
                            >
                              {position >= 0 ? `${position + 1}. ` : ''}
                              {option.label}
                            </button>
                          );
                        })}
                      </>
                    )}
                    {task.kind === 'single' &&
                      task.options.map((option) => (
                        <button
                          key={option.id}
                          className={'btn' + (singlePicks[task.id] === option.id ? ' primary' : '')}
                          style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6 }}
                          onClick={() => setSinglePicks((prev) => ({ ...prev, [task.id]: option.id }))}
                          disabled={stationResult !== null}
                        >
                          {option.label}
                        </button>
                      ))}
                    {task.kind === 'multi' &&
                      task.options.map((option) => {
                        const picked = (multiPicks[task.id] ?? []).includes(option.id);
                        return (
                          <button
                            key={option.id}
                            className={'btn' + (picked ? ' primary' : '')}
                            style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 6 }}
                            onClick={() => toggleMulti(task.id, option.id)}
                            disabled={stationResult !== null}
                          >
                            {picked ? '☑️ ' : '⬜ '}
                            {option.label}
                          </button>
                        );
                      })}
                  </div>
                ))}
                {!stationResult ? (
                  <div className="row" style={{ marginTop: 10 }}>
                    <button className="btn primary" onClick={submitGame}>
                      Antworten prüfen
                    </button>
                    <button className="btn" onClick={() => setRun(null)}>
                      Station abbrechen
                    </button>
                  </div>
                ) : (
                  <div className="card" style={{ padding: 14, marginTop: 10 }}>
                    <strong style={{ fontSize: 17 }}>
                      {stationResult.points} von {stationResult.maxPoints} Punkten ({stationResult.percent} %)
                    </strong>
                    {stationResult.feedback.map((f) => (
                      <div key={f.taskId} style={{ marginTop: 8 }}>
                        {f.correct ? '✅' : '❌'} ({f.points}/{f.maxPoints} Punkte) {f.explanation}
                      </div>
                    ))}
                    <p className="hint" style={{ marginTop: 8 }}>
                      {stationResult.summary}
                    </p>
                    <p className="hint">Quelle: {stationResult.source}</p>
                    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                      <button className="btn" onClick={() => startGame(run.stationId)}>
                        Station noch einmal
                      </button>
                      <button className="btn" onClick={() => setRun(null)}>
                        Andere Station wählen
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
