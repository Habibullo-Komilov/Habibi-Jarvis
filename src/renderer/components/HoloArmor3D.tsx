// 0.65: Eigenes Rüstungs-Hologramm (eigener Entwurf im JARVIS-Stil – keine Kopie einer Film-Rüstung).
// Kantiger Helm mit Visier-Schlitzen, Schulterplatten, Brustpanzer mit Energie-Kern, Arme. Reagiert auf Sprechen/Zuhören/Denken.
import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { audioMeters } from '../lib/audioLevels';
import { viewBus } from '../lib/viewBus';
import type { CoreBState } from './CoreB';

interface Props {
  c: string;
  c2: string;
  state: CoreBState;
  onReady: (ready: boolean) => void;
}

/** Kanten eines Körpers als Hologramm-Linien */
function wire(geo: THREE.BufferGeometry, mat: THREE.LineBasicMaterial, threshold = 12) {
  const l = new THREE.LineSegments(new THREE.EdgesGeometry(geo, threshold), mat);
  geo.dispose();
  return l;
}

function line(points: [number, number, number][], mat: THREE.LineBasicMaterial) {
  return new THREE.Line(new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p))), mat);
}

export function HoloArmor3D({ c, c2, state, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ c, c2, state, onReady });
  propsRef.current = { c, c2, state, onReady };

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    } catch {
      propsRef.current.onReady(false);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);
    camera.position.set(0, 0.1, 5.2);
    camera.lookAt(0, 0.05, 0);

    const add = (o: THREE.Object3D, parent: THREE.Object3D) => (parent.add(o), o);
    const mat = (color: string, opacity: number) => new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending });
    const shell = mat(c, 0.62);
    const trim = mat(c2, 0.85);
    const faint = mat(c, 0.28);

    const suit = new THREE.Group();
    scene.add(suit);

    // ---------- Helm (kantig, aus einem Dreh-Profil mit wenigen Segmenten) ----------
    const helmet = new THREE.Group();
    helmet.position.y = 0.82;
    suit.add(helmet);
    const profile = [
      [0.0, 0.62],
      [0.26, 0.58],
      [0.4, 0.44],
      [0.46, 0.2],
      [0.45, -0.05],
      [0.4, -0.26],
      [0.3, -0.4],
      [0.16, -0.47],
      [0.0, -0.49]
    ].map(([x, y]) => new THREE.Vector2(x, y));
    const helmGeo = new THREE.LatheGeometry(profile, 10);
    helmGeo.scale(1, 1, 0.92);
    add(wire(helmGeo, shell, 8), helmet);
    // Visier (Front-Platte) und Augen-Schlitze
    const z = 0.43;
    add(line([[-0.34, 0.22, z - 0.04], [-0.12, 0.12, z + 0.02], [0.12, 0.12, z + 0.02], [0.34, 0.22, z - 0.04]], trim), helmet);
    add(line([[-0.34, 0.22, z - 0.04], [-0.3, -0.18, z - 0.03], [-0.12, -0.36, z], [0.12, -0.36, z], [0.3, -0.18, z - 0.03], [0.34, 0.22, z - 0.04]], shell), helmet);
    const eyeMat = new THREE.MeshBasicMaterial({ color: c2, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const eyes: THREE.Mesh[] = [];
    for (const s of [-1, 1]) {
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(0.17 * s, 0.035);
      shape.lineTo(0.2 * s, -0.005);
      shape.lineTo(0.03 * s, -0.035);
      shape.closePath();
      const eye = new THREE.Mesh(new THREE.ShapeGeometry(shape), eyeMat);
      eye.position.set(0.04 * s, 0.07, z + 0.03);
      helmet.add(eye);
      eyes.push(eye);
    }
    // Mittel-Grat und Mundgitter
    add(line([[0, 0.62, 0.05], [0, 0.48, 0.32], [0, 0.26, z + 0.01]], trim), helmet);
    for (let i = 0; i < 4; i++) add(line([[-0.1, -0.2 - i * 0.04, z + 0.005], [0.1, -0.2 - i * 0.04, z + 0.005]], faint), helmet);

    // ---------- Hals + Brustpanzer ----------
    const torso = new THREE.Group();
    torso.position.y = -0.05;
    suit.add(torso);
    add(wire(new THREE.CylinderGeometry(0.17, 0.22, 0.22, 8, 1, true), faint), torso).position.y = 0.36;
    const chestGeo = new THREE.CylinderGeometry(0.62, 0.42, 0.95, 8, 2);
    chestGeo.scale(1, 1, 0.55);
    const chest = add(wire(chestGeo, shell, 20), torso);
    chest.position.y = -0.18;
    // Brust-Platten (V-Form) und Bauchsegmente
    add(line([[-0.55, 0.18, 0.24], [-0.12, -0.12, 0.33], [0, -0.04, 0.34], [0.12, -0.12, 0.33], [0.55, 0.18, 0.24]], trim), torso);
    for (let i = 0; i < 3; i++) {
      const y = -0.36 - i * 0.12;
      const w = 0.3 - i * 0.03;
      add(line([[-w, y, 0.26], [w, y, 0.26]], faint), torso);
    }
    // Energie-Kern (eigenes Sechseck-Design)
    const core = new THREE.Group();
    core.position.set(0, 0.04, 0.33);
    torso.add(core);
    const coreMat = new THREE.MeshBasicMaterial({ color: c2, wireframe: true, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending });
    const coreMesh = new THREE.Mesh(new THREE.CircleGeometry(0.11, 6), coreMat);
    core.add(coreMesh);
    const ringMat = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.8, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.13, 0.15, 6), ringMat);
    core.add(ring);

    // ---------- Schultern + Arme ----------
    for (const s of [-1, 1]) {
      const pauldronGeo = new THREE.SphereGeometry(0.26, 7, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      pauldronGeo.scale(1.25, 0.85, 1);
      const p = add(wire(pauldronGeo, shell, 10), torso);
      p.position.set(0.72 * s, 0.22, 0);
      p.rotation.z = -0.35 * s;
      const upper = add(wire(new THREE.CylinderGeometry(0.13, 0.11, 0.55, 6), faint), torso);
      upper.position.set(0.82 * s, -0.18, 0);
      upper.rotation.z = 0.12 * s;
      const fore = add(wire(new THREE.CylinderGeometry(0.12, 0.1, 0.5, 6), shell), torso);
      fore.position.set(0.9 * s, -0.68, 0.04);
      fore.rotation.z = 0.08 * s;
      add(line([[0.86 * s, -0.5, 0.15], [0.94 * s, -0.86, 0.15]], trim), torso);
    }

    // Boden-Ring (Projektionsfläche)
    const base = add(new THREE.Mesh(new THREE.RingGeometry(0.9, 0.93, 48), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })), scene) as THREE.Mesh;
    base.rotation.x = -Math.PI / 2;
    base.position.y = -1.25;

    let handRotation = 0;
    let handScale = 1;
    const offView = viewBus.on((change) => {
      if (Number.isFinite(change.rotate)) handRotation = (handRotation + change.rotate!) % (Math.PI * 2);
      if (Number.isFinite(change.zoom) && change.zoom! > 0) handScale = Math.max(0.8, Math.min(1.35, handScale * change.zoom!));
    });

    const resize = () => {
      const w = Math.max(1, el.clientWidth);
      const h = Math.max(1, el.clientHeight);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    resize();
    propsRef.current.onReady(true);

    let previous = performance.now();
    let elapsed = 0;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const frame = () => {
      const now = performance.now();
      timer = setTimeout(frame, document.hidden ? 250 : 33);
      if (document.hidden) {
        previous = now;
        return;
      }
      const dt = Math.min(0.1, (now - previous) / 1000);
      previous = now;
      elapsed += dt;
      const p = propsRef.current;
      const meter = p.state === 'speaking' ? audioMeters.voice : p.state === 'listening' ? audioMeters.mic : null;
      const level = meter?.active ? meter.read(dt).level : 0;
      const thinking = p.state === 'thinking' || p.state === 'transcribing';
      const pulse = thinking ? 0.18 + 0.12 * Math.sin(elapsed * 3) : level;
      shell.color.set(thinking ? p.c2 : p.c);
      faint.color.set(p.c);
      trim.color.set(p.c2);
      eyeMat.color.set(p.c2);
      coreMat.color.set(p.c2);
      ringMat.color.set(p.c);
      shell.opacity = 0.5 + pulse * 0.3;
      eyeMat.opacity = 0.55 + Math.min(0.45, pulse * 1.2) + 0.1 * Math.sin(elapsed * 2);
      for (const e of eyes) e.scale.y = 1 + pulse * 0.6;
      // ruhiges „Atmen“, leichtes Kopfdrehen
      suit.rotation.y = handRotation + Math.sin(elapsed * 0.35) * 0.28;
      suit.scale.setScalar(handScale * (1 + Math.sin(elapsed * 1.1) * 0.006));
      helmet.rotation.y = Math.sin(elapsed * 0.5) * 0.12 + level * 0.06;
      helmet.rotation.x = Math.sin(elapsed * 0.8) * 0.03;
      core.rotation.z += dt * (thinking ? 2 : 0.6);
      core.scale.setScalar(1 + pulse * 0.35);
      base.rotation.z += dt * 0.3;
      renderer.render(scene, camera);
    };
    frame();

    return () => {
      if (timer) clearTimeout(timer);
      offView();
      observer.disconnect();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments || o instanceof THREE.Line) {
          o.geometry.dispose();
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={host} className="holo3d-canvas" aria-hidden="true" />;
}
