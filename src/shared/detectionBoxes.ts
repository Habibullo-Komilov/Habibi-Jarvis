/**
 * Erkennungs-Kästen (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Logik über Erkennungen des Kamera-Moduls: filtern, sortieren,
 * überlappende Kästen zusammenführen und ehrliche Unsicherheits-Texte.
 *
 * Strenge Regeln (Alexs Vorgaben):
 * - KEINE Personen-Erkennung, KEINE Gesichts-Erkennung, KEINE
 *   Kennzeichen-Erkennung – nur Gegenstände und Text. Der Typ lässt
 *   diese Arten gar nicht zu, und der Filter entfernt sie zusätzlich
 *   defensiv, falls ein fremdes Modul sie doch liefert.
 * - Erkennungen entstehen nur bei ausdrücklich eingeschalteter Kamera;
 *   diese Logik speichert nichts.
 */

/** Erlaubte Erkennungs-Arten: nur Gegenstände und Text. */
export type DetectionKind = 'object' | 'text';

/** Ein Begrenzungs-Kasten, normiert auf 0..1 (x/y = linke obere Ecke). */
export interface DetectionBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Eine Erkennung: Beschriftung, Art, Sicherheit (0..1) und Kasten. */
export interface Detection {
  label: string;
  kind: DetectionKind;
  confidence: number;
  box: DetectionBox;
}

/** Arten, die kategorisch entfernt werden (defensiv, falls geliefert). */
const FORBIDDEN_KINDS: ReadonlySet<string> = new Set([
  'person',
  'face',
  'plate',
  'kennzeichen',
  'gesicht',
  'license_plate',
  'licenseplate',
]);

/** Beschriftungs-Stichworte, die ebenfalls kategorisch entfernt werden. */
const FORBIDDEN_LABEL_WORDS: readonly string[] = [
  'person',
  'gesicht',
  'kennzeichen',
  'face',
  'plate',
];

/** Prüft defensiv, ob eine Erkennung verboten ist (Person/Gesicht/Kennzeichen). */
function isForbidden(d: Detection): boolean {
  const kind = String(d.kind).toLowerCase();
  if (FORBIDDEN_KINDS.has(kind)) return true;
  const label = d.label.toLowerCase();
  return FORBIDDEN_LABEL_WORDS.some((word) => label.includes(word));
}

/** Schnittmenge über Vereinigung zweier Kästen (IoU), 0..1. */
export function boxIou(a: DetectionBox, b: DetectionBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const intersection = interW * interH;
  const union = a.w * a.h + b.w * b.h - intersection;
  if (union <= 0) return 0;
  return intersection / union;
}

/** IoU-Schwelle, ab der zwei Kästen als Duplikat gelten. */
export const DEDUPE_IOU_THRESHOLD = 0.5;

/**
 * Filtert Erkennungen:
 * 1. Personen-/Gesichts-/Kennzeichen-Erkennungen werden kategorisch entfernt.
 * 2. Alles unter `minConfidence` fällt weg.
 * 3. Sortierung nach Sicherheit (höchste zuerst).
 * 4. Stark überlappende Kästen (IoU > 0,5) werden dedupliziert –
 *    der sicherste bleibt.
 * Reine Funktion – die Eingabe wird nicht verändert.
 */
export function filterDetections(
  detections: Detection[],
  minConfidence = 0.5,
): Detection[] {
  const min = Math.min(1, Math.max(0, minConfidence));
  const allowed = detections.filter(
    (d) => !isForbidden(d) && d.confidence >= min,
  );
  const sorted = [...allowed].sort((a, b) => b.confidence - a.confidence);
  const kept: Detection[] = [];
  for (const candidate of sorted) {
    const overlaps = kept.some(
      (k) => boxIou(k.box, candidate.box) > DEDUPE_IOU_THRESHOLD,
    );
    if (!overlaps) kept.push(candidate);
  }
  return kept;
}

/**
 * Ehrlicher deutscher Text zur Sicherheit einer Erkennung:
 * ab 0,85 „sicher", ab 0,6 „wahrscheinlich", darunter „unsicher".
 */
export function uncertaintyLabel(confidence: number): string {
  const c = Math.min(1, Math.max(0, confidence));
  if (c >= 0.85) return 'sicher';
  if (c >= 0.6) return 'wahrscheinlich';
  return 'unsicher';
}

/**
 * Rechnet einen normierten Kasten (0..1) in Canvas-Pixel um.
 * `w`/`h` sind Breite und Höhe der Zeichenfläche in Pixeln.
 */
export function boxToCanvas(
  box: DetectionBox,
  w: number,
  h: number,
): { x: number; y: number; w: number; h: number } {
  return { x: box.x * w, y: box.y * h, w: box.w * w, h: box.h * h };
}
