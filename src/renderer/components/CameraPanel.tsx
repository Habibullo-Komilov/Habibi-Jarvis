// Kamera: läuft NUR, solange dieses Fenster offen ist (sichtbares Live-Bild, rotes ● REC-Zeichen).
// Ein Foto verlässt den Laptop nur nach Klick auf „Foto an Jarvis“ (einmalig an Gemini, store:false).
import { useEffect, useRef, useState } from 'react';
import { LOOK_QUESTION, lookInstruction, type LookMode } from '../../shared/lookAround';
import { pickCamera, VIRTUAL_CAM } from '../../shared/handlogic';
import { classifyFinding, LIVE_SEE_INTERVAL_MS, liveSeePrompt, shouldAnnounce } from '../../shared/liveSee';
import { confirmCard, performReadAction, type ReadCard } from '../../shared/ocrRead';
import type { OcrReadResult } from '../../shared/types';

/** 0.41: „Ja“ per Stimme löst das Foto aus (nur bei offenem, sichtbarem Kamera-Fenster) */
export const CAMERA_SHOOT_EVENT = 'jarvis-camera-shoot';

interface Props {
  onClose: () => void;
  /** Frage + Antwort in den Chat übernehmen */
  onAnswer: (question: string, answer: string) => void;
  onOpenWindowsSettings: () => void;
  /** 0.41: „Wo bin ich?“ / „Was siehst du?“ */
  mode?: LookMode | null;
  /** 0.99: Live-Sehen – wichtige Funde ansagen (Koordinator verdrahtet den Speaker in App.tsx) */
  onLiveSeeAlert?: (text: string) => void;
  /** 0.99: Rückfall für Ansagen, falls onLiveSeeAlert nicht verdrahtet ist */
  say?: (text: string) => void;
}

/** Verständliche Meldung zu getUserMedia-Fehlern. windowsBlocked = Windows-Datenschutz ist schuld. */
export function cameraErrorText(name: string): { text: string; windowsBlocked: boolean } {
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return {
        text: 'Windows blockiert die Kamera. Bitte in den Windows-Einstellungen → Datenschutz und Sicherheit → Kamera „Kamerazugriff“ und „Desktop-Apps den Zugriff auf die Kamera erlauben“ einschalten.',
        windowsBlocked: true
      };
    case 'NotFoundError':
    case 'OverconstrainedError':
      return { text: 'Es wurde keine Kamera gefunden. Ist eine eingebaut oder angeschlossen?', windowsBlocked: false };
    case 'NotReadableError':
    case 'AbortError':
      return { text: 'Die Kamera wird gerade von einem anderen Programm benutzt (z. B. Teams, Zoom, Kamera-App). Bitte dort schließen und erneut versuchen.', windowsBlocked: false };
    default:
      return { text: 'Die Kamera konnte nicht gestartet werden (' + name + ').', windowsBlocked: false };
  }
}

