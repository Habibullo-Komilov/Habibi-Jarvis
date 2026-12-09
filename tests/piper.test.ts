import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { beforeEach, describe, expect, it } from 'vitest';
import { PIPER_VOICES, PiperService, piperStatus, type PiperPaths } from '../src/main/piper';
import { looksEnglish, piperLangFor, detectLang, Speaker, type PiperBackend } from '../src/renderer/lib/tts';
import { mergeSettings } from '../src/main/store';
import { DEFAULT_SETTINGS } from '../src/shared/types';

const paths: PiperPaths = { root: 'X', python: 'X/py.exe', voices: 'X/voices', worker: 'X/w.py' };

/** Simulierter Python-Hilfsprozess: antwortet auf JSON-Zeilen wie das echte Skript. */
function fakeWorker(handler: (req: any) => any) {
  const proc: any = new EventEmitter();
  proc.stdin = new PassThrough();
  proc.stdout = new PassThrough();
  proc.stderr = new PassThrough();
  proc.kill = () => proc.emit('exit', 0);
  proc.requests = [] as any[];
  let buf = '';
  proc.stdin.on('data', (d: Buffer) => {
    buf += String(d);
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl);
      buf = buf.slice(nl + 1);
      const req = JSON.parse(line);
      proc.requests.push(req);
      const res = handler(req);
      if (res) setTimeout(() => proc.stdout.write(JSON.stringify({ id: req.id, ...res }) + '\n'), 1);
    }
  });
  setTimeout(() => proc.stdout.write('{"ready": true}\n'), 0);
  return proc;
}

describe('Piper-Dienst (Hauptprozess)', () => {
  it('meldet, ob Piper und die Stimmen installiert sind', () => {
    const all = piperStatus(paths, () => true);
    expect(all.available).toBe(true);
    expect(all.voices.map((v) => v.id)).toEqual(['de_DE-thorsten-high', 'en_GB-alan-medium']);
    const none = piperStatus(paths, () => false);
    expect(none.available).toBe(false);
    expect(none.reason).toMatch(/nicht installiert/);
  });

  it('startet den Hilfsprozess EINMAL und liefert WAV pro Satz (Thorsten / Alan)', async () => {
    let spawns = 0;
    let worker: any;
    const svc = new PiperService(paths, (cmd, args) => {
      spawns++;
      expect(cmd).toBe('X/py.exe');
      expect(args.slice(0, 2)).toEqual(['-I', '-u']); // isoliert, ungepuffert
      worker = fakeWorker((r) => ({ ok: true, wav: Buffer.from(`WAV:${r.voice}:${r.text}`).toString('base64') }));
      return worker;
    });
    (svc as any).ensureWorkerScript = () => undefined;
    const a = await svc.synth('Guten Abend.', 'de', 1.15);
    const b = await svc.synth('Good evening, sir.', 'en', 1.15);
    expect(String(a)).toBe('WAV:de_DE-thorsten-high:Guten Abend.');
    expect(String(b)).toBe('WAV:en_GB-alan-medium:Good evening, sir.');
    expect(spawns).toBe(1);
    expect(worker.requests[0]).toMatchObject({ voice: PIPER_VOICES.de, length_scale: 1.15 });
  });

  it('Stopp verwirft wartende Sätze sofort', async () => {
    const svc = new PiperService(paths, () => fakeWorker(() => null /* antwortet nie */));
    (svc as any).ensureWorkerScript = () => undefined;
    const p = svc.synth('Ein langer Satz.', 'de', 1);
    svc.cancelAll();
    await expect(p).rejects.toThrow('Abgebrochen.');
  });

  it('Absturz des Hilfsprozesses → Fehler, beim nächsten Satz Neustart', async () => {
    let spawns = 0;
    let first: any;
    const svc = new PiperService(paths, () => {
      spawns++;
      const w = fakeWorker((r) => (spawns === 1 ? null : { ok: true, wav: Buffer.from('ok').toString('base64') }));
      if (spawns === 1) first = w;
      return w;
    });
    (svc as any).ensureWorkerScript = () => undefined;
    const p = svc.synth('Satz.', 'de', 1);
    first.emit('exit', 1);
    await expect(p).rejects.toThrow(/beendet/);
    expect(String(await svc.synth('Satz.', 'de', 1))).toBe('ok');
    expect(spawns).toBe(2);
  });

  it('Fehlermeldung des Skripts wird weitergegeben', async () => {
    const svc = new PiperService(paths, () => fakeWorker(() => ({ ok: false, error: 'voice not found' })));
    (svc as any).ensureWorkerScript = () => undefined;
    await expect(svc.synth('x', 'en', 1)).rejects.toThrow('Piper: voice not found');
  });
});

