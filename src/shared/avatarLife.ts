// 1.3.0 (Phase 8, Gruppe G): „Lebendige Jarvis-Figur im Büro“ – reine Logik (testbar).
//
// Die kleine Figur im HUD bekommt ein eigenes kleines Büro: Sie sitzt am
// Schreibtisch, steht auf, geht zum passenden Knopf, „drückt“ ihn sichtbar
// und wartet bei einer Freigabe-Karte geduldig daneben.
//
// WICHTIG (ehrliche Grenze): Die Figur ist nur eine sichtbare Begleitung.
// Die echte Aktion läuft immer über die vorhandenen, geprüften Funktionen
// in App.tsx. Die Figur kann keine Freigabe überspringen: Solange eine
// Freigabe aussteht (Zustand 'wait'), wird nichts ausgeführt und auch
// nichts als „Erledigt!“ behauptet. Wegfindung ist bewusst einfach:
// gerade Wege über die Boden-Linie, keine KI.
//
// Darstellung: renderer/AvatarOffice.tsx · Einbau: patches/phase8-groupG-notes.md

/** Zustände der Figur */
export type AvatarLifeMode =
  | 'idle' // steht ruhig an einer Zone
  | 'walk' // geht zu einer Zielzone
  | 'listen' // steht am Mikrofon und hört zu (Kopf zum Mikrofon)
  | 'think' // geht kurz auf und ab (Jarvis denkt nach)
  | 'act' // drückt sichtbar den Knopf an der Zone
  | 'wait' // wartet an der Freigabe-Karte (blockiert alles andere)
  | 'sit'; // sitzt am Schreibtisch/Stuhl

/** Zonen der Büro-Szene */
export type ZoneId =
  | 'desk' // Schreibtisch (Heimatplatz)
  | 'mic' // Mikrofon
  | 'team' // Agenten-Team
  | 'wissen' // Wissen / Examen
  | 'video' // Video-Werkbank
  | 'handy' // Handy-Steuerung
  | 'gebetszeiten' // Gebetszeiten
  | 'funktionen' // Funktionen / Einstellungen
  | 'chat' // Chat (allgemeine Befehle)
  | 'approval' // Freigabe-Karte
  | 'shelf' // Regal
  | 'chair'; // Stuhl

export interface ZoneInfo {
  id: ZoneId;
  /** Deutscher Name für das Zonen-Schild */
  name: string;
  /** Kleines Symbol für das Schild (Emoji, kein externes Asset) */
  icon: string;
  /** Normierte Position 0..1 (x = Mitte der Zone, y = Boden-Linie) */
  x: number;
  y: number;
}

/** Boden-Linie der Szene (normierte y-Koordinate) */
export const FLOOR_Y = 0.82;

export const ZONES: Record<ZoneId, ZoneInfo> = {
  shelf: { id: 'shelf', name: 'Regal', icon: '🗄️', x: 0.07, y: FLOOR_Y },
  desk: { id: 'desk', name: 'Schreibtisch', icon: '🖥️', x: 0.17, y: FLOOR_Y },
  chair: { id: 'chair', name: 'Stuhl', icon: '🪑', x: 0.23, y: FLOOR_Y },
  mic: { id: 'mic', name: 'Mikrofon', icon: '🎙', x: 0.32, y: FLOOR_Y },
  chat: { id: 'chat', name: 'Chat', icon: '💬', x: 0.42, y: FLOOR_Y },
  approval: { id: 'approval', name: 'Freigabe', icon: '✅', x: 0.51, y: FLOOR_Y },
  team: { id: 'team', name: 'Team', icon: '👥', x: 0.6, y: FLOOR_Y },
  wissen: { id: 'wissen', name: 'Wissen', icon: '📚', x: 0.69, y: FLOOR_Y },
  video: { id: 'video', name: 'Video', icon: '🎬', x: 0.78, y: FLOOR_Y },
  handy: { id: 'handy', name: 'Handy', icon: '📱', x: 0.86, y: FLOOR_Y },
  gebetszeiten: { id: 'gebetszeiten', name: 'Gebetszeiten', icon: '🕌', x: 0.92, y: FLOOR_Y },
  funktionen: { id: 'funktionen', name: 'Funktionen', icon: '⚙️', x: 0.97, y: FLOOR_Y },
};

export const ZONE_LIST: ZoneInfo[] = Object.values(ZONES);

/** Warum die Figur gerade geht – entscheidet, was bei Ankunft passiert */
export type WalkPurpose = 'command' | 'approval' | 'listen' | 'idle' | 'return';

