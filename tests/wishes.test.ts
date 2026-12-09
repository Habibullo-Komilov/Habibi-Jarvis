import { describe, expect, it } from 'vitest';
import { parseWishCommand, wishLine } from '../src/shared/wishes';

describe('0.46: Wunschliste', () => {
  it('Wünsche erkennen', () => {
    expect(parseWishCommand('Jarvis, merk dir als Wunsch: Musik von Spotify abspielen')).toEqual({ kind: 'add', text: 'Musik von Spotify abspielen' });
    expect(parseWishCommand('Ich wünsche mir, dass du Videos schneiden kannst')).toEqual({ kind: 'add', text: 'Videos schneiden kannst' });
    expect(parseWishCommand('Neuer Wunsch, schönere Globus-Ansicht')).toEqual({ kind: 'add', text: 'Schönere Globus-Ansicht' });
    expect(parseWishCommand('Lies meine Wünsche vor')).toEqual({ kind: 'list' });
  });
  it('löst nicht bei Notizen aus', () => {
    expect(parseWishCommand('Merk dir, dass der Schlüssel beim Nachbarn ist')).toBeNull();
    expect(parseWishCommand('Öffne Word')).toBeNull();
  });
  it('eine saubere Zeile', () => {
    expect(wishLine('Zeile 1\nZeile 2', new Date(2026, 11, 3, 21, 40))).toBe('- 03.12.2026, 21:40 – Zeile 1 Zeile 2');
  });
});
