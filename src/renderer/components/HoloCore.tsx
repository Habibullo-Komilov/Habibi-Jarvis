// 3D-Holo-Kern (Alternative zum Globus, eigene Komponente – Globe.tsx bleibt unverändert).
// Bildschleife, Größe, Qualität, Strom sparen, Ersatzanzeige ohne 3D-Grafik.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { audioMeters, SILENT, type Bands } from '../lib/audioLevels';
import { createCoreScene } from '../holo/coreScene';
import { FramePacer } from '../lib/framePacer';
import { viewBus, zoomedDistance } from '../lib/viewBus';
import {
  AutoQuality,
  blendParams,
  cloneParams,
  CORE_STATES,
  qualityConfig,
  shownState,
  toCoreState,
  type AppState,
  type CoreQuality,
  type CoreState
} from '../holo/coreStates';

export interface CoreSettings {
  quality: CoreQuality;
  particles: number;
  speed: number;
  brightness: number;
  rays: boolean;
}

interface Props {
  state: AppState;
  offline: boolean;
  settings: CoreSettings;
}

/** Nur für den automatischen Test: Zustand erzwingen, Messwerte lesen (window.__coreTest) */
interface CoreTest {
  force?: CoreState | null;
  sample?: boolean;
  stats?: Record<string, unknown>;
}
const testHook = () => (window as unknown as { __coreTest?: CoreTest }).__coreTest;

