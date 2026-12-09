import { describe, expect, it } from 'vitest';
import {
  AGENTS,
  TaskBoard,
  agentCards,
  approveStep,
  cancelTask,
  getAgent,
  parseLlmPlan,
  planTask,
  rejectStep,
  runBoard,
  splitGoalClauses,
  summarizeTask,
  type Clock,
  type IdGenFn,
  type StepResult,
  type StepRunnerFn,
  type Task,
} from '../src/shared/agentTeam';

function makeIdGen(): IdGenFn {
  let n = 0;
  return (prefix: string) => `${prefix}-${++n}`;
}

const fixedClock: Clock = { now: () => new Date('2026-12-09T08:00:00.000Z') };

function okRunner(text = 'Ergebnis liegt vor.'): StepRunnerFn {
  return async (): Promise<StepResult> => ({
    text,
    sources: [{ label: 'Testquelle', ref: 'https://example.invalid' }],
    verified: true,
  });
}

async function boardMitZiel(ziel: string): Promise<{ board: TaskBoard; task: Task }> {
  const board = new TaskBoard();
  const task = await planTask(ziel, { idGen: makeIdGen(), clock: fixedClock });
  board.addTask(task);
  return { board, task };
}

describe('Agenten-Definitionen', () => {
  it('hat genau 7 Agenten mit Emoji, Profil und Werkzeugen', () => {
    expect(AGENTS).toHaveLength(7);
    for (const agent of AGENTS) {
      expect(agent.emoji.length).toBeGreaterThan(0);
      expect(agent.faehigkeiten.length).toBeGreaterThan(0);
      expect(agent.werkzeuge.length).toBeGreaterThan(0);
      expect(['planung', 'chat', 'code', 'offline']).toContain(agent.taskProfile);
    }
  });

  it('PC-Agent und Programmierer brauchen Freigabe, Notfall nennt 112', () => {
    expect(getAgent('pc').needsApproval).toBe(true);
    expect(getAgent('programmieren').needsApproval).toBe(true);
    expect(getAgent('recherche').needsApproval).toBe(false);
    expect(getAgent('notfall').beschreibung).toContain('112');
  });
});

describe('planTask – regelbasierte Zerlegung', () => {
  it('weist „Recherchiere …“ dem Recherche-Agenten zu', async () => {
    const task = await planTask('Recherchiere aktuelle Infos zu Diabetes', {
      idGen: makeIdGen(),
      clock: fixedClock,
    });
    expect(task.schritte).toHaveLength(1);
    expect(task.schritte[0]?.agentId).toBe('recherche');
    expect(task.status).toBe('geplant');
  });

  it('erkennt die Kette „Recherchiere X und mach daraus Lernkarten“ mit Abhängigkeit', async () => {
    const task = await planTask(
      'Recherchiere Diabetes und mach daraus Lernkarten',
      { idGen: makeIdGen(), clock: fixedClock },
    );
    expect(task.schritte).toHaveLength(2);
    expect(task.schritte[0]?.agentId).toBe('recherche');
    expect(task.schritte[1]?.agentId).toBe('lernen');
    expect(task.schritte[1]?.dependsOn).toEqual([task.schritte[0]?.id]);
  });

  it('weist Quiz, Video, Datei, E-Mail, Webseite und Notfall richtig zu', async () => {
    const faelle: Array<[string, string]> = [
      ['Erstelle ein Quiz zum Herzen', 'lernen'],
      ['Schneide ein Video für TikTok', 'video'],
      ['Finde die Datei im Ordner Pflege', 'pc'],
      ['Schreibe eine E-Mail an die Schule', 'schreiben'],
      ['Baue eine Webseite für meine Projekte', 'programmieren'],
      ['Notfall: Jemand ist bewusstlos, erste Hilfe', 'notfall'],
    ];
    for (const [ziel, agentId] of faelle) {
      const task = await planTask(ziel, { idGen: makeIdGen(), clock: fixedClock });
      expect(task.schritte[0]?.agentId, ziel).toBe(agentId);
    }
  });

  it('Notfall-Schritt enthält den 112-Hinweis', async () => {
    const task = await planTask('Notfall: Herzinfarkt, was tun?', {
      idGen: makeIdGen(),
      clock: fixedClock,
    });
    expect(task.schritte[0]?.beschreibung).toContain('112');
  });

  it('teilt Ziele in Satzteile', () => {
    expect(splitGoalClauses('Recherchiere X und mach daraus Lernkarten')).toEqual([
      'Recherchiere X',
      'mach daraus Lernkarten',
    ]);
  });
});

