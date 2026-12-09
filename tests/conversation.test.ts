// Gesprächsmodus: Ende-Sätze und Dazwischenreden (0.14.0)
import { describe, expect, it } from 'vitest';
import { BargeInDetector, isConversationEnd } from '../src/renderer/lib/conversation';
import { DEFAULT_SETTINGS } from '../src/shared/types';
import { mergeSettings } from '../src/main/store';

describe('Gespräch beenden', () => {
  it('erkennt Ende-Sätze (auch mit Satzzeichen aus whisper)', () => {
    for (const t of ['Danke Jarvis.', 'danke', 'Danke schön!', 'Stopp.', 'Stop', 'Tschüss Jarvis', 'Das war’s', "Das war's.", 'Das war alles', 'Okay, danke.', 'Gute Nacht, Jarvis!', 'Gespräch beenden', 'Danke Javis.', 'Danke, Jarwis!', 'Tschüss Charvis'])
      expect(isConversationEnd(t.replace('’', "'")), t).toBe(true);
  });
  it('normale Sätze beenden nichts', () => {
    for (const t of ['Danke, und wie wird das Wetter morgen?', 'Stoppe die Musik nicht', 'Jarvis', 'Wie spät ist es?', ''])
      expect(isConversationEnd(t), t).toBe(false);
  });
});

describe('Dazwischenreden erkennen', () => {
  const feed = (d: BargeInDetector, rms: number, ms: number) => {
    let hit = false;
    for (let t = 0; t < ms; t += 50) hit = d.push(rms, 50) || hit;
    return hit;
  };
  it('Jarvis’ eigenes Echo löst nicht aus', () => {
    const d = new BargeInDetector();
    feed(d, 0.03, 600); // Einmessen: Echo ~0.03
    expect(feed(d, 0.04, 3000)).toBe(false); // Echo schwankt etwas
  });
  it('deutlich lautere Stimme für ~0,3 s löst aus', () => {
    const d = new BargeInDetector();
    feed(d, 0.02, 600);
    expect(feed(d, 0.15, 200)).toBe(false); // zu kurz (Husten, Klick)
    expect(feed(d, 0.15, 200)).toBe(true);
  });
  it('Mindestpegel bei sehr leisem Echo', () => {
    const d = new BargeInDetector();
    feed(d, 0.001, 600);
    expect(d.threshold).toBeCloseTo(0.045);
    expect(feed(d, 0.02, 1000)).toBe(false); // Raumgeräusch
  });
});

describe('Einstellung', () => {
  it('Gesprächsmodus ist standardmäßig an und abschaltbar', () => {
    expect(DEFAULT_SETTINGS.conversationMode).toBe(true);
    expect(mergeSettings(DEFAULT_SETTINGS, { conversationMode: false }).conversationMode).toBe(false);
  });
});
