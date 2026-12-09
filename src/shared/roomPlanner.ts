/**
 * Raumplaner (Phase 8, v1.3.0) für Habibi Jarvis.
 * Puppenhaus-Ansicht: Raum + Möbel als 2D-Rechtecke (Top-View) und
 * isometrische Kästen. Ehrlich: Ein Foto dient nur als Hintergrund-
 * Referenz – Jarvis vermisst keine Räume aus Fotos.
 * Koordinaten: x = links→rechts (0..widthM), y = vorne→hinten (0..depthM),
 * Ursprung an der Raumecke vorne-links. Maße in Metern.
 */

export interface Room {
  widthM: number;
  depthM: number;
  heightM: number;
}

export interface FurnitureItem {
  id: string;
  name: string;
  /** Breite (x-Richtung bei Rotation 0), Tiefe (y), Höhe – in Metern. */
  w: number;
  d: number;
  h: number;
  /** Position der linken-vorderen Ecke in Metern. */
  x: number;
  y: number;
  rotationDeg: number;
}

/** Effektive Grundfläche (w×d) nach Rotation (90°-Schritte tauschen w/d). */
export function footprint(item: FurnitureItem): { w: number; d: number } {
  const rot = ((item.rotationDeg % 360) + 360) % 360;
  const swapped = rot === 90 || rot === 270;
  return swapped ? { w: item.d, d: item.w } : { w: item.w, d: item.d };
}

export interface PlaceResult {
  ok: boolean;
  item: FurnitureItem;
  /** Ehrliche Meldung (Erfolg oder Kollisions-/Grenz-Grund). */
  message: string;
  /** IDs der Möbel, mit denen es kollidiert. */
  collidesWith: string[];
}

function overlaps(a: { x: number; y: number; w: number; d: number }, b: { x: number; y: number; w: number; d: number }): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.d && a.y + a.d > b.y;
}

/**
 * Platziert ein Möbelstück an (x, y) – mit Kollisionserkennung:
 * Raumgrenzen und Überlappung mit anderen Möbeln werden ehrlich
 * gemeldet; bei Kollision bleibt die alte Position bestehen.
 */
export function placeFurniture(room: Room, item: FurnitureItem, x: number, y: number, others: FurnitureItem[] = []): PlaceResult {
  const fp = footprint(item);
  const candidate = { x, y, w: fp.w, d: fp.d };
  const collidesWith: string[] = [];

  if (x < 0 || y < 0 || x + fp.w > room.widthM || y + fp.d > room.depthM) {
    return {
      ok: false,
      item,
      collidesWith,
      message: `„${item.name}“ passt so nicht in den Raum: Es würde über die Raumgrenze ragen (Raum ${room.widthM} × ${room.depthM} m, Möbel ${fp.w} × ${fp.d} m an Position ${x}/${y}).`,
    };
  }
  for (const other of others) {
    if (other.id === item.id) continue;
    const ofp = footprint(other);
    if (overlaps(candidate, { x: other.x, y: other.y, w: ofp.w, d: ofp.d })) {
      collidesWith.push(other.id);
    }
  }
  if (collidesWith.length > 0) {
    const names = others.filter((o) => collidesWith.includes(o.id)).map((o) => `„${o.name}“`).join(', ');
    return {
      ok: false,
      item,
      collidesWith,
      message: `„${item.name}“ würde mit ${names} überlappen – bitte eine freie Stelle wählen.`,
    };
  }
  return {
    ok: true,
    item: { ...item, x, y },
    collidesWith,
    message: `„${item.name}“ steht jetzt an Position ${x} m / ${y} m.`,
  };
}

/** Dreht ein Möbelstück um 90° (Uhrzeigersinn) und prüft die neue Lage ehrlich. */
export function rotateFurniture(room: Room, item: FurnitureItem, others: FurnitureItem[] = []): PlaceResult {
  const rotated: FurnitureItem = { ...item, rotationDeg: ((item.rotationDeg + 90) % 360 + 360) % 360 };
  const result = placeFurniture(room, rotated, item.x, item.y, others);
  if (!result.ok) {
    return {
      ok: false,
      item,
      collidesWith: result.collidesWith,
      message: `Drehen geht hier nicht: ${result.message}`,
    };
  }
  return { ...result, message: `„${item.name}“ gedreht (jetzt ${rotated.rotationDeg}°).` };
}

