import { describe, expect, it } from 'vitest';
import {
  ANATOMY_MODELS,
  listModels,
  getModel,
  getLabel,
  labelsOfLayer,
  createInitialViewState,
  mapGestureToCommands,
  applyGesture,
  applyCommands,
  seededRandom,
  generateMcQuestion,
  generateClozeQuestion,
  generateQuiz,
  evaluateAnswer,
  createProgress,
  recordAnswer,
  isLabelMastered,
  progressPercent,
  accuracyPercent,
} from '../src/shared/anatomy';

describe('Modell-Katalog', () => {
  it('enthält Gehirn, Herz und Skelett mit deutschen Namen', () => {
    expect(listModels().map((m) => m.nameDe)).toEqual(expect.arrayContaining(['Gehirn', 'Herz', 'Skelett']));
    expect(ANATOMY_MODELS).toHaveLength(3);
  });

  it('Herz hat die Schichten Vorhöfe/Kammern/Klappen/Gefäße', () => {
    const herz = getModel('herz');
    expect(herz.layers.map((l) => l.nameDe)).toEqual(['Vorhöfe', 'Kammern', 'Klappen', 'Gefäße']);
  });

  it('jede Beschriftung hat Erklärung, Lückensatz und gültige Schicht', () => {
    for (const model of ANATOMY_MODELS) {
      expect(model.source).toBe('freies Modell oder prozedural');
      const layerIds = new Set(model.layers.map((l) => l.id));
      for (const label of model.labels) {
        expect(layerIds.has(label.layerId)).toBe(true);
        expect(label.shortExplanation.length).toBeGreaterThan(10);
        expect(label.clozeSentence).toContain('___');
      }
    }
  });

  it('labelsOfLayer und getLabel funktionieren', () => {
    const herz = getModel('herz');
    expect(labelsOfLayer(herz, 'klappen').map((l) => l.id)).toEqual(['mitralklappe', 'aortenklappe']);
    expect(getLabel(herz, 'aorta').nameDe).toBe('Aorta');
    expect(() => getLabel(herz, 'gibtsnicht')).toThrow(/nicht im Modell/);
  });
});

describe('Handsteuerungs-Zuordnung', () => {
  const herz = getModel('herz');

  it('Drag dreht die Kamera', () => {
    const state = createInitialViewState(herz);
    const { commands, state: next } = applyGesture(state, { kind: 'drag', deltaX: 20, deltaY: -10 }, herz);
    expect(commands[0].type).toBe('rotateCamera');
    expect(next.azimuthDeg).toBe(10);
    expect(next.polarDeg).toBe(85);
  });

  it('Pinch zoomt und wird auf Grenzen begrenzt', () => {
    const state = createInitialViewState(herz);
    const zoomed = applyGesture(state, { kind: 'pinch', scaleDelta: 2 }, herz).state;
    expect(zoomed.zoom).toBe(2);
    const maxed = applyGesture(zoomed, { kind: 'pinch', scaleDelta: 10 }, herz).state;
    expect(maxed.zoom).toBe(4);
    const min = applyGesture(maxed, { kind: 'pinch', scaleDelta: 0.01 }, herz).state;
    expect(min.zoom).toBe(0.5);
  });

  it('Zwei-Finger-Tipp schaltet eine Schicht an/aus', () => {
    const state = createInitialViewState(herz);
    const off = applyGesture(state, { kind: 'twoFingerTap', layerId: 'klappen' }, herz);
    expect(off.commands[0]).toEqual({ type: 'toggleLayer', layerId: 'klappen', visible: false });
    expect(off.state.visibleLayers.klappen).toBe(false);
    const on = applyGesture(off.state, { kind: 'twoFingerTap', layerId: 'klappen' }, herz);
    expect(on.state.visibleLayers.klappen).toBe(true);
  });

  it('Zeigen zeigt Beschriftung, offene Hand blendet sie aus', () => {
    const state = createInitialViewState(herz);
    const shown = applyGesture(state, { kind: 'point', labelId: 'aorta' }, herz).state;
    expect(shown.activeLabelId).toBe('aorta');
    const hidden = applyGesture(shown, { kind: 'openHand' }, herz).state;
    expect(hidden.activeLabelId).toBeNull();
  });

  it('Schicht ausblenden entfernt aktive Beschriftung dieser Schicht', () => {
    const state = createInitialViewState(herz);
    const shown = applyCommands(state, [{ type: 'showLabel', labelId: 'aorta' }], herz);
    const next = applyCommands(shown, [{ type: 'toggleLayer', layerId: 'gefaesse', visible: false }], herz);
    expect(next.activeLabelId).toBeNull();
  });

  it('Faust setzt die Ansicht zurück, leere Gesten ergeben none', () => {
    const state = createInitialViewState(herz);
    const moved = applyGesture(state, { kind: 'drag', deltaX: 100, deltaY: 0 }, herz).state;
    const reset = applyGesture(moved, { kind: 'fist' }, herz).state;
    expect(reset.azimuthDeg).toBe(0);
    expect(reset.zoom).toBe(1);
    expect(mapGestureToCommands({ kind: 'drag', deltaX: 0, deltaY: 0 }, state)).toEqual([{ type: 'none' }]);
  });

  it('Polarwinkel wird begrenzt', () => {
    const state = createInitialViewState(herz);
    const next = applyGesture(state, { kind: 'drag', deltaX: 0, deltaY: 1000 }, herz).state;
    expect(next.polarDeg).toBe(170);
  });
});

