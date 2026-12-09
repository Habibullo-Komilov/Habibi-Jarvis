// 0.40: Karte im Jarvis-Fenster (OpenStreetMap über Leaflet).
// Bleibt in der Ecke stehen, bis man sie schließt. Ziehen/Zoomen mit Maus, Mausrad und Handsteuerung
// (eine Hand führt den Mauszeiger, Zusammendrücken = Klick/Ziehen; zwei Hände auseinander = Zoom über viewBus).
// Standort: zuerst Windows-Standort (falls freigegeben), sonst Heimadresse, sonst Wetter-Ort.
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { distanceM, distanceText, OSM_ATTRIBUTION, OSM_TILE_URL, type GeoPoint } from '../../shared/geo';
import { mapsRouteUrl, type TravelMode } from '../../shared/travel';
import { viewBus } from '../lib/viewBus';

export interface MapTarget {
  query: string;
  mode: TravelMode;
}

interface Props {
  target: MapTarget | null;
  big: boolean;
  homeAddress: string;
  fallback: { lat: number; lon: number; name: string } | null;
  onToggleBig: () => void;
  onClose: () => void;
}

type Here = GeoPoint & { source: 'Standort' | 'Heimadresse' | 'Wetter-Ort' };

async function getPosition(): Promise<{ lat: number; lon: number } | null> {
  const win = await window.jarvis.travelWhereAmI().catch(() => null);
  if (win) return { lat: win.lat, lon: win.lon };
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        window.jarvis.uiLog(`Karte: Windows-Standort ok (Genauigkeit ${Math.round(p.coords.accuracy)} m)`);
        resolve({ lat: p.coords.latitude, lon: p.coords.longitude });
      },
      (e) => {
        window.jarvis.uiLog(`Karte: Windows-Standort nicht verfügbar (Code ${e.code})`);
        resolve(null);
      },
      { timeout: 8000, maximumAge: 5 * 60_000, enableHighAccuracy: false }
    );
  });
}

export function MapPanel({ target, big, homeAddress, fallback, onToggleBig, onClose }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const [here, setHere] = useState<Here | null>(null);
  const [dest, setDest] = useState<GeoPoint | null>(null);
  const [status, setStatus] = useState('Karte wird geladen …');
  const [hereDone, setHereDone] = useState(false);

  // Karte einmal anlegen
  useEffect(() => {
    if (!box.current) return;
    const m = L.map(box.current, { zoomSnap: 0.25, zoomControl: true, attributionControl: true }).setView([51.2, 10.4], 6);
    L.tileLayer(OSM_TILE_URL, { maxZoom: 19, attribution: OSM_ATTRIBUTION }).addTo(m);
    m.attributionControl.setPrefix(false);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    // Zwei-Hand-Zoom (gleicher Kanal wie Globus/Kern)
    const off = viewBus.on((v) => {
      if (v.zoom && Number.isFinite(v.zoom) && v.zoom > 0) m.setZoom(m.getZoom() + Math.log2(v.zoom) * 1.5);
    });
    return () => {
      off();
      m.remove();
      map.current = null;
    };
  }, []);

  // Größe geändert → Leaflet neu messen lassen
  useEffect(() => {
    const id = setTimeout(() => map.current?.invalidateSize(), 220);
    return () => clearTimeout(id);
  }, [big]);

  // eigener Standort
  useEffect(() => {
    let stop = false;
    void (async () => {
      const pos = await getPosition();
      if (stop) return;
      if (pos) return setHere({ ...pos, name: 'Mein Standort', source: 'Standort' });
      if (homeAddress) {
        const p = await window.jarvis.travelGeocode(homeAddress).catch(() => null);
        if (stop) return;
        if (p) return setHere({ ...p, name: 'Zu Hause', source: 'Heimadresse' });
      }
      if (fallback) setHere({ ...fallback, source: 'Wetter-Ort' });
    })().finally(() => !stop && setHereDone(true));
    return () => {
      stop = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeAddress, fallback?.lat, fallback?.lon]);

  // Ziel suchen
  useEffect(() => {
    let stop = false;
    setDest(null);
    if (!target?.query) {
      setStatus('');
      return;
    }
    // 0.81: gespeicherter Ort aus dem Standort-Verlauf („52.52, 13.40“) – ohne Suche im Internet
    const coord = target.query.match(/^(-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)$/);
    if (coord) {
      setDest({ lat: Number(coord[1]), lon: Number(coord[2]), name: 'Gespeicherter Ort' });
      setStatus('');
      return;
    }
    setStatus(`Suche ${target.query} …`);
    void window.jarvis
      .travelGeocode(target.query)
      .catch(() => null)
      .then((p) => {
        if (stop) return;
        setDest(p);
        setStatus(p ? '' : `${target.query} habe ich auf der Karte nicht gefunden.`);
      });
    return () => {
      stop = true;
    };
  }, [target?.query]);

  // Punkte zeichnen und passend zoomen
  useEffect(() => {
    const m = map.current;
    const g = layer.current;
    if (!m || !g) return;
    g.clearLayers();
    const pts: L.LatLngExpression[] = [];
    if (here) {
      L.circleMarker([here.lat, here.lon], { radius: 8, color: '#ffffff', weight: 2, fillColor: '#29d3ff', fillOpacity: 1 })
        .bindTooltip(here.source === 'Standort' ? 'Mein Standort' : `${here.name} (${here.source})`)
        .addTo(g);
      pts.push([here.lat, here.lon]);
    }
    if (dest) {
      L.circleMarker([dest.lat, dest.lon], { radius: 10, color: '#ffffff', weight: 2, fillColor: '#ffb020', fillOpacity: 1 }).bindTooltip(dest.name).addTo(g);
      pts.push([dest.lat, dest.lon]);
    }
    if (here && dest) L.polyline(pts, { color: '#ffb020', weight: 2, dashArray: '6 8', opacity: 0.8 }).addTo(g);
    if (pts.length === 2) m.fitBounds(L.latLngBounds(pts), { padding: [28, 28], maxZoom: 16 });
    else if (pts.length === 1) m.setView(pts[0], dest ? 15 : 13);
  }, [here, dest]);

  const dist = here && dest ? distanceText(distanceM(here, dest)) : '';
  const openRoute = () => {
    if (!target?.query) return;
    void window.jarvis.travelOpen(mapsRouteUrl(target.query, target.mode, here?.source === 'Heimadresse' ? homeAddress : undefined));
  };

  return (
    <div className={`map-panel${big ? ' big' : ''}`} role="region" aria-label="Karte">
      <div className="map-head">
        <span className="map-title">
          🗺 {dest ? dest.name : target?.query || 'Karte'}
          {dist && <small> · {dist} Luftlinie</small>}
        </span>
        <span className="map-btns">
          {target?.query && (
            <button type="button" tabIndex={-1} onClick={openRoute} title="Weg in Google Maps">
              Weg
            </button>
          )}
          <button type="button" tabIndex={-1} onClick={onToggleBig} title={big ? 'Kleiner' : 'Größer'}>
            {big ? '▣' : '⛶'}
          </button>
          <button type="button" tabIndex={-1} onClick={onClose} title="Karte schließen">
            ✕
          </button>
        </span>
      </div>
      <div ref={box} className="map-box" />
      {(status || (here && here.source !== 'Standort') || (hereDone && !here)) && (
        <div className="map-note">
          {status ||
            (here ? `Start: ${here.source} (Windows-Standort nicht verfügbar)` : 'Deinen Standort kenne ich nicht. Sag „Meine Adresse ist …“ oder gib Windows die Standort-Freigabe.')}
        </div>
      )}
    </div>
  );
}
