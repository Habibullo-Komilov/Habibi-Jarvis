import { describe, expect, it } from 'vitest';
import {
  bookGrounding,
  booksSummary,
  bookUserText,
  buildIndex,
  cleanLibrary,
  cleanPageText,
  compareTerms,
  expandQuery,
  mentionsConcept,
  pagePassages,
  parseBookAnswer,
  parseBookCommand,
  searchIndex,
  searchQuery,
  sourcesLine,
  spokenBookAnswer,
  stem,
  titleFromFile,
  tokens,
  type Passage
} from '../src/shared/books';
import { PROJECTS } from '../src/shared/projects';

describe('0.88 Meine Bücher: Text und Wörter', () => {
  it('fügt Trennungen zusammen und glättet Leerraum', () => {
    expect(cleanPageText('Pflege-\nmaßnahmen sind  wichtig\r\n\n\n\nNeu')).toBe('Pflegemaßnahmen sind wichtig\n\nNeu');
    expect(cleanPageText('Bobath-\nKonzept')).toBe('Bobath-\nKonzept'); // großgeschrieben: echter Bindestrich
  });
  it('teilt Seiten in Abschnitte', () => {
    const line = 'x'.repeat(140);
    const text = Array.from({ length: 10 }, (_, i) => `${i} ${line}`).join('\n');
    const p = pagePassages(text);
    expect(p.length).toBe(2);
    expect(p.every((s) => s.length <= 900)).toBe(true);
    expect(p.join(' ').replace(/\s+/g, '')).toBe(text.replace(/\s+/g, ''));
    expect(pagePassages('kurz')).toEqual([]);
    expect(pagePassages('Eine kurze Seite mit Text.')).toEqual(['Eine kurze Seite mit Text.']);
  });
  it('macht Wortformen vergleichbar', () => {
    expect(stem('Pflegekräfte')).toBe(stem('Pflegekraft'));
    expect(stem('Büchern')).toBe('buch');
    expect(stem('Prophylaxen')).toBe(stem('Prophylaxe'));
    expect(tokens('Die Bobath-Konzept und Kinästhetik')).toEqual(['bobath', 'konzept', 'kinasthetik']);
  });
  it('kennt Pflege-Konzepte und verwandte Begriffe', () => {
    expect(expandQuery('ABEDL')).toEqual(expect.arrayContaining(['abedl', 'krohwinkel']));
    expect(mentionsConcept('Was ist der Unterschied zwischen Bobath und Kinästhetik?')).toBe(true);
    expect(mentionsConcept('Wie wird das Wetter morgen?')).toBe(false);
  });
  it('macht aus dem Dateinamen einen Titel', () => {
    expect(titleFromFile('C:\\Users\\x\\Pflege_heute_7.Auflage.pdf')).toBe('Pflege heute 7. Auflage');
    expect(titleFromFile('.pdf')).toBe('Mein Buch');
  });
});

const P = (bookId: string, title: string, page: number, text: string): Passage => ({ bookId, title, page, text });
const passages = [
  P('a1', 'Pflege heute', 10, 'Das Bobath-Konzept wurde für Menschen mit Hemiplegie nach Schlaganfall entwickelt. Ziel ist die Anbahnung normaler Bewegungsabläufe.'),
  P('a1', 'Pflege heute', 10, 'Beim Bobath-Konzept wird die betroffene Seite in alle Handlungen einbezogen.'),
  P('a1', 'Pflege heute', 11, 'Kinästhetik beschreibt die Bewegungsempfindung. Pflegende unterstützen Bewegung ohne Heben und Tragen.'),
  P('b2', 'Altenpflege', 3, 'Die Dekubitusprophylaxe umfasst Bewegungsförderung und Druckentlastung nach dem Expertenstandard des DNQP.'),
  P('b2', 'Altenpflege', 4, 'Validation nach Naomi Feil nimmt die Gefühle von Menschen mit Demenz ernst.')
];

