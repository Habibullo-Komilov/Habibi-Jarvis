// Teil C – Gesten-Logik: aus den 21 Handpunkten von MediaPipe werden Mausaktionen.
// ☝ Zeigefinger = Zeiger · 🤏 kurz = Klick · 🤏 halten + bewegen = Ziehen/Auswählen · ✌ = Scrollen · ✋ 1 s still = Pause an/aus
// 👍 halten = Bestätigen (Enter) · 👎 halten = Zurück
// Reine Logik ohne Kamera/Windows → mit aufgezeichneten Punkten testbar.

export interface Pt {
  x: number;
  y: number;
}
export interface HandFrame {
  /** Zeit in ms */
  t: number;
  /** 21 Punkte (0…1, Bildkoordinaten, NICHT gespiegelt) – null = keine Hand */
  landmarks: Pt[] | null;
  /** Geste von MediaPipe: None, Pointing_Up, Open_Palm, Closed_Fist, Victory, Thumb_Up, Thumb_Down, ILoveYou */
  gesture: string;
}
export type HandAction =
  | { type: 'move'; x: number; y: number }
  | { type: 'down' }
  | { type: 'up' }
  | { type: 'click' }
  | { type: 'scroll'; dy: number }
  | { type: 'pause'; on: boolean }
  | { type: 'key'; key: 'enter' | 'back' }
  | { type: 'autoOff' }
  /** Schritt b: Zwei-Hand-Geste – zoom = Faktor (> 1 größer), rotate = Drehung in Bogenmaß (positiv = im Uhrzeigersinn) */
  | { type: 'view'; zoom?: number; rotate?: number }
  /** 0.86 (FAHRPLAN u): Kern-Gesten – nur die Anzeige in Jarvis, nie Maus, Klick oder Freigabe */
  | { type: 'core'; explode?: number; grab?: boolean; dx?: number; dy?: number; cycle?: boolean; hands?: { x: number; y: number }[][] };
export type HandMode = 'keine Hand' | 'zeigen' | 'klick' | 'ziehen' | 'scrollen' | 'pause' | 'bestätigen' | 'zurück';

export interface HandOptions {
  /** 0.6 (langsam) … 1.6 (schnell): kleiner Arbeitsbereich = schnellerer Zeiger */
  speed: number;
  /** Bild spiegeln (Frontkamera: Hand nach rechts = Zeiger nach rechts) */
  mirror: boolean;
  /** Nach so vielen ms ohne Hand schaltet sich die Handsteuerung aus */
  autoOffMs: number;
  /** Startet in Pause: erst ✋ 2 s halten macht die Steuerung aktiv (Schutz vor zufälligen Bewegungen) */
  startPaused?: boolean;
}
export const DEFAULT_HAND_OPTIONS: HandOptions = { speed: 1, mirror: true, autoOffMs: 60_000 };

/** Handy-, Link- und virtuelle Kameras (auch deutsche Namen wie „… (Windows virtuelle Kamera)“) – nie automatisch wählen */
export const VIRTUAL_CAM =
  /eshare|virtu(al|ell)|obs|snap camera|phone|handy|mobile|smartphone|link|droidcam|iriun|camo|epoccam|ndi|redmi|xiaomi|galaxy|samsung|iphone|pixel|oneplus|huawei|honor|motorola|oppo|realme/i;

/** Ohne feste Wahl: erste echte Kamera (eingebaute Laptop-Kamera). null = keine echte Kamera gefunden */
export function pickCamera(devices: { kind: string; label: string; deviceId: string }[]): string | null {
  const cam = devices.find((d) => d.kind === 'videoinput' && d.label && !VIRTUAL_CAM.test(d.label));
  return cam ? cam.deviceId : null;
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** One-Euro-Filter: ruhig im Stillstand, schnell bei Bewegung (gegen Zittern) */
export class OneEuro {
  private x: number | null = null;
  private dx = 0;
  private t = 0;
  constructor(
    private minCutoff = 1.2,
    private beta = 8,
    private dCutoff = 1
  ) {}
  private alpha(cutoff: number, dt: number) {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
  }
  filter(v: number, tMs: number) {
    if (this.x === null) {
      this.x = v;
      this.t = tMs;
      return v;
    }
    const dt = Math.max(1e-3, (tMs - this.t) / 1000);
    this.t = tMs;
    const ad = this.alpha(this.dCutoff, dt);
    this.dx = ad * ((v - this.x) / dt) + (1 - ad) * this.dx;
    const a = this.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt);
    this.x = a * v + (1 - a) * this.x;
    return this.x;
  }
  reset() {
    this.x = null;
    this.dx = 0;
  }
}

