import { describe, expect, it } from 'vitest';
import {
  JARVIS_AGENTS,
  NETWORK_CORE_ID,
  NETWORK_RADIUS,
  buildNetwork,
  classifyStepStatus,
  layoutNetwork,
  networkEdges,
  nodePulse,
} from '../src/shared/agentNetwork';

const AGENT_IDS = ['recherche', 'lernen', 'video', 'pc', 'schreiben', 'programmieren', 'notfall'];

describe('layoutNetwork', () => {
  it('Kern liegt bei (0,0) und alle 7 Agenten auf dem Kreisradius 0.72', () => {
    const { core, nodes } = layoutNetwork(AGENT_IDS);
    expect(core).toEqual({ x: 0, y: 0 });
    expect(nodes).toHaveLength(7);
    for (const n of nodes) {
      expect(Math.hypot(n.x, n.y)).toBeCloseTo(NETWORK_RADIUS, 10);
      expect(Math.abs(n.x)).toBeLessThanOrEqual(1);
      expect(Math.abs(n.y)).toBeLessThanOrEqual(1);
    }
  });

  it('erster Agent oben (0,-0.72), Reihenfolge bleibt, deterministisch', () => {
    const a = layoutNetwork(AGENT_IDS);
    const b = layoutNetwork(AGENT_IDS);
    expect(a).toEqual(b);
    expect(a.nodes.map((n) => n.id)).toEqual(AGENT_IDS);
    expect(a.nodes[0]!.x).toBeCloseTo(0, 10);
    expect(a.nodes[0]!.y).toBeCloseTo(-NETWORK_RADIUS, 10);
  });

  it('leere Liste → keine Knoten; doppelte IDs nur einmal', () => {
    expect(layoutNetwork([]).nodes).toEqual([]);
    expect(layoutNetwork(['pc', 'pc', 'video']).nodes.map((n) => n.id)).toEqual(['pc', 'video']);
  });

  it('JARVIS_AGENTS enthält die 7 echten Agenten aus agentTeam.ts', () => {
    expect(JARVIS_AGENTS.map((a) => a.id)).toEqual(AGENT_IDS);
    expect(JARVIS_AGENTS.find((a) => a.id === 'pc')!.label).toBe('PC-Agent');
  });
});

describe('networkEdges', () => {
  it('7 Agenten → 7 Kern-Kanten + 7 Ring-Kanten = 14', () => {
    const { nodes } = layoutNetwork(AGENT_IDS);
    const edges = networkEdges(nodes);
    expect(edges).toHaveLength(14);
    expect(edges.filter((e) => e.from === NETWORK_CORE_ID)).toHaveLength(7);
    expect(edges).toContainEqual({ from: 'recherche', to: 'lernen' });
    expect(edges).toContainEqual({ from: 'notfall', to: 'recherche' }); // Ring schließt sich
  });

  it('Sonderfälle: 0 Agenten → 0 Kanten, 1 → 1, 2 → 3 (nur eine Ring-Kante)', () => {
    expect(networkEdges([])).toEqual([]);
    expect(networkEdges(layoutNetwork(['pc']).nodes)).toEqual([{ from: 'core', to: 'pc' }]);
    expect(networkEdges(layoutNetwork(['pc', 'video']).nodes)).toHaveLength(3);
  });
});

describe('nodePulse', () => {
  it('working pulsiert stark im Bereich 0.6..1', () => {
    for (let t = 0; t < 3; t += 0.05) {
      const v = nodePulse('working', t);
      expect(v).toBeGreaterThanOrEqual(0.6);
      expect(v).toBeLessThanOrEqual(1);
    }
    expect(nodePulse('working', 0)).toBeCloseTo(0.8, 10);
  });

  it('waiting-approval atmet langsam im Bereich 0.3..0.7', () => {
    for (let t = 0; t < 5; t += 0.05) {
      const v = nodePulse('waiting-approval', t);
      expect(v).toBeGreaterThanOrEqual(0.3);
      expect(v).toBeLessThanOrEqual(0.7);
    }
  });

  it('done: kurz hell (t=0 → 1), dann ruhig Richtung 0.25', () => {
    expect(nodePulse('done', 0)).toBeCloseTo(1, 10);
    expect(nodePulse('done', 1)).toBeLessThan(nodePulse('done', 0));
    expect(nodePulse('done', 5)).toBeCloseTo(0.25, 2);
    expect(nodePulse('done', -2)).toBeCloseTo(1, 10); // negative Zeit wird auf 0 begrenzt
  });

  it('idle konstant 0.15, error blinkt schnell zwischen 1 und 0.15', () => {
    expect(nodePulse('idle', 0)).toBe(0.15);
    expect(nodePulse('idle', 123)).toBe(0.15);
    expect(nodePulse('error', 0)).toBe(1);
    expect(nodePulse('error', 0.3)).toBe(0.15);
    expect(nodePulse('error', 0.6)).toBe(1);
  });

  it('deterministisch und robust gegen NaN-Zeit', () => {
    expect(nodePulse('working', 1.234)).toBe(nodePulse('working', 1.234));
    expect(nodePulse('working', Number.NaN)).toBeCloseTo(0.8, 10);
  });
});

