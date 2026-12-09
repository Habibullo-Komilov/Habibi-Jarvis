// Teil C – Gesten-Logik mit künstlichen Handpunkten
import { describe, expect, it } from 'vitest';
import { FIST_MS, HandController, TwoHandGesture, zoomToWheelSteps, OneEuro, PALM_ON_MS, VIRTUAL_CAM, handVoiceText, palmCenter, parseHandCommand, pickCamera, pinchCloseness, previewState, countFingers, pickControlHand, handSide, fingerCountText, type HandAction, type Pt } from '../src/shared/handlogic';
import { zoomedDistance } from '../src/renderer/lib/viewBus';
import { DEFAULT_SETTINGS } from '../src/shared/types';

/** Hand bauen: Zeigefingerspitze bei (x,y), Pinch-Verhältnis r (Daumen-Abstand / Handgröße 0,2) */
function hand(x: number, y: number, r = 1): Pt[] {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ x, y: y + 0.1 }));
  lm[0] = { x, y: y + 0.3 }; // Handgelenk
  lm[9] = { x, y: y + 0.1 }; // Mittelfinger-Grundgelenk → Größe 0,2
  lm[8] = { x, y }; // Zeigefingerspitze
  lm[4] = { x: x + r * 0.2, y }; // Daumenspitze
  return lm;
}

function run(c: HandController, frames: [number, Pt[] | null, string?][]) {
  const acts: HandAction[] = [];
  for (const [t, lm, g] of frames) acts.push(...c.update({ t, landmarks: lm, gesture: g ?? 'Pointing_Up' }));
  return acts;
}
const types = (a: HandAction[]) => a.map((x) => x.type);

describe('Zeiger', () => {
  it('folgt dem Zeigefinger, gespiegelt (Hand nach rechts = Zeiger nach rechts)', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.7, 0.5)],
      [33, hand(0.3, 0.5)]
    ]);
    const moves = a.filter((x) => x.type === 'move') as { x: number }[];
    expect(moves[0].x).toBeLessThan(0.5); // Bild rechts = Bildschirm links (Spiegel)
    expect(moves[1].x).toBeGreaterThan(moves[0].x);
  });
  it('Glättung: kleines Zittern bewegt den Zeiger kaum', () => {
    const f = new OneEuro();
    f.filter(0.5, 0);
    const v = [0.503, 0.497, 0.502, 0.498].map((x, i) => f.filter(x, (i + 1) * 33));
    for (const x of v) expect(Math.abs(x - 0.5)).toBeLessThan(0.003);
  });
});

describe('Klick und Ziehen', () => {
  it('kurzer Pinch = genau ein Klick, Zeiger bleibt dabei stehen', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.5, 0.5)],
      [33, hand(0.5, 0.5, 0.1)],
      [100, hand(0.5, 0.5, 0.1)],
      [200, hand(0.52, 0.5, 0.1)], // > 150 ms stabil → Pinch
      [260, hand(0.52, 0.5, 0.6)] // losgelassen
    ]);
    expect(types(a).filter((t) => t !== 'move')).toEqual(['click']);
  });
  it('zu kurzer Pinch (< 150 ms) ist kein Klick', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.5, 0.5)],
      [33, hand(0.5, 0.5, 0.1)],
      [80, hand(0.5, 0.5, 0.6)]
    ]);
    expect(types(a)).not.toContain('click');
  });
  it('kein Doppelklick: Sperre 400 ms nach einem Klick', () => {
    const c = new HandController();
    const pinchClick = (t0: number): [number, Pt[], string?][] => [
      [t0, hand(0.5, 0.5, 0.1)],
      [t0 + 160, hand(0.5, 0.5, 0.1)],
      [t0 + 200, hand(0.5, 0.5, 0.6)]
    ];
    const a = run(c, [[0, hand(0.5, 0.5)], ...pinchClick(10), ...pinchClick(250)]);
    expect(types(a).filter((t) => t === 'click')).toHaveLength(1);
  });
  it('Pinch halten und bewegen = Ziehen (down … up)', () => {
    const c = new HandController();
    const frames: [number, Pt[]][] = [[0, hand(0.5, 0.5)]];
    for (let t = 33; t <= 400; t += 33) frames.push([t, hand(0.5, 0.5, 0.1)]);
    for (let i = 1; i <= 10; i++) frames.push([400 + i * 33, hand(0.5 - i * 0.02, 0.5, 0.1)]);
    frames.push([800, hand(0.3, 0.5, 0.6)]);
    const a = types(run(c, frames)).filter((t) => t !== 'move');
    expect(a).toEqual(['down', 'up']);
  });
  it('Hand verschwindet beim Ziehen → Maustaste wird losgelassen', () => {
    const c = new HandController();
    const frames: [number, Pt[] | null][] = [[0, hand(0.5, 0.5)]];
    for (let t = 33; t <= 400; t += 33) frames.push([t, hand(0.5, 0.5, 0.1)]);
    for (let i = 1; i <= 5; i++) frames.push([400 + i * 33, hand(0.5 - i * 0.03, 0.5, 0.1)]);
    frames.push([700, null]);
    expect(types(run(c, frames)).filter((t) => t !== 'move')).toEqual(['down', 'up']);
  });
});

