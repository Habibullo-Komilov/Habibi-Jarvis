import { describe, expect, it } from 'vitest';
import {
  answerStation,
  gameProgress,
  gameStations,
  startStation,
} from '../src/shared/careGames';

describe('gameStations', () => {
  it('liefert alle vier Stationen mit Quellenhinweis', () => {
    const stations = gameStations();
    expect(stations.map((s) => s.id)).toEqual([
      'blutdruck-messen',
      'hypo-symptome',
      'haendedesinfektion',
      'fast-test',
    ]);
    for (const s of stations) {
      expect(s.source).toContain('Lehrbuch-Wissen');
      expect(s.taskCount).toBeGreaterThan(0);
    }
  });
});

describe('startStation', () => {
  it('liefert Aufgaben ohne Lösungen', () => {
    const run = startStation('blutdruck-messen');
    expect(run?.tasks).toHaveLength(1);
    expect(run?.tasks[0].kind).toBe('order');
    expect(run?.tasks[0].options).toHaveLength(6);
    expect(JSON.stringify(run)).not.toContain('correct');
  });

  it('unbekannte Station ergibt null', () => {
    // @ts-expect-error absichtlich falsche ID für den Test
    expect(startStation('gibt-es-nicht')).toBeNull();
  });
});

describe('answerStation: Blutdruck-Reihenfolge', () => {
  it('richtige Reihenfolge gibt volle Punkte', () => {
    const result = answerStation('blutdruck-messen', {
      'rr-reihenfolge': ['haende', 'ruhe', 'manschette', 'aufpumpen', 'ablesen', 'dokumentieren'],
    });
    expect(result?.points).toBe(6);
    expect(result?.maxPoints).toBe(6);
    expect(result?.percent).toBe(100);
    expect(result?.feedback[0].correct).toBe(true);
  });

  it('falsche Reihenfolge gibt Teilpunkte je richtiger Position', () => {
    const result = answerStation('blutdruck-messen', {
      'rr-reihenfolge': ['haende', 'manschette', 'ruhe', 'aufpumpen', 'ablesen', 'dokumentieren'],
    });
    expect(result?.points).toBe(4);
    expect(result?.feedback[0].correct).toBe(false);
    expect(result?.feedback[0].explanation).toContain('Hygiene');
  });

  it('fehlende Antwort gibt 0 Punkte mit Erklärung', () => {
    const result = answerStation('blutdruck-messen', {});
    expect(result?.points).toBe(0);
    expect(result?.feedback[0].explanation.length).toBeGreaterThan(10);
  });
});

describe('answerStation: Händedesinfektion', () => {
  it('richtige WHO-Reihenfolge gibt volle Punkte', () => {
    const result = answerStation('haendedesinfektion', {
      'hd-reihenfolge': ['handflaechen', 'handruecken', 'finger-verschraenkt', 'fingerknoechel', 'daumen', 'fingerspitzen'],
    });
    expect(result?.percent).toBe(100);
    expect(result?.feedback[0].explanation).toContain('30 Sekunden');
  });
});

describe('answerStation: Hypo-Symptome', () => {
  it('alle richtigen Symptome geben volle Punkte für die Auswahl', () => {
    const result = answerStation('hypo-symptome', {
      'hypo-symptome-auswahl': ['schwitzen', 'zittern', 'heisshunger', 'herzklopfen', 'blaesse'],
      'hypo-erster-schritt': 'messen',
      'hypo-bewusstlos': 'notruf',
    });
    expect(result?.points).toBe(result?.maxPoints);
    expect(result?.percent).toBe(100);
  });

  it('falsche Symptome ziehen Punkte ab (mindestens 0)', () => {
    const result = answerStation('hypo-symptome', {
      'hypo-symptome-auswahl': ['schwitzen', 'fieber', 'husten'],
      'hypo-erster-schritt': 'abwarten',
      'hypo-bewusstlos': 'saft',
    });
    const auswahl = result?.feedback.find((f) => f.taskId === 'hypo-symptome-auswahl');
    expect(auswahl?.points).toBe(0);
    expect(auswahl?.correct).toBe(false);
    expect(result?.points).toBe(0);
  });

  it('Bewusstlos-Frage: 112 ist richtig, Saft ist falsch', () => {
    const richtig = answerStation('hypo-symptome', { 'hypo-bewusstlos': 'notruf' });
    const falsch = answerStation('hypo-symptome', { 'hypo-bewusstlos': 'saft' });
    expect(richtig?.feedback.find((f) => f.taskId === 'hypo-bewusstlos')?.correct).toBe(true);
    const falschFeedback = falsch?.feedback.find((f) => f.taskId === 'hypo-bewusstlos');
    expect(falschFeedback?.correct).toBe(false);
    expect(falschFeedback?.explanation).toContain('112');
  });
});

describe('answerStation: FAST-Test', () => {
  it('alle vier Buchstaben richtig → volle Punkte', () => {
    const result = answerStation('fast-test', {
      'fast-f': 'face',
      'fast-a': 'arms',
      'fast-s': 'speech',
      'fast-t': 'time',
    });
    expect(result?.points).toBe(4);
    expect(result?.summary).toContain('ersetzt keine Ausbildung');
  });

  it('T steht für Time/112, nicht für Temperatur', () => {
    const result = answerStation('fast-test', { 'fast-t': 'temperatur' });
    const feedback = result?.feedback.find((f) => f.taskId === 'fast-t');
    expect(feedback?.correct).toBe(false);
    expect(feedback?.explanation).toContain('112');
  });
});

describe('gameProgress', () => {
  it('summiert Punkte und berechnet das Level', () => {
    const progress = gameProgress([
      { stationId: 'fast-test', points: 4, maxPoints: 4 },
      { stationId: 'blutdruck-messen', points: 6, maxPoints: 6 },
      { stationId: 'haendedesinfektion', points: 5, maxPoints: 6 },
    ]);
    expect(progress.totalPoints).toBe(15);
    expect(progress.maxPoints).toBe(16);
    expect(progress.percent).toBe(94);
    expect(progress.level).toBe(4);
    expect(progress.stationsPlayed).toBe(3);
  });

  it('niedrige Punktzahl ergibt Starter-Level mit ehrlichem Hinweis', () => {
    const progress = gameProgress([{ stationId: 'fast-test', points: 1, maxPoints: 4 }]);
    expect(progress.level).toBe(1);
    expect(progress.note).toContain('keine echte Qualifikation');
  });

  it('leere Ergebnisse ergeben 0 Prozent ohne Fehler', () => {
    const progress = gameProgress([]);
    expect(progress.percent).toBe(0);
    expect(progress.stationsPlayed).toBe(0);
  });
});
