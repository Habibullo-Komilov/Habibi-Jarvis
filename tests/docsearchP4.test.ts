import { describe, expect, it } from 'vitest';
import { isStopWord, parseDocSearch } from '../src/shared/docsearch';
import { groqRetryMs } from '../src/main/router';
import { isMailQuestion } from '../src/main/google';

describe('Mail-Frage nicht falsch erkennen (machte Anfragen lang und langsam)', () => {
  it('„Antworte nur mit der Zahl“ ist keine Mail-Frage', () => {
    expect(isMailQuestion('Was ist 2 plus 3? Antworte nur mit der Zahl.')).toBe(false);
    expect(isMailQuestion('Antworte kurz: Wie spät ist es?')).toBe(false);
  });
  it('echte Mail-Fragen bleiben erkannt', () => {
    for (const t of ['Habe ich neue Mails?', 'Was steht im Posteingang?', 'Antworte ihm, dass ich komme', 'Beantworte die Nachricht von Anna', 'Wer hat mir geschrieben?'])
      expect(isMailQuestion(t), t).toBe(true);
  });
});

const terms = (t: string) => parseDocSearch(t)?.terms ?? null;

describe('P4 Dateisuche: Suchwörter ohne Füllwörter', () => {
  const cases: [string, string[]][] = [
    ['Suche in meinen Dokumenten nach Rechnung', ['Rechnung']], // Fehler vom 25.11.: vorher „Dokumenten Rechnung“
    ['Such in meinen Dateien nach dem Mietvertrag', ['Mietvertrag']],
    ['Kannst du bitte meine Rechnung von Vodafone suchen', ['Rechnung', 'Vodafone']],
    ['Finde meinen Lebenslauf', ['Lebenslauf']],
    ['Wo ist meine Steuererklärung', ['Steuererklärung']],
    ['Zeig mir die Bescheide vom Jobcenter', ['Bescheide', 'Jobcenter']],
    ['Suche auf dem Laptop in den Ordnern nach dem Arbeitsvertrag', ['Arbeitsvertrag']],
    ['Jarvis, such mal schnell das Zeugnis', ['Zeugnis']],
    ['Suche den Kontoauszug von letzter Woche', ['Kontoauszug']]
  ];
  for (const [input, want] of cases) it(input, () => expect(terms(input)).toEqual(want));
  it('Füllwörter auch mit Endungen', () => {
    for (const w of ['Dokumenten', 'Dokumente', 'Dateien', 'Ordnern', 'meinen']) expect(isStopWord(w)).toBe(true);
    for (const w of ['Rechnung', 'Rechnungen', 'Vertrag', 'Vodafone', 'Zeugnis', 'Bescheide']) expect(isStopWord(w)).toBe(false);
  });
});

describe('P2 Groq „zu viele Anfragen“: warten statt Offline-KI', () => {
  it('Grenze pro Minute mit Wartezeit → warten', () => {
    expect(groqRetryMs('Rate limit reached ... on tokens per minute (TPM). Please try again in 2.5s.')).toBe(2800);
    expect(groqRetryMs('Please try again in 450ms')).toBe(750);
  });
  it('ohne Zeitangabe → 3 s', () => expect(groqRetryMs('Groq: Zu viele Anfragen')).toBe(3000));
  it('Tagesgrenze oder zu lange → nicht warten', () => {
    expect(groqRetryMs('Rate limit reached on tokens per day (TPD). Please try again in 1m2.5s')).toBeNull();
    expect(groqRetryMs('Please try again in 45s')).toBeNull();
  });
});
