// Teil 6 (Profi-Umbau): Jarvis-Desktop im Stil der verbindlichen Soll-Bilder (docs/design-referenz/soll).
// Eigenes Design: Emblem „HJ“, keine Film-Figuren, keine fremden Logos. Alle Knöpfe sind echt.
// Modi: Normal (Cyan) · Fokus (gedämpft) · Warnung (Gold) · Notfall (Rot, Sofort-Aktionen). Jarvis ersetzt keinen Notruf.
import { isRealPointerClick } from '../../shared/realClick';
import { useEffect, useRef, useState } from 'react';
import { DESKTOP_FOLDERS, FOLDER_LABELS, GUARDED_TEXT, formatBytes, statusSentence, type DesktopFolder, type GuardedAction } from '../../shared/desktopConfig';
import { decideMode, MODE_LABEL, yearLeft, type HudMode, type ManualMode } from '../../shared/hudMode';
import type { Settings, WeatherReport } from '../../shared/types';
import type { CoreBState } from './CoreB';
import { HoloFace3D } from './HoloFace3D';
import { HoloArmor3D } from './HoloArmor3D';
import { viewBus } from '../lib/viewBus';
import './desktop.css';
import './hud.css';

type Stats = Awaited<ReturnType<typeof window.jarvis.desktopStats>>;
type Battery = { level: number; charging: boolean } | null;

const PALETTE: Record<HudMode, { c: string; c2: string }> = {
  normal: { c: '#2ED3F0', c2: '#FF8A1F' },
  focus: { c: '#5FB8C8', c2: '#C9864A' },
  warn: { c: '#FFB020', c2: '#FF7A1A' },
  alarm: { c: '#FF4040', c2: '#FFB020' }
};
const RING_LABEL: Record<CoreBState, string> = { idle: 'BEREIT', listening: 'HÖRT ZU', transcribing: 'VERSTEHT', thinking: 'DENKT NACH', speaking: 'SPRICHT' };
const STAGE_W = 1920;
const STAGE_H = 1080;

