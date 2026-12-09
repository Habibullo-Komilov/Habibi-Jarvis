// Phase 2 – Bausteine (Engines) und Leistungsmessung
import { describe, expect, it } from 'vitest';
import { PerfMeter, secs } from '../src/main/perf';
import { checkPerformance } from '../src/shared/syscheck';
import { createRecovery, WAKE_GRACE_MS } from '../src/main/engines/recovery';
import { createWrap, errMsg } from '../src/main/engines/context';

const fakeLog = Object.assign((..._a: unknown[]) => {}, { error: () => {}, errorCount: () => 0, recentErrors: () => [] }) as any;

describe('Leistungsmessung', () => {
  it('misst erstes Wort und Gesamtdauer je Gehirn', () => {
    let t = 0;
    const p = new PerfMeter(() => t);
    const a = p.startAnswer();
    a.route('groq');
    t = 300;
    a.firstWord();
    t = 400;
    a.firstWord(); // zählt nur einmal
    t = 1200;
    expect(a.finish(true)).toMatchObject({ brain: 'groq', firstWordMs: 300, totalMs: 1200, ok: true });
    expect(a.finish(true)).toBeNull(); // nicht doppelt
    const b = p.startAnswer();
    b.route('groq');
    t = 1700;
    b.firstWord();
    b.finish(true);
    expect(p.byBrain()).toEqual([{ brain: 'groq', count: 2, firstWordMs: 400, totalMs: 850 }]);
    expect(secs(1234)).toBe('1,2 s');
  });
  it('Fehler zählen nicht in den Mittelwert', () => {
    const p = new PerfMeter(() => 0);
    const a = p.startAnswer();
    a.route('gemini');
    a.finish(false);
    expect(p.byBrain()[0]).toMatchObject({ brain: 'gemini', count: 0, firstWordMs: null });
  });
  it('bewertet langsame Antworten und großen Speicher', () => {
    const items = checkPerformance(
      20_000,
      [
        { brain: 'groq', count: 3, firstWordMs: 400, totalMs: 1500 },
        { brain: 'ollama', count: 1, firstWordMs: 45_000, totalMs: 60_000 }
      ],
      1800
    );
    expect(items.map((i) => [i.label, i.status])).toEqual([
      ['Start', 'warn'],
      ['Antwortzeit Groq', 'ok'],
      ['Antwortzeit Ollama (offline)', 'warn'],
      ['Arbeitsspeicher Jarvis', 'warn']
    ]);
    expect(checkPerformance(null, [], 0)).toEqual([{ area: 'Leistung', label: 'Antwortzeit', status: 'info', detail: 'noch keine Antwort seit dem Start gemessen' }]);
  });
});

describe('Error Recovery', () => {
  it('„gerade aufgewacht“ gilt 90 Sekunden', () => {
    let t = 1000;
    const r = createRecovery({ log: fakeLog, ollama: {} as any, connectivity: {} as any, store: {} as any }, () => t);
    expect(r.recentlyWoke()).toBe(true);
    t += WAKE_GRACE_MS + 1;
    expect(r.recentlyWoke()).toBe(false);
    r.markWake();
    expect(r.recentlyWoke()).toBe(true);
  });
});

describe('Fehler-Hülle', () => {
  it('gibt Fehler als { ok:false } zurück statt abzustürzen', async () => {
    const wrap = createWrap(fakeLog);
    expect(await wrap(() => 5)).toEqual({ ok: true, value: 5 });
    expect(await wrap(() => {
      throw new Error('kaputt');
    })).toEqual({ ok: false, error: 'kaputt' });
    expect(errMsg('x')).toBe('x');
  });
});