describe('Scrollen, Pause, Ausschalten', () => {
  it('✌ hoch = nach oben scrollen (positiv), runter = negativ', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.5, 0.6), 'Victory'],
      [33, hand(0.5, 0.55), 'Victory'],
      [66, hand(0.5, 0.62), 'Victory']
    ]);
    const s = a.filter((x) => x.type === 'scroll') as { dy: number }[];
    expect(s[0].dy).toBeGreaterThan(0);
    expect(s[1].dy).toBeLessThan(0);
    expect(types(a)).not.toContain('move');
  });
  it('✋ 1 s still = Pause; dann keine Bewegung; erst 2 s still = wieder aktiv', () => {
    const c = new HandController();
    const palm = (t: number): [number, Pt[], string] => [t, hand(0.5, 0.5, 1.5), 'Open_Palm'];
    let a = run(c, [palm(0), palm(500), palm(1001)]);
    expect(a).toContainEqual({ type: 'pause', on: true });
    a = run(c, [[1100, hand(0.2, 0.2)], [1133, hand(0.8, 0.8)]]);
    expect(a).toEqual([]);
    expect(c.mode).toBe('pause');
    a = run(c, [palm(1200), palm(2300)]);
    expect(types(a)).not.toContain('pause'); // 1,1 s reicht zum Einschalten nicht
    a = run(c, [palm(3201)]);
    expect(a).toContainEqual({ type: 'pause', on: false });
  });
  it('✋ mit Bewegung zählt nicht als Pause', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.5, 0.5, 1.5), 'Open_Palm'],
      [600, hand(0.6, 0.5, 1.5), 'Open_Palm'],
      [1100, hand(0.7, 0.5, 1.5), 'Open_Palm']
    ]);
    expect(types(a)).not.toContain('pause');
  });
  it('60 s ohne Hand → Handsteuerung schaltet sich aus (einmal)', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.5, 0.5)],
      [1000, null],
      [30_000, null],
      [61_001, null],
      [70_000, null]
    ]);
    expect(types(a).filter((t) => t === 'autoOff')).toHaveLength(1);
  });
});

describe('Sprachbefehl', () => {
  it.each([
    ['Handsteuerung an', true],
    ['Jarvis, schalte die Fingersteuerung ein', true],
    ['Handsteuerung starten', true],
    ['Handsteuerung aus', false],
    ['Jarvis, Fingersteuerung beenden', false],
    ['Wie ist das Wetter?', null]
  ])('%s → %s', (t, v) => expect(parseHandCommand(t)).toBe(v));
});