// Pinch: Abstand Daumen- zu Zeigefingerspitze im Verhältnis zur Handgröße (Handgelenk → Mittelfinger-Grundgelenk)
export const PINCH_CLOSE = 0.28;
export const PINCH_OPEN = 0.42;
const PINCH_STABLE_MS = 150;
const DRAG_AFTER_MS = 350;
const DRAG_MOVE = 0.03;
const CLICK_COOLDOWN_MS = 400;
/** ✋ still halten: so lange zum Pausieren … */
const PALM_HOLD_MS = 1000;
/** … und so lange zum Einschalten (bewusst länger – Schutz vor zufälligen Bewegungen) */
export const PALM_ON_MS = 2000;
/** ✊ Faust so lange halten → sofort Pause */
export const FIST_MS = 250;
/** 👍 / 👎 so lange halten → Bestätigen (Enter) / Zurück */
export const THUMB_HOLD_MS = 600;

export class HandController {
  private fx = new OneEuro();
  private fy = new OneEuro();
  private last: Pt | null = null;
  private lostSince: number | null = null;
  private paused = false;
  private palmSince: number | null = null;
  private palmAnchor: Pt | null = null;
  private palmDone = false;
  private pinchCandidate: number | null = null;
  private pinchAt: number | null = null;
  private pinchPos: Pt | null = null;
  private dragging = false;
  private cooldownUntil = 0;
  private scrollY: number | null = null;
  private offSent = false;
  private thumb: { g: string; since: number; done: boolean } | null = null;
  private fistSince: number | null = null;
  mode: HandMode = 'keine Hand';
  /** Fortschritt des ✋-Haltens 0…1 (für den Ladekreis) – 0 = nichts am Laufen */
  holdProgress = 0;
  /** Pinch-Abstand (Daumen–Zeigefinger / Handgröße) des letzten Bildes – nur für die Anzeige; null = keine Hand */
  pinchRatio: number | null = null;

  constructor(public opts: HandOptions = DEFAULT_HAND_OPTIONS) {
    this.paused = opts.startPaused === true;
    if (this.paused) this.mode = 'pause';
  }

  get isPaused() {
    return this.paused;
  }

  /**
   * Schritt b: Während eine Zwei-Hand-Geste läuft, ruht die Ein-Hand-Steuerung:
   * kein Zeiger, kein Klick; angefangenes Ziehen wird sauber beendet. Danach kurze Sperre gegen versehentliche Klicks.
   */
  suspend(t: number): HandAction[] {
    const out: HandAction[] = [];
    if (this.dragging) out.push({ type: 'up' });
    this.dragging = false;
    this.pinchAt = this.pinchCandidate = null;
    this.scrollY = null;
    this.palmSince = null;
    this.palmDone = false;
    this.fistSince = null;
    this.thumb = null;
    this.holdProgress = 0;
    this.lostSince = null;
    this.offSent = false;
    this.cooldownUntil = t + CLICK_COOLDOWN_MS;
    this.fx.reset();
    this.fy.reset();
    return out;
  }

  /** Bildpunkt → Bildschirm 0…1 (Mitte des Bildes = ganzer Bildschirm, je nach Geschwindigkeit) */
  private toScreen(p: Pt): Pt {
    const m = clamp(0.15 + (this.opts.speed - 1) * 0.2, 0.02, 0.35);
    const x = this.opts.mirror ? 1 - p.x : p.x;
    return { x: clamp((x - m) / (1 - 2 * m)), y: clamp((p.y - m) / (1 - 2 * m)) };
  }

