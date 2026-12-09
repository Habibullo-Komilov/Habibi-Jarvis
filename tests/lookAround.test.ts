import { describe, expect, it } from 'vitest';
import { lookInstruction, parseLookCommand, splitPlace } from '../src/shared/lookAround';

describe('0.41: „Wo bin ich?“ mit der Kamera', () => {
  it('Befehle', () => {
    for (const s of ['Jarvis, wo bin ich?', 'Wo bin ich gerade', 'In welcher Stadt bin ich?', 'Hey Jarvis, wo befinde ich mich?', 'Schau mal, wo ich bin']) expect(parseLookCommand(s), s).toBe('where');
    for (const s of ['Was siehst du?', 'Beschreib mir die Umgebung', 'Schau dich um', 'Was ist hier?']) expect(parseLookCommand(s), s).toBe('describe');
    for (const s of ['Wo bin ich auf der Karte', 'Wo ist der Bahnhof Beispielstadt?', 'Was siehst du in meinem Kalender für morgen und übermorgen alles so an Terminen', 'Notfall']) expect(parseLookCommand(s), s).toBeNull();
  });
  it('Anleitung schützt Personen und verlangt die ORT-Zeile', () => {
    expect(lookInstruction('where')).toMatch(/Personen beschreibst oder erkennst du NICHT/);
    expect(lookInstruction('where')).toMatch(/ORT: unbekannt/);
    expect(lookInstruction('describe')).not.toMatch(/ORT:/);
  });
  it('Ort aus der Antwort lesen', () => {
    expect(splitPlace('Ich sehe ein gelbes Ortsschild „Beispielstadt“ und den Bahnhof.\nORT: Bahnhofsplatz, Beispielstadt')).toEqual({ text: 'Ich sehe ein gelbes Ortsschild „Beispielstadt“ und den Bahnhof.', place: 'Bahnhofsplatz, Beispielstadt' });
    expect(splitPlace('Ich sehe nur eine Wand.\nORT: unbekannt')).toEqual({ text: 'Ich sehe nur eine Wand.', place: null });
    expect(splitPlace('**ORT:** Marktplatz, Hannover')).toEqual({ text: '', place: 'Marktplatz, Hannover' });
    expect(splitPlace('Keine Zeile.')).toEqual({ text: 'Keine Zeile.', place: null });
  });
});
