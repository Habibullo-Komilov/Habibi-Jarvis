// Wort des Tages (0.17.0)
import { describe, expect, it } from 'vitest';
import { dayNumber, isWordQuestion, WORDS, wordForPrompt, wordOfDay, wordSpoken } from '../src/shared/words';
import { morningInstructions } from '../src/shared/routines';

describe('Wortliste', () => {
  it('genug Wörter, alle vollständig, keine doppelten', () => {
    expect(WORDS.length).toBeGreaterThanOrEqual(100);
    for (const w of WORDS) {
      expect(w.wort.trim(), JSON.stringify(w)).not.toBe('');
      expect(w.bedeutung.length, w.wort).toBeGreaterThan(8);
      expect(w.beispiel, w.wort).toMatch(/[.!?]$/);
      expect(w.bedeutung, w.wort).not.toMatch(/richtig:/); // keine Korrekturhinweise im Text
    }
    const names = WORDS.map((w) => w.wort.toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });
  it('Nomen haben einen Artikel', () => {
    for (const w of WORDS.filter((x) => x.art === 'Nomen')) expect(w.wort, w.wort).toMatch(/^(der|die|das) \p{Lu}/u);
  });
});

describe('Auswahl pro Tag', () => {
  it('gleicher Tag → gleiches Wort, nächster Tag → anderes Wort', () => {
    const a = wordOfDay(new Date(2026, 10, 24, 0, 5));
    const b = wordOfDay(new Date(2026, 10, 24, 23, 55));
    const c = wordOfDay(new Date(2026, 10, 25, 8, 0));
    expect(a).toBe(b);
    expect(c).not.toBe(a);
  });
  it('alle Wörter kommen der Reihe nach dran', () => {
    const start = new Date(2026, 0, 1);
    const seen = new Set<string>();
    for (let i = 0; i < WORDS.length; i++) seen.add(wordOfDay(new Date(start.getFullYear(), 0, 1 + i)).wort);
    expect(seen.size).toBe(WORDS.length);
  });
  it('Tageszählung unabhängig von der Uhrzeit', () => {
    expect(dayNumber(new Date(2026, 10, 24, 1))).toBe(dayNumber(new Date(2026, 10, 24, 23)));
  });
});

describe('Fragen und Antworten', () => {
  it('erkennt die Frage', () => {
    for (const t of ['Was ist das Wort des Tages?', 'Jarvis, Wort des Tages bitte', 'Bring mir ein neues Wort bei']) expect(isWordQuestion(t), t).toBe(true);
    expect(isWordQuestion('Was bedeutet das Wort Frist?')).toBe(false); // das beantwortet die KI
  });
  it('Antwort und KI-Text', () => {
    const w = { wort: 'die Frist', art: 'Nomen' as const, bedeutung: 'ein Zeitraum', beispiel: 'Die Frist endet bald.' };
    expect(wordSpoken(w)).toBe('Das Wort des Tages ist „die Frist“ (Nomen). Bedeutung: ein Zeitraum. Beispiel: „Die Frist endet bald.“');
    expect(wordForPrompt(w)).toContain('Wort des Tages: „die Frist“');
  });
  it('Morgen-Briefing nennt das Wort des Tages', () => {
    expect(morningInstructions()).toMatch(/Wort des Tages/);
  });
});
