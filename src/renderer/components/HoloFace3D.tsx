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

function facePoint(x: number, y: number) {
  const vertical = Math.sqrt(Math.max(0.02, 1 - (y / 1.02) ** 2));
  const taper = 1 - 0.18 * Math.max(0, -y);
  const halfWidth = 0.84 * vertical * taper;
  const horizontal = Math.max(-0.995, Math.min(0.995, x / Math.max(0.01, halfWidth)));
  const z = 0.43 * vertical * Math.sqrt(1 - horizontal * horizontal) + 0.025;
  return new THREE.Vector3(x, y, z);
}

function addCurve(parent: THREE.Object3D, points: THREE.Vector3[], material: THREE.LineBasicMaterial) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
  parent.add(new THREE.Line(geometry, material));
}

function createFaceGrid() {
  const positions: number[] = [];
  const columns = 28;
  const rows = 32;
  const point = (u: number, v: number) => {
    const phi = v * Math.PI;
    const taper = 1 - 0.18 * Math.max(0, -Math.cos(phi));
    const band = Math.sin(phi);
    const theta = u * Math.PI * 0.5;
    return new THREE.Vector3(Math.sin(theta) * 0.84 * band * taper, Math.cos(phi) * 1.02, Math.cos(theta) * 0.43 * band);
  };
  const segment = (a: THREE.Vector3, b: THREE.Vector3) => positions.push(a.x, a.y, a.z, b.x, b.y, b.z);

  for (let column = 0; column <= columns; column++) {
    const u = -0.98 + (1.96 * column) / columns;
    let previous = point(u, 0.025);
    for (let row = 1; row <= rows; row++) {
      const current = point(u, 0.025 + (0.95 * row) / rows);
      segment(previous, current);
      previous = current;
    }
  }
  for (let row = 2; row < rows; row += 2) {
    const v = 0.025 + (0.95 * row) / rows;
    let previous = point(-0.98, v);
    for (let column = 1; column <= columns * 2; column++) {
      const current = point(-0.98 + (1.96 * column) / (columns * 2), v);
      segment(previous, current);
      previous = current;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geometry;
}

export function HoloFace3D({ c, c2, state, onReady }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const propsRef = useRef({ c, c2, state, onReady });
  propsRef.current = { c, c2, state, onReady };

  useEffect(() => {
    const el = host.current;
    if (!el) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' });
    } catch (error) {
      console.warn('3D-Hologramm nicht verfügbar; verwende die 2D-Ersatzanzeige.', error);
      propsRef.current.onReady(false);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);
    camera.position.set(0, 0.22, 5);
    camera.lookAt(0, 0.22, 0);

    const avatar = new THREE.Group();
    scene.add(avatar);
    const head = new THREE.Group();
    head.position.y = 0.45;
    avatar.add(head);

    const faceMaterial = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending });
    const detailMaterial = new THREE.LineBasicMaterial({ color: c2, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending });
    const grid = new THREE.LineSegments(createFaceGrid(), faceMaterial);
    head.add(grid);

    for (const side of [-1, 1]) {
      const eye: THREE.Vector3[] = [];
      const brow: THREE.Vector3[] = [];
      for (let i = 0; i <= 20; i++) {
        const angle = (i / 20) * Math.PI;
        eye.push(facePoint(side * 0.3 + Math.cos(angle) * 0.17, 0.18 + Math.sin(angle) * 0.07));
        brow.push(facePoint(side * 0.3 + Math.cos(angle) * 0.2, 0.31 + Math.sin(angle) * 0.055));
      }
      addCurve(head, eye, detailMaterial);
      addCurve(head, brow, faceMaterial);

      const ear: THREE.Vector3[] = [];
      for (let i = 0; i <= 16; i++) {
        const angle = (i / 16) * Math.PI;
        ear.push(facePoint(side * (0.72 + Math.sin(angle) * 0.09), 0.12 + Math.cos(angle) * 0.2));
      }
      addCurve(head, ear, faceMaterial);
    }

    addCurve(head, [facePoint(0, 0.2), facePoint(0, 0.02), facePoint(-0.045, -0.16), facePoint(0, -0.22), facePoint(0.055, -0.16)], detailMaterial);
    const mouth: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) {
      const x = -0.23 + (0.46 * i) / 20;
      mouth.push(facePoint(x, -0.43 + 0.045 * (x / 0.23) ** 2));
    }
    addCurve(head, mouth, detailMaterial);

    const shoulderMaterial = new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: 0.38, blending: THREE.AdditiveBlending });
    addCurve(avatar, [new THREE.Vector3(-0.18, -0.45, 0), new THREE.Vector3(-0.2, -0.78, 0.03), new THREE.Vector3(-0.48, -0.92, 0), new THREE.Vector3(-0.75, -1.03, -0.02)], shoulderMaterial);
    addCurve(avatar, [new THREE.Vector3(0.18, -0.45, 0), new THREE.Vector3(0.2, -0.78, 0.03), new THREE.Vector3(0.48, -0.92, 0), new THREE.Vector3(0.75, -1.03, -0.02)], shoulderMaterial);

    const core = new THREE.Group();
    core.position.set(0, -0.82, 0.08);
    avatar.add(core);
    let handRotation = 0;
    let handScale = 1;
    const offView = viewBus.on((change) => {
      if (Number.isFinite(change.rotate)) handRotation = (handRotation + change.rotate!) % (Math.PI * 2);
      if (Number.isFinite(change.zoom) && change.zoom! > 0) handScale = Math.max(0.8, Math.min(1.35, handScale * change.zoom!));
    });
    const coreMaterial = new THREE.MeshBasicMaterial({ color: c2, wireframe: true, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending });
    const coreMesh = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 2), coreMaterial);
    core.add(coreMesh);
    const ringMaterial = new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.75, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
    const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.006, 4, 72), ringMaterial);
    ringA.rotation.x = 0.95;
    core.add(ringA);
    const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.004, 4, 64), ringMaterial.clone());
    ringB.rotation.y = 0.9;
    core.add(ringB);

    const resize = () => {
      const width = Math.max(1, el.clientWidth);
      const height = Math.max(1, el.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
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
      const current = performance.now();
      timer = setTimeout(frame, document.hidden ? 250 : 33);
      if (document.hidden) {
        previous = current;
        return;
      }
      const dt = Math.min(0.1, (current - previous) / 1000);
      previous = current;
      elapsed += dt;
      const p = propsRef.current;
      const meter = p.state === 'speaking' ? audioMeters.voice : p.state === 'listening' ? audioMeters.mic : null;
      const liveLevel = meter?.active ? meter.read(dt).level : 0;
      const pulse = p.state === 'thinking' || p.state === 'transcribing' ? 0.16 + 0.1 * Math.sin(elapsed * 3) : liveLevel;
      const activeColor = p.state === 'thinking' || p.state === 'transcribing' ? p.c2 : p.c;
      faceMaterial.color.set(activeColor);
      detailMaterial.color.set(p.c2);
      shoulderMaterial.color.set(p.c);
      coreMaterial.color.set(p.c2);
      ringMaterial.color.set(p.c);
      faceMaterial.opacity = 0.52 + pulse * 0.3;
      head.rotation.y = Math.sin(elapsed * 0.42) * 0.22 + liveLevel * 0.08;
      head.rotation.x = Math.sin(elapsed * 0.7) * 0.035;
      head.scale.set(1, 1 + pulse * 0.012, 1 + pulse * 0.018);
      avatar.rotation.y = handRotation;
      avatar.scale.setScalar(handScale);
      core.rotation.y += dt * (p.state === 'thinking' ? 1.5 : 0.55);
      ringB.rotation.z += dt * 0.7;
      core.scale.setScalar(1 + pulse * 0.16);
      renderer.render(scene, camera);
    };
    frame();

    return () => {
      if (timer) clearTimeout(timer);
      offView();
      observer.disconnect();
      avatar.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments || object instanceof THREE.Line) {
          object.geometry.dispose();
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) material.dispose();
        }
      });
      renderer.dispose();
      renderer.forceContextLoss(); // 0.46.1: WebGL-Kontext sofort freigeben (Speicher bei langer Laufzeit)
      if (el.contains(renderer.domElement)) el.removeChild(renderer.domElement);
    };
  }, []);

  return <div ref={host} className="holo3d-canvas" aria-hidden="true" />;
}
