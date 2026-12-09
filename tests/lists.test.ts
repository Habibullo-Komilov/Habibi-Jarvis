// Aufgaben- und Einkaufsliste per Sprache (0.14.0)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { isListQuestion, joinDe, parseListCommand, splitItems } from '../src/shared/lists';
import { ListStore, listsForPrompt } from '../src/main/lists';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-list-'));

describe('Sprachbefehle erkennen', () => {
  it('hinzufügen', () => {
    expect(parseListCommand('Setz Milch und Brot auf die Einkaufsliste')).toEqual({ op: 'add', list: 'einkauf', items: ['Milch', 'Brot'] });
    expect(parseListCommand('Jarvis, schreib Eier, Butter und 2 Äpfel auf meine Einkaufsliste.')).toEqual({ op: 'add', list: 'einkauf', items: ['Eier', 'Butter', '2 Äpfel'] });
    expect(parseListCommand('Füg Steuererklärung machen zu meinen Aufgaben hinzu')).toEqual({ op: 'add', list: 'aufgaben', items: ['Steuererklärung machen'] });
    expect(parseListCommand('Trag Auto waschen in die To-do-Liste ein')).toEqual({ op: 'add', list: 'aufgaben', items: ['Auto waschen'] });
    expect(parseListCommand('Einkaufsliste: Kaffee, Zucker')).toEqual({ op: 'add', list: 'einkauf', items: ['Kaffee', 'Zucker'] });
    expect(parseListCommand('Wir brauchen noch Toilettenpapier')).toEqual({ op: 'add', list: 'einkauf', items: ['Toilettenpapier'] });
  });
  it('anzeigen', () => {
    expect(parseListCommand('Was steht auf meiner Einkaufsliste?')).toEqual({ op: 'show', list: 'einkauf' });
    expect(parseListCommand('Lies mir meine Aufgaben vor')).toEqual({ op: 'show', list: 'aufgaben' });
    expect(parseListCommand('Was muss ich noch einkaufen?')).toEqual({ op: 'show', list: 'einkauf' });
    expect(parseListCommand('Was muss ich heute noch erledigen?')).toEqual({ op: 'show', list: 'aufgaben' });
  });
  it('abhaken, entfernen, leeren', () => {
    expect(parseListCommand('Milch ist gekauft')).toEqual({ op: 'done', list: 'einkauf', item: 'Milch' });
    expect(parseListCommand('Hak die Steuererklärung ab')).toEqual({ op: 'done', list: null, item: 'Steuererklärung' });
    expect(parseListCommand('Streich Brot von der Einkaufsliste')).toEqual({ op: 'done', list: 'einkauf', item: 'Brot' });
    expect(parseListCommand('Nimm Butter von der Einkaufsliste')).toEqual({ op: 'remove', list: 'einkauf', item: 'Butter' });
    expect(parseListCommand('Einkaufsliste leeren')).toEqual({ op: 'clear', list: 'einkauf', onlyDone: false });
    expect(parseListCommand('Lösch die erledigten Aufgaben')).toEqual({ op: 'clear', list: 'aufgaben', onlyDone: true });
  });
  it('normale Fragen sind keine Listen-Befehle', () => {
    for (const t of ['Wie wird das Wetter morgen?', 'Erinnere mich um 8 an die Tablette', 'Was bedeutet dieser Brief?', 'Ich brauche Hilfe bei meiner Bewerbung?'])
      expect(parseListCommand(t)).toBeNull();
  });
  it('Hilfsfunktionen', () => {
    expect(splitItems('noch Milch, Brot sowie Eier bitte')).toEqual(['Milch', 'Brot', 'Eier']);
    expect(joinDe(['A', 'B', 'C'])).toBe('A, B und C');
    expect(isListQuestion('Was ist auf meiner Einkaufsliste?')).toBe(true);
    expect(isListQuestion('Wie spät ist es?')).toBe(false);
  });
});

describe('Listen-Speicher', () => {
  it('anlegen, keine Doppelten, anzeigen', () => {
    const s = new ListStore(tmp());
    expect(s.run({ op: 'add', list: 'einkauf', items: ['Milch', 'Brot'] })).toMatch(/Notiert: Milch und Brot/);
    expect(s.run({ op: 'add', list: 'einkauf', items: ['milch'] })).toMatch(/schon/);
    expect(s.run({ op: 'show', list: 'einkauf' })).toMatch(/2 Dinge: Milch und Brot/);
    expect(s.run({ op: 'show', list: 'aufgaben' })).toMatch(/leer/);
  });
  it('abhaken mit ungefährem Namen, Rest zählen, nicht gefunden', () => {
    const s = new ListStore(tmp());
    s.add('einkauf', ['Milch (1 Liter)', 'Brot']);
    expect(s.run({ op: 'done', list: 'einkauf', item: 'Milch' })).toMatch(/Milch \(1 Liter\) ist abgehakt. Noch 1 offen/);
    expect(s.run({ op: 'done', list: null, item: 'Käse' })).toMatch(/nicht gefunden/);
    expect(s.open('einkauf').map((i) => i.text)).toEqual(['Brot']);
  });
  it('leeren: nur erledigte oder alles', () => {
    const s = new ListStore(tmp());
    const [a] = s.add('aufgaben', ['A', 'B']);
    s.setDone(a.id, true);
    expect(s.run({ op: 'clear', list: 'aufgaben', onlyDone: true })).toMatch(/1 Eintrag/);
    expect(s.all().map((i) => i.text)).toEqual(['B']);
    s.run({ op: 'clear', list: 'aufgaben', onlyDone: false });
    expect(s.all()).toHaveLength(0);
  });
  it('für die KI und die Briefings', () => {
    const s = new ListStore(tmp());
    s.add('einkauf', ['Milch']);
    s.add('aufgaben', ['Steuer']);
    const t = listsForPrompt(s.all());
    expect(t).toContain('Offene Aufgaben (lokale Aufgabenliste): Steuer');
    expect(t).toContain('Einkaufsliste: Milch');
  });
  it('kaputte Datei → leer statt Absturz', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'lists.json'), '{x');
    expect(new ListStore(dir).all()).toEqual([]);
  });
});
