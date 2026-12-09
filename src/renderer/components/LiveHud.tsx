// 0.95: Live HUD – eigenes Sci-Fi-Design (Canvas-Ringe + Live-Panels, keine Fremd-Assets).
// Zentraler Reaktor-Kern: rotierende Ringe, Kern pulsiert mit Mikrofon-/Stimmpegel, Wellen beim Sprechen,
// schnelleres Drehen beim Denken. Panels zeigen nur echte Werte (System, Wetter, Kalender, Uhr).
// Performance: Canvas statt WebGL, pixelRatio ≤ 1.5, Pause bei verstecktem Fenster, ≤ 30 fps, reduzierte Bewegung.
import { useEffect, useRef, useState } from 'react';
import { audioMeters } from '../lib/audioLevels';
import { RADIAL_ITEMS, barPct, batteryText, calendarWeek, corePulse, diskText, diskUsedPct, forecastText, pctText, radialAction, rateText, ringSegments, ringSpeed, swapText, waveAt, weekDays, type RadialId } from '../../shared/liveHud';
import type { CoreBState } from './CoreB';

interface Sys {
  cpu: number;
  ram: number;
  ramUsed: number;
  ramTotal: number;
  swapUsed: number;
  swapTotal: number;
  disks: { letter: string; free: number; total: number }[];
  netDown: number;
  netUp: number;
}

