import { describe, expect, it } from 'vitest';
import { isAddressed } from '../src/shared/addressee';

describe('0.48: nach Klatschen kein automatisches „angesprochen“', () => {
  it('Raum-Satz nach Klatschen (strenger Modus) wird ignoriert', () => {
    expect(isAddressed("What's the noise?", { firstAfterWake: false, strict: true }).addressed).toBe(false);
  });
  it('mit Namen oder als Befehl geht es weiter', () => {
    expect(isAddressed('Jarvis, wie spät ist es?', { firstAfterWake: false, strict: true }).addressed).toBe(true);
    expect(isAddressed('Öffne Word', { firstAfterWake: false, strict: true, isCommand: true }).addressed).toBe(true);
  });
  it('nach „Hey Jarvis“ gilt der erste Satz weiter', () => {
    expect(isAddressed("What's the noise?", { firstAfterWake: true, strict: true }).addressed).toBe(true);
  });
});
