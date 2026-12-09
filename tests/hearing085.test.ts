import { describe, expect, it } from 'vitest';
import { answerDigits, buildSttPrompts, colognePhonetic, doubtStep, isDoubtful, levenshtein, matchApp, parseChoice, sameUtterance, vocabFix } from '../src/shared/sttVocab';
import { computeCalibration, isWakeCalibCommand, sensitivityFor } from '../src/shared/wakeCalib';
import { groqSttForm, groqTranscribeDetailed } from '../src/main/groqStt';
import { WAKE_WORKER, wakeThreshold } from '../src/main/wakeword';
import { GROQ_PROMPT } from '../src/shared/sttcheck';

const APPS = ['Word', 'Excel', 'PowerPoint', 'Editor', 'Explorer', 'Chrome', 'Edge', 'Firefox', 'Paint', 'Outlook', 'Teams', 'Spotify', 'VLC'];

describe('0.85 q1: Wortliste und Programmnamen', () => {
  it('Kölner Phonetik', () => {
    expect(colognePhonetic('Müller-Lüdenscheidt')).toBe('65752682');
    expect(colognePhonetic('Wikipedia')).toBe('3412');
    expect(colognePhonetic('Wert')).toBe(colognePhonetic('Word'));
    expect(colognePhonetic('Krom')).toBe(colognePhonetic('Chrome'));
    expect(levenshtein('exel', 'excel')).toBe(1);
  });
  it('baut Hinweis-Texte – Vornamen nur für die Offline-Erkennung', () => {
    const p = buildSttPrompts({ apps: ['Word', 'Excel', 'Word'], names: ['Ayse', 'Mehmet'] });
    expect(p.whisper.startsWith('Hallo Jarvis. Word, Excel, Einkaufsliste')).toBe(true);
    expect(p.whisper).toMatch(/Ayse, Mehmet\.$/);
    expect(p.groq.startsWith(GROQ_PROMPT)).toBe(true);
    expect(p.groq).not.toMatch(/Ayse|Mehmet/);
    expect(p.groq).toMatch(/Lernplan/);
    const long = buildSttPrompts({ apps: APPS, names: Array.from({ length: 20 }, (_, i) => `Name${i}`) });
    expect(long.whisper.length).toBeLessThanOrEqual(230);
    expect(long.groq.length).toBeLessThanOrEqual(420);
    expect(buildSttPrompts({ apps: ['<script>'], names: [] }).whisper).not.toMatch(/</);
  });
  it('korrigiert verhörte Programmnamen nur in kurzen Befehlen', () => {
    expect(vocabFix('Öffne Exel.', APPS)).toBe('Öffne Excel.');
    expect(vocabFix('Jarvis, öffne Pauerpoint', APPS)).toBe('Jarvis, öffne PowerPoint.');
    expect(vocabFix('Öffne Wert!', APPS)).toBe('Öffne Word!');
    expect(vocabFix('Starte Krom', APPS)).toBe('Starte Chrome.');
    expect(vocabFix('Büffne Wert!', APPS)).toBe('Öffne Word.');
    expect(vocabFix('Öffne Word.', APPS)).toBe('Öffne Word.');
    expect(vocabFix('Öffne die Tür', APPS)).toBe('Öffne die Tür');
    expect(vocabFix('Wie wird das Wetter morgen?', APPS)).toBe('Wie wird das Wetter morgen?');
    expect(vocabFix('Bitte erkläre mir, wie man in Excel eine Summe bildet und warum das wichtig ist.', APPS)).toMatch(/^Bitte/);
    expect(matchApp('xy', APPS)).toBeNull();
  });
});