describe('Variante A: An/Aus per Geste', () => {
  const palm = (t: number, x = 0.5): [number, Pt[], string] => [t, hand(x, 0.5, 1.5), 'Open_Palm'];
  const fist = (t: number): [number, Pt[], string] => [t, hand(0.5, 0.5, 0.1), 'Closed_Fist'];
  it('startet in Pause: Zeigen, Pinch und Scrollen tun nichts', () => {
    const c = new HandController({ speed: 1, mirror: true, autoOffMs: 60_000, startPaused: true });
    expect(c.isPaused).toBe(true);
    const a = run(c, [
      [0, hand(0.2, 0.2)],
      [33, hand(0.8, 0.8)],
      [66, hand(0.5, 0.5, 0.1)],
      [300, hand(0.5, 0.5, 0.1)],
      [400, hand(0.5, 0.5, 0.6)],
      [433, hand(0.5, 0.6), 'Victory'],
      [466, hand(0.5, 0.4), 'Victory']
    ]);
    expect(a).toEqual([]);
    expect(c.mode).toBe('pause');
  });
  it('✋ 2 s still halten = aktiv – mit Ladekreis-Fortschritt; kürzer reicht nicht', () => {
    const c = new HandController({ speed: 1, mirror: true, autoOffMs: 60_000, startPaused: true });
    let a = run(c, [palm(0), palm(1000)]);
    expect(types(a)).not.toContain('pause');
    expect(c.holdProgress).toBeCloseTo(0.5, 1);
    a = run(c, [palm(PALM_ON_MS)]);
    expect(a).toContainEqual({ type: 'pause', on: false });
    expect(c.isPaused).toBe(false);
    expect(c.holdProgress).toBe(0);
  });
  it('✋ mit Bewegung schaltet nicht ein', () => {
    const c = new HandController({ speed: 1, mirror: true, autoOffMs: 60_000, startPaused: true });
    const a = run(c, [palm(0, 0.5), palm(800, 0.6), palm(1600, 0.7), palm(2400, 0.8)]);
    expect(types(a)).not.toContain('pause');
  });
  it('✊ Faust = sofort Pause, ohne Klick', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.5, 0.5)],
      [33, hand(0.5, 0.5, 0.1)],
      [200, hand(0.5, 0.5, 0.1)], // Pinch beginnt …
      fist(233),
      fist(233 + FIST_MS),
      [600, hand(0.5, 0.5, 0.6)] // … Hand öffnet sich wieder
    ]);
    expect(types(a)).not.toContain('click');
    expect(a).toContainEqual({ type: 'pause', on: true });
    expect(c.isPaused).toBe(true);
  });
  it('✊ beendet angefangenes Ziehen sauber (Maustaste los)', () => {
    const c = new HandController();
    const a = run(c, [
      [0, hand(0.5, 0.5)],
      [33, hand(0.5, 0.5, 0.1)],
      [200, hand(0.5, 0.5, 0.1)],
      [600, hand(0.6, 0.5, 0.1)], // Ziehen
      fist(633),
      fist(633 + FIST_MS)
    ]);
    const t = types(a).filter((x) => x !== 'move');
    expect(t).toEqual(['down', 'up', 'pause']);
  });
  it('ganz kurze Faust (< 250 ms) pausiert nicht', () => {
    const c = new HandController();
    const a = run(c, [[0, hand(0.5, 0.5)], fist(33), fist(100), [133, hand(0.5, 0.5)]]);
    expect(types(a)).not.toContain('pause');
  });
});

describe('Kamerawahl', () => {
  it('Handy- und virtuelle Kameras werden erkannt – auch mit deutschem Namen', () => {
    for (const l of ['Redmi Note 14 5G (Windows virtuelle Kamera)', 'EShare Virtual Camera', 'Galaxy S24 (Windows Virtual Camera)', 'Link to Windows', 'iPhone Kamera', 'OBS Virtual Camera'])
      expect(VIRTUAL_CAM.test(l), l).toBe(true);
    for (const l of ['ASUS FHD webcam', 'Integrated Camera', 'HD Webcam', 'Qualcomm Spectra 695', 'Logitech C920']) expect(VIRTUAL_CAM.test(l), l).toBe(false);
  });
  it('nimmt die eingebaute Laptop-Kamera, auch wenn das Handy zuerst kommt', () => {
    const devs = [
      { kind: 'audioinput', label: 'Mikrofon', deviceId: 'm' },
      { kind: 'videoinput', label: 'Redmi Note 14 5G (Windows virtuelle Kamera)', deviceId: 'handy' },
      { kind: 'videoinput', label: 'ASUS FHD webcam', deviceId: 'laptop' }
    ];
    expect(pickCamera(devs)).toBe('laptop');
    expect(pickCamera([devs[1]])).toBeNull();
  });
});

describe('Arc-Reactor und Sprachrückmeldung', () => {
  it('Mitte der Handfläche liegt zwischen Handgelenk und Fingeransätzen', () => {
    const p = palmCenter(hand(0.5, 0.5));
    expect(p.x).toBeCloseTo(0.5);
    expect(p.y).toBeGreaterThan(0.5);
    expect(p.y).toBeLessThan(0.8);
    expect(p.size).toBeCloseTo(0.2);
  });
  it('kurze Sätze, Deutsch als Standard', () => {
    expect(handVoiceText(true, 'de-DE')).toBe('Handsteuerung aktiv.');
    expect(handVoiceText(false, 'de-DE')).toBe('Handsteuerung pausiert.');
    expect(handVoiceText(true, 'en-US')).toMatch(/active/);
    expect(handVoiceText(false, 'xx')).toBe('Handsteuerung pausiert.');
  });
});