describe('planTask – LLM-Fallback', () => {
  it('nutzt den Planer, wenn keine Regel greift, und verwirft ungültige Agenten-IDs', async () => {
    const task = await planTask('Mach die Sache von gestern fertig', {
      idGen: makeIdGen(),
      clock: fixedClock,
      planFn: async () =>
        JSON.stringify({
          schritte: [
            { agentId: 'recherche', beschreibung: 'Infos sammeln', dependsOnIndex: [] },
            { agentId: 'superagent', beschreibung: 'Erfundener Agent', dependsOnIndex: [] },
            { agentId: 'schreiben', beschreibung: 'Text schreiben', dependsOnIndex: [0] },
          ],
        }),
    });
    expect(task.schritte).toHaveLength(2);
    expect(task.schritte[0]?.agentId).toBe('recherche');
    expect(task.schritte[1]?.agentId).toBe('schreiben');
    expect(task.schritte[1]?.dependsOn).toEqual([task.schritte[0]?.id]);
  });

  it('fällt ohne verwertbares JSON ehrlich auf einen Schreib-Schritt zurück', async () => {
    const task = await planTask('Mach die Sache von gestern fertig', {
      idGen: makeIdGen(),
      clock: fixedClock,
      planFn: async () => 'Das ist kein JSON.',
    });
    expect(task.schritte).toHaveLength(1);
    expect(task.schritte[0]?.agentId).toBe('schreiben');
  });

  it('parseLlmPlan akzeptiert JSON in Text und verwirft Kaputtes', () => {
    const ok = parseLlmPlan(
      'Hier ist der Plan: {"schritte":[{"agentId":"video","beschreibung":"Reel schneiden"}]} Viel Erfolg!',
    );
    expect(ok).toHaveLength(1);
    expect(ok?.[0]?.agentId).toBe('video');
    expect(parseLlmPlan('kein json')).toBeNull();
    expect(parseLlmPlan('{"schritte":[{"agentId":"nope"}]}')).toBeNull();
  });
});

