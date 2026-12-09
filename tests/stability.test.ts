// Phase 2 – Stabilität: Protokoll, Absturz-Neuladen, Gemini-Tageskontingent, Datensicherung (0.23.0)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createLogger, createReloadGuard } from '../src/main/logger';
import { isDailyQuotaError, nextPacificMidnight, QuotaMemory } from '../src/main/quota';
import { BackupService, KEEP_DAYS } from '../src/main/backup';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-sw-'));

describe('Protokoll', () => {
  it('schreibt, zählt Fehler und begrenzt die Größe', () => {
    const dir = tmp();
    const log = createLogger(() => dir, 200);
    log('Start');
    log.error('Test', new Error('kaputt'));
    expect(log.errorCount()).toBe(1);
    expect(log.recentErrors()[0]).toMatch(/Test: Error: kaputt/);
    for (let i = 0; i < 20; i++) log('x'.repeat(30));
    expect(fs.existsSync(path.join(dir, 'jarvis.old.log'))).toBe(true);
    expect(fs.statSync(path.join(dir, 'jarvis.log')).size).toBeLessThan(400);
  });
  it('stürzt nie selbst ab (Ordner fehlt)', () => {
    const log = createLogger(() => path.join(os.tmpdir(), 'gibt-es-nicht-' + Date.now(), 'x'));
    expect(() => log('hallo')).not.toThrow();
  });
});

describe('Neuladen nach Absturz', () => {
  it('höchstens 3-mal in 5 Minuten', () => {
    let t = 0;
    const may = createReloadGuard(3, 5 * 60_000, () => t);
    expect([may(), may(), may(), may()]).toEqual([true, true, true, false]);
    t = 6 * 60_000;
    expect(may()).toBe(true);
  });
});

describe('Gemini-Tageskontingent', () => {
  it('erkennt Tages-Limit, nicht kurze Überlastung', () => {
    expect(isDailyQuotaError('Rate limit exceeded for model gemini-3.8-flash (limit: 20 requests per day on Free Tier)')).toBe(true);
    expect(isDailyQuotaError('The model is overloaded. Please try again later.')).toBe(false);
  });
  it('nächste Mitternacht Pazifikzeit ≈ 9 Uhr deutscher Zeit (Winter)', () => {
    const now = Date.UTC(2026, 10, 24, 17, 0); // 18:00 Berlin
    const next = nextPacificMidnight(now);
    expect(new Date(next).toISOString()).toBe('2026-11-25T08:00:00.000Z'); // 09:00 Berlin
  });
  it('merkt sich gesperrte Modelle bis zum Zurücksetzen', () => {
    let t = Date.UTC(2026, 10, 24, 17, 0);
    const q = new QuotaMemory(() => t);
    q.markExhausted('gemini-3.8-flash');
    expect(q.isExhausted('gemini-3.8-flash')).toBe(true);
    expect(q.isExhausted('gemini-3.5-flash')).toBe(false);
    expect(q.list()).toHaveLength(1);
    t = Date.UTC(2026, 10, 25, 8, 0, 1);
    expect(q.isExhausted('gemini-3.8-flash')).toBe(false);
  });
});

describe('Datensicherung', () => {
  const day = (d: number) => new Date(2026, 10, d, 12).getTime();
  it('sichert die richtigen Dateien, behält 7 Tage', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'settings.json'), '{"a":1}');
    fs.writeFileSync(path.join(dir, 'lists.json'), '[]');
    fs.writeFileSync(path.join(dir, 'weather-cache.json'), '{}');
    const b = new BackupService(dir);
    expect(b.hasToday(day(1))).toBe(false);
    const first = b.backupNow(day(1));
    expect(first).toMatchObject({ name: '2026-11-01', files: 2 });
    expect(b.hasToday(day(1))).toBe(true);
    for (let d = 2; d <= 10; d++) b.backupNow(day(d));
    expect(b.list().map((x) => x.name)).toHaveLength(KEEP_DAYS);
    expect(b.list()[0].name).toBe('2026-11-10');
  });
  it('Wiederherstellen spielt zurück und sichert vorher den aktuellen Stand', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'lists.json'), '["alt"]');
    const b = new BackupService(dir);
    b.backupNow(day(5));
    fs.writeFileSync(path.join(dir, 'lists.json'), '["neu"]');
    expect(b.restore('2026-11-05')).toBe(1);
    expect(fs.readFileSync(path.join(dir, 'lists.json'), 'utf8')).toBe('["alt"]');
    expect(fs.readFileSync(path.join(dir, 'Sicherungen', 'vor-Wiederherstellung', 'lists.json'), 'utf8')).toBe('["neu"]');
    expect(() => b.restore('../../Windows')).toThrow(/Ungültige/);
    expect(() => b.restore('2020-01-01')).toThrow(/gibt es nicht/);
  });
});