describe('Vorschau-Feedback', () => {
  it('Pinch-Nähe: offen = 0, geschlossen = 1, dazwischen steigend; ohne Hand 0', () => {
    expect(pinchCloseness(null)).toBe(0);
    expect(pinchCloseness(0.6)).toBe(0);
    expect(pinchCloseness(0.1)).toBe(1);
    expect(pinchCloseness(0.3)).toBeGreaterThan(pinchCloseness(0.38));
  });
  it('Controller merkt sich den Pinch-Abstand, ohne Hand null', () => {
    const c = new HandController();
    run(c, [[0, hand(0.5, 0.5, 0.5)]]);
    expect(c.pinchRatio).toBeCloseTo(0.5, 1);
    run(c, [[33, null]]);
    expect(c.pinchRatio).toBeNull();
  });
  it('Zustandswort und Farbe sind eindeutig', () => {
    expect(previewState('zeigen', false, false).word).toBe('KEINE HAND');
    expect(previewState('zeigen', true, true).word).toBe('PAUSE');
    expect(previewState('zeigen', true, false).word).toBe('ZIELEN');
    expect(previewState('klick', true, false).word).toBe('KLICK');
    expect(previewState('ziehen', true, false).word).toBe('ZIEHEN');
    expect(previewState('scrollen', true, false).word).toBe('SCROLLEN');
    const colors = new Set(['zeigen', 'scrollen', 'bestätigen'].map((m) => previewState(m as never, true, false).color));
    colors.add(previewState('zeigen', true, true).color);
    colors.add(previewState('klick', true, false).color);
    expect(colors.size).toBe(5);
  });
});

