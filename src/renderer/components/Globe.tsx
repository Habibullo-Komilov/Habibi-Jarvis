// Holografischer 3D-Globus mit Three.js.
// Kontinente bestehen aus Lichtpunkten (Daten: Natural Earth über das Paket world-atlas, gemeinfrei).
import { useEffect, useRef, useState } from 'react';
import { viewBus, zoomedDistance } from '../lib/viewBus';
import * as THREE from 'three';
import { feature } from 'topojson-client';
import { geoEquirectangular, geoPath } from 'd3-geo';
import land110 from 'world-atlas/land-110m.json';
import { FramePacer } from '../lib/framePacer';

export type JarvisState = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error';

export const THEMES = {
  blue: { primary: 0x38d6ff, secondary: 0x1e7bff, accent: 0xf5c451, glow: 0x0a6cff },
  green: { primary: 0x3dffb0, secondary: 0x10b981, accent: 0xf5c451, glow: 0x059669 },
  gold: { primary: 0xffd166, secondary: 0xf59e0b, accent: 0x38d6ff, glow: 0xb45309 },
  // 0.90: Komplett-Designs
  ironman: { primary: 0x00d8ff, secondary: 0x0091b3, accent: 0xff3333, glow: 0x006f8a },
  neon: { primary: 0xff4fd8, secondary: 0x8b5cf6, accent: 0x22d3ee, glow: 0x6d28d9 },
  glass: { primary: 0x9be7ff, secondary: 0x60a5fa, accent: 0xf5c451, glow: 0x1e6fa8 },
  edel: { primary: 0xd4af37, secondary: 0xa8892c, accent: 0xf3efe6, glow: 0x6b5a1e }
} as const;

const STATE_COLOR: Partial<Record<JarvisState, number>> = {
  listening: 0x3dffb0,
  transcribing: 0x3dffb0,
  thinking: 0xf5c451,
  error: 0xff4d6d
};

const CITIES: [string, number, number][] = [
  ['Berlin', 52.52, 13.405],
  ['Duschanbe', 38.56, 68.77],
  ['Moskau', 55.75, 37.62],
  ['Teheran', 35.69, 51.39],
  ['New York', 40.71, -74.0],
  ['Tokio', 35.68, 139.69],
  ['Dubai', 25.2, 55.27],
  ['São Paulo', -23.55, -46.63],
  ['Kapstadt', -33.92, 18.42],
  ['Sydney', -33.87, 151.21],
  ['Peking', 39.9, 116.4],
  ['London', 51.5, -0.12]
];

function latLonToVec(lat: number, lon: number, r: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new THREE.Vector3(-r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta));
}

/** Zeichnet die Landmasse auf eine unsichtbare Leinwand und prüft je Punkt, ob er auf Land liegt. */
function landPoints(count: number, r: number): Float32Array {
  const W = 1024,
    H = 512;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d', { willReadFrequently: true })!;
  const geo = feature(land110 as any, (land110 as any).objects.land) as any;
  const proj = geoEquirectangular().scale(W / (2 * Math.PI)).translate([W / 2, H / 2]);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  geoPath(proj, ctx)(geo);
  ctx.fill();
  const img = ctx.getImageData(0, 0, W, H).data;
  const pts: number[] = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const lat = (Math.asin(y) * 180) / Math.PI;
    const lon = ((((i * golden * 180) / Math.PI) % 360) + 360) % 360 - 180;
    const px = Math.floor(((lon + 180) / 360) * W);
    const py = Math.floor(((90 - lat) / 180) * H);
    if (img[(py * W + px) * 4] > 128) {
      const v = latLonToVec(lat, lon, r);
      pts.push(v.x, v.y, v.z);
    }
  }
  console.debug('globe land points', pts.length / 3);
  return new Float32Array(pts);
}

interface Props {
  theme: keyof typeof THEMES;
  state: JarvisState;
  /** Liefert den aktuellen Audio-Pegel 0..1 (Mikrofon oder Sprachausgabe) */
  level: () => number;
}

