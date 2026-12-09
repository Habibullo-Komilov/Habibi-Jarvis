import { describe, expect, it } from 'vitest';
import { checkRange, ffmpegArgs, fmtTime, outputPath, parseDuration, parseTime, parseVideoCommand, progressPct } from '../src/shared/videoEdit';

describe('0.67 Video – Zeiten', () => {
  it('versteht übliche Schreibweisen', () => {
    expect(parseTime('90')).toBe(90);
    expect(parseTime('12,5')).toBe(12.5);
    expect(parseTime('1:30')).toBe(90);
    expect(parseTime('1.30')).toBe(90);
    expect(parseTime('01:02:03')).toBe(3723);
    expect(parseTime('1 min 30')).toBe(90);
    expect(parseTime('2 minuten')).toBe(120);
    expect(parseTime('45 sek')).toBe(45);
    expect(parseTime('1:75')).toBeNull();
    expect(parseTime('abc')).toBeNull();
    expect(parseTime('')).toBeNull();
    expect(fmtTime(75.4)).toBe('1:15');
    expect(fmtTime(3723)).toBe('1:02:03');
  });
  it('prüft den Bereich', () => {
    expect(checkRange({ start: 10, end: 45 }, 60)).toBeNull();
    expect(checkRange({ start: 45, end: 10 }, 60)).toMatch(/nach dem Start/);
    expect(checkRange({ start: 70, end: 80 }, 60)).toMatch(/hinter dem Videoende/);
  });
});

describe('0.67 Video – Dateien und ffmpeg', () => {
  it('überschreibt nie: neuer Name daneben, hochzählen', () => {
    const have = new Set(['C:\\V\\Urlaub-gekuerzt.mp4']);
    expect(outputPath('C:\\V\\Urlaub.mov', 'trim', (p) => have.has(p))).toBe('C:\\V\\Urlaub-gekuerzt-2.mp4');
    expect(outputPath('C:\\V\\Urlaub.mov', 'mp3', () => false)).toBe('C:\\V\\Urlaub-ton.mp3');  });
  it('Argumente als Liste mit -n (nie überschreiben), Original nur als Eingabe', () => {
    for (const op of ['trim', 'small', 'mp3', 'vertical', 'mute'] as const) {
      const a = ffmpegArgs(op, 'C:\\V\\a b & c.mp4', 'C:\\V\\out.mp4', { start: 5, end: 15 });
      expect(a).toContain('-n');
      expect(a).not.toContain('-y');
      expect(a[a.indexOf('-i') + 1]).toBe('C:\\V\\a b & c.mp4');
      expect(a[a.length - 1]).toBe('C:\\V\\out.mp4');
    }
    const t = ffmpegArgs('trim', 'in.mp4', 'out.mp4', { start: 10, end: 45 });
    expect(t.slice(t.indexOf('-ss'), t.indexOf('-ss') + 2)).toEqual(['-ss', '10']);
    expect(t[t.indexOf('-t') + 1]).toBe('35');
    expect(() => ffmpegArgs('trim', 'in.mp4', 'out.mp4')).toThrow();
  });
  it('liest Länge und Fortschritt', () => {
    expect(parseDuration('  Duration: 00:01:23.45, start: 0')).toBeCloseTo(83.45);
    expect(progressPct('frame=1 fps=0 time=00:00:41.70 bitrate=1', 83.4)).toBe(50);
    expect(progressPct('nix', 10)).toBeNull();
  });
});

describe('0.67 Video – Sprachbefehle', () => {
  it('erkennt Bearbeiten', () => {
    expect(parseVideoCommand('Video bearbeiten')).toEqual({ op: null });
    expect(parseVideoCommand('Jarvis, schneide das Video von 0:10 bis 0:45.')).toEqual({ op: 'trim', range: { start: 10, end: 45 } });
    expect(parseVideoCommand('Kürze das Video von 1 min bis 2 min')).toEqual({ op: 'trim', range: { start: 60, end: 120 } });
    expect(parseVideoCommand('Video schneiden')).toEqual({ op: 'trim' });
    expect(parseVideoCommand('Mach das Video kleiner für WhatsApp')).toEqual({ op: 'small' });
    expect(parseVideoCommand('Ton aus dem Video als MP3')).toEqual({ op: 'mp3' });
    expect(parseVideoCommand('Video hochkant für TikTok')).toEqual({ op: 'vertical' });
    expect(parseVideoCommand('Video ohne Ton')).toEqual({ op: 'mute' });
  });
  it('lässt andere Befehle in Ruhe', () => {
    expect(parseVideoCommand('Übertrag meine Videos auf die Speicherkarte')).toBeNull();
    expect(parseVideoCommand('Lösch das Video')).toBeNull();
    expect(parseVideoCommand('Schick das Video an Mama')).toBeNull();
    expect(parseVideoCommand('Lade das Video auf YouTube hoch')).toBeNull();
    expect(parseVideoCommand('Wie spät ist es')).toBeNull();
  });
});
