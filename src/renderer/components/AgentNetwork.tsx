// 1.2.0 (Phase 7): Agenten-Netzwerk – die 7 Agenten als leuchtende Knoten um den Jarvis-Kern.
// Rein visuell auf Basis der echten Board-Daten (buildNetwork aus Shared-Logik).
import { useEffect, useState } from 'react';
import { buildNetwork } from '../../shared/agentNetwork';
import type { TeamBoardView } from '../../shared/types';

const STATE_COLOR: Record<string, string> = {
  idle: '#64748b',
  working: '#38bdf8',
  done: '#34d399',
  'waiting-approval': '#fbbf24',
  error: '#f87171'
};

const STATE_LABEL: Record<string, string> = {
  idle: 'bereit',
  working: 'arbeitet …',
  done: 'fertig',
  'waiting-approval': 'wartet auf deine Freigabe',
  error: 'Fehler'
};

export function AgentNetwork({ board }: { board: TeamBoardView }) {
  const [time, setTime] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setTime(performance.now() / 1000), 120);
    return () => window.clearInterval(id);
  }, []);

  const agents = board.cards.map((c) => ({ id: c.agentId, label: c.name, icon: c.emoji }));
  const steps = board.tasks.flatMap((t) => t.schritte.map((s) => ({ agentId: s.agentId, status: s.status, title: s.beschreibung })));
  const net = buildNetwork(agents, steps, time);

  const W = 640;
  const H = 340;
  const px = (x: number) => W / 2 + x * (W / 2 - 60);
  const py = (y: number) => H / 2 - y * (H / 2 - 40);
  const pos = new Map(net.nodes.map((n) => [n.id, n]));
  pos.set('core', { id: 'core', label: 'Jarvis', icon: '◉', x: net.core.x, y: net.core.y, state: 'working', pulse: 0.8 });

  return (
    <div className="card" style={{ padding: 10, marginBottom: 10 }}>
      <div className="hint" style={{ marginBottom: 4 }}>
        🕸️ Agenten-Netzwerk – aktive Agenten leuchten und zeigen ihre Aufgabe. Alles echt aus dem Team-Board.
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Agenten-Netzwerk">
        {net.edges.map((e, i) => {
          const a = pos.get(e.from);
          const b = pos.get(e.to);
          if (!a || !b) return null;
          const active = a.state === 'working' || b.state === 'working';
          return (
            <line
              key={i}
              x1={px(a.x)}
              y1={py(a.y)}
              x2={px(b.x)}
              y2={py(b.y)}
              stroke={active ? '#38bdf8' : '#334155'}
              strokeWidth={active ? 1.6 : 1}
              opacity={active ? 0.75 : 0.5}
            />
          );
        })}
        <circle cx={px(net.core.x)} cy={py(net.core.y)} r={26} fill="#0ea5e9" opacity={0.9} />
        <text x={px(net.core.x)} y={py(net.core.y) + 5} textAnchor="middle" fontSize={15} fill="#fff">
          ◉
        </text>
        <text x={px(net.core.x)} y={py(net.core.y) + 44} textAnchor="middle" fontSize={12} fill="#e2e8f0">
          Jarvis
        </text>
        {net.nodes.map((n) => (
          <g key={n.id}>
            <circle cx={px(n.x)} cy={py(n.y)} r={13 + n.pulse * 6} fill={STATE_COLOR[n.state] ?? '#64748b'} opacity={0.25 + n.pulse * 0.4} />
            <circle cx={px(n.x)} cy={py(n.y)} r={13} fill="#0f172a" stroke={STATE_COLOR[n.state] ?? '#64748b'} strokeWidth={2} />
            <text x={px(n.x)} y={py(n.y) + 5} textAnchor="middle" fontSize={13}>
              {n.icon}
            </text>
            <text x={px(n.x)} y={py(n.y) + 30} textAnchor="middle" fontSize={11} fill="#e2e8f0">
              {n.label}
            </text>
            <text x={px(n.x)} y={py(n.y) + 44} textAnchor="middle" fontSize={9} fill="#94a3b8">
              {STATE_LABEL[n.state] ?? n.state}
            </text>
            {n.taskLabel && n.state === 'working' && (
              <text x={px(n.x)} y={py(n.y) - 22} textAnchor="middle" fontSize={9} fill="#7dd3fc">
                {n.taskLabel.slice(0, 42)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}
