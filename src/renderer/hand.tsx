// Teil C – kleines Handsteuerungs-Fenster (immer sichtbar, oben rechts): Kamera + MediaPipe-Gestenerkennung.
// Das Kamerabild bleibt im Arbeitsspeicher dieses Fensters – es wird nie gespeichert oder gesendet.
import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { FaceLandmarker, FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';
import { DwellTracker, GazeSmoother, gazePoint, type GazePoint } from './lib/gaze';
import { twoHandGesture } from '../shared/cosmosHand';
import { MouthController } from '../shared/signConversation';
import {
  CoreGestures,
  HandController,
  VIRTUAL_CAM,
  countFingers,
  fingerCountText,
  handSide,
  palmCenter,
  pickCamera,
  pickControlHand,
  TwoHandGesture,
  pinchCloseness,
  previewState,
  type HandMode,
  type Pt
} from '../shared/handlogic';

/** 0.86: was die Hand im Kern-Modus gerade tut */
const CORE_TEXT: Record<string, string> = {
  'keine Hand': 'keine Hand',
  bereit: 'offene Hand = auseinander · Faust = zusammen · 🤏 = greifen',
  offen: '✋ Explosionsansicht',
  faust: '✊ zusammensetzen',
  greifen: '🤏 gegriffen – Hand bewegen zum Drehen'
};

const MODE_TEXT: Record<HandMode, string> = {
  'keine Hand': '🖐 Hand vor die Kamera halten',
  zeigen: '☝ Zeiger',
  klick: '🤏 Klick',
  ziehen: '🤏 Ziehen',
  scrollen: '✌ Scrollen',
  pause: '⏸ Pause – ✋ 2 s still halten = an · ✊ Faust = aus',
  bestätigen: '👍 Bestätigen … (halten)',
  zurück: '👎 Zurück … (halten)'
};
const LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

/** Arc-Reactor auf der Handfläche: Ringe drehen sich, Strahlen zu den Fingerspitzen, Ladekreis beim ✋-Halten.
 *  Cyan = aktiv, Grau-Rot = Pause. Nur Anzeige im kleinen Vorschaufenster. */
function drawReactor(
  g: CanvasRenderingContext2D,
  lm: { x: number; y: number }[],
  P: (i: number) => number[],
  c: HTMLCanvasElement,
  t: number,
  active: boolean,
  hold: number
) {
  const pc = palmCenter(lm);
  const cx = (1 - pc.x) * c.width;
  const cy = pc.y * c.height;
  const r = Math.max(6, pc.size * c.height * 0.45);
  const col = active ? '80,220,255' : '255,110,110';
  g.save();
  g.shadowColor = `rgba(${col},0.9)`;
  g.shadowBlur = 8;
  // Strahlen zu den Fingerspitzen
  g.strokeStyle = `rgba(${col},0.35)`;
  g.lineWidth = 1;
  for (const i of [4, 8, 12, 16, 20]) {
    const [x, y] = P(i);
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(x, y);
    g.stroke();
  }
  // Kern
  const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r * 0.55);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(1, `rgba(${col},0)`);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(cx, cy, r * 0.55, 0, Math.PI * 2);
  g.fill();
  // Drehende Ringe (Segmente)
  g.strokeStyle = `rgba(${col},0.95)`;
  g.lineWidth = 2;
  const rot = (t / 1000) * (active ? 2.2 : 0.6);
  for (const [rr, dir, n] of [
    [r * 0.8, 1, 3],
    [r, -1, 6]
  ] as const) {
    for (let k = 0; k < n; k++) {
      const a0 = rot * dir + (k * Math.PI * 2) / n;
      g.beginPath();
      g.arc(cx, cy, rr, a0, a0 + (Math.PI * 2) / n - 0.35);
      g.stroke();
    }
  }
  // Ladekreis: ✋ wird gehalten
  if (hold > 0) {
    g.strokeStyle = 'rgba(245,196,81,0.95)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(cx, cy, r * 1.25, -Math.PI / 2, -Math.PI / 2 + hold * Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

/** Vorschau 4:3 wie das Kamerabild (unverzerrt) */
const PREVIEW_W = 352;
const PREVIEW_H = 264;
const FINGERTIPS = [4, 8, 12, 16, 20];

/** Vorschau zeichnen: abgedunkeltes Kamerabild (nur hier im Fenster, nie gespeichert), klares Skelett,
 *  Zielkreuz am Zeigefinger, Pinch-Linie, Klick-Ring, Arc-Reactor und farbiger Zustandsrahmen. */
interface HandView {
  lm: { x: number; y: number }[];
  side: 'L' | 'R' | '?';
  fingers: number;
}

/** Zweite Hand (steuert nicht): volles Skelett in Blauviolett, etwas schwächer */
function drawOtherHand(g: CanvasRenderingContext2D, P: (i: number) => number[]) {
  const line = 'rgba(150,140,255,0.85)';
  g.save();
  g.shadowColor = line;
  g.shadowBlur = 5;
  g.strokeStyle = line;
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (const [a, b] of LINKS) {
    const [ax, ay] = P(a);
    const [bx, by] = P(b);
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  for (let i = 0; i < 21; i++) {
    const [x, y] = P(i);
    const tip = FINGERTIPS.includes(i);
    g.fillStyle = tip ? '#ffffff' : line;
    g.beginPath();
    g.arc(x, y, tip ? 4 : 2.6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/** Schild „L“/„R“ mit Fingerzahl am Handgelenk */
function drawSideTag(g: CanvasRenderingContext2D, P: (i: number) => number[], h: HandView, isCtrl: boolean) {
  const [x, y] = P(0);
  const txt = `${h.side} ${h.fingers}${isCtrl ? ' ☝' : ''}`;
  g.font = '700 13px "Segoe UI", system-ui, sans-serif';
  const w = g.measureText(txt).width + 12;
  const bx = Math.min(Math.max(4, x - w / 2), g.canvas.width - w - 4);
  const by = Math.min(y + 8, g.canvas.height - 24);
  g.fillStyle = 'rgba(2,10,18,0.8)';
  g.fillRect(bx, by, w, 19);
  g.strokeStyle = isCtrl ? '#50dcff' : '#968cff';
  g.lineWidth = 1;
  g.strokeRect(bx, by, w, 19);
  g.fillStyle = isCtrl ? '#50dcff' : '#b4aaff';
  g.fillText(txt, bx + 6, by + 14);
}

function drawPreview(
  g: CanvasRenderingContext2D,
  c: HTMLCanvasElement,
  v: HTMLVideoElement,
  hands: HandView[],
  ctrlIdx: number,
  ctrl: HandController,
  t: number,
  clickAt: number,
  two?: TwoHandGesture
) {
  const W = c.width;
  const H = c.height;
  // Kamerabild gespiegelt (wie ein Spiegel) und abgedunkelt
  g.save();
  g.setTransform(-1, 0, 0, 1, W, 0);
  g.drawImage(v, 0, 0, W, H);
  g.restore();
  g.fillStyle = 'rgba(2, 10, 18, 0.62)';
  g.fillRect(0, 0, W, H);
  const PP = (lm: { x: number; y: number }[]) => (i: number) => [(1 - lm[i].x) * W, lm[i].y * H];
  // Zuerst die zweite Hand (steuert nicht), danach die Steuerhand obendrauf
  hands.forEach((h, i) => {
    if (i !== ctrlIdx) drawOtherHand(g, PP(h.lm));
  });
  const lm = ctrlIdx >= 0 ? hands[ctrlIdx].lm : null;
  let st = previewState(ctrl.mode, !!lm, ctrl.isPaused);
  // Schritt b: Zwei-Hand-Geste überschreibt die Zustandsanzeige
  if (two && two.mode !== 'aus') {
    st =
      two.mode === 'bereit'
        ? { word: 'ZWEI HÄNDE …', color: '#f5c451' }
        : two.mode === 'drehen'
          ? { word: 'DREHEN', color: '#f5c451' }
          : { word: `ZOOM ×${two.totalZoom.toFixed(2).replace('.', ',')}`, color: '#f5c451' };
  }
  if (lm) {
    const P = (i: number) => [(1 - lm[i].x) * W, lm[i].y * H];
    const active = !ctrl.isPaused;
    const line = active ? 'rgba(80,220,255,0.95)' : 'rgba(255,120,120,0.85)';
    // Verbindungen mit Glow
    g.save();
    g.shadowColor = line;
    g.shadowBlur = 6;
    g.strokeStyle = line;
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    for (const [a, b] of LINKS) {
      const [ax, ay] = P(a);
      const [bx, by] = P(b);
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
    }
    // Alle 21 Gelenkpunkte; Fingerspitzen größer und weiß
    for (let i = 0; i < 21; i++) {
      const [x, y] = P(i);
      const tip = FINGERTIPS.includes(i);
      g.fillStyle = tip ? '#ffffff' : line;
      g.beginPath();
      g.arc(x, y, tip ? 4.5 : 3, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
    drawReactor(g, lm, P, c, t, active, ctrl.holdProgress);
    // Pinch-Linie Daumen–Zeigefinger: Cyan (offen) → Gold (geschlossen)
    const k = pinchCloseness(ctrl.pinchRatio);
    const [tx, ty] = P(4);
    const [ix, iy] = P(8);
    const r = Math.round(80 + (245 - 80) * k);
    const gr = Math.round(220 + (196 - 220) * k);
    const b = Math.round(255 + (81 - 255) * k);
    g.strokeStyle = `rgba(${r},${gr},${b},${0.5 + 0.5 * k})`;
    g.lineWidth = 1.5 + 2.5 * k;
    g.beginPath();
    g.moveTo(tx, ty);
    g.lineTo(ix, iy);
    g.stroke();
    // Zielkreuz an der Zeigefingerspitze (dort wird der Mauszeiger geführt)
    const aim = k > 0.99 ? '#f5c451' : active ? '#ffffff' : '#ff8a8a';
    g.save();
    g.strokeStyle = aim;
    g.shadowColor = aim;
    g.shadowBlur = 8;
    g.lineWidth = 2;
    g.beginPath();
    g.arc(ix, iy, 11, 0, Math.PI * 2);
    g.stroke();
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ]) {
      g.beginPath();
      g.moveTo(ix + dx * 6, iy + dy * 6);
      g.lineTo(ix + dx * 17, iy + dy * 17);
      g.stroke();
    }
    // Klick: kurzer goldener Ring, der sich ausdehnt
    const since = t - clickAt;
    if (since >= 0 && since < 350) {
      g.strokeStyle = `rgba(245,196,81,${1 - since / 350})`;
      g.lineWidth = 3;
      g.beginPath();
      g.arc(ix, iy, 12 + since / 12, 0, Math.PI * 2);
      g.stroke();
    }
    g.restore();
  }
  // Schritt b: Linie zwischen den Griffpunkten beider Hände, Ladekreis in der Mitte beim Start
  if (two?.grips) {
    const [a, b] = two.grips;
    const ax = a.x * W,
      ay = a.y * H,
      bx = b.x * W,
      by = b.y * H;
    const mx = (ax + bx) / 2,
      my = (ay + by) / 2;
    g.save();
    g.strokeStyle = 'rgba(245,196,81,0.95)';
    g.shadowColor = '#f5c451';
    g.shadowBlur = 10;
    g.lineWidth = two.active ? 3 : 1.5;
    g.setLineDash(two.active ? [] : [6, 5]);
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
    g.setLineDash([]);
    for (const [x, y] of [
      [ax, ay],
      [bx, by]
    ]) {
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.stroke();
    }
    if (!two.active) {
      g.lineWidth = 3;
      g.beginPath();
      g.arc(mx, my, 14, -Math.PI / 2, -Math.PI / 2 + two.progress * Math.PI * 2);
      g.stroke();
    } else {
      g.fillStyle = '#f5c451';
      g.beginPath();
      g.arc(mx, my, 4, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  // Zustandsrahmen und Zustandswort
  g.strokeStyle = st.color;
  g.lineWidth = 4;
  g.strokeRect(2, 2, W - 4, H - 4);
  g.font = '700 15px "Segoe UI", system-ui, sans-serif';
  const tw = g.measureText(st.word).width;
  g.fillStyle = 'rgba(2,10,18,0.75)';
  g.fillRect(8, 8, tw + 16, 24);
  g.fillStyle = st.color;
  g.fillText(st.word, 16, 26);
  // Schilder L/R an jeder Hand und Fingerzähler oben rechts (verdeckt so kein Handschild), z. B. „L 5 · R 2“
  hands.forEach((h, i) => drawSideTag(g, PP(h.lm), h, i === ctrlIdx));
  if (hands.length) {
    const txt = '✋ ' + fingerCountText(hands);
    g.font = '700 14px "Segoe UI", system-ui, sans-serif';
    const tw2 = g.measureText(txt).width;
    g.fillStyle = 'rgba(2,10,18,0.75)';
    g.fillRect(W - tw2 - 24, 8, tw2 + 16, 24);
    g.fillStyle = '#e8f6ff';
    g.fillText(txt, W - tw2 - 16, 26);
  }
}

function HandApp() {
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState('Kamera und Handerkennung starten …');
  const [mode, setMode] = useState<HandMode>('keine Hand');
  const [fps, setFps] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [ready, setReady] = useState(false);
  const [camName, setCamName] = useState('');
  const [seen, setSeen] = useState(false);
  // 0.94: Steuer-Modus – Maus wirkt nur, wenn aktiv; Not-Aus per ✋/Esc/eigener Maus
  const [armed, setArmed] = useState(false);
  const [armReason, setArmReason] = useState('');
  useEffect(() => {
    void window.jarvis.handArmedGet().then(setArmed).catch(() => undefined);
    return window.jarvis.onHandArmed((on, reason) => {
      setArmed(on);
      setArmReason(on ? '' : (reason ?? ''));
    });
  }, []);
  // 0.86: Kern-Modus – die Hand steuert den Kern in Jarvis statt der Maus
  const coreRef = useRef(false);
  let lastVisualsAt = 0; // 1.1.0: Drossel für Kosmos-Live-Visuals-Landmarks
  const [coreWord, setCoreWord] = useState('');
  // 0.99: Augensteuerung (experimentell) – Statuszeile im Vorschaufenster
  const [gazeWord, setGazeWord] = useState('');
  useEffect(() => {
    void window.jarvis.handCoreModeGet().then((on) => {
      coreRef.current = on;
      setCoreWord(on ? 'bereit' : '');
    });
    return window.jarvis.onHandCoreMode((on) => {
      coreRef.current = on;
      setCoreWord(on ? 'bereit' : '');
    });
  }, []);

  useEffect(() => window.jarvis.onHandNotice((m) => {
    setNotice(m);
    setTimeout(() => setNotice(null), 3000);
  }), []);

  useEffect(() => {
    let stop = false;
    let stream: MediaStream | null = null;
    let rec: GestureRecognizer | null = null;
    let face: FaceLandmarker | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;
    (async () => {
      // Automatischer Test: keine Kamera, Handdaten kommen künstlich aus dem Hauptprozess
      if (new URLSearchParams(location.search).get('sim') === '1') {
        setStatus('Test mit künstlichen Handdaten (keine Kamera)');
        for (const ev of ['mousedown', 'mouseup', 'click', 'wheel'])
          window.addEventListener(ev, (e) => console.log(`HANDDOM ${ev} ${(e as MouseEvent).clientX},${(e as MouseEvent).clientY} ${(e.target as HTMLElement).tagName}`), true);
        return;
      }
      try {
        const s = await window.jarvis.getSettings();
        setPreview(s.handPreview);
        // Startet in Pause: erst ✋ 2 s halten = aktiv, ✊ Faust = sofort wieder Pause
        const ctrl = new HandController({ speed: s.handSpeed, mirror: true, autoOffMs: 60_000, startPaused: true });
        const two = new TwoHandGesture(true);
        const core = new CoreGestures(true);
        let wasCore = false;
        const open = (deviceId?: string) =>
          navigator.mediaDevices.getUserMedia({
            audio: false,
            video: { ...(deviceId ? { deviceId: { exact: deviceId } } : {}), width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } }
          });
        // Ohne feste Wahl: zuerst die Liste prüfen und direkt die eingebaute Laptop-Kamera öffnen –
        // eine Handy-/virtuelle Kamera wird so gar nicht erst eingeschaltet (das hing teils lange)
        const chosen = s.handCameraId || pickCamera(await navigator.mediaDevices.enumerateDevices()) || undefined;
        stream = await open(chosen);
        if (!s.handCameraId && VIRTUAL_CAM.test(stream.getVideoTracks()[0]?.label ?? '')) {
          // Namen waren vorher noch nicht lesbar → jetzt erneut wählen
          const id = pickCamera(await navigator.mediaDevices.enumerateDevices());
          if (id) {
            stream.getTracks().forEach((t) => t.stop());
            stream = await open(id);
          } else console.log('HAND nur Handy-/virtuelle Kamera gefunden');
        }
        if (stop) return;
        const camLabel = stream.getVideoTracks()[0]?.label || 'Kamera';
        setCamName(camLabel.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)/i, ''));
        console.log('HAND Kamera: ' + camLabel);
        const v = video.current!;
        v.srcObject = stream;
        await v.play();
        setStatus('Lade Handerkennung …');
        const fileset = await FilesetResolver.forVisionTasks('jarvisres://mediapipe/wasm');
        const model = new Uint8Array(await window.jarvis.handModel());
        const make = (delegate: 'GPU' | 'CPU') =>
          GestureRecognizer.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: model, delegate }, runningMode: 'VIDEO', numHands: s.handTwoHands ? 2 : 1 });
        try {
          rec = await make('GPU');
        } catch (e) {
          console.log('GPU nicht möglich, nehme CPU:', String(e));
          rec = await make('CPU');
        }
        if (stop) return;
        // 0.99: Augensteuerung (experimentell) – Face Landmarker laden, falls eingeschaltet.
        // Fehlt das Modell (face_landmarker.task), bleibt sie ehrlich „in Vorbereitung“.
        const gazeSmooth = new GazeSmoother();
        const dwell = new DwellTracker();
        const mouth = new MouthController(); // 1.0.0 (Phase 5): Mundsteuerung
        let gazePt: GazePoint | null = null;
        let twoRef: [{ x: number; y: number }, { x: number; y: number }] | null = null;
        if (s.gazeControl || s.mouthControl) {
          try {
            const buf = await (await fetch('jarvisres://mediapipe/face_landmarker.task')).arrayBuffer();
            if (buf.byteLength < 100_000) throw new Error('Modell zu klein');
            face = await FaceLandmarker.createFromOptions(fileset, {
              baseOptions: { modelAssetBuffer: new Uint8Array(buf), delegate: 'CPU' },
              runningMode: 'VIDEO',
              numFaces: 1
            });
            setGazeWord(s.mouthControl ? '👄 Mundsteuerung an (experimentell): Mund auf+zu = Klick, offen halten = Scrollen' : '👁 Augensteuerung an (experimentell): Blickpunkt = Punkt, 1,2 s schauen = Klick');
            console.log('GAZE bereit');
          } catch (e) {
            face = null;
            setGazeWord('👁 Augensteuerung in Vorbereitung (Gesichts-Modell fehlt) – Handsteuerung geht wie gewohnt');
            console.log('GAZE Modell fehlt:', String(e));
          }
        }
        setReady(true);
        setStatus('');
        console.log('HAND bereit');
        // Schleife: 30 Bilder/s – wird der Laptop knapp, automatisch 15 Bilder/s (C6)
        let interval = 33;
        let avg = 0;
        let frames = 0;
        let lastFps = performance.now();
        let statSec = 0;
        let clickAt = -1e9;
        let ctrlWrist: Pt | null = null;
        let maxHands = 0;
        // Teil 3d: zwei Hände Standard – fällt die Bildrate 5 s lang unter 12, automatisch auf eine Hand zurück
        let twoHands = s.handTwoHands;
        let slowSec = 0;
        const tick = () => {
          if (stop || !rec) return;
          const t0 = performance.now();
          if (v.readyState >= 2) {
            const r = rec.recognizeForVideo(v, t0);
            // Bis zu 2 Hände: jede wird angezeigt, aber nur EINE steuert (die Steuerhand bleibt, solange sie im Bild ist)
            const all = (r.landmarks ?? []) as Pt[][];
            const ctrlIdx = pickControlHand(all, ctrlWrist);
            const lm = ctrlIdx >= 0 ? all[ctrlIdx] : null;
            ctrlWrist = lm ? lm[0] : null;
            maxHands = Math.max(maxHands, all.length);
            // Schritt b: Zwei-Hand-Geste (nur wenn die Steuerung aktiv ist, nicht in Pause). Solange sie läuft,
            // ruht die Ein-Hand-Steuerung (kein Zeiger, kein Klick).
            const twoActs = !ctrl.isPaused && all.length >= 2 ? two.update(t0, all) : two.update(t0, []);
            const gesture = r.gestures?.[ctrlIdx]?.[0]?.categoryName ?? 'None';
            const inCore = coreRef.current;
            const acts =
              two.active || two.mode === 'bereit'
                ? [...ctrl.suspend(t0), ...twoActs]
                : inCore
                  ? // 0.86: Kern-Modus – beim Umschalten eine laufende Maus-Aktion sauber beenden, dann nur Kern-Gesten
                    [...(wasCore ? [] : ctrl.suspend(t0)), ...core.update({ t: t0, landmarks: lm, gesture })]
                  : ctrl.update({ t: t0, landmarks: lm, gesture });
            wasCore = inCore;
            if (inCore) setCoreWord(core.mode);
            if (acts.length) window.jarvis.handActions(acts);
            // 1.1.0 (Phase 6): Landmarks für Kosmos-Live-Visuals (Fingerzahl→Form, Pinch→Blüte), gedrosselt
            if (inCore && all.length && t0 - lastVisualsAt > 120) {
              lastVisualsAt = t0;
              window.jarvis.handActions([{ type: 'core', hands: all.slice(0, 2).map((h) => h.map((pt) => ({ x: pt.x, y: pt.y }))) }]);
            }
            // 0.99: Zwei-Hand-Werte anzeigen (reine Funktion twoHandGesture, Steuerung bleibt TwoHandGesture)
            if (two.grips) {
              if (!twoRef && two.mode !== 'aus') twoRef = [{ ...two.grips[0] }, { ...two.grips[1] }];
              if (twoRef) {
                const th = twoHandGesture(two.grips[0], two.grips[1], twoRef[0], twoRef[1]);
                if (two.active) setGazeWord(`✋✋ Zoom ×${th.zoomFactor.toFixed(2).replace('.', ',')} · Drehung ${Math.round((th.rotateRad * 180) / Math.PI)}°`);
              }
            } else twoRef = null;
            // 0.99: Augensteuerung – Blickpunkt schätzen, Verweil-Klick (1,2 s) über die Hand-Aktionen
            if (face && !ctrl.isPaused) {
              try {
                const fr = face.detectForVideo(v, t0);
                const lm = (fr.faceLandmarks?.[0] ?? null) as { x: number; y: number }[] | null;
                gazePt = gazeSmooth.push(gazePoint(lm));
                if (gazePt) {
                  window.jarvis.handActions([{ type: 'move', x: gazePt.x, y: gazePt.y }]);
                  if (dwell.update(t0, gazePt)) {
                    window.jarvis.handActions([{ type: 'click' }]);
                    setGazeWord('👁 Klick (Verweil-Klick)');
                  }
                } else dwell.update(t0, null);
                // 1.0.0 (Phase 5): Mundsteuerung – Öffnung aus den Lippen-Punkten (13/14 innen, 61/291 Mundwinkel)
                if (s.mouthControl && lm && lm[13] && lm[14] && lm[61] && lm[291]) {
                  const vDist = Math.hypot(lm[13].x - lm[14].x, lm[13].y - lm[14].y);
                  const hDist = Math.hypot(lm[61].x - lm[291].x, lm[61].y - lm[291].y) || 1;
                  const openness = Math.max(0, Math.min(1, (vDist / hDist - 0.05) / 0.45));
                  for (const cmd of mouth.feed({ openness, timestampMs: t0 })) {
                    if (cmd.type === 'click') {
                      window.jarvis.handActions([{ type: 'click' }]);
                      setGazeWord('👄 Klick (Mund)');
                    } else if (cmd.type === 'scroll') {
                      window.jarvis.handActions([{ type: 'scroll', dy: Math.round(cmd.amount) }]);
                    }
                  }
                }
              } catch {
                /* einzelnes Bild ohne Gesicht – weiter */
              }
            }
            setMode(ctrl.mode);
            setSeen(!!lm);
            const c = canvas.current;
            if (c) {
              if (acts.some((a) => a.type === 'click')) clickAt = t0;
              const hands = all.map((h, i) => ({ lm: h, side: handSide(r.handedness?.[i]?.[0]?.categoryName), fingers: countFingers(h, r.gestures?.[i]?.[0]?.categoryName) }));
              drawPreview(c.getContext('2d')!, c, v, hands, ctrlIdx, ctrl, t0, clickAt, two);
              // 0.99: Blickpunkt + Verweil-Ladekreis in der Vorschau zeigen
              if (face && gazePt) {
                const g2 = c.getContext('2d')!;
                const gx = gazePt.x * c.width;
                const gy = gazePt.y * c.height;
                g2.save();
                g2.strokeStyle = '#f5c451';
                g2.lineWidth = 2;
                g2.beginPath();
                g2.arc(gx, gy, 10, 0, Math.PI * 2);
                g2.stroke();
                g2.beginPath();
                g2.arc(gx, gy, 14, -Math.PI / 2, -Math.PI / 2 + dwell.progress * Math.PI * 2);
                g2.stroke();
                g2.fillStyle = '#f5c451';
                g2.beginPath();
                g2.arc(gx, gy, 3, 0, Math.PI * 2);
                g2.fill();
                g2.restore();
              }
            }
            frames++;
          }
          const dt = performance.now() - t0;
          avg = avg ? avg * 0.9 + dt * 0.1 : dt;
          interval = avg > 28 ? 66 : 33;
          if (performance.now() - lastFps >= 1000) {
            setFps(frames);
            slowSec = twoHands && frames < 12 ? slowSec + 1 : 0;
            if (twoHands && slowSec >= 5 && rec) {
              twoHands = false;
              void rec.setOptions({ numHands: 1 });
              console.log('HAND Bildrate unter 12 – nur noch eine Hand');
              setStatus('Laptop ist knapp – ich erkenne jetzt nur eine Hand.');
              setTimeout(() => setStatus(''), 6000);
            }
            // alle 10 s Messwerte ins Protokoll (nur Zahlen)
            if (++statSec % 10 === 0) {
              window.jarvis.handActions([{ type: 'stats', fps: frames, ms: Math.round(avg), hands: maxHands }]);
              maxHands = 0;
            }
            frames = 0;
            lastFps = performance.now();
          }
          timer = setTimeout(tick, Math.max(5, interval - dt));
        };
        tick();
      } catch (e) {
        const err = e as Error;
        console.log('HAND Fehler:', err.name, err.message);
        setStatus(
          err.name === 'NotAllowedError'
            ? 'Kein Kamerazugriff (Windows → Datenschutz → Kamera)'
            : err.name === 'NotFoundError' || err.name === 'OverconstrainedError'
              ? 'Keine Kamera gefunden – in ⚙ Einstellungen eine andere wählen'
              : 'Fehler: ' + err.message
        );
      }
    })();
    return () => {
      stop = true;
      if (timer) clearTimeout(timer);
      rec?.close();
      face?.close();
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className="hand-box">
      <div className="hand-head">
        <span className="rec">● KAMERA</span>
        <b>✋ Handsteuerung</b>
        <button onClick={() => window.jarvis.handSet(false)} title="Handsteuerung ausschalten (auch Strg+Alt+H)">
          Aus
        </button>
      </div>
      <div className="hand-lights">
        <span className={'light ' + (camName ? 'on' : 'off')}>{camName ? '● Kamera an' : '○ Kamera …'}</span>
        <span className={'light ' + (ready && seen ? 'hand' : 'off')}>{ready && seen ? '✋ HAND ERKANNT' : '○ keine Hand'}</span>
      </div>
      <div className="hand-arm">
        <span className={'arm-state ' + (armed ? 'on' : 'off')}>{armed ? '🎯 Steuerung AKTIV' : `⏸ Steuerung aus${armReason ? ` (${armReason})` : ''}`}</span>
        <button
          type="button"
          onClick={() => void window.jarvis.handArm(!armed)}
          title={armed ? 'Steuerung sofort stoppen (Not-Aus)' : 'Steuerung ausdrücklich starten – Maus folgt dann der Hand'}
        >
          {armed ? 'Stopp' : 'Steuerung starten'}
        </button>
      </div>
      <div className="hand-mode">{status || notice || (coreWord ? `🌐 Kern-Modus · ${CORE_TEXT[coreWord] ?? coreWord}` : MODE_TEXT[mode])}</div>
      {gazeWord && <div className="hand-mode">{gazeWord}</div>}
      <div className="hand-foot">
        {camName ? camName + ' · ' : ''}Strg+Alt+H = aus{ready ? ` · ${fps} Bilder/s` : ''}
      </div>
      <video ref={video} muted playsInline style={{ display: 'none' }} />
      {preview && <canvas ref={canvas} width={PREVIEW_W} height={PREVIEW_H} className="hand-canvas" />}
    </div>
  );
}

const css = document.createElement('style');
css.textContent = `
html, body { margin: 0; background: #070b12; color: #e8eef5; font: 13px "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; overflow: hidden; user-select: none; -webkit-app-region: drag; }
.hand-box { padding: 8px 12px; border: 1px solid #1c2a3a; border-radius: 12px; height: calc(100vh - 18px); box-sizing: content-box; }
.hand-head { display: flex; align-items: center; gap: 8px; }
.hand-head b { flex: 1; color: #e8eef5; font-weight: 600; }
.hand-head button { -webkit-app-region: no-drag; background: transparent; color: #f04452; border: 1px solid #f04452; border-radius: 8px; padding: 4px 12px; cursor: pointer; }
.rec { color: #f04452; font-size: 11px; font-weight: 600; }
.hand-mode { margin-top: 8px; font-size: 13px; min-height: 20px; color: #e8eef5; }
.hand-lights { display: flex; gap: 8px; margin-top: 8px; }
.light { flex: 1; text-align: center; font-size: 12px; font-weight: 600; padding: 4px; border-radius: 8px; border: 1px solid #1c2a3a; background: #0e1621; }
.light.off { color: #8a97a8; }
.light.on { color: #e8eef5; }
.light.hand { color: #05141a; background: #22d3ee; border-color: #22d3ee; }
.hand-foot { margin-top: 8px; font-size: 11px; color: #8a97a8; }
.hand-arm { display: flex; align-items: center; gap: 8px; margin-top: 8px; }
.arm-state { flex: 1; font-size: 12px; font-weight: 700; }
.arm-state.on { color: #3dffb0; }
.arm-state.off { color: #f5c451; }
.hand-arm button { -webkit-app-region: no-drag; background: #0e1621; color: #e8eef5; border: 1px solid #50dcff; border-radius: 8px; padding: 4px 10px; cursor: pointer; font-weight: 600; }
.hand-canvas { margin-top: 8px; width: ${PREVIEW_W}px; height: ${PREVIEW_H}px; background: #02070c; border-radius: 8px; display: block; }
`;
document.head.appendChild(css);
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HandApp />
  </StrictMode>
);
