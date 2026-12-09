import { describe, expect, it } from 'vitest';
import {
  applyFrame,
  easeInOutCubic,
  frameMask,
  giftBuildPlan,
  giftPhaseAt,
  imageParticleTargets,
  imageToParticles,
  morphStep,
  shapePoints,
  type ImagePixel,
} from '../src/shared/particleShapes';

describe('shapePoints – Formen', () => {
  it('liefert genau die gewünschte Punktzahl für Herz, Mond und Blume', () => {
    expect(shapePoints('herz', undefined, 300)).toHaveLength(300);
    expect(shapePoints('mond', undefined, 300)).toHaveLength(300);
    expect(shapePoints('blume', undefined, 300)).toHaveLength(300);
    expect(shapePoints('herz', undefined, 1)).toHaveLength(1);
  });

  it('hält alle Punkte im Rahmen [-1, 1]', () => {
    for (const shape of ['herz', 'mond', 'blume'] as const) {
      for (const p of shapePoints(shape, undefined, 500)) {
        expect(Math.abs(p.x)).toBeLessThanOrEqual(1);
        expect(Math.abs(p.y)).toBeLessThanOrEqual(1);
      }
    }
  });

  it('Mond ist eine Sichel: keine Punkte im Schattenkreis', () => {
    for (const p of shapePoints('mond', undefined, 500)) {
      // Schattenkreis: Mittelpunkt (0,38 | 0), Radius 0,72
      expect(Math.hypot(p.x - 0.38, p.y)).toBeGreaterThanOrEqual(0.72 - 1e-9);
    }
  });

  it('ist deterministisch (zwei Aufrufe → gleiche Punkte)', () => {
    expect(shapePoints('herz', undefined, 200)).toEqual(
      shapePoints('herz', undefined, 200),
    );
    expect(shapePoints('mond', undefined, 200)).toEqual(
      shapePoints('mond', undefined, 200),
    );
  });

  it('gibt für count 0 eine leere Liste zurück', () => {
    expect(shapePoints('herz', undefined, 0)).toEqual([]);
    expect(shapePoints('wort', 'Sabr', 0)).toEqual([]);
  });
});

describe('shapePoints – Wort', () => {
  it('stellt das Wort „Sabr" dar (genau count Punkte)', () => {
    const pts = shapePoints('wort', 'Sabr', 400);
    expect(pts).toHaveLength(400);
    // Das Wort hat Breite: Punkte spannen einen Bereich in x auf.
    const xs = pts.map((p) => p.x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.5);
  });

  it('nutzt ohne Wort das Standardwort „Sabr"', () => {
    expect(shapePoints('wort', undefined, 200)).toEqual(
      shapePoints('wort', 'Sabr', 200),
    );
    expect(shapePoints('wort', '   ', 200)).toEqual(shapePoints('wort', 'Sabr', 200));
  });

  it('unterstützt Umlaute und ß (unterscheiden sich von Grundbuchstaben)', () => {
    expect(shapePoints('wort', 'Ä', 100)).not.toEqual(shapePoints('wort', 'A', 100));
    expect(shapePoints('wort', 'ß', 100).length).toBe(100);
    expect(shapePoints('wort', 'Öl', 100).length).toBe(100);
  });

  it('verschiedene Wörter geben verschiedene Punkte', () => {
    expect(shapePoints('wort', 'Sabr', 300)).not.toEqual(
      shapePoints('wort', 'Danke', 300),
    );
  });
});