export function CameraPanel({ onClose, onAnswer, onOpenWindowsSettings, mode, onLiveSeeAlert, say }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const stream = useRef<MediaStream | null>(null);
  const [err, setErr] = useState<{ text: string; windowsBlocked: boolean } | null>(null);
  const [live, setLive] = useState(false);
  const [busy, setBusy] = useState(false);
  // 1.1.1 (Phase 6, D5): OCR – ein Einzelbild auf Klick, Prüfkarte vor jeder Aktion
  const [ocrBusy, setOcrBusy] = useState(false);
  const [ocrCard, setOcrCard] = useState<ReadCard | null>(null);
  const [ocrMeta, setOcrMeta] = useState<OcrReadResult | null>(null);
  const [ocrMsg, setOcrMsg] = useState('');
  const [question, setQuestion] = useState(mode ? LOOK_QUESTION[mode] : 'Was siehst du?');
  // 0.99: Kamera-Optionen (Einstellungen werden beim Start gelesen; Koordinator öffnet das Panel bei cameraAlwaysOn)
  const [alwaysOn, setAlwaysOn] = useState(false);
  const [liveSee, setLiveSee] = useState(false);
  const [finding, setFinding] = useState('');
  const [liveSeeErr, setLiveSeeErr] = useState('');
  const announce = onLiveSeeAlert ?? say;
  const announceRef = useRef(announce);
  announceRef.current = announce;
  const lastAlert = useRef<{ text: string; at: number }>({ text: '', at: 0 });
  const liveSeeBusy = useRef(false);
  const snapRef = useRef<() => void>(() => undefined);
  const busyRef = useRef(false);
  busyRef.current = busy;
  useEffect(() => {
    const h = () => {
      if (!busyRef.current) snapRef.current();
    };
    window.addEventListener(CAMERA_SHOOT_EVENT, h);
    return () => window.removeEventListener(CAMERA_SHOOT_EVENT, h);
  }, []);

  useEffect(() => {
    let alive = true;
    // 0.46: gleiche Kamerawahl wie die Handsteuerung – eingebaute Laptop-Kamera statt Handy-/virtueller Kamera
    // (vorher nahm das Kamera-Fenster einfach die erste Kamera, die Windows meldete – teils die Handy-Kamera)
    const open = (deviceId?: string) =>
      navigator.mediaDevices.getUserMedia({ video: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    (async () => {
      const s = await window.jarvis.getSettings().catch(() => null);
      // 0.99: Dauer-Kamera + Live-Sehen nur, wenn Kamera erlaubt UND die jeweilige Option an ist
      if (alive && s?.cameraEnabled) {
        setAlwaysOn(!!s.cameraAlwaysOn);
        setLiveSee(!!s.liveSeeEnabled);
      }
      const fixed = s?.handCameraId || '';
      let st = await open(fixed || pickCamera(await navigator.mediaDevices.enumerateDevices()) || undefined).catch(() => open());
      if (!fixed && VIRTUAL_CAM.test(st.getVideoTracks()[0]?.label ?? '')) {
        // Namen waren vorher noch nicht lesbar → jetzt erneut wählen
        const id = pickCamera(await navigator.mediaDevices.enumerateDevices());
        if (id) {
          st.getTracks().forEach((t) => t.stop());
          st = await open(id);
        }
      }
      window.jarvis.uiLog(`Kamera-Fenster: ${(st.getVideoTracks()[0]?.label || 'Kamera').replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/i, '').slice(0, 60)}`);
      return st;
    })()
      .then((s) => {
        if (!alive) return s.getTracks().forEach((t) => t.stop());
        stream.current = s;
        if (video.current) {
          video.current.srcObject = s;
          void video.current.play();
        }
        setLive(true);
      })
      .catch((e: DOMException) => alive && setErr(cameraErrorText(e?.name ?? 'Error')));
    return () => {
      alive = false;
      // Kamera sofort ganz aus, sobald das Fenster zu ist
      stream.current?.getTracks().forEach((t) => t.stop());
      stream.current = null;
    };
  }, []);

  /** Ein Bild aus dem laufenden Video holen (nur im Speicher, wird nie gespeichert) */
  function grabJpeg(): string | null {
    const v = video.current;
    if (!v || !v.videoWidth) return null;
    const scale = Math.min(1, 1024 / v.videoWidth);
    const c = document.createElement('canvas');
    c.width = Math.round(v.videoWidth * scale);
    c.height = Math.round(v.videoHeight * scale);
    c.getContext('2d')!.drawImage(v, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85).split(',')[1];
  }

  async function snap() {
    const jpeg = grabJpeg();
    if (!jpeg) return;
    setBusy(true);
    setErr(null);
    const q = question.trim() || 'Was siehst du?';
    // 0.41: unsichtbare Anleitung (Umgebung beschreiben, keine Personen, Ort als letzte Zeile)
    const r = await window.jarvis.cameraAsk(jpeg, mode ? q + lookInstruction(mode) : q);
    setBusy(false);
    if (r.ok) {
      onAnswer(q, r.value ?? '');
      // 0.99: Im Dauer-/Live-Sehen-Modus bleibt die Kamera an (sichtbarer Indikator + „Kamera aus“)
      if (!alwaysOn && !liveSee) onClose();
      else setFinding(r.value ?? '');
    } else setErr({ text: r.error ?? 'Fehlgeschlagen.', windowsBlocked: false });
  }

  /** 1.1.1: Text lesen (OCR) – genau ein Bild auf Klick, Ergebnis als Prüfkarte */
  async function readTextNow() {
    const jpeg = grabJpeg();
    if (!jpeg) return;
    setOcrBusy(true);
    setOcrMsg('Jarvis liest den Text …');
    const r = await window.jarvis.ocrRead(jpeg);
    setOcrBusy(false);
    if (!r.ok || !r.value) return setOcrMsg(r.error ?? 'Text lesen fehlgeschlagen.');
    setOcrMeta(r.value);
    setOcrCard({
      status: r.value.status === 'gelesen' ? 'gelesen' : 'nicht-lesbar',
      text: r.value.text,
      confidence: r.value.confidence,
      language: r.value.language,
      stageUsed: (r.value.stageUsed as ReadCard['stageUsed']) ?? null,
      attempts: r.value.attempts.map((a) => ({ stage: a.stage as 'windows-ocr' | 'rapidocr' | 'tesseract', outcome: a.outcome })),
      medicationHits: r.value.medicationHits,
      warnings: r.value.warnings,
      message: r.value.message,
      confirmed: false
    });
    setOcrMsg(r.value.message);
  }

  function ocrAction(action: 'vorlesen' | 'zusammenfassen' | 'lernkarte') {
    if (!ocrCard) return;
    const card = ocrCard.confirmed ? ocrCard : confirmCard(ocrCard);
    setOcrCard(card);
    const res = performReadAction(card, action, {
      confirmed: true,
      summarize: (t) => t.split(/(?<=[.!?])\s+/).slice(0, 3).join(' ')
    });
    if (res.ok) {
      if (action === 'vorlesen') say?.(res.payload);
      else onAnswer('Text lesen (OCR)', res.payload);
      setOcrMsg(res.payload.slice(0, 300));
    } else setOcrMsg(res.message);
  }

  /** 0.99: Kamera sofort aus – schaltet auch Dauer-Kamera + Live-Sehen in den Einstellungen ab */
  async function cameraOff() {
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    setLive(false);
    setLiveSee(false);
    setAlwaysOn(false);
    await window.jarvis.saveSettings({ cameraAlwaysOn: false, liveSeeEnabled: false }).catch(() => undefined);
    onClose();
  }

  /** 0.99: Live-Sehen – periodisch ein Bild ans Vision-Modell; Ansage nur bei wichtigen Funden */
  useEffect(() => {
    if (!liveSee || !live) return;
    let alive = true;
    const tick = async () => {
      if (!alive || liveSeeBusy.current) return;
      const jpeg = grabJpeg();
      if (!jpeg) return;
      liveSeeBusy.current = true;
      try {
        const r = await window.jarvis.cameraAsk(jpeg, 'Was siehst du?' + '\n\n' + liveSeePrompt());
        if (!alive) return;
        if (!r.ok) {
          setLiveSeeErr('Live-Sehen geht gerade nicht: ' + (r.error ?? 'kein Vision-Modell erreichbar.') + ' Dafür brauche ich ein Online-Gehirn mit Kamera-Funktion.');
          return;
        }
        setLiveSeeErr('');
        const text = (r.value ?? '').trim();
        if (!text || /^NICHTS NEUES/i.test(text)) return;
        setFinding(text);
        const f = classifyFinding(text);
        if (shouldAnnounce(f, lastAlert.current.text, lastAlert.current.at, Date.now())) {
          lastAlert.current = { text: f.alertText!, at: Date.now() };
          announceRef.current?.(f.alertText!);
        }
      } finally {
        liveSeeBusy.current = false;
      }
    };
    const first = setTimeout(() => void tick(), 1500);
    const timer = setInterval(() => void tick(), LIVE_SEE_INTERVAL_MS);
    return () => {
      alive = false;
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [liveSee, live]);

  snapRef.current = () => void snap();

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal panel camera-panel" role="dialog" aria-label="Kamera">
        <div className="panel-title">
          ◈ KAMERA {live && <span className="rec">● Kamera an</span>} {liveSee && live && <span className="rec">● Live-Sehen an</span>}
          <span className="spacer" />
          <button className="link" onClick={onClose} title="Fenster schließen (Kamera geht aus)">
            ✕
          </button>
        </div>
        <video ref={video} className="camera-video" muted playsInline />
        {(alwaysOn || liveSee) && (
          <div className="row camera-row">
            <span className="hint" role="status">
              {liveSee ? '● Live-Sehen an – ich schaue alle paar Sekunden kurz hin. Keine Bilder werden gespeichert.' : '● Kamera an (Dauer-Modus). Keine Bilder werden gespeichert.'}
            </span>
            <button className="btn" onClick={() => void cameraOff()}>
              ⏻ Kamera aus
            </button>
          </div>
        )}
        {liveSee && finding && (
          <div className="hint" role="status">
            <b>Zuletzt gesehen:</b> {finding}
          </div>
        )}
        {liveSee && liveSeeErr && <div className="hint warn">{liveSeeErr}</div>}
        {liveSee && <div className="hint">Datenschutz: Keine Bilder werden gespeichert – jedes Bild wird nach der Analyse verworfen. In Pflege-Umgebung: keine Patientendaten zeigen.</div>}
        {err && (
          <div className="hint warn">
            {err.text}
            {err.windowsBlocked && (
              <button className="btn small" onClick={onOpenWindowsSettings}>
                Windows-Einstellung öffnen
              </button>
            )}
          </div>
        )}
        <div className="row camera-row">
          <input className="input" value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Frage zum Bild …" />
          <button className="btn primary" disabled={!live || busy} onClick={snap}>
            {busy ? 'Jarvis schaut … (offline bis 2 Min.)' : liveSee ? '👁 Was siehst du? (sofort)' : '📸 Foto an Jarvis'}
          </button>
          <button className="btn" disabled={!live || ocrBusy} onClick={() => void readTextNow()} title="Text lesen (OCR): ein Einzelbild auf Klick, Ergebnis als Prüfkarte – nichts wird gespeichert">
            {ocrBusy ? 'Jarvis liest …' : '📖 Text lesen'}
          </button>
        </div>
        {ocrMsg && <div className="hint" role="status">{ocrMsg}</div>}
        {ocrCard && ocrCard.status === 'gelesen' && (
          <div className="action-card" style={{ marginTop: 8 }}>
            <div className="action-head">📖 PRÜFKARTE – GELESENER TEXT</div>
            <div className="hint" style={{ whiteSpace: 'pre-wrap', maxHeight: 180, overflowY: 'auto' }}>{ocrCard.text}</div>
            <div className="hint">
              Stufe: {ocrMeta?.stageUsed ?? '–'} · Sprache: {ocrCard.language ?? '–'}
              {ocrCard.confidence !== null ? ` · Sicherheit ${Math.round(ocrCard.confidence * 100)} %` : ' · keine Sicherheits-Angabe (bitte besonders prüfen)'}
              {ocrMeta ? ` · Windows-OCR-Sprachen: ${ocrMeta.winrtLanguages.join(', ') || '–'} · RapidOCR: ${ocrMeta.rapidOcrAvailable ? 'bereit' : 'nicht installiert (offen)'}` : ''}
            </div>
            {ocrCard.medicationHits.length > 0 && <div className="hint warn">⚠ Medikamenten-Namen erkannt: {ocrCard.medicationHits.join(', ')} – bitte Dosierungen immer selbst prüfen.</div>}
            {ocrCard.warnings.map((w, i) => (
              <div key={i} className="hint warn">{w}</div>
            ))}
            <div className="row action-buttons">
              <button className="btn small" type="button" onClick={() => ocrAction('vorlesen')}>🔊 Vorlesen</button>
              <button className="btn small" type="button" onClick={() => ocrAction('zusammenfassen')}>Zusammenfassen</button>
              <button className="btn small" type="button" onClick={() => ocrAction('lernkarte')}>Lernkarte</button>
            </div>
          </div>
        )}
        {mode === 'med' && <div className="hint">Halte die Packung mit Namen und PZN nach vorn, hell und ruhig. Dann sag „Ja“ oder klick auf „Foto an Jarvis“. Jarvis liest nur Name, Wirkstoff und PZN – keine Dosierungen.</div>}
        {mode && mode !== 'med' && <div className="hint">Zeig die Kamera auf Schilder, Straßen oder Gebäude. Dann sag „Ja“ oder klick auf „Foto an Jarvis“. Menschen erkennt Jarvis nicht.</div>}
        <div className="hint">Das Bild bleibt auf dem Laptop, bis du „Foto an Jarvis“ klickst – dann geht dieses eine Foto an Gemini (online). Ist Gemini überlastet oder kein Internet da, erkennt Jarvis es offline auf dem Laptop (langsamer).</div>
      </div>
    </div>
  );
}
