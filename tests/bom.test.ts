// Fehler aus Phase 2: Eine settings.json mit BOM-Zeichen am Anfang (Windows-Editor/PowerShell) wurde als „kaputt“
// verworfen – beim nächsten Speichern waren alle Einstellungen weg.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { AppStore, readJson } from '../src/main/store';
import { readJsonFile } from '../src/main/safeWrite';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-bom-'));

describe('Dateien mit BOM', () => {
  it('liest JSON mit BOM', () => {
    const f = path.join(tmp(), 'a.json');
    fs.writeFileSync(f, '﻿{"x":1}', 'utf8');
    expect(readJsonFile(f)).toEqual({ x: 1 });
  });
  it('Einstellungen mit BOM bleiben erhalten – auch nach dem Speichern', () => {
    const dir = tmp();
    fs.writeFileSync(path.join(dir, 'settings.json'), '﻿' + JSON.stringify({ provider: 'groq', userName: 'Alex', migratedGemini38: true }), 'utf8');
    const store = new AppStore(dir);
    expect(store.getSettings().provider).toBe('groq');
    store.saveSettings({ speechRate: 1.05 });
    const s = store.getSettings();
    expect([s.provider, s.userName, s.speechRate]).toEqual(['groq', 'Alex', 1.05]);
  });
  it('beschädigte Datei wird als .defekt aufbewahrt', () => {
    const dir = tmp();
    const f = path.join(dir, 'settings.json');
    fs.writeFileSync(f, '{ kaputt', 'utf8');
    let warned = '';
    expect(readJson(f, { a: 1 }, (file) => (warned = file))).toEqual({ a: 1 });
    expect(warned).toBe(f);
    expect(fs.readFileSync(`${f}.defekt`, 'utf8')).toBe('{ kaputt');
    expect(readJson(path.join(dir, 'fehlt.json'), 7)).toBe(7);
  });
});
