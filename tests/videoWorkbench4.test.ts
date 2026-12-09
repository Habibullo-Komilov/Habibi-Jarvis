import { describe, expect, it } from 'vitest';
import {
  buildBeforeAfter,
  buildCutPlan,
  cuesFromTranscript,
  cuesToSrt,
  parseEditInstruction,
} from '../src/shared/videoWorkbench4';

describe('parseEditInstruction', () => {
  it('leerer Text = Defaults', () => {
    const r = parseEditInstruction('');
    expect(r.hookFirst).toBe(false);
    expect(r.subtitleSize).toBe('normal');
    expect(r.musicVolume).toBe(0.3);
    expect(r.logoAtEnd).toBe(false);
    expect(r.targetSeconds).toBeUndefined();
    expect(r.style).toBeUndefined();
    expect(r.subtitlesEnabled).toBe(true);
    expect(r.rawText).toBe('');
  });

  it('„Hook vorne“ → hookFirst', () => {
    expect(parseEditInstruction('Hook vorne').hookFirst).toBe(true);
    expect(parseEditInstruction('Bitte den Hook zuerst').hookFirst).toBe(true);
    expect(parseEditInstruction('mit dem Hook beginnen').hookFirst).toBe(true);
  });

  it('Groß-/Kleinschreibung egal', () => {
    expect(parseEditInstruction('HOOK VORNE').hookFirst).toBe(true);
    expect(parseEditInstruction('Musik LEISE').musicVolume).toBe(0.15);
  });

  it('„Untertitel groß“ → large, auch ohne Umlaut (gross)', () => {
    expect(parseEditInstruction('Untertitel groß').subtitleSize).toBe('large');
    expect(parseEditInstruction('Untertitel gross').subtitleSize).toBe('large');
    expect(parseEditInstruction('große Untertitel').subtitleSize).toBe('large');
  });

  it('„Untertitel riesig“ → xlarge', () => {
    expect(parseEditInstruction('Untertitel riesig').subtitleSize).toBe('xlarge');
    expect(parseEditInstruction('riesige Untertitel').subtitleSize).toBe('xlarge');
  });

  it('„Musik leise“ → 0.15, „Musik laut“ → 0.5', () => {
    expect(parseEditInstruction('Musik leise').musicVolume).toBe(0.15);
    expect(parseEditInstruction('Musik laut').musicVolume).toBe(0.5);
    expect(parseEditInstruction('Musik sehr leise').musicVolume).toBe(0.08);
  });

  it('„Logo am Ende“ → logoAtEnd', () => {
    expect(parseEditInstruction('Logo am Ende').logoAtEnd).toBe(true);
    expect(parseEditInstruction('am Ende ein Logo').logoAtEnd).toBe(true);
    expect(parseEditInstruction('kein Logo nötig').logoAtEnd).toBe(false);
  });

  it('„30 Sekunden“ → targetSeconds 30', () => {
    expect(parseEditInstruction('30 Sekunden').targetSeconds).toBe(30);
    expect(parseEditInstruction('maximal 45 Sekunden lang').targetSeconds).toBe(45);
  });

  it('„unter einer Minute“ → targetSeconds 60, „2 Minuten“ → 120', () => {
    expect(parseEditInstruction('unter einer Minute').targetSeconds).toBe(60);
    expect(parseEditInstruction('2 Minuten').targetSeconds).toBe(120);
  });

  it('„ohne Untertitel“ → subtitlesEnabled false', () => {
    const r = parseEditInstruction('ohne Untertitel');
    expect(r.subtitlesEnabled).toBe(false);
  });

  it('Stil-Wörter: ruhig / schnell / erklär', () => {
    expect(parseEditInstruction('eher ruhig').style).toBe('ruhig');
    expect(parseEditInstruction('schnell geschnitten').style).toBe('schnell');
    expect(parseEditInstruction('erklärend und klar').style).toBe('erklärend');
    expect(parseEditInstruction('erklaerend').style).toBe('erklärend');
  });

  it('Kombination: der Beispielsatz aus der Aufgabe', () => {
    const r = parseEditInstruction('Hook vorne, Untertitel groß, Musik leise, Logo am Ende, 30 Sekunden');
    expect(r.hookFirst).toBe(true);
    expect(r.subtitleSize).toBe('large');
    expect(r.musicVolume).toBe(0.15);
    expect(r.logoAtEnd).toBe(true);
    expect(r.targetSeconds).toBe(30);
    expect(r.subtitlesEnabled).toBe(true);
    expect(r.rawText).toContain('Hook vorne');
  });
});

