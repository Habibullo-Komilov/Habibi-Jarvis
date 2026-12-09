import { describe, expect, it } from 'vitest';
import { EMERGENCY_BUTTON, EMERGENCY_STEP_ORDER, MAIN_CONTROLS, controlActive, dictateLabel, emergencyProgress, handLabel } from '../src/shared/uiControls';
import { emergencyNext, emergencyStart } from '../src/shared/emergency';

describe('0.98: Notfallknopf dezent (Ring statt rotem Block)', () => {
  it('Ringgröße 44–52 px, Beschriftung Notfall, Test-Knopf vorhanden', () => {
    expect(EMERGENCY_BUTTON.sizePx).toBeGreaterThanOrEqual(44);
    expect(EMERGENCY_BUTTON.sizePx).toBeLessThanOrEqual(52);
    expect(EMERGENCY_BUTTON.label).toBe('Notfall');
    expect(EMERGENCY_BUTTON.symbol.length).toBeGreaterThan(0);
    expect(EMERGENCY_BUTTON.testLabel).toBe('Test');
    expect(EMERGENCY_BUTTON.title).toContain('112');
    expect(EMERGENCY_BUTTON.testTitle).toContain('ruft nichts an');
  });
});

describe('0.98: Notfall-Ablauf startet weiterhin und zählt Schritte', () => {
  it('Start (echt + Test) landet auf 112-Schritt, Testmodus ruft nichts an (Flag)', () => {
    expect(emergencyStart(false).step).toBe('call112');
    expect(emergencyStart(false).testMode).toBe(false);
    expect(emergencyStart(true).testMode).toBe(true);
  });
  it('Fortschritt: Schritt 1–5, CPR zählt zur Atmung, Warten ist Abschluss', () => {
    expect(emergencyProgress('call112')).toEqual({ index: 1, total: 5, label: 'Schritt 1 von 5' });
    expect(emergencyProgress('location').index).toBe(2);
    expect(emergencyProgress('conscious').index).toBe(3);
    expect(emergencyProgress('cpr').index).toBe(4);
    expect(emergencyProgress('bleeding').index).toBe(5);
    expect(emergencyProgress('wait').label).toContain('Geschafft');
    expect(EMERGENCY_STEP_ORDER).toHaveLength(5);
  });
  it('Ablauf bleibt voll funktionsfähig: 112 → Standort → Bewusstsein → Blutung → Warten', () => {
    let st = emergencyStart(true);
    st = emergencyNext(st, { called112: true });
    st = emergencyNext(st, {});
    st = emergencyNext(st, { conscious: true });
    expect(st.step).toBe('bleeding');
    st = emergencyNext(st, { bleeding: false });
    expect(st.step).toBe('wait');
  });
});

describe('0.98: Haupt-Steuerung geordnet mit Aktiv-Zuständen', () => {
  it('alle sechs Haupt-Knöpfe in fester Reihenfolge vorhanden', () => {
    expect(MAIN_CONTROLS.map((c) => c.id)).toEqual(['dictate', 'hand', 'sign', 'programmer', 'video', 'view']);
    expect(MAIN_CONTROLS.map((c) => c.label)).toEqual(['Diktieren', 'Hand', 'Gebärden', 'Programmierer', 'Video', 'Ansicht']);
    for (const c of MAIN_CONTROLS) {
      expect(c.icon.length).toBeGreaterThan(0);
      expect(c.title.length).toBeGreaterThan(10);
    }
  });
  it('Aktiv-Zustände: Diktieren läuft, Hand an, Kosmos/HUD-Ansicht gewählt', () => {
    const base = { listening: false, handOn: false, coreView: 'globe' as const };
    expect(controlActive('dictate', { ...base, listening: true })).toBe(true);
    expect(controlActive('dictate', base)).toBe(false);
    expect(controlActive('hand', { ...base, handOn: true })).toBe(true);
    expect(controlActive('hand', base)).toBe(false);
    expect(controlActive('view', { ...base, coreView: 'cosmos' })).toBe(true);
    expect(controlActive('view', { ...base, coreView: 'livehud' })).toBe(true);
    expect(controlActive('view', base)).toBe(false);
    expect(controlActive('video', { listening: true, handOn: true, coreView: 'livehud' })).toBe(false);
  });
  it('Beschriftungen wechseln mit dem Zustand', () => {
    expect(handLabel(true)).toBe('Hand AN');
    expect(handLabel(false)).toBe('Hand');
    expect(dictateLabel(true)).toContain('Stopp');
    expect(dictateLabel(false)).toContain('Diktieren');
  });
});
