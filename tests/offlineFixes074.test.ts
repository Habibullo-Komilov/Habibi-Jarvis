import { describe, expect, it } from 'vitest';
import { parsePcCommand } from '../src/shared/pcCommands';
import { outlinePreview } from '../src/shared/office';
import { applyLocalEdit, parseOutlineEdit } from '../src/shared/officeWishes';
import { nextVoice, parseSelfCommand } from '../src/shared/selfCommands';
import { DEFAULT_SETTINGS } from '../src/shared/types';

describe('0.74 Offline-Prüfung – Reparaturen', () => {
  it('„Mach lauter“ / „Mach mal etwas leiser“ = PC-Lautstärke; „lauter“ allein bleibt Jarvis-Stimme', () => {
    expect(parsePcCommand('Mach lauter')).toEqual({ kind: 'media', key: 'volup', times: 5 });
    expect(parsePcCommand('Jarvis, mach mal etwas leiser bitte')).toEqual({ kind: 'media', key: 'voldown', times: 5 });
    expect(parsePcCommand('Mach viel lauter')).toEqual({ kind: 'media', key: 'volup', times: 10 });
    expect(parsePcCommand('lauter')).toBeNull();
    expect(parseSelfCommand('lauter', DEFAULT_SETTINGS)).toMatchObject({ kind: 'patch' });
    expect(parsePcCommand('Mach das lauter Dokument')).toBeNull();
  });
  it('Word-Gliederung spricht von Abschnitten, Präsentation weiter von Folien', () => {
    const o = { title: 'Händehygiene', template: 'pflege' as const, sections: [{ title: 'Grundlagen', bullets: ['a', 'b'] }, { title: 'Fazit', bullets: [] }] };
    const d = outlinePreview(o, 'docx');
    expect(d).toMatch(/Deckblatt und 2 Abschnitte:/);
    expect(d).not.toMatch(/Folie/);
    expect(d.split('\n')[1]).toBe('2. Grundlagen (2 Punkte)');
    expect(outlinePreview(o)).toMatch(/3 Folien:/);
  });
  it('Änderungen mit „Abschnitt“ und „Kapitel“', () => {
    expect(parseOutlineEdit('Lösch Abschnitt 3')).toEqual({ kind: 'remove', slide: 3 });
    expect(parseOutlineEdit('Kapitel 2 soll heißen Einleitung')).toEqual({ kind: 'rename', slide: 2, title: 'Einleitung' });
    expect(parseOutlineEdit('Füge einen Abschnitt über Desinfektion hinzu')).toEqual({ kind: 'add', title: 'Desinfektion' });
    expect(parseOutlineEdit('Mehr Abschnitte')).toEqual({ kind: 'more' });
    expect(parseOutlineEdit('Lösch Folie 3')).toEqual({ kind: 'remove', slide: 3 });
    const o = { title: 'T', sections: [{ title: 'A', bullets: [] }, { title: 'B', bullets: [] }, { title: 'C', bullets: [] }] };
    expect(applyLocalEdit(o, parseOutlineEdit('Lösch Abschnitt 2')!)!.sections.map((s) => s.title)).toEqual(['B', 'C']);
  });
  it('Stimmenwechsel ohne Online-Stimmen (so filtert die App offline)', () => {
    const cat = [
      { id: 'gemini:Despina', name: 'Despina', lang: 'de', engine: 'gemini', gender: 'w' },
      { id: 'piper:a', name: 'Thorsten', lang: 'de', engine: 'piper', gender: 'm' },
      { id: 'piper:b', name: 'Kerstin', lang: 'de', engine: 'piper', gender: 'w' }
    ] as Parameters<typeof nextVoice>[2];
    const offline = cat.filter((v) => v.engine !== 'gemini');
    expect(nextVoice('de', 'piper:b', offline)?.engine).toBe('piper');
    expect(nextVoice('de', 'piper:a', offline, 'w')?.name).toBe('Kerstin');
  });
});

import { renderMarkdown } from '../src/renderer/lib/markdown';
describe('0.74 Anzeige – Nummerierung bleibt wie im Text', () => {
  it('Liste ab 2 beginnt bei 2, normale Liste ohne start', () => {
    expect(renderMarkdown('Titel:\n2. A\n3. B')).toBe('Titel:<br><ol start="2"><li>A</li><li>B</li></ol>');
    expect(renderMarkdown('1. A\n2. B')).toBe('<ol><li>A</li><li>B</li></ol>');
    expect(renderMarkdown('- x\n- y')).toBe('<ul><li>x</li><li>y</li></ul>');
    expect(renderMarkdown('5) <b>x</b>')).toBe('<ol start="5"><li>&lt;b&gt;x&lt;/b&gt;</li></ol>');
  });
});
