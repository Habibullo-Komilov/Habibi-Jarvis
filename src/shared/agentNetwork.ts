/**
 * Agenten-Netzwerk-Visual (Phase 7, v1.2.0) für Habibi Jarvis.
 * Reine Geometrie und Zustandsableitung: Die 7 Agenten aus dem
 * Agenten-Team (Phase 6) stehen als Knoten auf einem Kreis um den
 * Jarvis-Kern, Kanten verbinden Kern→Agent und die Nachbarn im Ring.
 * Der Knoten-Zustand kommt ehrlich aus den echten Schritt-Status
 * (`StepStatus` aus agentTeam.ts): laeuft → working,
 * wartet-auf-freigabe → waiting-approval, erledigt → done,
 * fehlgeschlagen/abgebrochen → error, sonst idle.
 * Keine Framework-Importe – der Renderer zeichnet nur die Daten.
 */

export interface NetworkNode {
  id: string;
  label: string;
  icon: string;
  /** Normiert -1..1 (Kern bei 0,0). */
  x: number;
  y: number;
  state: 'idle' | 'working' | 'done' | 'waiting-approval' | 'error';
  /** Titel des aktuellen Schritts (bei working / waiting-approval). */
  taskLabel?: string;
  /** Puls-Stärke 0..1 für die Animation. */
  pulse: number;
}

export type NetworkNodeState = NetworkNode['state'];

/** ID des Kern-Knotens (Jarvis selbst) in den Kanten. */
export const NETWORK_CORE_ID = 'core';

/** Kreisradius der Agenten um den Kern (normiert). */
export const NETWORK_RADIUS = 0.72;

/**
 * Die echten 7 Agenten aus agentTeam.ts (AGENTS) mit Anzeige-Label
 * und Emoji – damit Renderer und Tests dieselben IDs benutzen.
 */
export const JARVIS_AGENTS: { id: string; label: string; icon: string }[] = [
  { id: 'recherche', label: 'Recherche-Agent', icon: '🔍' },
  { id: 'lernen', label: 'Lern-Agent', icon: '📚' },
  { id: 'video', label: 'Video-Agent', icon: '🎬' },
  { id: 'pc', label: 'PC-Agent', icon: '🖥️' },
  { id: 'schreiben', label: 'Schreib-Agent', icon: '✍️' },
  { id: 'programmieren', label: 'Programmierer', icon: '⌨️' },
  { id: 'notfall', label: 'Notfall-Agent', icon: '🚑' },
];

/**
 * Agenten gleichmäßig auf einem Kreis um den Kern verteilen
 * (erster Agent oben, dann im Uhrzeigersinn). Deterministisch:
 * gleiche Eingabe → gleiches Layout. Doppelte IDs werden nur
 * einmal platziert.
 */
export function layoutNetwork(agentIds: string[]): {
  core: { x: number; y: number };
  nodes: { id: string; x: number; y: number }[];
} {
  const core = { x: 0, y: 0 };
  const unique = [...new Set(agentIds)];
  if (unique.length === 0) return { core, nodes: [] };
  const nodes = unique.map((id, i) => {
    const angle = -Math.PI / 2 + (i * 2 * Math.PI) / unique.length;
    return {
      id,
      x: NETWORK_RADIUS * Math.cos(angle),
      y: NETWORK_RADIUS * Math.sin(angle),
    };
  });
  return { core, nodes };
}

/**
 * Kanten des Netzwerks: Kern→jeder Agent plus Ring-Kanten zwischen
 * benachbarten Agenten. Bei 2 Agenten gibt es nur eine Ring-Kante
 * (sonst wäre es dieselbe Verbindung doppelt).
 */