  update(f: HandFrame): HandAction[] {
    const out: HandAction[] = [];
    const lm = f.landmarks;
    if (!lm || lm.length < 21) {
      // Hand weg: angefangenes Ziehen sicher beenden, nichts klicken
      if (this.dragging) out.push({ type: 'up' });
      this.dragging = false;
      this.pinchAt = this.pinchCandidate = null;
      this.scrollY = null;
      this.palmSince = null;
      this.fistSince = null;
      this.holdProgress = 0;
      this.pinchRatio = null;
      this.lostSince ??= f.t;
      this.mode = this.paused ? 'pause' : 'keine Hand';
      if (!this.offSent && f.t - this.lostSince >= this.opts.autoOffMs) {
        this.offSent = true;
        out.push({ type: 'autoOff' });
      }
      return out;
    }
    this.lostSince = null;
    this.offSent = false;
    const size = Math.max(0.02, dist(lm[0], lm[9]));
    const pinch = dist(lm[4], lm[8]) / size;
    this.pinchRatio = pinch;
    const tip = this.toScreen(lm[8]);

    // ✊ Faust kurz halten → sofort Pause (Ziehen wird sauber beendet, angefangener Pinch zählt nicht als Klick)
    if (f.gesture === 'Closed_Fist') {
      this.pinchAt = this.pinchCandidate = null;
      this.scrollY = null;
      this.palmSince = null;
      this.palmDone = false;
      this.holdProgress = 0;
      this.fistSince ??= f.t;
      if (this.dragging) out.push({ type: 'up' });
      this.dragging = false;
      if (!this.paused && f.t - this.fistSince >= FIST_MS) {
        this.paused = true;
        out.push({ type: 'pause', on: true });
      }
      this.mode = this.paused ? 'pause' : 'zeigen';
      return out;
    }
    this.fistSince = null;

    // ✋ Offene Hand still halten: in Pause 2 s → aktiv · aktiv 1 s → Pause
    this.holdProgress = 0;
    if (f.gesture === 'Open_Palm' && pinch > PINCH_OPEN) {
      const need = this.paused ? PALM_ON_MS : PALM_HOLD_MS;
      if (this.palmSince === null || !this.palmAnchor) {
        this.palmSince = f.t;
        this.palmAnchor = tip;
      } else if (dist(tip, this.palmAnchor) > 0.04) {
        this.palmSince = f.t; // bewegt → neu zählen
        this.palmAnchor = tip;
      } else if (!this.palmDone && f.t - this.palmSince >= need) {
        this.palmDone = true;
        this.paused = !this.paused;
        if (this.dragging) out.push({ type: 'up' });
        this.dragging = false;
        out.push({ type: 'pause', on: this.paused });
      }
      if (!this.palmDone && this.palmSince !== null) this.holdProgress = clamp((f.t - this.palmSince) / need);
    } else {
      this.palmSince = null;
      this.palmDone = false;
    }
    if (this.paused) {
      this.mode = 'pause';
      return out;
    }

    // 👍 Daumen hoch halten = Bestätigen (Enter) · 👎 Daumen runter halten = Zurück – je Geste nur einmal, bis sie wechselt
    if (f.gesture === 'Thumb_Up' || f.gesture === 'Thumb_Down') {
      if (this.dragging) out.push({ type: 'up' });
      this.dragging = false;
      this.pinchAt = this.pinchCandidate = null;
      this.scrollY = null;
      if (!this.thumb || this.thumb.g !== f.gesture) this.thumb = { g: f.gesture, since: f.t, done: false };
      else if (!this.thumb.done && f.t - this.thumb.since >= THUMB_HOLD_MS) {
        this.thumb.done = true;
        out.push({ type: 'key', key: f.gesture === 'Thumb_Up' ? 'enter' : 'back' });
      }
      this.mode = f.gesture === 'Thumb_Up' ? 'bestätigen' : 'zurück';
      return out;
    }
    this.thumb = null;

    // ✌ Scrollen: Hand hoch = nach oben, runter = nach unten
    if (f.gesture === 'Victory') {
      if (this.dragging) out.push({ type: 'up' });
      this.dragging = false;
      this.pinchAt = this.pinchCandidate = null;
      const y = lm[8].y;
      if (this.scrollY !== null) {
        const dy = (this.scrollY - y) * 2400; // ~120 = eine Mausrad-Raste
        if (Math.abs(dy) >= 20) {
          out.push({ type: 'scroll', dy: Math.round(clamp(dy, -600, 600)) });
          this.scrollY = y;
        }
      } else this.scrollY = y;
      this.mode = 'scrollen';
      return out;
    }
    this.scrollY = null;

    // 🤏 Pinch-Zustand (mit Hysterese, Stabilitätszeit und Sperre)
    const closed = pinch < PINCH_CLOSE;
    const open = pinch > PINCH_OPEN;
    if (this.pinchAt === null) {
      if (closed && f.t >= this.cooldownUntil) {
        this.pinchCandidate ??= f.t;
        if (f.t - this.pinchCandidate >= PINCH_STABLE_MS) {
          this.pinchAt = f.t;
          this.pinchPos = this.last ?? tip;
        }
      } else this.pinchCandidate = null;
    } else if (open) {
      // losgelassen
      if (this.dragging) out.push({ type: 'up' });
      else out.push({ type: 'click' });
      this.dragging = false;
      this.pinchAt = this.pinchCandidate = null;
      this.cooldownUntil = f.t + CLICK_COOLDOWN_MS;
      this.fx.reset();
      this.fy.reset();
    }

    // Zeiger bewegen (geglättet). Während eines kurzen Pinch bleibt er stehen (sonst verrutscht der Klick)
    const sx = this.fx.filter(tip.x, f.t);
    const sy = this.fy.filter(tip.y, f.t);
    const pos = { x: sx, y: sy };
    if (this.pinchAt !== null && !this.dragging) {
      const held = f.t - this.pinchAt;
      if (held >= DRAG_AFTER_MS && this.pinchPos && dist(pos, this.pinchPos) > DRAG_MOVE) {
        this.dragging = true;
        out.push({ type: 'down' });
      } else {
        this.mode = 'klick';
        return out;
      }
    }
    if (!this.last || dist(pos, this.last) > 0.0015) {
      this.last = pos;
      out.push({ type: 'move', x: pos.x, y: pos.y });
    }
    this.mode = this.dragging ? 'ziehen' : 'zeigen';
    return out;
  }
}

