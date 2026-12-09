import { describe, expect, it } from 'vitest';
import { HOLD_MS, MIN_HOLD_TALK_MS, PressTracker } from '../src/shared/pushToTalk';

describe('0.75 Drücken zum Sprechen', () => {
  it('kurzer Klick bleibt Klick', () => {
    const p = new PressTracker();
    p.down(0);
    expect(p.tick(100)).toBeNull();
    expect(p.up(150)).toBe('click');
    expect(p.isDown).toBe(false);
  });
  it('gedrückt halten → Start, loslassen → Ende', () => {
    const p = new PressTracker();
    p.down(1000);
    expect(p.tick(1000 + HOLD_MS)).toBe('holdStart');
    expect(p.tick(1000 + HOLD_MS + 50)).toBeNull(); // nur einmal
    expect(p.isHolding).toBe(true);
    expect(p.up(1000 + HOLD_MS + MIN_HOLD_TALK_MS + 10)).toBe('holdEnd');
  });
  it('zu kurz gehalten → verwerfen', () => {
    const p = new PressTracker();
    p.down(0);
    p.tick(HOLD_MS);
    expect(p.up(HOLD_MS + 100)).toBe('holdTooShort');
  });
  it('Zeitgeber kam zu spät (kein Halten begonnen) → Klick, nie eine Aufnahme ohne Start', () => {
    const p = new PressTracker();
    p.down(0);
    expect(p.up(5000)).toBe('click');
  });
  it('Loslassen ohne Drücken / Abbrechen', () => {
    const p = new PressTracker();
    expect(p.up(10)).toBeNull();
    p.down(0);
    p.cancel();
    expect(p.tick(HOLD_MS * 2)).toBeNull();
    expect(p.up(HOLD_MS * 3)).toBeNull();
  });
});
