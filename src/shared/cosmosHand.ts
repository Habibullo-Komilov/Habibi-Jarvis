// 0.96 (Phase 3B): Kosmos per Hand steuern (GestureLab-Konzept, eigene Umsetzung mit der vorhandenen Hand-Engine).
// Reine Logik (testbar): Pinch-Ziehen dreht die Ansicht, Zwei-Hand-Pinch-Abstand zoomt.
// Wirkt nur im Steuer-Modus; Not-Aus-Regeln (offene Hand / Esc / echte Maus) bleiben unverändert.

export interface CosmosView {
  /** Drehung der Planetenbahnen in Bogenmaß */
  yaw: number;
  /** Neigung der Bahnen (-1…1) */
  tilt: number;
  /** Zoom-Faktor (1 = normal) */
  zoom: number;
}

export const COSMOS_VIEW_DEFAULT: CosmosView = { yaw: 0, tilt: 0.35, zoom: 1 };

export const COSMOS_ZOOM_MIN = 0.5;
export const COSMOS_ZOOM_MAX = 2.5;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** Pinch-Ziehen: Handbewegung (Bildanteile) → Drehung/Neigung. Kleine Bewegungen (Zittern) werden ignoriert. */
export function pinchDragDelta(dx: number, dy: number): { dYaw: number; dTilt: number } {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { dYaw: 0, dTilt: 0 };
  if (Math.abs(dx) < 0.002 && Math.abs(dy) < 0.002) return { dYaw: 0, dTilt: 0 };
  return { dYaw: clamp(dx * 3.2, -0.35, 0.35), dTilt: clamp(dy * 1.6, -0.2, 0.2) };
}

/** Zwei-Hand-Abstand → Zoom-Faktor relativ zum Startabstand (mit Totzone gegen Zittern) */
export function twoHandZoomFactor(distNow: number, distStart: number): number {
  if (!(distNow > 0) || !(distStart > 0)) return 1;
  const f = distNow / distStart;
  if (Math.abs(Math.log(f)) < 0.04) return 1;
  return clamp(f, 0.6, 1.7);
}

/** Abstand zweier Griffpunkte (Bildanteile 0…1) */
export function gripDistance(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/** Ansicht fortschreiben: Drehung aus Pinch-Ziehen, Zoom aus Zwei-Hand-Faktor, Drehung aus Zwei-Hand-Winkel */
export function applyCosmosView(view: CosmosView, change: { dragDx?: number; dragDy?: number; zoomFactor?: number; rotateRad?: number }): CosmosView {
  let { yaw, tilt, zoom } = view;
  if (change.dragDx !== undefined || change.dragDy !== undefined) {
    const d = pinchDragDelta(change.dragDx ?? 0, change.dragDy ?? 0);
    yaw += d.dYaw;
    tilt = clamp(tilt + d.dTilt, -0.9, 0.9);
  }
  if (change.rotateRad !== undefined && Number.isFinite(change.rotateRad)) yaw += clamp(change.rotateRad, -0.6, 0.6);
  if (change.zoomFactor !== undefined && Number.isFinite(change.zoomFactor) && change.zoomFactor > 0) {
    zoom = clamp(zoom * clamp(change.zoomFactor, 0.6, 1.7), COSMOS_ZOOM_MIN, COSMOS_ZOOM_MAX);
  }
  // Drehung auf -π…π halten
  yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
  return { yaw, tilt, zoom };
}

/** Sichtbarer Hinweis im Kosmos (nur im Steuer-Modus) */
export function cosmosHandHint(active: boolean): string {
  return active ? 'Kosmos-Steuerung aktiv: Pinch-Ziehen dreht · Zwei Hände zoomen · Offene Hand stoppt' : '';
}

// ---------- 0.99 (Phase 4): Zwei-Hand-Geste als reine Funktion ----------
export interface GripPoint {
  x: number;
  y: number;
}

export interface TwoHandResult {
  /** Zoom-Faktor relativ zum Start (> 1 = Hände weiter auseinander = größer) */
  zoomFactor: number;
  /** Drehung in Bogenmaß relativ zum Start (positiv = im Uhrzeigersinn) */
  rotateRad: number;
  /** Aktueller Abstand der Griffpunkte (Bildanteile) */
  distance: number;
  /** Aktueller Winkel der Verbindungslinie (Bogenmaß) */
  angle: number;
  /** Mittelpunkt der beiden Hände */
  midpoint: GripPoint;
}

/** Winkel auf -π…π bringen */
export function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

/**
 * Zwei-Hand-Geste: Abstand → Zoom-Faktor, Winkel → Drehung (relativ zu den Startpunkten).
 * Mit Totzonen gegen Zittern (Zoom 4 %, Drehung ca. 3 Grad). Ungültige Eingaben → neutrales Ergebnis.
 */
export function twoHandGesture(now1: GripPoint, now2: GripPoint, start1: GripPoint, start2: GripPoint): TwoHandResult {
  const neutral: TwoHandResult = { zoomFactor: 1, rotateRad: 0, distance: 0, angle: 0, midpoint: { x: 0.5, y: 0.5 } };
  const pts = [now1, now2, start1, start2];
  if (pts.some((p) => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y))) return neutral;
  const distNow = gripDistance(now1, now2);
  const distStart = gripDistance(start1, start2);
  const angleNow = Math.atan2(now2.y - now1.y, now2.x - now1.x);
  const angleStart = Math.atan2(start2.y - start1.y, start2.x - start1.x);
  const midpoint = { x: (now1.x + now2.x) / 2, y: (now1.y + now2.y) / 2 };
  if (!(distStart > 0.005) || !(distNow > 0)) return { ...neutral, distance: distNow, angle: angleNow, midpoint };
  const rawZoom = distNow / distStart;
  const zoomFactor = Math.abs(Math.log(rawZoom)) < 0.04 ? 1 : clamp(rawZoom, 0.5, 2);
  const dAng = wrapAngle(angleNow - angleStart);
  const rotateRad = Math.abs(dAng) < 0.05 ? 0 : clamp(dAng, -0.6, 0.6);
  return { zoomFactor, rotateRad, distance: distNow, angle: angleNow, midpoint };
}
