import { describe, expect, it } from 'vitest';
import { ClapDetector } from '../src/renderer/lib/clap';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';

/** Simuliert Lautstärke-Messwerte alle 15 ms: Grundrauschen + Ereignisse. */
function run(events: { at: number; shape: number[] }[], totalMs = 4000, noise = 0.01, sensitivity = 0.5) {
  const d = new ClapDetector(sensitivity);
  const hits: number[] = [];
  for (let t = 0; t <= totalMs; t += 15) {
    let level = noise;
    for (const e of events) {
      const i = Math.floor((t - e.at) / 15);
      if (i >= 0 && i < e.shape.length) level = Math.max(level, e.shape[i]);
    }
    if (d.feed(level, t)) hits.push(t);
  }
  return hits;
}
// Klatscher: sofort laut, nach ~60 ms wieder leise
const CLAP = [0.8, 0.5, 0.2, 0.08, 0.03];
// Sprache/Musik: laut über 600 ms
const SPEECH = Array.from({ length: 40 }, (_, i) => 0.3 + 0.2 * Math.sin(i));
// Tür knallt einmal
const BANG = [0.9, 0.6, 0.3, 0.1, 0.03];

describe('Klatsch-Erkennung', () => {
  it('zweimal klatschen (Abstand 400 ms) → löst genau einmal aus', () => {
    expect(run([{ at: 1000, shape: CLAP }, { at: 1400, shape: CLAP }])).toHaveLength(1);
  });

  it('einmal klatschen oder ein einzelner Knall → nichts', () => {
    expect(run([{ at: 1000, shape: CLAP }])).toHaveLength(0);
    expect(run([{ at: 1000, shape: BANG }])).toHaveLength(0);
  });

  it('zwei Klatscher zu weit auseinander (1,5 s) → nichts', () => {
    expect(run([{ at: 500, shape: CLAP }, { at: 2000, shape: CLAP }])).toHaveLength(0);
  });

  it('Sprechen oder Musik → nichts (klingt nicht schnell ab)', () => {
    expect(run([{ at: 500, shape: SPEECH }, { at: 1500, shape: SPEECH }, { at: 2500, shape: SPEECH }])).toHaveLength(0);
  });

  it('viermal schnell hintereinander → höchstens EIN Aufwecken (Stufe 1: Rhythmus eher gar nicht)', () => {
    expect(run([{ at: 1000, shape: CLAP }, { at: 1350, shape: CLAP }, { at: 1700, shape: CLAP }, { at: 2050, shape: CLAP }]).length).toBeLessThanOrEqual(1);
  });

  it('leises Klatschen: nur bei hoher Empfindlichkeit', () => {
    const soft = [0.3, 0.15, 0.05, 0.02];
    const ev = [{ at: 1000, shape: soft }, { at: 1450, shape: soft }];
    expect(run(ev, 4000, 0.01, 0.1)).toHaveLength(0);
    expect(run(ev, 4000, 0.01, 0.9)).toHaveLength(1);
  });

  it('Stufe 1: Klatscher mit Nachhall (120 ms) → löst trotzdem aus', () => {
    const REVERB = [0.8, 0.5, 0.2, 0.09, 0.07, 0.06, 0.05, 0.03];
    expect(run([{ at: 1000, shape: REVERB }, { at: 1450, shape: REVERB }])).toHaveLength(1);
  });

  it('Stufe 1: Rhythmus/Musik mit Schlägen (weiter nach dem 2. Schlag) → nichts', () => {
    const beats = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ at: 800 + i * 400, shape: CLAP }));
    expect(run(beats)).toHaveLength(0);
  });

  it('Stufe 1: Doppelklatschen mitten im Gespräch (keine Ruhe davor) → nichts', () => {
    expect(run([{ at: 600, shape: SPEECH }, { at: 1210, shape: CLAP }, { at: 1600, shape: CLAP }])).toHaveLength(0);
  });

  it('Stufe 1: leiser Klatscher + sehr lauter Knall (ungleich) → nichts', () => {
    expect(run([{ at: 1000, shape: [0.3, 0.12, 0.05, 0.02] }, { at: 1400, shape: [1, 0.7, 0.3, 0.1, 0.03] }], 4000, 0.01, 0.9)).toHaveLength(0);
  });

  it('Stufe 1: Lärm zwischen den Klatschern → nichts', () => {
    expect(run([{ at: 1000, shape: CLAP }, { at: 1150, shape: [0.2, 0.25, 0.2, 0.22, 0.2, 0.2] }, { at: 1500, shape: CLAP }])).toHaveLength(0);
  });

  it('in lauter Umgebung muss das Klatschen deutlich lauter sein', () => {
    const ev = [{ at: 1500, shape: [0.35, 0.15, 0.06] }, { at: 1900, shape: [0.35, 0.15, 0.06] }];
    expect(run(ev, 4000, 0.08)).toHaveLength(0); // Grundrauschen hoch
  });
});

describe('Einstellungen Start & Aufwecken', () => {
  it('Standard: Autostart, Hintergrund, Klatschen an, mittlere Empfindlichkeit', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ autoStart: true, runInBackground: true, clapWake: true, clapSensitivity: 0.5 });
  });
  it('ausschalten bleibt aus; ungültige Empfindlichkeit wird begrenzt', () => {
    const s = mergeSettings(DEFAULT_SETTINGS, { clapWake: false, autoStart: false, clapSensitivity: 7 });
    expect(s.clapWake).toBe(false);
    expect(s.autoStart).toBe(false);
    expect(s.clapSensitivity).toBe(1);
  });
});
