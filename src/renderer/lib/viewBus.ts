// Schritt b: Zoomen/Drehen mit zwei Händen → Globus und 3D-Kern hören hier zu (nur innerhalb von Jarvis).
export interface ViewChange {
  /** Faktor: > 1 = näher heran (größer), < 1 = weiter weg */
  zoom?: number;
  /** Drehung in Bogenmaß (positiv = im Uhrzeigersinn) */
  rotate?: number;
  /** 0.86 Kern-Gesten: Explosionsansicht 0 (zusammen) … 1 (weit auseinander) */
  explode?: number;
  /** 0.86: Kern gegriffen (true) / losgelassen (false) */
  grab?: boolean;
  /** 0.86: Handbewegung beim Greifen (Bildanteile, rechts/unten positiv) */
  turn?: { dx: number; dy: number };
  /** 0.86: zweimal gegriffen → Ansicht wechseln */
  cycle?: boolean;
  /** 1.1.0 (Phase 6): Hand-Landmarks (21 Punkte je Hand) für Kosmos-Live-Visuals */
  hands?: { x: number; y: number }[][];
}

type Listener = (v: ViewChange) => void;
const listeners = new Set<Listener>();

export const viewBus = {
  emit(v: ViewChange) {
    for (const l of listeners) l(v);
  },
  on(l: Listener) {
    listeners.add(l);
    return () => {
      listeners.delete(l);
    };
  }
};

/** Kameraabstand nach Zoom: größer zoomen = näher heran, mit Grenzen */
export function zoomedDistance(current: number, zoom: number, min: number, max: number) {
  if (!Number.isFinite(zoom) || zoom <= 0) return current;
  return Math.min(max, Math.max(min, current / zoom));
}