function rgba(hex: string, a: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

function useClock() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** Bühne 1920×1080 auf das Fenster skalieren (wie im Soll-Bild, egal wie groß das Fenster ist) */
function useStageScale() {
  const [s, setS] = useState({ k: 1, x: 0, y: 0 });
  useEffect(() => {
    const fit = () => {
      const k = Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H);
      setS({ k, x: (window.innerWidth - STAGE_W * k) / 2, y: (window.innerHeight - STAGE_H * k) / 2 });
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return s;
}

/** Statisches Sternen- und Verbindungsnetz als ruhiger holografischer Hintergrund. */
function Background({ c }: { c: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const b = ref.current?.getContext('2d');
    if (!b) return;
    b.clearRect(0, 0, STAGE_W, STAGE_H);
    const vg = b.createRadialGradient(960, 450, 90, 960, 540, 1120);
    vg.addColorStop(0, rgba(c, 0.08));
    vg.addColorStop(1, 'rgba(0,0,0,0.72)');
    b.fillStyle = vg;
    b.fillRect(0, 0, STAGE_W, STAGE_H);

    const nodes = [
      [80, 650], [220, 540], [355, 705], [480, 560], [630, 680], [770, 525], [920, 660],
      [1080, 520], [1240, 680], [1400, 550], [1560, 690], [1710, 535], [1850, 655],
      [300, 410], [520, 390], [720, 425], [1180, 405], [1420, 420], [1630, 390]
    ];
    const links = [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 6], [5, 6], [5, 7], [6, 7], [6, 8], [7, 8], [7, 9], [8, 10], [9, 10], [9, 11], [10, 12], [11, 12], [13, 14], [14, 15], [15, 5], [7, 16], [16, 17], [17, 18], [18, 11]];
    b.strokeStyle = rgba(c, 0.18);
    b.lineWidth = 1;
    for (const [from, to] of links) {
      b.beginPath();
      b.moveTo(nodes[from][0], nodes[from][1]);
      b.lineTo(nodes[to][0], nodes[to][1]);
      b.stroke();
    }
    b.fillStyle = 'rgba(190,232,255,0.52)';
    for (let i = 0; i < 96; i++) {
      const x = (i * 613) % STAGE_W;
      const y = (i * 389) % 600;
      const r = i % 4 === 0 ? 1.8 : 1;
      b.beginPath();
      b.arc(x, y, r, 0, Math.PI * 2);
      b.fill();
    }
    b.strokeStyle = rgba(c, 0.08);
    for (let i = 0; i <= 20; i++) {
      b.beginPath();
      b.moveTo(960, 640);
      b.lineTo(i * 96, STAGE_H);
      b.stroke();
    }
    for (let i = 0; i < 7; i++) {
      const y = 650 + i * i * 9;
      b.beginPath();
      b.moveTo(0, y);
      b.lineTo(STAGE_W, y);
      b.stroke();
    }
    b.fillStyle = rgba(c, 0.72);
    for (const [x, y] of nodes) {
      b.beginPath();
      b.arc(x, y, 2.2, 0, Math.PI * 2);
      b.fill();
    }
  }, [c]);
  return <canvas ref={ref} width={STAGE_W} height={STAGE_H} style={{ left: 0, top: 0 }} />;
}

/** Mitte: Drahtgitter-Kugel mit Ringen (Platzhalter, bis das Gesichts-Hologramm kommt) – langsam drehend */
export function WireSphere({ c, c2, state, calm, style, level }: { c: string; c2: string; state: CoreBState; calm: boolean; style?: React.CSSProperties; level?: () => number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  // 0.90.2: live – Lautstärke (Mikrofon/Stimme) lässt die Kugel atmen (wird in jedem Bild neu abgefragt)
  const levelRef = useRef<(() => number) | undefined>(level);
  levelRef.current = level;
  // 0.90.2: live mit der Maus: ziehen = drehen, Mausrad = zoomen, Doppelklick = Explosionsansicht an/aus (wie die Handgesten)
  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    let drag: { x: number; y: number } | null = null;
    let exploded = false;
    const down = (e: PointerEvent) => {
      drag = { x: e.clientX, y: e.clientY };
      viewBus.emit({ grab: true });
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {
        /* egal */
      }
    };
    const move = (e: PointerEvent) => {
      if (!drag) return;
      viewBus.emit({ turn: { dx: (e.clientX - drag.x) / 400, dy: (e.clientY - drag.y) / 400 } });
      drag = { x: e.clientX, y: e.clientY };
    };
    const up = () => {
      if (drag) viewBus.emit({ grab: false });
      drag = null;
    };
    const wheel = (e: WheelEvent) => viewBus.emit({ zoom: e.deltaY < 0 ? 1.06 : 0.94 });
    const dbl = () => {
      exploded = !exploded;
      viewBus.emit({ explode: exploded ? 1 : 0 });
    };
    cv.addEventListener('pointerdown', down);
    cv.addEventListener('pointermove', move);
    cv.addEventListener('pointerup', up);
    cv.addEventListener('pointercancel', up);
    cv.addEventListener('wheel', wheel, { passive: true });
    cv.addEventListener('dblclick', dbl);
    cv.style.cursor = 'grab';
    cv.style.pointerEvents = 'auto';
    return () => {
      cv.removeEventListener('pointerdown', down);
      cv.removeEventListener('pointermove', move);
      cv.removeEventListener('pointerup', up);
      cv.removeEventListener('pointercancel', up);
      cv.removeEventListener('wheel', wheel);
      cv.removeEventListener('dblclick', dbl);
    };
  }, []);
  useEffect(() => {
    const h = ref.current?.getContext('2d');
    if (!h) return;
    let raf = 0;
    let last = 0;
    const X = 280,
      Y = 270;
    // 0.86 (FAHRPLAN u): Hand-Gesten – Explosionsansicht, greifen und drehen; dazu Zoomen/Drehen mit zwei Händen
    let exTarget = 0;
    let exNow = 0;
    let grabbing = false;
    let userRot = 0;
    let rotVel = 0;
    let tilt = 0;
    let zoom = 1;
    const offView = viewBus.on((v) => {
      if (v.zoom) zoom = Math.max(0.6, Math.min(1.5, zoom * v.zoom));
      if (v.rotate) userRot += v.rotate;
      if (v.explode !== undefined) exTarget = Math.max(0, Math.min(1, v.explode));
      if (v.grab !== undefined) {
        grabbing = v.grab;
        if (v.grab) rotVel = 0;
      }
      if (v.turn) {
        userRot += v.turn.dx * 6;
        rotVel = v.turn.dx * 6;
        tilt = Math.max(-0.2, Math.min(0.3, tilt + v.turn.dy * 1.5));
      }
    });
    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      if (t - last < (calm ? 100 : 50)) return; // 10–20 Bilder/s reichen für ruhige Bewegung
      last = t;
      const st = stateRef.current;
      const speed = st === 'thinking' ? 0.0006 : calm ? 0.00008 : 0.00018;
      // 0.90.2: deutlich sichtbar lebendig – atmet ruhig, pulsiert beim Sprechen, wächst mit der Lautstärke
      let raw = 0;
      try {
        raw = Number(levelRef.current?.() ?? 0) || 0;
      } catch {
        raw = 0;
      }
      const lv = Math.min(1, Math.max(0, raw) * 2.5);
      const pulse = (st === 'speaking' ? 1 + 0.06 * Math.sin(t / 110) : st === 'listening' ? 1 + 0.03 * Math.sin(t / 260) : 1 + 0.015 * Math.sin(t / 900)) + lv * 0.18;
      // weich überblenden; nach dem Loslassen dreht die Kugel mit Schwung weiter
      exNow += (exTarget - exNow) * 0.18;
      if (Math.abs(exTarget - exNow) < 0.002) exNow = exTarget;
      if (!grabbing && Math.abs(rotVel) > 0.0005) {
        userRot += rotVel;
        rotVel *= 0.9;
      }
      const e = exNow;
      const R = 150 * pulse * zoom;
      const squash = Math.max(0.06, 0.28 + tilt);
      h.clearRect(0, 0, 560, 560);
      const g = h.createRadialGradient(X, Y, 20, X, Y, 260);
      g.addColorStop(0, rgba(c, 0.18 * (1 - 0.5 * e)));
      g.addColorStop(1, rgba(c, 0));
      h.fillStyle = g;
      h.fillRect(0, 0, 560, 560);
      h.lineWidth = 1;
      // Breitenkreise: fliegen bei der Explosion nach oben und unten auseinander
      for (let i = -6; i <= 6; i++) {
        const lat = ((i / 7) * Math.PI) / 2;
        const ry = R * Math.cos(lat);
        h.strokeStyle = rgba(c, 0.35 * (1 - 0.3 * e));
        h.beginPath();
        h.ellipse(X, Y + R * Math.sin(lat) * (1 + e * 0.75), ry, ry * squash, 0, 0, Math.PI * 2);
        h.stroke();
      }
      // Längenkreise: drehen sich (auch mit der Hand) und fliegen seitlich auseinander
      const rot = (t * speed + userRot) % (Math.PI / 12);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI + rot;
        h.strokeStyle = rgba(c, 0.3 * (1 - 0.3 * e));
        h.beginPath();
        h.ellipse(X + Math.cos(a * 2) * e * 95, Y, Math.abs(R * Math.cos(a)), R, 0, 0, Math.PI * 2);
        h.stroke();
      }
      // innerer Kern bleibt, wird bei der Explosion kleiner und heller
      h.strokeStyle = rgba(c, 0.9);
      h.lineWidth = 1.5;
      h.beginPath();
      h.arc(X, Y, R * (1 - 0.45 * e), 0, Math.PI * 2);
      h.stroke();
      if (e > 0.02) {
        const core = h.createRadialGradient(X, Y, 0, X, Y, R * 0.55);
        core.addColorStop(0, rgba(c, 0.55 * e));
        core.addColorStop(1, rgba(c, 0));
        h.fillStyle = core;
        h.beginPath();
        h.arc(X, Y, R * 0.55, 0, Math.PI * 2);
        h.fill();
      }
      const grow = e * 26;
      for (const [rr, o, d] of [[205, 0.5, []], [228, 0.35, [3, 7]], [250, 0.6, []]] as [number, number, number[]][]) {
        h.setLineDash(d);
        h.strokeStyle = rgba(c, o * (1 - 0.4 * e));
        h.beginPath();
        h.arc(X, Y, Math.min(276, rr * zoom + grow), 0, Math.PI * 2);
        h.stroke();
      }
      h.setLineDash([]);
      const spin = t * speed * 0.6 + userRot * 0.5;
      const ring = Math.min(276, 250 * zoom + grow);
      h.lineWidth = 5;
      h.lineCap = 'round';
      h.strokeStyle = rgba(c, 0.95);
      h.beginPath();
      h.arc(X, Y, ring, -2.4 + spin, -1.3 + spin);
      h.stroke();
      h.beginPath();
      h.arc(X, Y, ring, 0.2 + spin, 1.1 + spin);
      h.stroke();
      h.strokeStyle = c2;
      h.beginPath();
      h.arc(X, Y, ring, 2.2 + spin, 2.6 + spin);
      h.stroke();
      h.lineWidth = 1;
      h.strokeStyle = rgba(c, 0.5);
      for (let i = 0; i < 90; i++) {
        const a = (i / 90) * Math.PI * 2;
        h.beginPath();
        h.moveTo(X + 236 * Math.cos(a), Y + 236 * Math.sin(a));
        h.lineTo(X + (i % 5 ? 242 : 246) * Math.cos(a), Y + (i % 5 ? 242 : 246) * Math.sin(a));
        h.stroke();
      }
      // nur für den automatischen Test: Zustand ablesen
      const test = (window as unknown as { __coreTest?: { stats?: Record<string, unknown> } }).__coreTest;
      if (test) test.stats = { ...test.stats, explode: Math.round(exNow * 100) / 100, turnY: Math.round(userRot * 100) / 100, zoom: Math.round(zoom * 100) / 100 };
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      offView();
    };
  }, [c, c2, calm]);
  return <canvas ref={ref} width={560} height={560} style={style ?? { left: 680, top: 200 }} />;
}

