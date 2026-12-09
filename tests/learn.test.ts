import { describe, expect, it } from 'vitest';
import {
  addCards,
  anonymize,
  cleanStats,
  dueCards,
  EMPTY_STATS,
  fixHyphens,
  gradeCard,
  hasDosing,
  noDosing,
  parseAnswerLetter,
  parseCards,
  parseCase,
  parseFeedback,
  parseLearnCommand,
  parseLearnVoice,
  parseQuiz,
  QUIZ_PROMPT,
  recordAnswer,
  speakQuestion,
  suggestText,
  weakTopics
} from '../src/shared/learn';

describe('Lernen: Sprachbefehle', () => {
  it('erkennt Quiz-Befehle mit Thema', () => {
    expect(parseLearnCommand('Jarvis, frag mich ab zu Dekubitus')).toEqual({ kind: 'quiz', topic: 'Dekubitus' });
    expect(parseLearnCommand('Frag mich bitte zum Thema Diabetes ab.')).toEqual({ kind: 'quiz', topic: 'Diabetes' });
    expect(parseLearnCommand('Mach ein Quiz über Hygiene')).toEqual({ kind: 'quiz', topic: 'Hygiene' });
    expect(parseLearnCommand('Quiz zur Sturzprophylaxe')).toEqual({ kind: 'quiz', topic: 'Sturzprophylaxe' });
    expect(parseLearnCommand('Teste mich')).toEqual({ kind: 'quiz', topic: '' });
  });
  it('erkennt Karteikarten, Wiederholung, Fallbeispiel, Pflegeplanung, Prüfung, Vorschlag', () => {
    expect(parseLearnCommand('Mach mir Karteikarten zur Hygiene')).toEqual({ kind: 'cards', topic: 'Hygiene' });
    expect(parseLearnCommand('Karteikarten zu Vitalzeichen')).toEqual({ kind: 'cards', topic: 'Vitalzeichen' });
    expect(parseLearnCommand('Karteikarten wiederholen')).toEqual({ kind: 'review', topic: '' });
    expect(parseLearnCommand('Gib mir ein Fallbeispiel')).toEqual({ kind: 'case', topic: '' });
    expect(parseLearnCommand('Fallbeispiel zu Demenz')).toEqual({ kind: 'case', topic: 'Demenz' });
    expect(parseLearnCommand('Lass uns Pflegeplanung üben')).toEqual({ kind: 'plan', topic: '' });
    expect(parseLearnCommand('Pflegeplanung zu Schlaganfall')).toEqual({ kind: 'plan', topic: 'Schlaganfall' });
    expect(parseLearnCommand('Starte den Prüfungsmodus')).toEqual({ kind: 'exam', topic: '' });
    expect(parseLearnCommand('Probeprüfung')).toEqual({ kind: 'exam', topic: '' });
    expect(parseLearnCommand('Was soll ich heute lernen?')).toEqual({ kind: 'suggest', topic: '' });
    expect(parseLearnCommand('Zeig meinen Lernstand')).toEqual({ kind: 'suggest', topic: '' });
  });
  it('verwechselt nichts mit anderen Befehlen', () => {
    for (const s of ['Prüfe meine Mails', 'Erstelle eine Excel-Tabelle für meinen Dienstplan', 'Frag mich nicht', 'Lernmodus', 'Wie spät ist es?', 'Öffne Word'])
      expect(parseLearnCommand(s)).toBeNull();
  });
  it('liest Antwort-Buchstaben und Steuerwörter', () => {
    expect(parseAnswerLetter('B')).toBe(1);
    expect(parseAnswerLetter('Antwort C.')).toBe(2);
    expect(parseAnswerLetter('Ich nehme A')).toBe(0);
    expect(parseAnswerLetter('die vierte')).toBe(3);
    expect(parseAnswerLetter('Be.')).toBe(1);
    expect(parseAnswerLetter('Ich weiß es nicht')).toBeNull();
    expect(parseAnswerLetter('Bitte schreib eine Mail')).toBeNull();
    expect(parseLearnVoice('Weiter.')).toBe('next');
    expect(parseLearnVoice('Umdrehen')).toBe('flip');
    expect(parseLearnVoice('Wusste ich')).toBe('knew');
    expect(parseLearnVoice('Wusste ich nicht')).toBe('again');
    expect(parseLearnVoice('Nochmal')).toBe('again');
    expect(parseLearnVoice('Frage wiederholen')).toBe('repeat');
    expect(parseLearnVoice('Wie ist das Wetter')).toBeNull();
  });
});

