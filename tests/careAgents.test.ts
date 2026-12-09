import { describe, expect, it } from 'vitest';
import { CARE_AGENT_CARDS, CARE_PRIVACY_NOTE, careCardById } from '../src/shared/careAgents';

describe('careAgents', () => {
  it('es gibt genau 6 Karten mit den erwarteten IDs', () => {
    expect(CARE_AGENT_CARDS).toHaveLength(6);
    expect(CARE_AGENT_CARDS.map((c) => c.id)).toEqual([
      'telefon-termine',
      'erinnerungen',
      'ausfall-luecken',
      'dokumentation',
      'bewertungen',
      'dienstplan',
    ]);
  });

  it('jede Karte hat Icon, Titel, Aufgabe und Nutzen', () => {
    for (const card of CARE_AGENT_CARDS) {
      expect(card.icon.length).toBeGreaterThan(0);
      expect(card.title.length).toBeGreaterThan(0);
      expect(card.task.length).toBeGreaterThan(0);
      expect(card.benefit.length).toBeGreaterThan(0);
    }
  });

  it('jede Karte hat einen Workflow mit 3–4 Schritten', () => {
    for (const card of CARE_AGENT_CARDS) {
      expect(card.workflow.length).toBeGreaterThanOrEqual(3);
      expect(card.workflow.length).toBeLessThanOrEqual(4);
      for (const step of card.workflow) expect(step.trim().length).toBeGreaterThan(0);
    }
  });

  it('jede Karte trägt den Datenschutz-Hinweis (caution)', () => {
    for (const card of CARE_AGENT_CARDS) {
      expect(card.caution).toContain('keine echten Patientendaten');
      expect(card.caution).toContain('Datenschutz');
      expect(card.caution).toContain('Mensch prüft');
    }
  });

  it('CARE_PRIVACY_NOTE ist ehrlich und nennt DSGVO + Schweigepflicht', () => {
    expect(CARE_PRIVACY_NOTE).toContain('DSGVO');
    expect(CARE_PRIVACY_NOTE).toContain('Schweigepflicht');
    expect(CARE_PRIVACY_NOTE).toContain('nicht mit echten Patientendaten');
    expect(CARE_PRIVACY_NOTE).toContain('Planung und zum Lernen');
  });

  it('careCardById findet Karten und gibt undefined bei unbekannter ID', () => {
    expect(careCardById('telefon-termine')?.title).toBe('Telefon & Termine');
    expect(careCardById('dienstplan')?.icon).toBe('🗓️');
    expect(careCardById('gibt-es-nicht')).toBeUndefined();
    expect(careCardById('')).toBeUndefined();
  });

  it('keine Karte enthält echte Patientendaten (nur allgemeine Beispiele)', () => {
    const allText = JSON.stringify(CARE_AGENT_CARDS);
    // Keine Namen, Adressen oder Versichertennummern-artige Muster.
    expect(allText).not.toMatch(/\b\d{10,}\b/);
    expect(allText).not.toMatch(/Versichertennummer|Geburtsdatum|Diagnose:/);
  });
});