function HoloAvatar({ c, c2, state, armor }: { c: string; c2: string; state: CoreBState; armor: boolean }) {
  const [webglReady, setWebglReady] = useState(false);
  return (
    <div className={`holo-avatar state-${state}${webglReady ? ' has-3d' : ''}`} style={{ left: 680, top: 190 }} aria-hidden="true">
      {armor ? <HoloArmor3D key="armor" c={c} c2={c2} state={state} onReady={setWebglReady} /> : <HoloFace3D key="face" c={c} c2={c2} state={state} onReady={setWebglReady} />}
      <svg className="holo-avatar-overlay" viewBox="0 0 560 560">
      <defs>
        <radialGradient id="holo-aura">
          <stop offset="0" stopColor={c} stopOpacity=".22" />
          <stop offset="1" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <radialGradient id="holo-core">
          <stop offset="0" stopColor="#f4ffff" />
          <stop offset=".18" stopColor={c} stopOpacity=".9" />
          <stop offset="1" stopColor={c} stopOpacity="0" />
        </radialGradient>
        <filter id="holo-glow" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <ellipse cx="280" cy="275" rx="245" ry="240" fill="url(#holo-aura)" />
      <ellipse className="holo-orbit" cx="280" cy="293" rx="239" ry="86" transform="rotate(-13 280 293)" fill="none" stroke={c} strokeOpacity=".36" />
      <ellipse className="holo-orbit holo-orbit-reverse" cx="280" cy="293" rx="211" ry="111" transform="rotate(18 280 293)" fill="none" stroke={c2} strokeOpacity=".48" />
      <g className="holo-network" fill="none" stroke={c} strokeOpacity=".48" strokeWidth="1.5">
        <path d="M48 394 116 357 168 388 214 351 280 386 346 350 392 388 444 357 512 394M66 438 129 407 180 434 232 405 280 430 328 405 380 434 431 407 494 438M103 474 163 451 216 474 280 449 344 474 397 451 457 474" />
        <path d="M116 357 129 407 163 451M168 388 180 434 216 474M214 351 232 405 280 449M346 350 328 405 280 449M392 388 380 434 344 474M444 357 431 407 397 451" />
        <path d="M280 326 280 449M214 351 168 388M346 350 392 388" />
      </g>
      <g className="holo-node" fill={c}>
        <circle cx="116" cy="357" r="4" /><circle cx="168" cy="388" r="3" /><circle cx="214" cy="351" r="4" />
        <circle cx="346" cy="350" r="4" /><circle cx="392" cy="388" r="3" /><circle cx="444" cy="357" r="4" />
        <circle cx="129" cy="407" r="3" /><circle cx="232" cy="405" r="3" /><circle cx="328" cy="405" r="3" /><circle cx="431" cy="407" r="3" />
      </g>
      <g className="holo-head" fill="none" stroke={c} strokeLinecap="round" strokeLinejoin="round" filter="url(#holo-glow)">
        <path className="holo-outline" strokeWidth="2.2" d="M280 61c-67 0-101 45-101 111v39c0 52 34 88 101 109 67-21 101-57 101-109v-39C381 106 347 61 280 61Z" />
        <path strokeOpacity=".55" d="M193 139c-18 8-27 21-27 38v26c0 16 11 26 27 27M367 139c18 8 27 21 27 38v26c0 16-11 26-27 27" />
        <path className="holo-eye" strokeWidth="3" d="M214 174q28-22 57 0M289 174q29-22 57 0" />
        <path strokeOpacity=".7" d="M218 185h45M297 185h45M280 185v47l-16 19 16 10 16-10-16-19M250 269q30 12 60 0M264 278q16 6 32 0" />
        <path strokeOpacity=".48" d="M219 122h38l12 10M341 122h-38l-12 10M205 211l25 24M355 211l-25 24M240 295l-7 27 47 30 47-30-7-27" />
        <path strokeWidth="1.5" d="M254 352v23l-44 25-35-4-55 34M306 352v23l44 25 35-4 55 34" />
        <path className="holo-hand" d="M175 400c-14-12-24-25-35-39-5-7-14-1-10 7l12 23-25-20c-7-5-14 3-8 9l26 24-31-13c-8-3-12 7-4 11l36 19c13 7 28 3 39-4l18-11M385 400c14-12 24-25 35-39 5-7 14-1 10 7l-12 23 25-20c7-5 14 3 8 9l-26 24 31-13c8-3 12 7 4 11l-36 19c-13 7-28 3-39-4l-18-11" />
      </g>
      <g className="holo-core holo-core-overlay">
        <circle cx="280" cy="391" r="39" fill="url(#holo-core)" />
        <circle cx="280" cy="391" r="27" fill="none" stroke={c2} strokeWidth="2" />
        <circle className="holo-core-ring" cx="280" cy="391" r="49" fill="none" stroke={c} strokeOpacity=".7" strokeDasharray="3 7" />
        <path className="holo-wave" d="M222 391h24l10-17 13 35 13-27 12 18 13-9h31" fill="none" stroke={c2} strokeWidth="2" />
      </g>
      <ellipse cx="280" cy="467" rx="208" ry="26" fill="none" stroke={c} strokeOpacity=".35" />
      <text x="280" y="520" textAnchor="middle" fill={c} fontSize="12" letterSpacing="4">{RING_LABEL[state]}</text>
      </svg>
    </div>
  );
}

