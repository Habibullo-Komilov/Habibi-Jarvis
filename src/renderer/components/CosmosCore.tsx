// 0.93: Lebendiger Kosmos – Sonne mit Korona, kreisende Planeten, Sternenfeld (2D-Zeichnung, sparsam für ARM64).
// Zustände: Zuhören pulsiert mit dem Mikrofonpegel · Denken dreht schneller · Sprechen sendet Wellen.
// Reduzierte Bewegung (Windows-Einstellung) wird respektiert; höchstens 30 Bilder/s, nichts bei verstecktem Fenster.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { audioMeters } from '../lib/audioLevels';
import { viewBus } from '../lib/viewBus';
import { applyCosmosView, COSMOS_VIEW_DEFAULT, type CosmosView } from '../../shared/cosmosHand';
import { computeVisualFrame, initialVisualState, shapeLabel, toShaderUniforms, type HandLandmarks, type KosmosShape, type VisualState } from '../../shared/kosmosVisuals';
import type { CoreBState } from './CoreB';

interface Star {
  x: number;
  y: number;
  r: number;
  tw: number;
}
interface Planet {
  orbit: number; // relativ zum Sonnenradius
  size: number;
  speed: number;
  phase: number;
  color: string;
  ring?: boolean;
}

const PLANETS: Planet[] = [
  { orbit: 1.9, size: 0.10, speed: 0.55, phase: 0.4, color: '#7dd3fc' },
  { orbit: 2.5, size: 0.14, speed: 0.38, phase: 2.4, color: '#fbbf24' },
  { orbit: 3.1, size: 0.12, speed: 0.27, phase: 4.2, color: '#34d399' },
  { orbit: 3.7, size: 0.16, speed: 0.19, phase: 1.2, color: '#c4b5fd', ring: true }
];

