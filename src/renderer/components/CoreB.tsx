// Jarvis-Kern „Entwurf B“ (Cyan mit Gold/Orange-Kern) – eigene 2D-Zeichnung, sparsam: höchstens 30 Bilder/s,
// zeichnet nichts, wenn das Fenster versteckt ist. Zustände: Warten · Zuhören · Denken · Sprechen.
import { useEffect, useRef } from 'react';
import { audioMeters } from '../lib/audioLevels';

export type CoreBState = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking';

const CYAN = [0, 229, 255];
const DIM = [0, 120, 160];
const CORE_HOT = [255, 236, 200];
const CORE = [255, 122, 26];
const GOLD = [255, 181, 71];
const THINK = [255, 140, 40];
const rgba = (c: number[], a: number) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

export function CoreB({ state }: { state: CoreBState }) {
  const host = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    const el = host.current!;
    const cv = document.createElement('canvas');
    cv.style.width = '100%';
    cv.style.height = '100%';
    cv.style.display = 'block';
    el.appendChild(cv);
    const g = cv.getContext('2d')!;
    let W = 0,
      H = 0,
      DPR = 1;
    const resize = () => {
      DPR = Math.min(1.5, window.devicePixelRatio || 1); // Grenze spart Grafikleistung
      W = cv.width = Math.max(1, el.clientWidth * DPR);
      H = cv.height = Math.max(1, el.clientHeight * DPR);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    const ring = (cx: number, cy: number, r: number, color: string, width: number, dash: number[] = [], rot = 0) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.strokeStyle = color;
      g.lineWidth = width;
      g.setLineDash(dash);
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
      g.restore();
    };
    const ticks = (cx: number, cy: number, r: number, n: number, len: number, color: string, rot: number, major: number) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(rot);
      g.strokeStyle = color;
      g.lineWidth = DPR;
      g.setLineDash([]);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const L = i % major === 0 ? len * 2 : len;
        g.beginPath();
        g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        g.lineTo(Math.cos(a) * (r + L), Math.sin(a) * (r + L));
        g.stroke();
      }
      g.restore();
    };
    const orbit = (cx: number, cy: number, rx: number, ry: number, tilt: number, color: string, dots: number, t: number, speed: number, dot: number[]) => {
      g.save();
      g.translate(cx, cy);
      g.rotate(tilt);
      g.strokeStyle = color;
      g.lineWidth = DPR;
      g.setLineDash([]);
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.stroke();
      for (let i = 0; i < dots; i++) {
        const a = t * speed + (i / dots) * Math.PI * 2;
        const x = Math.cos(a) * rx,
          y = Math.sin(a) * ry;
        const gr = g.createRadialGradient(x, y, 0, x, y, 9 * DPR);
        gr.addColorStop(0, rgba(dot, 0.95));
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr;
        g.beginPath();
        g.arc(x, y, 9 * DPR, 0, Math.PI * 2);
        g.fill();
      }
      g.restore();
    };

    const start = performance.now();
    let last = start;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let lvl = 0;
    const frame = () => {
      timer = setTimeout(frame, 33); // höchstens 30 Bilder/s
      if (document.hidden) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t = (now - start) / 1000;
      const st = stateRef.current;
      const think = st === 'thinking' || st === 'transcribing';
      const listen = st === 'listening';
      const speak = st === 'speaking';
      // Sprechen: echte Lautstärke der Stimme, sonst nachgebildet
      let voice = 0;
      if (speak) {
        const v = audioMeters.voice.active ? audioMeters.voice.read(dt).level : 0.35 + 0.65 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 2.9));
        lvl += (v - lvl) * 0.35;
        voice = Math.min(1, lvl * 1.4);
      } else lvl = 0;
      const breath = 0.5 + 0.5 * Math.sin(t * (listen ? 2.2 : 1.1));
      const coreC = think ? THINK : CORE;
      const glowA = (listen ? 0.75 : 0.5) + breath * 0.2 + voice * 0.4;
      const cx = W / 2,
        cy = H / 2,
        R = Math.min(W, H) * 0.34;
      g.clearRect(0, 0, W, H);
      g.setLineDash([]);

      orbit(cx, cy, R * 1.5, R * 0.42, -0.55, rgba(CYAN, 0.22), 2, t, 0.35, GOLD);
      orbit(cx, cy, R * 1.22, R * 0.3, 0.42, rgba(CYAN, 0.16), 3, t, -0.5, CYAN);
      const sp = think ? 1.6 : listen ? 1.0 : 0.35;
      ticks(cx, cy, R * 1.08, 120, 4 * DPR, rgba(CYAN, 0.35), t * 0.02, 10);
      ring(cx, cy, R * 1.02, rgba(CYAN, 0.55 + voice * 0.3), 1.2 * DPR);
      ring(cx, cy, R * 0.92, rgba(CYAN, 0.45), 2 * DPR, [2 * DPR, 7 * DPR], t * 0.12 * sp);
      for (let k = 0; k < 3; k++) {
        const a0 = -t * 0.25 * sp * (think ? -1.4 : 1) + (k * Math.PI * 2) / 3;
        g.strokeStyle = rgba(CYAN, 0.85);
        g.lineWidth = 3 * DPR;
        g.beginPath();
        g.arc(cx, cy, R * 0.82 + voice * 6 * DPR, a0, a0 + 1.4);
        g.stroke();
      }
      ring(cx, cy, R * 0.74, rgba(think ? THINK : CYAN, 0.35), DPR, [14 * DPR, 6 * DPR], t * (listen ? 1.4 : 0.4) * (think ? -1 : 1));
      ticks(cx, cy, R * 0.62, 60, 3 * DPR, rgba(think ? THINK : GOLD, 0.55), -t * 0.3 * sp, 5);
      for (let k = 0; k < 4; k++) {
        const a = t * 0.05 + k * (Math.PI / 2) + 0.4;
        const x = cx + Math.cos(a) * R * 1.02,
          y = cy + Math.sin(a) * R * 1.02;
        ring(x, y, 7 * DPR, rgba(CYAN, 0.8), 1.2 * DPR);
        g.fillStyle = rgba(CYAN, 0.8);
        g.beginPath();
        g.arc(x, y, 2 * DPR, 0, Math.PI * 2);
        g.fill();
      }
      if (speak) {
        g.strokeStyle = rgba(GOLD, 0.8);
        g.lineWidth = 1.5 * DPR;
        g.beginPath();
        for (let i = 0; i <= 180; i++) {
          const a = (i / 180) * Math.PI * 2;
          const rr = R * 0.56 + Math.sin(a * 12 + t * 9) * 6 * DPR * voice + Math.sin(a * 5 - t * 4) * 4 * DPR * voice;
          const x = cx + Math.cos(a) * rr,
            y = cy + Math.sin(a) * rr;
          if (i) g.lineTo(x, y);
          else g.moveTo(x, y);
        }
        g.stroke();
      }
      const cr = R * (0.46 + breath * 0.02 + voice * 0.05);
      const gr = g.createRadialGradient(cx, cy, 0, cx, cy, cr * 1.6);
      gr.addColorStop(0, rgba(CORE_HOT, 0.95 * glowA + 0.05));
      gr.addColorStop(0.25, rgba(coreC, 0.75 * glowA));
      gr.addColorStop(0.6, rgba(coreC, 0.18 * glowA));
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = gr;
      g.beginPath();
      g.arc(cx, cy, cr * 1.6, 0, Math.PI * 2);
      g.fill();
      g.globalCompositeOperation = 'source-over';
      ring(cx, cy, cr, rgba(coreC, 0.9), 2.5 * DPR);
      ring(cx, cy, cr * 0.86, rgba(CORE_HOT, 0.35), DPR, [3 * DPR, 5 * DPR], -t * 0.6 * sp);
      for (let i = 0; i < 90; i++) {
        const a = i * 2.399 + t * 0.15 * (i % 2 ? 1 : -1);
        const rr = cr * 0.8 * Math.sqrt((i * 0.618) % 1);
        g.fillStyle = rgba(CORE_HOT, 0.35 + (0.4 * ((i * 7) % 3)) / 3);
        g.fillRect(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1.6 * DPR, 1.6 * DPR);
      }
    };
    frame();
    return () => {
      if (timer) clearTimeout(timer);
      ro.disconnect();
      cv.remove();
    };
  }, []);

  return <div ref={host} className="core-b" aria-hidden="true" />;
}
