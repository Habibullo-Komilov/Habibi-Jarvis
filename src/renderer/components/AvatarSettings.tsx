// 0.99 (Phase 4, Punkt 12): Auswahl der Avatar-Figur für die Einstellungen.
// Koordinator mountet: <AvatarSettings settings={settings} onChange={onChange} />
// Settings-Felder: avatarEnabled (Standard true), avatarFigure ('mann'|'frau'|'maedchen'|'katze'|'aus', Standard 'mann').
import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../../shared/types';
import { AVATAR_FIGURES, AVATAR_GESTURES, avatarShowGesture, avatarStart, avatarTick, GESTURE_MS, type AvatarFigureId, type AvatarGesture, type AvatarState } from '../../shared/avatar';
import { AvatarFigure } from './AvatarFigure';

interface Props {
  settings: Settings & { avatarEnabled?: boolean; avatarFigure?: AvatarFigureId };
  onChange: (patch: Partial<Settings> & { avatarEnabled?: boolean; avatarFigure?: AvatarFigureId }) => Promise<void>;
}

export function AvatarSettings({ settings, onChange }: Props) {
  const enabled = settings.avatarEnabled !== false;
  const figure: AvatarFigureId = settings.avatarFigure ?? 'mann';
  const [test, setTest] = useState<AvatarState>(avatarStart());
  const [speaking, setSpeaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const previewFigure: AvatarFigureId = figure === 'aus' ? 'mann' : figure;

  const tryGesture = (g: AvatarGesture) => {
    if (timer.current) clearTimeout(timer.current);
    setTest((st) => avatarShowGesture(st, g));
    if (GESTURE_MS[g] > 0) {
      timer.current = setTimeout(() => setTest((st) => avatarTick(st)), GESTURE_MS[g] + 50);
    }
  };

  return (
    <div>
      <label className="field-label">Begleiter-Figur im HUD</label>
      <p className="muted">
        Eine freundliche Hologramm-Figur unten im HUD. Sie atmet, blinzelt, bewegt den Mund beim Sprechen und zeigt bei Anleitungen passende
        Gesten (z. B. Telefon bei „112 anrufen“, Herz bei der Herzdruckmassage). Es ist eine Animation, kein echtes Video.
      </p>
      <label className="row" style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0' }}>
        <input type="checkbox" checked={enabled} onChange={(e) => void onChange({ avatarEnabled: e.target.checked })} />
        Figur anzeigen
      </label>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {AVATAR_FIGURES.map((f) => (
            <label key={f.id} className="row" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                type="radio"
                name="avatarFigure"
                checked={figure === f.id}
                disabled={!enabled}
                onChange={() => void onChange({ avatarFigure: f.id, avatarEnabled: true })}
              />
              <span>
                <b>{f.name}</b> <span className="muted">– {f.beschreibung}</span>
              </span>
            </label>
          ))}
          <label className="row" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="radio" name="avatarFigure" checked={figure === 'aus'} onChange={() => void onChange({ avatarFigure: 'aus' })} />
            <span>
              <b>Aus</b> <span className="muted">– keine Figur</span>
            </span>
          </label>
        </div>
        <div style={{ border: '1px solid rgba(41,211,255,.35)', borderRadius: 12, padding: 10, background: 'rgba(5,18,28,.6)' }}>
          <AvatarFigure figure={previewFigure} speaking={speaking} gesture={test.gesture} stepNumber={test.gesture === 'schritt' ? 3 : undefined} size={130} />
          <div className="muted" style={{ textAlign: 'center', marginTop: 4 }}>Vorschau</div>
        </div>
      </div>
      <label className="field-label" style={{ marginTop: 12 }}>Gesten ausprobieren</label>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {AVATAR_GESTURES.map((g) => (
          <button key={g.id} className="btn small" type="button" onClick={() => tryGesture(g.id)}>
            {g.name}
          </button>
        ))}
        <button className={'btn small' + (speaking ? ' primary' : '')} type="button" onClick={() => setSpeaking((s) => !s)}>
          {speaking ? 'Sprechen: an' : 'Sprechen: aus'}
        </button>
      </div>
    </div>
  );
}