describe('classifyStepStatus (echte Status aus agentTeam.ts)', () => {
  it('erkennt laeuft / wartet-auf-freigabe / erledigt / fehlgeschlagen / offen', () => {
    expect(classifyStepStatus('laeuft')).toBe('working');
    expect(classifyStepStatus('wartet-auf-freigabe')).toBe('waiting');
    expect(classifyStepStatus('erledigt')).toBe('done');
    expect(classifyStepStatus('fehlgeschlagen')).toBe('error');
    expect(classifyStepStatus('abgebrochen')).toBe('error');
    expect(classifyStepStatus('geplant')).toBe('idle');
    expect(classifyStepStatus('offen')).toBe('idle');
  });

  it('erkennt englische Entsprechungen und approval/freigabe-Teilstrings', () => {
    expect(classifyStepStatus('running')).toBe('working');
    expect(classifyStepStatus('pending-approval')).toBe('waiting');
    expect(classifyStepStatus('WAITING-FOR-APPROVAL')).toBe('waiting');
    expect(classifyStepStatus('completed')).toBe('done');
    expect(classifyStepStatus('failed')).toBe('error');
    expect(classifyStepStatus('')).toBe('idle');
  });
});

describe('buildNetwork', () => {
  const agents = JARVIS_AGENTS;

  it('laufender Schritt → working mit taskLabel = Schritt-Titel', () => {
    const net = buildNetwork(agents, [
      { agentId: 'recherche', status: 'laeuft', title: 'Web-Recherche zu Hypoglykämie' },
    ], 0);
    const node = net.nodes.find((n) => n.id === 'recherche')!;
    expect(node.state).toBe('working');
    expect(node.taskLabel).toBe('Web-Recherche zu Hypoglykämie');
    expect(node.pulse).toBeCloseTo(0.8, 10);
    expect(net.nodes.find((n) => n.id === 'lernen')!.state).toBe('idle');
    expect(net.edges).toHaveLength(14);
    expect(net.core).toEqual({ x: 0, y: 0 });
  });

  it('wartet-auf-freigabe → waiting-approval (PC-Agent), mit Titel', () => {
    const net = buildNetwork(agents, [
      { agentId: 'pc', status: 'wartet-auf-freigabe', title: 'Ordner öffnen' },
    ], 0);
    const node = net.nodes.find((n) => n.id === 'pc')!;
    expect(node.state).toBe('waiting-approval');
    expect(node.taskLabel).toBe('Ordner öffnen');
  });

  it('alle Schritte erledigt → done, ohne taskLabel', () => {
    const net = buildNetwork(agents, [
      { agentId: 'lernen', status: 'erledigt', title: 'Quiz erstellt' },
      { agentId: 'lernen', status: 'erledigt', title: 'Karten erstellt' },
    ], 10);
    const node = net.nodes.find((n) => n.id === 'lernen')!;
    expect(node.state).toBe('done');
    expect(node.taskLabel).toBeUndefined();
    expect(node.pulse).toBeCloseTo(0.25, 2);
  });

  it('fehlgeschlagener Schritt → error und schlägt done/working', () => {
    const net = buildNetwork(agents, [
      { agentId: 'video', status: 'erledigt', title: 'Schnitt ok' },
      { agentId: 'video', status: 'fehlgeschlagen', title: 'Export gescheitert' },
    ], 0);
    expect(net.nodes.find((n) => n.id === 'video')!.state).toBe('error');
  });

  it('Priorität: waiting-approval schlägt working, geplante Schritte bleiben idle', () => {
    const net = buildNetwork(agents, [
      { agentId: 'programmieren', status: 'laeuft', title: 'Code schreiben' },
      { agentId: 'programmieren', status: 'wartet-auf-freigabe', title: 'Veröffentlichen?' },
      { agentId: 'schreiben', status: 'geplant', title: 'Brief entwerfen' },
    ], 0);
    expect(net.nodes.find((n) => n.id === 'programmieren')!.state).toBe('waiting-approval');
    expect(net.nodes.find((n) => n.id === 'schreiben')!.state).toBe('idle');
  });

  it('ohne Schritte sind alle Knoten idle mit Puls 0.15 und echten Labels/Icons', () => {
    const net = buildNetwork(agents, [], 2);
    expect(net.nodes).toHaveLength(7);
    expect(net.nodes.every((n) => n.state === 'idle' && n.pulse === 0.15)).toBe(true);
    expect(net.nodes.find((n) => n.id === 'notfall')).toMatchObject({ label: 'Notfall-Agent', icon: '🚑' });
  });

  it('Knoten liegen auf dem Layout-Kreis und unbekannte Agenten-Schritte werden ignoriert', () => {
    const net = buildNetwork(agents, [{ agentId: 'gibts-nicht', status: 'laeuft' }], 0);
    for (const n of net.nodes) expect(Math.hypot(n.x, n.y)).toBeCloseTo(NETWORK_RADIUS, 10);
    expect(net.nodes.every((n) => n.state === 'idle')).toBe(true);
  });
});