const QUIZ = `THEMA: Dekubitus
FRAGE: Was ist die wichtigste Maßnahme zur Dekubitusprophylaxe?
A: Regelmäßige Druckentlastung durch Positionswechsel
B: Häufiges Massieren geröteter Stellen
C: Föhnen der Haut
D: Eisanwendung
RICHTIG: A
WARUM: Druckentlastung verhindert, dass Gewebe zu lange schlecht durchblutet wird.

**FRAGE 2:** Welcher Test prüft eine Rötung?
A) Fingertest
B) Lagerungstest
C) Schellong-Test
D) Romberg-Test
**RICHTIG:** A
WARUM: Lässt sich die Rötung wegdrücken, ist es noch kein Dekubitus Kategorie 1.

FRAGE: Kaputte Frage ohne Antworten
RICHTIG: B`;

describe('Lernen: KI-Antworten lesen', () => {
  it('liest Quizfragen, verwirft kaputte und mischt die Antworten', () => {
    let seed = 0.7;
    const q = parseQuiz(QUIZ, 'Allgemein', () => (seed = (seed * 9301 + 0.49297) % 1));
    expect(q).toHaveLength(2);
    for (const item of q) {
      expect(item.options).toHaveLength(4);
      expect(item.topic).toBe('Dekubitus');
      expect(item.why.length).toBeGreaterThan(10);
    }
    expect(q[0].options[q[0].correct]).toMatch(/Druckentlastung/);
    expect(q[1].options[q[1].correct]).toBe('Fingertest');
    // ohne Mischen bleibt A an Stelle 0
    const fixed = parseQuiz(QUIZ, 'x', () => 0.999);
    expect(fixed[0].options[fixed[0].correct]).toMatch(/Druckentlastung/);
  });
  it('liest Karteikarten in beiden Formaten', () => {
    const c = parseCards('VORNE: Was ist Zyanose?\nHINTEN: Blaufärbung der Haut.\n**VORNE:** Hypotonie | **HINTEN:** niedriger Blutdruck\nVORNE: ohne Rückseite');
    expect(c).toEqual([
      { front: 'Was ist Zyanose?', back: 'Blaufärbung der Haut.' },
      { front: 'Hypotonie', back: 'niedriger Blutdruck' }
    ]);
  });
  it('liest Fallbeispiele auch über mehrere Zeilen', () => {
    const f = parseCase('FALL: Frau K., 82 Jahre, lebt im Pflegeheim.\nSie ist seit einer Woche bettlägerig und trinkt wenig.\nFRAGE: Welche Risiken siehst du?\nFRAGE: Welche Maßnahmen planst du?\nFRAGE: Wie sprichst du mit ihr?');
    expect(f?.story).toMatch(/bettlägerig/);
    expect(f?.questions).toHaveLength(3);
    expect(parseCase('FALL: zu kurz')).toBeNull();
  });
  it('liest Bewertungen mit Punkten, auch halbe', () => {
    const fb = parseFeedback('FRAGE 1: richtig – gut erkannt\n**FRAGE 2:** teilweise - Trinkprotokoll fehlt\nFRAGE 3: falsch – zu allgemein\nPUNKTE: 1,5 von 3\nTIPP: Wiederhole die Prophylaxen.');
    expect(fb.items.map((i) => i.verdict)).toEqual(['richtig', 'teilweise', 'falsch']);
    expect(fb.got).toBe(1.5);
    expect(fb.of).toBe(3);
    expect(fb.tip).toMatch(/Prophylaxen/);
    // ohne PUNKTE-Zeile selbst zählen
    const fb2 = parseFeedback('SCHRITT 1: gut – ok\nSCHRITT 2: teilweise – x\nSCHRITT 3: fehlt – y');
    expect(fb2.got).toBe(1.5);
    expect(fb2.of).toBe(3);
  });
});

describe('Lernen: Bindestriche', () => {
  it('wandelt geschützte Bindestriche der KI um', () => {
    expect(fixHyphens('Typ\u20112\u2011Diabetes, Alzheimer\u2011Demenz, Silben\u00ADtrennung')).toBe('Typ-2-Diabetes, Alzheimer-Demenz, Silbentrennung');
    expect(parseCase('FALL: Frau M., 72 Jahre, hat Typ\u20112\u2011Diabetes und lebt allein in ihrer Wohnung.\nFRAGE: Welche Risiken?\nFRAGE: Welche Maßnahmen?')?.story).toMatch(/Typ-2-Diabetes/);
    expect(parseCards('VORNE: Timed\u2011Up\u2011and\u2011Go\nHINTEN: Mobilitäts\u2011Test')).toEqual([{ front: 'Timed-Up-and-Go', back: 'Mobilitäts-Test' }]);
  });
});

