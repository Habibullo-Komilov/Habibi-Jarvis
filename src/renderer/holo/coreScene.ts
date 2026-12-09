// 3D-Holo-Kern: Partikelschichten + Lichtstrahlen + Glühen. Die Bewegung rechnet die Grafikkarte (Vertex-Shader);
// der Prozessor schickt pro Bild nur ein paar Zahlen (Zeit, Zustand, Ton-Bänder).
// Nutzt das vorhandene Three.js – unabhängig vom Globus (Globe.tsx bleibt unverändert).
import * as THREE from 'three';
import type { Bands } from '../lib/audioLevels';
import type { CoreParams, LayerCounts } from './coreStates';

// 3D-Simplex-Rauschen (Ashima Arts / Stefan Gustavson, MIT-Lizenz)
const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`;

const VERT = /* glsl */ `
${NOISE}
attribute vec4 aRand; // x Phase, y Tempo, z Größe, w Akzent
uniform float uKind;  // 0 Glutkern, 1 Hauptschale, 2 Zwischenschale, 3 Halo, 4 Orbit
uniform float uSize, uScale, uLayerFlow;
uniform float uTime, uFlowTime, uSwirlPhase, uCounterPhase, uOrbitPhase;
uniform float uRadius, uFlow, uBreathe, uWave, uAudio, uHalo, uSparkle, uScan, uJitter;
uniform float uLevel, uBass, uMid, uHigh;
uniform vec3 uColA, uColB, uAccent;
varying vec3 vColor; varying float vAlpha;

vec3 rotY(vec3 p, float a){ float c=cos(a), s=sin(a); return vec3(c*p.x+s*p.z, p.y, -s*p.x+c*p.z); }