describe('0.88 Meine Bücher: Suche', () => {
  const idx = buildIndex(passages);
  it('findet die passende Seite – pro Seite nur ein Treffer', () => {
    const h = searchIndex(idx, 'Was ist Bobath?');
    expect(h.map((x) => x.page)).toEqual([10]);
    expect(h[0].snippet).toMatch(/Bobath/);
  });
  it('findet zusammengesetzte Wörter und verwandte Begriffe', () => {
    expect(searchIndex(idx, 'Dekubitus')[0]).toMatchObject({ bookId: 'b2', page: 3 });
    expect(searchIndex(idx, 'Druckgeschwür')[0]).toMatchObject({ page: 3 });
    expect(searchIndex(idx, 'Feil')[0]).toMatchObject({ page: 4 });
    expect(searchIndex(idx, 'Raumfahrt')).toEqual([]);
  });
  it('baut den Auftrag an die KI und liest die Antwort', () => {
    const h = searchIndex(idx, 'Kinästhetik');
    expect(bookUserText('Was ist Kinästhetik?', h)).toMatch(/\[1\] „Pflege heute“, Seite 11: Kinästhetik/);
    const a = parseBookAnswer('Bobath fördert normale Bewegung [1]. Kinästhetik nutzt Bewegungsempfindung [2, 3].', 3);
    expect(a).toEqual({ text: 'Bobath fördert normale Bewegung [1]. Kinästhetik nutzt Bewegungsempfindung [2, 3].', cited: [1, 2, 3], notFound: false });
    expect(parseBookAnswer('NICHT GEFUNDEN', 3).notFound).toBe(true);
    expect(parseBookAnswer('<think>hm</think>NICHT GEFUNDEN.', 2).notFound).toBe(true);
    expect(parseBookAnswer('Text [7]', 3).cited).toEqual([]);
  });
  it('liest ohne Nummern und Klammern vor, höchstens zwei Sätze', () => {
    expect(spokenBookAnswer('Bobath fördert normale Bewegung [1]. Kinästhetik (nach Hatch) nutzt Empfindung [2, 3]. Dritter Satz.')).toBe(
      'Bobath fördert normale Bewegung. Kinästhetik nutzt Empfindung.'
    );
  });
  it('nennt die Fundstellen sortiert', () => {
    expect(sourcesLine([{ title: 'A', page: 30 }, { title: 'A', page: 10 }, { title: 'B', page: 3 }, { title: 'A', page: 10 }])).toBe('Fundstellen: „A“ S. 10, 30 · „B“ S. 3');
  });
  it('Lernstoff aus dem Buch – ohne Dosierungen', () => {
    const g = bookGrounding([P('a1', 'Pflege heute', 50, 'Insulin senkt den Blutzucker. Gabe von 10 IE Insulin morgens. Spritz-Stellen wechseln.')]);
    expect(g.text).toMatch(/Insulin senkt den Blutzucker\./);
    expect(g.text).not.toMatch(/10 IE/);
    expect(g.source).toBe('Quelle: dein Buch „Pflege heute“ – Seiten 50');
  });
});

describe('0.88 Meine Bücher: Befehle', () => {
  it('versteht Hinzufügen, Öffnen, Fragen und Lernen', () => {
    expect(parseBookCommand('Jarvis, lerne mein Pflegebuch')).toEqual({ kind: 'add' });
    expect(parseBookCommand('Lies mein Buch ein')).toEqual({ kind: 'add' });
    expect(parseBookCommand('Buch hinzufügen')).toEqual({ kind: 'add' });
    expect(parseBookCommand('Zeig meine Bücher')).toEqual({ kind: 'open' });
    expect(parseBookCommand('Frag mich 10 Prüfungsfragen zu Diabetes aus meinem Buch')).toEqual({ kind: 'learn', learn: 'exam', topic: 'Diabetes' });
    expect(parseBookCommand('Mach ein Quiz zu Hygiene aus meinen Büchern')).toEqual({ kind: 'learn', learn: 'quiz', topic: 'Hygiene' });
    expect(parseBookCommand('Karteikarten zu Sturz aus meinem Pflegebuch')).toEqual({ kind: 'learn', learn: 'cards', topic: 'Sturz' });
    expect(parseBookCommand('Was steht in meinem Buch über Dekubitus?')).toMatchObject({ kind: 'ask', query: 'Dekubitus' });
    expect(parseBookCommand('Such in meinen Büchern nach Validation')).toMatchObject({ kind: 'ask', query: 'Validation' });
    expect(parseBookCommand('Was ist der Unterschied zwischen Bobath und Kinästhetik?')).toMatchObject({ kind: 'ask', soft: true });
    expect(parseBookCommand('Was ist ein Dekubitus?')).toMatchObject({ kind: 'ask', soft: true });
    expect(parseBookCommand('Wie wird das Wetter morgen?')).toBeNull();
    expect(parseBookCommand('Lerne Englisch')).toBeNull();
  });
  it('erkennt Vergleiche', () => {
    expect(compareTerms('Was ist der Unterschied zwischen Bobath und Kinästhetik?')).toEqual(['Bobath', 'Kinästhetik']);
    expect(compareTerms('Unterschied zwischen ATL und ABEDL laut meinem Buch')).toEqual(['ATL', 'ABEDL']);
    expect(compareTerms('Vergleiche Bobath mit Kinästhetik')).toEqual(['Bobath', 'Kinästhetik']);
    expect(compareTerms('Was ist Bobath?')).toBeNull();
    expect(searchQuery('Erkläre mir Basale Stimulation aus meinem Buch')).toBe('Basale Stimulation');
  });
});

describe('0.88 Meine Bücher: gespeicherte Daten', () => {
  it('prüft die Bücherliste streng', () => {
    const l = cleanLibrary({ books: [{ id: 'abcdef1234567890', file: 'C:\\x.pdf', title: 'X', pages: 10, done: 5, status: 'reading' }, { id: '../böse', file: 'x' }], online: 'ja' });
    expect(l.books).toHaveLength(1);
    expect(l.books[0].status).toBe('paused');
    expect(l.online).toBe(false);
    expect(booksSummary(l)).toBe('0 von 1 Buch fertig gelesen, zusammen 5 Seiten.');
    expect(booksSummary(cleanLibrary({}))).toMatch(/Lerne mein Pflegebuch/);
  });
  it('Ideen aus aula und study-assistant sind jetzt drin', () => {
    for (const r of ['luumlabs/aula', 'neuronection/study-assistant']) expect(PROJECTS.find((p) => p.repo === r)?.status).toBe('drin');
  });
});
