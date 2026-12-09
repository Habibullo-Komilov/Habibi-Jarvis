import { describe, expect, it } from 'vitest';
import { bytesText, cardTarget, isOfferable, isOldDownload, isStorageCommand, kindOf } from '../src/shared/storage';

const home = 'C:\\Users\\User';
describe('0.50: Speicher-Assistent – Schutzregeln', () => {
  it('nur eigene Dateien, nie geschützte Bereiche', () => {
    expect(isOfferable('C:\\Users\\User\\Downloads\\film.mp4', home)).toBe(true);
    expect(isOfferable('C:\\Users\\User\\Videos\\urlaub.mov', home)).toBe(true);
    for (const p of [
      'C:\\Windows\\System32\\x.dll',
      'C:\\Program Files\\x.exe',
      'C:\\Users\\User\\AppData\\Roaming\\Habibi Jarvis\\secrets.json',
      'C:\\Users\\User\\source\\repos\\HABIBI JARVIS\\habibi-desktop\\release\\x.exe',
      'C:\\Users\\User\\.ollama\\models\\blobs\\sha256-1',
      'C:\\Users\\User\\OneDrive\\Dokumente\\a.pdf',
      'C:\\Users\\User\\Downloads\\x\\node_modules\\big.bin',
      'C:\\Users\\Andere\\Downloads\\a.zip',
      'C:\\Users\\User\\Desktop\\Word.lnk'
    ])
      expect(isOfferable(p, home), p).toBe(false);
  });
  it('Speicherkarte: Ziel nur im Ordner Jarvis-Archiv', () => {
    expect(cardTarget('C:\\Users\\User\\Videos\\a.mp4', home, 'E')).toBe('E:\\Jarvis-Archiv\\Videos\\a.mp4');
    expect(cardTarget('C:\\Users\\User\\Videos\\a.mp4', home, 'C')).toBeNull();
    expect(cardTarget('C:\\Temp\\a.mp4', home, 'E')).toBeNull();
  });
  it('Arten, Größe, alte Downloads', () => {
    expect(kindOf('Setup.EXE')).toBe('installer');
    expect(kindOf('clip.mkv')).toBe('video');
    expect(bytesText(1_430_000_000)).toBe('1,4 GB');
    expect(bytesText(250_000_000)).toBe('250 MB');
    const now = Date.now();
    expect(isOldDownload({ kind: 'installer', mtime: now - 20 * 86_400_000 }, now)).toBe(true);
    expect(isOldDownload({ kind: 'dokument', mtime: now - 20 * 86_400_000 }, now)).toBe(false);
    expect(isOldDownload({ kind: 'dokument', mtime: now - 100 * 86_400_000 }, now)).toBe(true);
  });
  it('Sprachbefehle', () => {
    for (const s of ['Jarvis, räum meinen Speicher auf', 'Was belegt meinen Speicher?', 'Mach Platz', 'Speicher voll', 'Zeig mir meinen Speicher']) expect(isStorageCommand(s), s).toBe(true);
    for (const s of ['Speicher die Notiz', 'Räum die Küche auf', 'Öffne Word']) expect(isStorageCommand(s), s).toBe(false);
  });
});
