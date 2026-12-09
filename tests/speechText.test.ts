import { describe, expect, it } from 'vitest';
import { speakGerman } from '../src/shared/speechText';

describe('0.36: deutsch vorlesen', () => {
  it('Uhrzeiten, Einheiten, Abkürzungen', () => {
    expect(speakGerman('Termin um 14:30 Uhr, z. B. beim Arzt.')).toBe('Termin um 14 Uhr 30, zum Beispiel beim Arzt.');
    expect(speakGerman('Es sind 3,5 °C und 45 % Akku, Wind 20 km/h.')).toBe('Es sind 3,5 Grad und 45 Prozent Akku, Wind 20 Kilometer pro Stunde.');
    expect(speakGerman('Um 09:00 Uhr geht es los.')).toBe('Um 9 Uhr geht es los.');
  });
  it('keine Pfade, Links, Zeichen', () => {
    expect(speakGerman('Gespeichert unter C:\\Users\\User\\Documents\\Jarvis\\Klima.pptx.')).toBe('Gespeichert unter.');
    expect(speakGerman('Datei Klima.pptx ist fertig.')).toBe('Datei die Präsentation ist fertig.');
    expect(speakGerman('Betreff: „Dienstplan“ – heute; siehe https://x.de')).toBe('Betreff, Dienstplan, heute, siehe');
    expect(speakGerman('Fertig ✅ 🎉')).toBe('Fertig');
  });
  it('Listen werden zur Aufzählung', () => {
    expect(speakGerman('1. Milch\n2. Brot\n3. Eier')).toBe('Milch, Brot, Eier');
  });
  it('englische Namen deutsch aussprechbar', () => {
    expect(speakGerman('Ich öffne Word und PowerPoint.')).toBe('Ich öffne Wörd und Pauerpeunt.');
    expect(speakGerman('Das Update ist online.')).toBe('die Aktualisierung ist im Internet.');
  });
});

import { fixMishears } from '../src/shared/sttcheck';
describe('0.36: Bereiche und Verhörer', () => {
  it('Bereich wird „bis“', () => {
    expect(speakGerman('Morgen: 0 – 4 °C, leichter Regen.')).toBe('Morgen, 0 bis 4 Grad, leichter Regen.');
  });
  it('Öffne Word wird richtig', () => {
    expect(fixMishears('Öffneveld.')).toBe('Öffne Word.');
    expect(fixMishears('Öffne World')).toBe('Öffne Word');
    expect(fixMishears('Javis, wie spät ist es?')).toBe('Jarvis, wie spät ist es?');
    expect(fixMishears('Die Welt ist schön')).toBe('Die Welt ist schön');
  });
});

import { dropForeignSentences } from '../src/shared/sttcheck';
describe('0.37: fremde Sätze', () => {
  it('Isländisch weg, Deutsch und Russisch bleiben', () => {
    expect(dropForeignSentences('Hvað er þetta? Öffne Word.')).toBe('Hvad er thetta? Öffne Word.');
    expect(dropForeignSentences('Fahr den kompjútar herundar.')).toBe('Fahr den kompjutar herundar.');
    expect(dropForeignSentences('Привет, как дела?')).toBe('Привет, как дела?');
    expect(fixMishears('Spär den Bildschirm.')).toBe('Sperr den Bildschirm.');
  });
});
