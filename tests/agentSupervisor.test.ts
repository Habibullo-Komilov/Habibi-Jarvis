import { describe, expect, it } from 'vitest';
import {
  compareSoloVsTeam,
  reviewAgentRun,
  supervisorSummary,
  type AgentStepResult,
} from '../src/shared/agentSupervisor';

const NOW = new Date('2026-12-09T10:00:00.000Z');

const CLEAN_RUN: AgentStepResult[] = [
  {
    agentId: 'recherche',
    title: 'Recherche zu Hypoglykämie',
    output:
      'Hypoglykämie bedeutet einen zu niedrigen Blutzucker. Symptome sind Zittern, Schwitzen und Heißhunger; die Behandlung erfolgt mit schnellen Kohlenhydraten.',
    sources: ['Pflege-Lehrbuch, Kapitel Diabetes', 'https://example.org/hypo'],
    verified: true,
  },
  {
    agentId: 'lernen',
    title: 'Lernkarten erstellen',
    output:
      'Drei Lernkarten erstellt: Definition, Symptome und Behandlung der Hypoglykämie, jeweils mit Frage und Antwort für das Examen.',
    verified: true,
  },
];

describe('reviewAgentRun', () => {
  it('sauberer Lauf → „geprüft“ ohne Funde, mit Zeitstempel und Schrittzahl', () => {
    const review = reviewAgentRun(CLEAN_RUN, { now: NOW });
    expect(review.verdict).toBe('geprüft');
    expect(review.issues).toEqual([]);
    expect(review.checkedAt).toBe('2026-12-09T10:00:00.000Z');
    expect(review.checkedSteps).toBe(2);
  });

  it('leerer Lauf ist nie „geprüft“', () => {
    const review = reviewAgentRun([], { now: NOW });
    expect(review.verdict).toBe('unsicher');
    expect(review.checkedSteps).toBe(0);
    expect(review.issues[0]).toContain('Keine Ergebnisse');
  });

  it('leere Ausgabe → unsicher mit benanntem Schritt', () => {
    const review = reviewAgentRun(
      [{ agentId: 'schreiben', title: 'Zusammenfassung', output: '   ' }],
      { now: NOW },
    );
    expect(review.verdict).toBe('unsicher');
    expect(review.issues[0]).toContain('leere Ausgabe');
    expect(review.issues[0]).toContain('Zusammenfassung');
  });

  it('auffällig kurze Ausgabe → unsicher', () => {
    const review = reviewAgentRun(
      [{ agentId: 'schreiben', title: 'Antwort', output: 'OK' }],
      { now: NOW },
    );
    expect(review.verdict).toBe('unsicher');
    expect(review.issues[0]).toContain('auffällig kurze Ausgabe');
  });

  it('Recherche ohne Quellen → unsicher (fehlende Quelle)', () => {
    const review = reviewAgentRun(
      [
        {
          agentId: 'recherche',
          title: 'Recherche zu Wundversorgung',
          output:
            'Wunden werden je nach Heilungsphase versorgt; feuchte Wundauflagen unterstützen die Heilung und schützen vor Austrocknung.',
          sources: [],
        },
      ],
      { now: NOW },
    );
    expect(review.verdict).toBe('unsicher');
    expect(review.issues.some((i) => i.includes('keine Quellen'))).toBe(true);
  });

  it('Recherche-Erkennung auch über den Titel; mit Quellen → geprüft', () => {
    const review = reviewAgentRun(
      [
        {
          agentId: 'schreiben',
          title: 'Web-Suche: Öffnungszeiten',
          output:
            'Die Stadtbibliothek Berlin hat werktags von 10 bis 18 Uhr geöffnet, samstags von 10 bis 14 Uhr.',
          sources: ['Stadtbibliothek Berlin, Webseite'],
        },
      ],
      { now: NOW },
    );
    expect(review.verdict).toBe('geprüft');
  });

  it('unverifiziert markiert und fehlgeschlagener Schritt → unsicher', () => {
    const review = reviewAgentRun(
      [
        {
          agentId: 'lernen',
          title: 'Quizfrage',
          output: 'Frage: Was ist der normale Blutzuckerbereich? Antwort: etwa 70 bis 100 mg/dl nüchtern.',
          verified: false,
        },
        {
          agentId: 'video',
          title: 'Video rendern',
          output: '',
          error: 'FFmpeg nicht gefunden',
        },
      ],
      { now: NOW },
    );
    expect(review.verdict).toBe('unsicher');
    expect(review.issues.some((i) => i.includes('nicht verifiziert'))).toBe(true);
    expect(review.issues.some((i) => i.includes('fehlgeschlagen'))).toBe(true);
  });

  it('Ja/Nein-Widerspruch zum selben Thema → Heuristik-Fund, ehrlich beschriftet', () => {
    const review = reviewAgentRun(
      [
        {
          agentId: 'lernen',
          title: 'Einschätzung A',
          output:
            'Ja, das tägliche Wiederholen der Lernkarten ist sinnvoll und funktioniert gut für das Pflegeexamen im Sommer.',
        },
        {
          agentId: 'schreiben',
          title: 'Einschätzung B',
          output:
            'Nein, das tägliche Wiederholen der Lernkarten ist nicht sinnvoll und funktioniert nicht für das Pflegeexamen.',
        },
      ],
      { now: NOW },
    );
    expect(review.verdict).toBe('unsicher');
    const contradiction = review.issues.find((i) => i.includes('Widerspruch'));
    expect(contradiction).toBeDefined();
    expect(contradiction).toContain('Heuristik');
    expect(contradiction).toContain('bitte selbst prüfen');
  });

  it('gleiche Haltung zum selben Thema → kein Widerspruchs-Fund', () => {
    const review = reviewAgentRun(
      [
        {
          agentId: 'lernen',
          title: 'Einschätzung A',
          output:
            'Ja, das tägliche Wiederholen der Lernkarten ist sinnvoll und funktioniert gut für das Pflegeexamen im Sommer.',
        },
        {
          agentId: 'schreiben',
          title: 'Einschätzung B',
          output:
            'Das tägliche Wiederholen der Lernkarten ist sinnvoll und funktioniert auch gut für das Pflegeexamen.',
        },
      ],
      { now: NOW },
    );
    expect(review.verdict).toBe('geprüft');
  });

  it('gegensätzliche Haltung ohne gemeinsames Thema → kein Fehlalarm', () => {
    const review = reviewAgentRun(
      [
        {
          agentId: 'lernen',
          title: 'Thema A',
          output: 'Ja, regelmäßige Bewegung an der frischen Luft ist sinnvoll für die Gesundheit.',
        },
        {
          agentId: 'schreiben',
          title: 'Thema B',
          output: 'Nein, der Nachtbus fährt am Wochenende nicht durch die Innenstadt von Berlin.',
        },
      ],
      { now: NOW },
    );
    expect(review.verdict).toBe('geprüft');
  });
});