export interface AvatarLifeState {
  /** Zone, an der die Figur gerade ist (bzw. von der sie losgeht) */
  zone: ZoneId;
  /** Normierte Position 0..1 */
  x: number;
  y: number;
  facing: 'left' | 'right';
  mode: AvatarLifeMode;
  /** Zielzone, solange die Figur geht */
  targetZone?: ZoneId;
  /** Kurzer Text für die Sprechblase (z. B. Jarvis spricht gerade) */
  speech?: string;
  /** Zeitpunkt (ms), seit dem der aktuelle Zustand läuft */
  sinceMs: number;
  /** Ruhe-Modus: Figur sitzt still, kein Idle-Verhalten */
  quiet: boolean;
  /** Grund des aktuellen Gangs (Ankunfts-Verhalten) */
  walkPurpose?: WalkPurpose;
  /** Zone, deren Aktion nach einer Freigabe noch aussteht */
  pendingZone?: ZoneId;
  /** true erst nach echtem 'action-done' – vorher nie „Erledigt!“ */
  completed: boolean;
  /** Richtung des Auf-und-ab-Gehens beim Nachdenken */
  paceDir: 1 | -1;
}

export type AvatarEvent =
  | { type: 'command'; target: ZoneId }
  | { type: 'listening' }
  | { type: 'thinking' }
  | { type: 'speaking'; text?: string }
  | { type: 'approval-needed' }
  | { type: 'approval-done' }
  | { type: 'idle-tick'; nowMs: number }
  | { type: 'quiet'; on: boolean }
  | { type: 'action-done' };

/** Wie lange die Drück-Animation sichtbar bleibt (ms) */
export const ACT_MS = 1400;
/** Nach erledigter Aktion: so lange am Ziel bleiben, dann Rückweg (ms) */
export const RETURN_AFTER_MS = 4000;
/** Idle-Verhalten startet frühestens nach so viel Ruhe (ms) */
export const IDLE_AFTER_MS = 15000;
/** Standard-Gehgeschwindigkeit (normierte Einheiten pro ms ≈ 0,22/s) */
export const DEFAULT_WALK_SPEED = 0.00022;
/** Halbe Breite des Auf-und-ab-Gehens beim Nachdenken */
export const PACE_RANGE = 0.045;
/** Periode eines Geh-Zyklus (ms) */
export const WALK_CYCLE_MS = 600;

const EPS = 0.0005;

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Startzustand: sitzend am Schreibtisch, Blick nach rechts ins Büro */
export function createAvatarLife(nowMs = 0): AvatarLifeState {
  return {
    zone: 'desk',
    x: ZONES.desk.x,
    y: FLOOR_Y,
    facing: 'right',
    mode: 'sit',
    sinceMs: nowMs,
    quiet: false,
    completed: false,
    paceDir: 1,
  };
}

const atZone = (s: AvatarLifeState, z: ZoneId): boolean =>
  Math.abs(s.x - ZONES[z].x) <= EPS && Math.abs(s.y - FLOOR_Y) <= EPS;

/** Gang zu einer Zone starten (oder sofort ankommen, wenn schon dort) */
function startWalk(
  s: AvatarLifeState,
  target: ZoneId,
  purpose: WalkPurpose,
  nowMs: number,
): AvatarLifeState {
  if (atZone(s, target)) return arrive({ ...s, targetZone: target, walkPurpose: purpose }, nowMs);
  return {
    ...s,
    mode: 'walk',
    targetZone: target,
    walkPurpose: purpose,
    facing: ZONES[target].x >= s.x ? 'right' : 'left',
    sinceMs: nowMs,
  };
}

/** Ankunft an der Zielzone: Verhalten je nach Gang-Grund */
function arrive(s: AvatarLifeState, nowMs: number): AvatarLifeState {
  const target = s.targetZone ?? s.zone;
  const base: AvatarLifeState = {
    ...s,
    zone: target,
    x: ZONES[target].x,
    y: FLOOR_Y,
    targetZone: undefined,
    sinceMs: nowMs,
  };
  switch (s.walkPurpose) {
    case 'approval':
      // An der Freigabe-Karte: sichtbar warten, nichts ausführen.
      return { ...base, mode: 'wait', walkPurpose: undefined, speech: undefined };
    case 'listen':
      return { ...base, mode: 'listen', walkPurpose: undefined };
    case 'idle':
      // Idle-Gang: am Regal umschauen (idle), am Stuhl/Schreibtisch hinsetzen.
      return {
        ...base,
        mode: target === 'chair' || target === 'desk' ? 'sit' : 'idle',
        walkPurpose: undefined,
      };
    case 'return':
      return { ...base, mode: 'sit', walkPurpose: undefined };
    case 'command':
    default:
      // Befehl: Knopf sichtbar drücken. Die echte Aktion macht App.tsx;
      // „Erledigt!“ gibt es erst nach 'action-done'.
      return { ...base, mode: 'act', walkPurpose: undefined, completed: false, speech: undefined };
  }
}