describe('runBoard – Ausführung', () => {
  it('führt einen verifizierten Schritt aus und meldet Fortschritt', async () => {
    const { board, task } = await boardMitZiel('Recherchiere Diabetes');
    const events: string[] = [];
    await runBoard(board, {
      stepRunner: okRunner('Diabetes erklärt.'),
      clock: fixedClock,
      onProgress: (e) => events.push(e.type),
    });
    expect(task.status).toBe('erledigt');
    expect(task.schritte[0]?.status).toBe('erledigt');
    expect(task.schritte[0]?.ergebnis?.sources).toHaveLength(1);
    expect(events).toContain('schritt-gestartet');
    expect(events).toContain('schritt-erledigt');
    expect(events).toContain('aufgabe-erledigt');
    expect(task.ergebnis).toContain('Alle Schritte sind erledigt');
  });

  it('Ehrlichkeits-Wächter: unverifiziertes Ergebnis wird fehlgeschlagen, nicht erledigt', async () => {
    const { board, task } = await boardMitZiel('Recherchiere Diabetes');
    await runBoard(board, {
      stepRunner: async () => ({
        text: 'Behauptet fertig, aber nicht geprüft.',
        sources: [],
        verified: false,
      }),
      clock: fixedClock,
    });
    expect(task.schritte[0]?.status).toBe('fehlgeschlagen');
    expect(task.schritte[0]?.fehler).toContain('Konnte nicht ausgeführt werden');
    expect(task.status).toBe('fehlgeschlagen');
    expect(task.ergebnis).toContain('Fehlgeschlagen');
  });

  it('Ehrlichkeits-Wächter: Runner-Fehler wird bereinigt gemeldet (kein Key im Text)', async () => {
    const { board, task } = await boardMitZiel('Recherchiere Diabetes');
    await runBoard(board, {
      stepRunner: async () => {
        throw new Error('401 mit Bearer gsk_DUMMYGEHEIM0004 abgelehnt');
      },
      clock: fixedClock,
    });
    expect(task.schritte[0]?.status).toBe('fehlgeschlagen');
    expect(task.schritte[0]?.fehler).toContain('Konnte nicht ausgeführt werden');
    expect(task.schritte[0]?.fehler).not.toContain('gsk_DUMMYGEHEIM0004');
  });

  it('läuft unabhängige Schritte parallel (max. 3) und abhängige nacheinander', async () => {
    const board = new TaskBoard();
    const task = await planTask(
      'Recherchiere Diabetes und mach daraus Lernkarten',
      { idGen: makeIdGen(), clock: fixedClock },
    );
    // Dritten unabhängigen Schritt anhängen (Video, keine Abhängigkeit).
    task.schritte.push({
      id: 'schritt-extra',
      agentId: 'video',
      beschreibung: 'Video schneiden',
      status: 'geplant',
      dependsOn: [],
    });
    board.addTask(task);

    let gleichzeitig = 0;
    let maxGleichzeitig = 0;
    const reihenfolge: string[] = [];
    const runner: StepRunnerFn = async (step) => {
      gleichzeitig += 1;
      maxGleichzeitig = Math.max(maxGleichzeitig, gleichzeitig);
      reihenfolge.push(`start:${step.agentId}`);
      await new Promise((r) => setTimeout(r, 20));
      gleichzeitig -= 1;
      reihenfolge.push(`ende:${step.agentId}`);
      return { text: `Fertig: ${step.agentId}`, sources: [], verified: true };
    };

    await runBoard(board, { stepRunner: runner, clock: fixedClock, maxParallel: 3 });

    expect(task.status).toBe('erledigt');
    // Recherche + Video liefen gleichzeitig, Lern-Agent erst nach Recherche.
    expect(maxGleichzeitig).toBeGreaterThanOrEqual(2);
    expect(maxGleichzeitig).toBeLessThanOrEqual(3);
    expect(reihenfolge.indexOf('start:lernen')).toBeGreaterThan(
      reihenfolge.indexOf('ende:recherche'),
    );
  });

  it('abhängiger Schritt scheitert ehrlich, wenn der Vorgänger fehlschlägt', async () => {
    const { board, task } = await boardMitZiel(
      'Recherchiere Diabetes und mach daraus Lernkarten',
    );
    await runBoard(board, {
      stepRunner: async (step) =>
        step.agentId === 'recherche'
          ? { text: '', sources: [], verified: false }
          : { text: 'Karten fertig', sources: [], verified: true },
      clock: fixedClock,
    });
    expect(task.schritte[0]?.status).toBe('fehlgeschlagen');
    expect(task.schritte[1]?.status).toBe('fehlgeschlagen');
    expect(task.schritte[1]?.fehler).toContain('vorherige Schritt');
    expect(task.status).toBe('fehlgeschlagen');
  });
});

describe('Freigabe-Stopp', () => {
  it('PC-Schritt wartet auf Freigabe und läuft erst nach approveStep', async () => {
    const { board, task } = await boardMitZiel('Finde die Datei im Ordner Pflege');
    let runnerAufrufe = 0;
    const runner: StepRunnerFn = async () => {
      runnerAufrufe += 1;
      return { text: 'Datei gefunden.', sources: [], verified: true };
    };

    await runBoard(board, { stepRunner: runner, clock: fixedClock });
    expect(runnerAufrufe).toBe(0);
    expect(task.schritte[0]?.status).toBe('wartet-auf-freigabe');
    expect(task.status).toBe('wartet-auf-freigabe');

    const stepId = task.schritte[0]?.id as string;
    expect(approveStep(board, task.id, stepId)).toBe(true);
    await runBoard(board, { stepRunner: runner, clock: fixedClock });
    expect(runnerAufrufe).toBe(1);
    expect(task.schritte[0]?.status).toBe('erledigt');
    expect(task.status).toBe('erledigt');
  });

  it('rejectStep lehnt ab und lässt abhängige Schritte ehrlich scheitern', async () => {
    const board = new TaskBoard();
    const task = await planTask('Baue eine Webseite und schreibe daraus einen Text', {
      idGen: makeIdGen(),
      clock: fixedClock,
    });
    board.addTask(task);
    await runBoard(board, { stepRunner: okRunner(), clock: fixedClock });
    const erster = task.schritte[0];
    expect(erster?.agentId).toBe('programmieren');
    expect(erster?.status).toBe('wartet-auf-freigabe');

    expect(rejectStep(board, task.id, erster?.id as string, 'Heute nicht')).toBe(true);
    expect(erster?.status).toBe('fehlgeschlagen');
    expect(erster?.fehler).toContain('Von dir abgelehnt');
    const zweiter = task.schritte[1];
    if (zweiter && zweiter.dependsOn.length > 0) {
      expect(zweiter.status).toBe('fehlgeschlagen');
    }
  });
});