describe('Sprache → Stimme', () => {
  it('erkennt englische Sätze für die britische Stimme', () => {
    expect(looksEnglish('Good evening, sir. All systems are online.')).toBe(true);
    expect(looksEnglish('Guten Abend, alle Systeme sind bereit.')).toBe(false);
    expect(looksEnglish('Das ist ein Test mit dem Wort the.')).toBe(false);
    expect(detectLang('I have checked the weather for you.', 'de-DE')).toBe('en-GB');
    expect(detectLang('Ich habe das Wetter geprüft.', 'de-DE')).toBe('de-DE');
  });
  it('Deutsch → Thorsten, Englisch → Alan, sonst Windows', () => {
    expect(piperLangFor('de-DE')).toBe('de');
    expect(piperLangFor('en-GB')).toBe('en');
    expect(piperLangFor('ru-RU')).toBeNull();
    expect(piperLangFor('fa-IR')).toBeNull();
    expect(piperLangFor('tg-TJ')).toBeNull();
  });
  it('Standard: Piper, ruhiges Tempo 1.15; ungültige Werte werden korrigiert', () => {
    expect(DEFAULT_SETTINGS.ttsEngine).toBe('piper');
    expect(DEFAULT_SETTINGS.piperLengthScale).toBe(1.15);
    const s = mergeSettings(DEFAULT_SETTINGS, { ttsEngine: 'quatsch' as any, piperLengthScale: 9 });
    expect(s.ttsEngine).toBe('piper');
    expect(s.piperLengthScale).toBe(1.6);
  });
});

// ---------- Speaker mit Piper (simulierte Audio-Ausgabe) ----------
class FakeUtterance {
  text: string;
  lang = '';
  voice: unknown = null;
  rate = 1;
  onend: null | (() => void) = null;
  onerror: null | (() => void) = null;
  constructor(t: string) {
    this.text = t;
  }
}
let webSpoken: FakeUtterance[] = [];
beforeEach(() => {
  webSpoken = [];
  (globalThis as any).SpeechSynthesisUtterance = FakeUtterance;
  (globalThis as any).speechSynthesis = {
    getVoices: () => [],
    speak: (u: FakeUtterance) => {
      webSpoken.push(u);
      setTimeout(() => u.onend?.(), 1);
    },
    cancel: () => undefined
  };
});

function fakePiper(opts: { fail?: (t: string) => boolean } = {}) {
  const log: string[] = [];
  const playing: { text: string; end: () => void; stopped: boolean }[] = [];
  let cancels = 0;
  const backend: PiperBackend = {
    async synth(text, lang) {
      log.push(`synth:${lang}:${text}`);
      if (opts.fail?.(text)) return null;
      return new TextEncoder().encode('RIFF' + '-'.repeat(60) + text).buffer as ArrayBuffer;
    },
    play(wav) {
      const text = new TextDecoder().decode(wav).slice(64);
      let end!: () => void;
      const done = new Promise<void>((r) => (end = r));
      const item = { text, end, stopped: false };
      playing.push(item);
      log.push(`play:${text}`);
      return {
        done,
        stop() {
          item.stopped = true;
          end();
        }
      };
    },
    cancel() {
      cancels++;
    }
  };
  return { backend, log, playing, cancels: () => cancels };
}
const tick = () => new Promise((r) => setTimeout(r, 5));
const opts = { lang: 'de-DE', voiceName: '', rate: 1, engine: 'piper' as const, piperLengthScale: 1.15 };

