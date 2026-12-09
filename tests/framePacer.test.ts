import { describe, expect, it } from 'vitest';
import { FramePacer } from '../src/renderer/lib/framePacer';

// Simuliert einen Bildschirm mit festem Takt: requestAnimationFrame kommt immer am nächsten Takt
// nach dem Zeitgeber (delay). Zählt gezeichnete Bilder und Anmeldungen beim Grafiksystem.
function simulate(hz: number, fps: number, seconds = 10, jitterMs = 0) {
  const ref = 1000 / hz;
  const p = new FramePacer();
  let t = 0;
  let draws = 0;
  let calls = 0;
  const drawTimes: number[] = [];
  let seed = 1;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (t < seconds * 1000) {
    calls++;
    if (p.tick(t, 1000 / fps)) {
      draws++;
      if (t > 1000) drawTimes.push(t);
    }
    const d = p.delay(t);
    const wake = t + (d < 0 ? 0 : d + rnd() * jitterMs);
    t = (Math.floor(wake / ref + 1e-9) + 1) * ref; // nächster Bildschirm-Takt nach dem Aufwachen
  }
  const gaps = drawTimes.slice(1).map((x, i) => x - drawTimes[i]);
  // gezählt ab Sekunde 1 (vorher misst der Pacer den Bildschirm-Takt und zeichnet jeden Takt)
  return { draws, calls, perSec: drawTimes.length / (seconds - 1), maxGap: Math.max(...gaps), minGap: Math.min(...gaps) };
}

describe('FramePacer – gleichmäßige Bildrate', () => {
  it('144 Hz: genau ~60 bei Aktivität (abwechselnd 2 und 3 Takte)', () => {
    const r = simulate(144, 60);
    expect(r.perSec).toBeGreaterThan(59);
    expect(r.perSec).toBeLessThan(61.5);
    expect(r.minGap).toBeGreaterThan(13); // 2 Takte
    expect(r.maxGap).toBeLessThan(21.5); // 3 Takte
  });

  it('144 Hz: genau ~30 in Ruhe (abwechselnd 4 und 5 Takte)', () => {
    const r = simulate(144, 30);
    expect(r.perSec).toBeGreaterThan(29.5);
    expect(r.perSec).toBeLessThan(31);
    expect(r.minGap).toBeGreaterThan(27);
    expect(r.maxGap).toBeLessThan(35.5);
  });

  it('144 Hz: meldet sich nicht bei jedem Bildschirm-Takt an', () => {
    const r = simulate(144, 30);
    expect(r.calls).toBeLessThan(144 * 10 * 0.5);
  });

  it('60 Hz-Bildschirm: 60 bleibt 60, Ruhe 30', () => {
    expect(simulate(60, 60).perSec).toBeGreaterThan(59);
    const r = simulate(60, 30);
    expect(r.perSec).toBeGreaterThan(29.5);
    expect(r.perSec).toBeLessThan(30.5);
  });

  it('120 und 165 Hz: Ziel wird gehalten', () => {
    for (const hz of [120, 165]) {
      expect(simulate(hz, 60).perSec).toBeGreaterThan(59);
      expect(simulate(hz, 60).perSec).toBeLessThan(61.5);
      expect(simulate(hz, 30).perSec).toBeGreaterThan(29.5);
      expect(simulate(hz, 30).perSec).toBeLessThan(31);
    }
  });

  it('ungenauer Zeitgeber (bis 3 ms zu spät): trotzdem ~60', () => {
    const r = simulate(144, 60, 10, 3);
    expect(r.perSec).toBeGreaterThan(58.5);
    expect(r.perSec).toBeLessThan(61.5);
  });

  it('nach langer Pause (Fenster versteckt) wird nicht nachgeholt', () => {
    const p = new FramePacer();
    for (let i = 0; i <= 31; i++) p.tick(i * 6.944, 1000 / 60);
    expect(p.refMs).toBeGreaterThan(6.5);
    expect(p.tick(10000, 1000 / 60)).toBe(true);
    expect(p.tick(10000 + 6.944, 1000 / 60)).toBe(false); // nicht sofort wieder
  });
});
