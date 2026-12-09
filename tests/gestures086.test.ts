import { describe, expect, it } from 'vitest';
import { cleanCoreAction, CoreGestures, parseCoreGestureCommand, type HandAction, type Pt } from '../src/shared/handlogic';

/** künstliche Hand: Handgröße size, Daumen am Zeigefinger (pinch) oder abgespreizt */
const palm = (x: number, y: number, size: number, pinch = false): Pt[] => {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ x, y }));
  lm[0] = { x, y: y + size };
  lm[5] = { x: x - size * 0.3, y };
  lm[9] = { x, y };
  lm[13] = { x: x + size * 0.2, y };
  lm[17] = { x: x + size * 0.4, y: y + size * 0.1 };
  lm[8] = { x: x - size * 0.3, y: y - size * 0.6 };
  lm[4] = pinch ? { x: x - size * 0.25, y: y - size * 0.6 } : { x: x - size * 0.9, y: y - size * 0.1 };
  return lm;
};

function play(g: CoreGestures, frames: { lm: Pt[] | null; gesture?: string }[], t0 = 0) {
  const out: HandAction[] = [];
  frames.forEach((f, i) => out.push(...g.update({ t: t0 + i * 33, landmarks: f.lm, gesture: f.gesture ?? 'None' })));
  return { out, t: t0 + frames.length * 33 };
}
const rep = (n: number, f: { lm: Pt[] | null; gesture?: string }) => Array.from({ length: n }, () => f);
const core = (out: HandAction[]) => out.filter((a): a is Extract<HandAction, { type: 'core' }> => a.type === 'core');

describe('0.86 u: Kern-Gesten', () => {
  it('offene Hand → Explosionsansicht, Faust → wieder zusammen', () => {
    const g = new CoreGestures(true);
    const a = play(g, rep(12, { lm: palm(0.5, 0.5, 0.26), gesture: 'Open_Palm' }));
    expect(core(a.out).map((x) => x.explode)).toEqual([1]); // erst nach 250 ms, nur einmal
    expect(g.mode).toBe('offen');
    // kleinere Hand (weiter weg) → weniger weit auseinander
    const small = new CoreGestures(true);
    expect(core(play(small, rep(12, { lm: palm(0.5, 0.5, 0.16), gesture: 'Open_Palm' })).out)[0].explode).toBe(0.4);
    const b = play(g, rep(10, { lm: palm(0.5, 0.5, 0.26), gesture: 'Closed_Fist' }), a.t);
    expect(core(b.out).map((x) => x.explode)).toEqual([0]);
    expect(g.mode).toBe('faust');
  });
  it('greifen und drehen – gespiegelt wie im Spiegel', () => {
    const g = new CoreGestures(true);
    const frames = Array.from({ length: 10 }, (_, i) => ({ lm: palm(0.4 + i * 0.01, 0.5, 0.2, true) }));
    const a = play(g, [...frames, { lm: palm(0.5, 0.5, 0.2, false) }]);
    const acts = core(a.out);
    expect(acts[0]).toEqual({ type: 'core', grab: true });
    const turns = acts.filter((x) => x.dx !== undefined);
    expect(turns.length).toBe(9);
    expect(turns.every((x) => (x.dx ?? 0) < 0)).toBe(true); // Hand im Bild nach rechts = für den Nutzer nach links
    expect(acts[acts.length - 1]).toEqual({ type: 'core', grab: false });
    expect(g.mode).not.toBe('greifen');
  });
  it('zweimal kurz greifen → Ansicht wechseln; langsam zweimal → nicht', () => {
    const g = new CoreGestures(true);
    const pinch = { lm: palm(0.5, 0.5, 0.2, true) };
    const open = { lm: palm(0.5, 0.5, 0.2, false) };
    const fast = play(g, [...rep(3, pinch), ...rep(3, open), ...rep(3, pinch), ...rep(3, open)]);
    expect(core(fast.out).filter((x) => x.cycle)).toHaveLength(1);
    const g2 = new CoreGestures(true);
    const slow = play(g2, [...rep(3, pinch), ...rep(25, open), ...rep(3, pinch)]);
    expect(core(slow.out).filter((x) => x.cycle)).toHaveLength(0);
  });
  it('Hand weg → loslassen, nach 1,5 s wieder zusammen', () => {
    const g = new CoreGestures(true);
    const a = play(g, rep(12, { lm: palm(0.5, 0.5, 0.26), gesture: 'Open_Palm' }));
    const b = play(g, rep(30, { lm: null }), a.t);
    expect(core(b.out)).toEqual([]);
    const c = play(g, rep(20, { lm: null }), b.t);
    expect(core(c.out).map((x) => x.explode)).toEqual([0]);
    expect(g.mode).toBe('keine Hand');
  });
  it('Hauptprozess prüft und begrenzt die Werte', () => {
    expect(cleanCoreAction({ type: 'core', explode: 7 })).toEqual({ explode: 1 });
    expect(cleanCoreAction({ type: 'core', dx: 5, dy: -0.1 })).toEqual({ turn: { dx: 0.3, dy: -0.1 } });
    expect(cleanCoreAction({ type: 'core', grab: 'ja', cycle: 'ja' })).toBeNull();
    expect(cleanCoreAction({ type: 'core', grab: false, cycle: true })).toEqual({ grab: false, cycle: true });
    expect(cleanCoreAction(null)).toBeNull();
  });
  it('versteht die Befehle', () => {
    for (const t of ['Kern-Gesten an', 'Jarvis, Kernmodus', 'Explosionsansicht', 'Zeig mir die Explosionsansicht', 'Spiel mit dem Kern']) expect(parseCoreGestureCommand(t)).toBe(true);
    for (const t of ['Kern-Gesten aus', 'Beende den Kern-Modus', 'Explosionsansicht aus']) expect(parseCoreGestureCommand(t)).toBe(false);
    expect(parseCoreGestureCommand('Handsteuerung an')).toBeNull();
    expect(parseCoreGestureCommand('Was ist ein Kern?')).toBeNull();
  });
});
