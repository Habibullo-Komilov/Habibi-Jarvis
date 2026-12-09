import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanSummary, fingerprint, olderForSummary, planSummary, summaryNote, summaryUserText, type ConvoMsg } from '../src/shared/convoSummary';
import { ConvoMemory } from '../src/main/convoMemory';

const chat = (n: number, provider = 'gemini'): ConvoMsg[] =>
  Array.from({ length: n }, (_, i) => (i % 2 === 0 ? { role: 'user', content: `Frage ${i}` } : { role: 'assistant', content: `Antwort ${i}`, provider }));

describe('0.70 Gesprächs-Gedächtnis – Auswahl', () => {
  it('nimmt nur, was nicht mehr mitgeschickt wird', () => {
    const older = olderForSummary(chat(40), 30);
    expect(older).toHaveLength(10);
    expect(older[0].content).toBe('Frage 0');
    expect(olderForSummary(chat(20), 30)).toEqual([]);
  });
  it('Offline-Runden (Ollama) gehen nie in die Online-Zusammenfassung – samt Frage', () => {
    const msgs: ConvoMsg[] = [
      { role: 'user', content: 'online frage' },
      { role: 'assistant', content: 'online antwort', provider: 'groq' },
      { role: 'user', content: 'GEHEIM offline' },
      { role: 'assistant', content: 'GEHEIME offline antwort', provider: 'ollama' },
      { role: 'user', content: 'noch eine' },
      { role: 'assistant', content: 'ok', provider: 'gemini' },
      ...chat(4)
    ];
    const older = olderForSummary(msgs, 4);
    expect(older.map((m) => m.content).join(' ')).not.toMatch(/GEHEIM/);
    expect(older).toHaveLength(4);
    // Frage am Rand, deren Offline-Antwort schon zu den behaltenen gehört
    const edge = olderForSummary([...chat(2), { role: 'user', content: 'GEHEIM rand' }, { role: 'assistant', content: 'x', provider: 'ollama' }, ...chat(2)], 3);
    expect(edge.map((m) => m.content).join(' ')).not.toMatch(/GEHEIM/);
  });
  it('Fehler und leere Nachrichten zählen nicht', () => {
    const older = olderForSummary([{ role: 'user', content: 'a' }, { role: 'assistant', content: 'Fehler', error: true }, { role: 'assistant', content: ' ' }, ...chat(2)], 2);
    expect(older).toEqual([{ role: 'user', content: 'a' }]);
  });
});

describe('0.70 Gesprächs-Gedächtnis – Planung', () => {
  const older = chat(10);
  it('erst ab ein paar Nachrichten, dann in Schritten', () => {
    expect(planSummary(null, [])).toEqual({ kind: 'none' });
    expect(planSummary(null, older.slice(0, 1)).kind).toBe('keep');
    const p = planSummary(null, older);
    expect(p).toMatchObject({ kind: 'update', base: '', covered: 10 });
    const st = { covered: 10, sig: fingerprint(older), summary: 'S' };
    expect(planSummary(st, [...older, ...chat(3)]).kind).toBe('keep');
    expect(planSummary(st, [...older, ...chat(6)])).toMatchObject({ kind: 'update', base: 'S', covered: 16 });
  });
  it('neues Gespräch (anderer Anfang) → zurücksetzen', () => {
    const st = { covered: 10, sig: fingerprint(older), summary: 'S' };
    expect(planSummary(st, chat(12, 'groq').map((m) => ({ ...m, content: m.content + '!' }))).kind).toBe('reset');
    expect(planSummary(st, [])).toEqual({ kind: 'reset' });
  });
  it('Texte', () => {
    expect(summaryUserText('', [{ role: 'user', content: 'Hallo  Welt' }])).toBe('Gespräch:\nBenutzer: Hallo Welt');
    expect(summaryUserText('- alt', [{ role: 'assistant', content: 'x' }])).toContain('Bisherige Zusammenfassung:\n- alt');
    expect(cleanSummary('```js\nx\n```\n- A <b>fett</b>')).toBe('- A fett');
    expect(cleanSummary('x'.repeat(5000))).toHaveLength(1200);
    expect(summaryNote('')).toBe('');
    expect(summaryNote('- A')).toMatch(/^Früherer Teil/);
  });
});

describe('0.70 Gesprächs-Gedächtnis – Speicher', () => {
  it('fasst im Hintergrund zusammen, speichert, und sendet offline nichts', async () => {
    const file = path.join(os.tmpdir(), `convo-${Date.now()}.json`);
    const sent: string[] = [];
    let online = false;
    const mem = new ConvoMemory({ file, log: () => {}, summarize: async (_s, u) => (online ? (sent.push(u), '- Benutzer plant Umzug nach Köln') : null) });
    const older = chat(10);
    expect(mem.noteFor(older)).toBe(''); // offline: nichts
    await mem.idle();
    expect(sent).toHaveLength(0);
    online = true;
    expect(mem.noteFor(older)).toBe(''); // Antwort wartet nie – Zusammenfassung kommt im Hintergrund
    await mem.idle();
    expect(sent).toHaveLength(1);
    expect(mem.noteFor(older)).toMatch(/Umzug nach Köln/);
    // nach Neustart aus der Datei
    const again = new ConvoMemory({ file, log: () => {}, summarize: async () => null });
    expect(again.noteFor(older)).toMatch(/Umzug nach Köln/);
    // Verlauf gelöscht → Gedächtnis weg
    again.clear();
    expect(fs.existsSync(file)).toBe(false);
    expect(again.noteFor([])).toBe('');
  });
});
