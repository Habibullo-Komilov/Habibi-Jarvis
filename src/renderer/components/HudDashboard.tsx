// 0.91: HUD-Dashboard nach den Vorlage-Bildern des Inhabers (Sci-Fi-Leitstand: Kreis-Anzeigen, Live-Diagramme, Umlaufbahnen um den Kern).
// Nur ECHTE Werte: Prozessor-Last, Arbeitsspeicher, Akku, Mikrofon-/Stimm-Pegel, Internet, Uhrzeit. Erscheint mit „Design Iron Man“.
// Liegt über der Mitte, fängt keine Klicks ab (die Kugel bleibt mit Maus/Hand bedienbar).
import { useEffect, useRef, useState } from 'react';

interface Props {
  level?: () => number;
  state: string;
}

const C = 2 * Math.PI * 28;

function Ring({ label, pct, sub }: { label: string; pct: number | null; sub?: string }) {
  const p = pct === null ? 0 : Math.max(0, Math.min(1, pct));
  return (
    <div className="hd-ring">
      <svg viewBox="0 0 72 72" width="72" height="72" aria-hidden="true">
        <circle cx="36" cy="36" r="34" className="hd-ring-outer" />
        <circle cx="36" cy="36" r="28" className="hd-ring-track" />
        <circle cx="36" cy="36" r="28" className="hd-ring-val" strokeDasharray={`${(p * C).toFixed(1)} ${C.toFixed(1)}`} transform="rotate(-90 36 36)" />
        <text x="36" y="40" textAnchor="middle" className="hd-ring-text">
          {pct === null ? '–' : `${Math.round(p * 100)}%`}
        </text>
      </svg>
      <div className="hd-label">{label}</div>
      {sub && <div className="hd-sub">{sub}</div>}
    </div>
  );
}

