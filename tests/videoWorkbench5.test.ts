import { describe, expect, it } from 'vitest';
import {
  applyCameraMove,
  buildStoryboard,
  cameraMoves,
  freezePlan,
  hookVariants,
  pickHookVariant,
  sfxCatalog,
  sfxFilter,
  shortPlan,
  speedRampPlan,
  storyRenderPlan,
  storyToScenes,
  storyboardApproval,
  suggestShortMoment,
} from '../src/shared/videoWorkbench5';

describe('Speed-Ramps', () => {
  it('berechnet die Dauer ehrlich: 10 s bei Tempo 2 werden 5 s', () => {
    const plan = speedRampPlan([{ start: 0, end: 10, from: 2, to: 2 }]);
    expect(plan.originalSeconds).toBe(10);
    expect(plan.resultSeconds).toBe(5);
  });

  it('nutzt den Mittelwert der Rampe: 0.5→1.5 (Mittel 1) lässt 8 s bei 8 s', () => {
    const plan = speedRampPlan([{ start: 0, end: 8, from: 0.5, to: 1.5 }]);
    expect(plan.segments[0]!.averageSpeed).toBe(1);
    expect(plan.resultSeconds).toBe(8);
  });

  it('summiert mehrere Segmente korrekt', () => {
    const plan = speedRampPlan([
      { start: 0, end: 4, from: 2, to: 2 },
      { start: 4, end: 10, from: 0.5, to: 0.5 },
    ]);
    expect(plan.originalSeconds).toBe(10);
    expect(plan.resultSeconds).toBe(2 + 12);
  });

  it('erzeugt setpts- und atempo-Filter mit concat', () => {
    const plan = speedRampPlan([{ start: 0, end: 6, from: 1.5, to: 1.5 }]);
    expect(plan.filterComplex).toContain('setpts=(PTS-STARTPTS)/1.5');
    expect(plan.filterComplex).toContain('atempo=');
    expect(plan.filterComplex).toContain('concat=n=1');
    expect(plan.filterComplex).toContain('trim=start=0:end=6');
  });

  it('verkettet atempo bei Tempo über 2', () => {
    const plan = speedRampPlan([{ start: 0, end: 4, from: 4, to: 4 }]);
    expect(plan.audioFilter).toContain('atempo=2');
    expect(plan.resultSeconds).toBe(1);
  });

  it('begrenzt Tempo ehrlich auf 0.25–4 und dokumentiert das', () => {
    const plan = speedRampPlan([{ start: 0, end: 4, from: 10, to: 10 }]);
    expect(plan.segments[0]!.wasClamped).toBe(true);
    expect(plan.segments[0]!.appliedFrom).toBe(4);
    expect(plan.honestNote).toContain('begrenzt');
  });

  it('lehnt leere Segmente und falsche Zeiten ab', () => {
    expect(() => speedRampPlan([])).toThrow();
    expect(() => speedRampPlan([{ start: 5, end: 5, from: 1, to: 1 }])).toThrow();
    expect(() => speedRampPlan([{ start: 0, end: 5, from: 0, to: 1 }])).toThrow();
  });

  it('enthält Freigabe und ehrliche Kosten', () => {
    const plan = speedRampPlan([{ start: 0, end: 3, from: 1, to: 2 }]);
    expect(plan.requiresApproval).toBe(true);
    expect(plan.costLabel).toBe('0 € (lokal)');
  });
});

describe('Freeze', () => {
  it('erzeugt trim + loop Filter mit Stille im Ton', () => {
    const plan = freezePlan(5, 2);
    expect(plan.videoFilter).toContain('trim=start=5');
    expect(plan.videoFilter).toContain('loop=loop=-1');
    expect(plan.videoFilter).toContain('concat=n=3');
    expect(plan.audioFilter).toContain('anullsrc');
  });

  it('gibt die Verlängerung ehrlich an', () => {
    const plan = freezePlan(3, 1.5);
    expect(plan.addedSeconds).toBe(1.5);
    expect(plan.requiresApproval).toBe(true);
    expect(plan.costLabel).toBe('0 € (lokal)');
  });

  it('lehnt ungültige Werte ab', () => {
    expect(() => freezePlan(-1, 2)).toThrow();
    expect(() => freezePlan(5, 0)).toThrow();
  });
});

