import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildReport, reportName, restoreDamagedSettings, tailLines, writeReport } from '../src/main/selfRepair';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-repair-'));

describe('Selbst-Reparatur (Teil 4)', () => {
  it('lädt bei kaputter settings.json die neueste gültige Sicherung', () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'settings.json'), '{kaputt');
    for (const [day, txt] of [['2026-11-25', '{"userName":"alt"}'], ['2026-11-26', '{"userName":"neu"}'], ['2026-11-27', 'auch kaputt']]) {
      fs.mkdirSync(path.join(d, 'Sicherungen', day), { recursive: true });
      fs.writeFileSync(path.join(d, 'Sicherungen', day, 'settings.json'), txt);
    }
    expect(restoreDamagedSettings(d)).toBe('2026-11-26');
    expect(JSON.parse(fs.readFileSync(path.join(d, 'settings.json'), 'utf8')).userName).toBe('neu');
    expect(fs.readFileSync(path.join(d, 'settings.json.defekt'), 'utf8')).toBe('{kaputt');
  });
  it('lässt gültige Einstellungen in Ruhe', () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'settings.json'), '{"a":1}');
    expect(restoreDamagedSettings(d)).toBeNull();
  });
  it('Bericht ist geschwärzt und hat die letzten Zeilen', () => {
    const d = tmp();
    fs.writeFileSync(path.join(d, 'jarvis.log'), Array.from({ length: 50 }, (_, i) => `Zeile ${i}`).join('\n'));
    const lines = tailLines(path.join(d, 'jarvis.log'));
    expect(lines).toHaveLength(40);
    expect(lines[0]).toBe('Zeile 10');
    const text = buildReport({ what: 'Absturz mit gsk_abcdefghijklmnopqrstuvwxyz0123456789ABCDEFGHIJKL', version: '0.34.0', logLines: ['key=sk-abcdefghijklmnopqrstuvwxyz0123456789'] });
    expect(text).not.toMatch(/gsk_abcdefghijklmnop|sk-abcdefghijklmnop/);
    expect(text).toMatch(/0\.34\.0/);
    const f = writeReport(d, text, new Date(2026, 10, 27, 9, 5));
    expect(path.basename(f!)).toBe('2026-11-27-0905.md');
    expect(reportName(new Date(2026, 0, 2, 13, 7))).toBe('2026-01-02-1307.md');
  });
});
