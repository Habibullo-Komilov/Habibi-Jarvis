import { describe, expect, it } from 'vitest';
import {
  beforeAfter,
  detectFormat,
  detectRole,
  improvePrompt,
  isVague,
  promptQualityScore,
} from '../src/shared/promptImprover';

describe('isVague', () => {
  it('kurze Anfrage ohne Ziel/Format ist vage mit Gründen', () => {
    const r = isVague('hilf mir beim lernen');
    expect(r.vague).toBe(true);
    expect(r.reasons.length).toBeGreaterThanOrEqual(2);
  });

  it('leere Anfrage ist vage', () => {
    const r = isVague('   ');
    expect(r.vague).toBe(true);
    expect(r.reasons[0]).toContain('leer');
  });

  it('präzise Anfrage mit Ziel, Kontext und Format ist nicht vage', () => {
    const r = isVague(
      'Erkläre mir als Lerncoach die Hypoglykämie, weil ich aktuell für meine Pflege-Prüfung lerne. Antworte als kurze Liste mit Überschriften und einem Merksatz am Ende.',
    );
    expect(r.vague).toBe(false);
  });
});

describe('promptQualityScore', () => {
  it('vage Anfrage bekommt wenige Punkte, alle Teilpunkte 0..25', () => {
    const s = promptQualityScore('hilf mir');
    expect(s.total).toBeLessThan(30);
    for (const part of [s.goal, s.context, s.format, s.constraints]) {
      expect(part).toBeGreaterThanOrEqual(0);
      expect(part).toBeLessThanOrEqual(25);
    }
    expect(s.total).toBe(s.goal + s.context + s.format + s.constraints);
  });

  it('leere Anfrage = 0 Punkte', () => {
    expect(promptQualityScore('').total).toBe(0);
  });

  it('Score steigt nach der Verbesserung deutlich', () => {
    const input = 'hilf mir beim lernen';
    const before = promptQualityScore(input).total;
    const after = promptQualityScore(improvePrompt(input).improved).total;
    expect(after).toBeGreaterThan(before);
    expect(after).toBeGreaterThanOrEqual(70);
  });
});

describe('detectRole', () => {
  it('Pflege-Thema → Pflege-Lernhelfer (auch mit „lernen")', () => {
    expect(detectRole('Ich muss Blutdruck messen lernen')).toBe('Pflege-Lernhelfer');
    expect(detectRole('Was ist eine Hypoglykämie?')).toBe('Pflege-Lernhelfer');
  });

  it('Video-Thema → Video-Planer', () => {
    expect(detectRole('Plane ein Reel für TikTok')).toBe('Video-Planer');
  });

  it('Lernen allgemein → Lerncoach', () => {
    expect(detectRole('Ich will Mathe lernen und üben')).toBe('Lerncoach');
  });

  it('Sonstiges → Assistent', () => {
    expect(detectRole('Wie ist das Wetter morgen?')).toBe('Assistent');
  });
});

describe('detectFormat', () => {
  it('Vergleich → Tabelle, Schritte → nummerierte Schritte, Erklären → Abschnitte mit Merksatz', () => {
    expect(detectFormat('Vergleiche die beiden Angebote')).toContain('Tabelle');
    expect(detectFormat('Wie mache ich das Schritt für Schritt?')).toContain('nummerierte Schritte');
    expect(detectFormat('Erkläre mir Fotosynthese')).toContain('Merksatz');
  });
});

describe('improvePrompt', () => {
  it('vage Anfrage wird präziser: Rolle, Ziel, Grenzen, Format vorhanden', () => {
    const r = improvePrompt('hilf mir beim lernen');
    expect(r.parts.role).toBe('Lerncoach');
    expect(r.improved).toContain('Du bist mein Lerncoach');
    expect(r.improved).toContain('Ziel:');
    expect(r.improved).toContain('Grenzen:');
    expect(r.improved).toContain('Erfinde keine Fakten');
    expect(r.improved).toContain('Quellen');
    expect(r.improved).toContain('Format:');
    expect(r.parts.constraints.length).toBeGreaterThanOrEqual(4);
  });

  it('Original bleibt unverändert erhalten', () => {
    const input = '  hilf mir   beim lernen  ';
    expect(improvePrompt(input).original).toBe(input);
  });

  it('requiresApproval ist immer true (nie automatisch ausführen)', () => {
    expect(improvePrompt('hilf mir').requiresApproval).toBe(true);
    expect(improvePrompt('').requiresApproval).toBe(true);
    expect(improvePrompt('Erkläre X', { template: 'ooda' }).requiresApproval).toBe(true);
  });

  it('Scaffold-Struktur: kleiner erster Schritt vorhanden', () => {
    const r = improvePrompt('Ich will für die Prüfung lernen', { template: 'scaffold' });
    expect(r.template).toBe('scaffold');
    expect(r.improved).toContain('Scaffold');
    expect(r.improved).toContain('10 Minuten');
    expect(r.changes.join(' ')).toContain('Scaffold');
  });

  it('OODA-Struktur: alle vier Phasen vorhanden', () => {
    const r = improvePrompt('Soll ich die Zusatzschicht nehmen?', { template: 'ooda' });
    expect(r.improved).toContain('Beobachten');
    expect(r.improved).toContain('Einordnen');
    expect(r.improved).toContain('Entscheiden');
    expect(r.improved).toContain('Handeln');
  });

  it('Ghost-Struktur: nur das fertige Ergebnis, keine Vorrede', () => {
    const r = improvePrompt('Schreib meinen Text besser', { template: 'ghost' });
    expect(r.improved).toContain('Ghost');
    expect(r.improved).toContain('nur das fertige Ergebnis');
  });

  it('Pflege-Anfrage bekommt den ehrlichen Lern-Hinweis (kein Ersatz für ärztliche Anweisung)', () => {
    const r = improvePrompt('Erkläre mir Hypoglykämie');
    expect(r.parts.role).toBe('Pflege-Lernhelfer');
    expect(r.improved).toContain('ersetzt keine ärztliche Anweisung');
  });

  it('goalHint und contextHint werden übernommen', () => {
    const r = improvePrompt('hilf mir', {
      goalHint: 'Blutdruck messen sicher können',
      contextHint: 'Pflegeausbildung, 2. Lehrjahr, Prüfung im Juli',
    });
    expect(r.parts.goal).toContain('Blutdruck messen sicher können');
    expect(r.parts.context).toContain('2. Lehrjahr');
    expect(r.changes.join(' ')).toContain('Ziel übernommen');
  });

  it('Änderungsliste ist ehrlich: leere Anfrage wird benannt', () => {
    const r = improvePrompt('');
    expect(r.changes.join(' ')).toContain('leer');
    expect(r.parts.goal).toContain('Bitte Ziel ergänzen');
  });
});

describe('beforeAfter', () => {
  it('enthält Original unverändert als „before" und steigende Punkte', () => {
    const input = 'mach was für mein video';
    const card = beforeAfter(improvePrompt(input));
    expect(card.before).toBe(input);
    expect(card.after).toContain('Video-Planer');
    expect(card.afterScore.total).toBeGreaterThan(card.beforeScore.total);
    expect(card.changes.length).toBeGreaterThan(0);
    expect(card.requiresApproval).toBe(true);
  });
});
