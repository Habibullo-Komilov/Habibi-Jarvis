// 0.23.1 – Jarvis repariert sich selbst: Ollama starten, aufs Internet warten
import { describe, expect, it } from 'vitest';
import { createOllamaStarter, isLocalOllama } from '../src/main/ollamaStarter';
import { createConnectivity } from '../src/main/connectivity';

describe('Ollama automatisch starten', () => {
  it('nur bei lokaler Adresse', () => {
    expect(isLocalOllama('http://localhost:11434')).toBe(true);
    expect(isLocalOllama('http://127.0.0.1:11434/')).toBe(true);
    expect(isLocalOllama('http://192.168.1.5:11434')).toBe(false);
  });
  it('startet Ollama, wenn es nicht läuft, und wartet auf Antwort', async () => {
    let running = false;
    const launched: string[] = [];
    const ensure = createOllamaStarter(async () => running, () => {}, {
      appPath: () => 'C:\\ollama app.exe',
      launch: (exe) => {
        launched.push(exe);
        setTimeout(() => (running = true), 15);
      },
      waitMs: 500,
      stepMs: 10
    });
    expect(await ensure()).toBe(true);
    expect(launched).toEqual(['C:\\ollama app.exe']);
    expect(await ensure()).toBe(true); // läuft schon → kein zweiter Start
    expect(launched).toHaveLength(1);
  });
  it('startet höchstens einmal pro Minute und meldet fehlende Installation', async () => {
    let t = 0;
    const logs: string[] = [];
    let launches = 0;
    const ensure = createOllamaStarter(async () => false, (m) => logs.push(String(m)), {
      appPath: () => null,
      launch: () => launches++,
      clock: () => t,
      waitMs: 20,
      stepMs: 10
    });
    expect(await ensure()).toBe(false);
    expect(logs[0]).toMatch(/nicht installiert/);
    expect(await ensure()).toBe(false);
    expect(logs).toHaveLength(1); // 2. Versuch innerhalb der Minute übersprungen
    t = 61_000;
    await ensure();
    expect(logs).toHaveLength(2);
    expect(launches).toBe(0);
  });
});

describe('Aufs Internet warten', () => {
  it('wartet, bis das WLAN da ist', async () => {
    let calls = 0;
    const c = createConnectivity(async () => {
      calls++;
      if (calls < 3) throw new Error('offline');
      return new Response('');
    });
    expect(await c.waitOnline(1000, 5)).toBe(true);
    expect(calls).toBe(3);
  });
  it('gibt nach der Wartezeit auf', async () => {
    const c = createConnectivity(async () => {
      throw new Error('offline');
    });
    expect(await c.waitOnline(20, 10)).toBe(false);
  });
});