export function CosmosCore({ state }: { state: CoreBState }) {
  const host = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  // 0.96: Kosmos per Hand steuern (nur im Steuer-Modus – die Hand-Engine sendet nur dann view-Änderungen)
  const viewRef = useRef<CosmosView>({ ...COSMOS_VIEW_DEFAULT });
  useEffect(
    () =>
      viewBus.on((v) => {
        viewRef.current = applyCosmosView(viewRef.current, {
          dragDx: v.turn?.dx,
          dragDy: v.turn?.dy,
          zoomFactor: v.zoom,
          rotateRad: v.rotate
        });
      }),
    []
  );

  useEffect(() => {
    const el = host.current!;
    const cv = document.createElement('canvas');
    cv.style.width = '100%';
    cv.style.height = '100%';
    cv.style.display = 'block';
    el.appendChild(cv);
    const g = cv.getContext('2d')!;
    let W = 0;
    let H = 0;
    let DPR = 1;
    const resize = () => {
      DPR = Math.min(1.5, window.devicePixelRatio || 1);
      W = cv.width = Math.max(1, el.clientWidth * DPR);
      H = cv.height = Math.max(1, el.clientHeight * DPR);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const stars: Star[] = Array.from({ length: 140 }, () => ({ x: Math.random(), y: Math.random(), r: 0.5 + Math.random() * 1.4, tw: Math.random() * Math.PI * 2 }));
    // Granulation der Sonne: feste Punkte auf der Scheibe, die langsam wandern
    const grains = Array.from({ length: 90 }, () => {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * 0.92;
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.04 + Math.random() * 0.09, ph: Math.random() * Math.PI * 2 };
    });

    let raf = 0;
    let last = 0;
    let t = 0;
    let level = 0;
    let waves: { r: number; a: number }[] = [];
    let waveTimer = 0;

    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      const dtMs = now - last;
      if (!reduced && dtMs < 33) return; // höchstens ~30 Bilder/s
      const dt = Math.min(0.1, dtMs / 1000 || 0.033);
      last = now;
      const st = stateRef.current;
      const speedMul = st === 'thinking' || st === 'transcribing' ? 2.2 : st === 'speaking' ? 1.4 : 1;
      if (!reduced) t += dt * speedMul;

      // Pegel: Mikrofon beim Zuhören, Stimme beim Sprechen
      const target =
        st === 'listening' && audioMeters.mic.active
          ? audioMeters.mic.read(dt).level
          : st === 'speaking' && audioMeters.voice.active
            ? audioMeters.voice.read(dt).level
            : st === 'listening'
              ? 0.25 + 0.2 * Math.sin(t * 3)
              : st === 'speaking'
                ? 0.35 + 0.3 * Math.abs(Math.sin(t * 6) * Math.sin(t * 2.3))
                : 0.08;
      level += (Math.max(0, Math.min(1, target)) - level) * Math.min(1, dt * 10);

      const cx = W / 2;
      const cy = H / 2;
      const view = viewRef.current;
      const R = Math.min(W, H) * 0.16 * view.zoom; // Sonnenradius (Hand-Zoom)
      g.clearRect(0, 0, W, H);

      // Sternenfeld
      for (const s of stars) {
        const a = 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.5 + s.tw));
        g.globalAlpha = a;
        g.fillStyle = '#cfe9ff';
        g.beginPath();
        g.arc(s.x * W, s.y * H, s.r * DPR, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;

      // Umlaufbahnen (Ellipse, leicht geneigt = 3D-Eindruck)
      const tilt = Math.max(0.08, Math.min(0.95, 0.32 + view.tilt * 0.45)); // Hand-Neigung
      for (const p of PLANETS) {
        g.strokeStyle = 'rgba(125,211,252,0.16)';
        g.lineWidth = DPR;
        g.beginPath();
        g.ellipse(cx, cy, R * p.orbit, R * p.orbit * tilt, -0.18 + view.yaw, 0, Math.PI * 2);
        g.stroke();
      }

      // Sprech-Wellen
      if (st === 'speaking' && !reduced) {
        waveTimer -= dt;
        if (waveTimer <= 0) {
          waves.push({ r: R * 1.15, a: 0.35 + level * 0.4 });
          waveTimer = 0.55;
        }
      }
      waves = waves.filter((w) => w.a > 0.02);
      for (const w of waves) {
        if (!reduced) {
          w.r += dt * R * 2.4;
          w.a *= Math.pow(0.35, dt);
        }
        g.strokeStyle = `rgba(255,190,90,${w.a.toFixed(3)})`;
        g.lineWidth = 1.6 * DPR;
        g.beginPath();
        g.ellipse(cx, cy, w.r, w.r * 0.55, -0.18, 0, Math.PI * 2);
        g.stroke();
      }

      // Korona: drehende Strahlen, beim Zuhören mit Pegel
      const pulse = 1 + level * 0.22 + (st === 'listening' ? 0.05 * Math.sin(t * 4) : 0);
      const rays = 26;
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + t * 0.12;
        const len = R * (1.25 + 0.35 * Math.sin(t * 2 + i * 1.7) + level * 0.5) * pulse;
        const grad = g.createLinearGradient(cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        grad.addColorStop(0, 'rgba(255,190,80,0.55)');
        grad.addColorStop(1, 'rgba(255,120,40,0)');
        g.strokeStyle = grad;
        g.lineWidth = (2 + (i % 3)) * DPR;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * R * 0.95, cy + Math.sin(a) * R * 0.95);
        g.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
        g.stroke();
      }

      // Sonnenscheibe mit Granulation
      const sunR = R * pulse;
      const sun = g.createRadialGradient(cx - sunR * 0.3, cy - sunR * 0.3, sunR * 0.1, cx, cy, sunR);
      sun.addColorStop(0, '#fff7d6');
      sun.addColorStop(0.45, '#ffd34d');
      sun.addColorStop(0.8, '#ff9a3d');
      sun.addColorStop(1, '#ff6a00');
      g.fillStyle = sun;
      g.beginPath();
      g.arc(cx, cy, sunR, 0, Math.PI * 2);
      g.fill();
      g.save();
      g.beginPath();
      g.arc(cx, cy, sunR, 0, Math.PI * 2);
      g.clip();
      for (const gr of grains) {
        const wob = reduced ? 0 : 0.02 * Math.sin(t * 1.3 + gr.ph);
        g.fillStyle = `rgba(255,240,190,${0.10 + 0.08 * Math.sin(t * 2 + gr.ph)})`;
        g.beginPath();
        g.arc(cx + (gr.x + wob) * sunR, cy + gr.y * sunR, gr.r * sunR, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
      // Leuchten
      const glow = g.createRadialGradient(cx, cy, sunR * 0.9, cx, cy, sunR * 2.1);
      glow.addColorStop(0, `rgba(255,170,60,${0.22 + level * 0.15})`);
      glow.addColorStop(1, 'rgba(255,120,40,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(cx, cy, sunR * 2.1, 0, Math.PI * 2);
      g.fill();

      // Planeten (hinter der Sonne zuerst, dann davor)
      const pos = PLANETS.map((p) => {
        const a = p.phase + t * p.speed + view.yaw;
        const x = Math.cos(a) * R * p.orbit;
        const y = Math.sin(a) * R * p.orbit * tilt;
        const depth = Math.sin(a); // >0 = vor der Sonne
        const rx = x * Math.cos(-0.18 + view.yaw) - y * Math.sin(-0.18 + view.yaw);
        const ry = x * Math.sin(-0.18 + view.yaw) + y * Math.cos(-0.18 + view.yaw);
        return { p, x: cx + rx, y: cy + ry, depth };
      });
      const drawPlanet = (q: (typeof pos)[number]) => {
        const scale = 0.75 + 0.35 * ((q.depth + 1) / 2);
        const r = R * q.p.size * scale;
        g.globalAlpha = 0.55 + 0.45 * ((q.depth + 1) / 2);
        const grad = g.createRadialGradient(q.x - r * 0.4, q.y - r * 0.4, r * 0.2, q.x, q.y, r);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.35, q.p.color);
        grad.addColorStop(1, 'rgba(10,20,40,0.9)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(q.x, q.y, r, 0, Math.PI * 2);
        g.fill();
        if (q.p.ring) {
          g.strokeStyle = 'rgba(220,200,255,0.7)';
          g.lineWidth = 1.4 * DPR;
          g.beginPath();
          g.ellipse(q.x, q.y, r * 1.9, r * 0.55, -0.35, 0, Math.PI * 2);
          g.stroke();
        }
        g.globalAlpha = 1;
      };
      pos.filter((q) => q.depth <= 0).forEach(drawPlanet);
      pos.filter((q) => q.depth > 0).forEach(drawPlanet);

      if (reduced) cancelAnimationFrame(raf); // ein ruhiges Standbild
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.remove();
    };
  }, []);

  const [liveVisuals, setLiveVisuals] = useState(false);
  return (
    <div style={{ position: 'relative', width: 'min(560px, 70vmin)', height: 'min(560px, 70vmin)', margin: '0 auto' }}>
      <div ref={host} role="img" aria-label="Lebendiger Kosmos: Sonne mit kreisenden Planeten" style={{ width: '100%', height: '100%' }} />
      {liveVisuals && <KosmosLiveVisuals />}
      <button
        type="button"
        className="btn small"
        style={{ position: 'absolute', right: 6, bottom: 6, zIndex: 5 }}
        onClick={() => setLiveVisuals((v) => !v)}
        title="Kosmos 2.0: Fingerzahl ändert die Form (1 Röhre, 2 Würfel, 3 Ring, 4 Kugel, 5 Blütenring), Pinch öffnet die Blüte, zwei Hände zoomen. Handsteuerung im Kern-Modus nutzen – oder die Knöpfe als Ersatz."
      >
        {liveVisuals ? '✨ Kosmos 2.0 aus' : '✨ Kosmos 2.0'}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1.1.0 (Phase 6, D3): Kosmos 2.0 – Three.js-Points + Shader an kosmosVisuals.
// Echte Hand-Landmarks kommen über viewBus (Kern-Modus der Handsteuerung);
// ohne Hand gibt es Knöpfe als ehrlichen Ersatz (Fingerzahl/Pinch per Klick).
// ---------------------------------------------------------------------------

const MAX_POINTS = 24000;

function shapePositions(shape: KosmosShape, count: number): Float32Array {
  const out = new Float32Array(count * 3);
  const rnd = (seed: number) => {
    let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };
  for (let i = 0; i < count; i++) {
    const a = rnd(i + 1) * Math.PI * 2;
    const b = rnd(i + 101);
    const c = rnd(i + 201);
    let x = 0, y = 0, z = 0;
    switch (shape) {
      case 'tube': {
        const t = b * Math.PI * 6;
        const r = 0.45 + 0.12 * Math.sin(t * 2);
        x = Math.cos(t) * r; y = (b - 0.5) * 2.2; z = Math.sin(t) * r;
        break;
      }
      case 'cube': {
        const face = Math.floor(c * 6);
        const u = rnd(i + 301) * 2 - 1, v = rnd(i + 401) * 2 - 1;
        const s = 0.85;
        if (face === 0) { x = s; y = u * s; z = v * s; } else if (face === 1) { x = -s; y = u * s; z = v * s; }
        else if (face === 2) { x = u * s; y = s; z = v * s; } else if (face === 3) { x = u * s; y = -s; z = v * s; }
        else if (face === 4) { x = u * s; y = v * s; z = s; } else { x = u * s; y = v * s; z = -s; }
        break;
      }
      case 'torus': {
        const u = a, v = c * Math.PI * 2;
        const R = 0.95, r = 0.32;
        x = (R + r * Math.cos(v)) * Math.cos(u); y = (R + r * Math.cos(v)) * Math.sin(u) * 0.7; z = r * Math.sin(v);
        break;
      }
      case 'bluetenring': {
        const petal = 1 + 0.35 * Math.sin(a * 8);
        const R = 1.0 * petal;
        x = Math.cos(a) * R; y = Math.sin(a) * R * 0.75; z = (c - 0.5) * 0.25 + 0.18 * Math.sin(a * 8);
        break;
      }
      case 'sphere': {
        const phi = Math.acos(2 * b - 1);
        x = Math.sin(phi) * Math.cos(a); y = Math.cos(phi); z = Math.sin(phi) * Math.sin(a);
        break;
      }
      default: {
        const phi = Math.acos(2 * b - 1);
        x = Math.sin(phi) * Math.cos(a) * 0.55; y = Math.cos(phi) * 0.55; z = Math.sin(phi) * Math.sin(a) * 0.55;
      }
    }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
  }
  return out;
}

/** Ersatz-Hand aus Knöpfen (Fingerzahl + Pinch), wenn keine echte Hand da ist. */
function syntheticHand(fingers: number, pinch: number, palmX = 0.5): HandLandmarks {
  const pts: { x: number; y: number }[] = Array.from({ length: 21 }, () => ({ x: 0.5, y: 0.7 }));
  pts[0] = { x: palmX, y: 0.85 };
  pts[9] = { x: palmX, y: 0.6 };
  const xs = [0.42, 0.48, 0.54, 0.6];
  for (let f = 0; f < 4; f++) {
    const base = 5 + f * 4;
    const extended = f < Math.min(fingers, 4);
    pts[base] = { x: xs[f], y: 0.55 };
    pts[base + 1] = { x: xs[f], y: 0.45 };
    pts[base + 2] = { x: xs[f], y: extended ? 0.36 : 0.5 };
    pts[base + 3] = { x: xs[f], y: extended ? 0.3 : 0.52 };
  }
  // Daumen: Pinch-Abstand zur Zeigefingerspitze steuert die Blüte
  const ratio = 0.15 + 0.85 * Math.min(1, Math.max(0, pinch));
  const d = ratio * 0.25;
  pts[3] = { x: 0.35, y: 0.62 };
  pts[4] = { x: pts[8].x - d, y: pts[8].y };
  return pts;
}

function KosmosLiveVisuals() {
  const host = useRef<HTMLDivElement>(null);
  const handsRef = useRef<HandLandmarks[]>([]);
  const handsAtRef = useRef(0);
  const [fallbackFingers, setFallbackFingers] = useState(5);
  const [fallbackPinch, setFallbackPinch] = useState(0.6);
  const [info, setInfo] = useState('Kosmos 2.0 bereit. Hand zeigen (Kern-Modus) oder Knöpfe nutzen.');
  const fallbackRef = useRef({ fingers: 5, pinch: 0.6 });
  fallbackRef.current = { fingers: fallbackFingers, pinch: fallbackPinch };

  useEffect(() => viewBus.on((v) => {
    if (v.hands?.length) {
      handsRef.current = v.hands;
      handsAtRef.current = Date.now();
    }
  }), []);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true });
    } catch {
      setInfo('WebGL geht auf diesem Gerät nicht – Kosmos 2.0 sind ehrlich nicht verfügbar.');
      return;
    }
    renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
    renderer.setSize(el.clientWidth || 400, el.clientHeight || 400);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    camera.position.z = 3.4;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(shapePositions('ruhe', MAX_POINTS), 3));
    geo.setAttribute('aTo', new THREE.BufferAttribute(shapePositions('ruhe', MAX_POINTS), 3));
    const seeds = new Float32Array(MAX_POINTS);
    for (let i = 0; i < MAX_POINTS; i++) seeds[i] = Math.random();
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    const uniforms: Record<string, { value: number }> = {
      uMorph: { value: 1 }, uBloom: { value: 0 }, uZoom: { value: 1 }, uTrail: { value: 0 },
      uTime: { value: 0 }, uPixelRatio: { value: Math.min(1.5, window.devicePixelRatio || 1) }
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 aTo;
        attribute float aSeed;
        uniform float uMorph; uniform float uBloom; uniform float uZoom; uniform float uTrail; uniform float uTime; uniform float uPixelRatio;
        varying float vSeed;
        void main() {
          vSeed = aSeed;
          vec3 p = mix(position, aTo, smoothstep(0.0, 1.0, uMorph));
          float ang = uTime * 0.25 + uTrail * aSeed * 2.0;
          float ca = cos(ang); float sa = sin(ang);
          p = vec3(p.x * ca - p.z * sa, p.y, p.x * sa + p.z * ca);
          p *= (0.75 + 0.45 * uZoom) * (1.0 + uBloom * 0.18 * sin(uTime * 2.0 + aSeed * 6.28));
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_PointSize = (2.0 + aSeed * 3.0 + uBloom * 2.0) * uPixelRatio * (2.2 / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        varying float vSeed;
        uniform float uBloom;
        void main() {
          vec2 uv = gl_PointCoord - 0.5;
          float d = length(uv);
          if (d > 0.5) discard;
          float a = smoothstep(0.5, 0.05, d) * 0.85;
          vec3 cyan = vec3(0.22, 0.76, 0.85);
          vec3 gold = vec3(1.0, 0.76, 0.25);
          vec3 col = mix(cyan, gold, clamp(uBloom * 0.8 + vSeed * 0.25, 0.0, 1.0));
          gl_FragColor = vec4(col, a);
        }`
    });
    const points = new THREE.Points(geo, mat);
    scene.add(points);

    let state: VisualState = initialVisualState();
    let pairKey = '';
    let raf = 0;
    let last = performance.now();
    let fpsCount = 0;
    let fpsAt = last;
    let fps = 30;
    let lastInfo = '';
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      const dt = Math.min(0.1, (now - last) / 1000 || 0.033);
      last = now;
      fpsCount++;
      if (now - fpsAt >= 1000) {
        fps = fpsCount;
        fpsCount = 0;
        fpsAt = now;
      }
      const realHands = Date.now() - handsAtRef.current < 1500 ? handsRef.current : [];
      const hands = realHands.length ? realHands : [syntheticHand(fallbackRef.current.fingers, fallbackRef.current.pinch)];
      const r = computeVisualFrame(state, { cameraOn: true, hands, dtSeconds: dt, fps });
      state = r.state;
      const u = toShaderUniforms(r.params);
      uniforms.uMorph.value = u.uMorph;
      uniforms.uBloom.value = u.uBloom;
      uniforms.uZoom.value = u.uZoom;
      uniforms.uTrail.value = u.uTrail;
      uniforms.uTime.value += dt;
      const key = `${r.params.fromShape}->${r.params.shape}`;
      if (key !== pairKey) {
        pairKey = key;
        (geo.getAttribute('position') as THREE.BufferAttribute).array.set(shapePositions(r.params.fromShape, MAX_POINTS));
        (geo.getAttribute('aTo') as THREE.BufferAttribute).array.set(shapePositions(r.params.shape, MAX_POINTS));
        geo.getAttribute('position').needsUpdate = true;
        geo.getAttribute('aTo').needsUpdate = true;
      }
      geo.setDrawRange(0, Math.min(MAX_POINTS, r.params.pointCount));
      const msg = `${realHands.length ? '✋ Echte Hand' : 'Knopf-Ersatz'} · ${r.params.message} Form: ${shapeLabel(r.params.shape)} · Blüte ${Math.round(r.params.bloom * 100)} %`;
      if (msg !== lastInfo) {
        lastInfo = msg;
        setInfo(msg);
      }
      renderer!.render(scene, camera);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      geo.dispose();
      mat.dispose();
      renderer!.dispose();
      renderer!.domElement.remove();
    };
  }, []);

  return (
    <div style={{ position: 'absolute', inset: 0, zIndex: 4, background: 'rgba(2,8,20,0.88)', borderRadius: 12 }}>
      <div ref={host} style={{ width: '100%', height: '78%' }} role="img" aria-label="Kosmos Kosmos 2.0: Partikel-Form folgt deiner Hand" />
      <div style={{ padding: '4px 10px', fontSize: 12 }}>{info}</div>
      <div style={{ display: 'flex', gap: 4, padding: '0 10px', alignItems: 'center', flexWrap: 'wrap' }}>
        <span className="hint">Finger:</span>
        {[0, 1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className={'btn small' + (fallbackFingers === n ? ' primary' : '')} onClick={() => setFallbackFingers(n)}>{n}</button>
        ))}
        <label className="hint">Pinch/Blüte <input type="range" min={0} max={100} value={Math.round(fallbackPinch * 100)} onChange={(e) => setFallbackPinch(Number(e.target.value) / 100)} /></label>
      </div>
    </div>
  );
}
