import { describe, expect, it } from 'vitest';
import {
  buildPrompt,
  buildPromptFromInput,
  getEffort,
  getTemplate,
  listEffortLevels,
  listTemplates,
  missingRequiredPlaceholders,
  placeholdersInText,
  toChatMessages,
} from '../src/shared/promptTemplates';

// ---------------------------------------------------------------------------
// Vorlagen-Katalog
// ---------------------------------------------------------------------------

describe('Vorlagen-Katalog', () => {
  it('enthält genau die fünf Vorlagen', () => {
    const ids = listTemplates().map((t) => t.id);
    expect(ids).toEqual([
      'scaffold',
      'ooda',
      'ghost',
      'pruefe-mich',
      'erklaere-einfach',
    ]);
  });

  it('jede Vorlage hat deutschen Namen, Beschreibung und Beispiel', () => {
    for (const template of listTemplates()) {
      expect(template.name.length).toBeGreaterThan(3);
      expect(template.description.length).toBeGreaterThan(20);
      expect(template.example.length).toBeGreaterThan(10);
      expect(template.promptText.length).toBeGreaterThan(50);
    }
  });

  it('die Namen sind die gewünschten deutschen Titel', () => {
    expect(getTemplate('scaffold').name).toContain('Scaffold');
    expect(getTemplate('ooda').name).toContain('OODA');
    expect(getTemplate('ghost').name).toContain('Ghost');
    expect(getTemplate('pruefe-mich').name).toContain('Prüfe mich');
    expect(getTemplate('erklaere-einfach').name).toContain('Erkläre einfach');
  });

  it('deklarierte Platzhalter stimmen mit dem Prompt-Text überein', () => {
    for (const template of listTemplates()) {
      const inText = placeholdersInText(template.promptText).sort();
      const declared = template.placeholders.map((p) => p.key).sort();
      expect(inText).toEqual(declared);
    }
  });

  it('jede Vorlage hat genau einen Haupt-Platzhalter, der Pflicht ist', () => {
    for (const template of listTemplates()) {
      const primary = template.placeholders.find(
        (p) => p.key === template.primaryPlaceholder,
      );
      expect(primary).toBeDefined();
      expect(primary?.required).toBe(true);
    }
  });

  it('unbekannte Vorlage wirft einen ehrlichen Fehler', () => {
    expect(() => getTemplate('gibts-nicht' as never)).toThrow(
      'Unbekannte Vorlage',
    );
  });
});

// ---------------------------------------------------------------------------
// Inhalt der Vorlagen
// ---------------------------------------------------------------------------

describe('Vorlagen-Inhalte', () => {
  it('Scaffold zerlegt ein Ziel in kleine Schritte mit 10-Minuten-Start', () => {
    const text = getTemplate('scaffold').promptText;
    expect(text).toContain('{{ziel}}');
    expect(text).toContain('kleine');
    expect(text).toContain('10 Minuten');
    expect(text).toContain('Checkliste');
  });

  it('OODA enthält alle vier Phasen', () => {
    const text = getTemplate('ooda').promptText;
    expect(text).toContain('Beobachten');
    expect(text).toContain('Orientieren');
    expect(text).toContain('Entscheiden');
    expect(text).toContain('Handeln');
  });

  it('Ghost verlangt: Fakten behalten, keine erfinden', () => {
    const text = getTemplate('ghost').promptText;
    expect(text).toContain('Behalte alle Fakten');
    expect(text).toContain('Erfinde keine Fakten');
    expect(text).toContain('natürlich und menschlich');
  });

  it('Prüfe mich stellt nur eine Frage auf einmal und führt Punkte', () => {
    const text = getTemplate('pruefe-mich').promptText;
    expect(text).toContain('nur EINE Frage auf einmal');
    expect(text).toContain('Punktestand');
  });

  it('Erkläre einfach ist Pflege-Azubi-freundlich mit Merksatz und Ehrlichkeits-Hinweis', () => {
    const text = getTemplate('erklaere-einfach').promptText;
    expect(text).toContain('Pflegeausbildung');
    expect(text).toContain('Merksatz');
    expect(text).toContain('Pflege-Alltag');
    expect(text).toContain('ersetzt keine ärztliche Anweisung');
  });
});

// ---------------------------------------------------------------------------
// Effort-Stufen
// ---------------------------------------------------------------------------

describe('Effort-Stufen', () => {
  it('es gibt genau „schnell“ und „gründlich“', () => {
    const levels = listEffortLevels();
    expect(levels.map((l) => l.id)).toEqual(['schnell', 'gruendlich']);
    expect(levels[0].label).toBe('Schnell');
    expect(levels[1].label).toBe('Gründlich');
  });

  it('„schnell“ verlangt kurze, direkte Antworten', () => {
    const text = getEffort('schnell').systemText;
    expect(text).toContain('schnell und direkt');
    expect(text).toContain('kurz');
  });

  it('„gründlich“ verlangt Schritt für Schritt mit Prüfung und Kontrolle', () => {
    const text = getEffort('gruendlich').systemText;
    expect(text).toContain('Schritt für Schritt');
    expect(text).toContain('Prüfe Zwischenergebnisse');
    expect(text).toContain('Kontrolle');
    expect(text).toContain('Erfinde keine Fakten');
  });

  it('die beiden System-Texte unterscheiden sich deutlich', () => {
    expect(getEffort('schnell').systemText).not.toBe(
      getEffort('gruendlich').systemText,
    );
    expect(getEffort('gruendlich').systemText.length).toBeGreaterThan(
      getEffort('schnell').systemText.length,
    );
  });
});

