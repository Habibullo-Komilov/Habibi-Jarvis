import { describe, expect, it } from 'vitest';
import { findMemory, looksSecret, memoryForPrompt, memorySpoken, parseMemoryCommand } from '../src/shared/memory';
import { parseNoteCommand } from '../src/shared/personal';

const N = (id: string, text: string, at: number) => ({ id, text, at });

describe('Gedächtnis: Befehle', () => {
  it('erkennt Liste, Vergessen, An/Aus', () => {
    expect(parseMemoryCommand('Jarvis, was weißt du über mich?')).toEqual({ kind: 'list' });
    expect(parseMemoryCommand('Was hast du dir gemerkt')).toEqual({ kind: 'list' });
    expect(parseMemoryCommand('Vergiss das mit dem Frühdienst.')).toEqual({ kind: 'forget', what: 'Frühdienst' });
    expect(parseMemoryCommand('Vergiss, dass ich allergisch gegen Nüsse bin')).toEqual({ kind: 'forget', what: 'ich allergisch gegen Nüsse bin' });
    expect(parseMemoryCommand('Gedächtnis aus')).toEqual({ kind: 'toggle', on: false });
    expect(parseMemoryCommand('Gedächtnis an')).toEqual({ kind: 'toggle', on: true });
    expect(parseMemoryCommand('Vergiss es')).toBeNull();
    expect(parseMemoryCommand('Wie spät ist es?')).toBeNull();
  });
  it('„Merk dir“ bleibt eine Notiz (= Gedächtnis)', () => {
    expect(parseNoteCommand('Merk dir, dass ich diese Woche Frühdienst habe')).toEqual({ kind: 'add', text: 'Ich diese Woche Frühdienst habe' });
  });
});

describe('Gedächtnis: Schutz', () => {
  it('speichert keine Geheimnisse', () => {
    expect(looksSecret('Mein Passwort ist Sommer2026')).toBe(true);
    expect(looksSecret('PIN: 4711')).toBe(true);
    expect(looksSecret('IBAN DE89 3704 0044 0532 0130 00')).toBe(true);
    expect(looksSecret('Karte 4111 1111 1111 1111')).toBe(true);
    expect(looksSecret('Ich habe diese Woche Frühdienst')).toBe(false);
    expect(looksSecret('Ich muss mein Passwort bei der Bank ändern')).toBe(false);
    expect(looksSecret('Termin am 12.03.2027 um 14 Uhr')).toBe(false);
  });
});

describe('Gedächtnis: Suchen und für die KI', () => {
  const notes = [N('a', 'Ich habe diese Woche Frühdienst', 1000), N('b', 'Mein Chef heißt Herr K.', 2000), N('c', 'Ich bin allergisch gegen Nüsse', 3000)];
  it('findet den gemeinten Eintrag', () => {
    expect(findMemory(notes, 'Frühdienst').hit?.id).toBe('a');
    expect(findMemory(notes, 'mein Chef').hit?.id).toBe('b');
    expect(findMemory(notes, 'Nuss-Allergie').hit?.id).toBe('c');
    expect(findMemory(notes, 'Urlaub').hit).toBeNull();
  });
  it('bei mehreren gleich guten: nachfragen', () => {
    const two = [N('x', 'Termin beim Zahnarzt Montag', 1), N('y', 'Termin beim Hausarzt Freitag', 2)];
    const f = findMemory(two, 'Termin');
    expect(f.hit).toBeNull();
    expect(f.candidates).toHaveLength(2);
  });
  it('gibt der KI die neuesten Einträge mit Alter', () => {
    const p = memoryForPrompt(notes, 3000 + 2 * 86_400_000);
    expect(p).toMatch(/^Gedächtnis/);
    expect(p.indexOf('Nüsse')).toBeLessThan(p.indexOf('Frühdienst'));
    expect(p).toMatch(/vor 2 Tagen/);
    expect(memoryForPrompt([])).toBe('');
    const many = Array.from({ length: 50 }, (_, i) => N(String(i), 'x'.repeat(200), i));
    expect(memoryForPrompt(many).length).toBeLessThan(2900);
  });
  it('kurze gesprochene Antwort', () => {
    expect(memorySpoken([])).toMatch(/noch nichts gemerkt/);
    expect(memorySpoken(notes)).toMatch(/drei|3 Dinge/);
  });
});
