// 0.99 (Phase 4, Punkt 12): Live-Avatar-Figur im HUD – stilisierte SVG-Animation (kein echtes Video).
// Cyan-Hologramm-Look wie der Rest des HUD. Atmen, Blinzeln, Mundbewegung beim Sprechen,
// Gesten passend zu Anleitungen (Logik: shared/avatar.ts → gestureForStep).
// Sparsam: nur CSS-Animationen, kein requestAnimationFrame-Dauerlauf;
// bei „Bewegung reduzieren“ (prefers-reduced-motion) steht die Figur ruhig.
//
// EINBAU (Koordinator):
//   HUD (unten links, klein):
//     <AvatarFigure figure={settings.avatarFigure} speaking={state === 'speaking'}
//       gesture={state === 'thinking' ? 'denken' : 'ruhig'} size={120} />
//   Notfall-Anleitung (groß neben dem Schritt):
//     const g = gestureForStep(step.title + ' ' + step.spoken, { speaking: true });
//     <AvatarFigure figure={settings.avatarFigure} speaking gesture={g.gesture}
//       stepNumber={g.stepNumber} size={220} />
//   Sichtbar nur, wenn settings.avatarEnabled && settings.avatarFigure !== 'aus'
//   (die Komponente gibt bei 'aus' selbst nichts aus).
import type { AvatarFigureId, AvatarGesture } from '../../shared/avatar';

export interface AvatarFigureProps {
  figure: AvatarFigureId;
  speaking?: boolean;
  gesture?: AvatarGesture;
  stepNumber?: number;
  /** Breite in px (Höhe folgt dem Seitenverhältnis 200×240) */
  size?: number;
}

const CSS = `
.av-root{line-height:0}
.av-body{animation:av-breath 3.6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 100%}
.av-eyes{animation:av-blink 4.2s infinite;transform-box:fill-box;transform-origin:50% 50%}
.av-mouth-talk{animation:av-talk .28s ease-in-out infinite alternate;transform-box:fill-box;transform-origin:50% 50%}
.av-arm-r{transition:transform .45s ease;transform-box:fill-box;transform-origin:50% 4%}
.av-arm-r.zeigen{transform:rotate(-52deg)}
.av-arm-r.telefon{transform:rotate(-158deg)}
.av-arm-r.herz{transform:rotate(-38deg)}
.av-arm-r.winken{animation:av-wave 1s ease-in-out infinite;transform:rotate(-145deg)}
.av-head{transform-box:fill-box;transform-origin:50% 85%}
.av-head.nicken{animation:av-nod 1.1s ease-in-out infinite}
.av-head.kopfschuetteln{animation:av-shake 1.1s ease-in-out infinite}
.av-head.denken{transform:rotate(6deg)}
.av-heart{animation:av-heart 1s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
.av-badge{animation:av-badge 1.6s ease-in-out infinite;transform-box:fill-box;transform-origin:50% 50%}
.av-dots circle{animation:av-dot 1.2s ease-in-out infinite}
.av-dots circle:nth-child(2){animation-delay:.2s}.av-dots circle:nth-child(3){animation-delay:.4s}
.av-tail{animation:av-tail 2.4s ease-in-out infinite;transform-box:fill-box;transform-origin:0% 100%}
@keyframes av-breath{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(-2px) scaleY(1.015)}}
@keyframes av-blink{0%,92%,100%{transform:scaleY(1)}95%{transform:scaleY(.08)}}
@keyframes av-talk{from{transform:scaleY(.25)}to{transform:scaleY(1)}}
@keyframes av-wave{0%,100%{transform:rotate(-135deg)}50%{transform:rotate(-158deg)}}
@keyframes av-nod{0%,100%{transform:translateY(0)}50%{transform:translateY(4px)}}
@keyframes av-shake{0%,100%{transform:rotate(0)}25%{transform:rotate(-7deg)}75%{transform:rotate(7deg)}}
@keyframes av-heart{0%,100%{transform:scale(1)}30%{transform:scale(1.22)}45%{transform:scale(1.05)}}
@keyframes av-badge{0%,100%{transform:scale(1)}50%{transform:scale(1.08)}}
@keyframes av-dot{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes av-tail{0%,100%{transform:rotate(0)}50%{transform:rotate(10deg)}}
@media (prefers-reduced-motion: reduce){.av-root *{animation:none!important;transition:none!important}}
`;

const STROKE = '#29d3ff';
const FILL = 'rgba(41,211,255,0.10)';
const FILL2 = 'rgba(41,211,255,0.20)';
const LIGHT = '#aef4ff';