export function HudDashboard({ level, state }: Props) {
  const [cpu, setCpu] = useState<number[]>([]);
  const [ram, setRam] = useState<number[]>([]);
  const [bars, setBars] = useState<number[]>(() => Array(32).fill(0));
  const [bat, setBat] = useState<{ level: number; charging: boolean } | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [now, setNow] = useState(new Date());
  // 0.91: Live-Daten (Erdbeben 24 h, USGS) – dieselben Punkte leuchten auf dem Globus
  const [quakes, setQuakes] = useState<{ n: number; top: { mag: number; place: string; time: number }[] } | null>(null);
  useEffect(() => {
    let alive = true;
    const load = async () => {
      const r = await window.jarvis.liveQuakes().catch(() => null);
      if (alive && r?.ok && r.value) setQuakes({ n: r.value.length, top: r.value.slice(0, 3) });
    };
    void load();
    const t = setInterval(() => void load(), 10 * 60_000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const s = await window.jarvis.systemInfo();
        if (!alive) return;
        setCpu((h) => [...h, Math.max(0, Math.min(1, s.cpuLoad))].slice(-60));
        setRam((h) => [...h, s.memTotal ? 1 - s.memFree / s.memTotal : 0].slice(-60));
      } catch {
        /* keine Daten – Anzeige bleibt stehen */
      }
    };
    void poll();
    const t1 = setInterval(() => void poll(), 2000);
    const t2 = setInterval(() => {
      let v = 0;
      try {
        v = Math.min(1, Math.max(0, Number(levelRef.current?.() ?? 0)) * 2.5);
      } catch {
        v = 0;
      }
      setBars((b) => [...b.slice(1), v]);
    }, 120);
    const t3 = setInterval(() => {
      setNow(new Date());
      setOnline(navigator.onLine);
    }, 1000);
    const nav = navigator as Navigator & { getBattery?: () => Promise<{ level: number; charging: boolean; addEventListener: (e: string, f: () => void) => void }> };
    void nav.getBattery?.().then((b) => {
      const upd = () => alive && setBat({ level: b.level, charging: b.charging });
      upd();
      b.addEventListener('levelchange', upd);
      b.addEventListener('chargingchange', upd);
    });
    return () => {
      alive = false;
      clearInterval(t1);
      clearInterval(t2);
      clearInterval(t3);
    };
  }, []);

  const last = (h: number[]) => (h.length ? h[h.length - 1] : null);
  const line = (h: number[]) => h.map((v, i) => `${((i / 59) * 200).toFixed(1)},${(66 - v * 60).toFixed(1)}`).join(' ');
  const mic = bars[bars.length - 1] ?? 0;
  const stateText: Record<string, string> = { idle: 'BEREIT', listening: 'HÖRT ZU', thinking: 'DENKT NACH', speaking: 'SPRICHT', error: 'FEHLER' };

  return (
    <div className="hud-dash" aria-hidden="true">
      {/* Umlaufbahnen um den Kern, mit wandernden Lichtpunkten */}
      <div className="hd-orbit hd-orbit-a">
        <div className="hd-orbit-spin">
          <span className="hd-orbit-dot" />
        </div>
      </div>
      <div className="hd-orbit hd-orbit-b">
        <div className="hd-orbit-spin">
          <span className="hd-orbit-dot" />
        </div>
      </div>

      <div className="hd-col hd-left">
        <div className="hd-panel">
          <div className="hd-title">◈ SYSTEM</div>
          <div className="hd-rings">
            <Ring label="PROZESSOR" pct={last(cpu)} />
            <Ring label="SPEICHER" pct={last(ram)} />
          </div>
        </div>
        <div className="hd-panel">
          <div className="hd-title">◈ SYSTEMLAST · 2 MIN</div>
          <svg viewBox="0 0 200 70" width="220" height="77" className="hd-chart">
            {[14, 28, 42, 56].map((y) => (
              <line key={y} x1="0" x2="200" y1={y} y2={y} className="hd-grid" />
            ))}
            <polyline points={line(ram)} className="hd-line hd-line-2" />
            <polyline points={line(cpu)} className="hd-line" />
          </svg>
          <div className="hd-legend">
            <span className="hd-k1">━ Prozessor</span> <span className="hd-k2">━ Speicher</span>
          </div>
        </div>
      </div>

      <div className="hd-col hd-right">
        <div className="hd-panel">
          <div className="hd-title">◈ ENERGIE · AUDIO</div>
          <div className="hd-rings">
            <Ring label="AKKU" pct={bat ? bat.level : null} sub={bat ? (bat.charging ? 'LÄDT' : 'AKKU') : 'KEIN AKKU'} />
            <Ring label="PEGEL" pct={mic} />
          </div>
        </div>
        <div className="hd-panel">
          <div className="hd-title">◈ AUDIO-SPEKTRUM · LIVE</div>
          <svg viewBox="0 0 200 70" width="220" height="77" className="hd-chart">
            {bars.map((v, i) => (
              <rect key={i} x={i * 6.25 + 0.8} width="4.6" y={68 - Math.max(2, v * 64)} height={Math.max(2, v * 64)} className="hd-bar" />
            ))}
          </svg>
        </div>
      </div>

      <div className="hd-foot">
        <span className="hd-clock">{now.toLocaleTimeString('de-DE')}</span>
        <span className={'hd-chip' + (online ? '' : ' hd-off')}>{online ? '● ONLINE' : '○ OFFLINE'}</span>
        <span className="hd-chip">{stateText[state] ?? 'BEREIT'}</span>
      </div>
      {quakes && (
        <div className="hd-live">
          <div>
            <span className="hd-live-dot" /> LIVE · {quakes.n} ERDBEBEN · 24 H · STÄRKSTE
          </div>
          {/* 0.92: Live-Tabelle wie auf den Vorlage-Bildern – echte Daten (USGS) */}
          <table className="hd-table">
            <tbody>
              {quakes.top.map((q, i) => (
                <tr key={i}>
                  <td>{q.time ? new Date(q.time).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) : '–'}</td>
                  <td className="hd-mag">M{q.mag.toFixed(1)}</td>
                  <td>{q.place}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
