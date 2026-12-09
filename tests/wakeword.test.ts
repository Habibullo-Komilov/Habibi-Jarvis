import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { WakeWordService, wakeAvailable, wakeThreshold, WAKE_MODELS, WAKE_WORKER } from '../src/main/wakeword';
import { Downsampler } from '../src/renderer/lib/clap';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';

describe('Umrechnung Mikrofon → 16 kHz für „Hey Jarvis“', () => {
  it('48 kHz → 80-ms-Stücke mit 1280 Samples, Lautstärke bleibt erhalten', () => {
    const chunks: Int16Array[] = [];
    const ds = new Downsampler(48000, (c) => chunks.push(c));
    // 1 Sekunde Sinus 440 Hz, in ungünstigen Blockgrößen (wie vom Mikrofon)
    const sig = Float32Array.from({ length: 48000 }, (_, i) => 0.5 * Math.sin((2 * Math.PI * 440 * i) / 48000));
    for (let i = 0; i < sig.length; i += 4096) ds.push(sig.subarray(i, i + 4096));
    expect(chunks.length).toBe(12); // 16000 / 1280 = 12,5 → 12 volle Stücke
    expect(chunks.every((c) => c.length === 1280)).toBe(true);
    const peak = Math.max(...chunks.flatMap((c) => Array.from(c).map(Math.abs)));
    expect(peak).toBeGreaterThan(15000); // ~0,5 × 32767
    expect(peak).toBeLessThan(17000);
  });

  it('funktioniert auch mit 44,1 kHz', () => {
    let n = 0;
    const ds = new Downsampler(44100, (c) => (n += c.length));
    for (let i = 0; i < 10; i++) ds.push(new Float32Array(4410));
    expect(n).toBe(15360); // 1 s → 16000 Samples, davon 12 volle Stücke à 1280
  });

  it('übersteuert nicht (Werte bleiben im 16-Bit-Bereich)', () => {
    const out: Int16Array[] = [];
    const ds = new Downsampler(16000, (c) => out.push(c));
    ds.push(new Float32Array(1280).fill(3));
    expect(out[0][0]).toBe(32767);
  });
});

function fakeProc() {
  const p: any = new EventEmitter();
  p.stdin = new PassThrough();
  p.stdout = new PassThrough();
  p.stderr = new PassThrough();
  p.kill = () => p.emit('exit', 0);
  p.lines = [] as string[];
  p.stdin.on('data', (d: Buffer) => p.lines.push(...String(d).split('\n').filter(Boolean)));
  return p;
}

describe('„Hey Jarvis“-Dienst', () => {
  const paths = { python: 'py.exe', models: 'm', worker: 'm/w.py' };

  it('ist nur verfügbar, wenn Python und alle drei Modelle da sind', () => {
    expect(wakeAvailable(paths, () => true)).toBe(true);
    expect(wakeAvailable(paths, (f) => !f.includes('hey_jarvis'))).toBe(false);
    expect(WAKE_MODELS).toContain('hey_jarvis_v0.1.onnx');
  });

  it('schickt Audio mit „A“ gekennzeichnet, Schwelle mit „T“, meldet Erkennung', async () => {
    let proc: any;
    const svc = new WakeWordService(paths, () => undefined, (cmd, args) => {
      expect(cmd).toBe('py.exe');
      expect(args.slice(0, 2)).toEqual(['-I', '-u']);
      expect(args.at(-1)).toBe('0.5');
      proc = fakeProc();
      return proc;
    });
    (svc as any).paths = { ...paths, worker: require('node:os').tmpdir() + '/jarvis_wake_test.py' };
    const hits: number[] = [];
    svc.onWake = (s) => hits.push(s);
    svc.start(0.5);
    svc.feed(new Uint8Array([1, 2, 3, 4]));
    svc.setThreshold(0.3);
    svc.reset();
    await new Promise((r) => setTimeout(r, 5));
    expect(proc.lines[0]).toBe('A' + Buffer.from([1, 2, 3, 4]).toString('base64'));
    expect(proc.lines[1]).toBe('T0.3');
    expect(proc.lines[2]).toBe('R');
    proc.stdout.write('{"ready": true}\n{"wake": 0.93}\n');
    await new Promise((r) => setTimeout(r, 5));
    expect(hits).toEqual([0.93]);
    svc.stop();
    expect(svc.running).toBe(false);
  });

  it('Hilfsskript: Audio-Zeilen sind eindeutig gekennzeichnet (Base64 kann mit „T“ oder „R“ beginnen)', () => {
    expect(WAKE_WORKER).toContain('if kind != "A"');
    expect(WAKE_WORKER).toContain('cool = 25'); // nach Erkennung 2 s Pause
  });

  it('Empfindlichkeit → Schwelle (empfindlicher = niedriger)', () => {
    expect(wakeThreshold(0)).toBe(0.75);
    expect(wakeThreshold(0.5)).toBe(0.5);
    expect(wakeThreshold(1)).toBe(0.25);
  });

  it('Einstellungen: Standard an, mittlere Empfindlichkeit; Werte begrenzt', () => {
    expect(DEFAULT_SETTINGS).toMatchObject({ wakeWord: true, wakeSensitivity: 0.5 });
    const s = mergeSettings(DEFAULT_SETTINGS, { wakeWord: false, wakeSensitivity: -2 });
    expect(s.wakeWord).toBe(false);
    expect(s.wakeSensitivity).toBe(0);
  });
});
