// 0.57: Dolmetscher-Fenster – große Schrift, damit das Gegenüber mitlesen kann. Original klein, Übersetzung groß.
import { useState } from 'react';
import { INTERP_LANGS } from '../../shared/interpreter';

export interface InterpItem {
  id: string;
  from: string;
  src: string;
  to: string;
  dst: string;
}

export function InterpreterPanel(p: {
  a: string;
  b: string;
  items: InterpItem[];
  busy: boolean;
  listening: boolean;
  onType: (text: string) => void;
  onRepeat: (item: InterpItem) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const name = (c: string) => INTERP_LANGS[c]?.name ?? c;
  const last = p.items.slice(-5);
  return (
    <div className="interp-panel" role="region" aria-label="Dolmetscher">
      <div className="interp-head">
        <strong>
          🌐 DOLMETSCHER · {name(p.a)} ⇄ {name(p.b)}
        </strong>
        <span className="interp-state">{p.busy ? 'übersetze …' : p.listening ? '🎙 höre zu' : 'bereit'}</span>
        <button className="btn small" type="button" onClick={p.onClose}>
          Beenden
        </button>
      </div>
      <div className="interp-list">
        {last.length === 0 && <p className="interp-hint">Sprecht einfach abwechselnd – ohne „Jarvis“. Jeder Satz wird übersetzt und vorgelesen.</p>}
        {last.map((it) => (
          <div key={it.id} className="interp-item">
            <small dir={INTERP_LANGS[it.from]?.rtl ? 'rtl' : 'ltr'}>
              {name(it.from)}: {it.src}
            </small>
            <div className="interp-dst" dir={INTERP_LANGS[it.to]?.rtl ? 'rtl' : 'ltr'} lang={it.to}>
              {it.dst}
            </div>
            <button className="link" type="button" onClick={() => p.onRepeat(it)} title="Noch einmal vorlesen">
              🔊 wiederholen
            </button>
          </div>
        ))}
      </div>
      <form
        className="interp-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) p.onType(text.trim());
          setText('');
        }}
      >
        <input className="input" value={text} maxLength={500} placeholder={`Tippen statt sprechen (${name(p.a)} oder ${name(p.b)}) …`} onChange={(e) => setText(e.target.value)} />
        <button className="btn small primary" type="submit" disabled={!text.trim() || p.busy}>
          Übersetzen
        </button>
      </form>
    </div>
  );
}
