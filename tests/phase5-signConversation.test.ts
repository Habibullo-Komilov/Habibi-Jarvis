import { describe, expect, it } from 'vitest';
import {
  SignConversation,
  decideSignAction,
  buildSignMtUrl,
  DGS_CODE,
  MouthController,
  calibrateMouth,
  evaluateMouthSamples,
  MOUTH_CONTROL_NOTICE,
  type MouthSample,
} from '../src/shared/signConversation';

describe('sign.mt-Link', () => {
  it('baut eine URL mit DGS-Code gsg und kodiertem Text', () => {
    const url = buildSignMtUrl('Guten Morgen, wie geht es dir?');
    expect(url.startsWith('https://sign.mt/')).toBe(true);
    expect(url).toContain(`tl=${DGS_CODE}`);
    expect(url).toContain('sl=de');
    expect(url).toContain(encodeURIComponent('Guten Morgen, wie geht es dir?'));
    expect(url).not.toContain(' ');
  });

  it('lehnt leeren Text ab', () => {
    expect(() => buildSignMtUrl('   ')).toThrow(/Text/);
  });
});

describe('Gesprächs-Zustandsmaschine', () => {
  it('hohe Konfidenz zeigt die Gebärde direkt groß an', () => {
    const conv = new SignConversation();
    const decision = conv.onSignRecognized({ text: 'Hallo', confidence: 0.95 });
    expect(decision.action).toBe('show');
    expect(conv.getPhase()).toBe('zeigtGebaerde');
    expect(conv.getDisplayText()).toBe('Hallo');
  });

  it('niedrige Konfidenz fragt ehrlich nach statt zu raten', () => {
    const decision = decideSignAction({
      text: 'Danke',
      confidence: 0.4,
      alternatives: [{ text: 'Bitte', confidence: 0.35 }],
    });
    expect(decision.action).toBe('askClarification');
    if (decision.action === 'askClarification') {
      expect(decision.clarificationQuestion).toContain('Meintest du');
      expect(decision.clarificationQuestion).toContain('Danke');
      expect(decision.clarificationQuestion).toContain('Bitte');
    }
  });

  it('Nachfrage blockiert die Antwort, bis sie bestätigt ist', () => {
    const conv = new SignConversation();
    conv.onSignRecognized({ text: 'Danke', confidence: 0.4 });
    expect(conv.getPhase()).toBe('nachfrage');
    expect(() => conv.submitAnswer('Gern geschehen')).toThrow(/Nachfrage/);
    conv.confirmClarification('Danke');
    expect(conv.getPhase()).toBe('zeigtGebaerde');
    const answer = conv.submitAnswer('Gern geschehen');
    expect(answer.displayTextLarge).toBe('Gern geschehen');
    expect(conv.getCurrentTurn()?.wasClarified).toBe(true);
  });

  it('korrigierte Nachfrage übernimmt den korrigierten Text', () => {
    const conv = new SignConversation();
    conv.onSignRecognized({ text: 'Danke', confidence: 0.4, alternatives: [{ text: 'Bitte', confidence: 0.3 }] });
    conv.confirmClarification('Bitte');
    expect(conv.getDisplayText()).toBe('Bitte');
  });

  it('Antwort erzeugt großen Text + sign.mt-Link und landet im Verlauf', () => {
    const conv = new SignConversation();
    conv.onSignRecognized({ text: 'Wie geht es dir?', confidence: 0.9 });
    const answer = conv.submitAnswer('Mir geht es gut, danke!');
    expect(answer.signMtUrl).toContain('tl=gsg');
    expect(answer.signMtHinweis).toContain('sign.mt');
    expect(conv.getPhase()).toBe('zeigtAntwort');
    conv.nextSign();
    expect(conv.getPhase()).toBe('wartetAufGebaerde');
    expect(conv.getHistory()).toHaveLength(1);
    expect(conv.getHistory()[0].answerText).toBe('Mir geht es gut, danke!');
  });

  it('zwei Gebärden gleichzeitig sind nicht möglich', () => {
    const conv = new SignConversation();
    conv.onSignRecognized({ text: 'Hallo', confidence: 0.9 });
    expect(() => conv.onSignRecognized({ text: 'Tschüss', confidence: 0.9 })).toThrow(/abschließen/);
  });

  it('Antwort ohne Gebärde und leere Antwort werden abgelehnt', () => {
    const conv = new SignConversation();
    expect(() => conv.submitAnswer('Hallo')).toThrow(/Gebärde/);
    conv.onSignRecognized({ text: 'Hallo', confidence: 0.9 });
    expect(() => conv.submitAnswer('   ')).toThrow(/leer/);
  });

  it('Konfidenz genau an der Schwelle gilt als sicher', () => {
    expect(decideSignAction({ text: 'Ja', confidence: 0.7 }).action).toBe('show');
    expect(decideSignAction({ text: 'Ja', confidence: 0.69 }).action).toBe('askClarification');
  });

  it('verwerfen setzt zurück auf Warten', () => {
    const conv = new SignConversation();
    conv.onSignRecognized({ text: 'Hallo', confidence: 0.3 });
    conv.discardCurrent();
    expect(conv.getPhase()).toBe('wartetAufGebaerde');
    expect(conv.getCurrentTurn()).toBeNull();
  });
});

