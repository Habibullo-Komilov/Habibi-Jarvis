// Sicheres Speichern (Windows: Umbenennen kann kurz blockiert sein) – 0.19.1
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { writeFileAtomic, writeJsonAtomic } from '../src/main/safeWrite';

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-sw-'));

describe('sicheres Speichern', () => {
  it('schreibt vollständig und hinterlässt keine Hilfsdatei', () => {
    const d = tmp();
    const f = path.join(d, 'sub', 'a.json');
    writeJsonAtomic(f, { x: 1 });
    writeJsonAtomic(f, { x: 2 });
    expect(JSON.parse(fs.readFileSync(f, 'utf8'))).toEqual({ x: 2 });
    expect(fs.readdirSync(path.dirname(f))).toEqual(['a.json']);
  });
  it('kurz blockiertes Umbenennen (EPERM) → neuer Versuch klappt', () => {
    const d = tmp();
    const f = path.join(d, 'b.json');
    const real = fs.renameSync;
    let fails = 2;
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation((a, b) => {
      if (fails-- > 0) throw Object.assign(new Error('busy'), { code: 'EPERM' });
      return real(a, b);
    });
    writeFileAtomic(f, 'hallo');
    spy.mockRestore();
    expect(fs.readFileSync(f, 'utf8')).toBe('hallo');
    expect(fs.readdirSync(d)).toEqual(['b.json']);
  });
  it('dauerhaft blockiert → direkt schreiben statt Absturz', () => {
    const d = tmp();
    const f = path.join(d, 'c.json');
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    });
    writeFileAtomic(f, 'trotzdem');
    spy.mockRestore();
    expect(fs.readFileSync(f, 'utf8')).toBe('trotzdem');
    expect(fs.readdirSync(d)).toEqual(['c.json']);
  });
  it('andere Fehler werden gemeldet', () => {
    const d = tmp();
    const spy = vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw Object.assign(new Error('weg'), { code: 'ENOENT' });
    });
    expect(() => writeFileAtomic(path.join(d, 'd.json'), 'x')).toThrow('weg');
    spy.mockRestore();
    expect(fs.readdirSync(d)).toEqual([]);
  });
});
