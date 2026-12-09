// 1.3.0 (Phase 8): Simulations-Panel – Blutkreislauf, Atmung und Blutdruck
// als Canvas-Animationen mit Reglern, plus Quiz je Simulation. Alle Werte
// kommen aus den reinen Modellen in shared/careSimulations.ts. Ehrlich:
// Lernmodelle zum Verstehen – keine Messgeräte, keine Diagnosen.
import { useEffect, useRef, useState } from 'react';
import {
  bloodPressureModel,
  breathingState,
  circulationState,
  simulationQuiz,
  SIMULATION_NOTE,
  type SimulationKind,
} from '../../shared/careSimulations';

export interface CareSimPanelProps {
  onClose: () => void;
  say: (t: string) => void;
}

type Tab = SimulationKind | 'quiz';

const QUIZ_LABELS: Record<SimulationKind, string> = {
  kreislauf: '🫀 Blutkreislauf',
  atmung: '🫁 Atmung',
  blutdruck: '🩺 Blutdruck',
};

export function CareSimPanel({ onClose, say }: CareSimPanelProps) {
  const [tab, setTab] = useState<Tab>('kreislauf');
  const [bpm, setBpm] = useState(72);
  const [breathRate, setBreathRate] = useState(14);
  const [systolic, setSystolic] = useState(120);
  const [diastolic, setDiastolic] = useState(80);
  const [quizKind, setQuizKind] = useState<SimulationKind>('kreislauf');
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const startRef = useRef<number>(performance.now());

  const bp = bloodPressureModel(systolic, diastolic);
  const quiz = simulationQuiz(quizKind);
  const quizDone = quiz.every((_, i) => quizAnswers[i] !== undefined);
  const quizScore = quiz.filter((q, i) => quizAnswers[i] === q.correctIndex).length;

  // Canvas-Animation: Kreislauf (Partikel auf einer Bahn) oder Atmung (Lunge).
  useEffect(() => {
    if (tab !== 'kreislauf' && tab !== 'atmung') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let raf = 0;
    const draw = () => {
      const t = (performance.now() - startRef.current) / 1000;
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      if (tab === 'kreislauf') {
        const s = circulationState(t, bpm);
        // Kreislauf-Bahn als Ellipse.
        ctx.strokeStyle = 'rgba(129,140,248,0.7)';
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.ellipse(w / 2, h / 2, w / 2 - 30, h / 2 - 30, 0, 0, Math.PI * 2);
        ctx.stroke();
        // Herz in der Mitte (pulsiert mit der Phase).
        const heartR = 22 * s.heartScale;
        ctx.fillStyle = s.phase === 'systole' ? '#f43f5e' : '#fb7185';
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, heartR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.phase === 'systole' ? 'SYSTOLE' : 'DIASTOLE', w / 2, h / 2 + 4);
        // Blut-Partikel auf der Bahn.
        ctx.fillStyle = '#ef4444';
        for (const p of s.particles) {
          const angle = p * Math.PI * 2 - Math.PI / 2;
          const x = w / 2 + (w / 2 - 30) * Math.cos(angle);
          const y = h / 2 + (h / 2 - 30) * Math.sin(angle);
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = '#9ca3af';
        ctx.font = '13px sans-serif';
        ctx.fillText(`${s.bpm} Schläge/Min · Fluss-Stärke ${Math.round(s.flowStrength * 100)} %`, w / 2, h - 8);
      } else {
        const s = breathingState(t, breathRate);
        // Zwei Lungenflügel, die sich mit dem Volumen füllen.
        const lungW = 60 + 50 * s.volume;
        const lungH = 90 + 70 * s.volume;
        ctx.fillStyle = 'rgba(56,189,248,0.75)';
        ctx.beginPath();
        ctx.ellipse(w / 2 - lungW / 2 - 12, h / 2, lungW / 2, lungH / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(w / 2 + lungW / 2 + 12, h / 2, lungW / 2, lungH / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        // Luftröhre.
        ctx.strokeStyle = '#9ca3af';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(w / 2, 16);
        ctx.lineTo(w / 2, h / 2 - 20);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(s.phase === 'einatmen' ? 'EINATMEN' : 'AUSATMEN', w / 2, h / 2 + 4);
        ctx.fillStyle = '#9ca3af';
        ctx.font = '13px sans-serif';
        ctx.fillText(`${s.ratePerMin} Atemzüge/Min · Lungenvolumen ${Math.round(s.volume * 100)} %`, w / 2, h - 8);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [tab, bpm, breathRate]);

  const openQuiz = (kind: SimulationKind) => {
    setQuizKind(kind);
    setQuizAnswers({});
    setTab('quiz');
  };

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel" role="dialog" aria-label="Simulationen" style={{ maxWidth: 760, width: '94vw', maxHeight: '92vh', overflowY: 'auto' }}>
        <div className="panel-title">
          🫀 SIMULATIONEN <span className="hint">Kreislauf, Atmung, Blutdruck – Lernmodelle zum Üben</span>
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Schließen">
            ✕
          </button>
        </div>
        <div className="hint" style={{ margin: '6px 0' }}>
          ⚠️ {SIMULATION_NOTE}
        </div>
        <div className="tabs" role="tablist">
          <button className={'tab' + (tab === 'kreislauf' ? ' active' : '')} onClick={() => setTab('kreislauf')}>
            🫀 Blutkreislauf
          </button>
          <button className={'tab' + (tab === 'atmung' ? ' active' : '')} onClick={() => setTab('atmung')}>
            🫁 Atmung
          </button>
          <button className={'tab' + (tab === 'blutdruck' ? ' active' : '')} onClick={() => setTab('blutdruck')}>
            🩺 Blutdruck
          </button>
          <button className={'tab' + (tab === 'quiz' ? ' active' : '')} onClick={() => setTab('quiz')}>
            ❓ Quiz
          </button>
        </div>

        {(tab === 'kreislauf' || tab === 'atmung') && (
          <div style={{ marginTop: 10 }}>
            <canvas ref={canvasRef} width={480} height={300} style={{ width: '100%', maxWidth: 480, display: 'block', margin: '0 auto', background: 'rgba(128,128,128,0.08)', borderRadius: 10 }} />
            {tab === 'kreislauf' ? (
              <div className="card" style={{ padding: 12, marginTop: 10 }}>
                <label>
                  Herzfrequenz: <strong>{bpm} Schläge/Min</strong>
                  <input type="range" min={40} max={160} value={bpm} onChange={(e) => setBpm(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <p className="hint">
                  Systole = Auswurfphase (Herz zieht sich zusammen, Blut fließt stark). Diastole = Füllungsphase. Üblicher
                  Ruhebereich bei Erwachsenen: etwa 60–100 Schläge/Min.
                </p>
                <div className="row">
                  <button className="btn" onClick={() => openQuiz('kreislauf')}>
                    ❓ Quiz zum Kreislauf
                  </button>
                  <button className="btn" onClick={() => say('Systole ist die Auswurfphase des Herzens. Diastole ist die Füllungsphase.')}>
                    🔊 Erklären lassen
                  </button>
                </div>
              </div>
            ) : (
              <div className="card" style={{ padding: 12, marginTop: 10 }}>
                <label>
                  Atemfrequenz: <strong>{breathRate} Atemzüge/Min</strong>
                  <input type="range" min={6} max={30} value={breathRate} onChange={(e) => setBreathRate(Number(e.target.value))} style={{ width: '100%' }} />
                </label>
                <p className="hint">
                  Einatmen füllt die Lunge (etwa 40 % des Zyklus), Ausatmen leert sie (etwa 60 %). Üblich in Ruhe: etwa 12–20
                  Atemzüge/Min.
                </p>
                <button className="btn" onClick={() => openQuiz('atmung')}>
                  ❓ Quiz zur Atmung
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'blutdruck' && (
          <div style={{ marginTop: 10 }}>
            <div className="card" style={{ padding: 12 }}>
              <label>
                Systolisch (oberer Wert): <strong>{systolic} mmHg</strong>
                <input type="range" min={70} max={220} value={systolic} onChange={(e) => setSystolic(Number(e.target.value))} style={{ width: '100%' }} />
              </label>
              <label style={{ display: 'block', marginTop: 10 }}>
                Diastolisch (unterer Wert): <strong>{diastolic} mmHg</strong>
                <input type="range" min={40} max={140} value={diastolic} onChange={(e) => setDiastolic(Number(e.target.value))} style={{ width: '100%' }} />
              </label>
            </div>
            <div className="card" style={{ padding: 14, marginTop: 10 }}>
              <div style={{ fontSize: 26, fontWeight: 700 }}>
                {systolic}/{diastolic} mmHg
              </div>
              <div style={{ fontSize: 17, marginTop: 4 }}>{bp.label}</div>
              {bp.valid && (
                <p>
                  Pulsdruck: <strong>{bp.pulsePressure} mmHg</strong> · Mittlerer Druck (MAP): <strong>{bp.meanArterialPressure} mmHg</strong>
                </p>
              )}
              <p className="hint">{bp.note}</p>
              <div className="row">
                <button className="btn" onClick={() => openQuiz('blutdruck')}>
                  ❓ Quiz zum Blutdruck
                </button>
                <button className="btn" onClick={() => say(`${systolic} zu ${diastolic}. Kategorie: ${bp.label}. Das ist ein Lernmodell, keine Diagnose.`)}>
                  🔊 Vorlesen
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'quiz' && (
          <div style={{ marginTop: 10 }}>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
              {(Object.keys(QUIZ_LABELS) as SimulationKind[]).map((kind) => (
                <button key={kind} className={'btn small' + (quizKind === kind ? ' primary' : '')} onClick={() => openQuiz(kind)}>
                  {QUIZ_LABELS[kind]}
                </button>
              ))}
            </div>
            {quiz.map((q, qi) => {
              const answered = quizAnswers[qi] !== undefined;
              return (
                <div key={qi} className="card" style={{ padding: 12, marginTop: 10 }}>
                  <strong>
                    Frage {qi + 1}: {q.question}
                  </strong>
                  <div style={{ marginTop: 8 }}>
                    {q.options.map((option, oi) => {
                      const isPicked = quizAnswers[qi] === oi;
                      const isCorrect = oi === q.correctIndex;
                      return (
                        <button
                          key={oi}
                          className="btn"
                          style={{
                            display: 'block',
                            width: '100%',
                            textAlign: 'left',
                            marginTop: 6,
                            background: answered && isCorrect ? 'rgba(52,211,153,0.35)' : answered && isPicked ? 'rgba(244,63,94,0.3)' : undefined,
                          }}
                          onClick={() => setQuizAnswers((prev) => ({ ...prev, [qi]: oi }))}
                        >
                          {answered && isCorrect ? '✅ ' : answered && isPicked ? '❌ ' : ''}
                          {option}
                        </button>
                      );
                    })}
                  </div>
                  {answered && (
                    <div className="hint" style={{ marginTop: 8 }}>
                      {quizAnswers[qi] === q.correctIndex ? 'Richtig! ' : 'Nicht ganz. '}
                      {q.explanation} <br />
                      Quelle: {q.source}
                    </div>
                  )}
                </div>
              );
            })}
            {quizDone && (
              <div className="card" style={{ padding: 12, marginTop: 10 }}>
                <strong>
                  Ergebnis: {quizScore} von {quiz.length} richtig.
                </strong>
                <p className="hint">Übung zum Lernen – ersetzt keine Ausbildung. Prüfe die Inhalte in deinem Lehrbuch.</p>
                <button className="btn" onClick={() => setQuizAnswers({})}>
                  Quiz neu starten
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
