// 1.3.0 (Phase 8): Raumplaner – Puppenhaus-Ansicht ohne externe Libs.
// Top-View (SVG-Draufsicht) + isometrische Kästen. Möbel per Buttons/Pfeiltasten.
import { useEffect, useMemo, useState } from 'react';
import {
  defaultFurniture,
  photoReferenceNote,
  placeFurniture,
  roomSummary,
  rotateFurniture,
  topViewLayout,
  type FurnitureItem,
  type Room,
} from '../../shared/roomPlanner';

const STEP = 0.1; // Meter pro Tastendruck/Button

function initialRoom(): { room: Room; items: FurnitureItem[] } {
  const room: Room = { widthM: 4, depthM: 3, heightM: 2.5 };
  const spots: Record<string, [number, number]> = {
    bett: [0, 0],
    schreibtisch: [2.4, 2.3],
    schrank: [2.8, 0],
    stuhl: [2.8, 1.7],
    regal: [0, 2.6],
  };
  const items = defaultFurniture().map((f) => {
    const [x, y] = spots[f.id] ?? [0, 0];
    return { ...f, x, y };
  });
  return { room, items };
}

/** Isometrische Projektion: (x, y, z) → SVG-Punkt. */
function iso(x: number, y: number, z: number, scale: number, ox: number, oy: number): [number, number] {
  return [ox + (x - y) * Math.cos(Math.PI / 6) * scale, oy + (x + y) * Math.sin(Math.PI / 6) * scale - z * scale];
}

function isoBox(item: FurnitureItem, scale: number, ox: number, oy: number) {
  const { x, y } = item;
  const rot = ((item.rotationDeg % 360) + 360) % 360;
  const w = rot === 90 || rot === 270 ? item.d : item.w;
  const d = rot === 90 || rot === 270 ? item.w : item.d;
  const h = item.h;
  const p = (px: number, py: number, pz: number) => iso(px, py, pz, scale, ox, oy).join(',');
  const top = [p(x, y, h), p(x + w, y, h), p(x + w, y + d, h), p(x, y + d, h)].join(' ');
  const front = [p(x, y + d, 0), p(x + w, y + d, 0), p(x + w, y + d, h), p(x, y + d, h)].join(' ');
  const side = [p(x + w, y, 0), p(x + w, y + d, 0), p(x + w, y + d, h), p(x + w, y, h)].join(' ');
  return { top, front, side };
}

