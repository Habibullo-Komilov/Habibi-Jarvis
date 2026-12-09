// 1.3.0 (Phase 8): Kamera-Assistenz – Erkennungs-Kästen als Overlay und
// Müdigkeits-Wächter mit Ein/Aus-Schalter.
//
// Strenge Regeln (Alexs Vorgaben):
// - Kamera standardmäßig AUS. Dieses Panel schaltet keine Kamera ein –
//   das Hauptfenster liefert Bild und Erkennungen nur bei ausdrücklich
//   eingeschalteter Kamera. Ohne Kamera zeigt das Panel klar markierte
//   Demo-Kästen auf einer Platzhalter-Fläche.
// - KEINE Personen-/Gesichts-/Kennzeichen-Erkennung – nur Gegenstände
//   und Text (der Filter in detectionBoxes entfernt Verbotenes kategorisch).
// - Müdigkeits-Wächter: Standard AUS, nur von Alex selbst einschaltbar,
//   jederzeit abschaltbar. Nichts wird gespeichert – nur Zahlen.
// - Ehrlich: Erkennungen können falsch sein; die Sicherheit steht an
//   jedem Kasten („sicher" / „wahrscheinlich" / „unsicher").
import { useEffect, useRef, useState } from 'react';
import {
  boxToCanvas,
  filterDetections,
  uncertaintyLabel,
  type Detection,
} from '../../shared/detectionBoxes';
import {
  createMonitor,
  monitorSummary,
  updateMonitor,
  type DrowsinessState,
} from '../../shared/drowsiness';

interface Props {
  /** Ob die Kamera im Hauptfenster gerade ausdrücklich eingeschaltet ist. */
  cameraOn?: boolean;
  /** Echte Erkennungen vom Hauptfenster (nur bei eingeschalteter Kamera). */
  detections?: Detection[];
  /** Echter Augen-Öffnungswert (EAR) vom Hauptfenster, falls vorhanden. */
  earValue?: number | null;
  /** Wird bei einer fälligen Müdigkeits-Erinnerung aufgerufen. */
  onReminder?: (message: string) => void;
}

/** Demo-Erkennungen – nur zur Anschauung, klar als Demo markiert. */
const DEMO_DETECTIONS: Detection[] = [
  { label: 'Tasse', kind: 'object', confidence: 0.92, box: { x: 0.08, y: 0.55, w: 0.18, h: 0.25 } },
  { label: 'Buch', kind: 'object', confidence: 0.74, box: { x: 0.55, y: 0.6, w: 0.3, h: 0.22 } },
  { label: 'Schild-Text', kind: 'text', confidence: 0.55, box: { x: 0.62, y: 0.12, w: 0.28, h: 0.16 } },
];

const REMINDER_TEXT =
  'Deine Augen waren eine Weile geschlossen. Vielleicht ist eine kurze Pause gut – aufstehen, Wasser trinken, in die Ferne schauen.';