function Face({ speaking, cat }: { speaking: boolean; cat?: boolean }) {
  return (
    <>
      <g className="av-eyes">
        <circle cx="86" cy="72" r="4.5" fill={LIGHT} />
        <circle cx="114" cy="72" r="4.5" fill={LIGHT} />
      </g>
      {cat ? (
        <>
          <path d="M97 82 L103 82 L100 86 Z" fill={LIGHT} />
          <path d="M100 86 Q100 91 94 91 M100 86 Q100 91 106 91" stroke={LIGHT} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M62 82 L44 78 M63 88 L46 90 M138 82 L156 78 M137 88 L154 90" stroke={STROKE} strokeWidth="1.6" strokeLinecap="round" opacity="0.8" />
        </>
      ) : speaking ? (
        <ellipse className="av-mouth-talk" cx="100" cy="90" rx="6" ry="5" fill={LIGHT} />
      ) : (
        <path d="M92 89 Q100 95 108 89" stroke={LIGHT} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      )}
      {cat && speaking && <ellipse className="av-mouth-talk" cx="100" cy="93" rx="4" ry="3.4" fill={LIGHT} />}
    </>
  );
}

function Figure({ figure, speaking, gesture }: { figure: Exclude<AvatarFigureId, 'aus'>; speaking: boolean; gesture: AvatarGesture }) {
  const headClass = gesture === 'nicken' ? 'nicken' : gesture === 'kopfschuetteln' ? 'kopfschuetteln' : gesture === 'denken' ? 'denken' : '';
  const armClass = gesture === 'zeigen' || gesture === 'telefon' || gesture === 'herz' || gesture === 'winken' ? gesture : '';
  const cat = figure === 'katze';
  return (
    <g className="av-body">
      {/* Beine / Sockel */}
      {cat ? (
        <>
          <path className="av-tail" d="M138 205 Q168 195 164 168" stroke={STROKE} strokeWidth="7" fill="none" strokeLinecap="round" />
          <ellipse cx="100" cy="198" rx="46" ry="30" fill={FILL2} stroke={STROKE} strokeWidth="2.5" />
          <ellipse cx="78" cy="222" rx="14" ry="6" fill={FILL} stroke={STROKE} strokeWidth="2" />
          <ellipse cx="122" cy="222" rx="14" ry="6" fill={FILL} stroke={STROKE} strokeWidth="2" />
        </>
      ) : (
        <>
          <path d="M84 178 L82 222 M116 178 L118 222" stroke={STROKE} strokeWidth="9" strokeLinecap="round" />
          {/* Oberkörper */}
          {figure === 'frau' ? (
            <path d="M74 118 Q100 106 126 118 L134 180 L66 180 Z" fill={FILL2} stroke={STROKE} strokeWidth="2.5" strokeLinejoin="round" />
          ) : figure === 'maedchen' ? (
            <path d="M78 122 Q100 112 122 122 L128 178 L72 178 Z" fill={FILL2} stroke={STROKE} strokeWidth="2.5" strokeLinejoin="round" />
          ) : (
            <path d="M68 116 Q100 104 132 116 L130 180 L70 180 Z" fill={FILL2} stroke={STROKE} strokeWidth="2.5" strokeLinejoin="round" />
          )}
          {/* linker Arm (ruhig) */}
          <path d="M70 124 Q56 150 58 172" stroke={STROKE} strokeWidth="8" fill="none" strokeLinecap="round" />
        </>
      )}
      {/* rechter Arm / Pfote mit Geste */}
      <g className={`av-arm-r ${armClass}`}>
        {cat ? (
          <path d="M132 182 Q150 196 148 212" stroke={STROKE} strokeWidth="8" fill="none" strokeLinecap="round" />
        ) : (
          <path d="M130 124 Q144 150 142 172" stroke={STROKE} strokeWidth="8" fill="none" strokeLinecap="round" />
        )}
      </g>
      {/* Kopf */}
      <g className={`av-head ${headClass}`}>
        {cat ? (
          <>
            <path d="M70 52 L64 30 L86 42 M130 52 L136 30 L114 42" fill={FILL2} stroke={STROKE} strokeWidth="2.5" strokeLinejoin="round" />
            <circle cx="100" cy="72" r="34" fill={FILL} stroke={STROKE} strokeWidth="2.5" />
          </>
        ) : figure === 'maedchen' ? (
          <>
            <circle cx="63" cy="58" r="11" fill={FILL2} stroke={STROKE} strokeWidth="2.5" />
            <circle cx="137" cy="58" r="11" fill={FILL2} stroke={STROKE} strokeWidth="2.5" />
            <circle cx="100" cy="72" r="30" fill={FILL} stroke={STROKE} strokeWidth="2.5" />
            <path d="M70 66 Q100 34 130 66 Q100 50 70 66 Z" fill={FILL2} stroke={STROKE} strokeWidth="2" />
          </>
        ) : figure === 'frau' ? (
          <>
            <path d="M68 78 Q62 118 74 126 L126 126 Q138 118 132 78 Q130 40 100 40 Q70 40 68 78 Z" fill={FILL2} stroke={STROKE} strokeWidth="2.5" />
            <circle cx="100" cy="74" r="27" fill={FILL} stroke={STROKE} strokeWidth="2.5" />
          </>
        ) : (
          <>
            <circle cx="100" cy="72" r="30" fill={FILL} stroke={STROKE} strokeWidth="2.5" />
            <path d="M71 62 Q100 36 129 62 Q100 48 71 62 Z" fill={FILL2} stroke={STROKE} strokeWidth="2" />
          </>
        )}
        <Face speaking={speaking} cat={cat} />
      </g>
      {/* Geste: Telefon ans Ohr */}
      {gesture === 'telefon' && (
        <g>
          <rect x="126" y="52" width="13" height="26" rx="3" fill={FILL2} stroke={LIGHT} strokeWidth="2.2" transform="rotate(14 132 65)" />
          <path d="M146 50 Q154 62 146 74" stroke={LIGHT} strokeWidth="2.2" fill="none" strokeLinecap="round" opacity="0.9" />
        </g>
      )}
      {/* Geste: Herz */}
      {gesture === 'herz' && (
        <path
          className="av-heart"
          d="M100 152 C92 140 78 144 78 156 C78 166 90 172 100 180 C110 172 122 166 122 156 C122 144 108 140 100 152 Z"
          fill="rgba(255,107,129,0.35)"
          stroke="#ff6b81"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
      )}
      {/* Geste: Nachdenken */}
      {gesture === 'denken' && (
        <g className="av-dots" fill={LIGHT}>
          <circle cx="142" cy="40" r="4" />
          <circle cx="156" cy="32" r="5" />
          <circle cx="172" cy="22" r="6" />
        </g>
      )}
    </g>
  );
}

