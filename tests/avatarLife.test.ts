import { describe, expect, it } from 'vitest';
import {
  ACT_MS,
  FLOOR_Y,
  IDLE_AFTER_MS,
  RETURN_AFTER_MS,
  WALK_CYCLE_MS,
  ZONES,
  advanceWalk,
  avatarStep,
  createAvatarLife,
  idleBehavior,
  speechBubbleFor,
  walkCycle,
  walkPath,
  zoneForCommand,
  type AvatarLifeState,
} from '../src/shared/avatarLife';

/** Figur so lange laufen lassen, bis sie ankommt (max. 20 s) */
function walkUntilArrived(s: AvatarLifeState, startMs = 0): AvatarLifeState {
  let cur = s;
  for (let t = 0; t < 20000 && cur.mode === 'walk'; t += 100) {
    cur = advanceWalk(cur, 100, undefined, startMs + t + 100);
  }
  return cur;
}

describe('createAvatarLife', () => {
  it('startet sitzend am Schreibtisch', () => {
    const s = createAvatarLife(1000);
    expect(s.mode).toBe('sit');
    expect(s.zone).toBe('desk');
    expect(s.x).toBe(ZONES.desk.x);
    expect(s.y).toBe(FLOOR_Y);
    expect(s.facing).toBe('right');
    expect(s.sinceMs).toBe(1000);
    expect(s.quiet).toBe(false);
    expect(s.completed).toBe(false);
  });

  it('alle Zonen liegen auf der Boden-Linie und im Rahmen 0..1', () => {
    for (const z of Object.values(ZONES)) {
      expect(z.y).toBe(FLOOR_Y);
      expect(z.x).toBeGreaterThanOrEqual(0);
      expect(z.x).toBeLessThanOrEqual(1);
    }
  });
});

describe('command -> walk -> act -> idle', () => {
  it('Befehl startet den Gang zur Zielzone', () => {
    const s = avatarStep(createAvatarLife(0), { type: 'command', target: 'video' }, 0);
    expect(s.mode).toBe('walk');
    expect(s.targetZone).toBe('video');
    expect(s.facing).toBe('right');
  });

  it('Gang nach links dreht die Blickrichtung', () => {
    const s = avatarStep(createAvatarLife(0), { type: 'command', target: 'shelf' }, 0);
    expect(s.mode).toBe('walk');
    expect(s.facing).toBe('left');
  });

  it('advanceWalk bewegt die Figur Richtung Ziel', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'command', target: 'handy' }, 0);
    const s1 = advanceWalk(s0, 500);
    expect(s1.x).toBeGreaterThan(s0.x);
    expect(s1.x).toBeLessThan(ZONES.handy.x);
    expect(s1.mode).toBe('walk');
  });

  it('Ankunft führt zu act (Knopf drücken) an der Zielzone', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'command', target: 'team' }, 0);
    const s1 = walkUntilArrived(s0);
    expect(s1.mode).toBe('act');
    expect(s1.zone).toBe('team');
    expect(s1.x).toBe(ZONES.team.x);
    expect(s1.targetZone).toBeUndefined();
  });

  it('Befehl an die eigene Zone drückt sofort ohne Gang', () => {
    const s = avatarStep(createAvatarLife(0), { type: 'command', target: 'desk' }, 0);
    expect(s.mode).toBe('act');
    expect(s.zone).toBe('desk');
  });

  it('act ohne action-done behauptet nie „Erledigt!“', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'command', target: 'wissen' }, 0);
    const s1 = walkUntilArrived(s0, 0);
    expect(speechBubbleFor(s1)).not.toBe('Erledigt!');
    const s2 = avatarStep(s1, { type: 'idle-tick', nowMs: s1.sinceMs + ACT_MS }, s1.sinceMs + ACT_MS);
    expect(s2.mode).toBe('idle');
    expect(speechBubbleFor(s2)).not.toBe('Erledigt!');
  });

  it('action-done macht aus act ein ehrliches „Erledigt!“', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'command', target: 'wissen' }, 0);
    const s1 = walkUntilArrived(s0, 0);
    const s2 = avatarStep(s1, { type: 'action-done' }, 5000);
    expect(s2.mode).toBe('idle');
    expect(s2.completed).toBe(true);
    expect(speechBubbleFor(s2)).toBe('Erledigt!');
  });

  it('nach erledigter Aktion geht die Figur nach RETURN_AFTER_MS zurück zum Schreibtisch', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'command', target: 'video' }, 0);
    const s1 = walkUntilArrived(s0, 0);
    const s2 = avatarStep(s1, { type: 'action-done' }, 5000);
    const early = avatarStep(s2, { type: 'idle-tick', nowMs: 5000 + RETURN_AFTER_MS - 1 }, 0);
    expect(early.mode).toBe('idle');
    const back = avatarStep(s2, { type: 'idle-tick', nowMs: 5000 + RETURN_AFTER_MS }, 0);
    expect(back.mode).toBe('walk');
    expect(back.targetZone).toBe('desk');
    const home = walkUntilArrived(back, 10000);
    expect(home.mode).toBe('sit');
    expect(home.zone).toBe('desk');
  });

  it('advanceWalk tut nichts im Stillstand (sit/idle/wait)', () => {
    const sit = createAvatarLife(0);
    expect(advanceWalk(sit, 1000)).toEqual(sit);
  });
});

