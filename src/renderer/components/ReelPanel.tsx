// 0.96 (Phase 3B): Video-Werkbank – Vorlagen „Agenten-Reel“, „Sprech-Video“, „Einfaches Reel“.
// Ablauf: Clips wählen → Einstellungen auf der Karte prüfen → Freigabe-Klick → Fortschritt → Ergebnis-Karte.
// Kein automatisches Posten. Ausgabe: Dokumente\Jarvis-Videos. Originale bleiben unverändert.
import { useEffect, useState } from 'react';
import { REEL_DEFAULTS, type ReelSettings, type ReelTemplate } from '../../shared/videoReel';

type Clip = { id: string; name: string; duration: number; size: number; hasAudio: boolean; file?: string };
type Done = { output: string; name: string; size: number; seconds: number; width: number; height: number; duration: number; hasAudio: boolean };

const mb = (b: number) => `${Math.max(1, Math.round(b / 1e6))} MB`;
const sec = (s: number) => `${Math.round(s)} s`;

export function ReelPanel({ initialTemplate, fileHint, onClose, onDone }: { initialTemplate: ReelTemplate; fileHint: string | null; onClose: () => void; onDone: (msg: string) => void }) {
  const [template, setTemplate] = useState<ReelTemplate>(initialTemplate);
  const [clip1, setClip1] = useState<Clip | null>(null);
  const [clip2, setClip2] = useState<Clip | null>(null);
  const [music, setMusic] = useState<Clip | null>(null);
  const [signText, setSignText] = useState('MEIN JARVIS HILFT MIR');
  const [musicPercent, setMusicPercent] = useState(25);
  const [settings, setSettings] = useState<ReelSettings>({ ...REEL_DEFAULTS });
  const [progress, setProgress] = useState<{ pct: number; phase: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Done | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<{ ffmpeg: boolean; outDir: string } | null>(null);

  useEffect(() => {
    void window.jarvis.reelStatus().then(setStatus).catch(() => setStatus({ ffmpeg: false, outDir: '' }));
    const off = window.jarvis.onReelProgress(setProgress);
    if (fileHint) {
      void window.jarvis.reelFind(fileHint).then((r) => {
        if (r.ok && r.value) setClip1(r.value);
      });
    }
    return off;
  }, [fileHint]);

  const pick = async (kind: 'clip1' | 'clip2' | 'music') => {
    setError(null);
    const r = await window.jarvis.reelPick(kind === 'music' ? 'music' : 'clip');
    if (!r.ok) return setError(r.error ?? 'Die Datei lässt sich nicht lesen.');
    if (!r.value) return;
    if (kind === 'clip1') setClip1(r.value);
    else if (kind === 'clip2') setClip2(r.value);
    else setMusic(r.value);
  };

  const canRun = !!clip1 && (template !== 'agenten-reel' || !!clip2) && !busy && status?.ffmpeg;

  const run = async () => {
    if (!clip1) return;
    setBusy(true);
    setError(null);
    setDone(null);
    setProgress({ pct: 0, phase: 'Start' });
    const r = await window.jarvis.reelRun({
      template,
      clip1: clip1.id,
      clip2: clip2?.id,
      signText,
      musicFile: music?.file ?? null,
      musicPercent,
      settings
    });
    setBusy(false);
    setProgress(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Nicht ausgeführt: Das Reel konnte nicht erzeugt werden.');
    setDone(r.value);
    onDone(`Fertig: ${r.value.name} (${mb(r.value.size)}, ${r.value.width}×${r.value.height}). Die Datei liegt in Dokumente, Ordner Jarvis-Videos. Das Original ist unverändert. Gepostet habe ich nichts.`);
  };

  return (
    <div className="panel" role="dialog" aria-label="Video-Werkbank">
      <div className="panel-head">
        <h2>🎬 Video-Werkbank</h2>
        <button onClick={onClose} aria-label="Schließen">✕</button>
      </div>
      {status && !status.ffmpeg && <p className="warn">FFmpeg fehlt – die Werkbank kann noch nicht arbeiten.</p>}
      <div className="row">
        <label>
          Vorlage
          <select value={template} onChange={(e) => setTemplate(e.target.value as ReelTemplate)}>
            <option value="agenten-reel">Agenten-Reel (Gesicht + Bildschirm, Schild, Musik, Loop)</option>
            <option value="sprech-video">Sprech-Video (Wort-Untertitel, Pausen raus, Punch-in)</option>
            <option value="einfach">Einfaches Reel (9:16 + Untertitel)</option>
          </select>
        </label>
      </div>
      <div className="row">
        <button onClick={() => void pick('clip1')}>{template === 'agenten-reel' ? 'Clip 1 wählen (Gesicht)' : 'Video wählen'}</button>
        <span>{clip1 ? `${clip1.name} · ${sec(clip1.duration)} · ${mb(clip1.size)}` : 'noch kein Video'}</span>
      </div>
      {template === 'agenten-reel' && (
        <>
          <div className="row">
            <button onClick={() => void pick('clip2')}>Clip 2 wählen (Bildschirm-Aktion)</button>
            <span>{clip2 ? `${clip2.name} · ${sec(clip2.duration)}` : 'noch kein Clip 2'}</span>
          </div>
          <div className="row">
            <label>
              Schild-Text
              <input value={signText} maxLength={90} onChange={(e) => setSignText(e.target.value)} />
            </label>
          </div>
          <div className="row">
            <button onClick={() => void pick('music')}>Musik wählen (optional, nur deine eigene)</button>
            <span>{music ? music.name : 'ohne Musik'}</span>
          </div>
          <div className="row">
            <label>
              Musik-Lautstärke: {musicPercent} %
              <input type="range" min={0} max={100} value={musicPercent} onChange={(e) => setMusicPercent(Number(e.target.value))} />
            </label>
          </div>
          <p className="hint">Loop-Schnitt: Das Reel endet hart am Anfang der Aktion, damit es nahtlos wieder von vorne läuft. Kein Fade.</p>
        </>
      )}
      {template !== 'agenten-reel' && (
        <>
          <label className="check">
            <input type="checkbox" checked={settings.subtitles} onChange={(e) => setSettings({ ...settings, subtitles: e.target.checked })} /> Untertitel einbrennen
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.wordSubtitles} onChange={(e) => setSettings({ ...settings, wordSubtitles: e.target.checked })} /> Wort-für-Wort-Untertitel (gesprochenes Wort leuchtet)
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.cutSilence} onChange={(e) => setSettings({ ...settings, cutSilence: e.target.checked })} /> Pausen schneiden
          </label>
          <label className="check">
            <input type="checkbox" checked={settings.punchIn} onChange={(e) => setSettings({ ...settings, punchIn: e.target.checked })} /> Punch-in-Zoom auf Betonungen
          </label>
        </>
      )}
      <div className="card">
        <strong>Freigabe-Karte</strong>
        <p>
          Eingabe: {clip1 ? clip1.name : '—'}
          {template === 'agenten-reel' && clip2 ? ` + ${clip2.name}` : ''} · Vorlage: {template === 'agenten-reel' ? 'Agenten-Reel' : template === 'sprech-video' ? 'Sprech-Video' : 'Einfaches Reel'} · 9:16 (1080×1920)
          {template === 'agenten-reel' ? ` · Schild: „${signText}“ · Musik: ${music ? `${music.name} (${musicPercent} %)` : 'keine'}` : ` · Untertitel: ${settings.subtitles ? (settings.wordSubtitles ? 'Wort-für-Wort' : 'Abschnitte') : 'aus'}`}
        </p>
        <button disabled={!canRun} onClick={() => void run()}>
          {busy ? 'Wird erzeugt …' : 'Freigeben und Reel erzeugen'}
        </button>
      </div>
      {progress && (
        <div className="row">
          <progress value={progress.pct} max={100} /> {progress.pct} % · {progress.phase}
        </div>
      )}
      {error && <p className="warn">{error}</p>}
      {done && (
        <div className="card">
          <strong>Ausgeführt: Reel ist fertig.</strong>
          <p>
            {done.name} · {mb(done.size)} · {done.width}×{done.height} · {sec(done.duration)} · {done.hasAudio ? 'mit Ton' : 'ohne Ton'}
            <br />
            {done.output}
          </p>
          <button onClick={() => void window.jarvis.reelOpenFolder(done.output)}>Ordner öffnen</button>{' '}
          <button onClick={() => void window.jarvis.reelOpenVideo(done.output)}>Video öffnen</button>
        </div>
      )}
      <p className="hint">Ausgabeordner: Dokumente\Jarvis-Videos. Ich poste nichts automatisch – das entscheidest du.</p>
    </div>
  );
}