/**
 * Wegpunkte von einer Position zu einer Zone: erst auf die Boden-Linie,
 * dann geradeaus mit Zwischenpunkten. Alle Punkte liegen auf y = FLOOR_Y,
 * der letzte Punkt ist exakt die Zielzone. Bewusst einfach, keine KI.
 */
export function walkPath(
  from: { x: number; y: number },
  to: ZoneId | { x: number; y: number },
): { x: number; y: number }[] {
  const target = typeof to === 'string' ? ZONES[to] : to;
  const startX = clamp01(from.x);
  const endX = clamp01(target.x);
  const points: { x: number; y: number }[] = [{ x: startX, y: FLOOR_Y }];
  const dist = endX - startX;
  const steps = Math.max(0, Math.floor(Math.abs(dist) / 0.12));
  for (let i = 1; i <= steps; i++) {
    points.push({ x: startX + (dist * i) / (steps + 1), y: FLOOR_Y });
  }
  points.push({ x: endX, y: FLOOR_Y });
  return points;
}

/**
 * Figur um dtMs weiterbewegen (Gang oder Nachdenk-Auf-und-ab).
 * Erkennt die Ankunft und schaltet dann in den Ankunfts-Zustand.
 * In allen anderen Zuständen bleibt die Figur stehen.
 */
export function advanceWalk(
  state: AvatarLifeState,
  dtMs: number,
  speed: number = DEFAULT_WALK_SPEED,
  nowMs?: number,
): AvatarLifeState {
  if (dtMs <= 0) return state;
  const now = nowMs ?? state.sinceMs + dtMs;

  if (state.mode === 'think') {
    // Kurzes Auf-und-ab-Gehen um die aktuelle Zone.
    const center = ZONES[state.zone].x;
    let dir = state.paceDir;
    let x = state.x + dir * speed * 0.6 * dtMs;
    if (x > center + PACE_RANGE) {
      x = center + PACE_RANGE;
      dir = -1;
    } else if (x < center - PACE_RANGE) {
      x = center - PACE_RANGE;
      dir = 1;
    }
    return { ...state, x: clamp01(x), y: FLOOR_Y, paceDir: dir, facing: dir === 1 ? 'right' : 'left' };
  }

  if (state.mode !== 'walk' || !state.targetZone) return state;

  const path = walkPath({ x: state.x, y: state.y }, state.targetZone);
  let remaining = speed * dtMs;
  let x = state.x;
  for (let i = 1; i < path.length; i++) {
    const seg = Math.abs(path[i].x - path[i - 1].x);
    if (remaining >= seg) {
      remaining -= seg;
      x = path[i].x;
    } else {
      x = path[i - 1].x + Math.sign(path[i].x - path[i - 1].x) * remaining;
      remaining = 0;
      break;
    }
  }
  const targetX = ZONES[state.targetZone].x;
  if (Math.abs(x - targetX) <= EPS || remaining > 0) {
    return arrive({ ...state, x: targetX, y: FLOOR_Y }, now);
  }
  return {
    ...state,
    x: clamp01(x),
    y: FLOOR_Y,
    facing: targetX >= state.x ? 'right' : 'left',
  };
}

