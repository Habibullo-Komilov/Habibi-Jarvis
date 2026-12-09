import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { gb, parseTransferCommand, planFits, skipFile, targetFolder } from '../src/shared/transfer';
import { copyFiles, scanFolder } from '../src/main/transfer';

describe('Übertragen: Befehle', () => {
  it('erkennt Ziel und Quelle', () => {
    expect(parseTransferCommand('Jarvis, übertrag meine Videos auf die Speicherkarte')).toEqual({ source: 'videos' });
    expect(parseTransferCommand('Kopier die Fotos auf den USB-Stick')).toEqual({ source: 'pictures' });
    expect(parseTransferCommand('Speicherkarte')).toEqual({ source: null });
    expect(parseTransferCommand('Dateien auf die Speicherkarte übertragen')).toEqual({ source: null });
    expect(parseTransferCommand('Verschieb meine Downloads auf die SD-Karte')).toEqual({ source: 'downloads' });
  });
  it('nie formatieren/löschen per Sprache, andere Sätze ignorieren', () => {
    expect(parseTransferCommand('Formatier die Speicherkarte')).toBeNull();
    expect(parseTransferCommand('Lösch alles auf dem USB-Stick')).toBeNull();
    expect(parseTransferCommand('Wie viel kostet eine Speicherkarte?')).toBeNull();
    expect(parseTransferCommand('Übertrag meine Videos auf YouTube')).toBeNull();
  });
  it('Platz, Zielordner, Systemdateien', () => {
    expect(planFits(1 * 1024 ** 3, 8 * 1024 ** 3)).toBe(true);
    expect(planFits(7.9 * 1024 ** 3, 8 * 1024 ** 3)).toBe(false); // Reserve
    expect(targetFolder('E:\\', 'Videos', new Date(2026, 11, 5))).toBe('E:\\Jarvis-Sicherung\\Videos 05.12.2026');
    expect(targetFolder('E:\\', 'Bilder/Fotos'.replace('/', '-'), new Date(2026, 11, 5))).toBe('E:\\Jarvis-Sicherung\\Bilder-Fotos 05.12.2026');
    for (const n of ['desktop.ini', 'Thumbs.db', '~$brief.docx', 'film.crdownload']) expect(skipFile(n), n).toBe(true);
    expect(skipFile('Urlaub.mp4')).toBe(false);
    expect(gb(1.5 * 1024 ** 3)).toBe('1,5 GB');
    expect(gb(10)).toBe('1 MB');
  });
});

describe('Übertragen: echte Dateien', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-transfer-'));
  const src = path.join(base, 'quelle');
  const dst = path.join(base, 'karte', 'Jarvis-Sicherung', 'Test');
  fs.mkdirSync(path.join(src, 'Urlaub'), { recursive: true });
  fs.writeFileSync(path.join(src, 'a.mp4'), Buffer.alloc(5000, 1));
  fs.writeFileSync(path.join(src, 'Urlaub', 'b.jpg'), Buffer.alloc(3000, 2));
  fs.writeFileSync(path.join(src, 'desktop.ini'), 'x');

  it('liest ein (ohne Systemdateien), kopiert mit Unterordnern und prüft', async () => {
    const s = scanFolder(src);
    expect(s.files.map((f) => f.rel).sort()).toEqual(['Urlaub' + path.sep + 'b.jpg', 'a.mp4'].sort());
    expect(s.bytes).toBe(8000);
    const prog: number[] = [];
    const r = await copyFiles(s.files, dst, (d) => prog.push(d), () => false);
    expect(r.copied).toBe(2);
    expect(r.failed).toEqual([]);
    expect(r.verified).toHaveLength(2);
    expect(fs.statSync(path.join(dst, 'Urlaub', 'b.jpg')).size).toBe(3000);
    expect(prog.at(-1)).toBe(2);
    // Originale bleiben!
    expect(fs.existsSync(path.join(src, 'a.mp4'))).toBe(true);
  });
  it('zweites Mal: nichts doppelt, gleiche Dateien zählen als gesichert', async () => {
    const r = await copyFiles(scanFolder(src).files, dst, () => undefined, () => false);
    expect(r.copied).toBe(0);
    expect(r.skipped).toBe(2);
    expect(r.verified).toHaveLength(2);
  });
  it('nie überschreiben: andere Datei mit gleichem Namen bleibt, Original gilt NICHT als gesichert', async () => {
    fs.writeFileSync(path.join(dst, 'a.mp4'), Buffer.alloc(10, 9));
    const r = await copyFiles(scanFolder(src).files, dst, () => undefined, () => false);
    expect(r.failed[0]).toMatch(/nicht überschrieben/);
    expect(r.verified).not.toContain(path.join(src, 'a.mp4'));
    expect(fs.statSync(path.join(dst, 'a.mp4')).size).toBe(10);
  });
  it('Abbrechen stoppt sofort', async () => {
    const r = await copyFiles(scanFolder(src).files, path.join(base, 'karte2'), () => undefined, () => true);
    expect(r.copied).toBe(0);
  });
});