export interface TopViewRect {
  id: string;
  name: string;
  /** Rechteck in Metern (x, y = linke-vordere Ecke). */
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  rotationDeg: number;
  /** Mittelpunkt für Beschriftung. */
  cx: number;
  cy: number;
}

export interface TopViewLayout {
  room: Room;
  rects: TopViewRect[];
  /** Raumfläche in m². */
  areaM2: number;
  /** Von Möbeln belegte Grundfläche in m². */
  usedM2: number;
  /** Freie Bodenfläche in Prozent. */
  freePercent: number;
}

/** 2D-Rechtecke für die Puppenhaus-Top-View (Draufsicht). */
export function topViewLayout(room: Room, items: FurnitureItem[]): TopViewLayout {
  const rects: TopViewRect[] = (items ?? []).map((item) => {
    const fp = footprint(item);
    return {
      id: item.id,
      name: item.name,
      x: item.x,
      y: item.y,
      w: fp.w,
      d: fp.d,
      h: item.h,
      rotationDeg: item.rotationDeg,
      cx: item.x + fp.w / 2,
      cy: item.y + fp.d / 2,
    };
  });
  const areaM2 = Math.round(room.widthM * room.depthM * 100) / 100;
  const usedM2 = Math.round(rects.reduce((sum, r) => sum + r.w * r.d, 0) * 100) / 100;
  const freePercent = areaM2 > 0 ? Math.max(0, Math.round(((areaM2 - usedM2) / areaM2) * 100)) : 0;
  return { room, rects, areaM2, usedM2, freePercent };
}

/** Deutscher Zusammenfassungs-Satz zum Raum. */
export function roomSummary(room: Room, items: FurnitureItem[]): string {
  const layout = topViewLayout(room, items);
  if ((items ?? []).length === 0) {
    return `Der Raum ist ${room.widthM} × ${room.depthM} m groß (${layout.areaM2} m², Höhe ${room.heightM} m) und noch leer. Wähle unten ein Möbelstück und stelle es mit den Pfeiltasten oder Buttons hin.`;
  }
  return `Raum ${room.widthM} × ${room.depthM} m (${layout.areaM2} m², Höhe ${room.heightM} m) mit ${items.length} Möbelstücken: ${layout.usedM2} m² sind belegt, ${layout.freePercent} % der Bodenfläche bleiben frei. Ehrlich: Das ist eine Planungs-Skizze – bitte vor dem Möbelrücken kurz nachmessen.`;
}

/** Standard-Möbel mit realistischen Maßen (Meter). */
export function defaultFurniture(): FurnitureItem[] {
  return [
    { id: 'bett', name: 'Bett', w: 1.4, d: 2.0, h: 0.55, x: 0, y: 0, rotationDeg: 0 },
    { id: 'schreibtisch', name: 'Schreibtisch', w: 1.4, d: 0.7, h: 0.75, x: 0, y: 0, rotationDeg: 0 },
    { id: 'schrank', name: 'Schrank', w: 1.2, d: 0.6, h: 2.0, x: 0, y: 0, rotationDeg: 0 },
    { id: 'stuhl', name: 'Stuhl', w: 0.5, d: 0.5, h: 0.9, x: 0, y: 0, rotationDeg: 0 },
    { id: 'regal', name: 'Regal', w: 0.8, d: 0.35, h: 1.8, x: 0, y: 0, rotationDeg: 0 },
  ];
}

/** Ehrlicher Hinweis zur Foto-Referenz: keine Vermessung aus Fotos. */
export function photoReferenceNote(): string {
  return 'Ein Foto kann als Hintergrund-Referenz dienen, damit du deinen Raum wiedererkennst – Jarvis vermisst den Raum nicht aus dem Foto. Bitte die echten Maße (Breite, Tiefe, Höhe) selbst eintragen.';
}
