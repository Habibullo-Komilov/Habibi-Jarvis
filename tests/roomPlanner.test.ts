import { describe, expect, it } from 'vitest';
import {
  defaultFurniture,
  footprint,
  photoReferenceNote,
  placeFurniture,
  roomSummary,
  rotateFurniture,
  topViewLayout,
  type FurnitureItem,
  type Room,
} from '../src/shared/roomPlanner';

const ROOM: Room = { widthM: 4, depthM: 3, heightM: 2.5 };

const bett: FurnitureItem = { id: 'bett', name: 'Bett', w: 1.4, d: 2.0, h: 0.55, x: 0, y: 0, rotationDeg: 0 };
const tisch: FurnitureItem = { id: 'tisch', name: 'Schreibtisch', w: 1.4, d: 0.7, h: 0.75, x: 2, y: 0, rotationDeg: 0 };

describe('placeFurniture – Kollisionserkennung', () => {
  it('freie Position wird angenommen', () => {
    const r = placeFurniture(ROOM, tisch, 2.5, 2.0, [bett]);
    expect(r.ok).toBe(true);
    expect(r.item.x).toBe(2.5);
    expect(r.item.y).toBe(2.0);
  });

  it('Überlappung wird ehrlich abgelehnt, alte Position bleibt', () => {
    const r = placeFurniture(ROOM, tisch, 0.5, 0.5, [bett]);
    expect(r.ok).toBe(false);
    expect(r.collidesWith).toEqual(['bett']);
    expect(r.message).toContain('überlappen');
    expect(r.item.x).toBe(2); // unverändert
  });

  it('Raumgrenze: Möbel darf nicht herausragen', () => {
    const r = placeFurniture(ROOM, tisch, 3.0, 0, []); // 3.0 + 1.4 > 4
    expect(r.ok).toBe(false);
    expect(r.message).toContain('Raumgrenze');
    expect(placeFurniture(ROOM, tisch, -0.5, 0, []).ok).toBe(false);
  });

  it('Kante an Kante ist keine Kollision', () => {
    const r = placeFurniture(ROOM, tisch, 1.4, 0, [bett]); // Bett endet bei x=1.4
    expect(r.ok).toBe(true);
  });
});

describe('rotateFurniture + footprint', () => {
  it('90° tauscht Breite und Tiefe', () => {
    expect(footprint({ ...bett, rotationDeg: 90 })).toEqual({ w: 2.0, d: 1.4 });
    expect(footprint({ ...bett, rotationDeg: 180 })).toEqual({ w: 1.4, d: 2.0 });
  });

  it('Drehen an freier Stelle geht, an enger Stelle ehrlich nicht', () => {
    const ok = rotateFurniture(ROOM, bett, []);
    expect(ok.ok).toBe(true);
    expect(ok.item.rotationDeg).toBe(90);
    // Bett gedreht braucht 2.0 m Breite – an x=2.5 ragt es über die Grenze (2.5+2.0 > 4)
    const tight = rotateFurniture(ROOM, { ...bett, x: 2.5 }, []);
    expect(tight.ok).toBe(false);
    expect(tight.message).toContain('Drehen geht hier nicht');
  });
});

describe('topViewLayout – Top-View-Koordinaten', () => {
  it('liefert Rechtecke mit Mittelpunkt und Flächen', () => {
    const layout = topViewLayout(ROOM, [bett, tisch]);
    expect(layout.areaM2).toBe(12);
    expect(layout.usedM2).toBe(3.78); // 1.4*2.0 + 1.4*0.7
    expect(layout.freePercent).toBe(69); // (12-3.78)/12 = 68.5 → 69
    const b = layout.rects[0];
    expect(b).toMatchObject({ x: 0, y: 0, w: 1.4, d: 2.0, cx: 0.7, cy: 1.0 });
    const t = layout.rects[1];
    expect(t.cx).toBe(2.7);
    expect(t.cy).toBe(0.35);
  });

  it('Rotation erscheint korrekt im Rechteck', () => {
    const layout = topViewLayout(ROOM, [{ ...bett, rotationDeg: 90 }]);
    expect(layout.rects[0].w).toBe(2.0);
    expect(layout.rects[0].d).toBe(1.4);
  });
});

describe('roomSummary + Standard-Möbel + Foto-Hinweis', () => {
  it('leerer Raum lädt ehrlich zum Einrichten ein', () => {
    expect(roomSummary(ROOM, [])).toContain('noch leer');
  });

  it('mit Möbeln: Fläche + ehrlicher Nachmess-Hinweis', () => {
    const s = roomSummary(ROOM, [bett]);
    expect(s).toContain('12 m²');
    expect(s).toContain('nachmessen');
  });

  it('defaultFurniture: Bett, Schreibtisch, Schrank, Stuhl, Regal mit realistischen Maßen', () => {
    const items = defaultFurniture();
    expect(items.map((i) => i.name)).toEqual(['Bett', 'Schreibtisch', 'Schrank', 'Stuhl', 'Regal']);
    const b = items[0];
    expect(b.d).toBe(2.0); // Bettlänge
    expect(items.find((i) => i.id === 'schrank')!.h).toBe(2.0);
  });

  it('photoReferenceNote: Foto ist nur Referenz, keine Vermessung', () => {
    const note = photoReferenceNote();
    expect(note).toContain('Hintergrund-Referenz');
    expect(note).toContain('vermisst den Raum nicht');
  });
});
