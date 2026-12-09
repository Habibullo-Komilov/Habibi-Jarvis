// 1.2.0 (Phase 7): Partikel-Bühne – „Gesicht“ mit Live-Untertiteln und humanoide „Figur“.
// Reine 2D-Zeichnung auf Basis der Shared-Logik (particleFace/particleFigure).
// Zustände: Zuhören pulsiert, Denken strömt, Sprechen formt die Worte als Partikel-Untertitel.
// Demo-Knopf funktioniert ohne Kamera und Mikrofon. Höchstens 30 Bilder/s, Pause bei verstecktem Fenster.
import { useEffect, useRef, useState } from 'react';
import {
  assignTargets,
  captionPhase,
  createSphereParticles,
  demoSentence,
  stepParticles,
  textTargets,
  type FaceCaption,
  type FaceState,
  type Particle
} from '../../shared/particleFace';
import { createFigureParticles, figureBreath, mouthGlow } from '../../shared/particleFigure';
import type { CoreBState } from './CoreB';

export type ParticleMode = 'face' | 'figure';

interface Props {
  mode: ParticleMode;
  state: CoreBState;
  /** Zuletzt gesprochener Text – wird als Partikel-Untertitel geformt. */
  captionText: string;
  say: (t: string) => void;
}

const PARTICLE_COUNT = 5200;

function toFaceState(s: CoreBState): FaceState {
  switch (s) {
    case 'listening':
      return 'listening';
    case 'thinking':
    case 'transcribing':
      return 'thinking';
    case 'speaking':
      return 'speaking';
    default:
      return 'idle';
  }
}

export function ParticleStage({ mode, state, captionText, say }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const captionRef = useRef<FaceCaption | null>(null);
  const [demoMsg, setDemoMsg] = useState('');

  // Neuer gesprochener Text → Untertitel formen lassen
  useEffect(() => {
    const t = captionText.trim();
    if (t) captionRef.current = { text: t.slice(0, 140), shownAt: performance.now(), fadeAfterMs: 5200 };
  }, [captionText]);

  useEffect(() => {
    const el = host.current!;
    const cv = document.createElement('canvas');
    cv.style.width = '100%';
    cv.style.height = '100%';
    cv.style.display = 'block';
    el.appendChild(cv);
    const g = cv.getContext('2d')!;

    let particles: Particle[] = modeRef.current === 'figure' ? createFigureParticles(PARTICLE_COUNT) : createSphereParticles(PARTICLE_COUNT, 1);
    let lastMode = modeRef.current;
    let raf = 0;
    let last = performance.now();
    let lastCaptionKey = '';
    let frame = 0;

    const resize = () => {
      const r = el.getBoundingClientRect();
      cv.width = Math.max(320, Math.floor(r.width));
      cv.height = Math.max(320, Math.floor(r.height));
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      frame++;
      if (frame % 2 === 1) return; // ~30 Bilder/s – sparsam für ARM64
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = now / 1000;
      const m = modeRef.current;
      if (m !== lastMode) {
        // Moduswechsel: Partikel morphieren zur neuen Form
        const targets = m === 'figure' ? createFigureParticles(PARTICLE_COUNT) : createSphereParticles(PARTICLE_COUNT, 1);
        particles = assignTargets(particles, targets.map((p) => ({ x: p.tx, y: p.ty, z: p.tz })));
        lastMode = m;
      }
      const fs = toFaceState(stateRef.current);
      // Untertitel-Ziele im unteren Bereich (nur im Gesicht-Modus)
      const cap = captionRef.current;
      const capKey = cap ? `${cap.text}@${cap.shownAt}` : '';
      if (m === 'face' && cap && capKey !== lastCaptionKey) {
        lastCaptionKey = capKey;
        const targets = textTargets(cap.text, 1.7, 0.42, 18).map((t) => ({ x: t.x, y: t.y - 0.78, z: 0 }));
        particles = assignTargets(particles, targets);
      }
      if (m === 'face' && cap && captionPhase(cap, now) === 'dissolving' && lastCaptionKey !== 'dissolving') {
        lastCaptionKey = 'dissolving';
        particles = assignTargets(particles, createSphereParticles(PARTICLE_COUNT, 1).map((p) => ({ x: p.tx, y: p.ty, z: p.tz })));
      }
      if (m === 'face' && cap && captionPhase(cap, now) === 'gone') {
        captionRef.current = null;
        lastCaptionKey = '';
      }
      particles = stepParticles(particles, dt, fs, time);

      const W = cv.width;
      const H = cv.height;
      g.clearRect(0, 0, W, H);
      const cx = W / 2;
      const cy = H * 0.42;
      const scale = Math.min(W, H) * 0.3;
      const breath = m === 'figure' ? figureBreath(time) : 1;
      const glow = m === 'figure' ? mouthGlow(fs === 'speaking', time) : 0;
      const hue = fs === 'speaking' ? 265 : fs === 'listening' ? 190 : fs === 'thinking' ? 220 : 250;
      for (const p of particles) {
        const depth = 0.55 + (p.z + 1) * 0.22;
        const x = cx + p.x * scale * breath;
        const y = cy - p.y * scale * breath;
        const inMouth = m === 'figure' && Math.abs(p.x) < 0.09 && p.y > 0.3 && p.y < 0.55;
        const a = Math.min(1, depth * (inMouth ? 0.6 + glow * 0.6 : 0.85));
        g.fillStyle = `hsla(${hue}, 85%, ${inMouth && glow > 0 ? 78 : 68}%, ${a.toFixed(2)})`;
        const s = inMouth && glow > 0 ? 2.6 : 1.8;
        g.fillRect(x, y, s, s);
      }
      // Kern-Glühen in der Mitte
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, scale * 0.5);
      grad.addColorStop(0, `hsla(${hue}, 90%, 75%, ${fs === 'speaking' ? 0.28 : 0.14})`);
      grad.addColorStop(1, 'hsla(250, 90%, 70%, 0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, scale * 0.5, 0, Math.PI * 2);
      g.fill();
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.remove();
    };
  }, []);

  function demo() {
    const s = demoSentence();
    captionRef.current = { text: s, shownAt: performance.now(), fadeAfterMs: 5200 };
    say(s);
    setDemoMsg('Demo läuft – die Partikel formen den Satz als Untertitel.');
  }

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} aria-label={mode === 'face' ? 'Partikel-Gesicht mit Live-Untertiteln' : 'Humanoide Partikel-Figur'} />
      <div style={{ position: 'absolute', left: 12, bottom: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
        <button className="btn small" onClick={demo} title="Jarvis spricht einen Demo-Satz – die Partikel formen ihn als Untertitel. Funktioniert ohne Kamera und Mikrofon.">
          ▶ Demo-Satz
        </button>
        {demoMsg && <span className="hint">{demoMsg}</span>}
      </div>
    </div>
  );
}