export function AvatarFigure({ figure, speaking = false, gesture = 'ruhig', stepNumber, size = 140 }: AvatarFigureProps) {
  if (figure === 'aus') return null;
  const showStep = gesture === 'schritt' && stepNumber != null;
  return (
    <div className="av-root" style={{ width: size }} role="img" aria-label={`Jarvis-Begleiter (${figure})${gesture !== 'ruhig' ? `, Geste: ${gesture}` : ''}`}>
      <style>{CSS}</style>
      <svg viewBox="0 0 200 240" width={size} height={(size * 240) / 200} aria-hidden="true">
        <ellipse cx="100" cy="230" rx="52" ry="7" fill="rgba(41,211,255,0.14)" />
        <Figure figure={figure} speaking={speaking} gesture={gesture} />
        {/* Warn-Dreieck */}
        {gesture === 'warnung' && (
          <g>
            <path d="M164 96 L182 128 L146 128 Z" fill="rgba(245,165,36,0.22)" stroke="#f5a524" strokeWidth="3" strokeLinejoin="round" />
            <text x="164" y="122" textAnchor="middle" fontSize="22" fontWeight="bold" fill="#f5a524">!</text>
          </g>
        )}
        {/* Große Schritt-Zahl */}
        {showStep && (
          <g className="av-badge">
            <circle cx="162" cy="42" r="26" fill="rgba(41,211,255,0.18)" stroke={LIGHT} strokeWidth="3" />
            <text x="162" y="54" textAnchor="middle" fontSize="32" fontWeight="bold" fill={LIGHT}>{stepNumber}</text>
          </g>
        )}
        {gesture === 'schritt' && stepNumber == null && (
          <g className="av-badge">
            <circle cx="162" cy="42" r="26" fill="rgba(41,211,255,0.18)" stroke={LIGHT} strokeWidth="3" />
            <text x="162" y="52" textAnchor="middle" fontSize="22" fontWeight="bold" fill={LIGHT}>→</text>
          </g>
        )}
      </svg>
    </div>
  );
}