// ---------- Schritt b: Zoomen und Drehen mit zwei Händen ----------
/** Beide Hände so lange pinchen, bevor die Zwei-Hand-Geste startet (Schutz vor Versehen) */
export const TWO_HAND_ENGAGE_MS = 300;
/** Totzonen: kleinere Änderungen werden ignoriert (gegen Zittern) */
export const ZOOM_DEADZONE = 0.04; // 4 % Abstandsänderung
export const ROTATE_DEADZONE = 0.05; // ca. 3 Grad

export type TwoHandMode = 'aus' | 'bereit' | 'zoom' | 'drehen';

/** Griffpunkt einer Hand: Mitte zwischen Daumen- und Zeigefingerspitze */
const grip = (lm: Pt[]): Pt => ({ x: (lm[4].x + lm[8].x) / 2, y: (lm[4].y + lm[8].y) / 2 });

export class TwoHandGesture {
  private pinched = [false, false];
  private since: number | null = null;
  private engaged = false;
  private refDist = 0;
  private refAngle = 0;
  private fd = new OneEuro(1.0, 4);
  private fa = new OneEuro(1.0, 4);
  mode: TwoHandMode = 'aus';
  /** 0…1 – wie weit der Start (beide Hände pinchen) schon ist */
  progress = 0;
  /** Gesamtzoom seit Beginn der Geste (nur für die Anzeige) */
  totalZoom = 1;
  /** Griffpunkte der beiden Hände (für die Linie in der Vorschau) */
  grips: [Pt, Pt] | null = null;

  constructor(private mirror = true) {}

  get active() {
    return this.engaged;
  }

  private reset() {
    this.since = null;
    this.engaged = false;
    this.mode = 'aus';
    this.progress = 0;
    this.totalZoom = 1;
    this.grips = null;
    this.fd.reset();
    this.fa.reset();
  }