describe('Story-Animation', () => {
  it('macht aus Sätzen Szenen mit Text, Dauer und Bildbeschreibung', () => {
    const scenes = storyToScenes('Ein Mann geht durch den Wald. Er hört die Vögel singen. Dann lächelt er.');
    expect(scenes).toHaveLength(3);
    expect(scenes[0]!.text).toContain('Wald');
    expect(scenes[0]!.durationSeconds).toBeGreaterThan(0);
    expect(scenes[0]!.imageDescription).toContain('Faceless');
    expect(scenes[0]!.hyperFramesPrompt).toContain('no people');
  });

  it('setzt Start- und Endzeiten lückenlos', () => {
    const scenes = storyToScenes('Satz eins ist hier. Satz zwei folgt danach.');
    expect(scenes[1]!.startSec).toBe(scenes[0]!.endSec);
  });

  it('leerer Text ergibt keine Szenen', () => {
    expect(storyToScenes('')).toEqual([]);
    expect(storyToScenes('   ')).toEqual([]);
  });

  it('Render-Plan hat Freigabe-Punkte, Gesamtzeit und Kosten', () => {
    const plan = storyRenderPlan(storyToScenes('Erster Satz. Zweiter Satz.'));
    expect(plan.requiresApproval).toBe(true);
    expect(plan.costLabel).toBe('0 € (lokal)');
    expect(plan.approvalPoints.length).toBeGreaterThanOrEqual(3);
    expect(plan.approvalPoints.some((p) => p.id === 'render')).toBe(true);
    expect(plan.totalSeconds).toBeGreaterThan(0);
  });

  it('Render-Plan ohne Szenen wird abgelehnt', () => {
    expect(() => storyRenderPlan([])).toThrow();
  });
});

describe('Hook-Varianten', () => {
  it('erzeugt genau 3 Varianten: Frage, Zahl/Fakt, Überraschung', () => {
    const r = hookVariants('Jarvis liest Texte', 'Jarvis liest jetzt jeden Text vor.');
    expect(r.variants).toHaveLength(3);
    expect(r.variants.map((v) => v.kind)).toEqual(['frage', 'zahl', 'ueberraschung']);
  });

  it('enthält den ehrlichen Hinweis, dass nur eine gepostet wird', () => {
    const r = hookVariants('Geduld im Leben', '');
    expect(r.note).toContain('nur eine wird gepostet');
  });

  it('erfindet keine Fakten: Zahl-Variante ohne Skript-Zahl nennt 3 Dinge', () => {
    const r = hookVariants('Hypoglykämie', 'Ein wichtiger Pflege-Begriff.');
    expect(r.variants[1]!.text).toContain('3 Dinge');
  });

  it('nutzt eine echte Zahl aus dem Skript, wenn vorhanden', () => {
    const r = hookVariants('Blutzucker', 'Unter 70 mg/dl wird es gefährlich.');
    expect(r.variants[1]!.text).toContain('70');
  });

  it('pickHookVariant wählt eine und dokumentiert die verworfenen', () => {
    const r = hookVariants('Jarvis', 'Skript.');
    const pick = pickHookVariant(r.variants, 'hook-zahl');
    expect(pick.selected.id).toBe('hook-zahl');
    expect(pick.discarded).toHaveLength(2);
    expect(pick.note).toContain('nur eine wird gepostet');
  });

  it('pickHookVariant lehnt unbekannte IDs ab', () => {
    const r = hookVariants('Jarvis', '');
    expect(() => pickHookVariant(r.variants, 'gibts-nicht')).toThrow();
  });

  it('braucht ein Thema', () => {
    expect(() => hookVariants('', 'x')).toThrow();
  });
});

describe('Kamera-Bewegungen', () => {
  it('liefert genau 15 Bewegungen mit deutschem Namen und englischem Prompt', () => {
    const moves = cameraMoves();
    expect(moves).toHaveLength(15);
    for (const m of moves) {
      expect(m.nameDe.length).toBeGreaterThan(0);
      expect(m.promptEn.length).toBeGreaterThan(0);
    }
  });

  it('enthält alle geforderten Bewegungen', () => {
    const ids = cameraMoves().map((m) => m.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        'orbit', 'dolly-zoom', 'fpv-drohne', 'crash-zoom', 'untersicht', 'pov', 'kran',
        'bullet-time', 'travelling', 'top-down', 'selfie', 'pull-back', 'spirale', 'push-in', 'schwenk',
      ]),
    );
  });

  it('applyCameraMove hängt den Prompt-Baustein an', () => {
    const out = applyCameraMove('faceless scene, calm light', 'orbit');
    expect(out).toContain('faceless scene');
    expect(out).toContain('orbital');
  });

  it('applyCameraMove lehnt unbekannte Bewegungen ab', () => {
    expect(() => applyCameraMove('x', 'rakete')).toThrow();
  });
});