describe('Freigabe (approval)', () => {
  it('approval-needed schickt die Figur zur Freigabe-Karte und dann ins Warten', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'approval-needed' }, 0);
    expect(s0.mode).toBe('walk');
    expect(s0.targetZone).toBe('approval');
    const s1 = walkUntilArrived(s0, 0);
    expect(s1.mode).toBe('wait');
    expect(s1.zone).toBe('approval');
    expect(speechBubbleFor(s1)).toBe('Ich warte auf deine Freigabe.');
  });

  it('während wait führt kein Befehl zum Ausführen (Freigabe wird nicht übersprungen)', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'approval-needed' }, 0);
    const wait = walkUntilArrived(s0, 0);
    const after = avatarStep(wait, { type: 'command', target: 'handy' }, 9000);
    expect(after.mode).toBe('wait');
    expect(after.zone).toBe('approval');
    expect(after.pendingZone).toBe('handy'); // nur vorgemerkt
  });

  it('während wait gibt es kein action-done und kein „Erledigt!“', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'approval-needed' }, 0);
    const wait = walkUntilArrived(s0, 0);
    const after = avatarStep(wait, { type: 'action-done' }, 9000);
    expect(after.mode).toBe('wait');
    expect(after.completed).toBe(false);
    expect(speechBubbleFor(after)).not.toBe('Erledigt!');
  });

  it('erst approval-done löst das Drücken (act) aus', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'approval-needed' }, 0);
    const wait = walkUntilArrived(s0, 0);
    const act = avatarStep(wait, { type: 'approval-done' }, 12000);
    expect(act.mode).toBe('act');
    expect(act.zone).toBe('approval');
    expect(speechBubbleFor(act)).not.toBe('Erledigt!'); // erst nach action-done
    const done = avatarStep(act, { type: 'action-done' }, 13000);
    expect(speechBubbleFor(done)).toBe('Erledigt!');
  });

  it('approval-done ohne ausstehende Freigabe ändert nichts', () => {
    const s = createAvatarLife(0);
    expect(avatarStep(s, { type: 'approval-done' }, 100)).toEqual(s);
  });

  it('approval-needed während eines Gangs merkt sich die Zielzone', () => {
    const walking = avatarStep(createAvatarLife(0), { type: 'command', target: 'video' }, 0);
    const diverted = avatarStep(walking, { type: 'approval-needed' }, 500);
    expect(diverted.targetZone).toBe('approval');
    expect(diverted.pendingZone).toBe('video');
  });
});

