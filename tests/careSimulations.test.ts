import { describe, expect, it } from 'vitest';
import {
  bloodPressureModel,
  breathingState,
  circulationState,
  simulationQuiz,
} from '../src/shared/careSimulations';

describe('circulationState', () => {
  it('beginnt den Zyklus in der Systole', () => {
    const s = circulationState(0, 60);
    expect(s.phase).toBe('systole');
    expect(s.cycleProgress).toBe(0);
  });

  it('wechselt nach 35 % des Zyklus in die Diastole', () => {
    // 60 bpm → 1 Sekunde pro Zyklus; bei 0,5 s ist die Diastole erreicht.
    expect(circulationState(0.5, 60).phase).toBe('diastole');
    expect(circulationState(0.2, 60).phase).toBe('systole');
  });

  it('Fluss ist in der Systole stärker als in der Diastole', () => {
    const systole = circulationState(0.175, 60);
    const diastole = circulationState(0.7, 60);
    expect(systole.flowStrength).toBeGreaterThan(diastole.flowStrength);
  });

  it('alle Partikel-Positionen liegen zwischen 0 und 1', () => {
    for (const t of [0, 0.3, 1.7, 12.5, 100]) {
      const s = circulationState(t, 72);
      expect(s.particles).toHaveLength(8);
      for (const p of s.particles) {
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThan(1);
      }
    }
  });

  it('Partikel bewegen sich mit der Zeit weiter', () => {
    const a = circulationState(0, 60).particles[0];
    const b = circulationState(0.5, 60).particles[0];
    expect(b).not.toBe(a);
  });

  it('begrenzt die Herzfrequenz auf einen sinnvollen Bereich', () => {
    expect(circulationState(0, 500).bpm).toBe(200);
    expect(circulationState(0, 5).bpm).toBe(30);
  });
});

describe('breathingState', () => {
  it('beginnt mit dem Einatmen und leerer Lunge', () => {
    const s = breathingState(0, 12);
    expect(s.phase).toBe('einatmen');
    expect(s.volume).toBe(0);
  });

  it('Lunge ist am Ende des Einatmens voll', () => {
    // 12/min → 5 s Zyklus; Einatmen endet bei 40 % = 2 s.
    const s = breathingState(2, 12);
    expect(s.volume).toBeCloseTo(1, 5);
  });

  it('wechselt nach dem Einatmen ins Ausatmen und leert die Lunge', () => {
    const mid = breathingState(3.5, 12);
    expect(mid.phase).toBe('ausatmen');
    expect(mid.volume).toBeLessThan(1);
    expect(mid.volume).toBeGreaterThan(0);
    expect(breathingState(4.99, 12).volume).toBeCloseTo(0, 1);
  });

  it('Volumen bleibt immer zwischen 0 und 1', () => {
    for (let t = 0; t < 20; t += 0.37) {
      const v = breathingState(t, 16).volume;
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('begrenzt die Atemfrequenz', () => {
    expect(breathingState(0, 100).ratePerMin).toBe(40);
    expect(breathingState(0, 1).ratePerMin).toBe(4);
  });
});

describe('bloodPressureModel', () => {
  it('120/80 ist die Grenze: 119/79 optimal, 120/80 normal', () => {
    expect(bloodPressureModel(119, 79).category).toBe('optimal');
    expect(bloodPressureModel(120, 80).category).toBe('normal');
  });

  it('130/85 ist hochnormal (erhöht)', () => {
    expect(bloodPressureModel(130, 85).category).toBe('hochnormal');
    expect(bloodPressureModel(129, 84).category).toBe('normal');
  });

  it('ab 140/90 beginnt Hypertonie Grad 1', () => {
    expect(bloodPressureModel(139, 89).category).toBe('hochnormal');
    expect(bloodPressureModel(140, 90).category).toBe('hypertonie-grad-1');
  });

  it('Grad 2 und Grad 3 an den Schwellen', () => {
    expect(bloodPressureModel(159, 99).category).toBe('hypertonie-grad-1');
    expect(bloodPressureModel(160, 100).category).toBe('hypertonie-grad-2');
    expect(bloodPressureModel(179, 109).category).toBe('hypertonie-grad-2');
    expect(bloodPressureModel(180, 110).category).toBe('hypertonie-grad-3');
  });

  it('die höhere der beiden Stufen zählt', () => {
    // Systolisch normal, diastolisch Grad 1 → Grad 1.
    expect(bloodPressureModel(125, 95).category).toBe('hypertonie-grad-1');
  });

  it('niedrige Werte werden als „niedrig“ gemeldet', () => {
    expect(bloodPressureModel(85, 55).category).toBe('niedrig');
  });

  it('berechnet Pulsdruck und MAP', () => {
    const m = bloodPressureModel(120, 80);
    expect(m.pulsePressure).toBe(40);
    expect(m.meanArterialPressure).toBe(93);
  });

  it('ungültige Eingaben werden ehrlich gemeldet', () => {
    const m = bloodPressureModel(80, 120);
    expect(m.valid).toBe(false);
    expect(m.category).toBe('ungueltig');
  });

  it('jeder Hinweis sagt ehrlich „keine Diagnose“', () => {
    expect(bloodPressureModel(120, 80).note).toContain('keine Diagnose');
    expect(bloodPressureModel(80, 120).note).toContain('keine Diagnose');
  });
});

describe('simulationQuiz', () => {
  it('liefert je Simulation 3 Fragen mit gültiger Lösung', () => {
    for (const kind of ['kreislauf', 'atmung', 'blutdruck'] as const) {
      const quiz = simulationQuiz(kind);
      expect(quiz).toHaveLength(3);
      for (const q of quiz) {
        expect(q.options.length).toBeGreaterThanOrEqual(3);
        expect(q.correctIndex).toBeGreaterThanOrEqual(0);
        expect(q.correctIndex).toBeLessThan(q.options.length);
        expect(q.explanation.length).toBeGreaterThan(10);
        expect(q.source).toContain('Lehrbuch-Wissen');
      }
    }
  });

  it('Blutdruck-Quiz: Pulsdruck-Frage hat die richtige Antwort 40', () => {
    const quiz = simulationQuiz('blutdruck');
    const pulse = quiz.find((q) => q.question.includes('Pulsdruck'));
    expect(pulse?.options[pulse.correctIndex]).toBe('40 mmHg');
  });
});