export function HoloCore({ state, offline, settings }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ state, offline, settings });
  propsRef.current = { state, offline, settings };
  const [noGl, setNoGl] = useState(false);

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'high-performance' });
    } catch (e) {
      console.warn('WebGL nicht verfügbar – einfacher Modus', e);
      setNoGl(true);
      return;
    }
    el.appendChild(renderer.domElement);
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0.25, 6.4);
    camera.lookAt(0, 0, 0);
    const core = createCoreScene();
    // Schritt b: eigener Halter, damit Zwei-Hand-Drehen den Kern dreht, ohne seine eigene Animation zu stören
    const holder = new THREE.Group();
    holder.add(core.root);
    scene.add(holder);
    // 0.86 Kern-Gesten: Explosionsansicht (weich überblendet), greifen und drehen (mit Schwung nach dem Loslassen)
    let explodeTarget = 0;
    let explodeNow = 0;
    let grabbing = false;
    let turnVel = 0;
    const offView = viewBus.on((v) => {
      if (v.zoom) camera.position.setLength(zoomedDistance(camera.position.length(), v.zoom, 3.2, 12));
      if (v.rotate) holder.rotation.z -= v.rotate;
      if (v.explode !== undefined) explodeTarget = Math.max(0, Math.min(1, v.explode));
      if (v.grab !== undefined) {
        grabbing = v.grab;
        if (v.grab) turnVel = 0;
      }
      if (v.turn) {
        holder.rotation.y += v.turn.dx * 6;
        holder.rotation.x = Math.max(-0.9, Math.min(0.9, holder.rotation.x + v.turn.dy * 4));
        turnVel = v.turn.dx * 6;
      }
    });

    const auto = new AutoQuality();
    let built = '';
    let level: 'low' | 'medium' | 'high' = 'medium';
    let total = 0;
    const applyQuality = () => {
      const s = propsRef.current.settings;
      level = s.quality === 'auto' ? auto.level : s.quality;
      const q = qualityConfig(level, s.particles, s.rays, window.devicePixelRatio);
      const key = `${level}|${q.total}|${q.pixelRatio}`;
      core.setRays(q.rays);
      if (key === built) return;
      built = key;
      total = q.total;
      core.buildParticles(q.counts);
      renderer.setPixelRatio(q.pixelRatio);
      resize();
    };

    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
      core.setViewport(renderer.getDrawingBufferSize(new THREE.Vector2()).y, camera.fov);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    applyQuality();

    const params = cloneParams(CORE_STATES.IDLE);
    let shown: CoreState = 'IDLE';
    let errorSince: number | null = null;
    let lastCore: CoreState = 'IDLE';
    let last = performance.now();
    let lastDraw = 0;
    const start = last;
    let frames = 0;
    let fpsT = last;
    let fps = 0;
    let cpuMs = 0;
    let synth = 0;
    let raf = 0;
    let voiceFrames = 0;
    let voiceSum = 0;
    let firstVoiceMs: number | null = null;
    let firstMicMs: number | null = null;
    let lastBands: Bands = SILENT;
    if (testHook()) (window as unknown as { __audioMeters?: unknown }).__audioMeters = audioMeters;

    let timer: ReturnType<typeof setTimeout> | null = null;
    const pacer = new FramePacer();
    const loop = () => {
      const now = performance.now();
      const p = propsRef.current;
      const test = testHook();
      let target = toCoreState(p.state, p.offline);
      if (test?.force) target = test.force;
      if (target === 'ERROR' && lastCore !== 'ERROR') errorSince = now;
      lastCore = target;
      shown = test?.force ? target : shownState(target, errorSince, now, p.offline);
      // Höchstens 60 Bilder/s (auch bei 144-Hz-Bildschirmen); Ruhe/Offline 30 Bilder/s (Strom sparen)
      // (die ersten 5 s mit 60 Bildern/s → Messung für „Auto“)
      const calm = (shown === 'IDLE' || shown === 'OFFLINE') && now - start > 5000;
      const interval = calm ? 1000 / 30 : 1000 / 60;
      // Gleichmäßiger Takt (0.30.2): Soll-Zeitpunkte aufsummieren → auch bei 144 Hz genau 30/60 Bilder/s
      const draw = pacer.tick(now, interval);
      // Nächstes Bild erst kurz vor dem fälligen Zeitpunkt anmelden (sonst meldet sich die Seite 144×/s beim Grafiksystem)
      timer = pacer.schedule(now, loop, (id) => (raf = id));
      if (!draw) return; // dieser Bildschirm-Takt liegt zu früh → auslassen
      if (document.hidden) {
        last = now;
        return; // Fenster versteckt → nichts zeichnen
      }
      lastDraw = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const t0 = performance.now();

      blendParams(params, CORE_STATES[shown], dt);
      // 0.86: Explosionsansicht und Schwung
      const ex = explodeNow + (explodeTarget - explodeNow) * (1 - Math.pow(0.86, dt * 60));
      if (Math.abs(ex - explodeNow) > 0.0005 || (explodeTarget === 0 && explodeNow !== 0 && ex < 0.001)) {
        explodeNow = ex < 0.001 && explodeTarget === 0 ? 0 : ex;
        core.setExplode(explodeNow);
      }
      if (!grabbing && Math.abs(turnVel) > 0.0005) {
        holder.rotation.y += turnVel;
        turnVel *= Math.pow(0.92, dt * 60);
      }
      // Ton: Zuhören → Mikrofon; Sprechen → Piper-Stimme (echt) oder nachgebildet (Windows-Stimme)
      let bands: Bands = SILENT;
      const mic = audioMeters.mic.read(dt);
      const voice = audioMeters.voice.read(dt);
      if (shown === 'SPEAKING') {
        if (audioMeters.voice.active) {
          bands = voice;
          voiceFrames++;
          voiceSum += voice.level;
          if (firstVoiceMs === null && voice.level > 0.05) firstVoiceMs = now - audioMeters.voice.lastAttach;
        } else {
          synth += dt;
          const s = 0.35 + 0.35 * Math.abs(Math.sin(synth * 9)) * Math.abs(Math.sin(synth * 3.3));
          bands = { level: s, bass: s * 0.8, mid: s, high: s * 0.5 };
        }
      } else if (audioMeters.mic.active) {
        bands = mic;
        if (firstMicMs === null && mic.level > 0.05) firstMicMs = now - audioMeters.mic.lastAttach;
      }

      lastBands = bands;
      core.update({ dt, params, bands, speed: p.settings.speed, brightness: p.settings.brightness / 100 }, camera);
      renderer.render(scene, camera);
      cpuMs = cpuMs * 0.95 + (performance.now() - t0) * 0.05;

      // Messwerte für den Test: Farbe/Helligkeit der Mitte direkt aus dem eigenen 3D-Bild
      if (test?.sample) {
        test.sample = false;
        const W = gl.drawingBufferWidth;
        const H = gl.drawingBufferHeight;
        const px = new Uint8Array(4 * 25);
        let r = 0, g = 0, b = 0;
        for (const [fx, fy] of [[0.5, 0.5], [0.5, 0.62], [0.62, 0.5], [0.38, 0.5], [0.5, 0.38]]) {
          gl.readPixels(Math.floor(W * fx) - 2, Math.floor(H * fy) - 2, 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, px);
          for (let i = 0; i < 25; i++) {
            r += px[i * 4];
            g += px[i * 4 + 1];
            b += px[i * 4 + 2];
          }
        }
        test.stats = { ...test.stats, color: [Math.round(r / 125), Math.round(g / 125), Math.round(b / 125)] };
      }

      frames++;
      if (now - fpsT >= 1000) {
        fps = Math.round((frames * 1000) / (now - fpsT));
        frames = 0;
        fpsT = now;
        // „Auto“: nur messen, solange ohne Bremse (60 Bilder/s) gezeichnet wird
        if (p.settings.quality === 'auto' && !calm && auto.report(fps, now)) applyQuality();
        else applyQuality(); // Regler geändert?
      }
      if (test) {
        test.stats = {
          ...test.stats,
          state: shown,
          fps,
          cpuMs: Math.round(cpuMs * 100) / 100,
          quality: level,
          particles: total,
          gpu,
          voiceActive: audioMeters.voice.active,
          voiceFrames,
          voiceAvg: voiceFrames ? Math.round((voiceSum / voiceFrames) * 100) / 100 : 0,
          firstVoiceMs,
          firstMicMs,
          bands: Object.fromEntries(Object.entries(lastBands).map(([k, v]) => [k, Math.round(v * 100) / 100])),
          drawSize: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          explode: Math.round(explodeNow * 100) / 100,
          turnY: Math.round(holder.rotation.y * 100) / 100
        };
      }
    };
    loop();

    return () => {
      offView();
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
      ro.disconnect();
      core.dispose();
      renderer.dispose();
      renderer.forceContextLoss(); // 0.46.1: WebGL-Kontext sofort freigeben (Speicher bei langer Laufzeit)
      el.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="globe holo-core" ref={host}>
      {noGl && (
        <div className="globe-fallback" title="3D-Grafik nicht verfügbar – vereinfachte Ansicht">
          <div className="gf-ring r1" />
          <div className="gf-ring r2" />
          <div className="gf-ring r3" />
          <div className="gf-core" />
        </div>
      )}
    </div>
  );
}
