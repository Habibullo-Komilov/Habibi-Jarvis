// Zuhören-Reparatur (nach 0.33.0): Grundgeräusch, Wartezeit, Echo in allen Schriften, Nachfragen je Sprache, Sprach-Rückfall
import { describe, expect, it } from 'vitest';
import { askAgainText, countRealWords, echoOverlap, endNoiseText, followUpMs, NoiseFloor, ASK_AGAIN } from '../src/renderer/lib/conversation';
import { retryLang } from '../src/main/whisper';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';
import { Speaker, type PiperBackend } from '../src/renderer/lib/tts';

const FRAME = 85; // ms je Messung (4096 Abtastwerte bei 48 kHz)
const run = (nf: NoiseFloor, rms: number, ms: number) => {
  let voiced = 0;
  for (let t = 0; t < ms; t += FRAME) if (nf.push(rms, FRAME)) voiced += FRAME;
  return voiced;
};

describe('NoiseFloor – Lautstärke allein entscheidet nicht, leise Sprache zählt', () => {
  it('leise Sprache im ruhigen Raum wird als Stimme gezählt (früher: fest 0,02 → verloren)', () => {
    const nf = new NoiseFloor();
    run(nf, 0.002, 1000); // ruhiger Raum
    expect(run(nf, 0.012, 1000)).toBeGreaterThan(800); // leise Sprache (unter der alten Grenze 0,02)
  });
  it('ein Dauergeräusch (Fernseher) wird mit der Zeit zum Grundgeräusch und hält die Aufnahme nicht endlos offen', () => {
    const nf = new NoiseFloor();
    run(nf, 0.003, 1000);
    const first5 = run(nf, 0.03, 5000); // Fernseher springt an
    const later = run(nf, 0.03, 60_000); // läuft weiter
    expect(first5).toBeGreaterThan(0);
    expect(later).toBeLessThan(60_000 * 0.9); // spätestens nach einiger Zeit nicht mehr „Stimme“
    // danach: Sprache, die deutlich lauter ist als der Fernseher, zählt wieder
    expect(run(nf, 0.12, 1000)).toBeGreaterThan(800);
  });
  it('ein normaler langer Satz (8 s) wird nicht abgeschnitten', () => {
    const nf = new NoiseFloor();
    run(nf, 0.002, 1000);
    expect(run(nf, 0.05, 8000)).toBeGreaterThan(7500);
  });
  it('Grundgeräusch fällt nach dem Ausschalten des Fernsehers schnell wieder', () => {
    const nf = new NoiseFloor();
    run(nf, 0.03, 30_000);
    run(nf, 0.002, 2000);
    // Untergrenze: Grundgeräusch mind. 0,004 × 2,5 = 0,01 (immer noch halb so hoch wie die alte feste Grenze 0,02)
    expect(nf.threshold).toBeLessThanOrEqual(0.0101);
  });
});

describe('Wartezeit nach einer Antwort (einstellbar, Standard 6 s)', () => {
  it('Standard und Grenzen', () => {
    expect(followUpMs(undefined)).toBe(6000);
    expect(followUpMs(6)).toBe(6000);
    expect(followUpMs(1)).toBe(3000);
    expect(followUpMs(99)).toBe(30000);
    expect(followUpMs('abc')).toBe(6000);
  });
  it('Einstellung bleibt erhalten und wird begrenzt; alte Einstellungen ohne Wert bekommen 6 s', () => {
    expect(DEFAULT_SETTINGS.followUpSeconds).toBe(6);
    expect(mergeSettings(DEFAULT_SETTINGS, { followUpSeconds: 12 }).followUpSeconds).toBe(12);
    expect(mergeSettings(DEFAULT_SETTINGS, { followUpSeconds: 100 }).followUpSeconds).toBe(30);
    const old = { ...DEFAULT_SETTINGS } as Partial<typeof DEFAULT_SETTINGS>;
    delete old.followUpSeconds;
    expect(mergeSettings({ ...DEFAULT_SETTINGS }, old).followUpSeconds).toBe(6);
    expect(mergeSettings(DEFAULT_SETTINGS, {}).conversationMode).toBe(DEFAULT_SETTINGS.conversationMode);
  });
});

describe('Echo und Wörter in allen Schriften', () => {
  it('russisches Echo von Jarvis wird erkannt (früher 0 %)', () => {
    const answer = 'Конечно, Хабибулло, пойдем вместе. Куда ты хочешь направиться?';
    expect(echoOverlap('Конечно пойдем вместе куда хочешь', answer)).toBeGreaterThanOrEqual(0.6);
    expect(echoOverlap('Какая погода сегодня в Душанбе', answer)).toBeLessThan(0.6);
  });
  it('deutsches Echo weiterhin erkannt', () => {
    expect(echoOverlap('morgen sonnig zwölf grad', 'Morgen wird es sonnig bei zwölf Grad.')).toBeGreaterThanOrEqual(0.6);
  });
  it('Wörter zählen auch in Kyrillisch und Persisch', () => {
    expect(countRealWords('Привет Джарвис')).toBe(2);
    expect(countRealWords('سلام جارویس')).toBe(2);
    expect(countRealWords('äh')).toBe(1);
    expect(countRealWords('a')).toBe(0);
  });
});

describe('Nachfragen in der gesprochenen Sprache, Deutsch als Standard', () => {
  it('je Sprache', () => {
    expect(askAgainText('ru')).toMatch(/Повтори/);
    expect(askAgainText('en')).toMatch(/say it again/);
    expect(askAgainText('tg')).toMatch(/такрор/);
    expect(askAgainText(undefined)).toBe(ASK_AGAIN);
    expect(askAgainText('nn')).toBe(ASK_AGAIN);
    expect(endNoiseText('ru')).toMatch(/шум/);
  });
});

describe('Sprach-Rückfall bei falsch geratener Sprache (z. B. Norwegisch)', () => {
  it('feste Sprache hat Vorrang, sonst zuletzt gesprochene erlaubte Sprache, sonst Deutsch', () => {
    expect(retryLang('de', 'ru')).toBe('de');
    expect(retryLang('auto', 'ru')).toBe('ru');
    expect(retryLang('auto', 'tg')).toBe('tg');
    expect(retryLang('auto', 'nn')).toBe('de');
    expect(retryLang('auto', undefined)).toBe('de');
  });
});

describe('Sprachausgabe: leiser stellen statt abbrechen', () => {
  it('hold(true/false) stellt Piper leiser und wieder normal, ohne zu stoppen', () => {
    const calls: boolean[] = [];
    const ws: string[] = [];
    (globalThis as any).speechSynthesis = {
      speaking: true,
      paused: false,
      getVoices: () => [],
      cancel: () => ws.push('cancel'),
      pause() {
        ws.push('pause');
        this.paused = true;
      },
      resume() {
        ws.push('resume');
        this.paused = false;
      }
    };
    const piper: PiperBackend = {
      synth: async () => null,
      play: () => ({ done: Promise.resolve(), stop: () => undefined }),
      cancel: () => undefined,
      duck: (on) => calls.push(on)
    };
    const sp = new Speaker(() => undefined, piper);
    sp.hold(true);
    sp.hold(false);
    expect(calls).toEqual([true, false]);
    // Windows-Stimme: kurz innehalten und weitersprechen – NICHT abbrechen
    expect(ws).toEqual(['pause', 'resume']);
    delete (globalThis as any).speechSynthesis;
  });
});