describe('imageToParticles', () => {
  const white: ImagePixel = { r: 255, g: 255, b: 255, a: 255 };
  const black: ImagePixel = { r: 0, g: 0, b: 0, a: 255 };
  const transparent: ImagePixel = { r: 255, g: 255, b: 255, a: 0 };

  it('macht aus hellen Pixeln Partikel und ignoriert dunkle', () => {
    const pixels = [white, black, white, black]; // 2×2
    const pts = imageToParticles(pixels, 2, 2, 10, 0.35);
    expect(pts).toHaveLength(2);
  });

  it('respektiert die Schwelle (hohe Schwelle → weniger Punkte)', () => {
    const gray: ImagePixel = { r: 128, g: 128, b: 128, a: 255 };
    const pixels = [gray, gray, gray, gray];
    expect(imageToParticles(pixels, 2, 2, 10, 0.3)).toHaveLength(4);
    expect(imageToParticles(pixels, 2, 2, 10, 0.6)).toHaveLength(0);
  });

  it('ignoriert transparente Pixel', () => {
    expect(imageToParticles([transparent, transparent], 2, 1, 10, 0.1)).toEqual([]);
  });

  it('erhält die Farbe und setzt y nach oben (Bild oben = +y)', () => {
    const red: ImagePixel = { r: 255, g: 0, b: 0, a: 255 };
    const pts = imageToParticles([red, black, black, black], 2, 2, 10, 0.1);
    expect(pts).toHaveLength(1);
    expect([pts[0]!.r, pts[0]!.g, pts[0]!.b]).toEqual([255, 0, 0]);
    expect(pts[0]!.y).toBeGreaterThan(0); // obere Zeile → positives y
    expect(pts[0]!.x).toBeLessThan(0); // linke Spalte → negatives x
  });

  it('dünnt auf höchstens count Punkte aus', () => {
    const pixels = new Array<ImagePixel>(100).fill(white);
    expect(imageToParticles(pixels, 10, 10, 25, 0.35)).toHaveLength(25);
  });

  it('gibt bei leerem Bild eine leere Liste zurück', () => {
    expect(imageToParticles([], 0, 0, 10)).toEqual([]);
  });
});

describe('morphStep und Easing', () => {
  it('t = 0 lässt alles stehen, t = 1 erreicht die Ziele', () => {
    const current = [
      { x: 0, y: 0 },
      { x: 1, y: 1 },
    ];
    const targets = [
      { x: 1, y: 0 },
      { x: 0, y: 1 },
    ];
    expect(morphStep(current, targets, 0)).toEqual(current);
    expect(morphStep(current, targets, 1)).toEqual(targets);
  });

  it('bewegt sich bei t = 0,5 auf halbem Weg (Easing symmetrisch)', () => {
    const [p] = morphStep([{ x: 0, y: 0 }], [{ x: 2, y: 4 }], 0.5);
    expect(p!.x).toBeCloseTo(1, 6);
    expect(p!.y).toBeCloseTo(2, 6);
  });

  it('wiederholt Ziele zyklisch und verändert die Eingabe nicht', () => {
    const current = [
      { x: 0, y: 0 },
      { x: 0, y: 0 },
      { x: 0, y: 0 },
    ];
    const snapshot = JSON.parse(JSON.stringify(current));
    const out = morphStep(current, [{ x: 1, y: 1 }], 1);
    expect(out).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 1 },
      { x: 1, y: 1 },
    ]);
    expect(current).toEqual(snapshot);
  });

  it('Easing begrenzt t auf [0, 1] und startet/endet sanft', () => {
    expect(easeInOutCubic(-1)).toBe(0);
    expect(easeInOutCubic(2)).toBe(1);
    expect(easeInOutCubic(0.1)).toBeLessThan(0.1); // langsamer Start
    expect(easeInOutCubic(0.9)).toBeGreaterThan(0.9); // sanftes Ende
  });
});

describe('frameMask – Rahmen', () => {
  it('Ring lässt die Mitte leer und zeigt nur das Ringband', () => {
    expect(frameMask('ring', 0, 0)).toBe(false); // Mitte leer
    expect(frameMask('ring', 0.3, 0)).toBe(false); // innen
    expect(frameMask('ring', 0.7, 0)).toBe(true); // im Band
    expect(frameMask('ring', 0, 0.7)).toBe(true);
    expect(frameMask('ring', 0.99, 0)).toBe(false); // außen
    expect(frameMask('ring', 1, 1)).toBe(false);
  });

  it('Herz lässt die Ecken leer, behält aber die Mitte', () => {
    expect(frameMask('herz', 0, 0)).toBe(true);
    expect(frameMask('herz', 0, -0.5)).toBe(true);
    expect(frameMask('herz', 1, 1)).toBe(false);
    expect(frameMask('herz', -1, 1)).toBe(false);
    expect(frameMask('herz', 1, -1)).toBe(false);
    expect(frameMask('herz', -1, -1)).toBe(false);
    expect(frameMask('herz', 0, 0.95)).toBe(false); // Herz-Kerbe oben
  });

  it('Rechteck behält alles im normierten Bereich', () => {
    expect(frameMask('rechteck', 0, 0)).toBe(true);
    expect(frameMask('rechteck', 1, 1)).toBe(true);
    expect(frameMask('rechteck', -1, -1)).toBe(true);
    expect(frameMask('rechteck', 0.5, -0.5)).toBe(true);
  });

  it('applyFrame filtert Punkte je Rahmen', () => {
    const grid = [
      { x: 0, y: 0 },
      { x: 0.7, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: -0.5 },
    ];
    expect(applyFrame(grid, 'rechteck')).toHaveLength(4);
    // Ring: Mitte (0,0) und Ecke (1,1) fallen raus; (0,-0.5) liegt auf dem Innenrand.
    expect(applyFrame(grid, 'ring')).toEqual([
      { x: 0.7, y: 0 },
      { x: 0, y: -0.5 },
    ]);
    const heart = applyFrame(grid, 'herz');
    expect(heart).toContainEqual({ x: 0, y: 0 });
    expect(heart).not.toContainEqual({ x: 1, y: 1 });
  });
});

