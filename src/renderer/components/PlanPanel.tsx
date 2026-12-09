// 0.81: Aufgaben in mehreren Schritten. Jarvis-Schritte laufen nur nach „Ja“ oder echtem Klick auf „Ausführen“,
// eigene Schritte hakt der Inhaber ab. Nichts läuft automatisch hintereinander.
import type { PlanStep } from '../../shared/taskPlan';

interface Props {
  goal: string;
  steps: PlanStep[];
  cur: number;
  onRun: (i: number) => void;
  onToggle: (i: number) => void;
  onClose: () => void;
}

export function PlanPanel({ goal, steps, cur, onRun, onToggle, onClose }: Props) {
  const done = steps.filter((s) => s.done).length;
  return (
    <div className="plan-panel" role="region" aria-label="Plan in Schritten">
      <div className="plan-head">
        <strong>🧭 Plan: {goal}</strong>
        <span className="muted">
          {done} von {steps.length} erledigt
        </span>
        <button className="btn small" type="button" onClick={onClose}>
          Schließen
        </button>
      </div>
      <ol className="plan-steps">
        {steps.map((s, i) => (
          <li key={i} className={`${s.done ? 'done' : ''} ${i === cur ? 'cur' : ''}`}>
            <label>
              <input type="checkbox" checked={s.done} onChange={() => onToggle(i)} /> {s.text}
            </label>
            {s.command && !s.done && (
              <button className="btn small primary" type="button" title={s.command} onClick={() => onRun(i)}>
                ▶ Jarvis macht das
              </button>
            )}
            {!s.command && !s.done && <small className="muted">machst du</small>}
          </li>
        ))}
      </ol>
      <p className="hint">Per Stimme: „Ja“ führt den aktuellen Jarvis-Schritt aus, „erledigt“ oder „nächster Schritt“ geht weiter, „Plan beenden“ schließt.</p>
    </div>
  );
}