describe('buildCutPlan', () => {
  const source = { durationSec: 90, sceneTexts: ['Starker Anfang', 'Punkt eins', 'Punkt zwei', 'Punkt drei'] };

  it('Hook ist die erste Szene (3 s, Start 0)', () => {
    const plan = buildCutPlan(parseEditInstruction('Hook vorne'), source);
    expect(plan.scenes[0]!.kind).toBe('hook');
    expect(plan.scenes[0]!.startSec).toBe(0);
    expect(plan.scenes[0]!.endSec).toBe(3);
    expect(plan.scenes[0]!.text).toBe('Starker Anfang');
  });

  it('Logo ist die letzte Szene, CTA direkt davor', () => {
    const plan = buildCutPlan(parseEditInstruction('Logo am Ende'), source);
    const last = plan.scenes[plan.scenes.length - 1]!;
    expect(last.kind).toBe('logo');
    expect(last.endSec).toBe(plan.totalSeconds);
    expect(plan.scenes[plan.scenes.length - 2]!.kind).toBe('cta');
  });

  it('targetSeconds wird eingehalten (±1 s), Hook bleibt 3 s', () => {
    const plan = buildCutPlan(
      parseEditInstruction('Hook vorne, Logo am Ende, 30 Sekunden'),
      source,
    );
    expect(Math.abs(plan.totalSeconds - 30)).toBeLessThanOrEqual(1);
    expect(plan.scenes[0]!.endSec - plan.scenes[0]!.startSec).toBe(3);
    expect(plan.scenes[plan.scenes.length - 1]!.endSec).toBe(30);
  });

  it('needsApproval ist immer true und summary beschreibt den Plan', () => {
    const plan = buildCutPlan(parseEditInstruction('Hook vorne, Untertitel groß, Musik leise'), source);
    expect(plan.needsApproval).toBe(true);
    expect(plan.summary).toContain('Hook vorne');
    expect(plan.summary).toContain('Untertitel groß');
    expect(plan.summary).toContain('Freigabe');
  });

  it('ohne Hook beginnt der Plan mit einer normalen Szene, CTA ist dabei', () => {
    const plan = buildCutPlan(parseEditInstruction(''), source);
    expect(plan.scenes[0]!.kind).toBe('scene');
    expect(plan.scenes.some((s) => s.kind === 'cta')).toBe(true);
    expect(plan.scenes.some((s) => s.kind === 'logo')).toBe(false);
    expect(plan.totalSeconds).toBe(90);
  });

  it('Szenen sind lückenlos (Ende = nächster Start)', () => {
    const plan = buildCutPlan(parseEditInstruction('Hook vorne, Logo am Ende, 40 Sekunden'), source);
    for (let i = 1; i < plan.scenes.length; i++) {
      expect(plan.scenes[i]!.startSec).toBe(plan.scenes[i - 1]!.endSec);
    }
  });

  it('leere Quelle stürzt nicht ab', () => {
    const plan = buildCutPlan(parseEditInstruction('20 Sekunden'), { durationSec: 0, sceneTexts: [] });
    expect(plan.totalSeconds).toBe(20);
    expect(plan.scenes.length).toBeGreaterThan(0);
    expect(plan.needsApproval).toBe(true);
  });
});

