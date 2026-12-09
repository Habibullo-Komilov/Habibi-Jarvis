// 1.3.0 (Phase 8, Gruppe D): Video-Werkbank 5.0 – Effekte, Story-Animation,
// Hook-Varianten, Kamera-Bewegungen, Shorts-Helfer, Storyboard und SFX.
// Alles zeigt nur Pläne. Gerendert wird ausschließlich über den
// Freigabe-Callback (onRequestRender) und nur nach gesetztem Häkchen.
import { useMemo, useState } from 'react';
import {
  applyCameraMove,
  buildStoryboard,
  cameraMoves,
  freezePlan,
  hookVariants,
  pickHookVariant,
  sfxCatalog,
  sfxFilter,
  shortPlan,
  speedRampPlan,
  storyRenderPlan,
  storyToScenes,
  storyboardApproval,
  suggestShortMoment,
  type EnergySegment,
  type HookPickResult,
  type HookVariantsResult,
  type SpeedRampSegmentInput,
} from '../../shared/videoWorkbench5';

export interface Video5RenderRequest {
  kind: 'speed-ramp' | 'freeze' | 'story' | 'short' | 'storyboard';
  plan: unknown;
  approved: true;
  /** Roh-Parameter – der Hauptprozess baut den Plan daraus neu (keine fremden Filter). */
  raw: Record<string, unknown>;
}

export interface VideoWorkbench5SectionProps {
  /** Wird nur nach Alexs Freigabe-Häkchen aufgerufen – nie automatisch. */
  onRequestRender?: (request: Video5RenderRequest) => void;
  onDone?: (msg: string) => void;
}

function ApprovalRow({
  label,
  approved,
  onToggle,
  onRender,
}: {
  label: string;
  approved: boolean;
  onToggle: (v: boolean) => void;
  onRender: () => void;
}) {
  return (
    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 }}>
      <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
        <input type="checkbox" checked={approved} onChange={(e) => onToggle(e.target.checked)} />
        {label}
      </label>
      <button type="button" disabled={!approved} onClick={onRender}>
        Rendern (nach Freigabe)
      </button>
      {!approved && <span>Erst freigeben, dann rendern – Kosten: 0 € (lokal).</span>}
    </div>
  );
}

/** Echte SFX-Vorschau: Der Ton wird live im Browser synthetisiert (WebAudio), keine Datei, kein fremder Sound. */
function playSfxPreview(id: string): string | null {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const t = ctx.currentTime;
    const tone = (freq: number, start: number, dur: number, vol: number, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      g.gain.setValueAtTime(vol, t + start);
      g.gain.exponentialRampToValueAtTime(0.001, t + start + dur);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + start);
      osc.stop(t + start + dur);
      return osc;
    };
    const noise = (start: number, dur: number, vol: number, filterType: BiquadFilterType, freq: number) => {
      const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.value = freq;
      const g = ctx.createGain();
      g.gain.setValueAtTime(vol, t + start);
      g.gain.exponentialRampToValueAtTime(0.001, t + start + dur);
      src.connect(filter).connect(g).connect(ctx.destination);
      src.start(t + start);
    };
    switch (id) {
      case 'klick':
        tone(1800, 0, 0.07, 0.4, 'square');
        break;
      case 'pling':
        tone(1318, 0, 0.8, 0.3);
        break;
      case 'whoosh':
        noise(0, 0.6, 0.35, 'bandpass', 1200);
        break;
      case 'herzschlag':
        tone(55, 0, 0.18, 0.8);
        tone(55, 0.28, 0.15, 0.6);
        tone(55, 1.0, 0.18, 0.8);
        tone(55, 1.28, 0.15, 0.6);
        break;
      case 'regen':
        noise(0, 2.5, 0.15, 'lowpass', 1200);
        break;
      case 'vogel': {
        const osc = tone(2400, 0, 0.5, 0.15);
        osc.frequency.exponentialRampToValueAtTime(3100, t + 0.15);
        osc.frequency.exponentialRampToValueAtTime(2200, t + 0.35);
        break;
      }
      default:
        return 'Unbekannter Effekt.';
    }
    return null;
  } catch {
    return 'Vorschau geht in diesem Browser nicht – der Effekt wird beim Rendern trotzdem per FFmpeg erzeugt.';
  }
}

