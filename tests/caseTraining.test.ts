import { describe, expect, it } from 'vitest';
import {
  answerCaseStep,
  caseList,
  caseResult,
  getCase,
} from '../src/shared/caseTraining';

describe('caseList', () => {
  it('liefert mindestens sechs Fälle mit Notfall-Anleitung', () => {
    const list = caseList();
    expect(list.length).toBeGreaterThanOrEqual(6);
    for (const c of list) {
      expect(c.emergencyGuideId.length).toBeGreaterThan(0);
      expect(c.stepCount).toBeGreaterThanOrEqual(3);
      expect(c.stepCount).toBeLessThanOrEqual(5);
    }
  });

  it('enthält die sechs geforderten Themen', () => {
    const ids = caseList().map((c) => c.id);
    expect(ids).toContain('fall-schlaganfall');
    expect(ids).toContain('fall-hypoglykaemie');
    expect(ids).toContain('fall-sturz');
    expect(ids).toContain('fall-fieber');
    expect(ids).toContain('fall-atemnot');
    expect(ids).toContain('fall-blutung');
  });
});

describe('getCase', () => {
  it('jeder Fall hat 3–5 Schritte mit je 3 Optionen und genau einer richtigen', () => {
    for (const info of caseList()) {
      const trainingCase = getCase(info.id);
      expect(trainingCase).toBeDefined();
      expect(trainingCase?.disclaimer).toContain('ersetzt keine Ausbildung');
      for (const step of trainingCase?.steps ?? []) {
        expect(step.options).toHaveLength(3);
        expect(step.options.filter((o) => o.correct)).toHaveLength(1);
        for (const option of step.options) {
          expect(option.explanation.length).toBeGreaterThan(10);
        }
      }
    }
  });

  it('unbekannter Fall ergibt undefined', () => {
    expect(getCase('gibt-es-nicht')).toBeUndefined();
  });

  it('Fälle verwenden nur erfundene Personen mit Initialen', () => {
    for (const info of caseList()) {
      const situation = getCase(info.id)?.situation ?? '';
      expect(situation).toMatch(/(Frau|Herr) [A-Z]\./);
    }
  });
});

describe('answerCaseStep', () => {
  it('Schlaganfall: FAST-Test ist der richtige erste Schritt', () => {
    const result = answerCaseStep('fall-schlaganfall', 0, 'fast');
    expect(result?.correct).toBe(true);
    expect(result?.nextStepIndex).toBe(1);
    expect(result?.isLast).toBe(false);
  });

  it('Schlaganfall: Abwarten ist falsch und die Erklärung warnt', () => {
    const result = answerCaseStep('fall-schlaganfall', 0, 'warten');
    expect(result?.correct).toBe(false);
    expect(result?.explanation).toContain('jede Minute');
  });

  it('112-Hinweis steht bei jedem Schritt dabei', () => {
    for (const info of caseList()) {
      const trainingCase = getCase(info.id);
      const first = trainingCase?.steps[0];
      const result = answerCaseStep(info.id, 0, first?.options[0].id ?? '');
      expect(result?.emergencyHint).toContain('112');
    }
  });

  it('Notfall-Fälle haben 112 als richtige Option im Verlauf', () => {
    const notfallFaelle = ['fall-schlaganfall', 'fall-atemnot', 'fall-blutung', 'fall-hypoglykaemie'];
    for (const id of notfallFaelle) {
      const trainingCase = getCase(id);
      const has112 = trainingCase?.steps.some((s) =>
        s.options.some((o) => o.correct && o.text.includes('112')),
      );
      expect(has112).toBe(true);
    }
  });

  it('letzter Schritt meldet isLast und keinen nächsten Schritt', () => {
    const trainingCase = getCase('fall-sturz');
    const lastIndex = (trainingCase?.steps.length ?? 1) - 1;
    const correctOption = trainingCase?.steps[lastIndex].options.find((o) => o.correct);
    const result = answerCaseStep('fall-sturz', lastIndex, correctOption?.id ?? '');
    expect(result?.isLast).toBe(true);
    expect(result?.nextStepIndex).toBeNull();
  });

  it('ungültige Eingaben ergeben null', () => {
    expect(answerCaseStep('gibt-es-nicht', 0, 'x')).toBeNull();
    expect(answerCaseStep('fall-sturz', 99, 'x')).toBeNull();
    expect(answerCaseStep('fall-sturz', 0, 'gibt-es-nicht')).toBeNull();
  });
});

describe('caseResult', () => {
  it('alle richtigen Antworten → 100 Prozent und bestanden', () => {
    const trainingCase = getCase('fall-schlaganfall');
    const answers = trainingCase?.steps.map((s) => s.options.find((o) => o.correct)?.id ?? '') ?? [];
    const result = caseResult('fall-schlaganfall', answers);
    expect(result?.correctCount).toBe(result?.total);
    expect(result?.percent).toBe(100);
    expect(result?.passed).toBe(true);
    expect(result?.summary).toContain('FAST');
    expect(result?.note).toContain('schlaganfall');
  });

  it('alle falschen Antworten → 0 Prozent und nicht bestanden', () => {
    const trainingCase = getCase('fall-fieber');
    const answers = trainingCase?.steps.map((s) => s.options.find((o) => !o.correct)?.id ?? '') ?? [];
    const result = caseResult('fall-fieber', answers);
    expect(result?.correctCount).toBe(0);
    expect(result?.passed).toBe(false);
    for (const f of result?.feedback ?? []) {
      expect(f.correctOptionText.length).toBeGreaterThan(0);
    }
  });

  it('fehlende Antworten werden ehrlich als „keine Antwort“ gewertet', () => {
    const result = caseResult('fall-atemnot', []);
    expect(result?.correctCount).toBe(0);
    expect(result?.feedback[0].explanation).toContain('Keine Antwort');
  });

  it('unbekannter Fall ergibt null', () => {
    expect(caseResult('gibt-es-nicht', [])).toBeNull();
  });
});
