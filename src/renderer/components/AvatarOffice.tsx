// 1.3.0 (Phase 8, Gruppe G): „Lebendige Jarvis-Figur im Büro“ – Darstellung.
//
// Die kleine Figur (Mann/Frau/Mädchen/Katze, Auswahl wie bisher über
// settings.avatarFigure) lebt in einer kleinen SVG-Büroszene: Schreibtisch,
// Stuhl, Regal und Zonen-Schilder (Mikrofon, Team, Wissen, Video, Handy,
// Gebetszeiten, Funktionen, Chat, Freigabe). Sie geht zum passenden Schild,
// „drückt“ es sichtbar und wartet bei einer Freigabe-Karte daneben.
//
// WICHTIG: Die Figur ist nur eine sichtbare Begleitung. Die echte Aktion
// macht App.tsx über die vorhandenen, geprüften Funktionen – diese
// Komponente meldet nur „angekommen + gedrückt“ über onZonePress.
// Freigabe-Karten bleiben Pflicht: Im Zustand 'wait' drückt die Figur nichts.
//
// Logik: shared/avatarLife.ts (Zustandsmaschine, Wege, Geh-Animation).
// Rückfall: Bei ausgeschaltetem Figur-Leben zeigt App.tsx weiter die
// bisherige AvatarFigure (siehe patches/phase8-groupG-notes.md).
// Alles eigene SVG/CSS-Grafik, keine fremden Bilder, keine Kosten.
// Bei „Bewegung reduzieren“ (prefers-reduced-motion) steht die Figur ruhig.
import { useEffect, useRef, useState } from 'react';
import type { AvatarFigureId } from '../../shared/avatar';
import {
  FLOOR_Y,
  ZONE_LIST,
  speechBubbleFor,
  walkCycle,
  type AvatarLifeState,
  type ZoneId,
} from '../../shared/avatarLife';

export interface AvatarOfficeProps {
  /** Gewählte Figur (wie bisher settings.avatarFigure); 'aus' zeigt nichts */
  figure: AvatarFigureId;
  /** Jarvis-Zustand aus App.tsx (z. B. 'idle' | 'listening' | 'thinking' | 'speaking') */
  state: string;
  /** Zustand der Figur aus der Zustandsmaschine (shared/avatarLife.ts) */
  lifeState: AvatarLifeState;
  /**
   * Meldet „Figur ist angekommen und hat gedrückt“ (Zustand 'act')
   * bzw. einen Klick auf ein Zonen-Schild. Die echte Aktion – inkl.
   * Freigabe-Karten – führt App.tsx aus, nie diese Komponente.
   */
  onZonePress?: (zone: ZoneId) => void;
  /** Ruhe-Modus: Figur sitzt still am Schreibtisch (Anzeige folgt lifeState) */
  quiet?: boolean;
  /** Breite in px (Höhe folgt dem Seitenverhältnis 600×220) */
  width?: number;
}

const W = 600;
const H = 220;
const FLOOR = FLOOR_Y * H; // 180.4

const STROKE = '#29d3ff';
const FILL = 'rgba(41,211,255,0.10)';
const FILL2 = 'rgba(41,211,255,0.20)';
const LIGHT = '#aef4ff';
const WARN = '#f5a524';

const CSS = `
.ao-root{line-height:0}
.ao-zone{cursor:pointer}
.ao-zone .ao-btn{transition:fill .25s ease, stroke .25s ease}
.ao-zone:hover .ao-btn{fill:rgba(41,211,255,0.28)}
.ao-zone.pressed .ao-btn{fill:rgba(41,211,255,0.45);stroke:${LIGHT}}
.ao-zone.waiting .ao-btn{fill:rgba(245,165,36,0.28);stroke:${WARN}}
.ao-glow{animation:ao-pulse .5s ease-in-out infinite alternate}
@keyframes ao-pulse{from{opacity:.25}to{opacity:.85}}
.ao-bubble-text{font:600 11px system-ui,sans-serif;fill:#06222e}
.ao-zone-label{font:600 8.5px system-ui,sans-serif;fill:${LIGHT}}
.ao-tail{animation:ao-tail 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:0% 100%}
@keyframes ao-tail{0%,100%{transform:rotate(0)}50%{transform:rotate(12deg)}}
.ao-dots circle{animation:ao-dot 1.2s ease-in-out infinite}
.ao-dots circle:nth-child(2){animation-delay:.2s}.ao-dots circle:nth-child(3){animation-delay:.4s}
@keyframes ao-dot{0%,100%{opacity:.25}50%{opacity:1}}
@media (prefers-reduced-motion: reduce){.ao-root *{animation:none!important;transition:none!important}}
`;

