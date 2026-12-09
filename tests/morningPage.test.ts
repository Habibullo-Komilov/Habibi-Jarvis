import { describe, expect, it } from 'vitest';
import { buildMorningPage, type MorningInput } from '../src/shared/morningPage';

const fullInput: MorningInput = {
  dateLabel: 'Mittwoch, 9. Dezember 2026',
  appointments: [
    { time: '08:00', title: 'Pflegeschule' },
    { time: '14:30', title: 'Arzttermin' },
  ],
  tasks: [
    { title: 'Karteikarten Hypoglykämie wiederholen', done: false },
    { title: 'Video für Instagram schneiden', done: false },
    { title: 'Einkaufen', done: true },
  ],
  learningGoal: 'Vitalzeichen sicher messen',
  nextPrayer: { name: 'Dhuhr', time: '12:15' },
  weather: 'kalt und trocken, 2 Grad',
};

const EMOJI_RE = /[\p{Extended_Pictographic}\uFE0F]/u;

describe('buildMorningPage', () => {
  it('Begrüßung ist deutsch, mit Name und Datum', () => {
    const page = buildMorningPage(fullInput);
    expect(page.greeting).toContain('Guten Morgen, Alex');
    expect(page.greeting).toContain('Mittwoch, 9. Dezember 2026');
  });

  it('eigener Name wird verwendet, Default ist Alex', () => {
    expect(buildMorningPage({ ...fullInput, name: 'Alex' }).greeting).toContain('Alex');
    expect(buildMorningPage(fullInput).greeting).toContain('Alex');
  });

  it('Termine erscheinen in den Zeilen', () => {
    const page = buildMorningPage(fullInput);
    const joined = page.lines.join('\n');
    expect(joined).toContain('08:00');
    expect(joined).toContain('Pflegeschule');
    expect(joined).toContain('Arzttermin');
  });

  it('offene Aufgaben stehen in den Zeilen, erledigte werden gezählt', () => {
    const page = buildMorningPage(fullInput);
    const joined = page.lines.join('\n');
    expect(joined).toContain('Karteikarten Hypoglykämie wiederholen');
    expect(joined).toContain('Bereits erledigt: 1');
    expect(joined).not.toContain('• Einkaufen');
  });

  it('max. 5 offene Aufgaben werden gezeigt, der Rest gezählt', () => {
    const many: MorningInput = {
      dateLabel: 'Donnerstag, 10. Dezember 2026',
      appointments: [],
      tasks: Array.from({ length: 8 }, (_, i) => ({ title: `Aufgabe ${i + 1}`, done: false })),
    };
    const page = buildMorningPage(many);
    expect(page.lines.join('\n')).toContain('Aufgabe 5');
    expect(page.lines.join('\n')).not.toContain('• Aufgabe 6');
    expect(page.lines.join('\n')).toContain('und 3 weitere');
  });

  it('Lernziel, Gebetszeit und Wetter erscheinen in den Zeilen', () => {
    const page = buildMorningPage(fullInput);
    const joined = page.lines.join('\n');
    expect(joined).toContain('Vitalzeichen sicher messen');
    expect(joined).toContain('Dhuhr');
    expect(joined).toContain('12:15');
    expect(joined).toContain('kalt und trocken');
  });

  it('leere Daten sind ehrlich – keine erfundenen Termine', () => {
    const page = buildMorningPage({
      dateLabel: 'Freitag, 11. Dezember 2026',
      appointments: [],
      tasks: [],
    });
    const joined = page.lines.join('\n');
    expect(joined).toContain('Heute keine Termine eingetragen.');
    expect(joined).toContain('Keine Aufgaben eingetragen.');
    expect(joined).toContain('Kein Lernziel eingetragen');
    expect(page.speakText).toContain('keine Termine eingetragen');
    expect(page.speakText).not.toContain('Pflegeschule');
  });

  it('alle Aufgaben erledigt → lobende Zeile statt offener Liste', () => {
    const page = buildMorningPage({
      dateLabel: 'Samstag, 12. Dezember 2026',
      appointments: [],
      tasks: [{ title: 'Lernen', done: true }],
    });
    expect(page.lines.join('\n')).toContain('Alle 1 Aufgaben erledigt');
    expect(page.speakText).toContain('schon erledigt');
  });

  it('speakText enthält keine Emojis und keine Listenzeichen', () => {
    const page = buildMorningPage(fullInput);
    expect(EMOJI_RE.test(page.speakText)).toBe(false);
    expect(page.speakText).not.toContain('•');
    expect(page.speakText).not.toContain('…');
  });

  it('speakText ist zusammenhängend: ganze Sätze mit Terminen und Lernziel', () => {
    const page = buildMorningPage(fullInput);
    expect(page.speakText).toContain('Guten Morgen, Alex.');
    expect(page.speakText).toContain('Um 08:00 Uhr: Pflegeschule.');
    expect(page.speakText).toContain('Dein Lernziel heute ist: Vitalzeichen sicher messen.');
    expect(page.speakText).toContain('Die nächste Gebetszeit ist Dhuhr um 12:15 Uhr.');
    expect(page.speakText.trim().endsWith('.')).toBe(true);
  });
});
