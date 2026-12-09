import { describe, expect, it } from 'vitest';
import { applyLocalEdit, extractWishes, parseOutlineEdit, sectionsFor, wishesAfter, wishesPrompt } from '../src/shared/officeWishes';

const outline = {
  title: 'Dekubitus',
  sections: [
    { title: 'Überblick', bullets: ['a'] },
    { title: 'Entstehung', bullets: ['b'] },
    { title: 'Prophylaxe', bullets: ['c'] },
    { title: 'Fazit', bullets: ['d'] },
    { title: 'Quellen', bullets: ['e'] }
  ]
};

describe('0.47: Wünsche aus dem Befehl', () => {
  it('Folienzahl, Zielgruppe, Schwerpunkt', () => {
    expect(extractWishes('Dekubitus für Azubis mit 10 Folien')).toEqual({ topic: 'Dekubitus', wishes: { slides: 10, audience: 'Azubis' } });
    expect(extractWishes('Diabetes mit zwölf Folien, Schwerpunkt Ernährung')).toEqual({ topic: 'Diabetes', wishes: { slides: 12, focus: 'Ernährung' } });
    expect(extractWishes('Herzinsuffizienz')).toEqual({ topic: 'Herzinsuffizienz', wishes: {} });
    expect(extractWishes('Wunden mit 40 Folien').wishes.slides).toBe(16);
    expect(sectionsFor({ slides: 10 })).toBe(9);
    expect(sectionsFor(undefined)).toBe(7);
    expect(wishesPrompt({ audience: 'Azubis', focus: 'Prophylaxe' })).toMatch(/Zielgruppe: Azubis[\s\S]*Schwerpunkt: Prophylaxe/);
  });
});

describe('0.47: Gliederung per Sprache ändern', () => {
  it('Befehle erkennen', () => {
    expect(parseOutlineEdit('Jarvis, lösche Folie 3')).toEqual({ kind: 'remove', slide: 3 });
    expect(parseOutlineEdit('Lösch Folie drei')).toEqual({ kind: 'remove', slide: 3 });
    expect(parseOutlineEdit('Folie 4 soll heißen Lagerung und Bewegung')).toEqual({ kind: 'rename', slide: 4, title: 'Lagerung und Bewegung' });
    expect(parseOutlineEdit('Tausch Folie 2 und 3')).toEqual({ kind: 'swap', a: 2, b: 3 });
    expect(parseOutlineEdit('Füge eine Folie über Ernährung hinzu')).toEqual({ kind: 'add', title: 'Ernährung' });
    expect(parseOutlineEdit('Mehr Folien')).toEqual({ kind: 'more' });
    expect(parseOutlineEdit('Mach es kürzer')).toEqual({ kind: 'fewer' });
    expect(parseOutlineEdit('Neue Gliederung')).toEqual({ kind: 'redo' });
    expect(parseOutlineEdit('Ja')).toBeNull();
    expect(parseOutlineEdit('Öffne Word')).toBeNull();
  });
  it('lokal ändern (Titelfolie = 1)', () => {
    expect(applyLocalEdit(outline, { kind: 'remove', slide: 3 })?.sections.map((s) => s.title)).toEqual(['Überblick', 'Prophylaxe', 'Fazit', 'Quellen']);
    expect(applyLocalEdit(outline, { kind: 'rename', slide: 4, title: 'Lagerung' })?.sections[2].title).toBe('Lagerung');
    expect(applyLocalEdit(outline, { kind: 'swap', a: 2, b: 3 })?.sections.slice(0, 2).map((s) => s.title)).toEqual(['Entstehung', 'Überblick']);
    expect(applyLocalEdit(outline, { kind: 'remove', slide: 1 })).toBeNull();
    expect(applyLocalEdit(outline, { kind: 'remove', slide: 9 })).toBeNull();
    expect(outline.sections[1].title).toBe('Entstehung'); // Original unverändert
  });
  it('neue Wünsche für die KI', () => {
    expect(wishesAfter({ kind: 'add', title: 'Ernährung' }, {}, 6)).toEqual({ extra: ['Ernährung'], slides: 7 });
    expect(wishesAfter({ kind: 'more' }, { slides: 8 }, 8)).toEqual({ slides: 11 });
    expect(wishesAfter({ kind: 'fewer' }, {}, 6)).toEqual({ slides: 4 });
  });
});