  /**
   * hands: Handpunkte aller erkannten Hände (0…2). Liefert höchstens EINE view-Aktion pro Bild.
   * Ablauf: beide Hände pinchen → nach 300 ms „aktiv“ → Abstand ändern = Zoom, um die Mitte drehen = Drehen.
   * Öffnet sich eine Hand oder verschwindet sie, endet die Geste sofort.
   */
  update(t: number, hands: Pt[][]): HandAction[] {
    if (hands.length < 2 || hands[0].length < 21 || hands[1].length < 21) {
      this.pinched = [false, false];
      this.reset();
      return [];
    }
    const out: HandAction[] = [];
    for (let i = 0; i < 2; i++) {
      const lm = hands[i];
      const r = dist(lm[4], lm[8]) / Math.max(0.02, dist(lm[0], lm[9]));
      if (!this.pinched[i] && r < PINCH_CLOSE) this.pinched[i] = true;
      else if (this.pinched[i] && r > PINCH_OPEN) this.pinched[i] = false;
    }
    if (!this.pinched[0] || !this.pinched[1]) {
      this.reset();
      return out;
    }
    // Zu Beginn: links → rechts (im Spiegelbild). Danach jede Hand ihrem letzten Griffpunkt zuordnen –
    // so springt die Drehung nicht, wenn sich die Hände beim Drehen überkreuzen oder MediaPipe die Reihenfolge tauscht.
    const g = hands.map(grip).map((p) => ({ x: this.mirror ? 1 - p.x : p.x, y: p.y }));
    let [a, b] = g[0].x <= g[1].x ? [g[0], g[1]] : [g[1], g[0]];
    if (this.grips) {
      const keep = dist(g[0], this.grips[0]) + dist(g[1], this.grips[1]);
      const swap = dist(g[1], this.grips[0]) + dist(g[0], this.grips[1]);
      [a, b] = keep <= swap ? [g[0], g[1]] : [g[1], g[0]];
    }
    this.grips = [a, b];
    const d = this.fd.filter(Math.max(0.01, dist(a, b)), t);
    const ang = this.fa.filter(Math.atan2(b.y - a.y, b.x - a.x), t);
    if (!this.engaged) {
      this.since ??= t;
      this.progress = clamp((t - this.since) / TWO_HAND_ENGAGE_MS);
      this.mode = 'bereit';
      if (t - this.since >= TWO_HAND_ENGAGE_MS) {
        this.engaged = true;
        this.refDist = d;
        this.refAngle = ang;
        this.progress = 1;
        this.mode = 'zoom';
      }
      return out;
    }
    const zoom = d / this.refDist;
    let dAng = ang - this.refAngle;
    if (dAng > Math.PI) dAng -= 2 * Math.PI;
    if (dAng < -Math.PI) dAng += 2 * Math.PI;
    const zoomOn = Math.abs(Math.log(zoom)) > ZOOM_DEADZONE;
    const rotOn = Math.abs(dAng) > ROTATE_DEADZONE;
    if (zoomOn || rotOn) {
      const act: { type: 'view'; zoom?: number; rotate?: number } = { type: 'view' };
      if (zoomOn) {
        act.zoom = clamp(zoom, 0.5, 2);
        this.totalZoom *= act.zoom;
        this.refDist = d;
      }
      if (rotOn) {
        act.rotate = clamp(dAng, -0.6, 0.6);
        this.refAngle = ang;
      }
      // Anzeige: was gerade überwiegt
      this.mode = rotOn && (!zoomOn || Math.abs(dAng) / ROTATE_DEADZONE > Math.abs(Math.log(zoom)) / ZOOM_DEADZONE) ? 'drehen' : 'zoom';
      out.push(act);
    }
    return out;
  }
}

/** Zoom-Faktor → Mausrad-Rasten für „Strg+Mausrad“ in anderen Programmen (1 Raste ≈ 10 %) */
export function zoomToWheelSteps(zoom: number): number {
  if (!Number.isFinite(zoom) || zoom <= 0) return 0;
  return Math.max(-5, Math.min(5, Math.round(Math.log(zoom) / Math.log(1.1))));
}

/** Mitte der Handfläche und Handgröße (für die Arc-Reactor-Anzeige) – Bildkoordinaten 0…1 */
export function palmCenter(lm: Pt[]): { x: number; y: number; size: number } {
  const ids = [0, 5, 9, 13, 17];
  const x = ids.reduce((a, i) => a + lm[i].x, 0) / ids.length;
  const y = ids.reduce((a, i) => a + lm[i].y, 0) / ids.length;
  return { x, y, size: Math.max(0.02, dist(lm[0], lm[9])) };
}