describe('cuesFromTranscript + cuesToSrt', () => {
  const words = [
    { word: 'Heute', start: 0, end: 0.4 },
    { word: 'lernen', start: 0.4, end: 0.8 },
    { word: 'wir', start: 0.8, end: 1.0 },
    { word: 'Hypoglykämie.', start: 1.0, end: 1.8 },
    { word: 'Das', start: 2.0, end: 2.2 },
    { word: 'ist', start: 2.2, end: 2.4 },
    { word: 'zu', start: 2.4, end: 2.6 },
    { word: 'wenig', start: 2.6, end: 2.9 },
    { word: 'Zucker', start: 2.9, end: 3.3 },
    { word: 'im', start: 3.3, end: 3.5 },
    { word: 'Blut', start: 3.5, end: 3.9 },
  ];

  it('Satzzeichen beendet den Cue', () => {
    const cues = cuesFromTranscript(words, 6);
    expect(cues[0]!.text).toBe('Heute lernen wir Hypoglykämie.');
    expect(cues[0]!.startSec).toBe(0);
    expect(cues[0]!.endSec).toBe(1.8);
  });

  it('max. Wörter pro Cue werden eingehalten', () => {
    const cues = cuesFromTranscript(words, 3);
    for (const cue of cues) {
      expect(cue.text.split(' ').length).toBeLessThanOrEqual(3);
    }
    expect(cues.length).toBeGreaterThanOrEqual(4);
  });

  it('leeres Transkript → keine Cues', () => {
    expect(cuesFromTranscript([])).toEqual([]);
    expect(cuesFromTranscript([{ word: '  ', start: 0, end: 1 }])).toEqual([]);
  });

  it('SRT-Format: Nummer, Zeitstempel HH:MM:SS,mmm, Text', () => {
    const srt = cuesToSrt(cuesFromTranscript(words, 6));
    expect(srt).toMatch(/^1\n\d{2}:\d{2}:\d{2},\d{3} --> \d{2}:\d{2}:\d{2},\d{3}\n/);
    expect(srt).toContain('00:00:00,000 --> 00:00:01,800');
    expect(srt).toContain('Heute lernen wir Hypoglykämie.');
    expect(srt).toContain('\n\n2\n');
  });

  it('SRT: Stunden/Minuten werden korrekt formatiert, leer → leerer String', () => {
    expect(cuesToSrt([])).toBe('');
    const srt = cuesToSrt([{ startSec: 3661.5, endSec: 3663.25, text: 'Spät' }]);
    expect(srt).toContain('01:01:01,500 --> 01:01:03,250');
  });
});

describe('buildBeforeAfter', () => {
  it('Checks sind nicht leer und decken Text, Untertitel, Musik, Länge ab', () => {
    const plan = buildCutPlan(
      parseEditInstruction('Hook vorne, Untertitel groß, Musik leise, Logo am Ende, 30 Sekunden'),
      { durationSec: 90, sceneTexts: ['A', 'B', 'C'] },
    );
    const ba = buildBeforeAfter(plan);
    expect(ba.checks.length).toBeGreaterThanOrEqual(4);
    const joined = ba.checks.join(' ');
    expect(joined).toContain('Text lesbar');
    expect(joined).toContain('Untertitel-Größe');
    expect(joined).toContain('Musik-Lautstärke');
    expect(joined).toContain('Länge');
    expect(joined).toContain('Hook');
    expect(joined).toContain('Logo');
  });

  it('Labels beschreiben Vorher (Rohmaterial) und Nachher (Schnittplan)', () => {
    const plan = buildCutPlan(parseEditInstruction(''), { durationSec: 60, sceneTexts: ['A'] });
    const ba = buildBeforeAfter(plan);
    expect(ba.beforeLabel).toContain('Rohmaterial');
    expect(ba.afterLabel).toContain('Schnittplan');
    expect(ba.afterLabel).toContain('60');
    expect(ba.beforeLabel).not.toBe(ba.afterLabel);
  });

  it('ohne Untertitel steht der ehrliche Prüf-Hinweis in den Checks', () => {
    const plan = buildCutPlan(parseEditInstruction('ohne Untertitel'), { durationSec: 60, sceneTexts: ['A'] });
    const ba = buildBeforeAfter(plan);
    expect(ba.checks.join(' ')).toContain('Untertitel sind ausgeschaltet');
  });
});
