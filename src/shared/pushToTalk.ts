// 0.75: „Drücken zum Sprechen“ – Mikrofon-Knopf gedrückt halten = aufnehmen, loslassen = fertig.
// Ein kurzer Klick bleibt wie bisher (an/aus). Reine Logik (testbar), Zeiten in ms.

/** ab so langem Drücken gilt es als „gedrückt halten“ */
export const HOLD_MS = 350;
/** kürzer gehaltene Aufnahmen sind fast immer ein Versehen → verwerfen */
export const MIN_HOLD_TALK_MS = 600;
/** längste Aufnahme beim Halten */
export const HOLD_MAX_MS = 90_000;

export type PressEvent = 'click' | 'holdStart' | 'holdEnd' | 'holdTooShort' | null;

export class PressTracker {
  private downAt: number | null = null;
  private holding = false;

  constructor(private holdMs = HOLD_MS, private minTalkMs = MIN_HOLD_TALK_MS) {}

  get isHolding() {
    return this.holding;
  }

  get isDown() {
    return this.downAt !== null;
  }

  down(now: number): PressEvent {
    this.downAt = now;
    this.holding = false;
    return null;
  }

  /** regelmäßig (oder per Zeitgeber nach holdMs) fragen: wird es jetzt ein Halten? */
  tick(now: number): PressEvent {
    if (this.downAt === null || this.holding) return null;
    if (now - this.downAt >= this.holdMs) {
      this.holding = true;
      return 'holdStart';
    }
    return null;
  }

  /** Loslassen (auch: Finger/Maus verlässt den Knopf) */
  up(now: number): PressEvent {
    if (this.downAt === null) return null;
    const start = this.downAt;
    // nur ein wirklich begonnenes Halten zählt (sonst läuft ja noch keine Aufnahme) → sonst Klick
    const wasHolding = this.holding;
    this.downAt = null;
    this.holding = false;
    if (!wasHolding) return 'click';
    return now - start - this.holdMs < this.minTalkMs ? 'holdTooShort' : 'holdEnd';
  }

  cancel() {
    this.downAt = null;
    this.holding = false;
  }
}