describe('listening / thinking / speaking', () => {
  it('listening geht zum Mikrofon und hört dort zu', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'listening' }, 0);
    expect(s0.mode).toBe('walk');
    expect(s0.targetZone).toBe('mic');
    const s1 = walkUntilArrived(s0, 0);
    expect(s1.mode).toBe('listen');
    expect(s1.zone).toBe('mic');
    expect(speechBubbleFor(s1)).toBe('Ich höre zu …');
  });

  it('listening direkt am Mikrofon startet sofort ohne Gang', () => {
    const atMic: AvatarLifeState = { ...createAvatarLife(0), zone: 'mic', x: ZONES.mic.x, mode: 'idle' };
    const s = avatarStep(atMic, { type: 'listening' }, 100);
    expect(s.mode).toBe('listen');
  });

  it('thinking startet das Auf-und-ab-Gehen um die Zone', () => {
    const s0 = avatarStep(createAvatarLife(0), { type: 'thinking' }, 0);
    expect(s0.mode).toBe('think');
    expect(speechBubbleFor(s0)).toBe('Ich denke nach …');
    const s1 = advanceWalk(s0, 300);
    expect(s1.x).not.toBe(s0.x);
    expect(Math.abs(s1.x - ZONES.desk.x)).toBeLessThanOrEqual(0.045 + 1e-9);
  });

  it('Auf-und-ab-Gehen kehrt an den Rändern um', () => {
    let s = avatarStep(createAvatarLife(0), { type: 'thinking' }, 0);
    let sawLeft = false;
    for (let i = 0; i < 200; i++) {
      s = advanceWalk(s, 100);
      if (s.facing === 'left') sawLeft = true;
      expect(Math.abs(s.x - ZONES.desk.x)).toBeLessThanOrEqual(0.045 + 1e-9);
    }
    expect(sawLeft).toBe(true);
    expect(s.mode).toBe('think');
  });

  it('speaking setzt den Text in die Sprechblase', () => {
    const s = avatarStep(createAvatarLife(0), { type: 'speaking', text: 'Hallo Alex!' }, 100);
    expect(speechBubbleFor(s)).toBe('Hallo Alex!');
    expect(s.mode).toBe('sit');
  });

  it('speaking während eines Gangs unterbricht den Gang nicht', () => {
    const walking = avatarStep(createAvatarLife(0), { type: 'command', target: 'team' }, 0);
    const s = avatarStep(walking, { type: 'speaking', text: 'Ich gehe zum Team.' }, 200);
    expect(s.mode).toBe('walk');
    expect(s.targetZone).toBe('team');
  });
});

describe('Ruhe-Modus (quiet)', () => {
  it('quiet an setzt die Figur an den Schreibtisch (sit)', () => {
    const s = avatarStep(createAvatarLife(0), { type: 'quiet', on: true }, 100);
    expect(s.mode).toBe('sit');
    expect(s.quiet).toBe(true);
  });

  it('quiet an von unterwegs führt zurück an den Schreibtisch und sitzt dann', () => {
    const atVideo: AvatarLifeState = { ...createAvatarLife(0), zone: 'video', x: ZONES.video.x, mode: 'idle' };
    const s0 = avatarStep(atVideo, { type: 'quiet', on: true }, 100);
    expect(s0.mode).toBe('walk');
    expect(s0.targetZone).toBe('desk');
    const s1 = walkUntilArrived(s0, 100);
    expect(s1.mode).toBe('sit');
    expect(s1.zone).toBe('desk');
  });

  it('im Ruhe-Modus gibt es keine Idle-Bewegung', () => {
    const quietSit = avatarStep(createAvatarLife(0), { type: 'quiet', on: true }, 0);
    const later = idleBehavior(quietSit, IDLE_AFTER_MS * 5, 42);
    expect(later).toEqual(quietSit);
    const ticked = avatarStep(quietSit, { type: 'idle-tick', nowMs: IDLE_AFTER_MS * 5 }, 0);
    expect(ticked.mode).toBe('sit');
    expect(ticked.x).toBe(quietSit.x);
  });

  it('im Ruhe-Modus bleibt die Figur bei Befehlen sitzen', () => {
    const quietSit = avatarStep(createAvatarLife(0), { type: 'quiet', on: true }, 0);
    const s = avatarStep(quietSit, { type: 'command', target: 'handy' }, 500);
    expect(s.mode).toBe('sit');
    expect(s.zone).toBe('desk');
  });

  it('quiet aus erlaubt wieder Bewegung', () => {
    const quietSit = avatarStep(createAvatarLife(0), { type: 'quiet', on: true }, 0);
    const awake = avatarStep(quietSit, { type: 'quiet', on: false }, 100);
    expect(awake.quiet).toBe(false);
    const s = avatarStep(awake, { type: 'command', target: 'team' }, 200);
    expect(s.mode).toBe('walk');
  });
});

