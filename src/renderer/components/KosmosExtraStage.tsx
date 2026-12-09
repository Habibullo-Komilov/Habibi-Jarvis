// 1.3.0 (Phase 8): Kosmos-Extra-Bühne – Formen, Foto-zu-Partikel-Display,
// Gehirn, Sync-Ringe, Szenen, Partikel-Katze und Hand-HUD auf einer Canvas-Fläche.
// Alles per Buttons testbar OHNE Kamera und ohne Mikrofon:
// - Bild-Modus: Foto per Datei-Auswahl oder Drag&Drop (bleibt lokal auf dem
//   Gerät, kein Upload), Partikel bauen das Bild sichtbar auf, Rahmen-Wahl
//   Ring/Herz/Rechteck, Farben aus dem Bild, Drehung und Zoom per Regler.
// - Geschenk-Modus: Partikel fliegen zusammen → Bild steht → Textzeile
//   erscheint (Ablauf aus giftBuildPlan). „Als Bild speichern" speichert
//   nur lokal als PNG und nur mit ausdrücklichem Freigabe-Häkchen.
// - Sync-Ringe: Demo-Pegel-Regler; Mikrofon nur optional per Knopf.
// - Hände: Demo-Fingerspitzen; echte Hand-Daten nur als optionales Prop
//   (kommen vom Hauptfenster, wenn die Kamera ausdrücklich an ist).
// Höchstens 30 Bilder/s, Pause bei verstecktem Fenster (sparsam für ARM64).
import { useEffect, useRef, useState } from 'react';
import {
  giftBuildPlan,
  giftPhaseAt,
  imageParticleTargets,
  morphStep,
  shapePoints,
  type ColoredPoint,
  type FrameKind,
  type GiftPlan,
  type ImagePixel,
  type ParticleShape,
  type ShapePoint,
} from '../../shared/particleShapes';
import {
  brainStateForPhase,
  buildBrainNet,
  fireWave,
  type BrainPhase,
} from '../../shared/brainView';
import { ringPulse, smoothLevel } from '../../shared/syncRings';
import {
  sceneParticles,
  stepScene,
  type SceneKind,
  type SceneParticle,
} from '../../shared/sceneModes';
import { CAT_EYES, catAnimation, catPoints } from '../../shared/particleCat';
import {
  bloomFlowers,
  demoFingertips,
  hudRings,
  type Fingertip,
} from '../../shared/handHud';

export type KosmosExtraMode =
  | 'formen'
  | 'bild'
  | 'gehirn'
  | 'ringe'
  | 'szenen'
  | 'katze'
  | 'haende';

interface Props {
  /** Echte Fingerspitzen vom Hauptfenster (nur bei eingeschalteter Kamera). */
  fingertips?: Fingertip[] | null;
  /** Echter Sprach-Pegel 0..1, falls vorhanden – sonst Demo-Regler. */
  voiceLevel?: number | null;
}

const PARTICLE_COUNT = 1600;
const BRAIN_NODES = 140;
const IMAGE_SAMPLE_SIZE = 140;

const MODE_LABELS: Record<KosmosExtraMode, string> = {
  formen: 'Formen',
  bild: 'Bild',
  gehirn: 'Gehirn',
  ringe: 'Sync-Ringe',
  szenen: 'Szenen',
  katze: 'Katze',
  haende: 'Hände',
};

const SHAPE_LABELS: Record<ParticleShape, string> = {
  herz: 'Herz',
  mond: 'Mond',
  blume: 'Blume',
  wort: 'Wort',
};

const FRAME_LABELS: Record<FrameKind, string> = {
  ring: 'Ring',
  herz: 'Herz',
  rechteck: 'Rechteck',
};

const SCENE_LABELS: Record<SceneKind, string> = {
  schnee: 'Schnee',
  regen: 'Regen',
  sterne: 'Sterne',
};

