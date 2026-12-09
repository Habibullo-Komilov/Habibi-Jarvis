import { describe, expect, it } from 'vitest';
import {
  boxIou,
  boxToCanvas,
  filterDetections,
  uncertaintyLabel,
  type Detection,
} from '../src/shared/detectionBoxes';

function det(
  label: string,
  kind: string,
  confidence: number,
  box = { x: 0.1, y: 0.1, w: 0.2, h: 0.2 },
): Detection {
  // kind bewusst als String: simuliert auch fremde Module mit verbotenen Arten.
  return { label, kind: kind as Detection['kind'], confidence, box };
}

describe('filterDetections – verbotene Arten', () => {
  it('entfernt Personen-Erkennungen kategorisch', () => {
    const out = filterDetections([
      det('Person', 'person', 0.99),
      det('Tasse', 'object', 0.9),
    ]);
    expect(out.map((d) => d.label)).toEqual(['Tasse']);
  });

  it('entfernt Gesichts- und Kennzeichen-Erkennungen kategorisch', () => {
    const out = filterDetections([
      det('Gesicht', 'face', 0.98),
      det('Kennzeichen', 'plate', 0.97),
      det('Auto-Kennzeichen', 'kennzeichen', 0.96),
      det('Buch', 'object', 0.8),
    ]);
    expect(out.map((d) => d.label)).toEqual(['Buch']);
  });

  it('entfernt auch über die Beschriftung getarnte Verbote', () => {
    const out = filterDetections([
      det('Person am Tisch', 'object', 0.95),
      det('Schild mit Text', 'text', 0.9),
    ]);
    expect(out.map((d) => d.label)).toEqual(['Schild mit Text']);
  });

  it('lässt Gegenstände und Text durch', () => {
    const out = filterDetections([
      det('Stuhl', 'object', 0.9, { x: 0, y: 0, w: 0.2, h: 0.2 }),
      det('Preisschild', 'text', 0.85, { x: 0.5, y: 0.5, w: 0.2, h: 0.2 }),
    ]);
    expect(out).toHaveLength(2);
  });
});

describe('filterDetections – Schwelle, Sortierung, Deduplikation', () => {
  it('entfernt alles unter der Mindest-Sicherheit', () => {
    const out = filterDetections(
      [
        det('Tasse', 'object', 0.4, { x: 0, y: 0, w: 0.2, h: 0.2 }),
        det('Teller', 'object', 0.9, { x: 0.5, y: 0.5, w: 0.2, h: 0.2 }),
      ],
      0.5,
    );
    expect(out.map((d) => d.label)).toEqual(['Teller']);
  });

  it('sortiert nach Sicherheit absteigend', () => {
    const out = filterDetections([
      det('A', 'object', 0.6, { x: 0, y: 0, w: 0.1, h: 0.1 }),
      det('B', 'object', 0.95, { x: 0.3, y: 0, w: 0.1, h: 0.1 }),
      det('C', 'object', 0.75, { x: 0.6, y: 0, w: 0.1, h: 0.1 }),
    ]);
    expect(out.map((d) => d.label)).toEqual(['B', 'C', 'A']);
  });

  it('dedupliziert stark überlappende Kästen (sicherster bleibt)', () => {
    const box = { x: 0.2, y: 0.2, w: 0.3, h: 0.3 };
    const out = filterDetections([
      det('Tasse', 'object', 0.7, box),
      det('Tasse (doppelt)', 'object', 0.92, { x: 0.21, y: 0.21, w: 0.3, h: 0.3 }),
      det('Löffel', 'object', 0.8, { x: 0.7, y: 0.7, w: 0.1, h: 0.1 }),
    ]);
    expect(out.map((d) => d.label)).toEqual(['Tasse (doppelt)', 'Löffel']);
  });

  it('verändert die Eingabe nicht', () => {
    const input = [det('Tasse', 'object', 0.9)];
    const snapshot = JSON.parse(JSON.stringify(input));
    filterDetections(input);
    expect(input).toEqual(snapshot);
  });
});

describe('boxIou', () => {
  it('identische Kästen → 1, getrennte Kästen → 0', () => {
    const a = { x: 0.1, y: 0.1, w: 0.2, h: 0.2 };
    expect(boxIou(a, a)).toBeCloseTo(1, 6);
    expect(boxIou(a, { x: 0.6, y: 0.6, w: 0.2, h: 0.2 })).toBe(0);
  });

  it('teilweise Überlappung liegt zwischen 0 und 1', () => {
    const iou = boxIou(
      { x: 0, y: 0, w: 0.4, h: 0.4 },
      { x: 0.2, y: 0.2, w: 0.4, h: 0.4 },
    );
    expect(iou).toBeGreaterThan(0);
    expect(iou).toBeLessThan(1);
  });
});

describe('uncertaintyLabel', () => {
  it('gibt ehrliche deutsche Texte je Sicherheit', () => {
    expect(uncertaintyLabel(0.95)).toBe('sicher');
    expect(uncertaintyLabel(0.85)).toBe('sicher');
    expect(uncertaintyLabel(0.7)).toBe('wahrscheinlich');
    expect(uncertaintyLabel(0.6)).toBe('wahrscheinlich');
    expect(uncertaintyLabel(0.3)).toBe('unsicher');
    expect(uncertaintyLabel(0)).toBe('unsicher');
  });
});

describe('boxToCanvas', () => {
  it('rechnet normierte Kästen in Pixel um', () => {
    expect(boxToCanvas({ x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, 800, 600)).toEqual({
      x: 80,
      y: 120,
      w: 240,
      h: 240,
    });
  });

  it('voller Kasten füllt die ganze Fläche', () => {
    expect(boxToCanvas({ x: 0, y: 0, w: 1, h: 1 }, 640, 480)).toEqual({
      x: 0,
      y: 0,
      w: 640,
      h: 480,
    });
  });
});
