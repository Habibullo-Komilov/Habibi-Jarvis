// Stufen 2–4 (26.11.2026): Sprache weitergeben, natürliche Antworten, Verlauf sauber, keine endlosen Wartezustände
import { describe, expect, it } from 'vitest';
import { offlineSystemPrompt, spokenLangLine, systemPrompt } from '../src/main/providers';
import { dropNoiseTurns } from '../src/shared/sttcheck';
import { isCalendarQuestion } from '../src/main/calendar';
import { offlineTooSlow } from '../src/main/router';
import { spokenError } from '../src/renderer/lib/conversation';

const GB = 1024 ** 3;

describe('Stufe 2: Antwort in der gesprochenen Sprache', () => {
  it('erkannte Sprache → klare Anweisung an die KI', () => {
    expect(spokenLangLine('ru')).toMatch(/auf Russisch gesprochen – antworte auf Russisch/);
    expect(spokenLangLine('en')).toMatch(/Englisch/);
    expect(spokenLangLine('tg')).toMatch(/NICHT Usbekisch/);
    expect(spokenLangLine('nn')).toBe('');
    expect(spokenLangLine(undefined)).toBe('');
  });
  it('kommt in die Anweisung (online)', () => {
    expect(systemPrompt('H', new Date(), false, '', true, 'ru')).toMatch(/antworte auf Russisch/);
    expect(systemPrompt('H', new Date(), false, '', true)).not.toMatch(/gerade auf .* gesprochen/);
  });
});

describe('Stufe 3: natürliche Gesprächsführung', () => {
  const p = systemPrompt('Alex', new Date(), false, '', true);
  it('immer „du“, direkt antworten, nicht wiederholen', () => {
    expect(p).toMatch(/immer mit „du“ an, nie mit „Sie“/);
    expect(p).toMatch(/beantworte die Frage direkt/);
    expect(p).toMatch(/Wiederhole nicht/);
  });
  it('bei unklarer Erkennung: kurz nachfragen statt raten, keine Aufgaben-Liste', () => {
    expect(p).toMatch(/rate nicht/);
    expect(p).toMatch(/EINEM kurzen Satz nach/);
    expect(p).toMatch(/ohne Liste möglicher Aufgaben/);
  });
  it('keine erfundenen Fähigkeiten oder Befehle (heute: „Sag: Such Visual Studio“, „ich starte die Musik“)', () => {
    expect(p).toMatch(/Erfinde auch keine Fähigkeiten/);
    expect(p).toMatch(/nur Befehle, die es wirklich gibt/);
    expect(p).not.toMatch(/Sag: Such meinen Mietvertrag/);
  });
  it('Englisch steht in der Sprachliste, Tadschikisch ≠ Usbekisch', () => {
    expect(p).toMatch(/Deutsch, Englisch, Russisch, Tadschikisch oder Persisch/);
    expect(p).toMatch(/nicht mit Usbekisch/);
  });
  it('vorlesbar schreiben', () => {
    expect(p).toMatch(/minus 6 Grad/);
    expect(p).toMatch(/höchstens drei Themen/);
  });
  it('Offline-Anweisung: du, Verlauf, kein Datum ungefragt, nachfragen', () => {
    const o = offlineSystemPrompt('Alex', true);
    expect(o).toMatch(/immer mit „du“/);
    expect(o).toMatch(/Nenne Datum oder Uhrzeit nur, wenn danach gefragt/);
    expect(o).toMatch(/frag in einem kurzen Satz nach/);
  });
  it('alte Geräusch-Runden fliegen aus dem Verlauf, echte bleiben', () => {
    const msgs = [
      { role: 'user', content: 'Erkläre mir Diabetes einfach.' },
      { role: 'assistant', content: 'Diabetes ist …' },
      { role: 'user', content: '[Geräusch]' },
      { role: 'assistant', content: 'Ich brauche Datum, Uhrzeit und Zielort der Arztfahrt …' },
      { role: 'user', content: '*Gelächter*' },
      { role: 'assistant', content: 'Ich nehme das Lachen gern an …' },
      { role: 'user', content: 'Was habe ich dich gerade gefragt?' }
    ];
    expect(dropNoiseTurns(msgs).map((m) => m.content)).toEqual(['Erkläre mir Diabetes einfach.', 'Diabetes ist …', 'Was habe ich dich gerade gefragt?']);
  });
  it('„Was habe ich dich gerade gefragt?“ holt keine Kalenderdaten mehr', () => {
    expect(isCalendarQuestion('Was habe ich dich gerade gefragt?')).toBe(false);
    expect(isCalendarQuestion('Was habe ich heute?')).toBe(true);
    expect(isCalendarQuestion('Was habe ich nächste Woche vor?')).toBe(true);
  });
});

describe('Stufe 4: Offline-KI nur, wenn sie realistisch antworten kann', () => {
  const model = { loaded: false, sizeBytes: 3.1 * GB };
  it('0,3 GB frei (heute gemessen: nach 60 s kein Wort) → nicht ausweichen, Grund nennen', () => {
    expect(offlineTooSlow(model, 0.3 * GB)).toMatch(/nur 0,3 GB Arbeitsspeicher frei/);
  });
  it('1,7 GB frei (gemessen: Antwort nach 16–40 s) → in Ordnung', () => {
    expect(offlineTooSlow(model, 1.7 * GB)).toBeNull();
  });
  it('Modell schon geladen → immer in Ordnung', () => {
    expect(offlineTooSlow({ ...model, loaded: true }, 0.2 * GB)).toBeNull();
  });
  it('Fehler zum Vorlesen: kurz, erster Satz, ohne Klammern', () => {
    const s = spokenError('Die Offline-KI antwortet nicht (nach 90 Sekunden noch kein Wort). Vermutlich ist zu wenig Arbeitsspeicher frei.');
    expect(s).toBe('Entschuldige. Die Offline-KI antwortet nicht.');
  });
});