export function CameraAssistPanel({
  cameraOn = false,
  detections = [],
  earValue = null,
  onReminder,
}: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ w: 640, h: 360 });

  // Müdigkeits-Wächter: Standard AUS.
  const [watcherOn, setWatcherOn] = useState(false);
  const [monitor, setMonitor] = useState<DrowsinessState>(() => createMonitor());
  const [demoEar, setDemoEar] = useState(0.3);
  const [reminder, setReminder] = useState('');

  const earRef = useRef(earValue);
  earRef.current = earValue;
  const cameraRef = useRef(cameraOn);
  cameraRef.current = cameraOn;
  const demoEarRef = useRef(demoEar);
  demoEarRef.current = demoEar;
  const onReminderRef = useRef(onReminder);
  onReminderRef.current = onReminder;

  // Overlay-Größe messen, damit boxToCanvas echte Pixel liefern kann.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setStageSize({ w: Math.max(1, Math.floor(r.width)), h: Math.max(1, Math.floor(r.height)) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Wächter-Schleife: nur wenn eingeschaltet. Echter EAR nur bei Kamera an,
  // sonst der Demo-Regler – so bleibt alles ohne Kamera testbar.
  useEffect(() => {
    if (!watcherOn) return;
    const id = window.setInterval(() => {
      const ear =
        cameraRef.current && earRef.current !== null ? earRef.current : demoEarRef.current;
      setMonitor((prev) => {
        const out = updateMonitor(prev, ear, performance.now());
        if (out.reminderDue) {
          setReminder(REMINDER_TEXT);
          onReminderRef.current?.(REMINDER_TEXT);
        }
        return out.state;
      });
    }, 200);
    return () => window.clearInterval(id);
  }, [watcherOn]);

  function toggleWatcher(on: boolean) {
    setWatcherOn(on);
    setReminder('');
    if (on) setMonitor(createMonitor()); // frisch starten, nichts Altes behalten
  }

  const shown = filterDetections(cameraOn ? detections : DEMO_DETECTIONS, 0.4);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <h3 style={{ margin: 0 }}>Kamera-Assistenz</h3>

      <div
        ref={stageRef}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          background: 'rgba(120, 130, 160, 0.12)',
          border: '1px dashed rgba(150, 160, 190, 0.5)',
          borderRadius: 8,
          overflow: 'hidden',
        }}
        aria-label="Platzhalter-Fläche für das Kamerabild mit Erkennungs-Kästen"
      >
        {!cameraOn && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              textAlign: 'center',
              padding: 12,
            }}
          >
            <span className="hint">
              Kamera ist aus – Erkennungen erscheinen nur bei eingeschalteter Kamera.
              Die Kästen hier sind nur eine Demo.
            </span>
          </div>
        )}
        {shown.map((d, i) => {
          const px = boxToCanvas(d.box, stageSize.w, stageSize.h);
          return (
            <div
              key={`${d.label}-${i}`}
              style={{
                position: 'absolute',
                left: px.x,
                top: px.y,
                width: px.w,
                height: px.h,
                border: `2px solid ${d.kind === 'text' ? '#38bdf8' : '#34d399'}`,
                borderRadius: 4,
                boxSizing: 'border-box',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  left: 0,
                  top: -18,
                  fontSize: 11,
                  whiteSpace: 'nowrap',
                  background: 'rgba(10, 14, 24, 0.75)',
                  color: '#e5e7eb',
                  padding: '1px 5px',
                  borderRadius: 3,
                }}
              >
                {!cameraOn ? 'Demo: ' : ''}
                {d.label} · {uncertaintyLabel(d.confidence)} (
                {Math.round(d.confidence * 100)} %)
              </span>
            </div>
          );
        })}
      </div>

      <p className="hint" style={{ margin: 0 }}>
        Jarvis erkennt nur Gegenstände und Text – niemals Personen, Gesichter oder
        Kennzeichen. Erkennungen können falsch sein; die Sicherheit steht an jedem
        Kasten. Nichts wird gespeichert.
      </p>

      <div
        style={{
          border: '1px solid rgba(150, 160, 190, 0.35)',
          borderRadius: 8,
          padding: 10,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input
            type="checkbox"
            checked={watcherOn}
            onChange={(e) => toggleWatcher(e.target.checked)}
            aria-label="Müdigkeits-Wächter ein- oder ausschalten"
          />
          <strong>Müdigkeits-Wächter</strong>
          <span className="hint">(Standard: aus – nur du schaltest ihn ein)</span>
        </label>

        {watcherOn ? (
          <>
            <span className="hint">
              Schwelle: Augen gelten unter {monitor.threshold.toFixed(2).replace('.', ',')}{' '}
              als geschlossen; Hinweis ab {monitor.closedSeconds.toFixed(1).replace('.', ',')} s,
              danach mindestens 60 s Pause bis zum nächsten Hinweis.
            </span>
            {!(cameraOn && earValue !== null) && (
              <label className="hint">
                Demo-Augenwert (ohne Kamera):{' '}
                <input
                  type="range"
                  min={2}
                  max={40}
                  value={Math.round(demoEar * 100)}
                  aria-label="Demo-Augenwert für den Müdigkeits-Wächter"
                  onChange={(e) => setDemoEar(Number(e.target.value) / 100)}
                />{' '}
                {demoEar.toFixed(2).replace('.', ',')}
              </label>
            )}
            <span className="hint">{monitorSummary(monitor)}</span>
            {reminder && (
              <div
                role="alert"
                style={{
                  background: 'rgba(245, 158, 11, 0.15)',
                  border: '1px solid rgba(245, 158, 11, 0.6)',
                  borderRadius: 6,
                  padding: 8,
                }}
              >
                {reminder}{' '}
                <button className="btn small" onClick={() => setReminder('')}>
                  Verstanden
                </button>
              </div>
            )}
            <span className="hint">
              Ehrlich: Das ist nur ein Hinweis auf geschlossene Augen, keine
              medizinische Diagnose. Nichts wird gespeichert – keine Bilder, keine
              Verläufe, nur Zahlen im Arbeitsspeicher. Ausschalten geht jederzeit
              über den Schalter oben.
            </span>
          </>
        ) : (
          <span className="hint">
            Der Wächter ist aus. Er läuft nur, wenn du ihn einschaltest, und speichert
            nichts – keine Bilder, nur Zahlen.
          </span>
        )}
      </div>
    </div>
  );
}
