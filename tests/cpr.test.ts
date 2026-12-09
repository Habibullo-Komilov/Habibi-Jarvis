import { describe, expect, it } from 'vitest';
import { CPR_INTERVAL_MS, CPR_TEXTS, elapsedText, parseCprCommand, protocolLine } from '../src/shared/cpr';

describe('0.38: Notfall-Taktgeber', () => {
  it('Takt 110 pro Minute', () => expect(CPR_INTERVAL_MS).toBe(545));
  it('Befehle', () => {
    expect(parseCprCommand('Jarvis, Wiederbelebung')).toBe('start');
    expect(parseCprCommand('Jarvis, Notfall-Protokoll.')).toBe('protocol');
    expect(parseCprCommand('Notiere Atmung setzt wieder ein')).toBe('note');
    expect(parseCprCommand('Takt aus')).toBe('stop');
    expect(parseCprCommand('JARVIS, WIEDERBELIEBUNG')).toBe('start');
    expect(parseCprCommand('Notieratmung wieder da.')).toBe('note');
    expect(parseCprCommand('Was ist eine Wiederbelebung?')).toBeNull();
  });
  it('Zeit und Protokoll ohne Namen', () => {
    expect(elapsedText(125_000)).toBe('2:05');
    expect(protocolLine(new Date(2026, 10, 28, 9, 5, 7), 'Frau Müller atmet wieder')).toBe('09:05:07 Frau … atmet wieder');
  });
  it('Ansagetexte sind Entwurf bis zur Freigabe', () => expect(CPR_TEXTS.approved).toBe(false));
});