/** Ausgestreckte Finger einer Hand zählen (0…5) – unabhängig davon, wie die Hand gedreht ist.
 *  Finger: Spitze deutlich weiter vom Handgelenk entfernt als das Mittelgelenk.
 *  Daumen: Spitze weiter weg von der Handmitte (Mittelfinger-Ansatz) als sein Endgelenk und nicht am Zeigefinger-Ansatz.
 *  (Bezug Handmitte statt Handgelenk: ein seitlich abgespreizter Daumen wurde sonst nicht gezählt.) */
export function countFingers(lm: Pt[], gesture?: string): number {
  if (!lm || lm.length < 21) return 0;
  // Erkennt MediaPipe selbst eine Faust, gilt immer 0
  if (gesture === 'Closed_Fist') return 0;
  const w = lm[0];
  const size = Math.max(0.02, dist(lm[0], lm[9]));
  let n = 0;
  for (const [tip, pip] of [
    [8, 6],
    [12, 10],
    [16, 14],
    [20, 18]
  ])
    if (dist(lm[tip], w) > dist(lm[pip], w) * 1.12) n++;
  // Daumen: abgespreizt, nicht am Zeigefinger-Ansatz – und NICHT über den eingeklappten Fingern liegend (Faust)
  const overFingers = Math.min(dist(lm[4], lm[6]), dist(lm[4], lm[10])) < 0.3 * size;
  if (!overFingers && dist(lm[4], lm[5]) > 0.35 * size && dist(lm[4], lm[9]) > dist(lm[3], lm[9]) * 1.05) n++;
  return n;
}

/** Steuerhand wählen: die Hand, deren Handgelenk der bisherigen Steuerhand am nächsten ist
 *  (so springt der Zeiger nicht zwischen zwei Händen). Ohne bisherige Hand: die zuerst erkannte. */