// ---------------------------------------------------------------------------
// Zusammensetzung
// ---------------------------------------------------------------------------

describe('buildPrompt', () => {
  it('setzt Platzhalter ein und lässt keine {{ }} zurück', () => {
    const built = buildPrompt('scaffold', 'schnell', {
      ziel: 'Blutdruck messen lernen',
      stand: 'Theorie gelesen',
      zeitrahmen: '4 Wochen',
    });
    expect(built.userPrompt).toContain('Blutdruck messen lernen');
    expect(built.userPrompt).toContain('Theorie gelesen');
    expect(built.userPrompt).not.toContain('{{');
    expect(built.userPrompt).not.toContain('}}');
  });

  it('optionale Platzhalter ohne Wert werden ehrlich als „(nicht angegeben)“ eingesetzt', () => {
    const built = buildPrompt('scaffold', 'schnell', {
      ziel: 'Blutdruck messen lernen',
    });
    expect(built.userPrompt).toContain('(nicht angegeben)');
    expect(built.userPrompt).not.toContain('{{');
  });

  it('fehlender Pflicht-Platzhalter wirft einen Fehler mit deutschem Label', () => {
    expect(() => buildPrompt('scaffold', 'schnell', {})).toThrow('Ziel');
    expect(() => buildPrompt('ghost', 'schnell', { ton: 'locker' })).toThrow(
      'Text',
    );
  });

  it('leere Eingabe (nur Leerzeichen) zählt als fehlend', () => {
    expect(() =>
      buildPrompt('erklaere-einfach', 'schnell', { thema: '   ' }),
    ).toThrow('Thema');
  });

  it('missingRequiredPlaceholders listet die fehlenden Felder für die UI', () => {
    const template = getTemplate('pruefe-mich');
    const missing = missingRequiredPlaceholders(template, {});
    expect(missing.map((p) => p.key)).toEqual(['thema']);
    expect(
      missingRequiredPlaceholders(template, { thema: 'Diabetes' }),
    ).toEqual([]);
  });

  it('Effort „schnell“: System-Prompt ist die Schnell-Anweisung', () => {
    const built = buildPrompt('ooda', 'schnell', {
      situation: 'Zusatzschicht oder nicht?',
    });
    expect(built.systemPrompt).toBe(getEffort('schnell').systemText);
    expect(built.effort).toBe('schnell');
    expect(built.fullPrompt.startsWith(built.systemPrompt)).toBe(true);
    expect(built.fullPrompt).toContain(built.userPrompt);
  });

  it('Effort „gründlich“: gleicher Nutzer-Teil, anderer System-Teil', () => {
    const values = { situation: 'Zusatzschicht oder nicht?' };
    const fast = buildPrompt('ooda', 'schnell', values);
    const thorough = buildPrompt('ooda', 'gruendlich', values);
    expect(thorough.userPrompt).toBe(fast.userPrompt);
    expect(thorough.systemPrompt).toBe(getEffort('gruendlich').systemText);
    expect(thorough.systemPrompt).not.toBe(fast.systemPrompt);
  });

  it('jede Vorlage lässt sich mit beiden Effort-Stufen bauen', () => {
    for (const template of listTemplates()) {
      const values: Record<string, string> = {};
      for (const p of template.placeholders) {
        if (p.required) values[p.key] = p.example;
      }
      for (const effort of ['schnell', 'gruendlich'] as const) {
        const built = buildPrompt(template.id, effort, values);
        expect(built.templateId).toBe(template.id);
        expect(built.fullPrompt).not.toContain('{{');
        expect(built.userPrompt).toContain(values[template.primaryPlaceholder]);
      }
    }
  });
});

describe('buildPromptFromInput', () => {
  it('füllt den Haupt-Platzhalter aus der freien Eingabe (Ghost: Text)', () => {
    const built = buildPromptFromInput(
      'ghost',
      'schnell',
      'Hallo, steht der Termin noch?',
    );
    expect(built.userPrompt).toContain('Hallo, steht der Termin noch?');
    expect(built.userPrompt).not.toContain('{{');
  });

  it('füllt den Haupt-Platzhalter aus der freien Eingabe (Quiz: Thema)', () => {
    const built = buildPromptFromInput('pruefe-mich', 'gruendlich', 'Diabetes', {
      niveau: '2. Lehrjahr',
    });
    expect(built.userPrompt).toContain('Thema: Diabetes');
    expect(built.userPrompt).toContain('2. Lehrjahr');
    expect(built.systemPrompt).toBe(getEffort('gruendlich').systemText);
  });

  it('leere Eingabe wirft den Pflicht-Fehler', () => {
    expect(() => buildPromptFromInput('scaffold', 'schnell', '')).toThrow(
      'Ziel',
    );
  });
});

describe('toChatMessages', () => {
  it('liefert System- und Nutzer-Nachricht für den API-Router', () => {
    const built = buildPrompt('erklaere-einfach', 'gruendlich', {
      thema: 'Hypoglykämie',
    });
    const messages = toChatMessages(built);
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).toContain('Schritt für Schritt');
    expect(messages[1].role).toBe('user');
    expect(messages[1].content).toContain('Hypoglykämie');
  });
});