describe('Speaker – Piper Satz für Satz', () => {
  it('bestellt alle Sätze sofort, spielt sie aber streng nacheinander', async () => {
    const fp = fakePiper();
    const sp = new Speaker(() => undefined, fp.backend);
    sp.beginStream(opts);
    sp.enqueue('Guten Abend, Alex.');
    sp.enqueue('Good evening, sir. All systems are online.');
    await tick();
    expect(fp.log.filter((l) => l.startsWith('synth'))).toEqual([
      'synth:de:Guten Abend, Alex.',
      'synth:en:Good evening, sir. All systems are online.'
    ]);
    expect(fp.playing.map((p) => p.text)).toEqual(['Guten Abend, Alex.']); // zweiter wartet
    fp.playing[0].end();
    await tick();
    expect(fp.playing.map((p) => p.text)).toEqual(['Guten Abend, Alex.', 'Good evening, sir. All systems are online.']);
    sp.endStream();
    expect(sp.speaking).toBe(true);
    fp.playing[1].end();
    await tick();
    expect(sp.speaking).toBe(false);
  });

  it('Russisch/Persisch → Windows-Stimme an der richtigen Stelle der Reihenfolge', async () => {
    const fp = fakePiper();
    const sp = new Speaker(() => undefined, fp.backend);
    sp.beginStream(opts);
    sp.enqueue('Hallo zusammen, wie geht es euch?');
    sp.enqueue('Привет, как дела у тебя?');
    await tick();
    expect(webSpoken).toHaveLength(0); // erst nach dem deutschen Satz
    fp.playing[0].end();
    await tick();
    expect(webSpoken.map((u) => u.lang)).toEqual(['ru-RU']);
  });

  it('Piper fällt aus → Windows-Stimme spricht den Satz, Hinweis einmal', async () => {
    const fp = fakePiper({ fail: () => true });
    const sp = new Speaker(() => undefined, fp.backend);
    const reasons: string[] = [];
    sp.onFallback = (r) => reasons.push(r);
    sp.beginStream(opts);
    sp.enqueue('Dieser Satz kommt von Windows.');
    await tick();
    expect(webSpoken.map((u) => u.text)).toEqual(['Dieser Satz kommt von Windows.']);
    expect(reasons[0]).toMatch(/Windows-Stimme/);
  });

  it('Esc/Stopp: laufender Satz endet sofort, Rest verworfen, Hilfsprozess-Warteschlange geleert', async () => {
    const fp = fakePiper();
    const sp = new Speaker(() => undefined, fp.backend);
    sp.beginStream(opts);
    sp.enqueue('Erster Satz, der gerade läuft.');
    sp.enqueue('Zweiter Satz in der Warteschlange.');
    await tick();
    sp.stop();
    expect(fp.playing[0].stopped).toBe(true);
    expect(sp.speaking).toBe(false);
    expect(fp.cancels()).toBeGreaterThan(0);
    await tick();
    expect(fp.playing).toHaveLength(1); // zweiter Satz wird NICHT mehr gespielt
    sp.enqueue('Verspätetes Stück.');
    await tick();
    expect(fp.log.some((l) => l.includes('Verspätetes'))).toBe(false);
  });

  it('Windows-Modus bleibt unverändert (kein Piper)', async () => {
    const fp = fakePiper();
    const sp = new Speaker(() => undefined, fp.backend);
    sp.beginStream({ ...opts, engine: 'windows' });
    sp.enqueue('Nur Windows-Stimme bitte.');
    expect(webSpoken.map((u) => u.text)).toEqual(['Nur Windows-Stimme bitte.']);
    expect(fp.log).toHaveLength(0);
  });
});