export function LiveHud({ state, onSettings }: { state: CoreBState; onSettings?: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const stateRef = useRef(state);
  stateRef.current = state;
  const [sys, setSys] = useState<Sys | null>(null);
  const [bat, setBat] = useState<{ level: number; charging: boolean } | null>(null);
  const [weather, setWeather] = useState<{ place: string; temp: number; text: string; forecast: string } | null>(null);
  const [nextCal, setNextCal] = useState<string>('');
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    let alive = true;
    const poll = async () => {
      try {
        const s = await window.jarvis.desktopStats();
        if (alive) setSys({ cpu: s.cpu, ram: s.ramTotal ? s.ramUsed / s.ramTotal : 0, ramUsed: s.ramUsed, ramTotal: s.ramTotal, swapUsed: s.swapUsed ?? 0, swapTotal: s.swapTotal ?? 0, disks: s.disks ?? [], netDown: s.netDown, netUp: s.netUp });
      } catch {
        /* Anzeige bleibt */
      }
    };
    const loadW = async () => {
      try {
        const w = await window.jarvis.weather();
        if (alive && w.ok && w.value) setWeather({ place: w.value.place.name, temp: Math.round(w.value.current.temp), text: w.value.current.text, forecast: forecastText(w.value.days) });
        const c = await window.jarvis.calendar();
        const nxt = c.events.filter((e) => e.end > Date.now()).sort((a, b) => a.start - b.start)[0];
        if (alive && nxt) setNextCal(`${new Date(nxt.start).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' })} ${new Date(nxt.start).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} · ${nxt.title.slice(0, 42)}`);
      } catch {
        /* offline */
      }
    };
    void poll();
    void loadW();
    const t1 = setInterval(() => void poll(), 2000);
    const t2 = setInterval(() => setNow(new Date()), 1000);
    const t3 = setInterval(() => void loadW(), 10 * 60_000);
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

  useEffect(() => {
    const el = host.current!;
    const cv = document.createElement('canvas');
    cv.style.width = '100%';
    cv.style.height = '100%';
    cv.style.display = 'block';
    el.appendChild(cv);
    const g = cv.getContext('2d')!;
    let W = 0;
    let H = 0;
    let DPR = 1;
    const resize = () => {
      DPR = Math.min(1.5, window.devicePixelRatio || 1);
      W = cv.width = Math.max(1, el.clientWidth * DPR);
      H = cv.height = Math.max(1, el.clientHeight * DPR);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let raf = 0;
    let last = 0;
    let t = 0;
    let level = 0;
    let waves: number[] = [];
    let waveTimer = 0;
    const seg = ringSegments(36, 5);
    const seg2 = ringSegments(12, 10);

    const draw = (nowMs: number) => {
      raf = requestAnimationFrame(draw);
      if (document.hidden) return;
      const dtMs = nowMs - last;
      if (!reduced && dtMs < 33) return;
      const dt = Math.min(0.1, dtMs / 1000 || 0.033);
      last = nowMs;
      const st = stateRef.current;
      if (!reduced) t += dt;
      const target =
        st === 'listening' && audioMeters.mic.active
          ? audioMeters.mic.read(dt).level
          : st === 'speaking' && audioMeters.voice.active
            ? audioMeters.voice.read(dt).level
            : st === 'listening'
              ? 0.25 + 0.2 * Math.sin(t * 3)
              : st === 'speaking'
                ? 0.35 + 0.3 * Math.abs(Math.sin(t * 6) * Math.sin(t * 2.3))
                : 0.08;
      level += (Math.max(0, Math.min(1, target)) - level) * Math.min(1, dt * 10);
      const cx = W / 2;
      const cy = H / 2;
      const R = Math.min(W, H) * 0.36;
      g.clearRect(0, 0, W, H);
      const spin = t * ringSpeed(st);
      // Wellen beim Sprechen
      if (st === 'speaking' && !reduced) {
        waveTimer -= dt;
        if (waveTimer <= 0) {
          waves.push(0);
          waveTimer = 0.55;
        }
      }
      waves = waves.map((a) => a + dt).filter((a) => a <= 1.6);
      for (const a of waves) {
        const w = waveAt(a, R * 0.55);
        if (!w) continue;
        g.strokeStyle = `rgba(0,216,255,${w.alpha.toFixed(3)})`;
        g.lineWidth = 1.6 * DPR;
        g.beginPath();
        g.arc(cx, cy, w.r, 0, Math.PI * 2);
        g.stroke();
      }
      const ring = (radius: number, segs: { start: number; end: number }[], rot: number, color: string, width: number) => {
        g.strokeStyle = color;
        g.lineWidth = width * DPR;
        for (const s of segs) {
          g.beginPath();
          g.arc(cx, cy, radius, ((s.start + rot) * Math.PI) / 180, ((s.end + rot) * Math.PI) / 180);
          g.stroke();
        }
      };
      ring(R, seg, spin * 40, 'rgba(0,216,255,0.62)', 3);
      ring(R * 0.82, seg2, -spin * 55, 'rgba(80,180,255,0.6)', 5);
      ring(R * 0.66, seg, spin * 70, 'rgba(140,230,255,0.5)', 2);
      // Kern
      const coreR = R * 0.42 * corePulse(level, t, st);
      const grad = g.createRadialGradient(cx - coreR * 0.3, cy - coreR * 0.3, coreR * 0.1, cx, cy, coreR);
      grad.addColorStop(0, '#e8fbff');
      grad.addColorStop(0.4, '#7fe7ff');
      grad.addColorStop(0.8, '#00a8e8');
      grad.addColorStop(1, '#005f9e');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(cx, cy, coreR, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(180,240,255,0.9)';
      g.lineWidth = 1.5 * DPR;
      g.beginPath();
      g.arc(cx, cy, coreR * 1.08, 0, Math.PI * 2);
      g.stroke();
      const glow = g.createRadialGradient(cx, cy, coreR * 0.9, cx, cy, coreR * 2.2);
      glow.addColorStop(0, `rgba(0,200,255,${0.15 + level * 0.15})`);
      glow.addColorStop(1, 'rgba(0,200,255,0)');
      g.fillStyle = glow;
      g.beginPath();
      g.arc(cx, cy, coreR * 2.2, 0, Math.PI * 2);
      g.fill();
      if (reduced) cancelAnimationFrame(raf);
    };
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      cv.remove();
    };
  }, []);

  const stateText: Record<string, string> = { idle: 'BEREIT', listening: 'HÖRT ZU', transcribing: 'VERARBEITET', thinking: 'DENKT NACH', speaking: 'SPRICHT', error: 'FEHLER' };

  const bar = (label: string, pct: number | null, text: string) => (
    <div className="livehud-bar-row">
      <div className="livehud-row">
        <span>{label}</span>
        <b>{text}</b>
      </div>
      <div className="livehud-bar" aria-hidden="true">
        <i style={{ width: pct === null ? '0%' : `${Math.round(pct * 100)}%` }} />
      </div>
    </div>
  );

  const radialClick = (id: RadialId) => {
    const a = radialAction(id);
    if (a.kind === 'folder') void window.jarvis.desktopOpenFolder(a.folder);
    else if (a.kind === 'settings') onSettings?.();
    else void window.jarvis.hudOpen(a.kind);
  };

  const week = weekDays(now);
  return (
    <div className="livehud-wrap" role="img" aria-label="Live HUD mit Reaktor-Kern und Live-Werten">
      <div className="livehud-top">
        <div className="livehud-top-left">
          <div className="livehud-state">{stateText[state] ?? 'BEREIT'}</div>
          <div className="livehud-date">KW {calendarWeek(now)}</div>
        </div>
        <div className="livehud-clock">{now.toLocaleTimeString('de-DE')}</div>
        <div className="livehud-bigdate">
          <span className="livehud-daynum">{now.getDate()}</span>
          <span className="livehud-daymeta">
            {now.toLocaleDateString('de-DE', { month: 'long', year: 'numeric' })}
            <br />
            {now.toLocaleDateString('de-DE', { weekday: 'long' })}
          </span>
        </div>
      </div>

      <div className="livehud">
        <div className="livehud-col">
          <div className="livehud-panel">
            <div className="livehud-title">◈ SYSTEM</div>
            {bar('Prozessor', sys ? sys.cpu : null, pctText(sys?.cpu))}
            {bar('Arbeitsspeicher', sys ? barPct(sys.ramUsed, sys.ramTotal) : null, pctText(sys?.ram))}
            {bar('Auslagerung (Swap)', sys ? barPct(sys.swapUsed, sys.swapTotal) : null, swapText(sys?.swapUsed, sys?.swapTotal))}
            <div className="livehud-row">
              <span>Akku</span>
              <b>{batteryText(bat?.level, bat?.charging)}</b>
            </div>
          </div>
          <div className="livehud-panel">
            <div className="livehud-title">◈ FESTPLATTEN</div>
            {sys && sys.disks.length > 0 ? (
              sys.disks.slice(0, 4).map((d) => (
                <div key={d.letter}>{bar(`Laufwerk ${d.letter}:`, diskUsedPct(d.free, d.total), diskText(d.free, d.total))}</div>
              ))
            ) : (
              <div className="livehud-big">–</div>
            )}
          </div>
          <div className="livehud-panel">
            <div className="livehud-title">◈ WOCHE</div>
            <div className="livehud-week">
              {week.map((d) => (
                <span key={d.label} className={'livehud-weekday' + (d.today ? ' today' : '')}>
                  <small>{d.label}</small>
                  <b>{d.day}</b>
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="livehud-center">
          <div ref={host} className="livehud-canvas" />
          <div className="livehud-date">
            {now.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
          </div>
        </div>

        <div className="livehud-col">
          <div className="livehud-panel">
            <div className="livehud-title">◈ MENÜ</div>
            <svg className="livehud-radial" viewBox="0 0 200 200" role="group" aria-label="Radial-Menü">
              <circle cx="100" cy="100" r="96" fill="none" stroke="rgba(0,216,255,.35)" strokeWidth="1.5" />
              <circle cx="100" cy="100" r="34" fill="rgba(0,120,200,.18)" stroke="rgba(0,216,255,.5)" />
              <text x="100" y="105" textAnchor="middle" className="livehud-radial-core">
                JARVIS
              </text>
              {RADIAL_ITEMS.map((item, i) => {
                const ang = ((360 / RADIAL_ITEMS.length) * i - 90) * (Math.PI / 180);
                const x = 100 + Math.cos(ang) * 66;
                const y = 100 + Math.sin(ang) * 66;
                return (
                  <g key={item.id} className="livehud-radial-item" onClick={() => radialClick(item.id)} role="button" aria-label={item.label}>
                    <circle cx={x} cy={y} r="24" />
                    <text x={x} y={y - 2} textAnchor="middle" className="livehud-radial-icon">
                      {item.icon}
                    </text>
                    <text x={x} y={y + 12} textAnchor="middle" className="livehud-radial-label">
                      {item.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="livehud-panel">
            <div className="livehud-title">◈ NÄCHSTER TERMIN</div>
            <div className="livehud-big">{nextCal || 'Kein Termin in Sicht'}</div>
          </div>
          <div className="livehud-panel">
            <div className="livehud-title">◈ MEDIEN</div>
            <div className="livehud-row">
              <span>Wiedergabe</span>
              <span>
                <button className="btn small" onClick={() => void window.jarvis.desktopMedia('prev')} aria-label="Vorheriges Lied">⏮</button>{' '}
                <button className="btn small" onClick={() => void window.jarvis.desktopMedia('play')} aria-label="Abspielen oder Pause">⏯</button>{' '}
                <button className="btn small" onClick={() => void window.jarvis.desktopMedia('next')} aria-label="Nächstes Lied">⏭</button>
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="livehud-bottom">
        <div className="livehud-panel livehud-weather">
          <div className="livehud-title">◈ WETTER</div>
          {weather ? (
            <>
              <div className="livehud-big">
                {weather.place} · {weather.temp}° · {weather.text}
              </div>
              <div className="livehud-date">{weather.forecast}</div>
            </>
          ) : (
            <div className="livehud-big">–</div>
          )}
        </div>
        <div className="livehud-panel livehud-net">
          <div className="livehud-title">◈ NETZWERK-GESCHWINDIGKEIT</div>
          <div className="livehud-row">
            <span>Download</span>
            <b>{rateText(sys?.netDown)}</b>
          </div>
          <div className="livehud-row">
            <span>Upload</span>
            <b>{rateText(sys?.netUp)}</b>
          </div>
          <div className="livehud-row">
            <span>Verbindung</span>
            <b>{navigator.onLine ? 'Online' : 'Offline'}</b>
          </div>
        </div>
      </div>
    </div>
  );
}
