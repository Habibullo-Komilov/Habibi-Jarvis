// Ansicht 1 „Jarvis-Desktop“: feste Listen, Sprachbefehle, sichere Adressen, Freigabe-Aktionen
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WEB_LINKS,
  GUARDED_ACTIONS,
  formatBytes,
  isDesktopFolder,
  isGuardedAction,
  isSafeWebUrl,
  parseFolderCommand,
  parseViewCommand,
  statusSentence
} from '../src/shared/desktopConfig';

describe('Ordner und Ansicht per Stimme', () => {
  it('Ordner', () => {
    expect(parseFolderCommand('Jarvis, öffne Downloads')).toBe('downloads');
    expect(parseFolderCommand('öffne meine Bilder')).toBe('pictures');
    expect(parseFolderCommand('Zeig mir den Ordner Musik')).toBe('music');
    expect(parseFolderCommand('Videos öffnen')).toBe('videos');
    expect(parseFolderCommand('öffne Word')).toBeNull();
    expect(parseFolderCommand('Was sind Downloads?')).toBeNull();
  });
  it('Ansicht wechseln', () => {
    expect(parseViewCommand('Jarvis, Desktop')).toBe('desktop');
    expect(parseViewCommand('Desktop-Ansicht')).toBe('desktop');
    expect(parseViewCommand('normale Ansicht')).toBe('hud');
    expect(parseViewCommand('Desktop aus')).toBe('hud');
    expect(parseViewCommand('Wie räume ich meinen Desktop auf?')).toBeNull();
  });
  it('nur feste Ordner', () => {
    expect(isDesktopFolder('downloads')).toBe(true);
    expect(isDesktopFolder('C:\\Windows')).toBe(false);
  });
});

describe('Sicherheit', () => {
  it('nur https-Adressen ohne Zugangsdaten', () => {
    for (const l of DEFAULT_WEB_LINKS) expect(isSafeWebUrl(l.url), l.url).toBe(true);
    for (const bad of ['http://example.com', 'file:///C:/x', 'javascript:alert(1)', 'https://nutzer:pw@example.com', 'https://localhost']) expect(isSafeWebUrl(bad), bad).toBe(false);
  });
  it('Papierkorb leeren und Ein/Aus sind Freigabe-Aktionen', () => {
    expect(GUARDED_ACTIONS).toEqual(['emptyBin', 'lock', 'logoff', 'restart', 'shutdown']);
    expect(isGuardedAction('shutdown')).toBe(true);
    expect(isGuardedAction('format-c')).toBe(false);
  });
});

describe('Anzeige', () => {
  it('Größen', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1,5 KB');
    expect(formatBytes(3 * 1024 ** 3)).toBe('3,0 GB');
  });
  it('Statuszeile: kurz, zum Vorlesen geeignet', () => {
    const ok = statusSentence({ cpu: 0.2, ramUsed: 8, ramTotal: 16, diskFree: 40 * 1024 ** 3, battery: { level: 0.9, charging: false } });
    expect(ok).toBe('Akku 90 Prozent, alles läuft stabil.');
    const warn = statusSentence({ cpu: 0.95, ramUsed: 15.5, ramTotal: 16, diskFree: 10 * 1024 ** 3, battery: null });
    expect(warn).toMatch(/Prozessor/);
    expect(warn).toMatch(/Platz/);
    expect(warn).not.toMatch(/[%*#\[\]]/);
  });
});
