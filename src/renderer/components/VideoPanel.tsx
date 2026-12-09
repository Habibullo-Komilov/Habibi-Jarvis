// 0.67: Fenster „Video bearbeiten“ – Video wählen, Bearbeitung wählen, Start. Original bleibt immer unverändert.
import { useEffect, useState } from 'react';
import { checkRange, fmtTime, parseTime, VIDEO_OPS, type TrimRange, type VideoOp } from '../../shared/videoEdit';
import { VideoWorkbenchSection } from './VideoWorkbenchSection';

type Picked = { id: string; name: string; duration: number; size: number; hasAudio: boolean };
type Done = { output: string; name: string; size: number; seconds: number };

const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);

export function VideoPanel({ initialOp, initialRange, onClose, onDone }: { initialOp: VideoOp | null; initialRange?: TrimRange; onClose: () => void; onDone: (msg: string) => void }) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [video, setVideo] = useState<Picked | null>(null);
  const [op, setOp] = useState<VideoOp>(initialOp ?? 'trim');
  const [from, setFrom] = useState(initialRange ? fmtTime(initialRange.start) : '0:00');
  const [to, setTo] = useState(initialRange ? fmtTime(initialRange.end) : '');
  const [busy, setBusy] = useState<string | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void window.jarvis.videoStatus().then((s) => setAvailable(s.available));
    return window.jarvis.onVideoProgress(setPct);
  }, []);

  const pick = async () => {
    setError(null);
    setDone(null);
    setBusy('Video wird gelesen …');
    const r = await window.jarvis.videoPick();
    setBusy(null);
    if (!r.ok) return setError(r.error ?? 'Das Video lässt sich nicht lesen.');
    if (!r.value) return;
    setVideo(r.value);
    if (!to || !initialRange) setTo(fmtTime(r.value.duration));
  };

  const range: TrimRange | null = (() => {
    const s = parseTime(from);
    const e = parseTime(to);
    return s === null || e === null ? null : { start: s, end: e };
  })();
  const rangeErr = op === 'trim' && video ? (range ? checkRange(range, video.duration) : 'Zeiten bitte wie 0:10 oder 1:30 eingeben.') : null;
  const noAudio = video && !video.hasAudio && (op === 'mp3' || op === 'mute');

  const run = async () => {
    if (!video) return;
    setError(null);
    setDone(null);
    setPct(0);
    setBusy('Jarvis bearbeitet das Video …');
    const r = await window.jarvis.videoRun(video.id, op, op === 'trim' ? range : null);
    setBusy(null);
    setPct(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Das hat nicht geklappt.');
    setDone(r.value);
    const label = VIDEO_OPS.find((x) => x.op === op)?.label ?? 'Bearbeitung';
    onDone(`Fertig: ${label}. Die neue Datei heißt ${r.value.name} (${mb(r.value.size)}) und liegt neben dem Original. Das Original ist unverändert.`);
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Video bearbeiten">
      <div className="modal transfer-panel video-panel">
        <div className="modal-head">
          <strong>🎬 VIDEO BEARBEITEN</strong>
          <button className="btn small" type="button" onClick={onClose} disabled={!!busy && pct !== null}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {available === false && <p className="err">⚠ Das Video-Werkzeug (ffmpeg) ist nicht installiert.</p>}
          <h4>1. Video</h4>
          <button className="btn small" type="button" disabled={!!busy || available === false} onClick={() => void pick()}>
            Video auswählen …
          </button>
          {video && (
            <p>
              <b>{video.name}</b> · {fmtTime(video.duration)} · {mb(video.size)}
              {!video.hasAudio && ' · ohne Ton'}
            </p>
          )}
          <h4>2. Was soll ich machen?</h4>
          <div className="transfer-drives">
            {VIDEO_OPS.map((x) => (
              <label key={x.op} className={x.op === op ? 'active' : ''}>
                <input type="radio" name="video-op" checked={x.op === op} onChange={() => setOp(x.op)} />
                <b>{x.label}</b> – {x.hint}
              </label>
            ))}
          </div>
          {op === 'trim' && (
            <p className="video-range">
              von <input value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Start" size={7} /> bis{' '}
              <input value={to} onChange={(e) => setTo(e.target.value)} aria-label="Ende" size={7} />
              {rangeErr && <span className="err"> {rangeErr}</span>}
            </p>
          )}
          {noAudio && <p className="err">Dieses Video hat keinen Ton.</p>}
          {error && <p className="err">⚠ {error}</p>}
          {busy && <p className="muted">⏳ {busy}</p>}
          {pct !== null && busy && (
            <div className="transfer-progress">
              <i style={{ width: `${pct}%` }} />
              <span>{pct} %</span>
              <button className="btn small" type="button" onClick={() => void window.jarvis.videoCancel()}>
                Abbrechen
              </button>
            </div>
          )}
          <button className="btn primary" type="button" disabled={!video || !!busy || !!rangeErr || !!noAudio} onClick={() => void run()}>
            3. Start (Original bleibt)
          </button>
          {done && (
            <div className="transfer-result">
              <p>
                ✓ {done.name} · {mb(done.size)} · {done.seconds} s
              </p>
              <button className="btn small" type="button" onClick={() => void window.jarvis.videoShow(done.output)}>
                Im Ordner zeigen
              </button>
            </div>
          )}
          <p className="hint">Die neue Datei liegt neben dem Original. Es wird nie etwas überschrieben, gelöscht oder hochgeladen. Alles läuft offline auf deinem Laptop.</p>
          <hr style={{ margin: '18px 0', opacity: 0.3 }} />
          <VideoWorkbenchSection onDone={onDone} />
        </div>
      </div>
    </div>
  );
}
