// 0.85: „Hey Jarvis“ einmessen – 5 s Raumgeräusch + 3× „Hey Jarvis“, dann passende Empfindlichkeit vorschlagen.
// Gemessen wird mit demselben Mikrofon-Weg wie im Alltag; nichts wird gespeichert, nur die Zahl am Ende.
import { useState } from 'react';
import { computeCalibration, type CalibResult } from '../../shared/wakeCalib';

type Step = 'idle' | 'noise' | 1 | 2 | 3 | 'done';

export function WakeCalib({ onApply }: { onApply: (sensitivity: number) => void }) {
  const [step, setStep] = useState<Step>('idle');
  const [res, setRes] = useState<CalibResult | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [applied, setApplied] = useState(false);

  async function measure(ms: number): Promise<number | null> {
    const r = await window.jarvis.wakeMeasure(ms);
    if (!r.ok) throw new Error(r.error ?? 'Messung nicht möglich.');
    return r.value ?? null;
  }
  async function run() {
    setErr(null);
    setRes(null);
    setApplied(false);
    try {
      setStep('noise');
      const noise = await measure(5000);
      const own: (number | null)[] = [];
      for (const i of [1, 2, 3] as const) {
        setStep(i);
        await new Promise((r) => setTimeout(r, 700));
        own.push(await measure(3000));
      }
      setRes(computeCalibration(noise, own));
      setStep('done');
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setStep('idle');
    }
  }

  return (
    <div className="wake-calib" style={{ marginTop: 8 }}>
      {step === 'idle' && (
        <button className="btn small" type="button" onClick={() => void run()}>
          🎯 „Hey Jarvis“ einmessen (ca. 20 Sekunden)
        </button>
      )}
      {step === 'noise' && <p className="hint ok-text">🔇 Bitte 5 Sekunden still sein – Fernseher oder Musik dürfen so laufen wie sonst …</p>}
      {typeof step === 'number' && <p className="hint ok-text">🗣 Sag jetzt deutlich: „Hey Jarvis“ (englisch: „Hey DSCHAA-wis“) – {step} von 3</p>}
      {err && <p className="hint warn">{err}</p>}
      {step === 'done' && res && (
        <>
          <p className={'hint ' + (res.ok ? 'ok-text' : 'warn')}>{res.text}</p>
          {res.warn && <p className="hint warn">{res.warn}</p>}
          <div className="row">
            {res.ok && !applied && (
              <button
                className="btn small primary"
                type="button"
                onClick={() => {
                  onApply(res.sensitivity);
                  setApplied(true);
                }}
              >
                Übernehmen
              </button>
            )}
            {applied && <span className="ok-text">✔ Übernommen</span>}
            <button className="btn small" type="button" onClick={() => void run()}>
              Noch einmal messen
            </button>
          </div>
        </>
      )}
    </div>
  );
}
