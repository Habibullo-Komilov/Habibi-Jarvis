import { describe, expect, it } from 'vitest';
import { officeFileName, parseOfficeCommand, parseOutline } from '../src/shared/office';
import { buildOutlineDocx, buildPptx } from '../src/main/office';

describe('0.36: Präsentation und Ausarbeitung', () => {
  it('erkennt die Befehle', () => {
    expect(parseOfficeCommand('Jarvis, erstelle eine Präsentation über den Klimawandel.')).toEqual({ kind: 'pptx', topic: 'den Klimawandel' });
    expect(parseOfficeCommand('Mach mir eine PowerPoint zum Thema Diabetes')).toEqual({ kind: 'pptx', topic: 'Diabetes' });
    expect(parseOfficeCommand('Schreib eine Ausarbeitung über Dekubitus in Word')).toEqual({ kind: 'docx', topic: 'Dekubitus' });
    expect(parseOfficeCommand('Schreib einen Bericht zur Pflegeplanung')).toEqual({ kind: 'docx', topic: 'Pflegeplanung' });
    expect(parseOfficeCommand('Was ist eine Präsentation?')).toBeNull();
    expect(parseOfficeCommand('Öffne PowerPoint')).toBeNull();
  });
  it('zerlegt die KI-Antwort', () => {
    const o = parseOutline('# Klimawandel\n## Überblick\n- Was ist das?\n- **Ursachen**\n## Fazit\nWir müssen handeln.', 'x');
    expect(o.title).toBe('Klimawandel');
    expect(o.sections).toHaveLength(2);
    expect(o.sections[0].bullets).toEqual(['Was ist das?', 'Ursachen']);
    expect(o.sections[1].lists).toEqual([false]);
    expect(parseOutline('nur Text', 'diabetes').title).toBe('Diabetes');
  });
  it('baut gültige Dateien (ZIP mit den nötigen Teilen)', () => {
    const o = parseOutline('# T & <x>\n## A\n- eins\n## B\n- zwei', 't');
    const pptx = buildPptx(o).toString('latin1');
    expect(pptx.startsWith('PK')).toBe(true);
    for (const part of ['ppt/presentation.xml', 'ppt/slides/slide3.xml', 'ppt/theme/theme1.xml', 'ppt/slideMasters/slideMaster1.xml']) expect(pptx).toContain(part);
    expect(buildOutlineDocx(o).toString('latin1')).toContain('word/document.xml');
    expect(officeFileName('Klima: Ursachen/Folgen?', 'pptx')).toBe('Klima UrsachenFolgen.pptx');
  });
});

describe('0.38: feste Folienzahl und Notizen', () => {
  it('kürzt auf 7 Abschnitte, behält Fazit und Quellen, liest Notizen', () => {
    const ai = ['# T', ...['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((x) => `## ${x}\n- p\nNotiz: n${x}`), '## Fazit\n- f', '## Quellen\n- q'].join('\n');
    const o = parseOutline(ai, 'Asthma bronchiale in der Pflege', 7);
    expect(o.sections.map((s) => s.title)).toEqual(['A', 'B', 'C', 'D', 'E', 'Fazit', 'Quellen']);
    expect(o.sections[0].notes).toBe('nA');
    expect(o.template).toBe('pflege');
  });
});

import { sourceCandidates } from '../src/shared/office';
import { normalizeShortcut, shortcutConflict } from '../src/shared/shortcut';
describe('0.38.1: Quellen nur mit Link, neue Sprech-Taste', () => {
  it('Bücher ohne Link fallen weg', () => {
    const c = sourceCandidates(['"Pneumologie" von R. G. Rabe, Springer', 'Deutsche Atemwegsliga – https://www.atemwegsliga.de/.', 'keine']);
    expect(c).toEqual([{ name: 'Deutsche Atemwegsliga', url: 'https://www.atemwegsliga.de/' }]);
  });
  it('Strg+Alt+Leertaste ist frei, Strg+Alt+M nicht', () => {
    expect(normalizeShortcut('Strg+Alt+Umschalt+Leertaste')).toBe('CommandOrControl+Alt+Shift+Space');
    expect(shortcutConflict('CommandOrControl+Alt+Space', [])).toMatch(/Knöpfe/);
    expect(shortcutConflict('CommandOrControl+Alt+Shift+Space', ['CommandOrControl+Alt+J'])).toMatch(/Knöpfe/);
    expect(shortcutConflict('CommandOrControl+Alt+M', [])).toMatch(/Kommentar/);
  });
});

import { isRealPointerClick, shortcutPressesButtons } from '../src/shared/realClick';
describe('0.38.2 SICHERHEIT: Bestätigen nur per echtem Klick', () => {
  it('Tastatur-Auslösung (Leertaste/Enter) zählt nie', () => {
    expect(isRealPointerClick({ isTrusted: true, detail: 1, pointerType: '' })).toBe(false);
    expect(isRealPointerClick({ isTrusted: true, detail: 0, pointerType: 'mouse' })).toBe(false);
    expect(isRealPointerClick({ isTrusted: false, detail: 1, pointerType: 'mouse' })).toBe(false);
    expect(isRealPointerClick({ isTrusted: true, detail: 1, pointerType: 'mouse' })).toBe(true);
    expect(isRealPointerClick({ isTrusted: true, detail: 1, pointerType: 'touch' })).toBe(true);
  });
  it('Kürzel mit Leertaste/Enter sind verboten', () => {
    expect(shortcutPressesButtons('CommandOrControl+Alt+Shift+Space')).toBe(true);
    expect(shortcutConflict('CommandOrControl+Alt+Shift+Space', [])).toMatch(/Knöpfe/);
    expect(shortcutConflict('CommandOrControl+Alt+Shift+J', ['CommandOrControl+Alt+J'])).toBeNull();
  });
});