describe('imageParticleTargets – Bild mit Rahmen', () => {
  const white: ImagePixel = { r: 255, g: 255, b: 255, a: 255 };
  const fullWhite = new Array<ImagePixel>(100).fill(white); // 10×10

  it('Rechteck behält Punkte aus dem ganzen Bild', () => {
    const pts = imageParticleTargets(fullWhite, 10, 10, 40, 'rechteck');
    expect(pts).toHaveLength(40);
  });

  it('Ring lässt die Bildmitte leer', () => {
    const pts = imageParticleTargets(fullWhite, 10, 10, 100, 'ring');
    expect(pts.length).toBeGreaterThan(0);
    for (const p of pts) {
      expect(Math.hypot(p.x, p.y)).toBeGreaterThanOrEqual(0.5 - 1e-9);
    }
  });

  it('Herz lässt die Bildecken leer', () => {
    const pts = imageParticleTargets(fullWhite, 10, 10, 100, 'herz');
    expect(pts.length).toBeGreaterThan(0);
    for (const p of pts) {
      expect(Math.abs(p.x) > 0.85 && Math.abs(p.y) > 0.85).toBe(false);
    }
  });

  it('erhält die Bildfarben', () => {
    const red: ImagePixel = { r: 255, g: 0, b: 0, a: 255 };
    const pts = imageParticleTargets([red], 1, 1, 5, 'rechteck', 0.1);
    expect(pts).toHaveLength(1);
    expect([pts[0]!.r, pts[0]!.g, pts[0]!.b]).toEqual([255, 0, 0]);
  });
});

describe('giftBuildPlan – Geschenk-Modus', () => {
  it('hat die Phasen in der richtigen Reihenfolge', () => {
    const plan = giftBuildPlan('Alles Liebe!');
    expect(plan.phases.map((p) => p.id)).toEqual(['sammeln', 'bild', 'text', 'fertig']);
    expect(plan.text).toBe('Alles Liebe!');
    const starts = plan.phases.map((p) => p.startMs);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
    expect(plan.totalMs).toBe(
      plan.phases[plan.phases.length - 1]!.startMs +
        plan.phases[plan.phases.length - 1]!.durationMs,
    );
  });

  it('Text erscheint erst nach dem Bild-Aufbau', () => {
    const plan = giftBuildPlan('Für dich');
    const bild = plan.phases.find((p) => p.id === 'bild')!;
    const text = plan.phases.find((p) => p.id === 'text')!;
    expect(text.startMs).toBeGreaterThanOrEqual(bild.startMs + bild.durationMs);
    // Kurz vor Textbeginn läuft noch die Bild-Phase, nicht der Text.
    expect(giftPhaseAt(plan, text.startMs - 1).phase.id).toBe('bild');
    expect(giftPhaseAt(plan, text.startMs).phase.id).toBe('text');
  });

  it('giftPhaseAt liefert Phase und Fortschritt', () => {
    const plan = giftBuildPlan('Sabr');
    expect(giftPhaseAt(plan, 0).phase.id).toBe('sammeln');
    expect(giftPhaseAt(plan, 0).progress).toBe(0);
    expect(giftPhaseAt(plan, 700).progress).toBeCloseTo(0.5, 6);
    expect(giftPhaseAt(plan, 999_999).phase.id).toBe('fertig');
    expect(giftPhaseAt(plan, 999_999).progress).toBe(1);
  });

  it('leerer Text bekommt die Standard-Zeile', () => {
    expect(giftBuildPlan('   ').text).toBe('Für dich');
  });
});