const zx = (x: number): number => x * W;

function OfficeScene({ lifeState, onZonePress }: { lifeState: AvatarLifeState; onZonePress?: (z: ZoneId) => void }) {
  const desk = zx(0.17);
  const shelf = zx(0.07);
  return (
    <>
      {/* Wand + Boden */}
      <rect x="0" y="0" width={W} height={FLOOR} fill="rgba(41,211,255,0.04)" />
      <rect x="0" y={FLOOR} width={W} height={H - FLOOR} fill="rgba(41,211,255,0.10)" />
      <line x1="0" y1={FLOOR} x2={W} y2={FLOOR} stroke={STROKE} strokeWidth="1.6" opacity="0.7" />
      {/* Fenster mit Sonne (dezent, eigene Grafik) */}
      <g opacity="0.75">
        <rect x="468" y="18" width="72" height="52" rx="4" fill="rgba(41,211,255,0.07)" stroke={STROKE} strokeWidth="1.6" />
        <line x1="504" y1="18" x2="504" y2="70" stroke={STROKE} strokeWidth="1.2" />
        <circle cx="488" cy="36" r="8" fill="rgba(245,200,66,0.35)" stroke="#f5c842" strokeWidth="1.6" />
      </g>
      {/* Regal mit Büchern */}
      <g stroke={STROKE} strokeWidth="2" fill={FILL}>
        <rect x={shelf - 26} y={FLOOR - 92} width="52" height="92" rx="3" />
        <line x1={shelf - 26} y1={FLOOR - 62} x2={shelf + 26} y2={FLOOR - 62} />
        <line x1={shelf - 26} y1={FLOOR - 32} x2={shelf + 26} y2={FLOOR - 32} />
      </g>
      <g>
        {[-20, -12, -4, 6, 14].map((dx, i) => (
          <rect key={i} x={shelf + dx} y={FLOOR - 88} width="6" height="22" rx="1" fill={i % 2 ? FILL2 : 'rgba(245,200,66,0.25)'} stroke={STROKE} strokeWidth="1.2" />
        ))}
        {[-18, -8, 2, 12].map((dx, i) => (
          <rect key={i} x={shelf + dx} y={FLOOR - 58} width="6" height="22" rx="1" fill={i % 2 ? 'rgba(255,107,129,0.22)' : FILL2} stroke={STROKE} strokeWidth="1.2" />
        ))}
      </g>
      {/* Schreibtisch mit Monitor + Stuhl */}
      <g>
        <rect x={desk - 34} y={FLOOR - 44} width="68" height="6" rx="2" fill={FILL2} stroke={STROKE} strokeWidth="2" />
        <line x1={desk - 28} y1={FLOOR - 38} x2={desk - 28} y2={FLOOR} stroke={STROKE} strokeWidth="3" />
        <line x1={desk + 28} y1={FLOOR - 38} x2={desk + 28} y2={FLOOR} stroke={STROKE} strokeWidth="3" />
        <rect x={desk - 16} y={FLOOR - 72} width="32" height="24" rx="3" fill={FILL} stroke={STROKE} strokeWidth="2" />
        <line x1={desk} y1={FLOOR - 48} x2={desk} y2={FLOOR - 44} stroke={STROKE} strokeWidth="3" />
        <circle cx={desk} cy={FLOOR - 60} r="4" fill={LIGHT} opacity="0.85" />
        {/* Stuhl (rechts vom Schreibtisch) */}
        <g stroke={STROKE} strokeWidth="2.4" fill={FILL} strokeLinecap="round">
          <path d={`M ${desk + 40} ${FLOOR - 34} L ${desk + 40} ${FLOOR - 58}`} />
          <path d={`M ${desk + 40} ${FLOOR - 34} L ${desk + 56} ${FLOOR - 34}`} />
          <path d={`M ${desk + 48} ${FLOOR - 34} L ${desk + 48} ${FLOOR}`} />
        </g>
      </g>
      {/* Zonen-Schilder als Knöpfe an der Wand über der Boden-Linie */}
      {ZONE_LIST.map((z) => {
        const x = zx(z.x);
        const pressed = lifeState.mode === 'act' && lifeState.zone === z.id;
        const waiting = lifeState.mode === 'wait' && z.id === 'approval';
        const targeted = lifeState.mode === 'walk' && lifeState.targetZone === z.id;
        return (
          <g
            key={z.id}
            className={`ao-zone${pressed ? ' pressed' : ''}${waiting ? ' waiting' : ''}`}
            onClick={() => onZonePress?.(z.id)}
            role="button"
            aria-label={`Zone ${z.name}`}
          >
            {(pressed || targeted) && (
              <rect className="ao-glow" x={x - 24} y={FLOOR - 132} width="48" height="40" rx="10" fill="rgba(41,211,255,0.30)" />
            )}
            <rect className="ao-btn" x={x - 20} y={FLOOR - 128} width="40" height="32" rx="8" fill={FILL} stroke={waiting ? WARN : STROKE} strokeWidth="2" />
            <text x={x} y={FLOOR - 106} textAnchor="middle" fontSize="17">{z.icon}</text>
            <text className="ao-zone-label" x={x} y={FLOOR - 86} textAnchor="middle">{z.name}</text>
            <line x1={x} y1={FLOOR - 80} x2={x} y2={FLOOR} stroke={STROKE} strokeWidth="1" strokeDasharray="3 4" opacity="0.35" />
          </g>
        );
      })}
    </>
  );
}