export function networkEdges(
  nodes: { id: string; x: number; y: number }[],
): { from: string; to: string }[] {
  const edges: { from: string; to: string }[] = nodes.map((n) => ({
    from: NETWORK_CORE_ID,
    to: n.id,
  }));
  if (nodes.length === 2) {
    edges.push({ from: nodes[0]!.id, to: nodes[1]!.id });
  } else if (nodes.length > 2) {
    for (let i = 0; i < nodes.length; i++) {
      edges.push({ from: nodes[i]!.id, to: nodes[(i + 1) % nodes.length]!.id });
    }
  }
  return edges;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

/**
 * Puls-Stärke 0..1 je Zustand, deterministisch über `time` (Sekunden).
 * - working: starkes Pulsieren 0.6..1 (ca. 1,5 Hz)
 * - waiting-approval: langsames Atmen 0.3..0.7 (ca. 0,4 Hz)
 * - done: kurz hell, dann ruhig – `time` ist hier die Zeit seit dem
 *   Fertigwerden (relativ); bei 0 → 1.0, danach exponentiell auf 0.25
 * - idle: konstant 0.15
 * - error: schnelles Blinken (4 Hz, 1.0 / 0.15)
 */
export function nodePulse(state: NetworkNode['state'], time: number): number {
  const t = Number.isFinite(time) ? time : 0;
  switch (state) {
    case 'working':
      return clamp01(0.8 + 0.2 * Math.sin(t * 2 * Math.PI * 1.5));
    case 'waiting-approval':
      return clamp01(0.5 + 0.2 * Math.sin(t * 2 * Math.PI * 0.4));
    case 'done':
      return clamp01(0.25 + 0.75 * Math.exp(-Math.max(0, t) * 1.5));
    case 'error': {
      const phase = Math.floor(t * 4) % 2;
      return phase === 0 ? 1 : 0.15;
    }
    case 'idle':
    default:
      return 0.15;
  }
}

/** Deutsche Anzeige-Bezeichnung eines Knoten-Zustands. */
export function networkStateLabel(state: NetworkNodeState): string {
  return {
    idle: 'bereit',
    working: 'arbeitet',
    done: 'fertig',
    'waiting-approval': 'wartet auf Freigabe',
    error: 'Fehler',
  }[state];
}

type StepKind = 'working' | 'waiting' | 'done' | 'error' | 'idle';

const WORKING_STATUS = new Set([
  'laeuft', 'läuft', 'arbeitet', 'aktiv', 'running', 'working',
  'in-progress', 'in_progress', 'active',
]);
const DONE_STATUS = new Set([
  'erledigt', 'fertig', 'done', 'completed', 'complete', 'finished',
  'success', 'erfolgreich',
]);
const ERROR_STATUS = new Set([
  'fehlgeschlagen', 'fehler', 'abgebrochen', 'abgelehnt', 'error',
  'failed', 'failure', 'cancelled', 'canceled', 'rejected',
]);

/**
 * Einen Schritt-Status (echte Werte aus agentTeam.ts, dazu englische
 * Entsprechungen) in eine Netzwerk-Kategorie übersetzen.
 * Freigabe-Erkennung: Status enthält 'freigabe' oder 'approval'
 * (z. B. 'wartet-auf-freigabe' aus agentTeam.ts).
 */
export function classifyStepStatus(status: string): StepKind {
  const s = (status ?? '').trim().toLowerCase();
  if (!s) return 'idle';
  if (s.includes('freigabe') || s.includes('approval')) return 'waiting';
  if (s === 'wartet' || s === 'waiting') return 'waiting';
  if (WORKING_STATUS.has(s)) return 'working';
  if (DONE_STATUS.has(s)) return 'done';
  if (ERROR_STATUS.has(s)) return 'error';
  return 'idle'; // offen, geplant, open, planned, pending, bereit …
}

export interface NetworkStepInput {
  agentId: string;
  status: string;
  /** Schritt-Titel; alternativ `beschreibung` (echtes Feld aus agentTeam.ts). */
  title?: string;
  beschreibung?: string;
}

/**
 * Baut das komplette Netzwerk aus Agenten + Schritten.
 * Zustands-Ableitung je Agent (Priorität von oben):
 * Fehler → error; wartet auf Freigabe → waiting-approval (mit Titel);
 * laufender Schritt → working (taskLabel = Schritt-Titel);
 * alle Schritte erledigt → done; sonst idle.
 * `time` (Sekunden) speist den Puls; für done-Knoten ist es die
 * Zeit seit dem Fertigwerden, sonst eine laufende Uhr.
 */
export function buildNetwork(
  agents: { id: string; label: string; icon: string }[],
  steps: { agentId: string; status: string; title?: string }[],
  time: number,
): {
  core: { x: number; y: number };
  nodes: NetworkNode[];
  edges: { from: string; to: string }[];
} {
  const layout = layoutNetwork(agents.map((a) => a.id));
  const position = new Map(layout.nodes.map((n) => [n.id, n]));
  const stepsByAgent = new Map<string, NetworkStepInput[]>();
  for (const step of steps as NetworkStepInput[]) {
    const list = stepsByAgent.get(step.agentId) ?? [];
    list.push(step);
    stepsByAgent.set(step.agentId, list);
  }

  const nodes: NetworkNode[] = agents
    .filter((agent, i) => agents.findIndex((a) => a.id === agent.id) === i)
    .map((agent) => {
      const pos = position.get(agent.id) ?? { x: 0, y: 0 };
      const own = stepsByAgent.get(agent.id) ?? [];
      const kinds = own.map((s) => classifyStepStatus(s.status));

      let state: NetworkNodeState = 'idle';
      let taskLabel: string | undefined;
      if (kinds.includes('error')) {
        state = 'error';
      } else if (kinds.includes('waiting')) {
        state = 'waiting-approval';
        const waiting = own[kinds.indexOf('waiting')]!;
        taskLabel = waiting.title ?? waiting.beschreibung;
      } else if (kinds.includes('working')) {
        state = 'working';
        const running = own[kinds.indexOf('working')]!;
        taskLabel = running.title ?? running.beschreibung;
      } else if (own.length > 0 && kinds.every((k) => k === 'done')) {
        state = 'done';
      }

      return {
        id: agent.id,
        label: agent.label,
        icon: agent.icon,
        x: pos.x,
        y: pos.y,
        state,
        ...(taskLabel ? { taskLabel } : {}),
        pulse: nodePulse(state, time),
      };
    });

  return { core: layout.core, nodes, edges: networkEdges(layout.nodes) };
}
