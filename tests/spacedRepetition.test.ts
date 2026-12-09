import { describe, expect, it } from 'vitest';
import {
  dailyGoalProgress,
  dueCards,
  forecast,
  gradeCard,
  newCard,
  type ReviewCard,
} from '../src/shared/spacedRepetition';

const NOW = new Date('2026-12-09T10:00:00');

function card(overrides: Partial<ReviewCard> = {}): ReviewCard {
  return {
    id: 'c1',
    topic: 'Vitalzeichen',
    front: 'Was ist der Puls?',
    back: 'Die tastbare Druckwelle der Arterien.',
    ease: 2.5,
    intervalDays: 0,
    repetitions: 0,
    dueAt: NOW.toISOString(),
    lapses: 0,
    ...overrides,
  };
}

describe('newCard', () => {
  it('erstellt eine sofort fällige Karte mit Startwerten', () => {
    const c = newCard({ topic: 'Hygiene', front: 'Frage?', back: 'Antwort.' }, NOW);
    expect(c.ease).toBe(2.5);
    expect(c.intervalDays).toBe(0);
    expect(c.repetitions).toBe(0);
    expect(c.lapses).toBe(0);
    expect(c.dueAt).toBe(NOW.toISOString());
    expect(c.id.length).toBeGreaterThan(0);
  });

  it('ersetzt leere Texte ehrlich durch Platzhalter', () => {
    const c = newCard({ topic: '', front: '  ', back: '' }, NOW);
    expect(c.topic).toBe('Allgemein');
    expect(c.front).toContain('fehlt');
    expect(c.back).toContain('fehlt');
  });
});

describe('gradeCard (SM-2-ähnlich)', () => {
  it('erste richtige Antwort „mittel“ → 1 Tag Intervall', () => {
    const graded = gradeCard(card(), 'mittel', NOW);
    expect(graded.intervalDays).toBe(1);
    expect(graded.repetitions).toBe(1);
    expect(new Date(graded.dueAt).getTime()).toBe(NOW.getTime() + 24 * 3600 * 1000);
  });

  it('erste richtige Antwort „leicht“ → 3 Tage Intervall', () => {
    expect(gradeCard(card(), 'leicht', NOW).intervalDays).toBe(3);
  });

  it('zweite Wiederholung: leicht 6, mittel 3, schwer 2 Tage', () => {
    const once = card({ repetitions: 1, intervalDays: 1 });
    expect(gradeCard(once, 'leicht', NOW).intervalDays).toBe(6);
    expect(gradeCard(once, 'mittel', NOW).intervalDays).toBe(3);
    expect(gradeCard(once, 'schwer', NOW).intervalDays).toBe(2);
  });

  it('spätere Wiederholungen wachsen mit der Leichtigkeit', () => {
    const mature = card({ repetitions: 3, intervalDays: 6, ease: 2.5 });
    const leicht = gradeCard(mature, 'leicht', NOW);
    const mittel = gradeCard(mature, 'mittel', NOW);
    const schwer = gradeCard(mature, 'schwer', NOW);
    expect(leicht.intervalDays).toBeGreaterThan(mittel.intervalDays);
    expect(mittel.intervalDays).toBeGreaterThan(schwer.intervalDays);
    expect(schwer.intervalDays).toBeGreaterThan(6);
  });

  it('„vergessen“ setzt zurück: heute erneut plus lapse', () => {
    const mature = card({ repetitions: 4, intervalDays: 15, lapses: 1 });
    const graded = gradeCard(mature, 'vergessen', NOW);
    expect(graded.intervalDays).toBe(0);
    expect(graded.repetitions).toBe(0);
    expect(graded.lapses).toBe(2);
    expect(graded.dueAt).toBe(NOW.toISOString());
  });

  it('Leichtigkeit bleibt immer zwischen 1.3 und 2.8', () => {
    let c = card({ ease: 2.8 });
    for (let i = 0; i < 10; i++) c = gradeCard(c, 'leicht', NOW);
    expect(c.ease).toBeLessThanOrEqual(2.8);
    let d = card({ ease: 1.3 });
    for (let i = 0; i < 10; i++) d = gradeCard(d, 'vergessen', NOW);
    expect(d.ease).toBeGreaterThanOrEqual(1.3);
  });

  it('„leicht“ erhöht die Leichtigkeit, „schwer“ senkt sie', () => {
    expect(gradeCard(card(), 'leicht', NOW).ease).toBeGreaterThan(2.5);
    expect(gradeCard(card(), 'schwer', NOW).ease).toBeLessThan(2.5);
  });

  it('verändert die ursprüngliche Karte nicht', () => {
    const original = card();
    gradeCard(original, 'leicht', NOW);
    expect(original.repetitions).toBe(0);
    expect(original.intervalDays).toBe(0);
  });
});

describe('dueCards', () => {
  it('findet fällige und überfällige Karten, älteste zuerst', () => {
    const cards = [
      card({ id: 'spaeter', dueAt: new Date(NOW.getTime() + 3600_000).toISOString() }),
      card({ id: 'jetzt', dueAt: NOW.toISOString() }),
      card({ id: 'alt', dueAt: new Date(NOW.getTime() - 86400_000).toISOString() }),
    ];
    expect(dueCards(cards, NOW).map((c) => c.id)).toEqual(['alt', 'jetzt']);
  });

  it('leere Liste ergibt keine fälligen Karten', () => {
    expect(dueCards([], NOW)).toEqual([]);
  });
});

describe('dailyGoalProgress', () => {
  it('zählt heute bewertete Karten zum Tagesziel', () => {
    const cards = [
      card({ id: 'a', lastReviewedAt: NOW.toISOString(), dueAt: new Date(NOW.getTime() + 86400_000).toISOString() }),
      card({ id: 'b', lastReviewedAt: NOW.toISOString(), dueAt: new Date(NOW.getTime() + 86400_000).toISOString() }),
      card({ id: 'c', lastReviewedAt: new Date(NOW.getTime() - 86400_000).toISOString() }),
      card({ id: 'd' }),
    ];
    const progress = dailyGoalProgress(cards, NOW, 4);
    expect(progress.doneToday).toBe(2);
    expect(progress.remaining).toBe(2);
    expect(progress.percent).toBe(50);
    expect(progress.reached).toBe(false);
  });

  it('meldet „erreicht“, wenn das Ziel geschafft ist', () => {
    const cards = [card({ lastReviewedAt: NOW.toISOString() })];
    const progress = dailyGoalProgress(cards, NOW, 1);
    expect(progress.reached).toBe(true);
    expect(progress.percent).toBe(100);
  });
});

describe('forecast', () => {
  it('zählt Fälligkeiten pro Tag, Überfälliges zu heute', () => {
    const cards = [
      card({ id: 'alt', dueAt: new Date(NOW.getTime() - 2 * 86400_000).toISOString() }),
      card({ id: 'heute', dueAt: NOW.toISOString() }),
      card({ id: 'morgen', dueAt: new Date(NOW.getTime() + 86400_000).toISOString() }),
      card({ id: 'morgen2', dueAt: new Date(NOW.getTime() + 90000_000).toISOString() }),
    ];
    const fc = forecast(cards, 3, NOW);
    expect(fc).toHaveLength(3);
    expect(fc[0].count).toBe(2);
    expect(fc[1].count).toBe(2);
    expect(fc[2].count).toBe(0);
    expect(fc[0].date).toBe('2026-12-09');
  });

  it('begrenzt die Vorschau auf höchstens 90 Tage', () => {
    expect(forecast([], 500, NOW)).toHaveLength(90);
    expect(forecast([], 0, NOW)).toHaveLength(1);
  });
});