describe('Lernen: Sicherheit', () => {
  it('entfernt Dosierungen, lässt Trinkmengen und Werte stehen', () => {
    expect(noDosing('Gib 500 mg Paracetamol')).toBe('Gib laut Arztanordnung Paracetamol');
    expect(noDosing('8 Einheiten Insulin vor dem Essen')).toMatch(/laut Arztanordnung/);
    expect(noDosing('2 Tabletten morgens')).toBe('laut Arztanordnung morgens');
    expect(hasDosing('Trinkmenge 1500 ml am Tag, Blutdruck 120/80')).toBe(false);
    expect(noDosing('Puls 80 pro Minute')).toBe('Puls 80 pro Minute');
  });
  it('entfernt Dosierungen auch aus Quizfragen', () => {
    const q = parseQuiz('FRAGE: Wie viel?\nA: 500 mg\nB: 1 g\nC: nichts\nD: alles\nRICHTIG: A\nWARUM: laut Plan 500 mg.', 'x', () => 0.999);
    expect(q[0].options[0]).toBe('laut Arztanordnung');
  });
  it('anonymisiert Namen und Geburtsdaten, lässt Initialen in Ruhe', () => {
    expect(anonymize('Frau Müller hat Schmerzen').text).toBe('Frau M. hat Schmerzen');
    expect(anonymize('Herr Schmidt-Weber, geb. 12.03.1941').text).toBe('Herr S., geb. [Datum entfernt]');
    expect(anonymize('Frau K. ist 82').changed).toBe(false);
  });
  it('alle Prompts verbieten Dosierungen', () => {
    expect(QUIZ_PROMPT(5)).toMatch(/Keine Dosierungen/);
  });
});

describe('Lernen: Lernstand und Karteikarten', () => {
  it('zählt Antworten und findet schwache Themen', () => {
    let s = EMPTY_STATS;
    s = recordAnswer(s, 'diabetes', false, '2026-12-04');
    s = recordAnswer(s, 'Diabetes', false, '2026-12-04');
    s = recordAnswer(s, 'Diabetes', true, '2026-12-04');
    s = recordAnswer(s, 'Hygiene', true, '2026-12-04');
    s = recordAnswer(s, 'Hygiene', true, '2026-12-04');
    expect(s.topics.Diabetes).toEqual({ right: 1, wrong: 2, last: '2026-12-04' });
    expect(weakTopics(s)).toEqual([{ topic: 'Diabetes', rate: 1 / 3 }]);
    const sug = suggestText(s, '2026-12-04');
    expect(sug.text).toMatch(/Diabetes/);
    expect(sug.text).toMatch(/33 Prozent/);
    expect(sug.text).not.toMatch(/[*#•]/);
  });
  it('schlägt ohne Lernstand ein Startthema vor', () => {
    expect(suggestText(EMPTY_STATS).text).toMatch(/Frag mich ab zu Pflegeprozess/);
  });
  it('Lernkartei: gewusst → später, nicht gewusst → heute', () => {
    const { stats, added } = addCards(EMPTY_STATS, 'Hygiene', [{ front: 'Was ist MRSA?', back: 'Ein resistenter Keim.' }, { front: 'was ist mrsa?', back: 'doppelt' }], '2026-12-04');
    expect(added).toHaveLength(1);
    expect(dueCards(stats, '2026-12-04')).toHaveLength(1);
    const g = gradeCard(added[0], true, '2026-12-04');
    expect(g).toMatchObject({ box: 2, due: '2026-12-06' });
    expect(gradeCard(g, false, '2026-12-06')).toMatchObject({ box: 1, due: '2026-12-06' });
    expect(gradeCard({ ...g, box: 5 }, true, '2026-12-31')).toMatchObject({ box: 5, due: '2027-01-16' });
  });
  it('prüft gespeicherten Lernstand streng', () => {
    const s = cleanStats({ topics: { hygiene: { right: 3, wrong: -2, last: 'kaputt' }, '': { right: 1 } }, cards: [{ front: 'a', back: 'b', box: 9 }, { front: '', back: 'x' }, 'Unsinn'] });
    expect(s.topics.Hygiene.right).toBe(3);
    expect(s.topics.Hygiene.wrong).toBe(0);
    expect(Object.keys(s.topics)).toEqual(['Hygiene']);
    expect(s.cards).toHaveLength(1);
    expect(s.cards[0].box).toBe(1);
    expect(cleanStats(null)).toEqual({ topics: {}, cards: [] });
  });
  it('liest Fragen natürlich vor', () => {
    const t = speakQuestion({ topic: 'x', q: 'Was ist richtig?', options: ['Eins.', 'Zwei', 'Drei', 'Vier'], correct: 0, why: '' }, 1, 5);
    expect(t).toBe('Frage eins von fünf. Was ist richtig? A: Eins. B: Zwei. C: Drei. D: Vier.');
  });
});
