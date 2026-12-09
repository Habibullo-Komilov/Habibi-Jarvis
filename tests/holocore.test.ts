import { describe, expect, it } from 'vitest';
import {
  AutoQuality,
  blendParams,
  cloneParams,
  CORE_STATES,
  ERROR_SHOW_MS,
  MAX_PARTICLES,
  qualityConfig,
  shownState,
  toCoreState,
  type CoreState
} from '../src/renderer/holo/coreStates';
import { computeBands, envelope } from '../src/renderer/lib/audioLevels';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';

describe('Zustände', () => {
  it('ordnet die App-Zustände den 6 Kern-Zuständen zu', () => {
    expect(toCoreState('idle', false)).toBe('IDLE');
    expect(toCoreState('idle', true)).toBe('OFFLINE');
    expect(toCoreState('listening', true)).toBe('LISTENING');
    expect(toCoreState('transcribing', false)).toBe('PROCESSING');
    expect(toCoreState('thinking', false)).toBe('PROCESSING');
    expect(toCoreState('speaking', true)).toBe('SPEAKING');
    expect(toCoreState('error', false)).toBe('ERROR');
  });

  it('die 6 Zustände sehen deutlich verschieden aus (Farbe oder Bewegung unterscheiden sich klar)', () => {
    const names = Object.keys(CORE_STATES) as CoreState[];
    expect(names).toHaveLength(6);
    for (const a of names)
      for (const b of names) {
        if (a >= b) continue;
        const A = CORE_STATES[a];
        const B = CORE_STATES[b];
        const col = Math.hypot(...A.colB.map((v, i) => v - B.colB[i]));
        const motion = Math.abs(A.swirl - B.swirl) + Math.abs(A.wave - B.wave) + Math.abs(A.scan - B.scan) + Math.abs(A.jitter - B.jitter) + Math.abs(A.radius - B.radius) * 4;
        expect(col + motion, `${a} vs ${b}`).toBeGreaterThan(0.25);
      }
  });

  it('Übergang ist weich: kein Sprung, nach ~0,6 s fast angekommen', () => {
    const cur = cloneParams(CORE_STATES.IDLE);
    blendParams(cur, CORE_STATES.PROCESSING, 1 / 60);
    const step = Math.abs(cur.radius - CORE_STATES.IDLE.radius) / Math.abs(CORE_STATES.PROCESSING.radius - CORE_STATES.IDLE.radius);
    expect(step).toBeGreaterThan(0);
    expect(step).toBeLessThan(0.15);
    for (let i = 0; i < 36; i++) blendParams(cur, CORE_STATES.PROCESSING, 1 / 60);
    const left = Math.abs(cur.radius - CORE_STATES.PROCESSING.radius) / Math.abs(CORE_STATES.PROCESSING.radius - CORE_STATES.IDLE.radius);
    expect(left).toBeLessThan(0.05);
    // die Vorlage selbst bleibt unverändert
    expect(CORE_STATES.IDLE.radius).toBe(1);
  });

  it('Fehler wird nur kurz gezeigt, dann Grundzustand', () => {
    expect(shownState('ERROR', 0, 1000, false)).toBe('ERROR');
    expect(shownState('ERROR', 0, ERROR_SHOW_MS + 1, false)).toBe('IDLE');
    expect(shownState('ERROR', 0, ERROR_SHOW_MS + 1, true)).toBe('OFFLINE');
    expect(shownState('SPEAKING', null, 99999, false)).toBe('SPEAKING');
  });
});

