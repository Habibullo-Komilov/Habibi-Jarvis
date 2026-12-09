// 3D-Holo-Kern: reine Logik (ohne Three.js) → automatisch testbar.
// Sechs Zustände als Wertesätze, weiche Übergänge, Qualitätsstufen und automatische Qualitätsanpassung.

export type CoreState = 'IDLE' | 'LISTENING' | 'PROCESSING' | 'SPEAKING' | 'OFFLINE' | 'ERROR';
export type AppState = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error';
export type CoreQuality = 'auto' | 'low' | 'medium' | 'high';

/** App-Zustand → Kern-Zustand. Offline ersetzt nur die Ruhe (Zuhören/Sprechen bleiben sichtbar). */
export function toCoreState(s: AppState, offline: boolean): CoreState {
  switch (s) {
    case 'listening':
      return 'LISTENING';
    case 'transcribing':
    case 'thinking':
      return 'PROCESSING';
    case 'speaking':
      return 'SPEAKING';
    case 'error':
      return 'ERROR';
    default:
      return offline ? 'OFFLINE' : 'IDLE';
  }
}

/** Alle Werte, die ein Zustand an die Shader gibt (gleiten beim Wechsel weich ineinander) */
export interface CoreParams {
  /** Hauptfarbe innen / außen (0…1 RGB) */
  colA: [number, number, number];
  colB: [number, number, number];
  /** Akzentfarbe (Funken, Orbit) */
  accent: [number, number, number];
  /** Gesamthelligkeit */
  glow: number;
  /** Radius-Faktor (1 = normal, <1 zusammengezogen) */
  radius: number;
  /** Stärke des Fließens (Rauschfeld) */
  flow: number;
  /** Tempo des Fließens */
  flowSpeed: number;
  /** Atmen: Stärke */
  breathe: number;
  /** Drehgeschwindigkeit */
  spin: number;
  /** Wirbel (Punkte drehen um die Achse, je näher am Äquator desto stärker) */
  swirl: number;
  /** Wellen von innen nach außen (Sprechen) */
  wave: number;
  /** Wie stark der Ton auf die Punkte wirkt */
  audio: number;
  /** Halo: Ausdehnung */
  halo: number;
  /** Funkeln */
  sparkle: number;
  /** Lichtstrahlen */
  rays: number;
  /** Scan-Ring (Offline) */
  scan: number;
  /** Zittern (Fehler) */
  jitter: number;
  /** Orbit-Band Tempo */
  orbit: number;
}

const c = (hex: number): [number, number, number] => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

export const CORE_STATES: Record<CoreState, CoreParams> = {
  IDLE: {
    colA: c(0x7feaff), colB: c(0x1e6bff), accent: c(0x38d6ff), glow: 0.85, radius: 1, flow: 0.06, flowSpeed: 0.25, breathe: 0.025,
    spin: 0.08, swirl: 0, wave: 0, audio: 0.4, halo: 1, sparkle: 0.15, rays: 0.35, scan: 0, jitter: 0, orbit: 0.15
  },
  LISTENING: {
    colA: c(0xa8fff0), colB: c(0x10c9a8), accent: c(0x3dffb0), glow: 1.05, radius: 1.06, flow: 0.1, flowSpeed: 0.55, breathe: 0.015,
    spin: 0.14, swirl: 0, wave: 0, audio: 1, halo: 1.18, sparkle: 0.5, rays: 0.55, scan: 0, jitter: 0, orbit: 0.3
  },
  PROCESSING: {
    colA: c(0x9fd8ff), colB: c(0x2747ff), accent: c(0xf5c451), glow: 1.0, radius: 0.84, flow: 0.05, flowSpeed: 1.1, breathe: 0.01,
    spin: 0.5, swirl: 1, wave: 0, audio: 0.2, halo: 0.85, sparkle: 0.7, rays: 0.25, scan: 0, jitter: 0, orbit: 1.6
  },
  SPEAKING: {
    colA: c(0xf2fdff), colB: c(0x38d6ff), accent: c(0xbdf3ff), glow: 1.25, radius: 1.02, flow: 0.07, flowSpeed: 0.6, breathe: 0.01,
    spin: 0.16, swirl: 0, wave: 1, audio: 1, halo: 1.1, sparkle: 0.35, rays: 0.9, scan: 0, jitter: 0, orbit: 0.35
  },
  OFFLINE: {
    colA: c(0x6f8fb8), colB: c(0x1b2f63), accent: c(0xffb347), glow: 0.5, radius: 0.97, flow: 0.13, flowSpeed: 0.12, breathe: 0.02,
    spin: 0.035, swirl: 0, wave: 0, audio: 0.3, halo: 1.35, sparkle: 0.05, rays: 0.08, scan: 1, jitter: 0, orbit: 0.06
  },
  ERROR: {
    colA: c(0xffb3c0), colB: c(0xd11a3a), accent: c(0xff4d6d), glow: 0.95, radius: 0.95, flow: 0.12, flowSpeed: 1.6, breathe: 0.0,
    spin: 0.05, swirl: 0, wave: 0, audio: 0.2, halo: 1.0, sparkle: 0.2, rays: 0.15, scan: 0, jitter: 1, orbit: 0.1
  }
};

