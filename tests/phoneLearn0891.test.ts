import { describe, expect, it } from 'vitest';
import { isQuizStop, PHONE_NOTE, phoneAnswer, phoneBookAnswer, phoneCards, phonePlain, phoneQuestion, photoClaimGuard, type PhoneQuiz } from '../src/shared/phoneLearn';
import { parseLearnCommand } from '../src/shared/learn';
import { parseBookCommand } from '../src/shared/books';

const quiz: PhoneQuiz = {
  items: [
    { topic: 'Diabetes', q: 'Was ist ein Zeichen der Unterzuckerung?', options: ['Zittern', 'Durst', 'Juckreiz', 'Fieber'], correct: 0, why: 'Zittern und Schwitzen sind typische Warnzeichen.' },
    { topic: 'Diabetes', q: 'Wer legt die Insulin-Dosis fest?', options: ['Pflegekraft', 'Arzt', 'Angehörige', 'Apotheke'], correct: 1, why: '' }
  ],
  idx: 0,
  score: 0,
  topic: 'Diabetes',
  exam: false,
  source: 'Quelle: dein Buch „Testbuch Pflege“ – Seiten 5'
};

describe('0.89.1 Lernen auf dem Handy', () => {
  it('stellt Fragen als Text mit A–D', () => {
    expect(phoneQuestion(quiz)).toBe(
      'Frage 1/2 – Diabetes\nWas ist ein Zeichen der Unterzuckerung?\nA) Zittern\nB) Durst\nC) Juckreiz\nD) Fieber\n\nAntworte mit A, B, C oder D („Stopp“ beendet das Quiz).'
    );
  });
  it('wertet Antworten aus und führt bis zum Ende', () => {
    const a = phoneAnswer(quiz, 0, 'HINWEIS');
    expect(a.text).toMatch(/^✅ Richtig!\nZittern und Schwitzen/);
    expect(a.text).toMatch(/Frage 2\/2/);
    expect(a.next).toMatchObject({ idx: 1, score: 1 });
    const b = phoneAnswer(a.next!, 3, 'HINWEIS');
    expect(b.next).toBeNull();
    expect(b.text).toMatch(/❌ Leider nicht\. Richtig ist B\) Arzt\./);
    expect(b.text).toMatch(/Fertig: 1 von 2 richtig\./);
    expect(b.text).toMatch(/Quelle: dein Buch/);
    expect(b.text).toMatch(/HINWEIS$/);
  });
  it('erkennt „Stopp“', () => {
    for (const s of ['Stopp', 'Abbrechen', 'Quiz beenden', 'Jarvis, stopp!']) expect(isQuizStop(s), s).toBe(true);
    for (const s of ['B', 'Stoppuhr stellen']) expect(isQuizStop(s), s).toBe(false);
  });
  it('Karteikarten als Liste', () => {
    expect(phoneCards([{ front: 'Hypoglykämie', back: 'Unterzuckerung' }], 'Diabetes')).toBe('Karteikarten – Diabetes\n\n1. Hypoglykämie\n   → Unterzuckerung');
  });
  it('Buch-Antwort ganz, mit nummerierten Fundstellen', () => {
    const src = [{ n: 1, bookId: 'a', title: 'Testbuch Pflege', page: 2, snippet: '' }, { n: 2, bookId: 'a', title: 'Testbuch Pflege', page: 3, snippet: '' }];
    expect(phoneBookAnswer({ found: true, answer: 'Bobath … [1]. Kinästhetik … [2].', spoken: '', line: '', sources: src, where: 'offline' })).toBe(
      'Bobath … [1]. Kinästhetik … [2].\n\nFundstellen:\n[1] „Testbuch Pflege“, Seite 2\n[2] „Testbuch Pflege“, Seite 3\n(offline beantwortet)'
    );
    expect(phoneBookAnswer({ found: false, answer: '', spoken: '', line: '', sources: [], where: null })).toBe('Dazu steht in deinen Büchern nichts Passendes.');
  });
  it('0.89.2: erfundene Foto-Aktion bekommt einen ehrlichen Hinweis (wie am 06.12. vom Handy)', () => {
    const fake = 'Foto aufgenommen und gespeichert. Du kannst es jetzt anschauen oder teilen.';
    expect(photoClaimGuard(fake, true)).toMatch(/Vom Handy aus kann ich keine Fotos .* nichts aufgenommen/);
    expect(photoClaimGuard('Ich habe das Bild gespeichert.', false)).toMatch(/Im Gespräch kann ich keine Fotos/);
    expect(photoClaimGuard(photoClaimGuard(fake, true), true).match(/Hinweis von Jarvis/g)).toHaveLength(1);
    expect(photoClaimGuard('Fotos von Wunden darfst du nur nach Einwilligung machen.', true)).toBe('Fotos von Wunden darfst du nur nach Einwilligung machen.');
    expect(PHONE_NOTE).toMatch(/KEINE Fotos/);
  });
  it('0.89.2: Antworten ohne Markdown fürs Handy', () => {
    expect(phonePlain('Ich kann:\n- **Kalender**: Termine\n- *Listen*\n## Titel\n`Öffne Word`')).toBe('Ich kann:\n• Kalender: Termine\n• Listen\nTitel\nÖffne Word');
  });
  it('versteht die Sätze aus dem Wunschtext des Inhabers', () => {
    expect(parseLearnCommand('Jarvis, frag mich heute zehn Prüfungsfragen zu Diabetes')).toEqual({ kind: 'exam', topic: 'Diabetes' });
    expect(parseLearnCommand('Frag mich 5 Fragen zu Dekubitus')).toEqual({ kind: 'quiz', topic: 'Dekubitus' });
    expect(parseBookCommand('Jarvis, öffne mein Pflegebuch und erkläre mir das Expertenstandard-Thema Dekubitus')).toMatchObject({ kind: 'ask', question: 'erkläre mir das Expertenstandard-Thema Dekubitus' });
  });
});