describe('Abbruch', () => {
  it('cancelTask stoppt wartende Schritte und verwirft laufende Ergebnisse', async () => {
    const { board, task } = await boardMitZiel(
      'Recherchiere Diabetes und mach daraus Lernkarten',
    );
    const runner: StepRunnerFn = async (step, _task, ctx) => {
      await new Promise((r) => setTimeout(r, 30));
      if (ctx.signal.aborted) {
        return { text: 'Zu spät', sources: [], verified: true };
      }
      return { text: `Fertig: ${step.agentId}`, sources: [], verified: true };
    };
    const lauf = runBoard(board, { stepRunner: runner, clock: fixedClock });
    await new Promise((r) => setTimeout(r, 5));
    expect(cancelTask(board, task.id)).toBe(true);
    await lauf;
    expect(task.status).toBe('abgebrochen');
    expect(task.schritte.every((s) => s.status === 'abgebrochen')).toBe(true);
    expect(task.ergebnis).toContain('abgebrochen');
  });

  it('cancelTask auf erledigter Aufgabe tut nichts', async () => {
    const { board, task } = await boardMitZiel('Recherchiere Diabetes');
    await runBoard(board, { stepRunner: okRunner(), clock: fixedClock });
    expect(cancelTask(board, task.id)).toBe(false);
    expect(task.status).toBe('erledigt');
  });
});

describe('HUD-Karten und Zusammenfassung', () => {
  it('agentCards berechnet ehrlichen Fortschritt und Status', async () => {
    const board = new TaskBoard();
    const task = await planTask(
      'Recherchiere Diabetes und mach daraus Lernkarten',
      { idGen: makeIdGen(), clock: fixedClock },
    );
    board.addTask(task);

    let karten = agentCards(board);
    expect(karten).toHaveLength(7);
    expect(karten.find((k) => k.agentId === 'recherche')?.fortschrittProzent).toBe(0);
    expect(karten.find((k) => k.agentId === 'video')?.status).toBe('bereit');

    await runBoard(board, {
      stepRunner: async (step) =>
        step.agentId === 'recherche'
          ? { text: 'Recherche fertig.', sources: [{ label: 'Quelle A' }], verified: true }
          : { text: '', sources: [], verified: false },
      clock: fixedClock,
    });

    karten = agentCards(board);
    const recherche = karten.find((k) => k.agentId === 'recherche');
    expect(recherche?.status).toBe('fertig');
    expect(recherche?.fortschrittProzent).toBe(100);
    const lernen = karten.find((k) => k.agentId === 'lernen');
    expect(lernen?.status).toBe('fehler');
    expect(lernen?.fortschrittProzent).toBe(0);
    expect(lernen?.schritteFehlgeschlagen).toBe(1);
  });

  it('summarizeTask nennt Quellen und Fehler ohne Beschönigung', async () => {
    const { board, task } = await boardMitZiel(
      'Recherchiere Diabetes und mach daraus Lernkarten',
    );
    await runBoard(board, {
      stepRunner: async (step) =>
        step.agentId === 'recherche'
          ? {
              text: 'Diabetes ist eine Stoffwechselerkrankung.',
              sources: [{ label: 'Gesundheitsportal', ref: 'https://example.invalid' }],
              verified: true,
            }
          : { text: '', sources: [], verified: false },
      clock: fixedClock,
    });
    const bericht = summarizeTask(task);
    expect(bericht).toContain('Erledigt:');
    expect(bericht).toContain('Gesundheitsportal');
    expect(bericht).toContain('Fehlgeschlagen (ehrlich, ohne Beschönigung):');
    expect(bericht).toContain('nicht vollständig erledigt');
  });
});
