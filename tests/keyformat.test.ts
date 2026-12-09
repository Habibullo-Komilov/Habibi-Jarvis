// Schlüssel-Art prüfen (0.21.1) – nur erfundene Beispiel-Schlüssel
import { describe, expect, it } from 'vitest';
import { guessProvider, keyProblem } from '../src/shared/keyformat';

const GROQ = 'gsk_' + 'A1b2C3d4' + 'E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t0UvWx';
const GEMINI_A = 'AIza' + 'SyD-Beispiel_nur_fuer_Tests_1234567';
const GEMINI_Q = 'AQ.' + 'Ab8RN6_Beispiel_nur_fuer_Tests_4chA';
const OPENAI = 'sk-' + 'proj-Beispiel_nur_fuer_Tests_1234567890';

describe('Schlüssel-Art', () => {
  it('erkennt den Anbieter am Anfang', () => {
    expect(guessProvider(GROQ)).toBe('groq');
    expect(guessProvider(GEMINI_A)).toBe('gemini');
    expect(guessProvider(GEMINI_Q)).toBe('gemini');
    expect(guessProvider(OPENAI)).toBe('openai');
    expect(guessProvider('hallo')).toBeNull();
  });
  it('richtiger Schlüssel am richtigen Platz → in Ordnung', () => {
    expect(keyProblem('groq', GROQ)).toBeNull();
    expect(keyProblem('gemini', GEMINI_Q)).toBeNull();
    expect(keyProblem('openai', OPENAI)).toBeNull();
    expect(keyProblem('groq', '  ' + GROQ + '\n')).toBeNull(); // Ränder werden ignoriert
  });
  it('Gemini-Schlüssel im Groq-Feld wird abgelehnt (der Fehler von heute)', () => {
    expect(keyProblem('groq', GEMINI_Q)).toMatch(/Gemini-Schlüssel, kein Groq-Schlüssel/);
    expect(keyProblem('openai', GEMINI_Q)).toMatch(/Gemini-Schlüssel, kein OpenAI-Schlüssel/);
  });
  it('leer, Leerzeichen, Bild/Text statt Schlüssel', () => {
    expect(keyProblem('groq', '')).toMatch(/leer/);
    expect(keyProblem('groq', 'gsk_abc def')).toMatch(/Leerzeichen/);
    expect(keyProblem('groq', 'x'.repeat(400))).toMatch(/zu lang/);
    expect(keyProblem('groq', 'irgendwas')).toMatch(/beginnt mit „gsk_“/);
  });
});