interface FigureDrawProps {
  figure: Exclude<AvatarFigureId, 'aus'>;
  lifeState: AvatarLifeState;
  speaking: boolean;
  tMs: number;
  reducedMotion: boolean;
}

/** Die Figur selbst: eigene, einfache SVG-Figur mit Beinen/Armen/Kopf */
function OfficeFigure({ figure, lifeState, speaking, tMs, reducedMotion }: FigureDrawProps) {
  const cat = figure === 'katze';
  const moving = lifeState.mode === 'walk' || lifeState.mode === 'think';
  const cyc = walkCycle(reducedMotion ? 0 : tMs, moving && !reducedMotion);
  const sitting = lifeState.mode === 'sit';
  const pressing = lifeState.mode === 'act';
  const waiting = lifeState.mode === 'wait';
  const listening = lifeState.mode === 'listen';

  const x = zx(lifeState.x);
  const flip = lifeState.facing === 'left' ? -1 : 1;
  const bob = sitting ? 0 : -cyc.bob;
  const scale = figure === 'maedchen' ? 0.82 : 1;

  // Kopf: beim Zuhören zum Mikrofon geneigt, beim Sprechen leichtes Nicken
  const nod = speaking && !reducedMotion ? Math.sin(tMs / 280) * 2.2 : 0;
  const headTilt = listening ? 9 : lifeState.mode === 'think' ? 6 : 0;

  // Vorderer Arm: beim Drücken weit nach vorn gestreckt, sonst Geh-Schwung
  const armFront = pressing ? -78 : waiting ? -18 : cyc.armRight;
  const armBack = waiting ? -14 : cyc.armLeft;

  if (cat) {
    const paw = pressing ? -52 : cyc.armRight * 0.6;
    return (
      <g transform={`translate(${x} ${FLOOR + bob}) scale(${flip} 1)`}>
        <ellipse cx="0" cy="2" rx="20" ry="3.5" fill="rgba(41,211,255,0.18)" />
        <path className="ao-tail" d="M -16 -16 Q -28 -22 -26 -34" stroke={STROKE} strokeWidth="4" fill="none" strokeLinecap="round" />
        {/* Beine */}
        <g stroke={STROKE} strokeWidth="4.4" strokeLinecap="round">
          <line x1="-11" y1="-10" x2={-11 + cyc.legLeft * 0.22} y2="0" />
          <line x1="9" y1="-10" x2={9 + cyc.legRight * 0.22} y2="0" />
        </g>
        <ellipse cx="0" cy="-16" rx="19" ry="11" fill={FILL2} stroke={STROKE} strokeWidth="2.2" />
        {/* Vorderpfote (drückt beim act) */}
        <g transform={`rotate(${paw} 13 -18)`}>
          <line x1="13" y1="-18" x2="17" y2="-6" stroke={STROKE} strokeWidth="4.4" strokeLinecap="round" />
        </g>
        <g transform={`translate(16 -30) rotate(${headTilt}) translate(0 ${nod * 0.4})`}>
          <path d="M -9 -7 L -12 -17 L -2 -11 M 9 -7 L 12 -17 L 2 -11" fill={FILL2} stroke={STROKE} strokeWidth="2" strokeLinejoin="round" />
          <circle cx="0" cy="0" r="11" fill={FILL} stroke={STROKE} strokeWidth="2.2" />
          <circle cx="-4" cy="-1" r="1.6" fill={LIGHT} />
          <circle cx="4" cy="-1" r="1.6" fill={LIGHT} />
          <path d="M -1.5 3 L 1.5 3 L 0 5 Z" fill={LIGHT} />
          {speaking && <ellipse cx="0" cy="7.5" rx="2.2" ry="1.8" fill={LIGHT} />}
        </g>
      </g>
    );
  }

  const hipY = sitting ? -22 : -26;
  return (
    <g transform={`translate(${x} ${FLOOR + bob}) scale(${flip * scale} ${scale})`}>
      <ellipse cx="0" cy="2" rx="17" ry="3.5" fill="rgba(41,211,255,0.18)" />
      {/* Beine: Gehen über walkCycle, Sitzen mit angewinkelten Beinen */}
      {sitting ? (
        <g stroke={STROKE} strokeWidth="5" strokeLinecap="round" fill="none">
          <path d={`M -4 ${hipY} L 8 ${hipY} L 8 -2`} />
          <path d={`M 3 ${hipY} L 13 ${hipY + 2} L 13 -2`} opacity="0.75" />
        </g>
      ) : (
        <g stroke={STROKE} strokeWidth="5" strokeLinecap="round">
          <g transform={`rotate(${cyc.legLeft} -4 ${hipY})`}>
            <line x1="-4" y1={hipY} x2="-5" y2="0" />
          </g>
          <g transform={`rotate(${cyc.legRight} 4 ${hipY})`}>
            <line x1="4" y1={hipY} x2="5" y2="0" />
          </g>
        </g>
      )}
      {/* Oberkörper */}
      {figure === 'frau' ? (
        <path d={`M -10 ${hipY - 22} Q 0 ${hipY - 27} 10 ${hipY - 22} L 13 ${hipY + 2} L -13 ${hipY + 2} Z`} fill={FILL2} stroke={STROKE} strokeWidth="2.2" strokeLinejoin="round" />
      ) : (
        <path d={`M -11 ${hipY - 22} Q 0 ${hipY - 27} 11 ${hipY - 22} L 10 ${hipY + 2} L -10 ${hipY + 2} Z`} fill={FILL2} stroke={STROKE} strokeWidth="2.2" strokeLinejoin="round" />
      )}
      {/* Hinterer Arm */}
      <g transform={`rotate(${armBack} -10 ${hipY - 20})`}>
        <line x1="-10" y1={hipY - 20} x2="-13" y2={hipY - 4} stroke={STROKE} strokeWidth="4.6" strokeLinecap="round" />
      </g>
      {/* Vorderer Arm: drückt beim act zum Knopf */}
      <g transform={`rotate(${armFront} 10 ${hipY - 20})`}>
        <line x1="10" y1={hipY - 20} x2="14" y2={hipY - 4} stroke={STROKE} strokeWidth="4.6" strokeLinecap="round" />
        {pressing && <circle cx="14" cy={hipY - 4} r="3.4" fill={LIGHT} />}
      </g>
      {/* Kopf */}
      <g transform={`translate(0 ${hipY - 34 + nod}) rotate(${headTilt})`}>
        {figure === 'maedchen' && (
          <>
            <circle cx="-13" cy="-3" r="4.6" fill={FILL2} stroke={STROKE} strokeWidth="2" />
            <circle cx="13" cy="-3" r="4.6" fill={FILL2} stroke={STROKE} strokeWidth="2" />
          </>
        )}
        {figure === 'frau' && (
          <path d="M -12 2 Q -14 16 -9 20 L 9 20 Q 14 16 12 2 Q 11 -13 0 -13 Q -11 -13 -12 2 Z" fill={FILL2} stroke={STROKE} strokeWidth="2" />
        )}
        <circle cx="0" cy="0" r="11.5" fill={FILL} stroke={STROKE} strokeWidth="2.2" />
        {figure === 'mann' && <path d="M -11 -3 Q 0 -14 11 -3 Q 0 -8 -11 -3 Z" fill={FILL2} stroke={STROKE} strokeWidth="1.8" />}
        <circle cx="-4" cy="-1" r="1.7" fill={LIGHT} />
        <circle cx="4" cy="-1" r="1.7" fill={LIGHT} />
        {speaking ? (
          <ellipse cx="0" cy="5.5" rx="2.6" ry="2.2" fill={LIGHT} />
        ) : (
          <path d="M -3.4 4.6 Q 0 7.2 3.4 4.6" stroke={LIGHT} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        )}
      </g>
      {/* Nachdenken: Denk-Punkte */}
      {lifeState.mode === 'think' && (
        <g className="ao-dots" fill={LIGHT}>
          <circle cx="16" cy={hipY - 44} r="2.2" />
          <circle cx="22" cy={hipY - 50} r="2.8" />
          <circle cx="29" cy={hipY - 57} r="3.4" />
        </g>
      )}
      {/* Zuhören: Schall-Wellen Richtung Mikrofon */}
      {listening && (
        <g stroke={LIGHT} strokeWidth="1.8" fill="none" strokeLinecap="round" opacity="0.9">
          <path d={`M 18 ${hipY - 38} Q 23 ${hipY - 34} 18 ${hipY - 30}`} />
          <path d={`M 23 ${hipY - 41} Q 30 ${hipY - 34} 23 ${hipY - 27}`} />
        </g>
      )}
    </g>
  );
}