describe('Ton-Analyse', () => {
  const rate = 48000;
  const fft = 512;
  const spectrumAt = (hz: number) => {
    const f = new Uint8Array(fft / 2);
    const bin = Math.round(hz / (rate / fft));
    for (let i = bin - 1; i <= bin + 1; i++) f[i] = 255;
    return f;
  };
  it('tiefer Ton → Bass, mittlerer → Mitte, hoher → Höhen', () => {
    const lo = computeBands(spectrumAt(150), null, rate, fft);
    const mi = computeBands(spectrumAt(800), null, rate, fft);
    const hi = computeBands(spectrumAt(4000), null, rate, fft);
    expect(lo.bass).toBeGreaterThan(lo.mid);
    expect(lo.bass).toBeGreaterThan(lo.high);
    expect(hi.high).toBeGreaterThan(hi.mid);
    expect(hi.high).toBeGreaterThan(hi.bass);
    expect(mi.mid).toBeGreaterThan(0);
    expect(mi.high).toBe(0);
  });
  it('Stille → 0, lautes Signal → Pegel hoch', () => {
    expect(computeBands(new Uint8Array(256), new Float32Array(512), rate, fft)).toEqual({ level: 0, bass: 0, mid: 0, high: 0 });
    const t = new Float32Array(512).map((_, i) => 0.3 * Math.sin(i / 5));
    expect(computeBands(new Uint8Array(256), t, rate, fft).level).toBeGreaterThan(0.8);
  });
  it('Hüllkurve: schnell hoch (Echtzeit), langsamer runter', () => {
    const up = envelope(0, 1, 1 / 60);
    const down = 1 - envelope(1, 0, 1 / 60);
    expect(up).toBeGreaterThan(0.4); // nach einem Bild schon fast halb oben
    expect(down).toBeLessThan(up);
  });
});

describe('Qualität', () => {
  it('Stufen steigen, Regler wirkt, Obergrenze schützt', () => {
    const lo = qualityConfig('low', 100, true);
    const me = qualityConfig('medium', 100, true);
    const hi = qualityConfig('high', 100, true, 2);
    expect(lo.total).toBeLessThan(me.total);
    expect(me.total).toBeLessThan(hi.total);
    expect(lo.rays).toBe(false);
    expect(me.rays).toBe(true);
    expect(qualityConfig('medium', 100, false).rays).toBe(false);
    expect(qualityConfig('medium', 50, true).total).toBeLessThan(me.total * 0.55);
    expect(qualityConfig('high', 200, true).total).toBeLessThanOrEqual(MAX_PARTICLES);
    expect(qualityConfig('medium', 9999, true).total).toBe(qualityConfig('medium', 200, true).total);
    expect(hi.pixelRatio).toBe(2);
    expect(qualityConfig('high', 100, true, 1).pixelRatio).toBe(1);
  });
  it('Auto: schaltet bei Ruckeln herunter, nicht hektisch', () => {
    const a = new AutoQuality(10_000);
    expect(a.report(30, 1000)).toBeNull();
    expect(a.report(30, 2000)).toBeNull();
    expect(a.report(30, 3000)).toBe('low');
    expect(a.report(20, 4000)).toBeNull(); // schon unten
    const b = new AutoQuality(10_000);
    b.report(60, 1000);
    b.report(60, 2000);
    expect(b.report(60, 3000)).toBe('high');
    b.report(40, 4000);
    b.report(40, 5000);
    expect(b.report(40, 6000)).toBeNull(); // < 10 s seit letztem Wechsel
    expect(b.report(40, 12000)).toBeNull();
    expect(b.report(40, 13000)).toBe('medium'); // 10 s nach dem letzten Wechsel
  });
});

describe('Einstellungen', () => {
  it('Standard (seit 0.30.1, Wunsch des Inhabers): 3D-Kern; Umstellung nur einmal', () => {
    expect(DEFAULT_SETTINGS.coreView).toBe('core');
    expect(DEFAULT_SETTINGS.coreViewMigrated).toBe(false);
    // eigene Wahl „Globus“ nach der Umstellung bleibt erhalten
    expect(mergeSettings(DEFAULT_SETTINGS, { coreView: 'globe', coreViewMigrated: true }).coreView).toBe('globe');
    expect(DEFAULT_SETTINGS.coreQuality).toBe('auto');
  });
  it('ungültige Werte werden begrenzt', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { coreView: 'xyz', coreQuality: 'ultra', coreParticles: 999, coreSpeed: 0.1, coreBrightness: 5, coreRays: 'ja' } as never);
    expect(s.coreView).toBe('core');
    expect(s.coreQuality).toBe('auto');
    expect(s.coreParticles).toBe(200);
    expect(s.coreSpeed).toBe(0.5);
    expect(s.coreBrightness).toBe(30);
    expect(s.coreRays).toBe(true);
    expect(mergeSettings(DEFAULT_SETTINGS, { coreView: 'core' } as never).coreView).toBe('core');
  });
});
