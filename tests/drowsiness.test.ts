import { describe, expect, it } from 'vitest';
import {
  createMonitor,
  eyeAspectRatio,
  monitorSummary,
  updateMonitor,
  type EyePoint,
} from '../src/shared/drowsiness';

// Beispiel-Auge (offen): Breite 10, Höhen 4 und 4 → EAR = (4+4)/(2·10) = 0,4
const openEye: EyePoint[] = [
  { x: 0, y: 0 }, // p1 äußerer Winkel
  { x: 3, y: 2 }, // p2 oben
  { x: 7, y: 2 }, // p3 oben
  { x: 10, y: 0 }, // p4 innerer Winkel
  { x: 7, y: -2 }, // p5 unten
  { x: 3, y: -2 }, // p6 unten
];

// Beispiel-Auge (geschlossen): Höhen 0,4 → EAR = 0,04
const closedEye: EyePoint[] = [
  { x: 0, y: 0 },
  { x: 3, y: 0.2 },
  { x: 7, y: 0.2 },
  { x: 10, y: 0 },
  { x: 7, y: -0.2 },
  { x: 3, y: -0.2 },
];

describe('eyeAspectRatio', () => {
  it('berechnet den EAR eines offenen Auges korrekt (0,4)', () => {
    expect(eyeAspectRatio(openEye)).toBeCloseTo(0.4, 6);
  });

  it('geschlossenes Auge hat einen kleinen EAR (< Schwelle 0,21)', () => {
    const ear = eyeAspectRatio(closedEye);
    expect(ear).toBeCloseTo(0.04, 6);
    expect(ear).toBeLessThan(0.21);
  });

  it('falsche Punktzahl oder entartetes Auge → 0', () => {
    expect(eyeAspectRatio(openEye.slice(0, 5))).toBe(0);
    expect(eyeAspectRatio([])).toBe(0);
    const degenerate: EyePoint[] = new Array(6).fill({ x: 1, y: 1 });
    expect(eyeAspectRatio(degenerate)).toBe(0);
  });
});

describe('createMonitor', () => {
  it('Standardwerte: Schwelle 0,21 und 1,5 Sekunden', () => {
    const state = createMonitor();
    expect(state.threshold).toBe(0.21);
    expect(state.closedSeconds).toBe(1.5);
    expect(state.closedSinceMs).toBeNull();
    expect(state.reminderCount).toBe(0);
  });

  it('eigene Schwelle und Dauer sind möglich', () => {
    const state = createMonitor(0.25, 2);
    expect(state.threshold).toBe(0.25);
    expect(state.closedSeconds).toBe(2);
  });
});

describe('updateMonitor', () => {
  it('offene Augen → keine Müdigkeit, keine Erinnerung', () => {
    const state = createMonitor();
    const out = updateMonitor(state, 0.32, 1000);
    expect(out.drowsy).toBe(false);
    expect(out.reminderDue).toBe(false);
    expect(out.closedForMs).toBe(0);
  });

  it('kurzes Blinzeln (unter 1,5 s) löst keine Erinnerung aus', () => {
    let state = createMonitor();
    state = updateMonitor(state, 0.1, 1000).state; // Augen zu
    const out = updateMonitor(state, 0.1, 2000); // 1 s zu
    expect(out.drowsy).toBe(false);
    expect(out.reminderDue).toBe(false);
    expect(out.closedForMs).toBe(1000);
  });

  it('Erinnerung erst nach mehr als 1,5 s geschlossenen Augen', () => {
    let state = createMonitor();
    state = updateMonitor(state, 0.1, 1000).state;
    const early = updateMonitor(state, 0.1, 2400); // 1,4 s
    expect(early.reminderDue).toBe(false);
    const due = updateMonitor(early.state, 0.1, 2600); // 1,6 s
    expect(due.drowsy).toBe(true);
    expect(due.reminderDue).toBe(true);
    expect(due.state.reminderCount).toBe(1);
  });

  it('Abklingzeit: nächste Erinnerung frühestens nach 60 s', () => {
    let state = createMonitor();
    state = updateMonitor(state, 0.1, 0).state;
    const first = updateMonitor(state, 0.1, 2000);
    expect(first.reminderDue).toBe(true);
    state = first.state;
    // 30 s später, Augen immer noch zu → müde, aber keine neue Erinnerung.
    const tooSoon = updateMonitor(state, 0.1, 32_000);
    expect(tooSoon.drowsy).toBe(true);
    expect(tooSoon.reminderDue).toBe(false);
    // Nach 60 s Abklingzeit ist wieder eine Erinnerung fällig.
    const again = updateMonitor(tooSoon.state, 0.1, 62_500);
    expect(again.reminderDue).toBe(true);
    expect(again.state.reminderCount).toBe(2);
  });

  it('Augen öffnen setzt die Geschlossen-Dauer zurück', () => {
    let state = createMonitor();
    state = updateMonitor(state, 0.1, 1000).state;
    state = updateMonitor(state, 0.1, 2000).state;
    const opened = updateMonitor(state, 0.35, 2500);
    expect(opened.closedForMs).toBe(0);
    expect(opened.state.closedSinceMs).toBeNull();
    // Erneut schließen startet die Zählung von vorn.
    const reclosed = updateMonitor(opened.state, 0.1, 3000);
    expect(reclosed.closedForMs).toBe(0);
    expect(reclosed.drowsy).toBe(false);
  });

  it('ist rein (alter Zustand unverändert)', () => {
    const state = createMonitor();
    const snapshot = JSON.parse(JSON.stringify(state));
    updateMonitor(state, 0.1, 5000);
    expect(state).toEqual(snapshot);
  });

  it('eigene Schwelle wirkt: EAR 0,23 ist bei Schwelle 0,25 „geschlossen"', () => {
    const strict = createMonitor(0.25, 1.5);
    const out = updateMonitor(strict, 0.23, 1000);
    expect(out.state.closedSinceMs).toBe(1000);
    const normal = createMonitor(0.21, 1.5);
    expect(updateMonitor(normal, 0.23, 1000).state.closedSinceMs).toBeNull();
  });
});

describe('monitorSummary', () => {
  it('beschreibt offene Augen auf Deutsch mit Speicher-Hinweis', () => {
    const state = updateMonitor(createMonitor(), 0.3, 1000).state;
    const text = monitorSummary(state);
    expect(text).toContain('Augen offen');
    expect(text).toContain('keine Bilder gespeichert');
  });

  it('beschreibt den Müdigkeits-Hinweis nach der Schwelle', () => {
    let state = createMonitor();
    state = updateMonitor(state, 0.1, 0).state;
    state = updateMonitor(state, 0.1, 3000).state;
    const text = monitorSummary(state);
    expect(text).toContain('Müdigkeits-Hinweis');
    expect(text).toContain('3,0 s');
  });
});