/** Kleine Wetter-Kugel mit Ortsfähnchen */
function WeatherGlobe({ temp, place }: { temp: string; place: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const s = ref.current?.getContext('2d');
    if (!s) return;
    const SX = 80,
      SY = 90;
    s.clearRect(0, 0, 260, 170);
    s.strokeStyle = 'rgba(242,251,255,.55)';
    s.lineWidth = 0.8;
    for (let i = -4; i <= 4; i++) {
      const lat = ((i / 5) * Math.PI) / 2;
      const ry = 60 * Math.cos(lat);
      s.beginPath();
      s.ellipse(SX, SY + 60 * Math.sin(lat), ry, ry * 0.3, 0, 0, Math.PI * 2);
      s.stroke();
    }
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      s.beginPath();
      s.ellipse(SX, SY, Math.abs(60 * Math.cos(a)), 60, 0, 0, Math.PI * 2);
      s.stroke();
    }
    s.strokeStyle = '#F2FBFF';
    s.lineWidth = 1.4;
    s.beginPath();
    s.moveTo(SX + 20, SY - 20);
    s.lineTo(SX + 80, SY - 50);
    s.lineTo(SX + 110, SY - 30);
    s.stroke();
    s.fillStyle = '#F2FBFF';
    s.font = '14px "Segoe UI", Roboto, sans-serif';
    s.fillText(place.slice(0, 18), SX + 82, SY - 56);
    s.strokeRect(10, 8, 52, 24);
    s.fillText(temp, 18, 26);
  }, [temp, place]);
  return <canvas ref={ref} width={260} height={170} style={{ left: 1080, top: 770 }} />;
}

function Ring({ c, c2, label }: { c: string; c2: string; label: string }) {
  const cx = 150,
    cy = 150;
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const a = (i / 72) * Math.PI * 2;
    const r2 = i % 6 ? 108 : 112;
    return <line key={i} x1={cx + 100 * Math.cos(a)} y1={cy + 100 * Math.sin(a)} x2={cx + r2 * Math.cos(a)} y2={cy + r2 * Math.sin(a)} stroke={c} strokeOpacity={0.6} />;
  });
  return (
    <svg width={300} height={300} style={{ left: 80, top: 600 }}>
      <circle cx={cx} cy={cy} r={130} fill="none" stroke={c} strokeWidth={10} strokeDasharray="560 260" transform={`rotate(130 ${cx} ${cy})`} opacity={0.9} />
      <circle cx={cx} cy={cy} r={116} fill="none" stroke={c} strokeOpacity={0.4} strokeWidth={2} />
      {ticks}
      <path d={`M ${cx + 124 * Math.cos(-1.9)} ${cy + 124 * Math.sin(-1.9)} A 124 124 0 0 1 ${cx + 124 * Math.cos(-1.2)} ${cy + 124 * Math.sin(-1.2)}`} fill="none" stroke={c2} strokeWidth={5} />
      <circle cx={cx} cy={cy} r={88} fill={rgba(c, 0.1)} stroke={c} strokeOpacity={0.6} />
      <text x={cx} y={cy + 10} textAnchor="middle" fill="#F2FBFF" fontSize={30} fontWeight={700} letterSpacing={6}>
        JARVIS
      </text>
      <text x={cx} y={cy + 34} textAnchor="middle" fill={c} fontSize={11} letterSpacing={3}>
        {label}
      </text>
    </svg>
  );
}

function RightGauge({ c2, value }: { c2: string; value: number }) {
  const on = Math.round(Math.max(0, Math.min(1, value)) * 34);
  return (
    <svg width={56} height={700} style={{ right: 0, top: 200 }}>
      {Array.from({ length: 34 }, (_, i) => {
        const lit = i >= 34 - on;
        return <rect key={i} x={14} y={20 + i * 19} width={lit ? 28 : 20} height={11} fill={lit ? c2 : 'rgba(255,255,255,.12)'} opacity={lit ? 0.9 : 1} />;
      })}
    </svg>
  );
}