export function Globe({ theme, state, level }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  const themeRef = useRef(theme);
  const levelRef = useRef(level);
  const [noGl, setNoGl] = useState(false);
  stateRef.current = state;
  themeRef.current = theme;
  levelRef.current = level;

  useEffect(() => {
    const el = host.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      // Ohne 3D-Grafik (z. B. veralteter Grafiktreiber) zeigen wir einen einfachen animierten Kern statt abzustürzen.
      console.warn('WebGL nicht verfügbar – einfacher Modus', e);
      setNoGl(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 0.4, 6.4);
    camera.lookAt(0, 0, 0);

    const world = new THREE.Group();
    world.rotation.z = 0.41; // Erdachse
    scene.add(world);
    const spin = new THREE.Group();
    world.add(spin);

    const R = 1.6;
    const t0 = THEMES[themeRef.current];

    // Innerer dunkler Kern
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(R * 0.985, 64, 64),
      new THREE.MeshBasicMaterial({ color: 0x020812 })
    );
    spin.add(core);

    // Längen-/Breitengrade
    const gridMat = new THREE.LineBasicMaterial({ color: t0.secondary, transparent: true, opacity: 0.12 });
    const grid = new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.SphereGeometry(R, 36, 18)), gridMat);
    spin.add(grid);

    // Kontinente als Lichtpunkte
    const dotGeo = new THREE.BufferGeometry();
    dotGeo.setAttribute('position', new THREE.BufferAttribute(landPoints(26000, R * 1.002), 3));
    const dotMat = new THREE.PointsMaterial({
      color: t0.primary,
      size: 0.026,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    spin.add(new THREE.Points(dotGeo, dotMat));

    // Atmosphäre (Leuchten am Rand) per Shader
    const atmoMat = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(t0.glow) }, uPower: { value: 1.0 } },
      vertexShader: `varying vec3 vN; varying vec3 vV;
        void main(){ vN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `uniform vec3 uColor; uniform float uPower; varying vec3 vN; varying vec3 vV;
        void main(){ float d = max(-dot(vN, vV), 0.0); float f = pow(d, 3.5) * 0.75 * uPower; gl_FragColor = vec4(uColor, f); }`,
      transparent: true,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
      depthWrite: false
    });
    const atmo = new THREE.Mesh(new THREE.SphereGeometry(R * 1.18, 64, 64), atmoMat);
    world.add(atmo);

    // 0.91: LIVE – echte Erdbeben der letzten 24 h (US-Erdbebenwarte USGS, über den Hauptprozess, alle 10 min neu) als leuchtende Punkte
    const quakeGroup = new THREE.Group();
    spin.add(quakeGroup);
    const quakeMat = new THREE.PointsMaterial({ color: 0xff5a36, size: 0.09, transparent: true, opacity: 0.95, depthWrite: false });
    const haloMat = new THREE.PointsMaterial({ color: 0xffb627, size: 0.22, transparent: true, opacity: 0.35, depthWrite: false });
    let quakeAlive = true;
    const loadQuakes = async () => {
      try {
        const r = await window.jarvis.liveQuakes();
        if (!quakeAlive || !r.ok || !r.value) return;
        quakeGroup.clear();
        const pos: number[] = [];
        for (const q of r.value) {
          const v = latLonToVec(q.lat, q.lon, R * 1.012);
          pos.push(v.x, v.y, v.z);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
        quakeGroup.add(new THREE.Points(g, quakeMat), new THREE.Points(g, haloMat));
      } catch {
        /* offline – keine Live-Punkte */
      }
    };
    void loadQuakes();
    const quakeTimer = setInterval(() => void loadQuakes(), 10 * 60_000);
    const pulseTimer = setInterval(() => {
      const s = (Date.now() % 1600) / 1600;
      haloMat.size = 0.12 + s * 0.28;
      haloMat.opacity = 0.5 * (1 - s);
    }, 60);

    // Städte mit pulsierenden Markern
    const cityGroup = new THREE.Group();
    spin.add(cityGroup);
    const markerMat = new THREE.MeshBasicMaterial({ color: t0.accent, transparent: true, opacity: 0.95 });
    const ringMatCity = new THREE.MeshBasicMaterial({ color: t0.accent, transparent: true, opacity: 0.6, side: THREE.DoubleSide });
    const pulses: THREE.Mesh[] = [];
    const cityVecs = CITIES.map(([, la, lo]) => latLonToVec(la, lo, R * 1.005));
    cityVecs.forEach((v) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), markerMat);
      m.position.copy(v);
      cityGroup.add(m);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.04, 32), ringMatCity.clone());
      ring.position.copy(v);
      ring.lookAt(v.clone().multiplyScalar(2));
      cityGroup.add(ring);
      pulses.push(ring);
    });

    // Datenbögen von Berlin zu anderen Städten
    const arcs: { line: THREE.Line; total: number; offset: number }[] = [];
    const arcMat = new THREE.LineBasicMaterial({ color: t0.accent, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending });
    for (let i = 1; i < cityVecs.length; i++) {
      const a = cityVecs[0],
        b = cityVecs[i];
      const mid = a.clone().add(b).multiplyScalar(0.5);
      const lift = R * (1.15 + a.distanceTo(b) * 0.18);
      mid.setLength(lift);
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      const pts = curve.getPoints(80);
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(g, arcMat);
      spin.add(line);
      arcs.push({ line, total: pts.length, offset: Math.random() * 3 });
    }

    // Orbit-Ringe (gold) – drehen sich unabhängig
    const orbitMat = new THREE.MeshBasicMaterial({ color: t0.accent, transparent: true, opacity: 0.35, side: THREE.DoubleSide });
    const orbitMat2 = new THREE.MeshBasicMaterial({ color: t0.primary, transparent: true, opacity: 0.25, side: THREE.DoubleSide });
    const ring1 = new THREE.Mesh(new THREE.RingGeometry(R * 1.32, R * 1.335, 128, 1, 0, Math.PI * 1.6), orbitMat);
    ring1.rotation.x = Math.PI / 2.9;
    const ring2 = new THREE.Mesh(new THREE.RingGeometry(R * 1.45, R * 1.457, 128, 1, 0, Math.PI * 1.1), orbitMat2);
    ring2.rotation.x = Math.PI / 1.7;
    ring2.rotation.y = 0.5;
    const ring3 = new THREE.Mesh(new THREE.RingGeometry(R * 1.58, R * 1.585, 128, 1, 0.5, Math.PI * 0.6), orbitMat);
    ring3.rotation.x = Math.PI / 2.6;
    ring3.rotation.y = -0.6;
    scene.add(ring1, ring2, ring3);

    // Schwebende Partikel im Hintergrund
    const starGeo = new THREE.BufferGeometry();
    const sp = new Float32Array(900 * 3);
    for (let i = 0; i < sp.length; i++) sp[i] = (Math.random() - 0.5) * 16;
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const starMat = new THREE.PointsMaterial({ color: t0.secondary, size: 0.015, transparent: true, opacity: 0.5 });
    scene.add(new THREE.Points(starGeo, starMat));

    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    // Maus ziehen = Globus drehen
    let dragging = false,
      lastX = 0,
      lastY = 0,
      velX = 0,
      tiltX = 0;
    const down = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      velX = (e.clientX - lastX) * 0.005;
      spin.rotation.y += velX;
      tiltX = Math.max(-0.6, Math.min(0.6, tiltX + (e.clientY - lastY) * 0.003));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const up = () => (dragging = false);
    renderer.domElement.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    // Schritt b: Zwei-Hand-Geste – Zoom (Kamera näher/weiter) und Drehen (wie ein Lenkrad)
    // 0.86 Kern-Gesten: Explosionsansicht (Schalen gehen auseinander, Ringe nach oben/unten), greifen und drehen
    let exTarget = 0;
    let exNow = 0;
    let handGrab = false;
    const offView = viewBus.on((v) => {
      if (v.zoom) camera.position.z = zoomedDistance(camera.position.z, v.zoom, 3.4, 11);
      if (v.rotate) {
        spin.rotation.y += v.rotate * 1.5;
        velX = 0;
      }
      if (v.explode !== undefined) exTarget = Math.max(0, Math.min(1, v.explode));
      if (v.grab !== undefined) {
        handGrab = v.grab;
        if (v.grab) velX = 0;
      }
      if (v.turn) {
        spin.rotation.y += v.turn.dx * 6;
        velX = v.turn.dx * 1.2;
        tiltX = Math.max(-0.6, Math.min(0.6, tiltX + v.turn.dy * 3));
      }
    });

    const startTime = performance.now();
    let raf = 0;
    let lvl = 0;
    const tmpColor = new THREE.Color();
    // Bildraten-Grenze (0.30.1, mit Zustimmung des Inhabers): Ruhe 30, sonst 60 Bilder/s statt Bildschirm-Takt (144 Hz).
    // Damit der Globus genau so schnell dreht wie vorher, wird der Bildschirm-Takt zuerst gemessen (refMs)
    // und jede Bewegung pro Bild mit k = vergangene Zeit / refMs hochgerechnet.
    // 0.30.2: Takt über FramePacer (Soll-Zeitpunkte aufsummiert) → auch bei 144 Hz genau 30/60 Bilder/s.
    // Aussehen und Geschwindigkeit unverändert: k rechnet weiterhin mit dem gemessenen Bildschirm-Takt.
    const pacer = new FramePacer();
    let lastDraw = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const loop = () => {
      const nowMs = performance.now();
      const gap = stateRef.current === 'idle' ? 1000 / 30 : 1000 / 60;
      const measured = pacer.refMs > 0;
      const draw = pacer.tick(nowMs, gap);
      // Nächstes Bild anmelden. Begrenzt: erst kurz vor dem fälligen Bild – sonst meldet sich die Seite trotzdem
      // bei jedem Bildschirm-Takt (144×/s) beim Grafiksystem, und das kostet fast genauso viel wie Zeichnen.
      timer = pacer.schedule(nowMs, loop, (id) => (raf = id));
      if (!draw) return; // dieser Bildschirm-Takt liegt zu früh → auslassen
      const refMs = pacer.refMs;
      const k = measured ? Math.min(10, (nowMs - (lastDraw || nowMs - refMs)) / refMs) : 1;
      lastDraw = nowMs;
      const a8 = 1 - Math.pow(0.92, k);
      const t = (performance.now() - startTime) / 1000;
      const st = stateRef.current;
      const th = THEMES[themeRef.current];
      const targetLvl = st === 'speaking' ? 0.35 + 0.35 * Math.abs(Math.sin(t * 9)) * Math.abs(Math.sin(t * 3.3)) : levelRef.current();
      lvl += (targetLvl - lvl) * (1 - Math.pow(0.8, k));

      const speed = st === 'thinking' ? 0.012 : st === 'listening' ? 0.004 : 0.0022;
      // 0.86: Explosionsansicht weich überblenden
      const ex = exNow + (exTarget - exNow) * (1 - Math.pow(0.86, k));
      if (Math.abs(ex - exNow) > 0.0005 || (exTarget === 0 && exNow !== 0)) {
        exNow = exTarget === 0 && ex < 0.001 ? 0 : ex;
        spin.children.forEach((c, i) => {
          if (i > 0) c.scale.setScalar(1 + exNow * (0.25 + 0.2 * (i % 5)));
        });
        ring1.position.y = exNow * 1.1;
        ring3.position.y = -exNow * 1.1;
        ring2.scale.setScalar(1 + 0.6 * exNow);
      }
      if (!dragging && !handGrab) {
        velX *= Math.pow(0.95, k);
        spin.rotation.y += (speed + velX) * k;
      }
      world.rotation.x += (tiltX - world.rotation.x) * (1 - Math.pow(0.9, k));

      ring1.rotation.z = t * 0.25;
      ring2.rotation.z = -t * 0.18;
      ring3.rotation.z = t * (st === 'thinking' ? 0.9 : 0.12);

      const stateColor = STATE_COLOR[st];
      tmpColor.set(stateColor ?? th.glow);
      atmoMat.uniforms.uColor.value.lerp(tmpColor, a8);
      atmoMat.uniforms.uPower.value = 0.9 + lvl * 1.6 + (st === 'thinking' ? 0.3 * Math.sin(t * 6) : 0);
      dotMat.color.lerp(tmpColor.set(stateColor && st !== 'thinking' ? stateColor : th.primary), a8);
      gridMat.color.lerp(tmpColor.set(th.secondary), a8);
      starMat.color.lerp(tmpColor.set(th.secondary), a8);
      orbitMat.color.lerp(tmpColor.set(th.accent), a8);
      orbitMat2.color.lerp(tmpColor.set(th.primary), a8);
      markerMat.color.lerp(tmpColor.set(th.accent), a8);
      arcMat.color.lerp(tmpColor.set(th.accent), a8);

      const s = 1 + lvl * 0.05;
      world.scale.setScalar(s);

      pulses.forEach((p, i) => {
        const k = (t * 0.8 + i * 0.37) % 1;
        p.scale.setScalar(1 + k * 2.5);
        (p.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - k);
        (p.material as THREE.MeshBasicMaterial).color.lerp(tmpColor.set(th.accent), a8);
      });
      arcs.forEach((a) => {
        const k = ((t * 0.35 + a.offset) % 1.6) / 1.6;
        const start = Math.floor(k * a.total);
        a.line.geometry.setDrawRange(Math.max(0, start - 25), 25);
      });

      renderer.render(scene, camera);
    };
    loop();

    return () => {
      quakeAlive = false;
      clearInterval(quakeTimer);
      clearInterval(pulseTimer);
      cancelAnimationFrame(raf);
      if (timer) clearTimeout(timer);
      ro.disconnect();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      offView();
      renderer.dispose();
      renderer.forceContextLoss(); // 0.46.1: WebGL-Kontext sofort freigeben (Speicher bei langer Laufzeit)
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
        else mat?.dispose?.();
      });
      el.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="globe" ref={host}>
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