export function RoomPlannerPanel() {
  const [{ room, items }, setState] = useState(() => {
    try {
      const raw = localStorage.getItem('jarvis-room-v1');
      return raw ? (JSON.parse(raw) as ReturnType<typeof initialRoom>) : initialRoom();
    } catch {
      return initialRoom();
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('jarvis-room-v1', JSON.stringify({ room, items }));
    } catch {
      /* ignorieren */
    }
  }, [room, items]);
  const [selectedId, setSelectedId] = useState<string>('bett');
  const [message, setMessage] = useState('');

  const layout = useMemo(() => topViewLayout(room, items), [room, items]);
  const selected = items.find((i) => i.id === selectedId) ?? items[0];

  const apply = (result: ReturnType<typeof placeFurniture>) => {
    setMessage(result.message);
    if (result.ok) {
      setState((s) => ({ ...s, items: s.items.map((i) => (i.id === result.item.id ? result.item : i)) }));
    }
  };

  const move = (dx: number, dy: number) => {
    if (!selected) return;
    const nx = Math.round((selected.x + dx) * 10) / 10;
    const ny = Math.round((selected.y + dy) * 10) / 10;
    apply(placeFurniture(room, selected, nx, ny, items));
  };

  const rotate = () => {
    if (!selected) return;
    apply(rotateFurniture(room, selected, items));
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); move(-STEP, 0); }
    if (e.key === 'ArrowRight') { e.preventDefault(); move(STEP, 0); }
    if (e.key === 'ArrowUp') { e.preventDefault(); move(0, STEP); }
    if (e.key === 'ArrowDown') { e.preventDefault(); move(0, -STEP); }
    if (e.key.toLowerCase() === 'r') { e.preventDefault(); rotate(); }
  };

  // Top-View-Skalierung
  const TW = 420;
  const TH = 320;
  const sx = TW / room.widthM;
  const sy = TH / room.depthM;
  // Isometrie
  const isoScale = 42;
  const isoOx = 230;
  const isoOy = 40;
  const floorCorners = [
    iso(0, 0, 0, isoScale, isoOx, isoOy).join(','),
    iso(room.widthM, 0, 0, isoScale, isoOx, isoOy).join(','),
    iso(room.widthM, room.depthM, 0, isoScale, isoOx, isoOy).join(','),
    iso(0, room.depthM, 0, isoScale, isoOx, isoOy).join(','),
  ].join(' ');

  return (
    <div className="card" style={{ padding: 12 }}>
      <h3 style={{ marginTop: 0 }}>🛋️ Raumplaner (Puppenhaus-Ansicht)</h3>
      <p>{roomSummary(room, items)}</p>
      <div className="hint">{photoReferenceNote()}</div>

      <h4>Draufsicht (Top-View)</h4>
      <div tabIndex={0} onKeyDown={onKeyDown} style={{ outline: 'none' }} aria-label="Raumplaner: Möbel mit Pfeiltasten bewegen, R dreht">
        <svg viewBox={`0 0 ${TW} ${TH}`} style={{ width: '100%', maxWidth: TW, display: 'block', background: '#0f172a' }} role="img" aria-label="Raum von oben">
          <rect x={0} y={0} width={TW} height={TH} fill="none" stroke="#38bdf8" strokeWidth={2} />
          {layout.rects.map((r) => (
            <g key={r.id} onClick={() => setSelectedId(r.id)} style={{ cursor: 'pointer' }}>
              <rect
                x={r.x * sx}
                y={TH - (r.y + r.d) * sy}
                width={r.w * sx}
                height={r.d * sy}
                fill={r.id === selectedId ? '#38bdf8' : '#334155'}
                stroke="#e2e8f0"
                strokeWidth={1}
              />
              <text x={r.cx * sx} y={TH - r.cy * sy} fill="#f8fafc" fontSize={11} textAnchor="middle">
                {r.name}
              </text>
            </g>
          ))}
        </svg>
      </div>

      <h4>3D-Kästen (isometrisch)</h4>
      <svg viewBox="0 0 460 340" style={{ width: '100%', maxWidth: 460, display: 'block', background: '#0f172a' }} role="img" aria-label="Raum als isometrische Kästen">
        <polygon points={floorCorners} fill="#1e293b" stroke="#38bdf8" />
        {[...items].sort((a, b) => a.x + a.y - (b.x + b.y)).map((item) => {
          const box = isoBox(item, isoScale, isoOx, isoOy);
          const active = item.id === selectedId;
          return (
            <g key={item.id} onClick={() => setSelectedId(item.id)} style={{ cursor: 'pointer' }}>
              <polygon points={box.front} fill={active ? '#0284c7' : '#334155'} stroke="#e2e8f0" strokeWidth={0.5} />
              <polygon points={box.side} fill={active ? '#0369a1' : '#1e293b'} stroke="#e2e8f0" strokeWidth={0.5} />
              <polygon points={box.top} fill={active ? '#38bdf8' : '#475569'} stroke="#e2e8f0" strokeWidth={0.5} />
            </g>
          );
        })}
      </svg>

      <h4>Möbel bewegen</h4>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {items.map((i) => (
          <button key={i.id} onClick={() => setSelectedId(i.id)} style={{ fontWeight: i.id === selectedId ? 'bold' : 'normal' }}>
            {i.name}
          </button>
        ))}
      </div>
      {selected && (
        <div style={{ marginTop: 10 }}>
          <div className="hint">
            Ausgewählt: {selected.name} an {selected.x} m / {selected.y} m, Drehung {selected.rotationDeg}°. Pfeiltasten bewegen (0,1 m), „R“ dreht – oder die Buttons:
          </div>
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
            <button onClick={() => move(-STEP, 0)}>⬅️ Links</button>
            <button onClick={() => move(STEP, 0)}>➡️ Rechts</button>
            <button onClick={() => move(0, STEP)}>⬆️ Hinten</button>
            <button onClick={() => move(0, -STEP)}>⬇️ Vorne</button>
            <button onClick={rotate}>🔄 Drehen (90°)</button>
          </div>
        </div>
      )}
      {message && <div className="hint" style={{ marginTop: 8 }}>{message}</div>}
      <div className="hint">Kollisionen und Raumgrenzen werden ehrlich gemeldet – Möbel überlappen nie heimlich.</div>
    </div>
  );
}
