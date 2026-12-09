// 0.81: Fenster für Standort-Verlauf (E) und Gebärden lernen (F).
import { useState } from 'react';
import { LOC_PRIVACY, type LocEntry } from '../../shared/locHistory';
import { SIGN_SOURCES, SIGN_WORDS, signUrl } from '../../shared/signLearn';
import { SignPracticePanel } from './SignPracticePanel';

const fmt = (t: number) => new Date(t).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function LocPanel({ title, entries, onShow, onForget, onClose }: { title: string; entries: LocEntry[]; onShow: (e: LocEntry) => void; onForget: () => void; onClose: () => void }) {
  const [arm, setArm] = useState(false);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Standort-Verlauf">
      <div className="modal transfer-panel loc-panel">
        <div className="modal-head">
          <strong>📍 Standort-Verlauf – {title}</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {!entries.length && <p className="muted">Für diesen Zeitraum ist nichts gespeichert.</p>}
          <ul className="ui-list">
            {entries
              .slice()
              .reverse()
              .map((e) => (
                <li key={e.at}>
                  <span>
                    {fmt(e.at)} {e.label ? <b>· {e.label}</b> : null} <small className="muted">(± {e.acc} m)</small>
                  </span>
                  <button className="btn small" type="button" onClick={() => onShow(e)}>
                    Auf der Karte
                  </button>
                </li>
              ))}
          </ul>
          <p className="hint">{LOC_PRIVACY} Automatisch merken: ⚙ Einstellungen → Allgemein.</p>
          <button className="btn small" type="button" onClick={() => (arm ? (setArm(false), onForget()) : setArm(true))}>
            {arm ? 'Wirklich alles löschen?' : 'Ganzen Verlauf löschen'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SignPanel({ onClose, onUseText }: { onClose: () => void; onUseText?: (t: string) => void }) {
  const open = (u: string | null) => u && void window.jarvis.safeOpen(u);
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Gebärden lernen">
      <div className="modal transfer-panel sign-panel">
        <div className="modal-head">
          <strong>🤟 Gebärden lernen (DGS)</strong>
          <button className="btn small" type="button" onClick={onClose}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          <p className="muted">Wichtige Wörter für Pflege und Alltag. Ein Klick öffnet die Videos im freien Wörterbuch SignDict.</p>
          <div className="learn-chips">
            {SIGN_WORDS.map((w) => (
              <button key={w.word} type="button" title={w.hint} onClick={() => open(signUrl(w.word))}>
                {w.word}
              </button>
            ))}
          </div>
          <p className="hint">
            Per Stimme: „Wie gebärdet man Danke?“. Gebärden lernt man am besten mit gehörlosen Menschen oder in einem Kurs – die Videos sind zum Üben.
            <br />
            Quellen (geprüft 05.12.2026):{' '}
            {SIGN_SOURCES.map((s, i) => (
              <span key={s.url}>
                {i > 0 && ' · '}
                <button className="link" type="button" onClick={() => open(s.url)}>
                  {s.title}
                </button>
              </span>
            ))}
          </p>
          <SignPracticePanel onUseText={onUseText} />
        </div>
      </div>
    </div>
  );
}