export function pickControlHand(hands: Pt[][], prevWrist: Pt | null): number {
  if (!hands.length) return -1;
  if (!prevWrist) return 0;
  let best = 0;
  let bestD = Infinity;
  hands.forEach((h, i) => {
    const d = dist(h[0], prevWrist);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

/** Schild für die Vorschau: „L“/„R“ aus der Handangabe von MediaPipe (bezieht sich auf die Hand der Person) */
export function handSide(category: string | undefined): 'L' | 'R' | '?' {
  return category === 'Left' ? 'L' : category === 'Right' ? 'R' : '?';
}

/** Fingerzähler-Text, z. B. „L 5 · R 2“ (links zuerst) */
export function fingerCountText(hands: { side: 'L' | 'R' | '?'; fingers: number }[]): string {
  const order = { L: 0, R: 1, '?': 2 };
  return [...hands]
    .sort((a, b) => order[a.side] - order[b.side])
    .map((h) => `${h.side} ${h.fingers}`)
    .join(' · ');
}

/** Pinch-Nähe für die Anzeige: 0 = Finger offen (≥ PINCH_OPEN) … 1 = geschlossen (≤ PINCH_CLOSE) */
export function pinchCloseness(ratio: number | null): number {
  if (ratio === null) return 0;
  return clamp((PINCH_OPEN - ratio) / (PINCH_OPEN - PINCH_CLOSE));
}

/** Zustand für Rahmenfarbe und Zustandswort der Vorschau */
export function previewState(mode: HandMode, seen: boolean, paused: boolean): { word: string; color: string } {
  if (!seen) return { word: paused ? 'PAUSE · KEINE HAND' : 'KEINE HAND', color: '#7d8fa3' };
  if (paused || mode === 'pause') return { word: 'PAUSE', color: '#ff5a5a' };
  switch (mode) {
    case 'klick':
      return { word: 'KLICK', color: '#f5c451' };
    case 'ziehen':
      return { word: 'ZIEHEN', color: '#f5c451' };
    case 'scrollen':
      return { word: 'SCROLLEN', color: '#3dffb0' };
    case 'bestätigen':
      return { word: 'BESTÄTIGEN', color: '#c08bff' };
    case 'zurück':
      return { word: 'ZURÜCK', color: '#c08bff' };
    default:
      return { word: 'ZIELEN', color: '#50dcff' };
  }
}

/** Kurze Sprachrückmeldung beim Ein-/Ausschalten per Geste */
export function handVoiceText(on: boolean, lang: string): string {
  const l = lang.slice(0, 2).toLowerCase();
  if (l === 'en') return on ? 'Hand control active.' : 'Hand control paused.';
  if (l === 'ru') return on ? 'Управление жестами включено.' : 'Управление жестами на паузе.';
  return on ? 'Handsteuerung aktiv.' : 'Handsteuerung pausiert.';
}

/** „Handsteuerung an“, „Fingersteuerung aus“, „schalte die Handsteuerung ein“ → true/false, sonst null */
export function parseHandCommand(input: string): boolean | null {
  const t = input.trim().toLowerCase().replace(/[?!.]+$/, '');
  if (!/\b(hand|finger|gesten)[-\s]?(steuerung|maus|bedienung)\b/.test(t)) return null;
  if (/\b(aus|ausschalten|stopp?|beenden|beende|deaktivier\w*|abschalten|schalte?\s+\w+\s+\w*\s*aus)\b/.test(t)) return false;
  if (/\b(an|ein|einschalten|starten?|aktivier\w*|anmachen|los)\b/.test(t)) return true;
  return null;
}

// ---------- 0.86 (FAHRPLAN u, Idee aus samit0714/iron-man-jarvis-hud – nichts geladen, eigener Code): Gesten-Effekte für den Kern ----------
/** Was die Hand im Kern-Modus gerade tut */
export type CoreMode = 'keine Hand' | 'offen' | 'faust' | 'greifen' | 'bereit';
/** offene Hand so lange zeigen → Explosionsansicht */
export const CORE_OPEN_MS = 250;
/** Faust so lange → Kern setzt sich wieder zusammen */
export const CORE_FIST_MS = 200;
/** Hand so lange weg → Kern setzt sich wieder zusammen */
export const CORE_LOST_MS = 1500;
/** zweimal greifen innerhalb dieser Zeit → Ansicht wechseln */
export const CORE_DOUBLE_MS = 600;

const clamp01 = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const r4 = (v: number) => Math.round(v * 10000) / 10000;

/**
 * Kern-Modus: ✋ offene Hand → Kern fliegt in seine Schichten auseinander (je näher die Hand, desto weiter) ·
 * ✊ Faust → wieder zusammen · 🤏 Daumen + Zeigefinger zusammen → Kern greifen und mit der Hand drehen ·
 * zweimal kurz greifen → Ansicht wechseln (Kern ↔ Globus). Steuert nichts außerhalb von Jarvis.
 */
export class CoreGestures {
  mode: CoreMode = 'keine Hand';
  private grabbing = false;
  private last: { x: number; y: number } | null = null;
  private lastGrabAt = -1e9;
  private lostSince: number | null = null;
  private openSince: number | null = null;
  private fistSince: number | null = null;
  explode = 0;
  constructor(private mirror = true) {}

  private setExplode(v: number, out: HandAction[]) {
    if (Math.abs(v - this.explode) < 0.05 && !(v === 0 && this.explode !== 0)) return;
    this.explode = v;
    out.push({ type: 'core', explode: Math.round(v * 100) / 100 });
  }

  update(f: HandFrame): HandAction[] {
    const out: HandAction[] = [];
    const lm = f.landmarks;
    if (!lm || lm.length < 21) {
      if (this.grabbing) out.push({ type: 'core', grab: false });
      this.grabbing = false;
      this.last = null;
      this.openSince = this.fistSince = null;
      this.lostSince ??= f.t;
      if (f.t - this.lostSince >= CORE_LOST_MS && this.explode > 0) this.setExplode(0, out);
      this.mode = 'keine Hand';
      return out;
    }
    this.lostSince = null;
    const size = Math.max(0.02, dist(lm[0], lm[9]));
    const pinch = dist(lm[4], lm[8]) / size;
    const c = palmCenter(lm);
    if (!this.grabbing && pinch < PINCH_CLOSE) {
      this.grabbing = true;
      this.last = { x: c.x, y: c.y };
      out.push({ type: 'core', grab: true });
      if (f.t - this.lastGrabAt <= CORE_DOUBLE_MS) {
        out.push({ type: 'core', cycle: true });
        this.lastGrabAt = -1e9;
      } else this.lastGrabAt = f.t;
    } else if (this.grabbing && pinch > PINCH_OPEN) {
      this.grabbing = false;
      this.last = null;
      out.push({ type: 'core', grab: false });
    }
    if (this.grabbing && this.last) {
      const dx = (c.x - this.last.x) * (this.mirror ? -1 : 1);
      const dy = c.y - this.last.y;
      if (Math.abs(dx) + Math.abs(dy) > 0.002) {
        out.push({ type: 'core', dx: r4(dx), dy: r4(dy) });
        this.last = { x: c.x, y: c.y };
      }
      this.openSince = this.fistSince = null;
      this.mode = 'greifen';
      return out;
    }
    const fingers = countFingers(lm, f.gesture);
    if (f.gesture === 'Open_Palm' || fingers >= 5) {
      this.fistSince = null;
      this.openSince ??= f.t;
      // Hand näher an der Kamera (größer) → weiter auseinander
      if (f.t - this.openSince >= CORE_OPEN_MS) this.setExplode(Math.round(clamp01((size - 0.1) / 0.15, 0.4, 1) * 20) / 20, out);
      this.mode = 'offen';
    } else if (f.gesture === 'Closed_Fist' || fingers === 0) {
      this.openSince = null;
      this.fistSince ??= f.t;
      if (f.t - this.fistSince >= CORE_FIST_MS && this.explode > 0) this.setExplode(0, out);
      this.mode = 'faust';
    } else {
      this.openSince = this.fistSince = null;
      this.mode = 'bereit';
    }
    return out;
  }
}

/** Werte aus dem Handfenster prüfen und begrenzen (Hauptprozess) – null, wenn nichts Gültiges dabei ist */
export function cleanCoreAction(a: unknown): { explode?: number; grab?: boolean; turn?: { dx: number; dy: number }; cycle?: boolean; hands?: { x: number; y: number }[][] } | null {
  if (!a || typeof a !== 'object') return null;
  const r = a as Record<string, unknown>;
  const out: { explode?: number; grab?: boolean; turn?: { dx: number; dy: number }; cycle?: boolean; hands?: { x: number; y: number }[][] } = {};
  // 1.1.0 (Phase 6): echte Hand-Landmarks für Kosmos-Live-Visuals (nur Koordinaten, keine Bilder)
  if (Array.isArray(r.hands)) {
    const hands: { x: number; y: number }[][] = [];
    for (const h of r.hands.slice(0, 2)) {
      if (!Array.isArray(h) || h.length < 21) continue;
      const pts: { x: number; y: number }[] = [];
      let ok = true;
      for (const pt of h.slice(0, 21)) {
        const o = pt as { x?: unknown; y?: unknown };
        if (typeof o?.x !== 'number' || typeof o?.y !== 'number' || !Number.isFinite(o.x) || !Number.isFinite(o.y)) { ok = false; break; }
        pts.push({ x: clamp01(o.x), y: clamp01(o.y) });
      }
      if (ok) hands.push(pts);
    }
    if (hands.length) out.hands = hands;
  }
  if (typeof r.explode === 'number' && Number.isFinite(r.explode)) out.explode = clamp01(r.explode);
  if (typeof r.grab === 'boolean') out.grab = r.grab;
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? clamp01(v, -0.3, 0.3) : 0);
  if (typeof r.dx === 'number' || typeof r.dy === 'number') {
    const t = { dx: n(r.dx), dy: n(r.dy) };
    if (t.dx || t.dy) out.turn = t;
  }
  if (r.cycle === true) out.cycle = true;
  return Object.keys(out).length ? out : null;
}

/** „Kern-Gesten an/aus“ · „Kern-Modus“ · „Explosionsansicht“ · „Spiel mit dem Kern“ → true/false, sonst null */
export function parseCoreGestureCommand(input: string): boolean | null {
  const t = input
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (/^(?:kern-?gesten|kern-?modus|explosionsansicht)\s+(?:aus|beenden|stopp?|ausschalten)$|^(?:beende|stopp?|schalte?)\s+(?:den\s+|die\s+)?(?:kern-?modus|kern-?gesten)(?:\s+aus)?$/.test(t)) return false;
  if (/^(?:(?:kern-?gesten|kern-?modus)(?:\s+(?:an|ein|einschalten|starten))?|explosionsansicht(?:\s+(?:an|zeigen))?|zeig(?:e)?\s+(?:mir\s+)?(?:die\s+)?explosionsansicht|spiel(?:e)?\s+mit\s+dem\s+kern|kern\s+(?:greifen|drehen))$/.test(t)) return true;
  return null;
}
