// 0.38: Notfall-Taktgeber (110/min) mit Ton, großer Anzeige, Zähler, Zeit seit Beginn und Notfall-Protokoll.
// Jarvis ersetzt NIE den Notruf. Ansagetexte sind ein ENTWURF, bis der Inhaber sie freigibt.
import { useEffect, useRef, useState } from 'react';
import { CPR_HEADER, CPR_INTERVAL_MS, CPR_TEXTS, elapsedText } from '../../shared/cpr';

interface Props {
  running: boolean;
  startedAt: number;
  protocol: string[];
  onStop: () => void;
  onNote: (text: string) => void;
  /** jeder Taktschlag (fürs Nachmessen im Protokoll) */
  onBeat?: () => void;
}

export function CprOverlay({ running, startedAt, protocol, onStop, onNote, onBeat }: Props) {
  const beatRef = useRef(onBeat);
  beatRef.current = onBeat;
  const [count, setCount] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [beat, setBeat] = useState(false);
  const ctx = useRef<AudioContext | null>(null);
  useEffect(() => {
    if (!running) return;
    ctx.current = new AudioContext();
    setCount(0);
    const tick = () => {
      setCount((c) => c + 1);
      beatRef.current?.();
      setBeat(true);
      setTimeout(() => setBeat(false), 120);
      // kurzer, deutlicher Klick (kein Sprachtext – der ist Entwurf)
      try {
        const ac = ctx.current!;
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = 880;
        g.gain.setValueAtTime(0.2, ac.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.08);
        o.connect(g).connect(ac.destination);
        o.start();
        o.stop(ac.currentTime + 0.09);
      } catch {
        /* Ton nicht möglich – Anzeige läuft weiter */
      }
    };
    tick();
    const id = setInterval(tick, CPR_INTERVAL_MS);
    const clock = setInterval(() => setNow(Date.now()), 250);
    return () => {
      clearInterval(id);
      clearInterval(clock);
      void ctx.current?.close();
    };
  }, [running]);

  if (!running && !protocol.length) return null;
  return (
    <div className="cpr-back" role="dialog" aria-label="Notfall-Taktgeber">
      <div className="cpr-head">{CPR_HEADER}</div>
      {!CPR_TEXTS.approved && <div className="cpr-draft">ENTWURF – Ansagetexte noch nicht mit der Praxisanleitung geprüft und freigegeben</div>}
      {running && (
        <>
          <div className={'cpr-beat' + (beat ? ' on' : '')}>{count}</div>
          <div className="cpr-meta">
            Takt 110 pro Minute · seit {elapsedText(now - startedAt)}
          </div>
          <div className="cpr-hint">{CPR_TEXTS.hint}</div>
        </>
      )}
      {protocol.length > 0 && (
        <div className="cpr-protocol">
          <b>Notfall-Protokoll (nur auf diesem Laptop, ohne Namen)</b>
          {protocol.slice(-8).map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}
      <div className="cpr-btns">
        <button type="button" tabIndex={-1} className="btn" onClick={(e) => e.detail > 0 && onNote('Ereignis')}>
          Zeit notieren
        </button>
        <button type="button" tabIndex={-1} className="btn danger" onClick={(e) => e.detail > 0 && onStop()}>
          {running ? 'Takt beenden' : 'Schließen'}
        </button>
      </div>
    </div>
  );
}
