import { describe, expect, it } from 'vitest';
import { interpPrompt, langCode, parseInterp, parseInterpreterCommand } from '../src/shared/interpreter';

describe('Dolmetscher: Befehle', () => {
  it('startet mit zwei oder einer Sprache', () => {
    expect(parseInterpreterCommand('Jarvis, ich brauche einen Übersetzer, Deutsch und Persisch')).toEqual({ kind: 'start', a: 'de', b: 'fa' });
    expect(parseInterpreterCommand('Dolmetscher Türkisch')).toEqual({ kind: 'start', a: 'de', b: 'tr' });
    expect(parseInterpreterCommand('Übersetze zwischen Englisch und Russisch.')).toEqual({ kind: 'start', a: 'en', b: 'ru' });
    expect(parseInterpreterCommand('Sei mein Dolmetscher für Tadschikisch')).toEqual({ kind: 'start', a: 'de', b: 'tg' });
    expect(parseInterpreterCommand('Ich brauche einen Dolmetscher für Farsi')).toEqual({ kind: 'start', a: 'de', b: 'fa' });
    expect(parseInterpreterCommand('Dolmetscher')).toEqual({ kind: 'start', a: 'de', b: null });
  });
  it('beenden und tauschen', () => {
    expect(parseInterpreterCommand('Dolmetscher beenden')).toEqual({ kind: 'stop' });
    expect(parseInterpreterCommand('Jarvis, beende den Übersetzer!')).toEqual({ kind: 'stop' });
    expect(parseInterpreterCommand('Sprachen tauschen')).toEqual({ kind: 'swap' });
  });
  it('lässt normale Fragen an die KI', () => {
    for (const s of ['Welcher Übersetzer ist der beste?', 'Übersetzer für Texte empfehlen', 'Was heißt Danke auf Persisch?', 'Übersetze ins Englische: Ich habe Hunger'])
      expect(parseInterpreterCommand(s), s).toBeNull();
  });
  it('kennt Sprachnamen', () => {
    expect(langCode('Persisch')).toBe('fa');
    expect(langCode('dari')).toBe('fa');
    expect(langCode('Tadschikisch,')).toBe('tg');
    expect(langCode('Holländisch')).toBe('nl');
    expect(langCode('Klingonisch')).toBeNull();
  });
});

describe('Dolmetscher: KI-Antwort lesen', () => {
  it('liest Ziel und Übersetzung', () => {
    expect(parseInterp('ZIEL: fa\nTEXT: سلام، حال شما چطور است؟', 'de', 'fa')).toEqual({ target: 'fa', text: 'سلام، حال شما چطور است؟' });
    expect(parseInterp('**ZIEL:** de\n**TEXT:** Guten Tag,\nwie geht es Ihnen?', 'de', 'fa')).toEqual({ target: 'de', text: 'Guten Tag, wie geht es Ihnen?' });
  });
  it('fehlt das Ziel, wird es aus der Schrift erraten', () => {
    expect(parseInterp('TEXT: سلام', 'de', 'fa')?.target).toBe('fa');
    expect(parseInterp('TEXT: Hello', 'de', 'en')?.target).toBe('en');
    expect(parseInterp('nichts', 'de', 'en')).toBeNull();
  });
  it('Anweisung: nur übersetzen, Tadschikisch kyrillisch', () => {
    const p = interpPrompt('de', 'tg');
    expect(p).toMatch(/Deutsch/);
    expect(p).toMatch(/Tadschikisch/);
    expect(p).toMatch(/beantworte keine Fragen/);
    expect(p).toMatch(/kyrillischer Schrift/);
  });
});