describe('Zwei Hände – Stufe 1', () => {
  /** Hand nach oben: Handgelenk unten, Finger gestreckt (true) oder eingeklappt (false); Daumen nach links */
  function fingersHand(cx: number, ext: [boolean, boolean, boolean, boolean, boolean]): Pt[] {
    const lm: Pt[] = Array.from({ length: 21 }, () => ({ x: cx, y: 0.7 }));
    lm[0] = { x: cx, y: 0.8 };
    // Daumen 1–4
    lm[1] = { x: cx - 0.04, y: 0.75 };
    lm[2] = { x: cx - 0.07, y: 0.7 };
    lm[3] = { x: cx - 0.09, y: 0.66 };
    lm[4] = ext[0] ? { x: cx - 0.12, y: 0.62 } : { x: cx - 0.01, y: 0.66 };
    // Zeige-, Mittel-, Ring-, kleiner Finger: Ansatz y 0.6, Mittelgelenk 0.52, Spitze 0.4 (gestreckt) oder 0.63 (eingeklappt)
    [5, 9, 13, 17].forEach((base, k) => {
      const x = cx - 0.03 + k * 0.02;
      lm[base] = { x, y: 0.6 };
      lm[base + 1] = { x, y: 0.52 };
      lm[base + 2] = ext[k + 1] ? { x, y: 0.46 } : { x, y: 0.58 };
      lm[base + 3] = ext[k + 1] ? { x, y: 0.4 } : { x, y: 0.63 };
    });
    return lm;
  }
  it('zählt ausgestreckte Finger 0…5', () => {
    expect(countFingers(fingersHand(0.5, [true, true, true, true, true]))).toBe(5);
    expect(countFingers(fingersHand(0.5, [false, false, false, false, false]))).toBe(0);
    expect(countFingers(fingersHand(0.5, [false, true, true, false, false]))).toBe(2);
    expect(countFingers(fingersHand(0.5, [true, true, false, false, false]))).toBe(2);
  });
  it('seitlich abgespreizter Daumen zählt mit (Fall „R 4“ aus dem Kameratest)', () => {
    const h = fingersHand(0.5, [true, true, true, true, true]);
    h[2] = { x: 0.42, y: 0.74 };
    h[3] = { x: 0.37, y: 0.73 };
    h[4] = { x: 0.32, y: 0.73 }; // waagerecht nach außen, kaum höher als das Gelenk
    expect(countFingers(h)).toBe(5);
  });
  it('Faust = 0: Daumen über oder neben den eingeklappten Fingern zählt nicht', () => {
    const fist = fingersHand(0.5, [false, false, false, false, false]);
    fist[4] = { x: 0.48, y: 0.54 }; // Daumen quer über Zeige-/Mittelfinger
    expect(countFingers(fist)).toBe(0);
    fist[4] = { x: 0.44, y: 0.55 }; // Daumen seitlich am Zeigefinger angelegt (Fall „R 1“ aus dem Kameratest)
    expect(countFingers(fist)).toBe(0);
  });
  it('MediaPipe-Geste „Closed_Fist“ zählt immer 0', () => {
    expect(countFingers(fingersHand(0.5, [true, false, false, false, false]), 'Closed_Fist')).toBe(0);
    expect(countFingers(fingersHand(0.5, [true, true, true, true, true]), 'Open_Palm')).toBe(5);
  });
  it('Daumen hoch bei sonst geschlossener Hand = 1', () => {
    const up = fingersHand(0.5, [false, false, false, false, false]);
    up[4] = { x: 0.44, y: 0.4 };
    expect(countFingers(up, 'Thumb_Up')).toBe(1);
  });
  it('zählt auch bei gedrehter Hand gleich', () => {
    const turn = (h: Pt[]) => h.map((p) => ({ x: 0.5 + (p.y - 0.6), y: 0.6 - (p.x - 0.5) })); // 90° gedreht
    expect(countFingers(turn(fingersHand(0.5, [true, true, true, true, true])))).toBe(5);
    expect(countFingers(turn(fingersHand(0.5, [false, true, false, false, false])))).toBe(1);
  });
  it('Steuerhand bleibt dieselbe, auch wenn MediaPipe die Reihenfolge tauscht', () => {
    const a = fingersHand(0.3, [true, true, true, true, true]);
    const b = fingersHand(0.7, [true, true, true, true, true]);
    expect(pickControlHand([a, b], null)).toBe(0);
    expect(pickControlHand([b, a], a[0])).toBe(1);
    expect(pickControlHand([], a[0])).toBe(-1);
  });
  it('L/R-Schild und Zähltext „L 5 · R 2“', () => {
    expect(handSide('Left')).toBe('L');
    expect(handSide('Right')).toBe('R');
    expect(handSide(undefined)).toBe('?');
    expect(fingerCountText([{ side: 'R', fingers: 2 }, { side: 'L', fingers: 5 }])).toBe('L 5 · R 2');
    expect(fingerCountText([{ side: 'R', fingers: 1 }])).toBe('R 1');
  });
});

