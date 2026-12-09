// Gleichmäßige Bildrate auf beliebigen Bildschirmen (0.30.2).
// Problem vorher: „nächstes Bild nach X ms“ landet immer am nächsten Bildschirm-Takt. Bei 144 Hz (6,94 ms)
// ergibt das 72 statt 60 bzw. 36 statt 30 Bilder/s.
// Lösung: Soll-Zeitpunkte werden fest aufsummiert (0, 16,67, 33,33 … ms) und jeweils am Bildschirm-Takt
// gezeichnet, der dem Soll-Zeitpunkt am nächsten liegt. Bei 144 Hz wechseln sich dann 2 und 3 Takte ab
// → im Mittel genau 60 (bzw. 4 und 5 Takte → 30).

export class FramePacer {
  /** gemessene Dauer eines Bildschirm-Takts in ms (0 = noch nicht gemessen) */
  refMs = 0;
  private gaps: number[] = [];
  private lastRaf = 0;
  private next = 0;
  private interval = 0;

  /**
   * Bei jedem Bildschirm-Takt (requestAnimationFrame) aufrufen.
   * @returns true = jetzt zeichnen, false = diesen Takt auslassen
   */
  tick(now: number, intervalMs: number): boolean {
    if (!this.refMs) {
      // Zuerst den Bildschirm-Takt messen (30 Takte, Median) – solange wird jeder Takt gezeichnet
      if (this.lastRaf) this.gaps.push(now - this.lastRaf);
      this.lastRaf = now;
      if (this.gaps.length >= 30) this.refMs = Math.max(4, [...this.gaps].sort((a, b) => a - b)[15]);
      return true;
    }
    // Ziel-Bildrate geändert (z. B. Ruhe ↔ Aktiv) oder erster Aufruf → Raster neu beginnen
    if (intervalMs !== this.interval || !this.next) {
      this.interval = intervalMs;
      this.next = now;
    }
    // Bildschirm schneller als gewünscht? → nur zeichnen, wenn dieser Takt dem Soll-Zeitpunkt am nächsten ist
    if (now < this.next - this.refMs / 2) return false;
    this.next += this.interval;
    // weit zurückgefallen (Fenster war versteckt, Rechner beschäftigt) → nicht nachholen, neu beginnen
    if (this.next < now) this.next = now + this.interval;
    return true;
  }

  /**
   * Wie lange bis zur nächsten Anmeldung beim Grafiksystem warten?
   * -1 = sofort beim nächsten Bildschirm-Takt anmelden.
   * Sonst ms für setTimeout – so meldet sich die Seite nicht bei jedem 144-Hz-Takt (das kostet Rechenzeit).
   */
  delay(now: number): number {
    if (!this.refMs || !this.next || this.interval <= this.refMs * 1.5) return -1;
    const d = this.next - this.refMs / 2 - 2 - now;
    return d > 0 ? d : -1;
  }

  /** Nächsten Aufruf planen (Zeitgeber + requestAnimationFrame). Gibt den Zeitgeber zurück (zum Abbrechen). */
  schedule(now: number, cb: FrameRequestCallback, set: (raf: number) => void): ReturnType<typeof setTimeout> | null {
    const d = this.delay(now);
    if (d < 0) {
      set(requestAnimationFrame(cb));
      return null;
    }
    return setTimeout(() => set(requestAnimationFrame(cb)), d);
  }
}