describe('compareSoloVsTeam', () => {
  it('weniger Fehler gewinnt – auch wenn der Lauf langsamer war', () => {
    const cmp = compareSoloVsTeam(
      { durationMs: 2000, errorCount: 2 },
      { durationMs: 9000, errorCount: 0 },
    );
    expect(cmp.winner).toBe('team');
    expect(cmp.errorDelta).toBe(-2);
    expect(cmp.durationDeltaMs).toBe(7000);
    expect(cmp.reason).toContain('Team-Lauf gewinnt');
    expect(cmp.reason).toContain('0 Fehler');
    expect(cmp.reason).toContain('Weniger Fehler zählt');
  });

  it('Solo mit weniger Fehlern gewinnt gegen schnelleres Team', () => {
    const cmp = compareSoloVsTeam(
      { durationMs: 12000, errorCount: 0 },
      { durationMs: 3000, errorCount: 1 },
    );
    expect(cmp.winner).toBe('solo');
    expect(cmp.reason).toContain('Solo-Lauf gewinnt');
  });

  it('gleiche Fehlerzahl + klar schneller → Schnelligkeit entscheidet', () => {
    const cmp = compareSoloVsTeam(
      { durationMs: 1000, errorCount: 0 },
      { durationMs: 5000, errorCount: 0 },
    );
    expect(cmp.winner).toBe('solo');
    expect(cmp.reason).toContain('kürzere Dauer');
  });

  it('gleiche Fehlerzahl + nahe Zeiten → ehrlich unentschieden', () => {
    const cmp = compareSoloVsTeam(
      { durationMs: 5000, errorCount: 1 },
      { durationMs: 5200, errorCount: 1 },
    );
    expect(cmp.winner).toBe('unentschieden');
    expect(cmp.reason).toContain('unentschieden');
    expect(cmp.reason).toContain('kein klarer Sieger');
  });

  it('Verifizierungszahlen werden ehrlich in die Begründung aufgenommen', () => {
    const cmp = compareSoloVsTeam(
      { durationMs: 1000, errorCount: 0, resultCount: 1, verifiedCount: 1 },
      { durationMs: 4000, errorCount: 0, resultCount: 5, verifiedCount: 4 },
    );
    expect(cmp.reason).toContain('Solo: 1 von 1 Ergebnissen verifiziert');
    expect(cmp.reason).toContain('Team: 4 von 5 Ergebnissen verifiziert');
  });
});

describe('supervisorSummary', () => {
  it('geprüft → Klartext mit Heuristik-Ehrlichkeit', () => {
    const text = supervisorSummary(reviewAgentRun(CLEAN_RUN, { now: NOW }));
    expect(text).toContain('Geprüft');
    expect(text).toContain('2 Schritte');
    expect(text).toContain('Heuristik');
  });

  it('unsicher → Klartext listet die Funde auf', () => {
    const review = reviewAgentRun(
      [{ agentId: 'recherche', title: 'Recherche', output: 'Ein längerer Text ohne jede Quellenangabe steht hier.' }],
      { now: NOW },
    );
    const text = supervisorSummary(review);
    expect(text).toContain('Unsicher');
    expect(text).toContain('•');
    expect(text).toContain('keine Quellen');
  });

  it('leerer Lauf → ehrlicher Leertext', () => {
    const text = supervisorSummary(reviewAgentRun([], { now: NOW }));
    expect(text).toContain('keine Ergebnisse');
    expect(text).toContain('unsicher');
  });
});