describe('0.85 q2: Rückfrage bei unsicheren Befehlen', () => {
  it('erkennt Unsicherheit', () => {
    expect(isDoubtful({ engine: 'whisper', confidence: 0.48 })).toBe(true);
    expect(isDoubtful({ engine: 'whisper', confidence: 0.86 })).toBe(false);
    expect(isDoubtful({ engine: 'whisper', confidence: -1 })).toBe(false);
    expect(isDoubtful({ engine: 'groq', confidence: -1, avgLogprob: -0.9 })).toBe(true);
    expect(isDoubtful({ engine: 'groq', confidence: -1, avgLogprob: -0.2, noSpeech: 0.7 })).toBe(true);
    expect(isDoubtful({ engine: 'groq', confidence: -1, avgLogprob: -0.2, noSpeech: 0.01 })).toBe(false);
    expect(isDoubtful({ engine: 'groq', confidence: -1 })).toBe(false);
  });
  it('vergleicht zwei Erkennungen und fragt nur bei echten Unterschieden', () => {
    expect(sameUtterance('Öffne Word.', 'öffne word')).toBe(true);
    expect(sameUtterance('Jarvis, öffne Excel', 'Öffne Excel!')).toBe(true);
    expect(sameUtterance('Lösche die Einkaufsliste', 'Zeige die Einkaufsliste')).toBe(false);
    expect(doubtStep('Öffne Word.', 'Öffne Word')).toEqual({ kind: 'go', text: 'Öffne Word.' });
    const two = doubtStep('Lösche die Einkaufsliste', 'Zeige die Einkaufsliste');
    expect(two.kind).toBe('ask');
    expect(two.kind === 'ask' && two.question).toMatch(/eins: „Lösche die Einkaufsliste“, oder zwei: „Zeige die Einkaufsliste“/);
    const one = doubtStep('Öffne Paint', null);
    expect(one).toEqual({ kind: 'ask', options: ['Öffne Paint'], question: 'Ich bin nicht ganz sicher. Hast du gesagt: „Öffne Paint“? Sag Ja oder Nein.' });
  });
  it('versteht die Antwort', () => {
    expect(parseChoice('Eins.', 2)).toBe(0);
    expect(parseChoice('die zweite', 2)).toBe(1);
    expect(parseChoice('Jarvis, zwei', 2)).toBe(1);
    expect(parseChoice('zwei', 1)).toBeNull();
    expect(parseChoice('Ja, genau', 1)).toBe(0);
    expect(parseChoice('Ja, aber öffne lieber Excel', 1)).toBeNull(); // ein neuer Wunsch → normal weiter
    expect(parseChoice('Nein', 2)).toBe('cancel');
    expect(parseChoice('Wie spät ist es?', 2)).toBeNull();
    expect(parseChoice('Neun.', 1)).toBe('cancel');
    // kurze Antworten, die die Erkennung als Ziffer schreibt (gemessen: „Nein“ → „9“)
    expect(answerDigits('9.')).toBe('Nein.');
    expect(answerDigits('2')).toBe('Zwei.');
    expect(answerDigits('Neun!')).toBe('Nein.');
    expect(answerDigits('Ruf 112 an')).toBe('Ruf 112 an');
  });
});

describe('0.85 q2: Groq liefert Unsicherheits-Werte', () => {
  it('fragt mit Abschnitts-Werten und eigenem Hinweis', async () => {
    const f = groqSttForm(new Uint8Array(10), 'de-DE', 'Hallo Jarvis. Word.');
    expect(f.get('response_format')).toBe('verbose_json');
    expect(f.get('prompt')).toBe('Hallo Jarvis. Word.');
    const fake = (async () =>
      new Response(JSON.stringify({ text: 'Öffne Wort.', segments: [{ avg_logprob: -0.3, no_speech_prob: 0.02 }, { avg_logprob: -0.8, no_speech_prob: 0.1 }] }), { status: 200 })) as unknown as typeof fetch;
    expect(await groqTranscribeDetailed('k', new Uint8Array(10), 'de', 1000, fake)).toEqual({ text: 'Öffne Word.', avgLogprob: -0.8, noSpeech: 0.1 });
    const plain = (async () => new Response(JSON.stringify({ text: 'Hallo' }), { status: 200 })) as unknown as typeof fetch;
    expect(await groqTranscribeDetailed('k', new Uint8Array(10), 'de', 1000, plain)).toEqual({ text: 'Hallo' });
  });
});

describe('0.85 q3: „Hey Jarvis“ einmessen', () => {
  it('rechnet Schwelle und Empfindlichkeit aus', () => {
    const good = computeCalibration(0.02, [0.97, 0.95, 0.99]);
    expect(good).toMatchObject({ ok: true, threshold: 0.57, sensitivity: 0.36 });
    expect(wakeThreshold(good.sensitivity)).toBeCloseTo(0.57, 2);
    expect(good.text).toBe('Deine Stimme: 97 %, 95 %, 99 % · Raum: 2 %. Empfohlen: Empfindlichkeit 36 %.');
    // leise Stimme → empfindlicher
    expect(computeCalibration(0.05, [0.4, 0.5, 0.45])).toMatchObject({ ok: true, threshold: 0.25, sensitivity: 1 });
    // lauter Raum → Mitte + Warnung
    const loud = computeCalibration(0.6, [0.7, 0.8, 0.75]);
    expect(loud.ok).toBe(true);
    expect(loud.threshold).toBe(0.65);
    expect(loud.warn).toMatch(/Fernseher/);
    // kaum erkannt → nicht übernehmen
    expect(computeCalibration(0.01, [0.05, null, 0.1]).ok).toBe(false);
    expect(computeCalibration(null, [0.9, null, null]).ok).toBe(false);
    expect(sensitivityFor(0.75)).toBe(0);
    expect(sensitivityFor(0.25)).toBe(1);
  });
  it('Befehl und Mess-Modus im Hilfsprozess', () => {
    expect(isWakeCalibCommand('Hey Jarvis einmessen')).toBe(true);
    expect(isWakeCalibCommand('Jarvis, einmessen.')).toBe(true);
    expect(isWakeCalibCommand('Stell Hey Jarvis auf meine Stimme ein')).toBe(true);
    expect(isWakeCalibCommand('Mikrofon einrichten')).toBe(false);
    expect(WAKE_WORKER).toContain('if kind == "S":');
    expect(WAKE_WORKER).toContain('stat = max(stat, s); continue');
  });
});
