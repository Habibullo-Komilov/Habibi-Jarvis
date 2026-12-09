import { describe, expect, it } from 'vitest';
import { chainStep, CHAIN_GAP_MS, dropLastSentence, joinFragments, looksUnfinished, parseDictationCommand } from '../src/shared/listenFlow';

describe('Zuhören: unfertige Sätze erkennen', () => {
  it('wartet bei abgebrochenen Sätzen', () => {
    for (const s of [
      'Jarvis, ich wollte dich fragen, ob du mir hilfst und',
      'Kannst du mir eine Mail schreiben, weil',
      'Ich brauche zum Beispiel',
      'Das ist sozusagen.',
      'Erstelle eine Präsentation über die',
      'Jarvis.',
      'Hey Jarvis',
      'Ich habe eine Idee,',
      'Also ich wollte…',
      'Such mir bitte einen Termin für'
    ])
      expect(looksUnfinished(s), s).toBe(true);
  });
  it('fertige Sätze und typische Befehle werden sofort beantwortet', () => {
    for (const s of [
      'Wie spät ist es?',
      'Öffne Word.',
      'Mach das Licht aus.',
      'Jarvis, hör zu',
      'Lies mir das vor',
      'Ruf Mama an',
      'Setz Milch auf die Einkaufsliste.',
      'Danke!',
      'A',
      'B.',
      'Wie ist das Wetter morgen in Berlin',
      ''
    ])
      expect(looksUnfinished(s), s).toBe(false);
  });
});

describe('Zuhören: Satzstücke zusammenkleben', () => {
  const f = (text: string, from: number, to: number, addressed = false) => ({ text, firstVoiceAt: from, lastVoiceAt: to, addressed });
  it('kurze Pause → selber Gedanke; Folgestück ohne Namen gilt als angesprochen', () => {
    const a = chainStep(null, f('Jarvis, ich habe eine Idee.', 0, 2000, true));
    const b = chainStep(a.chain, f('Wir könnten einen Flyer machen.', 2000 + CHAIN_GAP_MS - 100, 6000));
    expect(b.continued).toBe(true);
    expect(b.chain.addressed).toBe(true);
    expect(joinFragments(b.chain.texts)).toBe('Jarvis, ich habe eine Idee. Wir könnten einen Flyer machen.');
  });
  it('lange Pause → neuer Gedanke; ohne Namen nicht angesprochen', () => {
    const a = chainStep(null, f('Jarvis, wie spät ist es?', 0, 2000, true));
    const b = chainStep(a.chain, f('Das Wetter wird schön.', 2000 + CHAIN_GAP_MS + 500, 6000));
    expect(b.continued).toBe(false);
    expect(b.chain.addressed).toBe(false);
  });
  it('Name kommt erst im zweiten Stück → beide Stücke zählen', () => {
    const a = chainStep(null, f('Kannst du mir sagen,', 0, 1500));
    expect(a.chain.addressed).toBe(false);
    const b = chainStep(a.chain, f('Jarvis, wie das Wetter wird?', 2500, 4500, true));
    expect(b.chain.addressed).toBe(true);
    expect(joinFragments(b.chain.texts)).toBe('Kannst du mir sagen, Jarvis, wie das Wetter wird?');
  });
  it('wartender Satz: Fortsetzung gehört immer dazu, auch nach längerer Pause', () => {
    const a = chainStep(null, f('Jarvis, ich brauche zum Beispiel', 0, 2000, true));
    const b = chainStep(a.chain, f('einen Termin beim Arzt.', 7000, 9000), true);
    expect(b.continued).toBe(true);
    expect(joinFragments(b.chain.texts)).toBe('Jarvis, ich brauche zum Beispiel einen Termin beim Arzt.');
  });
  it('Punkt am Stückende verschwindet, wenn der Satz klein weitergeht', () => {
    expect(joinFragments(['Ich wollte.', 'dir noch was sagen.'])).toBe('Ich wollte dir noch was sagen.');
    expect(joinFragments(['Das ist sozusagen.', 'Mein Plan.'])).toBe('Das ist sozusagen Mein Plan.');
    expect(joinFragments(['Erster Satz.', 'Zweiter Satz.'])).toBe('Erster Satz. Zweiter Satz.');
    expect(joinFragments(['', ' Hallo '])).toBe('Hallo');
  });
});

describe('Zuhören: Diktat', () => {
  it('erkennt Start nur als eigenen Befehl', () => {
    expect(parseDictationCommand('Jarvis, hör zu.', false)).toBe('start');
    expect(parseDictationCommand('Hör mir mal zu', false)).toBe('start');
    expect(parseDictationCommand('Diktat', false)).toBe('start');
    expect(parseDictationCommand('Ich möchte dir etwas diktieren', false)).toBe('start');
    expect(parseDictationCommand('Hör zu, was ich meine, ist folgendes', false)).toBeNull();
    // Abschicken nur, wenn ein Diktat läuft
    expect(parseDictationCommand('Schick ab', false)).toBeNull();
  });
  it('Abschicken, Verwerfen, letzten Satz löschen', () => {
    expect(parseDictationCommand('Schick ab.', true)).toBe('send');
    expect(parseDictationCommand('Okay, schick es ab', true)).toBe('send');
    expect(parseDictationCommand('Fertig, schick ab!', true)).toBe('send');
    expect(parseDictationCommand('Fertig.', true)).toBe('send');
    expect(parseDictationCommand('Ich bin fertig', true)).toBe('send');
    expect(parseDictationCommand("Das war's.", true)).toBe('send');
    expect(parseDictationCommand('Schick das ab', true)).toBe('send');
    expect(parseDictationCommand('Ich bin fertig mit der Arbeit', true)).toBeNull();
    expect(parseDictationCommand('Fertig', false)).toBeNull();
    expect(parseDictationCommand('Verwerfen', true)).toBe('cancel');
    expect(parseDictationCommand('Letzten Satz löschen', true)).toBe('undo');
    expect(parseDictationCommand('Und dann schick ich dir das Bild ab', true)).toBeNull();
  });
  it('löscht den letzten Satz', () => {
    expect(dropLastSentence('Erster Satz. Zweiter Satz. Dritter')).toBe('Erster Satz. Zweiter Satz.');
    expect(dropLastSentence('Nur ein Satz.')).toBe('');
    expect(dropLastSentence('Frage? Antwort.')).toBe('Frage?');
  });
});