describe('zoneForCommand', () => {
  it('erkennt Team', () => {
    expect(zoneForCommand('Aufgabe: Team, recherchiere das Thema')).toBe('team');
  });
  it('erkennt Wissen/Examen', () => {
    expect(zoneForCommand('Prüfe mich fürs Examen')).toBe('wissen');
    expect(zoneForCommand('Was ist Hypoglykämie?')).toBe('wissen');
  });
  it('erkennt Video', () => {
    expect(zoneForCommand('Mach ein Video daraus')).toBe('video');
  });
  it('erkennt Handy', () => {
    expect(zoneForCommand('Steuere mein Handy')).toBe('handy');
  });
  it('erkennt Gebetszeiten', () => {
    expect(zoneForCommand('Wann sind die Gebetszeiten?')).toBe('gebetszeiten');
  });
  it('erkennt Funktionen', () => {
    expect(zoneForCommand('Zeig mir deine Funktionen')).toBe('funktionen');
  });
  it('erkennt Mikrofon und Freigabe', () => {
    expect(zoneForCommand('Hör zu, ich diktiere')).toBe('mic');
    expect(zoneForCommand('Bitte Freigabe prüfen')).toBe('approval');
  });
  it('Fallback ist chat', () => {
    expect(zoneForCommand('Erzähl mir etwas Schönes')).toBe('chat');
    expect(zoneForCommand('')).toBe('chat');
  });
});

describe('walkPath', () => {
  it('bleibt auf der Boden-Linie und endet exakt am Ziel', () => {
    const path = walkPath({ x: 0.1, y: 0.3 }, 'handy');
    for (const p of path) expect(p.y).toBe(FLOOR_Y);
    expect(path[path.length - 1]).toEqual({ x: ZONES.handy.x, y: FLOOR_Y });
  });

  it('läuft monoton Richtung Ziel (auch nach links)', () => {
    const right = walkPath({ x: 0.1, y: FLOOR_Y }, 'video');
    for (let i = 1; i < right.length; i++) expect(right[i].x).toBeGreaterThanOrEqual(right[i - 1].x);
    const left = walkPath({ x: 0.9, y: FLOOR_Y }, 'shelf');
    for (let i = 1; i < left.length; i++) expect(left[i].x).toBeLessThanOrEqual(left[i - 1].x);
    expect(left[left.length - 1].x).toBe(ZONES.shelf.x);
  });

  it('kurzer Weg hat Start und Ziel', () => {
    const path = walkPath({ x: ZONES.desk.x, y: FLOOR_Y }, 'chair');
    expect(path[0]).toEqual({ x: ZONES.desk.x, y: FLOOR_Y });
    expect(path[path.length - 1]).toEqual({ x: ZONES.chair.x, y: FLOOR_Y });
  });
});

