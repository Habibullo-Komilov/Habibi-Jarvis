import { describe, expect, it } from 'vitest';
import { BargeInDetector } from '../src/renderer/lib/conversation';
import { HandController, THUMB_HOLD_MS, type HandAction, type Pt } from '../src/shared/handlogic';

/** 43 ms je Messung (2048 Abtastwerte bei 48 kHz) */
const STEP = 2048 / 48;
function feed(d: BargeInDetector, ms: number, mic: (t: number) => number, ref: (t: number) => number | undefined, t0 = 0) {
  let fired = -1;
  for (let t = t0; t < t0 + ms; t += STEP) if (d.push(mic(t), STEP, ref(t)) && fired < 0) fired = t;
  return fired;
}

describe('Dazwischenreden mit Piper-Bezug (Ursache der Selbst-Unterbrechungen)', () => {
  // Jarvis-Stimme schwankt wie Sprache; ihr Echo kommt mit 35 % Stärke (Lautsprecher neben dem Mikrofon) im Mikrofon an
  const voice = (t: number) => 0.15 + 0.12 * Math.abs(Math.sin(t / 90));
  const echo = (t: number) => 0.35 * voice(t - 60);

  it('ALTES Verfahren: Stille vor dem ersten Piper-Satz → Schwelle zu niedrig → Echo löst fälschlich aus', () => {
    const d = new BargeInDetector();
    // 600 ms Stille (Piper rechnet noch), dann spricht Jarvis – nur Echo, der Benutzer schweigt
    const fired = feed(d, 6000, (t) => (t < 600 ? 0.002 : echo(t)), () => undefined);
    expect(fired).toBeGreaterThan(0); // Fehler nachgestellt
  });

  it('NEU: dasselbe Echo löst NICHT aus (eingemessen wird erst, wenn Jarvis hörbar spricht)', () => {
    const d = new BargeInDetector();
    const fired = feed(d, 8000, (t) => (t < 600 ? 0.002 : echo(t)), (t) => (t < 600 ? 0 : voice(t)));
    expect(fired).toBe(-1);
  });

  it('NEU: Pause zwischen zwei Sätzen (Hall) löst nicht aus', () => {
    const d = new BargeInDetector();
    const ref = (t: number) => (t < 600 || (t > 3000 && t < 3500) ? 0 : voice(t));
    const mic = (t: number) => (t < 600 ? 0.002 : t > 3000 && t < 3300 ? 0.03 : t > 3000 && t < 3500 ? 0.002 : echo(t));
    expect(feed(d, 6000, mic, ref)).toBe(-1);
  });

  it('NEU: der Benutzer spricht wirklich dazwischen → wird erkannt (in unter 1 s)', () => {
    const d = new BargeInDetector();
    feed(d, 2000, (t) => (t < 600 ? 0.002 : echo(t)), (t) => (t < 600 ? 0 : voice(t)));
    const fired = feed(d, 2000, (t) => echo(t) + 0.25, voice, 2000);
    expect(fired).toBeGreaterThan(0);
    expect(fired - 2000).toBeLessThan(1000);
  });

  it('NEU: Benutzer spricht, während Jarvis in einer Satzpause schweigt → wird erkannt', () => {
    const d = new BargeInDetector();
    feed(d, 2000, (t) => (t < 600 ? 0.002 : echo(t)), (t) => (t < 600 ? 0 : voice(t)));
    expect(feed(d, 1500, () => 0.09, () => 0, 2000)).toBeGreaterThan(0);
  });
});

function hand(x: number, y: number, r = 1): Pt[] {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ x, y: y + 0.1 }));
  lm[0] = { x, y: y + 0.3 };
  lm[9] = { x, y: y + 0.1 };
  lm[8] = { x, y };
  lm[4] = { x: x + r * 0.2, y };
  return lm;
}
function run(c: HandController, gesture: string, fromMs: number, toMs: number) {
  const acts: HandAction[] = [];
  for (let t = fromMs; t <= toMs; t += 33) acts.push(...c.update({ t, landmarks: hand(0.5, 0.5), gesture }));
  return acts;
}

describe('Neue Gesten: 👍 Bestätigen · 👎 Zurück', () => {
  it('👍 gehalten → genau einmal Enter', () => {
    const c = new HandController();
    const a = run(c, 'Thumb_Up', 0, THUMB_HOLD_MS + 1500);
    expect(a.filter((x) => x.type === 'key')).toEqual([{ type: 'key', key: 'enter' }]);
    expect(c.mode).toBe('bestätigen');
  });
  it('👎 gehalten → einmal Zurück; zu kurz → nichts', () => {
    const c = new HandController();
    expect(run(c, 'Thumb_Down', 0, THUMB_HOLD_MS - 100).filter((x) => x.type === 'key')).toEqual([]);
    run(c, 'Pointing_Up', 600, 800);
    expect(run(c, 'Thumb_Down', 900, 900 + THUMB_HOLD_MS + 100).filter((x) => x.type === 'key')).toEqual([{ type: 'key', key: 'back' }]);
  });
  it('erneut 👍 nach Zwischen-Geste → wieder Enter; in der Pause nichts', () => {
    const c = new HandController();
    run(c, 'Thumb_Up', 0, 800);
    run(c, 'Pointing_Up', 830, 1000);
    expect(run(c, 'Thumb_Up', 1030, 1800).some((x) => x.type === 'key')).toBe(true);
    // Pause einschalten (✋ 1 s still), dann 👍 → keine Taste
    run(c, 'Open_Palm', 1830, 3000);
    expect(c.isPaused).toBe(true);
    expect(run(c, 'Thumb_Up', 3030, 4000).some((x) => x.type === 'key')).toBe(false);
  });
});
