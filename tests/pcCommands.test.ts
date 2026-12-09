import { describe, expect, it } from 'vitest';
import { isVoiceCancel, parsePcCommand } from '../src/shared/pcCommands';

describe('0.36: PC-Befehle', () => {
  it('geschützte Befehle', () => {
    expect(parsePcCommand('Jarvis, fahr den PC runter')).toEqual({ kind: 'guard', action: 'shutdown' });
    expect(parsePcCommand('Herunterfahren.')).toEqual({ kind: 'guard', action: 'shutdown' });
    expect(parsePcCommand('Fall den PC runter')).toEqual({ kind: 'guard', action: 'shutdown' });
    expect(parsePcCommand('Computer neu starten')).toEqual({ kind: 'guard', action: 'restart' });
    expect(parsePcCommand('Sperr den Bildschirm')).toEqual({ kind: 'guard', action: 'lock' });
    expect(parsePcCommand('Leere den Papierkorb')).toEqual({ kind: 'guard', action: 'emptyBin' });
  });
  it('Lautstärke sofort', () => {
    expect(parsePcCommand('Mach die Lautstärke lauter')).toEqual({ kind: 'media', key: 'volup', times: 5 });
    expect(parsePcCommand('Ton aus')).toEqual({ kind: 'media', key: 'mute', times: 1 });
    expect(parsePcCommand('Musik leiser')).toEqual({ kind: 'media', key: 'voldown', times: 5 });
  });
  it('keine Verwechslungen', () => {
    expect(parsePcCommand('Lauter')).toBeNull(); // = Jarvis' Stimme
    expect(parsePcCommand('Wie fahre ich den PC herunter?')).toBeNull();
    expect(parsePcCommand('Erzähl mir etwas über Computer')).toBeNull();
    expect(isVoiceCancel('Nein.')).toBe(true);
  });
});
