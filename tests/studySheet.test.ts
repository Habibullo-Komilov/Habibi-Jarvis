import { describe, expect, it } from 'vitest';
import {
  buildStudySheet,
  studySheetToFlashcards,
  tenTermsSheet,
  type StudyFact,
} from '../src/shared/studySheet';

const FACTS: StudyFact[] = [
  { text: 'Der Blutdruck ist der Druck des Blutes in den Arterien.', source: 'Lehrbuch Kap. 3' },
  { text: 'Der systolische Wert entsteht in der Auswurfphase des Herzens.', source: 'Lehrbuch Kap. 3' },
  { text: 'Vor der Messung sollte die Person fünf Minuten ruhen.', source: 'Meine Notizen' },
  { text: 'Der Arm liegt bei der Messung auf Herzhöhe.', source: 'Meine Notizen' },
];

describe('buildStudySheet', () => {
  it('strukturiert Fakten in Definition, Wichtig, Merke und Prüfung', () => {
    const sheet = buildStudySheet('Blutdruck', FACTS, 'pastell');
    expect(sheet.sections.map((s) => s.heading)).toEqual(['Definition', 'Wichtig', 'Merke', 'Prüfung']);
    expect(sheet.sections[0].bullets[0]).toContain('Druck des Blutes');
    expect(sheet.sections[1].bullets).toHaveLength(3);
  });

  it('nennt immer die Quellen der Fakten', () => {
    const sheet = buildStudySheet('Blutdruck', FACTS, 'minimal');
    expect(sheet.sources).toEqual(['Lehrbuch Kap. 3', 'Meine Notizen']);
    expect(sheet.summary).toContain('ersetzt keine Ausbildung');
  });

  it('ohne Fakten: ehrlich leeres Blatt mit Hinweis, nichts erfunden', () => {
    const sheet = buildStudySheet('Blutdruck', [], 'glas-tafel');
    expect(sheet.sections).toHaveLength(1);
    expect(sheet.sections[0].bullets.join(' ')).toContain('erfindet hier nichts');
    expect(sheet.sources).toEqual([]);
    expect(sheet.mnemonics).toEqual([]);
    expect(sheet.diagram.kind).toBe('none');
  });

  it('Feynman-Stil markiert die Vereinfachung ehrlich', () => {
    const sheet = buildStudySheet('Blutdruck', FACTS, 'feynman');
    expect(sheet.summary).toContain('Feynman-Stil');
    expect(sheet.summary).toContain('vereinfachte');
  });

  it('Feynman-Stil teilt lange Sätze in kurze Sätze', () => {
    const long: StudyFact[] = [
      {
        text: 'Die Blutdruckmessung erfolgt nach einer Ruhephase, mit passender Manschette am Oberarm, auf Herzhöhe, und der Wert wird danach dokumentiert.',
        source: 'Lehrbuch',
      },
    ];
    const sheet = buildStudySheet('Messung', long, 'feynman');
    const definition = sheet.sections[0].bullets[0];
    expect(definition.split('.').filter((s) => s.trim()).length).toBeGreaterThan(1);
  });

  it('erstellt bei mindestens drei Fakten ein Fluss-Diagramm', () => {
    const sheet = buildStudySheet('Blutdruck', FACTS, 'concept-map');
    expect(sheet.diagram.kind).toBe('flow');
    expect(sheet.diagram.items.length).toBeGreaterThanOrEqual(3);
  });

  it('erkennt Kreislauf-Themen als Zyklus-Diagramm', () => {
    const sheet = buildStudySheet('Blutkreislauf', FACTS, 'concept-map');
    expect(sheet.diagram.kind).toBe('cycle');
  });

  it('entfernt doppelte Fakten', () => {
    const sheet = buildStudySheet('Blutdruck', [...FACTS, FACTS[0]], 'minimal');
    expect(sheet.summary).toContain('4 Fakten');
  });

  it('jeder Stil hat eigene Farben', () => {
    const glas = buildStudySheet('Blutdruck', FACTS, 'glas-tafel');
    const minimal = buildStudySheet('Blutdruck', FACTS, 'minimal');
    expect(glas.sections[0].color).not.toBe(minimal.sections[0].color);
  });
});

describe('tenTermsSheet', () => {
  const ten = Array.from({ length: 10 }, (_, i) => ({
    term: `Begriff ${i + 1}`,
    short: `Erklärung ${i + 1}`,
    source: 'Lehrbuch',
  }));

  it('liefert genau 10 Begriffe, wenn 10 vorhanden sind', () => {
    const sheet = tenTermsSheet(ten);
    expect(sheet.terms).toHaveLength(10);
    expect(sheet.complete).toBe(true);
    expect(sheet.missing).toBe(0);
  });

  it('meldet ehrlich, wenn weniger als 10 Begriffe vorhanden sind', () => {
    const sheet = tenTermsSheet(ten.slice(0, 6));
    expect(sheet.terms).toHaveLength(6);
    expect(sheet.complete).toBe(false);
    expect(sheet.missing).toBe(4);
    expect(sheet.note).toContain('ergänze noch 4');
    expect(sheet.note).toContain('erfindet keine Begriffe');
  });

  it('nimmt bei mehr als 10 die ersten 10 und sagt das ehrlich', () => {
    const sheet = tenTermsSheet([...ten, { term: 'Extra', short: 'x', source: 'y' }]);
    expect(sheet.terms).toHaveLength(10);
    expect(sheet.note).toContain('weitere vorhanden');
  });

  it('entfernt doppelte Begriffe', () => {
    const sheet = tenTermsSheet([...ten.slice(0, 9), ten[0]]);
    expect(sheet.terms).toHaveLength(9);
    expect(sheet.missing).toBe(1);
  });
});

describe('studySheetToFlashcards', () => {
  it('erstellt Karten-Vorschläge aus Definition, Wichtig und Merke', () => {
    const sheet = buildStudySheet('Blutdruck', FACTS, 'pastell');
    const cards = studySheetToFlashcards(sheet);
    expect(cards.length).toBeGreaterThanOrEqual(4);
    expect(cards[0].front).toBe('Was ist Blutdruck?');
    expect(cards[0].back).toContain('Druck des Blutes');
    expect(cards.every((c) => c.topic === 'Blutdruck')).toBe(true);
  });

  it('leeres Blatt ergibt ehrlich keine Karten', () => {
    const sheet = buildStudySheet('Blutdruck', [], 'minimal');
    expect(studySheetToFlashcards(sheet)).toEqual([]);
  });
});