export function KosmosExtraStage({ fingertips = null, voiceLevel = null }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<KosmosExtraMode>('formen');
  const [shape, setShape] = useState<ParticleShape>('herz');
  const [word, setWord] = useState('Sabr');
  const [brainPhase, setBrainPhase] = useState<BrainPhase>('thinking');
  const [scene, setScene] = useState<SceneKind>('schnee');
  const [demoLevel, setDemoLevel] = useState(0.4);
  const [micOn, setMicOn] = useState(false);
  const [micMsg, setMicMsg] = useState('');
  const [handStyle, setHandStyle] = useState<'ringe' | 'blueten'>('ringe');
  // Bild-Modus
  const [frame, setFrame] = useState<FrameKind>('rechteck');
  const [rotationDeg, setRotationDeg] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [giftOn, setGiftOn] = useState(false);
  const [giftText, setGiftText] = useState('Für dich');
  const [saveConsent, setSaveConsent] = useState(false);
  const [imageMsg, setImageMsg] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [hasImage, setHasImage] = useState(false);

  // Werte für die Zeichen-Schleife (ohne Neuaufbau des Effekts).
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const shapeRef = useRef(shape);
  shapeRef.current = shape;
  const wordRef = useRef(word);
  wordRef.current = word;
  const brainPhaseRef = useRef(brainPhase);
  brainPhaseRef.current = brainPhase;
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const demoLevelRef = useRef(demoLevel);
  demoLevelRef.current = demoLevel;
  const handStyleRef = useRef(handStyle);
  handStyleRef.current = handStyle;
  const fingertipsRef = useRef(fingertips);
  fingertipsRef.current = fingertips;
  const voiceLevelRef = useRef(voiceLevel);
  voiceLevelRef.current = voiceLevel;
  const frameRef = useRef(frame);
  frameRef.current = frame;
  const rotationRef = useRef(rotationDeg);
  rotationRef.current = rotationDeg;
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const giftOnRef = useRef(giftOn);
  giftOnRef.current = giftOn;
  const giftTextRef = useRef(giftText);
  giftTextRef.current = giftText;

  // Bilddaten (lokal): Pixel des gewählten Fotos + berechnete Ziele.
  const pixelsRef = useRef<{ pixels: ImagePixel[]; width: number; height: number } | null>(null);
  const imageTargetsRef = useRef<ColoredPoint[] | null>(null);
  const imageVersionRef = useRef(0);
  // Geschenk-Ablauf: Startzeit und Startpositionen der Partikel.
  const giftStartRef = useRef<number | null>(null);
  const giftFromRef = useRef<ShapePoint[] | null>(null);
  const giftPlanRef = useRef<GiftPlan>(giftBuildPlan('Für dich'));
  // Mikrofon-Pegel (nur nach ausdrücklichem Knopf-Klick aktiv).
  const micLevelRef = useRef(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);

  useEffect(() => {
    const el = host.current!;
    const cv = document.createElement('canvas');
    cv.style.width = '100%';
    cv.style.height = '100%';
    cv.style.display = 'block';
    el.appendChild(cv);
    canvasRef.current = cv;
    const g = cv.getContext('2d')!;

    // Partikel-Zustand für Formen/Bild/Katze (Morphing).
    let particles: ShapePoint[] = shapePoints('herz', undefined, PARTICLE_COUNT).map(
      (p) => ({ x: p.x * 0.2, y: p.y * 0.2 }),
    );
    let targets: ShapePoint[] = shapePoints('herz', undefined, PARTICLE_COUNT);
    let coloredTargets: ColoredPoint[] | null = null;
    let morphT = 0;
    let lastKey = 'formen:herz:';

    const brain = buildBrainNet(BRAIN_NODES, 42);
    let sceneState: SceneParticle[] = sceneParticles('schnee', 220, 7);
    let lastScene: SceneKind = 'schnee';
    let ringLevel = 0;

    let raf = 0;
    let last = performance.now();
    let frameCount = 0;

    const resize = () => {
      const r = el.getBoundingClientRect();
      cv.width = Math.max(320, Math.floor(r.width));
      cv.height = Math.max(320, Math.floor(r.height));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    /** Verstreute Startpositionen auf einem Außenring (fürs Zusammenfliegen). */
    const scattered = (): ShapePoint[] =>
      Array.from({ length: PARTICLE_COUNT }, (_, i) => {
        const a = (i / PARTICLE_COUNT) * Math.PI * 2 + (i % 7) * 0.13;
        const r = 0.85 + ((i * 37) % 10) / 60;
        return { x: Math.cos(a) * r, y: Math.sin(a) * r };
      });

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      frameCount++;
      if (frameCount % 2 === 1) return; // ~30 Bilder/s
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      const m = modeRef.current;

      const W = cv.width;
      const H = cv.height;
      g.clearRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H / 2;
      const scale = Math.min(W, H) * 0.42;
      const toPx = (p: ShapePoint) => ({ x: cx + p.x * scale, y: cy - p.y * scale });

      if (m === 'formen' || m === 'bild' || m === 'katze') {
        // Zielwechsel erkennen (Modus, Form, Wort, Bild, Rahmen).
        const key =
          m === 'katze'
            ? 'katze'
            : m === 'bild'
              ? `bild:${imageVersionRef.current}:${frameRef.current}`
              : `formen:${shapeRef.current}:${wordRef.current}`;
        if (key !== lastKey) {
          lastKey = key;
          morphT = 0;
          if (m === 'katze') {
            targets = catPoints(PARTICLE_COUNT);
            coloredTargets = null;
          } else if (m === 'bild') {
            coloredTargets = imageTargetsRef.current;
            targets = coloredTargets ?? [];
          } else {
            targets = shapePoints(shapeRef.current, wordRef.current, PARTICLE_COUNT);
            coloredTargets = null;
          }
        }

        if (m === 'bild' && targets.length === 0) {
          // Kein Foto gewählt: ehrlicher Hinweis direkt auf der Fläche.
          g.fillStyle = 'hsla(230, 40%, 80%, 0.85)';
          g.font = '15px system-ui, sans-serif';
          g.textAlign = 'center';
          g.fillText('Foto hierher ziehen oder links eine Datei wählen.', cx, cy - 8);
          g.fillText('Das Foto bleibt nur auf diesem Gerät.', cx, cy + 16);
        } else {
          // Geschenk-Ablauf oder normales Morphing.
          let textAlpha = 0;
          const giftRunning =
            m === 'bild' && giftOnRef.current && giftStartRef.current !== null;
          if (giftRunning) {
            const elapsed = now - giftStartRef.current!;
            const { phase, progress } = giftPhaseAt(giftPlanRef.current, elapsed);
            if (phase.id === 'sammeln') {
              const from = giftFromRef.current ?? scattered();
              particles = morphStep(from, targets, progress);
            } else {
              particles = morphStep(particles, targets, 1);
              textAlpha =
                phase.id === 'text' ? progress : phase.id === 'fertig' ? 1 : 0;
            }
          } else {
            morphT = Math.min(1, morphT + dt * 0.7);
            particles = morphStep(particles, targets, morphT);
            if (m === 'bild' && giftOnRef.current) textAlpha = 1; // Vorschau ohne Ablauf
          }

          // Drehung + Zoom nur im Bild-Modus.
          const angle = m === 'bild' ? (rotationRef.current * Math.PI) / 180 : 0;
          const cosA = Math.cos(angle);
          const sinA = Math.sin(angle);
          const zoomF = m === 'bild' ? zoomRef.current : 1;
          const anim = m === 'katze' ? catAnimation(time) : null;

          particles.forEach((p, i) => {
            const breath = anim ? anim.breath : 1;
            const tailSwing =
              anim &&
              targets[i] &&
              'part' in targets[i]! &&
              (targets[i] as { part?: string }).part === 'schwanz'
                ? anim.tailAngle * 0.12
                : 0;
            const x0 = p.x * breath + tailSwing;
            const y0 = p.y * breath;
            const xr = (x0 * cosA - y0 * sinA) * zoomF;
            const yr = (x0 * sinA + y0 * cosA) * zoomF;
            const px = toPx({ x: xr, y: yr });
            if (coloredTargets) {
              const c = coloredTargets[i % coloredTargets.length]!;
              g.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
            } else {
              g.fillStyle =
                m === 'katze' ? 'hsla(32, 90%, 68%, 0.9)' : 'hsla(265, 85%, 72%, 0.9)';
            }
            g.fillRect(px.x, px.y, 2, 2);
          });

          // Rahmen-Hinweis beim Ring (feine Linien am Ringband).
          if (m === 'bild' && frameRef.current === 'ring') {
            g.strokeStyle = 'hsla(230, 50%, 75%, 0.25)';
            g.lineWidth = 1;
            for (const r of [0.5, 0.95]) {
              g.beginPath();
              g.arc(cx, cy, r * scale * zoomF, 0, Math.PI * 2);
              g.stroke();
            }
          }

          if (anim) {
            // Augen: Höhe folgt eyeOpen (Blinzeln).
            g.fillStyle = 'hsla(210, 90%, 85%, 0.95)';
            for (const eye of CAT_EYES) {
              const px = toPx({ x: eye.x * anim.breath, y: eye.y * anim.breath });
              const h = Math.max(0.6, 5 * anim.eyeOpen);
              g.fillRect(px.x - 2.5, px.y - h / 2, 5, h);
            }
          }

          // Geschenk-Textzeile unter dem Bild (erscheint erst nach dem Aufbau).
          if (m === 'bild' && textAlpha > 0) {
            g.font = `600 ${Math.max(14, Math.round(scale * 0.17))}px system-ui, sans-serif`;
            g.textAlign = 'center';
            g.fillStyle = `hsla(265, 85%, 82%, ${textAlpha.toFixed(2)})`;
            g.fillText(giftPlanRef.current.text, cx, cy + scale * 1.3);
          }
        }
      } else if (m === 'gehirn') {
        const params = brainStateForPhase(brainPhaseRef.current);
        const acts = fireWave(brain, params.intensity, time, params.speed);
        g.lineWidth = 1;
        for (const e of brain.edges) {
          const a = brain.nodes[e.a]!;
          const b = brain.nodes[e.b]!;
          const strength = Math.max(acts[e.a]!, acts[e.b]!);
          const pa = toPx(a);
          const pb = toPx(b);
          g.strokeStyle = `hsla(220, 80%, 65%, ${(0.06 + strength * 0.35).toFixed(2)})`;
          g.beginPath();
          g.moveTo(pa.x, pa.y);
          g.lineTo(pb.x, pb.y);
          g.stroke();
        }
        brain.nodes.forEach((node, i) => {
          const act = acts[i]!;
          const px = toPx(node);
          g.fillStyle = `hsla(${215 + act * 40}, 90%, ${55 + act * 30}%, ${(0.35 + act * 0.65).toFixed(2)})`;
          g.beginPath();
          g.arc(px.x, px.y, 1.6 + act * 2.6, 0, Math.PI * 2);
          g.fill();
        });
      } else if (m === 'ringe') {
        const rawLevel =
          voiceLevelRef.current ??
          (micStreamRef.current ? micLevelRef.current : demoLevelRef.current);
        ringLevel = smoothLevel(ringLevel, rawLevel, 0.25);
        for (const ring of ringPulse(ringLevel, time, 5)) {
          g.strokeStyle = `hsla(190, 90%, 70%, ${ring.alpha.toFixed(2)})`;
          g.lineWidth = 2.5;
          g.beginPath();
          g.arc(cx, cy, ring.radius * scale * 1.6, 0, Math.PI * 2);
          g.stroke();
        }
        g.fillStyle = 'hsla(190, 90%, 80%, 0.9)';
        g.beginPath();
        g.arc(cx, cy, 4 + ringLevel * 8, 0, Math.PI * 2);
        g.fill();
      } else if (m === 'szenen') {
        if (sceneRef.current !== lastScene) {
          lastScene = sceneRef.current;
          sceneState = sceneParticles(lastScene, lastScene === 'sterne' ? 260 : 220, 7);
        }
        sceneState = stepScene(sceneState, dt, lastScene);
        for (const p of sceneState) {
          const px = toPx(p);
          if (lastScene === 'regen') {
            g.strokeStyle = `hsla(205, 85%, 75%, ${p.alpha.toFixed(2)})`;
            g.lineWidth = 1.4;
            g.beginPath();
            g.moveTo(px.x, px.y);
            g.lineTo(px.x - 3, px.y - 12 - p.speed * 10);
            g.stroke();
          } else {
            g.fillStyle =
              lastScene === 'sterne'
                ? `hsla(48, 95%, 82%, ${p.alpha.toFixed(2)})`
                : `hsla(210, 60%, 92%, ${p.alpha.toFixed(2)})`;
            g.beginPath();
            g.arc(px.x, px.y, Math.max(1, p.size * scale * 0.6), 0, Math.PI * 2);
            g.fill();
          }
        }
      } else if (m === 'haende') {
        const tips = fingertipsRef.current ?? demoFingertips(time);
        if (handStyleRef.current === 'ringe') {
          for (const ring of hudRings(tips, time)) {
            const px = toPx(ring);
            g.strokeStyle = ring.color;
            g.globalAlpha = ring.alpha;
            g.lineWidth = 2;
            g.beginPath();
            g.arc(px.x, px.y, ring.radius * scale, 0, Math.PI * 2);
            g.stroke();
            g.beginPath();
            g.arc(px.x, px.y, ring.radius * scale * 0.55, 0, Math.PI * 2);
            g.stroke();
            g.globalAlpha = 1;
          }
        } else {
          for (const flower of bloomFlowers(tips, time)) {
            g.fillStyle = flower.color;
            for (const p of flower.particles) {
              const px = toPx(p);
              g.globalAlpha = 0.55 + flower.openness * 0.45;
              g.fillRect(px.x, px.y, 2.4, 2.4);
            }
            g.globalAlpha = 1;
          }
        }
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.remove();
      canvasRef.current = null;
    };
  }, []);

  /** Berechnet die Bild-Ziele neu (nach Foto- oder Rahmen-Wechsel). */
  function recomputeImageTargets(nextFrame: FrameKind) {
    const data = pixelsRef.current;
    if (!data) return;
    const pts = imageParticleTargets(
      data.pixels,
      data.width,
      data.height,
      PARTICLE_COUNT,
      nextFrame,
    );
    imageTargetsRef.current = pts.length > 0 ? pts : null;
    imageVersionRef.current += 1;
    setHasImage(pts.length > 0);
    setImageMsg(
      pts.length > 0
        ? `Bild bereit: ${pts.length} Partikel im Rahmen „${FRAME_LABELS[nextFrame]}". Das Foto bleibt nur auf diesem Gerät.`
        : 'In diesem Rahmen hat das Bild zu wenige helle Stellen. Bitte anderen Rahmen oder helleres Foto wählen.',
    );
  }

  // Foto lokal laden: Datei bleibt auf dem Gerät, kein Upload.
  function onImageFile(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setImageMsg('Das ist keine Bilddatei. Bitte ein Foto wählen.');
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const off = document.createElement('canvas');
      off.width = IMAGE_SAMPLE_SIZE;
      off.height = IMAGE_SAMPLE_SIZE;
      const og = off.getContext('2d')!;
      og.drawImage(img, 0, 0, IMAGE_SAMPLE_SIZE, IMAGE_SAMPLE_SIZE);
      const data = og.getImageData(0, 0, IMAGE_SAMPLE_SIZE, IMAGE_SAMPLE_SIZE).data;
      const pixels: ImagePixel[] = [];
      for (let i = 0; i < data.length; i += 4) {
        pixels.push({ r: data[i]!, g: data[i + 1]!, b: data[i + 2]!, a: data[i + 3]! });
      }
      URL.revokeObjectURL(url);
      pixelsRef.current = { pixels, width: IMAGE_SAMPLE_SIZE, height: IMAGE_SAMPLE_SIZE };
      giftStartRef.current = null;
      setMode('bild');
      recomputeImageTargets(frameRef.current);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setImageMsg('Das Bild konnte nicht gelesen werden.');
    };
    img.src = url;
  }

  function onFrameChange(next: FrameKind) {
    setFrame(next);
    recomputeImageTargets(next);
  }

  /** Geschenk-Ablauf starten: Partikel fliegen zusammen, dann Text. */
  function playGift() {
    giftPlanRef.current = giftBuildPlan(giftTextRef.current);
    giftFromRef.current = Array.from({ length: PARTICLE_COUNT }, (_, i) => {
      const a = (i / PARTICLE_COUNT) * Math.PI * 2 + (i % 7) * 0.13;
      const r = 0.85 + ((i * 37) % 10) / 60;
      return { x: Math.cos(a) * r, y: Math.sin(a) * r };
    });
    giftStartRef.current = performance.now();
  }

  // Speichern nur mit Freigabe-Häkchen; Download bleibt lokal auf dem Gerät.
  function saveImage() {
    const cv = canvasRef.current;
    if (!cv || !saveConsent) return;
    const out = document.createElement('canvas');
    out.width = cv.width;
    out.height = cv.height;
    const og = out.getContext('2d')!;
    og.fillStyle = '#0b0f1e';
    og.fillRect(0, 0, out.width, out.height);
    og.drawImage(cv, 0, 0);
    const link = document.createElement('a');
    link.href = out.toDataURL('image/png');
    link.download = 'habibi-jarvis-bild.png';
    link.click();
    setSaveMsg('Bild wurde lokal als PNG gespeichert (Download auf diesem Gerät).');
  }

  // Mikrofon nur nach ausdrücklichem Klick; jederzeit wieder abschaltbar.
  async function toggleMic() {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      await micCtxRef.current?.close().catch(() => undefined);
      micCtxRef.current = null;
      micLevelRef.current = 0;
      setMicOn(false);
      setMicMsg('Mikrofon aus. Der Demo-Regler steuert die Ringe.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const ctx = new AudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const buf = new Uint8Array(analyser.frequencyBinCount);
      const readLevel = () => {
        if (!micStreamRef.current) return;
        analyser.getByteTimeDomainData(buf);
        let sum = 0;
        for (const v of buf) sum += Math.abs(v - 128) / 128;
        micLevelRef.current = Math.min(1, (sum / buf.length) * 3);
        requestAnimationFrame(readLevel);
      };
      micStreamRef.current = stream;
      micCtxRef.current = ctx;
      setMicOn(true);
      setMicMsg('Mikrofon an – die Ringe folgen deiner Stimme. Nichts wird aufgenommen oder gespeichert.');
      readLevel();
    } catch {
      setMicMsg('Mikrofon nicht verfügbar oder nicht erlaubt. Der Demo-Regler funktioniert weiter.');
    }
  }

  return (
    <div
      style={{ position: 'relative', width: '100%', height: '100%' }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        onImageFile(e.dataTransfer.files?.[0]);
      }}
    >
      <div
        ref={host}
        style={{
          position: 'absolute',
          inset: 0,
          outline: dragOver ? '2px dashed rgba(167, 139, 250, 0.9)' : undefined,
          outlineOffset: -6,
        }}
        aria-label="Kosmos-Extra-Bühne mit Formen, Bild, Gehirn, Ringen, Szenen, Katze und Hand-HUD"
      />
      <div
        style={{
          position: 'absolute',
          left: 12,
          top: 12,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          maxWidth: 350,
        }}
      >
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(Object.keys(MODE_LABELS) as KosmosExtraMode[]).map((m) => (
            <button
              key={m}
              className="btn small"
              onClick={() => setMode(m)}
              aria-pressed={mode === m}
              style={mode === m ? { outline: '2px solid currentColor' } : undefined}
            >
              {MODE_LABELS[m]}
            </button>
          ))}
        </div>

        {mode === 'formen' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(Object.keys(SHAPE_LABELS) as ParticleShape[]).map((s) => (
                <button
                  key={s}
                  className="btn small"
                  onClick={() => setShape(s)}
                  aria-pressed={shape === s}
                >
                  {SHAPE_LABELS[s]}
                </button>
              ))}
            </div>
            {shape === 'wort' && (
              <label className="hint">
                Wort:{' '}
                <input
                  value={word}
                  onChange={(e) => setWord(e.target.value.slice(0, 18))}
                  aria-label="Wort für die Partikel-Form"
                  style={{ width: 140 }}
                />
              </label>
            )}
          </div>
        )}

        {mode === 'bild' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="hint">
              Foto wählen (lokal, kein Upload) – oder hierher ziehen:{' '}
              <input
                type="file"
                accept="image/*"
                aria-label="Foto für das Partikel-Bild wählen"
                onChange={(e) => onImageFile(e.target.files?.[0])}
              />
            </label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(Object.keys(FRAME_LABELS) as FrameKind[]).map((f) => (
                <button
                  key={f}
                  className="btn small"
                  onClick={() => onFrameChange(f)}
                  aria-pressed={frame === f}
                >
                  {FRAME_LABELS[f]}
                </button>
              ))}
            </div>
            <label className="hint">
              Drehung:{' '}
              <input
                type="range"
                min={-180}
                max={180}
                value={rotationDeg}
                aria-label="Drehung des Partikel-Bilds in Grad"
                onChange={(e) => setRotationDeg(Number(e.target.value))}
              />{' '}
              {rotationDeg}°
            </label>
            <label className="hint">
              Zoom:{' '}
              <input
                type="range"
                min={50}
                max={200}
                value={Math.round(zoom * 100)}
                aria-label="Zoom des Partikel-Bilds"
                onChange={(e) => setZoom(Number(e.target.value) / 100)}
              />{' '}
              {Math.round(zoom * 100)} %
            </label>
            <label className="hint" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={giftOn}
                onChange={(e) => {
                  setGiftOn(e.target.checked);
                  if (!e.target.checked) giftStartRef.current = null;
                }}
                aria-label="Geschenk-Modus ein- oder ausschalten"
              />
              Geschenk-Modus (Bild baut sich auf, dann Textzeile)
            </label>
            {giftOn && (
              <>
                <label className="hint">
                  Textzeile:{' '}
                  <input
                    value={giftText}
                    onChange={(e) => setGiftText(e.target.value.slice(0, 60))}
                    aria-label="Textzeile für den Geschenk-Modus"
                    style={{ width: 180 }}
                  />
                </label>
                <button className="btn small" onClick={playGift} disabled={!hasImage}>
                  ▶ Geschenk abspielen
                </button>
              </>
            )}
            <label className="hint" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={saveConsent}
                onChange={(e) => setSaveConsent(e.target.checked)}
                aria-label="Freigabe zum lokalen Speichern des Bilds"
              />
              Ich möchte dieses Bild auf meinem Gerät speichern.
            </label>
            <button
              className="btn small"
              onClick={saveImage}
              disabled={!saveConsent || !hasImage}
              title="Speichert die aktuelle Ansicht als PNG auf diesem Gerät – nur mit Freigabe-Häkchen."
            >
              Als Bild speichern
            </button>
            {imageMsg && <span className="hint">{imageMsg}</span>}
            {saveMsg && <span className="hint">{saveMsg}</span>}
          </div>
        )}

        {mode === 'gehirn' && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(
              [
                ['idle', 'Ruhe'],
                ['thinking', 'Denken'],
                ['speaking', 'Sprechen'],
              ] as [BrainPhase, string][]
            ).map(([phase, label]) => (
              <button
                key={phase}
                className="btn small"
                onClick={() => setBrainPhase(phase)}
                aria-pressed={brainPhase === phase}
              >
                {label}
              </button>
            ))}
            <span className="hint">Stilisierte Anzeige von Jarvis' Zustand – kein echtes Gehirnmodell.</span>
          </div>
        )}

        {mode === 'ringe' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="hint">
              Demo-Pegel:{' '}
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(demoLevel * 100)}
                aria-label="Demo-Lautstärke für die Sync-Ringe"
                onChange={(e) => setDemoLevel(Number(e.target.value) / 100)}
              />
            </label>
            <button className="btn small" onClick={toggleMic}>
              {micOn ? 'Mikrofon aus' : 'Mikrofon nutzen (optional)'}
            </button>
            {micMsg && <span className="hint">{micMsg}</span>}
          </div>
        )}

        {mode === 'szenen' && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {(Object.keys(SCENE_LABELS) as SceneKind[]).map((s) => (
              <button
                key={s}
                className="btn small"
                onClick={() => setScene(s)}
                aria-pressed={scene === s}
              >
                {SCENE_LABELS[s]}
              </button>
            ))}
          </div>
        )}

        {mode === 'katze' && (
          <span className="hint">
            Abstrakte Partikel-Katze: Sie blinzelt, wedelt mit dem Schwanz und atmet.
          </span>
        )}

        {mode === 'haende' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn small"
                onClick={() => setHandStyle('ringe')}
                aria-pressed={handStyle === 'ringe'}
              >
                HUD-Ringe
              </button>
              <button
                className="btn small"
                onClick={() => setHandStyle('blueten')}
                aria-pressed={handStyle === 'blueten'}
              >
                Blüten
              </button>
            </div>
            <span className="hint">
              {fingertips
                ? 'Echte Hand-Daten vom Hauptfenster (Kamera ist an).'
                : 'Demo-Hand ohne Kamera. Echte Hand-Daten erscheinen nur bei eingeschalteter Kamera.'}
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