describe('Mundsteuerung', () => {
  const sample = (openness: number, timestampMs: number): MouthSample => ({ openness, timestampMs });

  it('Mund öffnen + schnell schließen = Klick', () => {
    const commands = evaluateMouthSamples([sample(0.1, 0), sample(0.9, 100), sample(0.1, 300)]);
    expect(commands).toEqual([{ type: 'click' }]);
  });

  it('Entprellung unterdrückt zu schnelle Doppelklicks', () => {
    const commands = evaluateMouthSamples([
      sample(0.9, 0),
      sample(0.1, 200), // Klick 1
      sample(0.9, 300),
      sample(0.1, 450), // zu schnell danach (< 400 ms Abstand) → unterdrückt
      sample(0.9, 700),
      sample(0.1, 900), // wieder erlaubt
    ]);
    expect(commands.filter((c) => c.type === 'click')).toHaveLength(2);
  });

  it('langsames Öffnen/Schließen ist kein Klick', () => {
    const commands = evaluateMouthSamples([sample(0.9, 0), sample(0.9, 700), sample(0.1, 750)]);
    expect(commands.some((c) => c.type === 'click')).toBe(false);
  });

  it('Mund offen halten = Scrollen, danach kein Klick beim Schließen', () => {
    const controller = new MouthController();
    const all = [
      ...controller.feed(sample(0.9, 0)),
      ...controller.feed(sample(0.9, 900)),
      ...controller.feed(sample(1.0, 1100)),
      ...controller.feed(sample(0.1, 1300)),
    ].filter((c) => c.type !== 'none');
    expect(all[0].type).toBe('scroll');
    expect(all.some((c) => c.type === 'click')).toBe(false);
    expect(controller.getState()).toBe('closed');
  });

  it('Hysterese: Werte zwischen den Schwellen lösen nichts aus', () => {
    const commands = evaluateMouthSamples([sample(0.45, 0), sample(0.5, 100), sample(0.45, 200)]);
    expect(commands).toHaveLength(0);
  });

  it('Kalibrierung berechnet Schwellen zwischen den Mittelwerten', () => {
    const cal = calibrateMouth({ closed: [0.05, 0.1, 0.15], open: [0.7, 0.8, 0.9] });
    expect(cal.closedMean).toBeCloseTo(0.1);
    expect(cal.openMean).toBeCloseTo(0.8);
    expect(cal.closeThreshold).toBeGreaterThan(cal.closedMean);
    expect(cal.openThreshold).toBeLessThan(cal.openMean);
    expect(cal.openThreshold).toBeGreaterThan(cal.closeThreshold);
  });

  it('Kalibrierung mit vertauschten Werten wird abgelehnt', () => {
    expect(() => calibrateMouth({ closed: [0.8], open: [0.2] })).toThrow(/Kalibrierung/);
    expect(() => calibrateMouth({ closed: [], open: [0.8] })).toThrow(/fehlen/);
  });

  it('kalibrierte Schwellen steuern den Controller', () => {
    const cal = calibrateMouth({ closed: [0.3, 0.35], open: [0.55, 0.6] });
    // 0.58 wäre mit Standard-Schwelle (0.6) nicht „offen", mit Kalibrierung schon.
    const commands = evaluateMouthSamples([sample(0.58, 0), sample(0.32, 200)], cal);
    expect(commands).toEqual([{ type: 'click' }]);
  });

  it('ungültige Öffnungswerte werden abgelehnt und Hinweis ist ehrlich', () => {
    const controller = new MouthController();
    expect(() => controller.feed(sample(1.5, 0))).toThrow(/zwischen 0 und 1/);
    expect(MOUTH_CONTROL_NOTICE).toContain('ersetzt keine Maus');
    expect(controller.getNotice()).toBe(MOUTH_CONTROL_NOTICE);
  });
});