describe('Schritt b: Zoomen und Drehen mit zwei Händen', () => {
  const pinchAt = (x: number, y: number) => hand(x, y, 0.1); // Daumen an Zeigefinger
  const open = (x: number, y: number) => hand(x, y, 1.5);
  const views = (a: HandAction[]) => a.filter((x) => x.type === 'view') as { zoom?: number; rotate?: number }[];
  /** Frames über die Zeit: beide Hände in Position (linke Hand x1, rechte Hand x2, je Höhe y1/y2) */
  function frames(g: TwoHandGesture, from: number, to: number, pos: (k: number) => [number, number, number, number]) {
    const out: HandAction[] = [];
    for (let t = from, i = 0; t <= to; t += 33, i++) {
      const k = (t - from) / Math.max(1, to - from);
      const [x1, y1, x2, y2] = pos(k);
      out.push(...g.update(t, [pinchAt(x1, y1), pinchAt(x2, y2)]));
    }
    return out;
  }
  it('startet erst nach 300 ms beidseitigem Pinch – vorher keine Aktion, aber Ladekreis', () => {
    const g = new TwoHandGesture(true);
    const a = frames(g, 0, 250, () => [0.3, 0.5, 0.7, 0.5]);
    expect(a).toEqual([]);
    expect(g.mode).toBe('bereit');
    expect(g.progress).toBeGreaterThan(0.5);
    frames(g, 283, 400, () => [0.3, 0.5, 0.7, 0.5]);
    expect(g.active).toBe(true);
  });
  it('auseinander = vergrößern, zusammen = verkleinern', () => {
    const g = new TwoHandGesture(true);
    frames(g, 0, 400, () => [0.35, 0.5, 0.65, 0.5]);
    const wider = views(frames(g, 433, 1200, (k) => [0.35 - 0.15 * k, 0.5, 0.65 + 0.15 * k, 0.5]));
    expect(wider.length).toBeGreaterThan(0);
    expect(wider.reduce((p, v) => p * (v.zoom ?? 1), 1)).toBeGreaterThan(1.3);
    const closer = views(frames(g, 1233, 2000, (k) => [0.2 + 0.15 * k, 0.5, 0.8 - 0.15 * k, 0.5]));
    expect(closer.reduce((p, v) => p * (v.zoom ?? 1), 1)).toBeLessThan(0.8);
  });
  it('drehen wie ein Lenkrad: Richtung stimmt, Größe bleibt fast gleich', () => {
    const g = new TwoHandGesture(true);
    frames(g, 0, 400, () => [0.35, 0.5, 0.65, 0.5]);
    // Im Spiegelbild: linke Hand nach oben, rechte nach unten = im Uhrzeigersinn
    const turn = views(frames(g, 433, 1200, (k) => [0.35, 0.5 + 0.12 * k, 0.65, 0.5 - 0.12 * k]));
    const total = turn.reduce((s, v) => s + (v.rotate ?? 0), 0);
    expect(Math.abs(total)).toBeGreaterThan(0.3);
    expect(g.mode).toBe('drehen');
  });
  it('ruhige Hände (kleines Zittern) lösen nichts aus', () => {
    const g = new TwoHandGesture(true);
    frames(g, 0, 400, () => [0.35, 0.5, 0.65, 0.5]);
    const jitter = frames(g, 433, 1500, (k) => [0.35 + 0.003 * Math.sin(k * 40), 0.5, 0.65 - 0.003 * Math.sin(k * 33), 0.5]);
    expect(views(jitter)).toEqual([]);
  });
  it('eine Hand öffnet sich oder verschwindet → Geste endet sofort', () => {
    const g = new TwoHandGesture(true);
    frames(g, 0, 400, () => [0.35, 0.5, 0.65, 0.5]);
    expect(g.active).toBe(true);
    g.update(433, [pinchAt(0.35, 0.5), open(0.65, 0.5)]);
    expect(g.active).toBe(false);
    frames(g, 466, 900, () => [0.35, 0.5, 0.65, 0.5]);
    g.update(933, [pinchAt(0.35, 0.5)]);
    expect(g.active).toBe(false);
    expect(g.mode).toBe('aus');
  });
  it('vertauscht MediaPipe die Reihenfolge der Hände, springt nichts', () => {
    const g = new TwoHandGesture(true);
    frames(g, 0, 400, () => [0.35, 0.5, 0.65, 0.5]);
    const a = g.update(433, [pinchAt(0.65, 0.5), pinchAt(0.35, 0.5)]);
    expect(views(a)).toEqual([]);
  });
  it('während der Zwei-Hand-Geste: Ein-Hand-Steuerung klickt nicht', () => {
    const c = new HandController();
    run(c, [
      [0, hand(0.5, 0.5)],
      [33, hand(0.5, 0.5, 0.1)],
      [200, hand(0.5, 0.5, 0.1)]
    ]);
    const s = c.suspend(233);
    expect(types(s)).not.toContain('click');
    const after = run(c, [[266, hand(0.5, 0.5, 0.6)]]);
    expect(types(after)).not.toContain('click');
  });
  it('Zoom in anderen Programmen: Faktor → Mausrad-Rasten, begrenzt', () => {
    expect(zoomToWheelSteps(1)).toBe(0);
    expect(zoomToWheelSteps(1.1)).toBe(1);
    expect(zoomToWheelSteps(0.9)).toBe(-1);
    expect(zoomToWheelSteps(2)).toBe(5);
    expect(zoomToWheelSteps(Number.NaN)).toBe(0);
  });
  it('Kameraabstand bleibt in Grenzen', () => {
    expect(zoomedDistance(6, 2, 3, 11)).toBe(3);
    expect(zoomedDistance(6, 0.1, 3, 11)).toBe(11);
    expect(zoomedDistance(6, 1.2, 3, 11)).toBeCloseTo(5);
  });
  it('Standard: Zoom in anderen Programmen ist AUS', () => {
    expect(DEFAULT_SETTINGS.handZoomOtherApps).toBe(false);
  });
});