/** Deterministischer Zufalls-Wert 0..1 aus Seed + Zeitfenster (testbar) */
function seededPick(seed: number, windowIndex: number): number {
  let h = (seed | 0) ^ Math.imul(windowIndex | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h ^= h >>> 13;
  return ((h >>> 0) % 10000) / 10000;
}

export type IdleAction = 'shelf' | 'chair' | 'look' | 'desk';

/**
 * Ruhiges Idle-Verhalten nach längerer Untätigkeit: zum Regal gehen,
 * sich hinsetzen, umschauen oder zum Schreibtisch zurück.
 * Deterministisch über `seed` + Zeitfenster – gleicher Seed und gleiche
 * Zeit ergeben immer dieselbe Entscheidung. Im Ruhe-Modus: nichts.
 */
export function idleBehavior(
  state: AvatarLifeState,
  nowMs: number,
  seed = 1,
): AvatarLifeState {
  if (state.quiet) return state;
  if (state.mode !== 'idle' && state.mode !== 'sit') return state;
  if (nowMs - state.sinceMs < IDLE_AFTER_MS) return state;

  const windowIndex = Math.floor(nowMs / IDLE_AFTER_MS);
  const pick = seededPick(seed, windowIndex);
  const actions: IdleAction[] = ['shelf', 'look', 'chair', 'desk'];
  const action = actions[Math.min(actions.length - 1, Math.floor(pick * actions.length))];

  switch (action) {
    case 'look':
      // Nur umschauen: Blickrichtung wechseln, Zustand neu starten.
      return { ...state, facing: state.facing === 'right' ? 'left' : 'right', sinceMs: nowMs };
    case 'shelf':
      return state.zone === 'shelf'
        ? { ...state, sinceMs: nowMs }
        : startWalk(state, 'shelf', 'idle', nowMs);
    case 'chair':
      return state.zone === 'chair' && state.mode === 'sit'
        ? { ...state, sinceMs: nowMs }
        : startWalk(state, 'chair', 'idle', nowMs);
    case 'desk':
    default:
      return state.zone === 'desk' && state.mode === 'sit'
        ? { ...state, sinceMs: nowMs }
        : startWalk(state, 'desk', 'idle', nowMs);
  }
}

/** Zielzone aus einem deutschen Befehl erkennen (nur Anzeige, keine Aktion) */
export function zoneForCommand(text: string): ZoneId {
  const t = ` ${(text ?? '').toLowerCase()} `;
  if (/freigabe|erlaub|bestätig|bestaetig|genehmig/.test(t)) return 'approval';
  if (/gebetszeit|gebet|namaz|salah|moschee|fajr|maghrib/.test(t)) return 'gebetszeiten';
  if (/team|agenten|agent\b|aufgabe an/.test(t)) return 'team';
  if (/wissen|examen|prüfung|pruefung|karteikarte|lernen|lern|quiz|hypoglykämie|hypoglykaemie/.test(t)) return 'wissen';
  if (/video|film|reel|schneiden|werkbank/.test(t)) return 'video';
  if (/handy|smartphone|telefon steuern|phone/.test(t)) return 'handy';
  if (/mikrofon|hör zu|hoer zu|diktat|sprich mit mir/.test(t)) return 'mic';
  if (/regal|buch|bücher|buecher/.test(t)) return 'shelf';
  if (/schreibtisch|setz dich|geh an deinen platz|dein platz/.test(t)) return 'desk';
  if (/funktionen|einstellung|was kannst du|hilfe|menü|menue/.test(t)) return 'funktionen';
  return 'chat';
}

/**
 * Kurzer deutscher Text für die Sprechblase – ehrlich:
 * „Erledigt!“ nur nach echtem 'action-done', beim Warten steht das Warten da.
 */
export function speechBubbleFor(state: AvatarLifeState): string | undefined {
  switch (state.mode) {
    case 'wait':
      return 'Ich warte auf deine Freigabe.';
    case 'listen':
      return 'Ich höre zu …';
    case 'think':
      return 'Ich denke nach …';
    case 'act':
      return state.completed ? 'Erledigt!' : 'Einen Moment …';
    case 'walk':
      return undefined;
    case 'idle':
    case 'sit':
      if (state.completed) return 'Erledigt!';
      return state.speech;
    default:
      return state.speech;
  }
}

/**
 * Zustandsmaschine: Ereignis anwenden und neuen Zustand liefern.
 * Freigabe-Regel: Während 'wait' (oder auf dem Weg zur Freigabe-Karte)
 * kann kein Befehl und kein 'action-done' die Figur zum Ausführen bringen –
 * erst 'approval-done' löst das Drücken aus.
 */
export function avatarStep(
  state: AvatarLifeState,
  event: AvatarEvent,
  nowMs: number,
): AvatarLifeState {
  const waitingForApproval =
    state.mode === 'wait' || (state.mode === 'walk' && state.walkPurpose === 'approval');

  switch (event.type) {
    case 'command': {
      if (waitingForApproval) {
        // Freigabe steht aus: Befehl nur vormerken, nichts ausführen.
        return { ...state, pendingZone: event.target };
      }
      if (state.quiet) return state; // Ruhe-Modus: Figur bleibt sitzen
      return startWalk(
        { ...state, completed: false, speech: undefined, pendingZone: undefined },
        event.target,
        'command',
        nowMs,
      );
    }

    case 'listening': {
      if (waitingForApproval || state.mode === 'act') return state;
      if (state.quiet) {
        // Ruhe-Modus: sitzen bleiben, nur den Kopf Richtung Mikrofon drehen.
        return { ...state, facing: ZONES.mic.x >= state.x ? 'right' : 'left' };
      }
      if (atZone(state, 'mic')) {
        return { ...state, mode: 'listen', zone: 'mic', facing: 'right', sinceMs: nowMs };
      }
      // Zum Mikrofon gehen; bei Ankunft wird daraus 'listen'.
      return startWalk({ ...state, speech: undefined }, 'mic', 'listen', nowMs);
    }

    case 'thinking': {
      if (waitingForApproval || state.mode === 'act') return state;
      if (state.quiet) return state; // Ruhe-Modus: kein Auf-und-ab-Gehen
      return {
        ...state,
        mode: 'think',
        targetZone: undefined,
        walkPurpose: undefined,
        paceDir: state.facing === 'right' ? 1 : -1,
        sinceMs: nowMs,
      };
    }

    case 'speaking': {
      // Jarvis spricht: Text in die Blase; Gang/Warten laufen weiter.
      if (state.mode === 'walk' || state.mode === 'wait') {
        return { ...state, speech: event.text ?? state.speech };
      }
      return {
        ...state,
        mode: state.mode === 'sit' ? 'sit' : 'idle',
        speech: event.text,
        sinceMs: nowMs,
      };
    }

    case 'approval-needed': {
      if (state.mode === 'wait') return state;
      const pending = state.targetZone ?? state.pendingZone ?? state.zone;
      return startWalk({ ...state, pendingZone: pending, completed: false }, 'approval', 'approval', nowMs);
    }

    case 'approval-done': {
      if (!waitingForApproval) return state;
      // Freigabe da: jetzt erst sichtbar drücken (echte Aktion macht App.tsx).
      return {
        ...state,
        mode: 'act',
        zone: 'approval',
        x: ZONES.approval.x,
        y: FLOOR_Y,
        targetZone: undefined,
        walkPurpose: undefined,
        completed: false,
        speech: undefined,
        sinceMs: nowMs,
      };
    }

    case 'action-done': {
      // Ohne Freigabe gibt es kein „fertig“ – Warten bleibt Warten.
      if (waitingForApproval) return state;
      if (state.mode !== 'act') return state;
      return { ...state, mode: 'idle', completed: true, pendingZone: undefined, sinceMs: nowMs };
    }

    case 'quiet': {
      if (event.on) {
        if (waitingForApproval || state.mode === 'act') {
          // Freigabe/Drücken nicht abbrechen – Ruhe gilt danach.
          return { ...state, quiet: true };
        }
        const seated: AvatarLifeState = { ...state, quiet: true, speech: undefined, completed: false };
        if (atZone(seated, 'desk') || atZone(seated, 'chair')) {
          return { ...seated, mode: 'sit', targetZone: undefined, walkPurpose: undefined, sinceMs: nowMs };
        }
        return startWalk(seated, 'desk', 'return', nowMs);
      }
      return { ...state, quiet: false, sinceMs: nowMs };
    }

    case 'idle-tick': {
      const now = event.nowMs;
      if (state.mode === 'act' && now - state.sinceMs >= ACT_MS) {
        // Drück-Animation vorbei. Ohne 'action-done' kein „Erledigt!“.
        return { ...state, mode: 'idle', sinceMs: now };
      }
      if (state.quiet) return state;
      if (
        state.mode === 'idle' &&
        state.completed &&
        state.zone !== 'desk' &&
        now - state.sinceMs >= RETURN_AFTER_MS
      ) {
        return startWalk({ ...state, completed: false, speech: undefined }, 'desk', 'return', now);
      }
      return idleBehavior(state, now);
    }

    default:
      return state;
  }
}

export interface WalkCycle {
  /** Winkel in Grad (positiv = nach vorn) */
  legLeft: number;
  legRight: number;
  armLeft: number;
  armRight: number;
  /** Auf-und-ab-Höhe in px (0 = Boden) */
  bob: number;
}

/**
 * Geh-Animation: Sinus-Winkel für Beine/Arme + Wipp-Höhe.
 * Periodisch mit WALK_CYCLE_MS; im Stillstand (moving=false) alles 0.
 */
export function walkCycle(tMs: number, moving = true): WalkCycle {
  if (!moving) return { legLeft: 0, legRight: 0, armLeft: 0, armRight: 0, bob: 0 };
  const t = ((tMs % WALK_CYCLE_MS) + WALK_CYCLE_MS) % WALK_CYCLE_MS;
  const phase = (t / WALK_CYCLE_MS) * Math.PI * 2;
  const s = Math.sin(phase);
  return {
    legLeft: s * 28,
    legRight: -s * 28,
    armLeft: -s * 20,
    armRight: s * 20,
    bob: Math.abs(Math.cos(phase)) * 2.5,
  };
}