describe('Shorts-Helfer', () => {
  const segments = [
    { start: 0, end: 20, energy: 2, label: 'Intro' },
    { start: 20, end: 40, energy: 9, label: 'Höhepunkt' },
    { start: 40, end: 60, energy: 3, label: 'Ende' },
  ];

  it('wählt das Fenster mit der höchsten Energie', () => {
    const m = suggestShortMoment(segments, 20);
    expect(m.start).toBe(20);
    expect(m.labels).toContain('Höhepunkt');
  });

  it('ist ehrlich als Vorschlag beschriftet', () => {
    const m = suggestShortMoment(segments, 30);
    expect(m.note).toContain('Vorschlag – Freigabe nötig');
    expect(m.requiresApproval).toBe(true);
    expect(m.costLabel).toBe('0 € (lokal)');
  });

  it('bei Gleichstand gewinnt das früheste Fenster', () => {
    const flat = [
      { start: 0, end: 10, energy: 5, label: 'A' },
      { start: 10, end: 20, energy: 5, label: 'B' },
    ];
    expect(suggestShortMoment(flat, 10).start).toBe(0);
  });

  it('lehnt leere Segmente ab', () => {
    expect(() => suggestShortMoment([])).toThrow();
  });

  it('shortPlan enthält Filter, Schritte und Freigabe', () => {
    const plan = shortPlan(suggestShortMoment(segments, 20));
    expect(plan.ffmpegFilter).toContain('trim=start=20');
    expect(plan.ffmpegFilter).toContain('1080:1920');
    expect(plan.requiresApproval).toBe(true);
    expect(plan.steps.length).toBeGreaterThan(0);
  });
});

describe('Storyboard', () => {
  it('baut ein Raster mit Bild, Text, Dauer und Kamera', () => {
    const board = buildStoryboard(storyToScenes('Erster Satz hier. Zweiter Satz folgt.'));
    expect(board.rows).toHaveLength(2);
    expect(board.rows[0]!.imageDescription).toContain('Faceless');
    expect(board.rows[0]!.cameraNameDe.length).toBeGreaterThan(0);
    expect(board.rows[0]!.text).toContain('Erster');
  });

  it('Gesamtzeit ist die Summe der Szenen-Dauern', () => {
    const scenes = storyToScenes('Kurz. Noch ein Satz mit etwas mehr Text hier.');
    const board = buildStoryboard(scenes);
    const sum = scenes.reduce((s, sc) => s + sc.durationSeconds, 0);
    expect(board.totalSeconds).toBeCloseTo(sum, 1);
    expect(board.rows[1]!.endSec).toBeCloseTo(board.totalSeconds, 1);
  });

  it('Freigabe-Karte hat Vorher-Übersicht, Gesamtzeit und Prüfpunkte', () => {
    const board = buildStoryboard(storyToScenes('Ein Satz.'));
    const card = storyboardApproval(board);
    expect(card.beforeLabel).toContain('Vorher');
    expect(card.totalSeconds).toBe(board.totalSeconds);
    expect(card.checks.length).toBeGreaterThanOrEqual(4);
    expect(card.requiresApproval).toBe(true);
    expect(card.costLabel).toBe('0 € (lokal)');
  });

  it('leeres Storyboard bekommt keine Freigabe-Karte', () => {
    expect(() => storyboardApproval(buildStoryboard([]))).toThrow();
  });
});

describe('SFX', () => {
  it('Katalog enthält die 6 selbst erzeugbaren Effekte mit Lizenznotiz', () => {
    const cat = sfxCatalog();
    expect(cat.map((s) => s.id)).toEqual(['klick', 'whoosh', 'pling', 'herzschlag', 'regen', 'vogel']);
    for (const s of cat) {
      expect(s.license).toBe('selbst erzeugt, frei verwendbar');
      expect(s.generation).toContain('FFmpeg');
    }
  });

  it('sfxFilter erzeugt Synthese-Filter (sine/anoisesrc)', () => {
    expect(sfxFilter('klick')).toContain('sine=');
    expect(sfxFilter('whoosh')).toContain('anoisesrc');
    expect(sfxFilter('regen')).toContain('anoisesrc=color=pink');
    expect(sfxFilter('herzschlag')).toContain('sine=frequency=55');
  });

  it('sfxFilter lehnt unbekannte Effekte ab', () => {
    expect(() => sfxFilter('explosion')).toThrow();
  });
});
