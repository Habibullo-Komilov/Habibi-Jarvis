// 0.37: Assistent „Mikrofon einrichten“ – 8 Sätze vorlesen, Jarvis misst Pegel und Erkennung,
// probiert die Mikrofone und Einstellungen abwechselnd durch und speichert die beste.
// Die Aufnahmen bleiben nur im Arbeitsspeicher und sind danach weg (nur die Erkennung geht wie sonst an Groq).
import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../../shared/types';
import { bestSimilarity, MIC_SENTENCES, pickBest, UNDERSTOOD, type MicConfig, type MicTrial } from '../../shared/micSetup';
import { micLevelHint, suggestGain } from '../../shared/dictationMode';
import { Recorder } from '../lib/recorder';

interface Props {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => Promise<void>;
  onClose: () => void;
}

type Phase = 'intro' | 'running' | 'done' | 'error';

export function MicSetup({ settings, onChange, onClose }: Props) {
  const [phase, setPhase] = useState<Phase>('intro');
  const [idx, setIdx] = useState(0);
  const [live, setLive] = useState(false);
  const [trials, setTrials] = useState<MicTrial[]>([]);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  // 0.95: Pegel-Test (live) + Verstärkung je Gerät
  const [levelRms, setLevelRms] = useState<number | null>(null);
  const [gain, setGain] = useState(settings.micGainByDevice[settings.micDeviceId] ?? 1);
  const levelStop = useRef<(() => void) | null>(null);
  async function testLevel() {
    levelStop.current?.();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { ...(settings.micDeviceId ? { deviceId: { exact: settings.micDeviceId } } : {}), echoCancellation: true, noiseSuppression: settings.micNoiseSuppression, autoGainControl: false } as MediaTrackConstraints, video: false });
      const ctx = new AudioContext();
      const src = ctx.createMediaStreamSource(stream);
      const an = ctx.createAnalyser();
      an.fftSize = 2048;
      src.connect(an);
      const buf = new Float32Array(an.fftSize);
      let sum = 0;
      let n = 0;
      const iv = setInterval(() => {
        an.getFloatTimeDomainData(buf);
        let sq = 0;
        for (const v of buf) sq += v * v;
        const rms = Math.sqrt(sq / buf.length);
        if (rms > 0.004) { sum += rms; n++; }
        setLevelRms(n ? sum / n : rms);
      }, 150);
      levelStop.current = () => { clearInterval(iv); stream.getTracks().forEach((t) => t.stop()); void ctx.close().catch(() => undefined); };
      setTimeout(() => levelStop.current?.(), 8000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }
  useEffect(() => () => levelStop.current?.(), []);
  const stop = useRef(false);
  useEffect(
    () => () => {
      stop.current = true;
    },
    []
  );

  async function run() {
    setPhase('running');
    setTrials([]);
    try {
      // Vorhandene Mikrofone (ohne „default“/„communications“-Doppel) × Einstellungen
      const devs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
      const mics = devs.length ? devs.slice(0, 2) : [{ deviceId: '', label: 'Standard' } as MediaDeviceInfo];
      const configs: MicConfig[] = [];
      for (const d of mics) {
        configs.push({ deviceId: d.deviceId, label: d.label || 'Mikrofon', noiseSuppression: true, voiceIsolation: true });
        configs.push({ deviceId: d.deviceId, label: d.label || 'Mikrofon', noiseSuppression: true, voiceIsolation: false });
      }
      const done: MicTrial[] = [];
      for (let i = 0; i < MIC_SENTENCES.length && !stop.current; i++) {
        setIdx(i);
        const c = i % configs.length;
        const rec = new Recorder(() => void rec.stop().then((w) => finish(w)));
        rec.override = configs[c];
        let finish: (w: ArrayBuffer | null) => void = () => undefined;
        const wav = await new Promise<ArrayBuffer | null>((resolve) => {
          finish = resolve;
          void rec.start({ silenceMs: 1300, maxMs: 9000, noSpeechMs: 9000, onNoSpeech: () => void rec.stop().then(resolve) }).then(() => setLive(true));
        });
        setLive(false);
        const info = rec.lastInfo;
        let heard = '';
        if (wav) {
          const r = await window.jarvis.transcribe(wav, settings.speechLang, {});
          heard = r.ok && r.value ? r.value.text : '';
        }
        const score = bestSimilarity(MIC_SENTENCES[i], heard);
        const t: MicTrial = { config: c, expected: MIC_SENTENCES[i], heard, score, peak: info?.peak ?? 0 };
        done.push(t);
        setTrials([...done]);
        window.jarvis.sttLog({
          device: configs[c].label,
          durationMs: info?.durationMs ?? 0,
          prerollMs: 0,
          rms: info?.rms ?? 0,
          peak: info?.peak ?? 0,
          engine: `Einrichtung ${i + 1}/8 · Isolation ${configs[c].voiceIsolation ? 'an' : 'aus'}`,
          text: heard,
          result: `Ähnlichkeit ${Math.round(score * 100)} % (${score >= UNDERSTOOD ? 'verstanden' : 'nicht verstanden'})`
        });
      }
      if (stop.current) return;
      const { best, perConfig } = pickBest(done, configs.length);
      const ok = done.filter((t) => t.score >= UNDERSTOOD).length;
      const cfg = configs[best];
      const text = `${ok} von ${MIC_SENTENCES.length} verstanden`;
      // 0.37.1: erst ab 6 von 8 als „eingestellt“ melden und speichern
      if (ok < 6) {
        window.jarvis.uiLog(`Mikrofon-Einrichtung: nur ${ok} von 8 – nicht gespeichert`);
        setResult(`${text} – noch nicht gut. Nochmal versuchen?`);
        setPhase('done');
        return;
      }
      await onChange({ micDeviceId: cfg.deviceId, micNoiseSuppression: cfg.noiseSuppression, micVoiceIsolation: cfg.voiceIsolation, micSetupResult: text });
      Recorder.choice = { deviceId: cfg.deviceId, noiseSuppression: cfg.noiseSuppression, voiceIsolation: cfg.voiceIsolation };
      window.jarvis.uiLog(`Mikrofon eingerichtet: ${ok} von 8 · Einstellung ${best + 1} (${perConfig.map((p) => `${p.ok}/${p.n}`).join(', ')})`);
      const quiet = done.filter((t) => t.peak > 0 && t.peak < 0.05).length;
      setResult(`${text} – eingestellt.${quiet >= 3 ? ' Du warst oft sehr leise – sprich etwas näher am Laptop.' : ''}`);
      setPhase('done');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPhase('error');
    }
  }

  return (
    <div className="mic-setup-back" role="dialog" aria-label="Mikrofon einrichten">
      <div className="mic-setup">
        <div className="mic-setup-head">
          <b>Mikrofon einrichten</b>
          <button className="btn small ghost" onClick={onClose} aria-label="Schließen">
            ✕
          </button>
        </div>
        {phase === 'intro' && (
          <>
            <p>Lies gleich 8 kurze Sätze vor, ganz normal wie mit Jarvis. Jarvis probiert dabei die Mikrofon-Einstellungen durch und nimmt die beste. Dauer etwa 2 Minuten.</p>
            <p className="muted">Bitte Fernseher, Musik und Videos kurz leiser machen. Die Aufnahmen werden nicht gespeichert.</p>
            <div className="mic-setup-level">
              <b>Pegel-Test:</b> Sprich einen Satz und schau auf den Pegel.
              <div style={{ margin: '8px 0' }}>
                <button className="btn small" onClick={() => void testLevel()}>🎙 Pegel testen (8 Sekunden)</button>
              </div>
              {levelRms !== null && (
                <>
                  <div style={{ height: 12, background: '#123', borderRadius: 6, overflow: 'hidden' }}>
                    <div style={{ height: '100%', width: `${Math.min(100, levelRms * 800)}%`, background: levelRms < 0.02 ? '#e8a33d' : '#2ed3f0' }} />
                  </div>
                  <p>{micLevelHint(levelRms)} (Ø-Pegel {levelRms.toFixed(3)})</p>
                  <label className="row">
                    <span style={{ minWidth: 150 }}>Verstärkung</span>
                    <input type="range" min={1} max={4} step={0.1} value={gain} onChange={(e) => setGain(Number(e.target.value))} />
                    <span>{gain.toFixed(1).replace('.', ',')}× (Vorschlag: {suggestGain(levelRms).toFixed(1).replace('.', ',')}×)</span>
                  </label>
                  <button className="btn small" onClick={() => void onChange({ micGainByDevice: { ...settings.micGainByDevice, [settings.micDeviceId]: gain } }).then(() => setResult('Verstärkung gespeichert.'))}>
                    Verstärkung speichern
                  </button>
                  {result && <p className="muted">{result}</p>}
                </>
              )}
              <p className="muted">Sprache der Erkennung: {settings.sttAutoLang ? 'automatisch (kann Deutsch als Englisch hören!)' : 'fest Deutsch'} – änderbar in Einstellungen → Stimme.</p>
            </div>
            <button className="btn primary" onClick={() => void run()}>
              Los geht’s
            </button>
          </>
        )}
        {phase === 'running' && (
          <>
            <div className="mic-setup-step">
              Satz {idx + 1} von {MIC_SENTENCES.length}
            </div>
            <div className="mic-setup-sentence">„{MIC_SENTENCES[idx]}“</div>
            <div className={'mic-setup-live' + (live ? ' on' : '')}>{live ? '● Ich höre zu – bitte jetzt vorlesen' : '… einen Moment'}</div>
            <ul className="mic-setup-list">
              {trials.map((t, i) => (
                <li key={i} className={t.score >= UNDERSTOOD ? 'ok' : 'bad'}>
                  {t.score >= UNDERSTOOD ? '✓' : '✗'} {t.heard || '(nichts verstanden)'}
                </li>
              ))}
            </ul>
          </>
        )}
        {phase === 'done' && (
          <>
            <div className="mic-setup-result">{result}</div>
            <ul className="mic-setup-list">
              {trials.map((t, i) => (
                <li key={i} className={t.score >= UNDERSTOOD ? 'ok' : 'bad'}>
                  {t.score >= UNDERSTOOD ? '✓' : '✗'} {t.heard || '(nichts verstanden)'}
                </li>
              ))}
            </ul>
            <button className="btn primary" onClick={onClose}>
              Fertig
            </button>
          </>
        )}
        {phase === 'error' && (
          <>
            <p>Das Mikrofon ließ sich nicht öffnen: {error}</p>
            <button className="btn" onClick={onClose}>
              Schließen
            </button>
          </>
        )}
      </div>
    </div>
  );
}