function WeekBar({ now, c2 }: { now: Date; c2: string }) {
  const monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  return (
    <svg width={250} height={60} style={{ left: 310, top: 568 }}>
      {['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((d, i) => {
        const x = 10 + i * 34;
        const day = new Date(monday);
        day.setDate(monday.getDate() + i);
        const today = day.toDateString() === now.toDateString();
        return (
          <g key={d}>
            <text x={x + 10} y={16} textAnchor="middle" fill="#9AA6B0" fontSize={12}>
              {d}
            </text>
            {today && <rect x={x - 2} y={24} width={24} height={22} fill={c2} />}
            <text x={x + 10} y={40} textAnchor="middle" fill={today ? '#111' : '#DDF6FF'} fontSize={14} fontWeight={600}>
              {day.getDate()}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Hexes({ c, items }: { c: string; items: { label: string; run: () => void }[] }) {
  // 0.65: ab 17 Kacheln kleiner und 5 pro Reihe – sonst rutschen sie in den Kreis unten rechts
  const many = items.length > 16;
  const per = many ? 5 : 4;
  const R = many ? 28 : 34;
  const dx = many ? 60 : 72;
  const dy = many ? 52 : 62;
  const rows = Math.ceil(items.length / per);
  return (
    <svg className="hexes" width={many ? 340 : 320} height={50 + Math.max(0, rows - 1) * dy + R + 6}>
      <text x={0} y={14} fill={c} fontSize={13} letterSpacing={3}>
        FÄHIGKEITEN
      </text>
      {items.map((it, i) => {
        const col = i % per,
          row = Math.floor(i / per);
        const x = R + 6 + col * dx + (row % 2 ? dx / 2 : 0),
          y = 50 + row * dy;
        const pts = Array.from({ length: 6 }, (_, k) => {
          const a = (Math.PI / 3) * k + Math.PI / 6;
          return `${x + R * Math.cos(a)},${y + R * Math.sin(a)}`;
        }).join(' ');
        const fs = (many ? 0.85 : 1) * (it.label.length > 9 ? 9.5 : it.label.length > 7 ? 11 : 12);
        return (
          <g
            key={it.label}
            role="button"
            tabIndex={0}
            aria-label={it.label}
            onClick={it.run}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                it.run();
              }
            }}
          >
            <polygon points={pts} fill="rgba(0,0,0,.5)" stroke={c} strokeOpacity={0.8} />
            <text x={x} y={y + 4} textAnchor="middle" fill="#F2FBFF" fontSize={fs}>
              {it.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function Radial({ c, c2, time, links, onLink }: { c: string; c2: string; time: string; links: { name: string; url: string }[]; onLink: (url: string) => void }) {
  const RX = 300,
    RY = 300;
  return (
    <svg width={560} height={440} style={{ left: 1340, top: 560 }}>
      <path d={`M ${RX - 190} ${RY} A 190 190 0 0 1 ${RX + 40} ${RY - 186}`} fill="none" stroke={c2} strokeWidth={34} opacity={0.9} />
      <path d={`M ${RX + 46} ${RY - 185} A 190 190 0 0 1 ${RX + 190} ${RY}`} fill="none" stroke="#5A646E" strokeWidth={34} opacity={0.8} />
      <circle cx={RX} cy={RY} r={150} fill="none" stroke={c} strokeOpacity={0.5} strokeWidth={2} />
      {Array.from({ length: 120 }, (_, i) => {
        const a = Math.PI + (i / 120) * Math.PI * 2;
        const r2 = i % 10 ? 134 : 140;
        return <line key={i} x1={RX + 128 * Math.cos(a)} y1={RY + 128 * Math.sin(a)} x2={RX + r2 * Math.cos(a)} y2={RY + r2 * Math.sin(a)} stroke={c} strokeOpacity={0.55} />;
      })}
      {[90, 70, 50, 30].map((rr, i) => (
        <circle key={rr} cx={RX} cy={RY} r={rr} fill="none" stroke={c} strokeOpacity={0.25 + i * 0.15} strokeWidth={i === 3 ? 3 : 1.5} />
      ))}
      <line x1={RX - 120} y1={RY} x2={RX + 120} y2={RY} stroke={c} strokeOpacity={0.6} />
      <line x1={RX} y1={RY - 120} x2={RX} y2={RY + 120} stroke={c} strokeOpacity={0.6} />
      {links.slice(0, 4).map((l, i) => {
        const a = -1.38 + i * 0.22;
        const x = RX + 222 * Math.cos(a),
          y = RY + 222 * Math.sin(a);
        return (
          <g key={l.url} style={{ cursor: 'pointer' }} onClick={() => onLink(l.url)}>
            <circle cx={RX + 205 * Math.cos(a)} cy={RY + 205 * Math.sin(a)} r={5} fill="none" stroke="#F2FBFF" />
            <text x={x} y={y} fill="#F2FBFF" fontSize={13} transform={`rotate(${a * 57.3} ${x} ${y})`}>
              {l.name}
            </text>
          </g>
        );
      })}
      <text x={RX - 262} y={RY + 6} fill="#F2FBFF" fontSize={18}>
        {time}
      </text>
      <line x1={RX - 210} y1={RY} x2={RX - 160} y2={RY} stroke="#F2FBFF" />
      <circle cx={RX - 158} cy={RY} r={4} fill="none" stroke="#F2FBFF" />
    </svg>
  );
}

interface Props {
  settings: Settings;
  state: CoreBState;
  handOn: boolean;
  onToggleHand: () => void;
  lastReply: string;
  busy: boolean;
  /** Sekunden, die die laufende Aufgabe schon dauert (Teil 3e), 0 = nichts läuft */
  busySeconds?: number;
  /** zuletzt gemessene Antwortzeit (erstes Wort) in ms */
  lastLatencyMs?: number | null;
  online: boolean;
  aiAvailable: boolean;
  manualMode: ManualMode;
  onModeChange?: (mode: HudMode, reason: string) => void;
  onSend: (text: string) => void;
  onOpenAgent: () => void;
  onMic: () => void;
  onExit: () => void;
  onSettings: () => void;
  weather?: WeatherReport | null;
}

const WEB_LEFT = ['Google', 'Gmail', 'YouTube', 'Instagram', 'Wikipedia', 'Tagesschau'];
const RADIAL_FALLBACK: Record<string, string> = {
  Gmail: 'https://mail.google.com',
  YouTube: 'https://www.youtube.com',
  Instagram: 'https://www.instagram.com',
  WhatsApp: 'https://web.whatsapp.com',
  Google: 'https://www.google.com',
  Wikipedia: 'https://de.wikipedia.org',
  Tagesschau: 'https://www.tagesschau.de'
};

export function JarvisDesktop(p: Props) {
  const { settings, state, handOn, busy } = p;
  const now = useClock();
  const scale = useStageScale();
  const [stats, setStats] = useState<Stats | null>(null);
  const [battery, setBattery] = useState<Battery>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [guard, setGuard] = useState<GuardedAction | null>(null);
  const [sos, setSos] = useState(false);
  const [text, setText] = useState('');
  const [net, setNet] = useState<number[]>(() => Array(44).fill(0));
  const cpuHighSince = useRef<number | null>(null);
  // 0.48: echte Versionsnummer statt fest „1.0“
  const [appVer, setAppVer] = useState('');
  useEffect(() => {
    void window.jarvis.systemInfo().then((i) => setAppVer(i.appVersion)).catch(() => undefined);
  }, []);

  useEffect(() => {
    let alive = true;
    const load = () =>
      window.jarvis
        .desktopStats()
        .then((s) => {
          if (!alive) return;
          setStats(s);
          setNet((n) => [...n.slice(-43), s.netDown]);
          if (s.cpu > 0.9) cpuHighSince.current ??= Date.now();
          else cpuHighSince.current = null;
        })
        .catch(() => undefined);
    load();
    const id = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (e: string, f: () => void) => void }> };
    if (!nav.getBattery) return;
    void nav.getBattery().then((b) => {
      const upd = () => setBattery({ level: b.level, charging: b.charging });
      upd();
      b.addEventListener('levelchange', upd);
      b.addEventListener('chargingchange', upd);
    });
  }, []);

  const md = decideMode({
    battery,
    diskFree: stats?.diskFree ?? null,
    cpuHighLong: cpuHighSince.current !== null && Date.now() - cpuHighSince.current > 60_000,
    online: p.online,
    aiAvailable: p.aiAvailable,
    manual: p.manualMode
  });
  const mode = md.mode;
  const { c, c2 } = PALETTE[mode];
  const lastMode = useRef<HudMode>('normal');
  useEffect(() => {
    // Farbe auch für Mini-Fenster/Einstellungen (theme.css liest data-mode am Wurzel-Element)
    document.documentElement.dataset.mode = mode;
    if (mode !== lastMode.current) {
      lastMode.current = mode;
      p.onModeChange?.(mode, md.reason);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);
  useEffect(() => () => void delete document.documentElement.dataset.mode, []);

  const show = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  };
  const result = (r: { ok: boolean; message: string }) => r.message && show(r.message);
  const openApp = (name: string) => void window.jarvis.desktopOpenApp(name).then(result);
  const openWeb = (url: string) => void window.jarvis.desktopOpenWeb(url).then(result);
  const openFolder = (f: DesktopFolder) => void window.jarvis.desktopOpenFolder(f).then(result);
  const webByName = (n: string) => settings.desktopWeb.find((l) => l.name.toLowerCase() === n.toLowerCase());

  const time = now.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  const dateLong = `${now.getDate()}. ${now.toLocaleDateString('de-DE', { month: 'long' })} · ${now.toLocaleDateString('de-DE', { weekday: 'long' })}`;
  const ramPct = stats && stats.ramTotal ? stats.ramUsed / stats.ramTotal : 0;
  const diskUsed = stats && stats.diskTotal ? 1 - stats.diskFree / stats.diskTotal : 0;
  const yl = yearLeft(now);
  const statusMain = md.reason || (stats ? statusSentence({ ...stats, battery }) : 'Systemwerte werden geladen …');
  const statusSmall =
    p.busySeconds && p.busySeconds >= 3
      ? `JARVIS ARBEITET · ${p.busySeconds} s · DU KANNST WEITER REDEN`
      : mode === 'alarm'
        ? 'NOTFALL-MODUS · ALLE FÄHIGKEITEN BEREIT · KURZE ANTWORTEN'
        : `TAGE IM JAHR ÜBRIG: ${yl.days} · WOCHEN: ${yl.weeks}${p.lastLatencyMs ? ` · ANTWORTZEIT ${(p.lastLatencyMs / 1000).toFixed(1).replace('.', ',')} s` : ''}`;
  const netMax = Math.max(1, ...net);
  const netPts = net.map((v, i) => `${i * 5},${36 - (v / netMax) * 30}`).join(' ');
  const wx = p.weather;
  // wie im Soll-Bild: vier Programme + Einstellungen (Programme änderbar in den Einstellungen)
  const tabs = settings.desktopApps.filter((a) => a.name !== 'Einstellungen').slice(0, 4);

  const hexItems = [
    { label: 'Mail', run: () => p.onSend('Zeig meine neuen Mails') },
    { label: 'Kalender', run: () => p.onSend('Was steht heute in meinem Kalender?') },
    // 0.48: öffnet das sichtbare Kamera-Fenster (Foto erst nach „Ja“/Klick)
    { label: 'Kamera', run: () => p.onSend('Was siehst du?') },
    { label: 'Lernen', run: () => p.onSend('Lernmodus') },
    { label: 'Globus', run: () => p.onSend('Zeig den Globus') },
    { label: 'Notiz', run: () => p.onSend('Lies meine Notizen') },
    { label: 'Musik', run: () => void window.jarvis.desktopMedia('play') },
    { label: 'Agent', run: p.onOpenAgent },
    // 0.50
    { label: 'Speicher', run: () => p.onSend('Räum meinen Speicher auf') },
    // 0.54: frei sprechen, erst mit „schick ab“ senden
    { label: 'Diktat', run: () => p.onSend('Diktat') },
    // 0.56: Handy-Brücke
    { label: 'Handy', run: () => p.onSend('Handy verbinden') },
    // 0.57: Dolmetscher (fragt nach der Sprache)
    { label: 'Dolmetscher', run: () => p.onSend('Dolmetscher') },
    // 0.59: Bildschirm-Hilfe (ein Foto auf Befehl)
    { label: 'Bildschirm', run: () => p.onSend('Schau auf meinen Bildschirm') },
    // 0.60
    { label: 'Gedächtnis', run: () => p.onSend('Was weißt du über mich?') },
    { label: 'Webseite', run: () => p.onSend('Fass mir diese Seite zusammen') },
    // 0.61
    { label: 'Rollen', run: () => p.onSend('Welche Rollen gibt es?') },
    { label: 'Projekte', run: () => p.onSend('Zeig meine GitHub-Projekte') },
    // 0.62
    { label: 'PDF', run: () => p.onSend('Füge PDFs zusammen') },
    { label: 'Foto-PDF', run: () => p.onSend('Mach aus den Fotos ein PDF') },
    // 0.63
    { label: 'Übertragen', run: () => p.onSend('Dateien auf die Speicherkarte übertragen') },
    // 0.64
    { label: 'Web-Hilfe', run: () => p.onSend('Web-Hilfe') },
    // 0.66
    { label: 'Standort', run: () => p.onSend('Teile meinen Standort') },
    // 0.67
    { label: 'Video', run: () => p.onSend('Video bearbeiten') },
    // 0.68
    { label: 'Mein Kanal', run: () => p.onSend('Mein YouTube-Kanal') },
    // 0.65: Hologramm wechseln (Gesicht ↔ eigene Rüstung)
    { label: 'Rüstung', run: () => p.onSend(settings.desktopAvatar === 'ruestung' ? 'Zeig das Gesicht' : 'Zeig die Rüstung') }
  ];

  return (
    <div className="hud-wrap">
      <div className={`hud design-${settings.designStyle}`} data-mode={mode} style={{ transform: `translate(${scale.x}px, ${scale.y}px) scale(${scale.k})` }}>
        <Background c={c} />
        {/* Rahmen */}
        <div className="plate" style={{ left: 0, top: 110, width: 70, height: 860 }} />
        <div className="vtext">STEUERUNG · HABIBI J.A.R.V.I.S.</div>
        <div className="plate" style={{ right: 0, top: 200, width: 56, height: 700 }} />
        <RightGauge c2={c2} value={battery ? battery.level : 1 - ramPct} />
        <div className="plate" style={{ left: 92, top: 14, width: 330, height: 76 }} />
        <svg width={90} height={90} style={{ left: 6, top: 6 }} viewBox="0 0 90 90">
          <defs>
            <radialGradient id="hj-mg">
              <stop offset="0" stopColor="#3A424A" />
              <stop offset="1" stopColor="#101418" />
            </radialGradient>
          </defs>
          <circle cx={45} cy={45} r={40} fill="url(#hj-mg)" stroke="#9AA6B0" strokeWidth={2} />
          <polygon points="45,16 70,30 70,60 45,74 20,60 20,30" fill="none" stroke={c2} strokeWidth={3} />
          <text x={45} y={53} textAnchor="middle" fontSize={22} fontWeight={700} fill="#F2FBFF">
            HJ
          </text>
        </svg>
        <div style={{ position: 'absolute', left: 112, top: 24, fontSize: 13, lineHeight: 1.5 }}>
          <b style={{ fontSize: 15 }}>{settings.userName || 'Alex'}</b>
          <br />
          <span style={{ color: '#9AA6B0' }}>HABIBI J.A.R.V.I.S. · Version {appVer || '…'}</span>
        </div>
        <div style={{ position: 'absolute', left: 330, top: 24, textAlign: 'center', fontSize: 11, letterSpacing: '.14em' }}>
          RAM
          <br />
          <b style={{ fontSize: 22, letterSpacing: 0 }}>{stats ? Math.round(ramPct * 100) : '–'}%</b>
        </div>
        <div className="mode">
          MODUS: <b>{MODE_LABEL[mode]}</b>
        </div>

        <button className="topbtn" style={{ left: 440 }} onClick={() => setGuard('shutdown')}>
          HERUNTERFAHREN
        </button>
        <button className="topbtn" style={{ left: 612 }} onClick={() => setGuard('restart')}>
          NEU STARTEN
        </button>
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) p.onSend(text.trim());
            setText('');
          }}
        >
          <b>J.A.R.V.I.S.</b>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder={`Wie kann ich helfen, ${settings.userName || 'Alex'}?`} disabled={busy} />
          <button type="button" className={'mic' + (state === 'listening' ? ' live' : '')} onClick={p.onMic} title="Mikrofon">
            {state === 'listening' ? '■' : '🎙'}
          </button>
        </form>
        <button className="topbtn" style={{ left: 1190 }} onClick={() => openApp('Word')}>
          WORD
        </button>
        <button className="topbtn" style={{ left: 1290 }} onClick={() => openApp('PowerPoint')}>
          POWERPOINT
        </button>
        <button className="topbtn" style={{ left: 1436 }} onClick={() => openApp('CapCut')}>
          CAPCUT
        </button>
        <button className="topbtn" style={{ left: 1540 }} onClick={() => (stats?.binCount ? setGuard('emptyBin') : show('Der Papierkorb ist leer.'))}>
          PAPIERKORB
        </button>
        <div className="date">
          <b>{now.getDate()}</b>
          <span>{now.toLocaleDateString('de-DE', { month: 'long' }).toUpperCase()}</span>
          <em>{now.toLocaleDateString('de-DE', { weekday: 'long' }).toUpperCase()}</em>
        </div>
        <div className="corner-btns">
          <button onClick={p.onSettings}>EINSTELLUNGEN</button>
          <button onClick={p.onExit}>NORMALE ANSICHT</button>
        </div>

        {mode === 'alarm' && (
          <div className="banner alarm">
            <span>⚠</span>NOTFALL-MODUS<span>⚠</span>
          </div>
        )}
        {mode === 'warn' && <div className="banner warn">⚠ {md.reason}</div>}

        {/* Links: Programm-Reiter (änderbar in den Einstellungen) */}
        {tabs.map((a, i) => (
          <button key={a.name} className="tab" style={{ left: 88, top: 130 + i * 52 }} onClick={() => (a.name === 'Einstellungen' ? p.onSettings() : openApp(a.name))}>
            <i>{a.name.slice(0, a.name.includes(' ') ? 1 : 1).toUpperCase()}</i>
            {a.name}
          </button>
        ))}
        {(
          <button className="tab" style={{ left: 88, top: 130 + tabs.length * 52 }} onClick={p.onSettings}>
            <i>⚙</i>Einstellungen
          </button>
        )}
        <button
          className={'tab hand-tab' + (handOn ? ' active' : '')}
          style={{ left: 88, top: 130 + (tabs.length + 1) * 52 }}
          onClick={p.onToggleHand}
          title={handOn ? 'Handsteuerung ausschalten (Kamera aus)' : 'Handsteuerung starten. Zwei Hände drehen und zoomen den 3D-Avatar.'}
        >
          <i>✋</i>{handOn ? 'Handsteuerung AN' : 'Handsteuerung'}
        </button>

        <div className="box" style={{ left: 310, top: 120, width: 250 }}>
          <h4>NETZWERK</h4>
          <div className="kv">
            <span>Internet</span>
            <u>{p.online ? 'verbunden' : 'getrennt'}</u>
          </div>
          <div className="kv">
            <span>Download</span>
            <u>{stats ? `${formatBytes(stats.netDown)}/s` : '–'}</u>
          </div>
          <div className="kv">
            <span>Upload</span>
            <u>{stats ? `${formatBytes(stats.netUp)}/s` : '–'}</u>
          </div>
          <svg width={220} height={40} style={{ position: 'relative' }}>
            <polyline points={netPts} fill="none" stroke={c} strokeWidth={1.4} />
          </svg>
        </div>
        <div className="box" style={{ left: 310, top: 330, width: 250 }}>
          <h4>SYSTEM</h4>
          <div className="kv">
            <span>CPU</span>
            <u>{stats ? Math.round(stats.cpu * 100) : '–'} %</u>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.round((stats?.cpu ?? 0) * 100)}%` }} />
          </div>
          <div className="kv">
            <span>Arbeitsspeicher</span>
            <u>{Math.round(ramPct * 100)} %</u>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.round(ramPct * 100)}%` }} />
          </div>
          <div className="kv">
            <span>C: frei</span>
            <u>{stats ? formatBytes(stats.diskFree) : '–'}</u>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.round((1 - diskUsed) * 100)}%` }} />
          </div>
          <div className="kv">
            <span>Akku</span>
            <u>{battery ? `${Math.round(battery.level * 100)} %${battery.charging ? ' · lädt' : ''}` : '–'}</u>
          </div>
        </div>
        <WeekBar now={now} c2={c2} />

        <Ring c={c} c2={c2} label={mode === 'alarm' ? 'ALARM' : RING_LABEL[state]} />
        <div className="clock">
          <small>{dateLong}</small>
          {time}
        </div>
        <div className="refl">{time}</div>

        {/* Mitte */}
        <HoloAvatar c={c} c2={c2} state={state} armor={settings.desktopAvatar === 'ruestung'} />
        <div className="links">
          <span>WEB</span>
          {WEB_LEFT.map((n) => {
            const l = webByName(n);
            return (
              <button key={n} onClick={() => openWeb(l?.url ?? RADIAL_FALLBACK[n])}>
                {n.toUpperCase()}
              </button>
            );
          })}
        </div>
        <div className="wx">
          {wx ? (
            <>
              <span className="cap">WETTER · {wx.place.name.toUpperCase()}</span>
              <br />
              <b>
                {Math.round(wx.current.temp)}° · {wx.current.text}
              </b>
              <br />
              gefühlt {Math.round(wx.current.feelsLike)}° · Wind {Math.round(wx.current.wind)} km/h
              <br />
              <br />
              {wx.days.slice(1, 3).map((d, i) => (
                <span key={d.date}>
                  <b>{i === 0 ? 'Morgen' : d.weekday}</b>
                  <br />
                  {Math.round(d.max)}° / {Math.round(d.min)}° · {d.text}
                  <br />
                </span>
              ))}
            </>
          ) : (
            <>
              <span className="cap">WETTER</span>
              <br />
              <button style={{ color: c, fontSize: 15, marginTop: 6 }} onClick={p.onSettings}>
                Ort festlegen →
              </button>
              <br />
              <span style={{ opacity: 0.8 }}>oder sag „Ich wohne in …“</span>
            </>
          )}
        </div>
        {p.lastReply && <div className="reply">{p.lastReply}</div>}
        <div className="status">
          <span>{statusMain}</span>
          <small>{statusSmall}</small>
        </div>

        {/* Rechts */}
        <div className="box" style={{ left: 1450, top: 110, width: 260 }}>
          <h4>FESTPLATTE</h4>
          <div className="kv">
            <span>C: belegt</span>
            <u>{stats ? `${formatBytes(stats.diskTotal - stats.diskFree)} / ${formatBytes(stats.diskTotal)}` : '–'}</u>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.round(diskUsed * 100)}%` }} />
          </div>
          <div className="kv">
            <span>Papierkorb</span>
            <u>{stats ? formatBytes(stats.binBytes) : '–'}</u>
          </div>
        </div>
        {mode === 'alarm' ? (
          <div className="quick">
            <div style={{ fontSize: 13, letterSpacing: '.2em', marginBottom: 10, color: '#FFB020' }}>SOFORT-AKTIONEN</div>
            <button className="qa" onClick={() => setSos(true)}>
              <i>☎</i>112 anrufen (Handy)
            </button>
            <button className="qa" onClick={() => show('Vertrauensperson ist noch nicht eingerichtet. Senden geht nur nach deiner Bestätigung.')}>
              <i>✉</i>Vertrauensperson benachrichtigen
            </button>
            <button className="qa" onClick={() => openWeb('https://www.google.com/maps')}>
              <i>⌖</i>Standort anzeigen
            </button>
            <button className="qa" onClick={() => openApp('Einstellungen')}>
              <i>⏻</i>Akku-Sparmodus an
            </button>
          </div>
        ) : (
          <Hexes c={c} items={hexItems} />
        )}
        <Radial c={c} c2={c2} time={time} links={['Gmail', 'YouTube', 'Instagram', 'WhatsApp'].map((n) => webByName(n) ?? { name: n, url: RADIAL_FALLBACK[n] })} onLink={openWeb} />
        {(
          [
            ['downloads', 1440, 950],
            ['music', 1556, 984],
            ['pictures', 1650, 984],
            ['documents', 1752, 950]
          ] as [DesktopFolder, number, number][]
        )
          .filter(([f]) => DESKTOP_FOLDERS.includes(f))
          .map(([f, x, y]) => (
            <button key={f} className="folder" style={{ left: x, top: y }} onClick={() => openFolder(f)}>
              {FOLDER_LABELS[f]}
            </button>
          ))}
        {wx && <WeatherGlobe temp={`${Math.round(wx.current.temp)}°C`} place={wx.place.name} />}
        <div className="plate" style={{ left: 1500, top: 1028, width: 360, height: 44 }} />
        <div className="media">
          <button onClick={() => void window.jarvis.desktopMedia('prev')} title="Zurück">
            ⏮
          </button>
          <button style={{ color: c }} onClick={() => void window.jarvis.desktopMedia('play')} title="Abspielen / Pause">
            ▶
          </button>
          <button onClick={() => void window.jarvis.desktopMedia('next')} title="Weiter">
            ⏭
          </button>
          <button onClick={() => void window.jarvis.desktopMedia('voldown')} title="Leiser">
            🔉
          </button>
          <button onClick={() => void window.jarvis.desktopMedia('volup')} title="Lauter">
            🔊
          </button>
          <span style={{ color: '#9AA6B0' }}>Medien</span>
        </div>

        {sos && (
          <div className="sos">
            <b>112</b>
            <p>Bitte nimm dein Handy und ruf selbst die 112 an. Jarvis kann nicht anrufen und ersetzt keinen Notruf.</p>
            <button onClick={() => setSos(false)}>Schließen</button>
          </div>
        )}
        {toast && <div className="hud-toast">{toast}</div>}
      </div>

      {/* Freigabe-Karte: Bestätigen nur mit echter Maus, nie per Geste */}
      {guard && (
        <div className="jd-guard-back">
          <div className="jd-guard">
            <div className="jd-title">FREIGABE NÖTIG</div>
            <h3>{GUARDED_TEXT[guard].title}</h3>
            <p>{GUARDED_TEXT[guard].what}</p>
            <p className="jd-muted">{GUARDED_TEXT[guard].undo}</p>
            {handOn && <p className="jd-warn">Die Handsteuerung ist an. Bitte zuerst ausschalten – Freigaben gibt es nie per Geste.</p>}
            <div className="jd-guard-btns">
              <button className="jd-btn" onClick={() => setGuard(null)}>
                Abbrechen
              </button>
              <button
                className="jd-btn danger"
                disabled={handOn}
                onClick={(e) => {
                  if (!isRealPointerClick({ isTrusted: e.nativeEvent.isTrusted, detail: e.detail, pointerType: (e.nativeEvent as PointerEvent).pointerType })) return; // NUR echter Maus-/Fingerklick, nie Tastatur (Vorfall 28.11.)
                  const a = guard;
                  setGuard(null);
                  window.jarvis.uiLog(`PC-Freigabe ${a} per Klick (Jarvis-Desktop)`); // 0.48: im Protokoll sichtbar, wie bestätigt wurde
                  void window.jarvis.desktopGuarded(a).then(result);
                }}
              >
                Bestätigen
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
