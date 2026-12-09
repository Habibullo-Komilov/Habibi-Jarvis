// Phase 3 – Stabilisierung: Absturz-Erkennung der Hilfsprogramme, Selbsttest, Speicher-Regel
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { WakeWordService } from '../src/main/wakeword';
import { PiperService } from '../src/main/piper';
import { selfTestProblems, type SelfTestInput } from '../src/shared/selftest';
import { keepAliveFor } from '../src/main/engines/ai';

function fakeProc() {
  const p = new EventEmitter() as any;
  p.stdout = new PassThrough();
  p.stderr = new PassThrough();
  p.stdin = new PassThrough();
  p.kill = () => p.emit('exit', null);
  return p;
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-p3-'));

describe('Hilfsprogramme: unerwartetes Ende wird erkannt', () => {
  it('„Hey Jarvis“: Absturz meldet onCrash, normales Stoppen nicht', () => {
    const procs: any[] = [];
    const w = new WakeWordService({ python: 'py', worker: path.join(dir, 'w.py'), models: dir } as any, () => {}, () => {
      const p = fakeProc();
      procs.push(p);
      return p;
    });
    const crashes: string[] = [];
    w.onCrash = (why) => crashes.push(why);
    w.start(0.5);
    procs[0].emit('exit', 1);
    expect(w.running).toBe(false);
    expect(crashes).toEqual(['Code 1']);
    w.start(0.5);
    w.stop();
    procs[1].emit('exit', 0);
    expect(crashes).toHaveLength(1);
  });
  it('Piper: Absturz meldet onCrash, Beenden der App nicht', async () => {
    const procs: any[] = [];
    const p = new PiperService(
      { python: 'py', worker: path.join(dir, 'p.py'), voices: dir } as any,
      () => {
        const x = fakeProc();
        procs.push(x);
        return x;
      },
      () => {},
      5000
    );
    const crashes: string[] = [];
    p.onCrash = (why) => crashes.push(why);
    const job = p.synth('Hallo', 'de', 1).catch((e) => e.message);
    procs[0].emit('exit', 3);
    expect(await job).toMatch(/beendet/);
    expect(crashes).toHaveLength(1);
    const job2 = p.synth('Hallo', 'de', 1).catch(() => 'abgebrochen');
    p.dispose();
    procs[1].emit('exit', 0);
    await job2;
    expect(crashes).toHaveLength(1);
  });
});

describe('Selbsttest', () => {
  const ok: SelfTestInput = {
    aiMode: 'auto',
    online: true,
    onlineKey: true,
    ollamaReachable: true,
    ollamaModelInstalled: true,
    whisperAvailable: true,
    geminiKey: true,
    wakeWanted: true,
    wakeAvailable: true,
    wakeRunning: true,
    micAccess: 'granted'
  };
  it('alles bereit → keine Meldung', () => expect(selfTestProblems(ok)).toEqual([]));
  it('nur offline, Ollama läuft → kein Problem', () => expect(selfTestProblems({ ...ok, online: false })).toEqual([]));
  it('kein Internet und kein Ollama', () =>
    expect(selfTestProblems({ ...ok, online: false, ollamaReachable: false })).toEqual(['Kein Internet und das Offline-Gehirn (Ollama) ist nicht bereit.']));
  it('„Hey Jarvis“ aus und Mikrofon gesperrt', () =>
    expect(selfTestProblems({ ...ok, wakeRunning: false, micAccess: 'denied' })).toEqual(['„Hey Jarvis“ hört gerade nicht zu.', 'Das Mikrofon ist in Windows für Apps gesperrt.']));
  it('ONLINE-Modus ohne Internet', () =>
    expect(selfTestProblems({ ...ok, aiMode: 'online', online: false })[0]).toMatch(/ONLINE-Modus/));
});

describe('Offline-Modell im Speicher halten', () => {
  it('im ONLINE-Modus sofort entladen, sonst Einstellung', () => {
    expect(keepAliveFor({ aiMode: 'online', ollamaKeepAliveMin: 5 })).toBe(0);
    expect(keepAliveFor({ aiMode: 'auto', ollamaKeepAliveMin: 5 })).toBe(5);
  });
});

import { echoOverlap } from '../src/renderer/lib/conversation';
describe('Echo-Verdacht im Gesprächsmodus', () => {
  it('erkennt, wenn Jarvis sich selbst hört', () => {
    const answer = 'Morgen wird es in Berlin sonnig bei zwölf Grad.';
    expect(echoOverlap('morgen wird es in Berlin sonnig', answer)).toBeGreaterThanOrEqual(0.6);
    expect(echoOverlap('Wie spät ist es eigentlich jetzt', answer)).toBeLessThan(0.3);
    expect(echoOverlap('ja', answer)).toBe(0);
  });
});
