// 1.3.0 (Phase 8): Prompt-Verbesserer – aus vager Anfrage wird ein präziser Prompt.
// Ehrlich: Der verbesserte Prompt wird NICHT automatisch ausgeführt.
// „Verbesserten Prompt ausführen" ruft nur den Callback auf; die App
// zeigt danach ihre normale Freigabe-Karte, bevor etwas läuft.
import { useMemo, useState } from 'react';
import {
  beforeAfter,
  improvePrompt,
  isVague,
  TEMPLATE_LABELS,
  type ImprovedPrompt,
  type PromptTemplateKind,
} from '../../shared/promptImprover';

interface Props {
  /** Starttext, z. B. der aktuelle Inhalt des Chat-Eingabefelds. */
  initialInput?: string;
  /**
   * Wird nur nach Alexs Klick auf „Verbesserten Prompt ausführen"
   * aufgerufen. Die App entscheidet danach über die Freigabe-Karte.
   * Ohne Callback wird der Knopf ehrlich gar nicht gezeigt.
   */
  onExecute?: (prompt: string) => void;
}

const TEMPLATE_KINDS: PromptTemplateKind[] = ['scaffold', 'ooda', 'ghost', 'frei'];

function ScoreBar({ label, points }: { label: string; points: number }) {
  return (
    <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
      <span className="hint">{label}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-block',
            width: 90,
            height: 6,
            borderRadius: 3,
            background: 'rgba(148,163,184,0.25)',
            overflow: 'hidden',
          }}
        >
          <span
            style={{
              display: 'block',
              width: `${(points / 25) * 100}%`,
              height: '100%',
              background: points >= 18 ? '#34d399' : points >= 9 ? '#fbbf24' : '#f87171',
            }}
          />
        </span>
        <span className="hint">{points}/25</span>
      </span>
    </div>
  );
}

export function PromptImproverCard({ initialInput = '', onExecute }: Props) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState(initialInput);
  const [template, setTemplate] = useState<PromptTemplateKind>('frei');
  const [result, setResult] = useState<ImprovedPrompt | null>(null);

  const vague = useMemo(() => (input.trim() ? isVague(input) : null), [input]);
  const card = result ? beforeAfter(result) : null;

  function improve() {
    setResult(improvePrompt(input, { template }));
  }

  return (
    <div className="card" style={{ padding: 12, marginTop: 10 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <button
          type="button"
          className="btn small"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          title="Aus einer kurzen, vagen Anfrage einen präzisen Prompt machen – lokal, ohne KI-Aufruf"
        >
          ✨ Prompt verbessern {open ? '▲' : '▼'}
        </button>
        <span className="hint">lokal · nichts wird automatisch ausgeführt</span>
      </div>

      {open && (
        <div style={{ marginTop: 10 }}>
          <label className="hint" htmlFor="prompt-improver-input">
            Deine Anfrage (auch kurz und vage ist okay):
          </label>
          <textarea
            id="prompt-improver-input"
            className="input"
            rows={3}
            value={input}
            placeholder="z. B. hilf mir beim Lernen"
            onChange={(e) => setInput(e.target.value)}
            style={{ width: '100%', marginTop: 4 }}
          />
          {vague?.vague && (
            <div className="hint" role="status" style={{ marginTop: 6 }}>
              Klingt noch vage: {vague.reasons.join(' ')} Der Verbesserer macht daraus einen klaren Prompt.
            </div>
          )}

          <div className="row" style={{ marginTop: 8, flexWrap: 'wrap', gap: 6 }} role="group" aria-label="Prompt-Vorlage wählen">
            {TEMPLATE_KINDS.map((kind) => (
              <button
                key={kind}
                type="button"
                className={'btn small' + (template === kind ? ' primary' : '')}
                aria-pressed={template === kind}
                title={TEMPLATE_LABELS[kind]}
                onClick={() => setTemplate(kind)}
              >
                {kind === 'frei' ? 'Frei' : kind === 'scaffold' ? 'Scaffold' : kind === 'ooda' ? 'OODA' : 'Ghost'}
              </button>
            ))}
          </div>
          <div className="hint" style={{ marginTop: 4 }}>{TEMPLATE_LABELS[template]}</div>

          <div className="row" style={{ marginTop: 10 }}>
            <button type="button" className="btn primary" onClick={improve}>
              Prompt verbessern
            </button>
          </div>

          {card && result && (
            <div style={{ marginTop: 12 }}>
              <div className="row" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <strong>
                  Qualität: {card.beforeScore.total}/100 → {card.afterScore.total}/100
                </strong>
                <span className="hint">Rolle: {result.parts.role} · Format: {result.parts.format}</span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 8 }}>
                <div>
                  <div className="hint" style={{ marginBottom: 4 }}>Vorher (deine Anfrage, unverändert)</div>
                  <div className="card" style={{ padding: 10, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {card.before.trim() ? card.before : '(leer)'}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <ScoreBar label="Ziel klar" points={card.beforeScore.goal} />
                    <ScoreBar label="Kontext" points={card.beforeScore.context} />
                    <ScoreBar label="Format" points={card.beforeScore.format} />
                    <ScoreBar label="Grenzen" points={card.beforeScore.constraints} />
                  </div>
                </div>
                <div>
                  <div className="hint" style={{ marginBottom: 4 }}>Nachher (verbesserter Prompt)</div>
                  <div className="card" style={{ padding: 10, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                    {card.after}
                  </div>
                  <div style={{ marginTop: 6 }}>
                    <ScoreBar label="Ziel klar" points={card.afterScore.goal} />
                    <ScoreBar label="Kontext" points={card.afterScore.context} />
                    <ScoreBar label="Format" points={card.afterScore.format} />
                    <ScoreBar label="Grenzen" points={card.afterScore.constraints} />
                  </div>
                </div>
              </div>

              <div style={{ marginTop: 10 }}>
                <strong>Was ergänzt wurde (ehrlich):</strong>
                <ul style={{ margin: '4px 0 0 18px', padding: 0 }}>
                  {card.changes.map((c) => (
                    <li key={c} className="hint" style={{ color: 'inherit' }}>
                      {c}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="hint" role="note" style={{ marginTop: 10 }}>
                Der verbesserte Prompt wird nicht automatisch ausgeführt. Er läuft erst, wenn du unten
                klickst und danach die Freigabe-Karte bestätigst.
              </div>
              {onExecute ? (
                <div className="row" style={{ marginTop: 8 }}>
                  <button type="button" className="btn primary" onClick={() => onExecute(result.improved)}>
                    Verbesserten Prompt ausführen (mit Freigabe)
                  </button>
                </div>
              ) : (
                <div className="hint" style={{ marginTop: 8 }}>
                  Ausführen ist hier nicht angebunden – kopiere den verbesserten Prompt ins Chat-Feld, wenn du ihn nutzen willst.
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
