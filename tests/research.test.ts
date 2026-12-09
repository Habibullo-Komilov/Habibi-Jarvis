// Schnell & online: Recherche-Erkennung, kurze Antworten beim Sprechen, ehrliche Fähigkeiten (0.21.0)
import { describe, expect, it } from 'vitest';
import { isResearchRequest } from '../src/shared/routines';
import { systemPrompt } from '../src/main/providers';

describe('Internet-Recherche erkennen', () => {
  it('Recherche-Fragen', () => {
    for (const t of [
      'Recherchier mal, was ein E-Bike kostet',
      'Such im Internet nach Pflegeschulen in Beispielstadt',
      'Was kostet ein iPhone 17?',
      'Wann hat der Lidl in Beispielstadt heute geöffnet?',
      'Wer hat gestern gewonnen beim Fußball?',
      'Wie ist der aktuelle Kurs von Bitcoin?',
      'Schau mal nach, wie die Öffnungszeiten vom Bürgeramt sind'
    ])
      expect(isResearchRequest(t), t).toBe(true);
  });
  it('normale Fragen ohne Internet', () => {
    for (const t of ['Wie geht es dir?', 'Erklär mir das Wort Frist', 'Setz Milch auf die Einkaufsliste', 'Erinnere mich um 8 an die Tablette'])
      expect(isResearchRequest(t), t).toBe(false);
  });
});

describe('Grundanweisung', () => {
  it('kein pauschales „kein Zugriff“ mehr, sondern was geht', () => {
    const p = systemPrompt('Alex');
    expect(p).not.toMatch(/nicht im Internet suchen/);
    expect(p).toMatch(/nicht pauschal „ich habe keinen Zugriff“/);
    expect(p).toMatch(/Dateien auf dem Laptop suchen/);
  });
  it('gesprochen → kurz', () => {
    expect(systemPrompt('H', new Date(), false, '', true)).toMatch(/1–3 kurzen Sätzen/);
    expect(systemPrompt('H', new Date(), false, '', false)).not.toMatch(/1–3 kurzen Sätzen/);
  });
});
