// 0.99 (Phase 4): Doppelklatschen-Erkennung als reine Logik (testbar, ohne Mikrofon).
// Läuft vollständig lokal: Es wird NUR die Lautstärke gemessen – nichts aufgenommen, gespeichert oder gesendet.
// (Bis 0.98 stand dieselbe Logik in src/renderer/lib/clap.ts – Verhalten unverändert, nur hierher gezogen.)

/**
 * Erkennt Doppelklatschen aus einer Folge von Lautstärke-Spitzen (0…1), etwa alle 15 ms.
 * Ein Klatscher = sehr steiler Anstieg weit über das Grundrauschen + schnelles Abklingen (< ~150 ms).
 * Sprache, Musik oder anhaltender Lärm klingen nicht so schnell ab und lösen nichts aus.
 */
export class ClapDetector {
  private floor = 0.02; // gleitendes Grundrauschen
  private prev = 0;
  private cand: { t: number; peak: number } | null = null; // möglicher Klatscher, wartet auf Abklingen
  private lastClap = -Infinity;
  private lastPeak = 0;
  /** Zeitpunkte der letzten Klatscher – mehr als zwei kurz hintereinander = Rhythmus/Musik */
  private clapTimes: number[] = [];
  private cooldownUntil = -Infinity;
  /** Zeitpunkt, seit dem es ruhig ist (Stufe 1: Klatschen nur aus der Ruhe heraus, nicht mitten in Musik/Gespräch) */
  private quietSince = 0;
  /** Doppelklatschen erkannt – ausgelöst wird erst, wenn es danach kurz ruhig bleibt (Musik/Rhythmus läuft weiter) */
  private pendingFire: { at: number; from: number } | null = null;

  constructor(private sensitivity = 0.5) {}

  setSensitivity(s: number) {
    this.sensitivity = Math.max(0, Math.min(1, s));
  }

  /** Mindest-Lautstärke und Abstand zum Grundrauschen hängen von der Empfindlichkeit ab. */
  private get minLevel() {
    return 0.45 - 0.3 * this.sensitivity; // 0.45 (unempfindlich) … 0.15 (sehr empfindlich)
  }
  private get ratio() {
    return 9 - 5 * this.sensitivity; // 9× … 4× über dem Grundrauschen
  }

  /** Nächster Messwert. Gibt true zurück, wenn gerade ein Doppelklatschen erkannt wurde. */
  /** Was als „ruhig“ gilt: knapp über dem Grundrauschen */
  private get quietLevel() {
    return Math.max(0.05, this.floor * 2.5);
  }

  feed(level: number, t: number): boolean {
    let fired = false;
    const loud = level > this.quietLevel;
    if (this.pendingFire !== null) {
      if (loud && t >= this.pendingFire.from) {
        // nach dem zweiten Klatscher geht es laut weiter → Musik, Klopfen, Gespräch: nicht aufwecken
        this.pendingFire = null;
        this.lastClap = -Infinity;
      } else if (t >= this.pendingFire.at) {
        this.pendingFire = null;
        this.cooldownUntil = t + 2500; // nicht mehrfach auslösen
        fired = true;
      }
    } else if (this.cand) {
      const age = t - this.cand.t;
      if (level > this.cand.peak) this.cand.peak = level;
      if (level < this.cand.peak * 0.3 && age <= 160) {
        // schnell abgeklungen → echter Klatscher
        this.onClap(this.cand.t, this.cand.peak);
        this.cand = null;
        this.quietSince = t;
      } else if (age > 160) {
        this.cand = null; // zu lang → Sprache/Musik/Lärm
        this.lastClap = -Infinity;
      }
    } else if (
      t >= this.cooldownUntil &&
      level > this.minLevel &&
      level > this.floor * this.ratio &&
      this.prev < level * 0.45 &&
      // vor dem ersten Klatscher mind. 250 ms Ruhe, vor dem zweiten mind. 60 ms (zwischen den Klatschern kein Lärm)
      t - this.quietSince >= (this.lastClap > -Infinity ? 60 : 250)
    ) {
      this.cand = { t, peak: level };
    } else if (loud) {
      // Lärm, der kein Klatscher ist: Ruhe beginnt neu, ein halbes Doppelklatschen verfällt
      this.quietSince = t + 15;
      if (this.lastClap > -Infinity && t - this.lastClap > 200) this.lastClap = -Infinity; // Nachklang (Hall) bis 200 ms zählt nicht
    }
    if (!this.cand) this.floor = this.floor * 0.97 + Math.min(level, 0.5) * 0.03;
    this.prev = level;
    return fired;
  }

  private onClap(t: number, peak: number) {
    const gap = t - this.lastClap;
    this.clapTimes = [...this.clapTimes.filter((x) => t - x < 3000), t];
    // schon ein weiterer Schlag kurz vor dem ersten Klatscher → Rhythmus, kein Doppelklatschen
    const rhythm = this.clapTimes.some((x) => x < this.lastClap && this.lastClap - x < 1500);
    const similar = this.lastPeak > 0 && peak / this.lastPeak > 0.35 && peak / this.lastPeak < 2.8;
    if (gap >= 150 && gap <= 900 && similar && !rhythm) {
      this.lastClap = -Infinity;
      this.lastPeak = 0;
      this.pendingFire = { at: t + 520, from: t + 160 }; // auslösen, wenn es nach dem Nachklang ruhig bleibt
      return;
    }
    this.lastClap = t;
    this.lastPeak = peak;
  }
}

/** Bequem für Tests/Prüfungen: eine ganze Messreihe durchlaufen, Zeitpunkte der erkannten Doppelklatschen zurückgeben */
export function runClapDetection(samples: { level: number; t: number }[], sensitivity = 0.5): number[] {
  const d = new ClapDetector(sensitivity);
  const hits: number[] = [];
  for (const s of samples) if (d.feed(s.level, s.t)) hits.push(s.t);
  return hits;
}
