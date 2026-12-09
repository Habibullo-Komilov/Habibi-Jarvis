import { describe, expect, it } from 'vitest';
import { isMicSetupCommand, pickBest, similarity, UNDERSTOOD } from '../src/shared/micSetup';

describe('0.37: Mikrofon einrichten', () => {
  it('Ähnlichkeit', () => {
    expect(similarity('Jarvis, öffne Word.', 'Jarvis öffne Word')).toBe(1);
    expect(similarity('Erinnere mich morgen um neun Uhr an den Arzttermin.', 'Erinnere mich morgen um 9 Uhr an den Arzttermin')).toBe(1);
    expect(similarity('Mein Name ist Alex.', 'Mein Name ist Alekz.')).toBeGreaterThan(UNDERSTOOD);
    expect(similarity('Fahr den Computer herunter.', 'Hallo wie geht es')).toBeLessThan(0.5);
  });
  it('wählt die bessere Einstellung', () => {
    const t = [
      { config: 0, expected: 'a', heard: 'a', score: 1, peak: 0.5 },
      { config: 0, expected: 'b', heard: 'x', score: 0.3, peak: 0.5 },
      { config: 1, expected: 'c', heard: 'c', score: 1, peak: 0.5 },
      { config: 1, expected: 'd', heard: 'd', score: 0.95, peak: 0.5 }
    ];
    expect(pickBest(t, 2).best).toBe(1);
  });
  it('Sprachbefehl', () => {
    expect(isMicSetupCommand('Jarvis, richte das Mikrofon ein.')).toBe(true);
    expect(isMicSetupCommand('Mikrofon einrichten')).toBe(true);
    expect(isMicSetupCommand('Wie richte ich ein Mikrofon ein?')).toBe(false);
  });
});

import { bestSimilarity } from '../src/shared/micSetup';
describe('0.37: Bewertung mit Hintergrund', () => {
  it('findet den Satz in einer gemischten Aufnahme', () => {
    expect(bestSimilarity('Setz Milch und Brot auf die Einkaufsliste.', 'Hahahaha! Setz Milch und Brot auf die Einkaufsliste. Schwein, was sind das?')).toBe(1);
  });
});
