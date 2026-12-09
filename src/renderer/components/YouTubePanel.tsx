// 0.68: Fenster „YouTube“ – eigener Kanal (Zahlen) und Video hochladen (Klick + zweite Bestätigung, Standard privat).
import { useEffect, useState } from 'react';
import { checkUpload, num, YT_PRIVACY, type YtChannel, type YtPrivacy, type YtVideo } from '../../shared/youtube';

type Picked = { id: string; name: string; size: number; title: string };
const mb = (b: number) => (b >= 1e9 ? `${(b / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1e6))} MB`);
const PRIV_DE: Record<string, string> = { private: 'privat', unlisted: 'nicht gelistet', public: 'öffentlich' };

export function YouTubePanel({ initialMode, onClose, onDone }: { initialMode: 'stats' | 'upload'; onClose: () => void; onDone: (msg: string) => void }) {
  const [status, setStatus] = useState<{ connected: boolean; youtube: boolean | null } | null>(null);
  const [tab, setTab] = useState<'stats' | 'upload'>(initialMode);
  const [overview, setOverview] = useState<{ channel: YtChannel | null; videos: YtVideo[] } | null>(null);
  const [video, setVideo] = useState<Picked | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [privacy, setPrivacy] = useState<YtPrivacy>('private');
  const [kids, setKids] = useState<boolean | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [pct, setPct] = useState<number | null>(null);
  const [done, setDone] = useState<{ id: string; privacy: string; test: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    setError(null);
    setBusy('Frage deinen Kanal ab …');
    const r = await window.jarvis.youtubeOverview();
    setBusy(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Der Kanal ließ sich nicht abrufen.');
    setOverview(r.value);
  };
  useEffect(() => {
    void window.jarvis.youtubeStatus().then((s) => {
      setStatus(s);
      if (s.connected && initialMode === 'stats') void loadStats();
    });
    return window.jarvis.onYoutubeProgress(setPct);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = async () => {
    setError(null);
    setDone(null);
    setConfirm(false);
    const r = await window.jarvis.youtubePick();
    if (!r.ok) return setError(r.error ?? 'Die Datei lässt sich nicht öffnen.');
    if (!r.value) return;
    setVideo(r.value);
    if (!title) setTitle(r.value.title);
  };

  const meta = { title, description, privacy, madeForKids: kids ?? undefined };
  const formErr = video ? checkUpload(meta) : null;

  const upload = async () => {
    if (!video || kids === null) return;
    setError(null);
    setConfirm(false);
    setPct(0);
    setBusy('Lade zu YouTube hoch …');
    const r = await window.jarvis.youtubeUpload(video.id, { title, description, privacy, madeForKids: kids }, true);
    setBusy(null);
    setPct(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Das Hochladen hat nicht geklappt.');
    setDone(r.value);
    onDone(
      r.value.test
        ? 'Testmodus: Es wurde nichts hochgeladen.'
        : `Fertig. Dein Video „${title.trim()}“ ist auf YouTube – Sichtbarkeit: ${PRIV_DE[r.value.privacy] ?? r.value.privacy}. In YouTube Studio kannst du es jederzeit ändern.`
    );
  };

  const notReady = status && (!status.connected || status.youtube === false);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="YouTube">
      <div className="modal transfer-panel youtube-panel">
        <div className="modal-head">
          <strong>▶ YOUTUBE</strong>
          <button className="btn small" type="button" onClick={onClose} disabled={pct !== null}>
            Schließen
          </button>
        </div>
        <div className="modal-body">
          {status === null && <p className="muted">Prüfe die Verbindung …</p>}
          {status && !status.connected && (
            <p className="warn">
              Noch kein Google-Konto verbunden. Einmal einrichten: ⚙ Einstellungen → Allgemein → Google-Konto (Anleitung „Google-Konto“ in der Hilfe). Dabei auch die
              „YouTube Data API v3“ einschalten.
            </p>
          )}
          {status?.connected && status.youtube === false && (
            <p className="warn">Dein Google-Konto ist verbunden, aber noch ohne YouTube-Rechte. Bitte unter ⚙ Einstellungen einmal „Trennen“ und neu „Mit Google anmelden“.</p>
          )}
          <div className="transfer-sources">
            <button type="button" className={'btn small' + (tab === 'stats' ? ' primary' : '')} onClick={() => setTab('stats')}>
              Mein Kanal
            </button>
            <button type="button" className={'btn small' + (tab === 'upload' ? ' primary' : '')} onClick={() => setTab('upload')}>
              Video hochladen
            </button>
          </div>

          {tab === 'stats' && (
            <>
              <button className="btn small" type="button" disabled={!!busy || !!notReady} onClick={() => void loadStats()}>
                Zahlen abrufen
              </button>
              {overview && !overview.channel && <p className="warn">Zu diesem Google-Konto gibt es noch keinen YouTube-Kanal.</p>}
              {overview?.channel && (
                <>
                  <p>
                    <b>{overview.channel.title}</b> · {overview.channel.subscribers === null ? 'Abonnenten verborgen' : `${num(overview.channel.subscribers)} Abonnenten`} ·{' '}
                    {num(overview.channel.views)} Aufrufe · {num(overview.channel.videos)} Videos
                  </p>
                  {overview.videos.length > 0 && (
                    <table className="yt-table">
                      <thead>
                        <tr>
                          <th>Video</th>
                          <th>Datum</th>
                          <th>Aufrufe</th>
                          <th>Likes</th>
                          <th>Sichtbar</th>
                        </tr>
                      </thead>
                      <tbody>
                        {overview.videos.map((v) => (
                          <tr key={v.id}>
                            <td>{v.title}</td>
                            <td>{v.published ? new Date(v.published).toLocaleDateString('de-DE') : '–'}</td>
                            <td>{num(v.views)}</td>
                            <td>{num(v.likes)}</td>
                            <td>{PRIV_DE[v.privacy] ?? v.privacy}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </>
          )}

          {tab === 'upload' && (
            <>
              <h4>1. Video</h4>
              <button className="btn small" type="button" disabled={!!busy || !!notReady} onClick={() => void pick()}>
                Video auswählen …
              </button>
              {video && (
                <p>
                  <b>{video.name}</b> · {mb(video.size)}
                </p>
              )}
              <h4>2. Angaben</h4>
              <p className="yt-form">
                <label>
                  Titel{' '}
                  <input value={title} maxLength={100} onChange={(e) => setTitle(e.target.value)} aria-label="Titel" />
                </label>
                <label>
                  Beschreibung
                  <textarea value={description} rows={3} onChange={(e) => setDescription(e.target.value)} aria-label="Beschreibung" />
                </label>
              </p>
              <div className="transfer-drives">
                {YT_PRIVACY.map((p) => (
                  <label key={p.value} className={p.value === privacy ? 'active' : ''}>
                    <input type="radio" name="yt-privacy" checked={p.value === privacy} onChange={() => setPrivacy(p.value)} />
                    <b>{p.label}</b> – {p.hint}
                  </label>
                ))}
              </div>
              <p className="yt-kids">
                Ist das Video <b>speziell für Kinder</b> gemacht? (Pflichtangabe bei YouTube){' '}
                <label>
                  <input type="radio" name="yt-kids" checked={kids === false} onChange={() => setKids(false)} /> Nein
                </label>{' '}
                <label>
                  <input type="radio" name="yt-kids" checked={kids === true} onChange={() => setKids(true)} /> Ja
                </label>
              </p>
              {video && formErr && <p className="err">{formErr}</p>}
              {!confirm ? (
                <button className="btn primary" type="button" disabled={!video || !!busy || !!formErr || !!notReady} onClick={() => setConfirm(true)}>
                  3. Hochladen …
                </button>
              ) : (
                <div className="transfer-confirm">
                  <p>
                    Wirklich <b>{video?.name}</b> als <b>{PRIV_DE[privacy]}</b> zu YouTube hochladen?
                    {privacy === 'public' && ' Öffentlich heißt: Jeder kann es sofort finden und ansehen.'}
                  </p>
                  <button className={'btn ' + (privacy === 'public' ? 'danger' : 'primary')} type="button" disabled={!!busy} onClick={() => void upload()}>
                    Ja, hochladen
                  </button>
                  <button className="btn" type="button" onClick={() => setConfirm(false)}>
                    Nein
                  </button>
                </div>
              )}
              {pct !== null && busy && (
                <div className="transfer-progress">
                  <i style={{ width: `${pct}%` }} />
                  <span>{pct} %</span>
                  <button className="btn small" type="button" onClick={() => void window.jarvis.youtubeCancel()}>
                    Abbrechen
                  </button>
                </div>
              )}
              {done && (
                <div className="transfer-result">
                  <p>{done.test ? '✓ Testmodus – nichts hochgeladen.' : `✓ Hochgeladen · ${PRIV_DE[done.privacy] ?? done.privacy}`}</p>
                  {!done.test && (
                    <button className="btn small" type="button" onClick={() => void window.jarvis.youtubeStudio(done.id)}>
                      In YouTube Studio öffnen
                    </button>
                  )}
                </div>
              )}
            </>
          )}
          {error && <p className="err">⚠ {error}</p>}
          {busy && !pct && <p className="muted">⏳ {busy}</p>}
          <p className="hint">Hochgeladen wird nur nach deinem Klick und einer zweiten Bestätigung. Voreingestellt ist „privat“ – freischalten kannst du später in YouTube Studio.</p>
        </div>
      </div>
    </div>
  );
}