describe('walkCycle', () => {
  it('ist periodisch', () => {
    for (const t of [0, 100, 250, 599]) {
      expect(walkCycle(t + WALK_CYCLE_MS)).toEqual(walkCycle(t));
    }
  });

  it('Beine schwingen gegenläufig, Arme entgegengesetzt', () => {
    const c = walkCycle(150);
    expect(c.legLeft).toBeCloseTo(-c.legRight, 9);
    expect(Math.sign(c.armLeft)).toBe(-Math.sign(c.legLeft));
    expect(Math.abs(c.legLeft)).toBeGreaterThan(0);
  });

  it('im Stillstand ist alles 0', () => {
    expect(walkCycle(300, false)).toEqual({ legLeft: 0, legRight: 0, armLeft: 0, armRight: 0, bob: 0 });
  });

  it('Winkel und Wipp-Höhe bleiben begrenzt', () => {
    for (let t = 0; t < 5000; t += 37) {
      const c = walkCycle(t);
      expect(Math.abs(c.legLeft)).toBeLessThanOrEqual(28);
      expect(Math.abs(c.armLeft)).toBeLessThanOrEqual(20);
      expect(c.bob).toBeGreaterThanOrEqual(0);
      expect(c.bob).toBeLessThanOrEqual(2.5);
    }
  });
});

describe('idleBehavior', () => {
  it('tut vor IDLE_AFTER_MS nichts', () => {
    const s = createAvatarLife(0);
    expect(idleBehavior(s, IDLE_AFTER_MS - 1, 7)).toEqual(s);
  });

  it('ist deterministisch: gleicher Seed + gleiche Zeit = gleiche Entscheidung', () => {
    const s = createAvatarLife(0);
    const a = idleBehavior(s, IDLE_AFTER_MS * 3, 123);
    const b = idleBehavior(s, IDLE_AFTER_MS * 3, 123);
    expect(a).toEqual(b);
  });

  it('verschiedene Seeds/Zeitfenster ergeben gültige Idle-Aktionen', () => {
    const s = createAvatarLife(0);
    const outcomes = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) {
      for (let w = 1; w <= 6; w++) {
        const r = idleBehavior(s, IDLE_AFTER_MS * w + 1, seed);
        outcomes.add(r.mode === 'walk' ? `walk:${r.targetZone}` : `stay:${r.facing}`);
        if (r.mode === 'walk') {
          expect(['shelf', 'chair', 'desk']).toContain(r.targetZone);
        }
      }
    }
    expect(outcomes.size).toBeGreaterThan(1); // nicht immer dasselbe
  });

  it('Idle-Gang ans Regal endet im Umschauen (idle am Regal)', () => {
    // Seed/Zeitfenster suchen, das den Regal-Gang wählt
    let walker: AvatarLifeState | undefined;
    for (let seed = 1; seed <= 50 && !walker; seed++) {
      const r = idleBehavior(createAvatarLife(0), IDLE_AFTER_MS * 2 + 1, seed);
      if (r.mode === 'walk' && r.targetZone === 'shelf') walker = r;
    }
    expect(walker).toBeDefined();
    const arrived = walkUntilArrived(walker!, 0);
    expect(arrived.mode).toBe('idle');
    expect(arrived.zone).toBe('shelf');
  });

  it('Idle-Verhalten greift nicht in walk/wait/act ein', () => {
    const walking = avatarStep(createAvatarLife(0), { type: 'command', target: 'team' }, 0);
    expect(idleBehavior(walking, IDLE_AFTER_MS * 10, 5)).toEqual(walking);
  });
});

describe('speechBubbleFor', () => {
  it('beim Gehen dezente Stille (keine Blase)', () => {
    const walking = avatarStep(createAvatarLife(0), { type: 'command', target: 'team' }, 0);
    expect(speechBubbleFor(walking)).toBeUndefined();
  });

  it('beim Drücken „Einen Moment …“, erst nach action-done „Erledigt!“', () => {
    const act = avatarStep(createAvatarLife(0), { type: 'command', target: 'desk' }, 0);
    expect(speechBubbleFor(act)).toBe('Einen Moment …');
  });
});
