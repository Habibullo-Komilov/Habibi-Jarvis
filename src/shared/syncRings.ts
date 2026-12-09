/**
 * Sync-Ringe (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Mathematik: konzentrische Ringe, die mit der Lautstärke (0..1)
 * wachsen und pulsieren – z. B. synchron zu Jarvis' Stimme oder Musik.
 * Keine DOM-Importe – der Renderer zeichnet die Ringe.
 * Bei Lautstärke 0 bleiben die Ringe klein und fast unsichtbar (ehrlich:
 * Stille sieht man kaum).
 */

/** Ein Ring: Radius (normiert, ca. 0..1) und Transparenz (0..1). */
export interface SyncRing {
  radius: number;
  alpha: number;
}

/** Begrenzt einen Wert auf [min, max]. */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/**
 * Radien und Transparenz von `rings` konzentrischen Ringen.
 * `level` = Lautstärke 0..1, `t` = Zeit in Sekunden.
 * Äußere Ringe sind größer und blasser; alle pulsieren leicht mit t.
 * Bei level 0: minimale Radien und sehr schwache Transparenz.
 */
export function ringPulse(level: number, t: number, rings: number): SyncRing[] {
  const lvl = clamp(level, 0, 1);
  const n = Math.floor(rings);
  if (n <= 0) return [];
  const result: SyncRing[] = [];
  for (let i = 0; i < n; i++) {
    const base = 0.14 + i * 0.17;
    const growth = 0.45 + 0.55 * lvl; // level 0 → 45 % Größe, level 1 → 100 %
    const pulse = 1 + 0.05 * Math.sin(t * 2.4 - i * 0.7) * (0.3 + 0.7 * lvl);
    const radius = Math.max(0.02, base * growth * pulse);
    const fade = 1 - i / (n + 1);
    const shimmer = 0.75 + 0.25 * Math.sin(t * 3.1 - i * 0.9);
    const alpha = clamp((0.08 + 0.92 * lvl) * fade * shimmer, 0, 1);
    result.push({ radius, alpha });
  }
  return result;
}

/**
 * Glättet einen Pegel: bewegt `prev` um den Anteil `factor` (0..1)
 * in Richtung `next`. Ergebnis bleibt in [0, 1].
 * factor 0 → unverändert, factor 1 → sofort `next`.
 */
export function smoothLevel(prev: number, next: number, factor: number): number {
  const f = clamp(factor, 0, 1);
  return clamp(prev + (next - prev) * f, 0, 1);
}