void main(){
  vec3 p = position;
  float rho = length(p);
  vec3 dir = rho > 0.0 ? p / rho : vec3(0.0, 1.0, 0.0);
  float ph = aRand.x * 6.2831;

  if (uKind > 3.5) {                       // Orbit-Band: dreht in der Ebene
    p = rotY(p, uOrbitPhase * (0.8 + aRand.y * 0.4));
  } else {
    if (uKind > 1.5 && uKind < 2.5) p = rotY(p, uCounterPhase); // Zwischenschale dreht gegenläufig
    // Wirbel beim Verarbeiten: am Äquator am stärksten
    p = rotY(p, uSwirlPhase * (1.0 - abs(dir.y)) * (0.7 + aRand.y * 0.6));
    dir = normalize(p);
  }

  // Atmen + Zustands-Radius
  float r = rho * uRadius * (1.0 + uBreathe * sin(uTime * 1.55 + rho * 2.0));
  // Ton je Schicht: Bass → Glutkern, Mitte → Hauptschale, Pegel → Zwischenschale, Höhen → Halo
  float n1 = snoise(dir * 2.3 + vec3(uFlowTime * 0.7));
  if (uKind < 0.5) r *= 1.0 + uBass * 0.55 * uAudio;
  else if (uKind < 1.5) r += uMid * 0.22 * uAudio * (0.55 + 0.45 * n1);
  else if (uKind < 2.5) r *= 1.0 + uLevel * 0.16 * uAudio;
  else if (uKind < 3.5) r *= uHalo + uHigh * 0.28 * uAudio;
  // Wellen von innen nach außen (Sprechen)
  r += uWave * (0.025 + uLevel * 0.16) * sin(rho * 10.0 - uTime * 7.5 + aRand.x * 0.6);
  p = dir * r;

  // Organisches Fließen (Rauschfeld)
  vec3 q = dir * 1.6 + vec3(uFlowTime);
  vec3 flow = vec3(snoise(q), snoise(q + vec3(17.1, 3.2, 9.7)), snoise(q + vec3(5.3, 29.4, 13.1)));
  p += flow * uFlow * uLayerFlow * (0.8 + uLevel * uAudio * 0.8);
  // Fehler: Zittern
  p += uJitter * 0.035 * vec3(sin(uTime * 53.0 + ph), sin(uTime * 61.0 + ph * 1.7), sin(uTime * 47.0 + ph * 2.3));

  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;

  // Tiefe: vorne größer/heller, hinten kleiner/dunkler
  float depth = clamp((mv.z + 6.4) / 2.6 + 0.5, 0.0, 1.0);
  float size = uSize * aRand.z * (0.65 + 0.55 * depth);
  gl_PointSize = max(1.0, size * uScale / -mv.z);

  // Funkeln
  float tw = pow(max(0.0, sin(uTime * (2.0 + aRand.y * 5.0) + ph * 7.0)), 14.0);
  float spark = tw * (uSparkle + uHigh * uAudio * 1.2);
  // Scan-Ring (Offline): ein heller Streifen läuft auf und ab
  float scanY = sin(uTime * 0.55) * 1.35;
  float scan = uScan * smoothstep(0.09, 0.0, abs(p.y - scanY)) * 1.6;

  vec3 base = mix(uColA, uColB, clamp(rho * 0.75 + n1 * 0.15, 0.0, 1.0));
  if (uKind < 0.5) base = mix(vec3(1.0), uColA, 0.35);
  float acc = step(0.88, aRand.w);
  if (uKind > 3.5) acc = max(acc, 0.6);
  vColor = mix(base, uAccent, acc * 0.85) + vec3(spark + scan);
  float kindAlpha = uKind < 0.5 ? 0.9 : uKind < 1.5 ? 0.75 : uKind < 2.5 ? 0.45 : uKind < 3.5 ? 0.35 : 0.55;
  vAlpha = kindAlpha * (0.35 + 0.65 * depth) * (1.0 + spark * 1.5);
}`;

const FRAG = /* glsl */ `
uniform float uGlow;
varying vec3 vColor; varying float vAlpha;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d);
  a = a * a * (1.0 + 2.0 * smoothstep(0.18, 0.0, d)); // heller Kern im Punkt
  gl_FragColor = vec4(vColor * a * vAlpha * uGlow, 1.0);
}`;

/** Zufallszahlen mit festem Startwert → gleiches Bild bei jedem Start */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function sphereDir(i: number, n: number, out: THREE.Vector3) {
  // Fibonacci-Kugel: gleichmäßig verteilt
  const y = 1 - ((i + 0.5) / n) * 2;
  const r = Math.sqrt(1 - y * y);
  const th = i * Math.PI * (3 - Math.sqrt(5));
  return out.set(Math.cos(th) * r, y, Math.sin(th) * r);
}

type Kind = 0 | 1 | 2 | 3 | 4;
function layerGeometry(kind: Kind, n: number, seed: number) {
  const rand = rng(seed);
  const pos = new Float32Array(n * 3);
  const rnd = new Float32Array(n * 4);
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    let rho = 1;
    if (kind === 0) {
      // Glutkern: Volumen, zur Mitte dichter
      v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
      rho = 0.34 * Math.pow(rand(), 0.6);
    } else if (kind === 1) {
      sphereDir(i, n, v);
      rho = 1.0 + (rand() - 0.5) * 0.025;
    } else if (kind === 2) {
      sphereDir(i, n, v);
      v.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.7);
      rho = 0.72 + rand() * 0.1;
    } else if (kind === 3) {
      v.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
      rho = 1.14 + Math.pow(rand(), 1.6) * 0.62;
    } else {
      const a = rand() * Math.PI * 2;
      const w = (rand() - 0.5) * 0.09;
      v.set(Math.cos(a), (rand() - 0.5) * 0.02, Math.sin(a));
      rho = 1.5 + w;
    }
    pos.set([v.x * rho, v.y * rho, v.z * rho], i * 3);
    rnd.set([rand(), rand(), 0.5 + rand(), rand()], i * 4);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aRand', new THREE.BufferAttribute(rnd, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 2.5);
  return g;
}

const LAYERS: { kind: Kind; key: keyof LayerCounts; size: number; flow: number }[] = [
  { kind: 0, key: 'core', size: 0.03, flow: 0.6 },
  { kind: 1, key: 'shell', size: 0.022, flow: 1 },
  { kind: 2, key: 'mid', size: 0.019, flow: 1.4 },
  { kind: 3, key: 'halo', size: 0.024, flow: 3.2 },
  { kind: 4, key: 'orbit', size: 0.017, flow: 0.4 }
];

export interface CoreFrame {
  dt: number;
  params: CoreParams;
  bands: Bands;
  /** 0,5 … 2 */
  speed: number;
  /** 0,3 … 1,5 */
  brightness: number;
}

export function createCoreScene() {
  const root = new THREE.Group();
  root.rotation.z = 0.18;
  const spinGroup = new THREE.Group();
  root.add(spinGroup);
  const orbitGroup = new THREE.Group();
  orbitGroup.rotation.set(1.18, 0, 0.32);
  root.add(orbitGroup);

  // gemeinsame Werte für alle Schichten (ein Objekt → einmal setzen, gilt überall)
  const U = {
    uTime: { value: 0 },
    uFlowTime: { value: 0 },
    uSwirlPhase: { value: 0 },
    uCounterPhase: { value: 0 },
    uOrbitPhase: { value: 0 },
    uScale: { value: 900 },
    uRadius: { value: 1 },
    uFlow: { value: 0.06 },
    uBreathe: { value: 0.02 },
    uWave: { value: 0 },
    uAudio: { value: 0.4 },
    uHalo: { value: 1 },
    uSparkle: { value: 0.1 },
    uScan: { value: 0 },
    uJitter: { value: 0 },
    uLevel: { value: 0 },
    uBass: { value: 0 },
    uMid: { value: 0 },
    uHigh: { value: 0 },
    uGlow: { value: 1 },
    uColA: { value: new THREE.Color() },
    uColB: { value: new THREE.Color() },
    uAccent: { value: new THREE.Color() }
  };

  let points: THREE.Points[] = [];
  function buildParticles(counts: LayerCounts) {
    for (const p of points) {
      p.parent?.remove(p);
      p.geometry.dispose();
      (p.material as THREE.Material).dispose();
    }
    points = LAYERS.map((L, i) => {
      const mat = new THREE.ShaderMaterial({
        uniforms: { ...U, uKind: { value: L.kind }, uSize: { value: L.size }, uLayerFlow: { value: L.flow } },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });
      const pts = new THREE.Points(layerGeometry(L.kind, counts[L.key], 1000 + i * 77), mat);
      pts.frustumCulled = false;
      (L.kind === 4 ? orbitGroup : spinGroup).add(pts);
      return pts;
    });
    applyExplode();
  }

  // Inneres Glühen (Fläche, die immer zur Kamera zeigt)
  const glowMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x7feaff) }, uPower: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uPower; varying vec2 vUv;
      void main(){ float d = length(vUv - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - d), 2.6) * 0.55 * uPower; gl_FragColor = vec4(uColor * a, 1.0); }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), glowMat);
  root.add(glow);

  // Dezente Lichtstrahlen aus der Mitte
  const rayMat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(0x7feaff) }, uPower: { value: 0.3 }, uTime: U.uTime },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform vec3 uColor; uniform float uPower; uniform float uTime; varying vec2 vUv;
      void main(){ float along = vUv.y; float across = abs(vUv.x - 0.5) * 2.0;
        float a = pow(1.0 - along, 1.8) * smoothstep(1.0, 0.0, across) * smoothstep(0.0, 0.08, along);
        a *= 0.75 + 0.25 * sin(uTime * 1.3 + along * 9.0);
        gl_FragColor = vec4(uColor * a * 0.22 * uPower, 1.0); }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending
  });
  const rays = new THREE.Group();
  const rayGeo = new THREE.PlaneGeometry(0.16, 2.6);
  rayGeo.translate(0, 1.3, 0); // beginnt in der Mitte
  const rr = rng(4242);
  for (let i = 0; i < 9; i++) {
    const m = new THREE.Mesh(rayGeo, rayMat);
    m.rotation.set(rr() * Math.PI * 2, rr() * Math.PI * 2, rr() * Math.PI * 2);
    rays.add(m);
  }
  root.add(rays);

  let spin = 0;
  const tmp = new THREE.Color();
  // 0.86 Explosionsansicht: jede Schicht fliegt in ihre eigene Richtung, der innere Kern zieht sich zusammen
  const EXPLODE: Record<number, { scale: number; off: [number, number, number] }> = {
    0: { scale: -0.35, off: [0, 0, 0] },
    1: { scale: 0.45, off: [-0.95, 0.55, 0] },
    2: { scale: 0.85, off: [0.95, -0.5, 0.25] },
    3: { scale: 1.4, off: [0, 0, 0] },
    4: { scale: 0.7, off: [0, 0.25, 0] }
  };
  let explode = 0;
  const applyExplode = () => {
    points.forEach((p, i) => {
      const x = EXPLODE[LAYERS[i].kind];
      p.scale.setScalar(Math.max(0.2, 1 + x.scale * explode));
      p.position.set(x.off[0] * explode, x.off[1] * explode, x.off[2] * explode);
    });
    rays.scale.setScalar(1 + explode * 0.8);
  };

  return {
    root,
    buildParticles,
    setRays(on: boolean) {
      rays.visible = on;
    },
    /** 0.86: Explosionsansicht 0 (zusammen) … 1 (weit auseinander) */
    setExplode(e: number) {
      explode = Math.max(0, Math.min(1, e));
      applyExplode();
    },
    /** Pixel-Maßstab für die Punktgröße (Höhe der Zeichenfläche in Pixeln, Blickwinkel der Kamera) */
    setViewport(drawHeight: number, fovDeg: number) {
      U.uScale.value = drawHeight / (2 * Math.tan((fovDeg * Math.PI) / 360));
    },
    update(f: CoreFrame, camera: THREE.Camera) {
      const P = f.params;
      const dt = f.dt * f.speed;
      U.uTime.value += dt;
      // Phasen werden aufsummiert → Tempowechsel ohne Sprünge
      U.uFlowTime.value += dt * P.flowSpeed * 0.6;
      U.uSwirlPhase.value += dt * P.swirl * 2.4;
      U.uCounterPhase.value -= dt * (0.12 + P.spin * 1.6);
      U.uOrbitPhase.value += dt * P.orbit;
      spin += dt * P.spin;
      spinGroup.rotation.y = spin;
      const b = f.bands;
      U.uRadius.value = P.radius;
      U.uFlow.value = P.flow;
      U.uBreathe.value = P.breathe;
      U.uWave.value = P.wave;
      U.uAudio.value = P.audio;
      U.uHalo.value = P.halo;
      U.uSparkle.value = P.sparkle;
      U.uScan.value = P.scan;
      U.uJitter.value = P.jitter;
      U.uLevel.value = b.level;
      U.uBass.value = b.bass;
      U.uMid.value = b.mid;
      U.uHigh.value = b.high;
      U.uGlow.value = P.glow * f.brightness;
      U.uColA.value.setRGB(...P.colA);
      U.uColB.value.setRGB(...P.colB);
      U.uAccent.value.setRGB(...P.accent);
      glow.quaternion.copy(camera.quaternion);
      glowMat.uniforms.uColor.value.copy(tmp.setRGB(...P.colA));
      glowMat.uniforms.uPower.value = (0.7 + b.level * P.audio * 0.9 + b.bass * P.audio * 0.5) * P.glow * f.brightness * (1 - 0.55 * explode);
      rays.rotation.y += dt * 0.05;
      rays.rotation.x += dt * 0.021;
      rayMat.uniforms.uColor.value.copy(tmp.setRGB(...P.colA));
      rayMat.uniforms.uPower.value = P.rays * (1 + b.level * P.audio * 1.5) * f.brightness;
    },
    dispose() {
      for (const p of points) {
        p.geometry.dispose();
        (p.material as THREE.Material).dispose();
      }
      glow.geometry.dispose();
      glowMat.dispose();
      rayGeo.dispose();
      rayMat.dispose();
    }
  };
}
export type CoreScene = ReturnType<typeof createCoreScene>;