const KEYS = Object.keys(CORE_STATES.IDLE) as (keyof CoreParams)[];

export function cloneParams(p: CoreParams): CoreParams {
  return { ...p, colA: [...p.colA], colB: [...p.colB], accent: [...p.accent] };
}

/** Ein Schritt des weichen Übergangs: cur gleitet zu target (≈ 0,6 s bis fast angekommen) */
export function blendParams(cur: CoreParams, target: CoreParams, dtSec: number, tau = 0.18): CoreParams {
  const k = 1 - Math.exp(-Math.max(0, dtSec) / tau);
  for (const key of KEYS) {
    const a = cur[key] as number | number[];
    const b = target[key] as number | number[];
    if (Array.isArray(a)) for (let i = 0; i < 3; i++) a[i] += ((b as number[])[i] - a[i]) * k;
    else (cur as unknown as Record<string, number>)[key] = a + ((b as number) - a) * k;
  }
  return cur;
}

/** Ein Fehler wird nur kurz gezeigt, danach wieder der Grundzustand (ERROR_SHOW_MS) */
export const ERROR_SHOW_MS = 2500;
export function shownState(s: CoreState, errorSince: number | null, now: number, offline: boolean): CoreState {
  if (s === 'ERROR' && errorSince !== null && now - errorSince > ERROR_SHOW_MS) return offline ? 'OFFLINE' : 'IDLE';
  return s;
}

// ---------- Qualität ----------
export interface LayerCounts {
  core: number;
  shell: number;
  mid: number;
  halo: number;
  orbit: number;
}
export interface QualityConfig {
  counts: LayerCounts;
  total: number;
  pixelRatio: number;
  rays: boolean;
}

const BASE: Record<Exclude<CoreQuality, 'auto'>, { counts: LayerCounts; pixelRatio: number; rays: boolean }> = {
  low: { counts: { core: 600, shell: 3000, mid: 1400, halo: 700, orbit: 300 }, pixelRatio: 1, rays: false },
  medium: { counts: { core: 1500, shell: 8000, mid: 4000, halo: 2500, orbit: 1000 }, pixelRatio: 1.25, rays: true },
  high: { counts: { core: 3000, shell: 16000, mid: 8000, halo: 6000, orbit: 2000 }, pixelRatio: 2, rays: true }
};
export const MAX_PARTICLES = 70_000;

/** Qualitätsstufe + Partikel-Regler (25…200 %) + Strahlen-Schalter → konkrete Werte */
export function qualityConfig(level: Exclude<CoreQuality, 'auto'>, particlePct: number, raysOn: boolean, devicePixelRatio = 1): QualityConfig {
  const b = BASE[level];
  const pct = Math.max(25, Math.min(200, particlePct || 100)) / 100;
  let counts = Object.fromEntries(Object.entries(b.counts).map(([k, v]) => [k, Math.max(50, Math.round(v * pct))])) as unknown as LayerCounts;
  let total = Object.values(counts).reduce((s, v) => s + v, 0);
  if (total > MAX_PARTICLES) {
    const f = MAX_PARTICLES / total;
    counts = Object.fromEntries(Object.entries(counts).map(([k, v]) => [k, Math.floor(v * f)])) as unknown as LayerCounts;
    total = Object.values(counts).reduce((s, v) => s + v, 0);
  }
  return { counts, total, pixelRatio: Math.min(b.pixelRatio, Math.max(1, devicePixelRatio)), rays: b.rays && raysOn };
}

/** „Auto“: beginnt mit Mittel; unter 45 Bildern/s eine Stufe tiefer, über 58 (stabil) wieder höher – höchstens alle 10 s */
export class AutoQuality {
  level: Exclude<CoreQuality, 'auto'> = 'medium';
  private since = 0;
  private samples: number[] = [];
  private lastChange = -Infinity;
  private triedHigh = false;
  constructor(private readonly minGapMs = 10_000) {}

  /** Bilder/s einer Sekunde melden; liefert die neue Stufe, falls gewechselt wird */
  report(fps: number, nowMs: number): Exclude<CoreQuality, 'auto'> | null {
    if (!this.since) this.since = nowMs;
    this.samples.push(fps);
    if (this.samples.length > 3) this.samples.shift();
    if (this.samples.length < 3 || nowMs - this.lastChange < this.minGapMs) return null;
    const avg = this.samples.reduce((s, v) => s + v, 0) / this.samples.length;
    let next: Exclude<CoreQuality, 'auto'> | null = null;
    if (avg < 45) next = this.level === 'high' ? 'medium' : this.level === 'medium' ? 'low' : null;
    else if (avg >= 58 && this.level === 'medium' && !this.triedHigh) {
      next = 'high';
      this.triedHigh = true; // nur einmal probieren → kein Hin und Her
    }
    if (next) {
      this.level = next;
      this.lastChange = nowMs;
      this.samples = [];
    }
    return next;
  }
}