export function VideoWorkbench5Section({ onRequestRender, onDone }: VideoWorkbench5SectionProps) {
  const [error, setError] = useState('');
  const [approved, setApproved] = useState<Record<string, boolean>>({});
  const toggle = (key: string) => (v: boolean) => setApproved((a) => ({ ...a, [key]: v }));
  const [inputPath, setInputPath] = useState('');
  const requestRender = (kind: Video5RenderRequest['kind'], plan: unknown, raw: Record<string, unknown> = {}) => {
    if (!approved[kind]) return setError('Bitte erst die Freigabe für diesen Plan setzen.');
    setError('');
    onRequestRender?.({ kind, plan, approved: true, raw: { ...raw, inputPath } });
    onDone?.(`Render freigegeben (${kind}) – Jarvis rendert lokal für 0 €.`);
  };

  // --- Effekte: Speed-Ramp + Freeze ---------------------------------------
  const [rampSegments, setRampSegments] = useState<SpeedRampSegmentInput[]>([{ start: 0, end: 6, from: 1, to: 2 }]);
  const rampPlan = useMemo(() => {
    try {
      return speedRampPlan(rampSegments);
    } catch {
      return null;
    }
  }, [rampSegments]);
  const [freezeAt, setFreezeAt] = useState(5);
  const [freezeDur, setFreezeDur] = useState(2);
  const freeze = useMemo(() => {
    try {
      return freezePlan(freezeAt, freezeDur);
    } catch {
      return null;
    }
  }, [freezeAt, freezeDur]);

  const updateSegment = (i: number, patch: Partial<SpeedRampSegmentInput>) =>
    setRampSegments((list) => list.map((s, k) => (k === i ? { ...s, ...patch } : s)));

  // --- Story-Animation + Storyboard ----------------------------------------
  const [story, setStory] = useState('Ein junger Mann baut seinen eigenen Jarvis. Jeden Tag lernt der Jarvis etwas Neues. Am Ende hilft er Menschen in der Pflege.');
  const scenes = useMemo(() => storyToScenes(story), [story]);
  const board = useMemo(() => buildStoryboard(scenes), [scenes]);
  const boardCard = useMemo(() => {
    try {
      return storyboardApproval(board);
    } catch {
      return null;
    }
  }, [board]);
  const storyPlan = useMemo(() => {
    try {
      return storyRenderPlan(scenes);
    } catch {
      return null;
    }
  }, [scenes]);

  // --- Hook-Varianten --------------------------------------------------------
  const [topic, setTopic] = useState('Jarvis liest Texte vor');
  const [baseScript, setBaseScript] = useState('Jarvis liest jetzt jeden Text laut vor und macht daraus Lernkarten.');
  const [hooks, setHooks] = useState<HookVariantsResult | null>(null);
  const [pick, setPick] = useState<HookPickResult | null>(null);

  // --- Kamera-Bewegungen ------------------------------------------------------
  const moves = useMemo(() => cameraMoves(), []);
  const [prompt, setPrompt] = useState('faceless scene, no people, no face, calm warm light, vertical 9:16');
  const [moveId, setMoveId] = useState('push-in');
  const promptWithMove = useMemo(() => {
    try {
      return applyCameraMove(prompt, moveId);
    } catch {
      return prompt;
    }
  }, [prompt, moveId]);

  // --- Shorts-Helfer ------------------------------------------------------------
  const [energySegments, setEnergySegments] = useState<EnergySegment[]>([
    { start: 0, end: 15, energy: 3, label: 'Intro' },
    { start: 15, end: 35, energy: 9, label: 'Höhepunkt' },
    { start: 35, end: 50, energy: 5, label: 'Erklärung' },
    { start: 50, end: 60, energy: 4, label: 'Ende' },
  ]);
  const [targetSeconds, setTargetSeconds] = useState(30);
  const moment = useMemo(() => {
    try {
      return suggestShortMoment(energySegments, targetSeconds);
    } catch {
      return null;
    }
  }, [energySegments, targetSeconds]);
  const sPlan = useMemo(() => {
    try {
      return moment ? shortPlan(moment) : null;
    } catch {
      return null;
    }
  }, [moment]);

  const slider = (label: string, value: number, min: number, max: number, step: number, onChange: (v: number) => void) => (
    <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      {label}: <strong>{value}</strong>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );

  return (
    <section>
      <h3>Video-Werkbank 5.0 – Effekte, Story, Hooks, Shorts</h3>
      <p>Alles hier sind Pläne. Gerendert wird nur nach deiner Freigabe – Kosten immer 0 € (lokal).</p>
      {error && <p role="alert">{error}</p>}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        Ausgangs-Video (nur für Speed-Ramp, Freeze, Short nötig):
        <input
          value={inputPath}
          onChange={(e) => setInputPath(e.target.value)}
          placeholder="C:\Users\User\Videos\mein-video.mp4"
          style={{ flex: 1, minWidth: 260 }}
        />
      </label>

      <h4>Speed-Ramp (Tempo-Verlauf)</h4>
      {rampSegments.map((s, i) => (
        <div key={i} style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          {slider(`Segment ${i + 1} Start (s)`, s.start, 0, 60, 0.5, (v) => updateSegment(i, { start: v }))}
          {slider('Ende (s)', s.end, 0, 60, 0.5, (v) => updateSegment(i, { end: v }))}
          {slider('Tempo von', s.from, 0.25, 4, 0.25, (v) => updateSegment(i, { from: v }))}
          {slider('Tempo bis', s.to, 0.25, 4, 0.25, (v) => updateSegment(i, { to: v }))}
          <button type="button" onClick={() => setRampSegments((l) => l.filter((_, k) => k !== i))} disabled={rampSegments.length <= 1}>
            Segment entfernen
          </button>
        </div>
      ))}
      <button type="button" onClick={() => setRampSegments((l) => [...l, { start: l[l.length - 1]?.end ?? 0, end: (l[l.length - 1]?.end ?? 0) + 5, from: 1, to: 1 }])}>
        Segment hinzufügen
      </button>
      {rampPlan ? (
        <>
          <p>{rampPlan.summary}</p>
          <p>{rampPlan.honestNote}</p>
          <details>
            <summary>FFmpeg-Filter ansehen</summary>
            <code style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{rampPlan.filterComplex}</code>
          </details>
          <ApprovalRow label="Speed-Ramp-Plan freigeben" approved={!!approved['speed-ramp']} onToggle={toggle('speed-ramp')} onRender={() => requestRender('speed-ramp', rampPlan, { segments: rampSegments })} />
        </>
      ) : (
        <p>Bitte gültige Segmente eingeben (Ende nach Start, Tempo über 0).</p>
      )}

      <h4>Freeze (Standbild)</h4>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
        {slider('Zeitpunkt (s)', freezeAt, 0, 60, 0.5, setFreezeAt)}
        {slider('Dauer (s)', freezeDur, 0.5, 10, 0.5, setFreezeDur)}
      </div>
      {freeze && (
        <>
          <p>{freeze.summary}</p>
          <p>{freeze.honestNote}</p>
          <ApprovalRow label="Freeze-Plan freigeben" approved={!!approved['freeze']} onToggle={toggle('freeze')} onRender={() => requestRender('freeze', freeze, { atSeconds: freezeAt, durationSeconds: freezeDur })} />
        </>
      )}

      <h4>Story-Animation</h4>
      <textarea value={story} onChange={(e) => setStory(e.target.value)} rows={4} style={{ width: '100%' }} placeholder="Deine Geschichte – jeder Satz wird eine Szene." />
      {scenes.length > 0 ? (
        <ol>
          {scenes.map((s) => (
            <li key={s.id}>
              <strong>{s.startSec}–{s.endSec} s:</strong> {s.text}
              <br />
              <em>{s.imageDescription}</em>
            </li>
          ))}
        </ol>
      ) : (
        <p>Noch keine Geschichte – schreibe mindestens einen Satz.</p>
      )}
      {storyPlan && (
        <>
          <p>{storyPlan.summary}</p>
          <p>{storyPlan.honestNote}</p>
          <ul>
            {storyPlan.approvalPoints.map((p) => (
              <li key={p.id}>
                <strong>{p.label}:</strong> {p.description}
              </li>
            ))}
          </ul>
          <ApprovalRow label="Story-Plan freigeben" approved={!!approved['story']} onToggle={toggle('story')} onRender={() => requestRender('story', storyPlan, { story })} />
        </>
      )}

      <h4>Hook-Varianten (nur eine wird gepostet)</h4>
      <label>
        Thema: <input value={topic} onChange={(e) => setTopic(e.target.value)} />
      </label>
      <textarea value={baseScript} onChange={(e) => setBaseScript(e.target.value)} rows={2} style={{ width: '100%' }} placeholder="Basis-Skript (optional, für echte Zahlen/Fakten)" />
      <button
        type="button"
        onClick={() => {
          try {
            setHooks(hookVariants(topic, baseScript));
            setPick(null);
            setError('');
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Hook-Varianten fehlgeschlagen.');
          }
        }}
      >
        3 Hook-Varianten erzeugen
      </button>
      {hooks && (
        <>
          <p>{hooks.note}</p>
          {hooks.variants.map((v) => (
            <label key={v.id} style={{ display: 'block' }}>
              <input
                type="radio"
                name="hook"
                checked={pick?.selected.id === v.id}
                onChange={() => setPick(pickHookVariant(hooks.variants, v.id))}
              />{' '}
              <strong>{v.label}:</strong> {v.text}
            </label>
          ))}
          {pick && (
            <p>
              {pick.note} Verworfen: {pick.discarded.map((d) => d.label).join(', ')}.
            </p>
          )}
        </>
      )}

      <h4>Kamera-Bewegungen</h4>
      <label>
        Bild-Prompt: <input value={prompt} onChange={(e) => setPrompt(e.target.value)} style={{ width: '60%' }} />
      </label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        {moves.map((m) => (
          <button key={m.id} type="button" onClick={() => setMoveId(m.id)} aria-pressed={moveId === m.id} title={`${m.descriptionDe} Gut für: ${m.bestForDe}`}>
            {m.nameDe}
          </button>
        ))}
      </div>
      <p>
        Fertiger Prompt: <code>{promptWithMove}</code>
      </p>

      <h4>Shorts-Helfer (stärkste Stelle finden)</h4>
      {energySegments.map((s, i) => (
        <div key={i} style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
          <span>
            {s.label} ({s.start}–{s.end} s)
          </span>
          {slider('Energie', s.energy, 0, 10, 1, (v) => setEnergySegments((l) => l.map((x, k) => (k === i ? { ...x, energy: v } : x))))}
        </div>
      ))}
      {slider('Ziel-Länge (s)', targetSeconds, 10, 60, 5, setTargetSeconds)}
      {moment && sPlan ? (
        <>
          <p>
            {moment.note}: {moment.start}–{moment.end} s ({moment.seconds} s), Energie-Wert {moment.energyScore}, Teile: {moment.labels.join(', ')}.
          </p>
          <ol>
            {sPlan.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <ApprovalRow label="Short-Plan freigeben" approved={!!approved['short']} onToggle={toggle('short')} onRender={() => requestRender('short', sPlan, { segments: energySegments, targetSeconds: 30 })} />
        </>
      ) : (
        <p>Keine Segmente – der Helfer braucht Energie-Werte.</p>
      )}

      <h4>Storyboard</h4>
      {board.rows.length > 0 ? (
        <table>
          <thead>
            <tr>
              <th>Szene</th>
              <th>Bildbeschreibung</th>
              <th>Text</th>
              <th>Dauer</th>
              <th>Kamera</th>
            </tr>
          </thead>
          <tbody>
            {board.rows.map((r) => (
              <tr key={r.sceneId}>
                <td>{r.index + 1}</td>
                <td>{r.imageDescription}</td>
                <td>{r.text}</td>
                <td>
                  {r.startSec}–{r.endSec} s
                </td>
                <td>{r.cameraNameDe}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>Das Storyboard entsteht aus der Geschichte oben.</p>
      )}
      {boardCard && (
        <div style={{ border: '1px solid currentColor', padding: 12, marginTop: 8 }}>
          <strong>{boardCard.title}</strong>
          <p>{boardCard.beforeLabel}</p>
          <p>{boardCard.afterLabel}</p>
          <ul>
            {boardCard.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <ApprovalRow
            label="Storyboard freigeben"
            approved={!!approved['storyboard']}
            onToggle={toggle('storyboard')}
            onRender={() => requestRender('storyboard', { board, card: boardCard }, { story })}
          />
        </div>
      )}

      <h4>SFX (selbst erzeugt, frei verwendbar)</h4>
      <ul>
        {sfxCatalog().map((s) => (
          <li key={s.id}>
            <strong>{s.nameDe}</strong> – {s.descriptionDe} ({s.durationSeconds} s)
            <br />
            <em>{s.generation}</em> Lizenz: {s.license}.
            <br />
            <button
              type="button"
              onClick={() => {
                const err = playSfxPreview(s.id);
                if (err) setError(err);
              }}
            >
              Vorschau hören
            </button>{' '}
            <code>{sfxFilter(s.id)}</code>
          </li>
        ))}
      </ul>
    </section>
  );
}
