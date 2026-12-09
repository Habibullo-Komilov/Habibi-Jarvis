import { describe, expect, it } from 'vitest';
import {
  buildTrustedMessage,
  EMERGENCY_LENGTH_SCALE,
  EMERGENCY_TEXTS,
  emergencyLocationLine,
  emergencyNext,
  emergencyStart,
  isEmergencyStartCommand,
  parseEmergencyAnswer,
  skipReviewInEmergency
} from '../src/shared/emergency';

describe('0.95: Notfall-Ablauf (reine Logik)', () => {
  it('Ablauf: 112 → Standort → Bewusstsein → Atmung → Blutung → Warten', () => {
    let st = emergencyStart(false, 1000);
    expect(st.step).toBe('call112');
    st = emergencyNext(st, { called112: true });
    expect(st.step).toBe('location');
    st = emergencyNext(st, {});
    expect(st.step).toBe('conscious');
    st = emergencyNext(st, { conscious: false });
    expect(st.step).toBe('breathing');
    st = emergencyNext(st, { breathing: true });
    expect(st.step).toBe('bleeding');
    st = emergencyNext(st, { bleeding: false });
    expect(st.step).toBe('wait');
    expect(st.answers).toEqual({ called112: true, conscious: false, breathing: true, bleeding: false });
  });
  it('keine normale Atmung → Herzdruckmassage; atmet wieder → Blutung', () => {
    let st = emergencyStart(false);
    st = emergencyNext(st, { called112: true });
    st = emergencyNext(st, {});
    st = emergencyNext(st, { conscious: false });
    st = emergencyNext(st, { breathing: false });
    expect(st.step).toBe('cpr');
    st = emergencyNext(st, { breathing: false });
    expect(st.step).toBe('cpr');
    st = emergencyNext(st, { breathing: true });
    expect(st.step).toBe('bleeding');
  });
  it('bewusst → direkt Blutungs-Frage', () => {
    let st = emergencyStart(false);
    st = emergencyNext(st, { called112: true });
    st = emergencyNext(st, {});
    st = emergencyNext(st, { conscious: true });
    expect(st.step).toBe('bleeding');
  });
  it('Testmodus ist markiert und bleibt aktiv', () => {
    const st = emergencyStart(true);
    expect(st.active).toBe(true);
    expect(st.testMode).toBe(true);
    expect(emergencyNext(st, { called112: true }).testMode).toBe(true);
  });
  it('jede Stufe hat kurzen Vorlese-Text mit Leitstelle-Bezug wo nötig', () => {
    for (const s of Object.values(EMERGENCY_TEXTS)) {
      expect(s.spoken.length).toBeGreaterThan(10);
      expect(s.spoken.length).toBeLessThan(220);
    }
    expect(EMERGENCY_TEXTS.cpr.hint).toMatch(/Leitstelle/);
    expect(EMERGENCY_TEXTS.wait.spoken).toMatch(/Rettungsdienst/);
  });
  it('Notfall-Stimme ist langsamer als der Normalwert 1.15', () => {
    expect(EMERGENCY_LENGTH_SCALE).toBeGreaterThan(1.15);
  });
  it('Sprachantworten: Ja/Nein/Alles gut/Wiederbelebung', () => {
    expect(parseEmergencyAnswer('Ja')).toBe('yes');
    expect(parseEmergencyAnswer('Sie atmet')).toBe('yes');
    expect(parseEmergencyAnswer('Nein')).toBe('no');
    expect(parseEmergencyAnswer('Atmet nicht')).toBe('no');
    expect(parseEmergencyAnswer('Alles gut')).toBe('end');
    expect(parseEmergencyAnswer('Wiederbelebung')).toBe('cpr');
    expect(parseEmergencyAnswer('Wie ist das Wetter heute in Beispielstadt und morgen?')).toBeNull();
  });
  it('Start-Befehle: Notfall/Hilfe ja, lange Sätze nein', () => {
    expect(isEmergencyStartCommand('Jarvis, Notfall')).toBe(true);
    expect(isEmergencyStartCommand('Hilfe')).toBe(true);
    expect(isEmergencyStartCommand('Ich brauche Hilfe')).toBe(true);
    expect(isEmergencyStartCommand('Ruf die 112')).toBe(true);
    expect(isEmergencyStartCommand('Was ist ein Notfall in der Pflege und wie reagiere ich richtig darauf?')).toBe(false);
    expect(isEmergencyStartCommand('Hilf mir bei den Hausaufgaben für morgen bitte ausführlich')).toBe(false);
  });
  it('Prüf-Karte wird im Notfall übersprungen', () => {
    expect(skipReviewInEmergency(emergencyStart(false))).toBe(true);
    expect(skipReviewInEmergency({ active: false })).toBe(false);
    expect(skipReviewInEmergency(null)).toBe(false);
  });
  it('Nachricht an Vertrauensperson: Ort, Lage, Test-Kennzeichnung', () => {
    const msg = buildTrustedMessage({ userName: 'Alex', address: 'Musterstraße 1', place: 'Beispielstadt', answers: { called112: true, breathing: false }, testMode: false });
    expect(msg).toMatch(/Musterstraße 1, Beispielstadt/);
    expect(msg).toMatch(/112 ist angerufen/);
    expect(msg).toMatch(/Wiederbelebung/);
    expect(buildTrustedMessage({ userName: 'X', address: '', place: 'Beispielstadt', answers: {}, testMode: true })).toMatch(/\[TEST/);
  });
  it('Standort-Zeile ist ehrlich bei fehlender Adresse', () => {
    expect(emergencyLocationLine('Musterstraße 1', 'Beispielstadt')).toBe('Musterstraße 1, Beispielstadt');
    expect(emergencyLocationLine('', 'Beispielstadt')).toMatch(/nicht eingetragen/);
    expect(emergencyLocationLine('', '')).toMatch(/nicht eingetragen/);
  });
});
