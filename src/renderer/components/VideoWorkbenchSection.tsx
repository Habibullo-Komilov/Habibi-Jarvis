// 1.0.0 (Phase 5): Video-Werkbank 2.0 – erst Schnittplan ansehen, dann freigeben, dann rendern, dann Ergebnis prüfen.
// Stil-Karten (z. B. „sherzodbew-ruhig“), Szenen mit Text. Das Original bleibt immer unverändert.
import { useEffect, useState } from 'react';
import { STYLE_CARDS } from '../../shared/videoWorkbench';
import { fmtTime, parseTime } from '../../shared/videoEdit';
import type { Video3StatusView, WbPlanView, WbRenderResult, WbVideoInfo } from '../../shared/types';
import type { BeforeAfter, CutPlan } from '../../shared/videoWorkbench4';
import { VideoWorkbench5Section, type Video5RenderRequest } from './VideoWorkbench5Section';

interface SceneRow {
  text: string;
  from: string;
  to: string;
}

export function VideoWorkbenchSection({ onDone }: { onDone: (msg: string) => void }) {
  const [video, setVideo] = useState<WbVideoInfo | null>(null);
  const [styleId, setStyleId] = useState(STYLE_CARDS[0]?.id ?? 'sherzodbew-ruhig');
  const [scenes, setScenes] = useState<SceneRow[]>([{ text: '', from: '0:00', to: '' }]);
  const [plan, setPlan] = useState<WbPlanView | null>(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState('');
  const [pct, setPct] = useState<number | null>(null);
  const [done, setDone] = useState<WbRenderResult | null>(null);
  const [error, setError] = useState('');
  // 1.1.0 (Phase 6, D4): Werkbank 3.0 – HyperFrames-Doctor + Vorlagen (FFmpeg-Fallback ehrlich)
  const [v3, setV3] = useState<Video3StatusView | null>(null);
  const [v3Template, setV3Template] = useState('pflege-erklaerung');
  const [v3Approved, setV3Approved] = useState(false);
  const [v3Done, setV3Done] = useState<WbRenderResult | null>(null);
  // 1.2.0 (Phase 7): Werkbank 4.0 – Schnitt per Anweisung (Plan → Freigabe-Karte → Render)
  const [v4Instruction, setV4Instruction] = useState('Hook vorne, Untertitel groß, Musik leise, Logo am Ende, 30 Sekunden');
  const [v4Plan, setV4Plan] = useState<CutPlan | null>(null);
  const [v4BeforeAfter, setV4BeforeAfter] = useState<BeforeAfter | null>(null);
  const [v4Approved, setV4Approved] = useState(false);
  const [v4Done, setV4Done] = useState<(WbRenderResult & { srtName?: string }) | null>(null);

  const plan4 = async () => {
    setError('');
    const texts = scenes.map((sc) => sc.text.trim()).filter(Boolean);
    if (!texts.length) return setError('Bitte Szenen-Texte eingeben (oben) – Werkbank 4.0 baut daraus den Schnittplan.');
    setBusy('Schnittplan wird gebaut …');
    const r = await window.jarvis.video4Plan(v4Instruction, texts.map((text) => ({ text })));
    setBusy('');
    if (!r.ok || !r.value) return setError(r.error ?? 'Schnittplan fehlgeschlagen.');
    setV4Plan(r.value.plan);
    setV4BeforeAfter(r.value.beforeAfter);
    setV4Approved(false);
    setV4Done(null);
  };

  const render4 = async () => {
    if (!v4Plan) return setError('Bitte zuerst den Schnittplan erstellen.');
    if (!v4Approved) return setError('Bitte erst die Freigabe-Karte bestätigen.');
    setError('');
    setBusy('Werkbank 4.0 rendert …');
    setPct(0);
    const r = await window.jarvis.video4Render(v4Plan);
    setBusy('');
    setPct(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Werkbank-4.0-Render fehlgeschlagen.');
    setV4Done(r.value);
    onDone(`Werkbank 4.0 fertig: ${r.value.outputName}. ${r.value.verifyMessage}`);
  };

  useEffect(() => window.jarvis.onWbProgress(setPct), []);
  useEffect(() => {
    void window.jarvis.video3Status().then((r) => {
      if (r.ok && r.value) setV3(r.value);
    });
  }, []);

  const render3 = async () => {
    setError('');
    const texts = scenes.map((sc) => sc.text.trim()).filter(Boolean);
    if (!texts.length) return setError('Bitte Szenen-Texte eingeben (oben) – Werkbank 3.0 baut daraus das Video.');
    if (!v3Approved) return setError('Bitte erst die Freigabe-Karte bestätigen.');
    setBusy('Werkbank 3.0 rendert …');
    setPct(0);
    const r = await window.jarvis.video3Render(v3Template, texts.map((text) => ({ text, seconds: 5 })));
    setBusy('');
    setPct(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Werkbank-3.0-Render fehlgeschlagen.');
    setV3Done(r.value);
    onDone(`Werkbank 3.0 fertig: ${r.value.outputName}. ${r.value.verifyMessage}`);
  };

  const pick = async () => {
    setError('');
    setPlan(null);
    setApproved(false);
    setDone(null);
    setBusy('Video wird gelesen …');
    const r = await window.jarvis.wbPick();
    setBusy('');
    if (!r.ok) return setError(r.error ?? 'Das Video lässt sich nicht lesen.');
    if (!r.value) return;
    setVideo(r.value);
    setScenes([{ text: '', from: '0:00', to: fmtTime(r.value.durationSec) }]);
  };

  const makePlan = async () => {
    setError('');
    const parsed = scenes.map((sc) => ({ text: sc.text.trim(), startSec: parseTime(sc.from) ?? -1, endSec: parseTime(sc.to) ?? -1 }));
    if (parsed.some((sc) => sc.startSec < 0 || sc.endSec <= sc.startSec)) {
      setError('Bitte Szenen-Zeiten wie 0:00 bis 0:10 eingeben (Ende nach Start).');
      return;
    }
    setBusy('Schnittplan wird erstellt …');
    const r = await window.jarvis.wbPlan(styleId, parsed);
    setBusy('');
    if (!r.ok || !r.value) return setError(r.error ?? 'Der Plan hat nicht geklappt.');
    setPlan(r.value);
    setApproved(false);
    setDone(null);
  };

  const approve = async () => {
    const r = await window.jarvis.wbApprove();
    if (!r.ok) return setError(r.error ?? 'Freigabe fehlgeschlagen.');
    setApproved(true);
  };

  const render = async () => {
    setError('');
    setPct(0);
    setBusy('Jarvis rendert das Video …');
    const r = await window.jarvis.wbRender();
    setBusy('');
    setPct(null);
    if (!r.ok || !r.value) return setError(r.error ?? 'Der Render hat nicht geklappt.');
    setDone(r.value);
    onDone(
      `Werkbank 2.0 fertig: ${r.value.outputName}. Prüfung: ${r.value.verifyOk ? 'alles stimmt mit dem Plan überein' : r.value.verifyMessage} Das Original ist unverändert.`
    );
  };

  const setScene = (i: number, patch: Partial<SceneRow>) => {
    setScenes((rows) => rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    setPlan(null);
    setApproved(false);
  };

  return (
    <div>
      <h4>Werkbank 2.0 – Plan, Freigabe, Render, Prüfung</h4>
      <p className="hint">Jarvis zeigt dir zuerst den Schnittplan. Gerendert wird erst nach deiner Freigabe. Danach prüft Jarvis das Ergebnis (Dauer, Auflösung, Ton).</p>
      <button className="btn small" type="button" disabled={!!busy} onClick={() => void pick()}>
        1. Video auswählen …
      </button>
      {video && (
        <p>
          <b>{video.name}</b> · {fmtTime(video.durationSec)} · {video.width}×{video.height}
          {!video.hasAudio && ' · ohne Ton'}
        </p>
      )}
      <h4>2. Stil-Karte</h4>
      <div className="transfer-drives">
        {STYLE_CARDS.map((c) => (
          <label key={c.id} className={c.id === styleId ? 'active' : ''}>
            <input
              type="radio"
              name="wb-style"
              checked={c.id === styleId}
              onChange={() => {
                setStyleId(c.id);
                setPlan(null);
                setApproved(false);
              }}
            />
            <b>{c.name}</b> – {c.description}
          </label>
        ))}
      </div>
      <h4>3. Szenen (Text erscheint im Video)</h4>
      {scenes.map((sc, i) => (
        <div key={i} className="row" style={{ flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
          <input className="input" value={sc.text} onChange={(e) => setScene(i, { text: e.target.value })} placeholder={`Text Szene ${i + 1}`} aria-label={`Text Szene ${i + 1}`} style={{ minWidth: 200 }} />
          <label>
            von <input value={sc.from} onChange={(e) => setScene(i, { from: e.target.value })} size={6} aria-label="Start" />
          </label>
          <label>
            bis <input value={sc.to} onChange={(e) => setScene(i, { to: e.target.value })} size={6} aria-label="Ende" />
          </label>
          {scenes.length > 1 && (
            <button className="btn small" type="button" onClick={() => setScenes(scenes.filter((_, j) => j !== i))}>
              ✕
            </button>
          )}
        </div>
      ))}
      <button
        className="btn small"
        type="button"
        style={{ marginTop: 6 }}
        onClick={() => setScenes([...scenes, { text: '', from: scenes[scenes.length - 1]?.to ?? '0:00', to: video ? fmtTime(video.durationSec) : '' }])}
      >
        + Szene hinzufügen
      </button>
      <div style={{ marginTop: 10 }}>
        <button className="btn small primary" type="button" disabled={!video || !!busy} onClick={() => void makePlan()}>
          4. Schnittplan anzeigen
        </button>
      </div>
      {plan && (
        <div className="transfer-result" style={{ marginTop: 10 }}>
          <p>
            <b>Schnittplan</b> (Stil {plan.styleName}): {plan.segmentCount} Szenen, Ergebnis ca. {plan.outputDurationSec} s, Hochformat 1080×1920.
          </p>
          {plan.segments.map((s, i) => (
            <div key={i} className="hint">
              Szene {i + 1}: {fmtTime(s.startSec)}–{fmtTime(s.endSec)}
              {s.text ? ` · „${s.text}“` : ''}
            </div>
          ))}
          {!approved ? (
            <button className="btn primary" type="button" disabled={!!busy} onClick={() => void approve()} style={{ marginTop: 8 }}>
              5. Plan freigeben
            </button>
          ) : (
            <button className="btn primary" type="button" disabled={!!busy} onClick={() => void render()} style={{ marginTop: 8 }}>
              6. Jetzt rendern
            </button>
          )}
        </div>
      )}
      {busy && <p className="muted">⏳ {busy}</p>}
      {pct !== null && busy && (
        <div className="transfer-progress">
          <i style={{ width: `${pct}%` }} />
          <span>{pct} %</span>
        </div>
      )}
      {error && <p className="err">⚠ {error}</p>}
      {done && (
        <div className="transfer-result" style={{ marginTop: 10 }}>
          <p>
            ✓ {done.outputName} · {done.seconds} s Renderzeit
          </p>
          <p>
            Prüfung: {done.verifyOk ? '✔ Dauer, Auflösung und Ton stimmen mit dem Plan überein.' : `⚠ ${done.verifyMessage}`}
          </p>
          <button className="btn small" type="button" onClick={() => void window.jarvis.wbShow()}>
            Im Ordner zeigen
          </button>
        </div>
      )}
      <h4 style={{ marginTop: 18 }}>Werkbank 3.0 – Vorlagen-Videos (1080×1920)</h4>
      {v3 ? (
        <>
          <p className="hint">{v3.message}{v3.missing.length ? ` Fehlt: ${v3.missing.join(', ')}.` : ''}</p>
          <div className="transfer-drives">
            {v3.templates.map((t) => (
              <label key={t.id} className={t.id === v3Template ? 'active' : ''}>
                <input type="radio" name="v3-template" checked={t.id === v3Template} onChange={() => { setV3Template(t.id); setV3Approved(false); }} />
                <b>{t.label}</b> – {t.description}
              </label>
            ))}
          </div>
          <p className="hint">Szenen-Texte kommen aus den Szenen oben (erste Szene = Thema, Rest = Punkte). Ergebnis landet in Dokumente\Jarvis-Projekte\Video-Werkbank-3.</p>
          {!v3Approved ? (
            <button className="btn primary" type="button" disabled={!!busy} onClick={() => setV3Approved(true)}>
              Freigabe-Karte: Vorlage rendern
            </button>
          ) : (
            <button className="btn primary" type="button" disabled={!!busy} onClick={() => void render3()}>
              Jetzt rendern (Werkbank 3.0)
            </button>
          )}
          {v3Done && (
            <div className="transfer-result" style={{ marginTop: 10 }}>
              <p>✓ {v3Done.outputName} · {v3Done.seconds} s Renderzeit</p>
              <p>{v3Done.verifyMessage}</p>
            </div>
          )}
        </>
      ) : (
        <p className="hint">Werkbank-3.0-Status wird geprüft …</p>
      )}
      <p className="hint">Es wird nie etwas überschrieben oder hochgeladen. HyperFrames rendert HTML-Animationen; fehlt die CLI, rendert ehrlich FFmpeg dieselben Vorlagen.</p>

      <h4 style={{ marginTop: 18 }}>Werkbank 4.0 – Schnitt per Anweisung</h4>
      <p className="hint">Beschreibe den Schnitt in deinen Worten. Jarvis baut einen Schnittplan als Freigabe-Karte – gerendert wird erst nach deiner Freigabe. Szenen-Texte kommen aus den Szenen oben.</p>
      <div className="row">
        <input
          className="input"
          style={{ flex: 1 }}
          value={v4Instruction}
          onChange={(e) => {
            setV4Instruction(e.target.value);
            setV4Plan(null);
            setV4Approved(false);
          }}
          placeholder="z. B. Hook vorne, Untertitel groß, Musik leise, Logo am Ende, 30 Sekunden"
          aria-label="Schnitt-Anweisung"
        />
        <button className="btn" type="button" disabled={!!busy} onClick={() => void plan4()}>
          Schnittplan erstellen
        </button>
      </div>
      {v4Plan && (
        <div className="card" style={{ padding: 12, marginTop: 10 }}>
          <strong>Freigabe-Karte – Schnittplan</strong>
          <p>{v4Plan.summary}</p>
          <ol>
            {v4Plan.scenes.map((s) => (
              <li key={s.id}>
                {s.startSec.toFixed(1)}–{s.endSec.toFixed(1)} s · {s.kind === 'hook' ? 'Hook' : s.kind === 'logo' ? 'Logo' : s.kind === 'cta' ? 'Ende' : 'Szene'}: {s.text ?? ''}
              </li>
            ))}
          </ol>
          {v4BeforeAfter && (
            <>
              <p>
                <strong>{v4BeforeAfter.beforeLabel}</strong> → <strong>{v4BeforeAfter.afterLabel}</strong>
              </p>
              <ul>
                {v4BeforeAfter.checks.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </>
          )}
          {!v4Approved ? (
            <button className="btn primary" type="button" disabled={!!busy} onClick={() => setV4Approved(true)}>
              Freigabe-Karte: So rendern
            </button>
          ) : (
            <button className="btn primary" type="button" disabled={!!busy} onClick={() => void render4()}>
              Jetzt rendern (Werkbank 4.0)
            </button>
          )}
        </div>
      )}
      {v4Done && (
        <div className="transfer-result" style={{ marginTop: 10 }}>
          <p>
            ✓ {v4Done.outputName}
            {v4Done.srtName ? ` + ${v4Done.srtName}` : ''} · {v4Done.seconds} s Renderzeit
          </p>
          <p>{v4Done.verifyMessage}</p>
        </div>
      )}
      <VideoWorkbench5Section
        onDone={onDone}
        onRequestRender={(req: Video5RenderRequest) => {
          void (async () => {
            const r = await window.jarvis.video5Render({ kind: req.kind, approved: true, ...req.raw });
            if (r.ok && r.value) onDone(`Video-Werkbank 5.0: ${r.value.verifyMessage} Datei: ${r.value.outputName}`);
            else onDone(`Video-Werkbank 5.0: Rendern fehlgeschlagen – ${r.error ?? 'unbekannter Fehler'}`);
          })();
        }}
      />
      <p className="hint">Untertitel kommen ehrlich aus dem Skript (Szenen-Texte mit Plan-Zeiten) – als SRT-Datei und, wenn gewünscht, eingebrannt. Ergebnis: Dokumente\Jarvis-Projekte\Video-Werkbank-4.</p>
    </div>
  );
}