export function AvatarOffice({ figure, state, lifeState, onZonePress, quiet = false, width = 300 }: AvatarOfficeProps) {
  const [tMs, setTMs] = useState(0);
  const pressedRef = useRef<string>('');

  const reducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Animations-Uhr nur für Geh-/Nick-Bewegung; die Zustandsmaschine
  // (advanceWalk) taktet App.tsx selbst – hier wird nichts entschieden.
  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => setTMs(Date.now()), 50);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  // „Angekommen + gedrückt“ genau einmal je act-Zustand melden.
  // Im 'wait' wird bewusst nichts gemeldet – die Freigabe macht der Mensch.
  useEffect(() => {
    if (lifeState.mode !== 'act') return;
    const key = `${lifeState.zone}:${lifeState.sinceMs}`;
    if (pressedRef.current === key) return;
    pressedRef.current = key;
    onZonePress?.(lifeState.zone);
  }, [lifeState.mode, lifeState.zone, lifeState.sinceMs, onZonePress]);

  if (figure === 'aus') return null;

  const bubble = speechBubbleFor(lifeState);
  const bubbleText = bubble && bubble.length > 30 ? `${bubble.slice(0, 29)}…` : bubble;
  const bx = Math.min(W - 64, Math.max(64, zx(lifeState.x)));
  const speaking = state === 'speaking' || Boolean(lifeState.speech);

  return (
    <div
      className="ao-root"
      style={{ width }}
      role="img"
      aria-label={`Jarvis-Figur im Büro (${figure}), Zustand: ${lifeState.mode}${quiet ? ', Ruhe-Modus' : ''}`}
    >
      <style>{CSS}</style>
      <svg viewBox={`0 0 ${W} ${H}`} width={width} height={(width * H) / W} aria-hidden="true">
        <OfficeScene lifeState={lifeState} onZonePress={onZonePress} />
        <OfficeFigure figure={figure} lifeState={lifeState} speaking={speaking} tMs={tMs} reducedMotion={reducedMotion} />
        {bubbleText && (
          <g>
            <path
              d={`M ${bx - 6} ${FLOOR - 96} L ${zx(lifeState.x)} ${FLOOR - 84} L ${bx + 6} ${FLOOR - 96} Z`}
              fill="rgba(174,244,255,0.92)"
            />
            <rect x={bx - 62} y={FLOOR - 124} width="124" height="30" rx="9" fill="rgba(174,244,255,0.92)" />
            <text className="ao-bubble-text" x={bx} y={FLOOR - 105} textAnchor="middle">
              {bubbleText}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
