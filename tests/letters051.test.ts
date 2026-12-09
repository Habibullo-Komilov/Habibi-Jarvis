import { describe, expect, it } from 'vitest';
import { lookInstruction, parseLookCommand } from '../src/shared/lookAround';
import { isLetterRequest, letterInstructions } from '../src/shared/routines';

describe('0.51: Dokumente & Briefe', () => {
  it('Brief mit der Kamera lesen', () => {
    for (const s of ['Jarvis, lies diesen Brief', 'Scann den Brief', 'Erklär mir diesen Bescheid', 'Was steht in diesem Brief?']) expect(parseLookCommand(s), s).toBe('letter');
    expect(parseLookCommand('Wo bin ich?')).toBe('where');
    expect(lookInstruction('letter')).toMatch(/Fristen mit Datum/);
    expect(lookInstruction('letter')).not.toMatch(/ORT:/);
  });
  it('Nachrichten, Kommentare, Rechte lösen die Briefe-Hilfe aus', () => {
    for (const s of ['Was soll ich darauf antworten?', 'Erklär mir diese Nachricht', 'Wie antworte ich auf diesen Kommentar', 'Darf mein Chef mich am freien Tag anrufen?', 'Was sind meine Rechte als Azubi?'])
      expect(isLetterRequest(s), s).toBe(true);
    expect(isLetterRequest('Wie spät ist es?')).toBe(false);
  });
  it('Anleitung: keine Rechtsberatung, Beratungsstellen, drei Antworten', () => {
    const t = letterInstructions();
    expect(t).toMatch(/keine Rechtsberatung im Einzelfall/);
    expect(t).toMatch(/Verbraucherzentrale/);
    expect(t).toMatch(/Beratungshilfe beim Amtsgericht/);
    expect(t).toMatch(/freundlich\*\*, \*\*sachlich\*\*, \*\*bestimmt/);
  });
});

import { isChatReplyHelp, isReplyDictation } from '../src/shared/routines';
describe('0.51: Nachricht ≠ E-Mail-Diktat', () => {
  it('Rat zu Chat-Nachricht', () => {
    const s = 'Was soll ich darauf antworten? Nachricht von meiner Kollegin: „Kannst du morgen meine Frühschicht übernehmen?“';
    expect(isChatReplyHelp(s)).toBe(true);
    expect(isReplyDictation(s)).toBe(false);
  });
  it('E-Mail-Diktat bleibt', () => {
    expect(isReplyDictation('Antworte auf die Mail von Max: ich komme morgen')).toBe(true);
    expect(isReplyDictation('Schreib Anna eine Nachricht zurück, dass ich später komme')).toBe(true);
  });
});
