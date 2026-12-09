// Systemcheck (0.22.0) – nur erfundene Beispiel-Schlüssel
import { describe, expect, it } from 'vitest';
import { checkKeys, checkResources, summary } from '../src/shared/syscheck';

const GEM = 'AQ.' + 'Ab8RN6_Beispiel_nur_fuer_Tests_4chA';
const GROQ = 'gsk_' + 'A1b2C3d4' + 'E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';

describe('Schlüssel prüfen', () => {
  it('der Fehler von heute: derselbe Gemini-Schlüssel in allen drei Feldern', () => {
    const r = checkKeys({ gemini: GEM, groq: GEM, openai: GEM });
    expect(r.find((i) => i.label === 'Gemini')).toMatchObject({ status: 'ok', detail: '…4chA – Art passt' });
    expect(r.find((i) => i.label === 'Groq')).toMatchObject({ status: 'error', detail: '…4chA – derselbe Schlüssel wie bei Gemini' });
    expect(r.find((i) => i.label === 'OpenAI-kompatibel')?.status).toBe('error');
  });
  it('richtig eingerichtet', () => {
    const r = checkKeys({ gemini: GEM, groq: GROQ, openai: null });
    expect(r.map((i) => i.status)).toEqual(['ok', 'ok', 'info']);
  });
  it('falsche Art im Feld / fehlender Groq-Schlüssel mit Hilfe', () => {
    expect(checkKeys({ groq: GEM.replace('4chA', 'xyz1') }).find((i) => i.label === 'Groq')).toMatchObject({ status: 'error', detail: expect.stringMatching(/Gemini-Schlüssel/) });
    expect(checkKeys({}).find((i) => i.label === 'Groq')?.fix).toMatch(/Aus Zwischenablage/);
  });
  it('gibt nie den ganzen Schlüssel heraus', () => {
    const text = JSON.stringify(checkKeys({ gemini: GEM, groq: GROQ, openai: GEM }));
    expect(text).not.toContain(GEM);
    expect(text).not.toContain(GROQ);
  });
});

describe('Speicher und Zusammenfassung', () => {
  const GB = 1024 ** 3;
  it('Speicherplatz und RAM bewerten', () => {
    const r = checkResources(2 * GB, 1 * GB, 16 * GB);
    expect(r[0]).toMatchObject({ label: 'Speicherplatz C:', status: 'error', detail: '2,0 GB frei' });
    expect(r[1]).toMatchObject({ status: 'warn', detail: '1,0 GB von 16,0 GB frei' });
    expect(checkResources(20 * GB, 6 * GB, 16 * GB).map((i) => i.status)).toEqual(['ok', 'ok']);
  });
  it('Überschrift', () => {
    expect(summary([{ area: 'App', label: 'x', status: 'ok', detail: '' }])).toBe('Alles in Ordnung');
    expect(summary([{ area: 'App', label: 'x', status: 'error', detail: '' }, { area: 'App', label: 'y', status: 'warn', detail: '' }])).toBe('1 Problem gefunden, 1 Hinweis');
  });
});