describe('Quiz-Logik', () => {
  const herz = getModel('herz');

  it('MC-Frage hat 4 Optionen und genau eine richtige', () => {
    const q = generateMcQuestion(herz, getLabel(herz, 'aorta'), seededRandom(42));
    expect(q.options).toHaveLength(4);
    expect(new Set(q.options).size).toBe(4);
    expect(q.options[q.correctIndex]).toBe('Aorta');
    expect(q.prompt).toContain('Welche Struktur');
  });

  it('MC-Bewertung: richtiger Index und richtiger Text zählen, falscher nicht', () => {
    const q = generateMcQuestion(herz, getLabel(herz, 'aorta'), seededRandom(7));
    expect(evaluateAnswer(q, q.correctIndex).correct).toBe(true);
    expect(evaluateAnswer(q, 'Aorta').correct).toBe(true);
    expect(evaluateAnswer(q, (q.correctIndex + 1) % 4).correct).toBe(false);
    expect(evaluateAnswer(q, q.correctIndex).explanation).toContain('Aorta');
  });

  it('Lückentext-Bewertung ist tolerant bei Groß-/Kleinschreibung und Leerzeichen', () => {
    const q = generateClozeQuestion(herz, getLabel(herz, 'mitralklappe'));
    expect(q.prompt).toContain('___');
    expect(evaluateAnswer(q, '  mitralklappe ').correct).toBe(true);
    expect(evaluateAnswer(q, 'Aortenklappe').correct).toBe(false);
    expect(evaluateAnswer(q, 'x').correctAnswer).toBe('Mitralklappe');
  });

  it('generateQuiz ist mit Seed reproduzierbar und mischt Typen', () => {
    const a = generateQuiz('herz', { count: 4, seed: 123 });
    const b = generateQuiz('herz', { count: 4, seed: 123 });
    expect(a).toEqual(b);
    expect(a.map((q) => q.type)).toEqual(['mc', 'cloze', 'mc', 'cloze']);
  });

  it('Fortschritt: 2× richtig = gelernt, Prozentwerte stimmen', () => {
    const q = generateClozeQuestion(herz, getLabel(herz, 'aorta'));
    let progress = createProgress('herz');
    progress = recordAnswer(progress, q, evaluateAnswer(q, 'Aorta'));
    expect(isLabelMastered(progress, 'aorta')).toBe(false);
    progress = recordAnswer(progress, q, evaluateAnswer(q, 'Aorta'));
    expect(isLabelMastered(progress, 'aorta')).toBe(true);
    expect(progress.answered).toBe(2);
    expect(accuracyPercent(progress)).toBe(100);
    expect(progressPercent(progress, herz)).toBe(Math.round((1 / herz.labels.length) * 100));
  });

  it('falsche Antworten senken die Trefferquote', () => {
    const q = generateClozeQuestion(herz, getLabel(herz, 'aorta'));
    let progress = createProgress('herz');
    progress = recordAnswer(progress, q, evaluateAnswer(q, 'falsch'));
    progress = recordAnswer(progress, q, evaluateAnswer(q, 'Aorta'));
    expect(accuracyPercent(progress)).toBe(50);
    expect(progress.perLabel.aorta).toEqual({ attempts: 2, correct: 1 });
  });
});
