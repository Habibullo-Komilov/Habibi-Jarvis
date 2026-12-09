// Teil A: Programme per Sprache öffnen
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findApps, parseOpenApp, pickChoice, type AppEntry } from '../src/shared/apps';
import { AppLauncher, findWebLink, scanStartMenu } from '../src/main/apps';

// So heißen die Verknüpfungen im Startmenü des Inhabers (Stand 25.11.)
const APPS: AppEntry[] = [
  'Word',
  'Excel',
  'PowerPoint',
  'Outlook (classic)',
  'OneNote',
  'Google Chrome',
  'Microsoft Edge',
  'Opera-Browser',
  'Telegram Desktop',
  'Discord',
  'Notion',
  'DeepL',
  'Canva',
  'Visual Studio Code',
  'Visual Studio 2026',
  'Sticky Notes (new)',
  'Photos (Preview)',
  'Rechner',
  'Editor',
  'Explorer',
  'Windows-Einstellungen'
].map((name) => ({ name, target: `C:\\Start\\${name}.lnk` }));
const names = (q: string) => findApps(q, APPS).map((a) => a.name);

describe('Befehl erkennen', () => {
  it.each([
    ['Jarvis, öffne Word', 'Word'],
    ['öffne bitte die App Telegram', 'Telegram'],
    ['Starte Excel.', 'Excel'],
    ['mach Chrome auf', 'Chrome'],
    ['Kannst du mal Notion öffnen?', 'Notion'],
    ['Hey Jarvis, öffne das Programm Visual Studio Code', 'Visual Studio Code'],
    ['öffne Word und schreib einen Brief', 'Word'],
    ['öffne die Windows Einstellungen', 'Windows-Einstellungen']
  ])('%s → %s', (input, want) => expect(parseOpenApp(input)).toBe(want));
  it.each(['Öffne die Datei Rechnung', 'öffne die Kamera', 'öffne die Einkaufsliste', 'Wie wird das Wetter?', 'öffne die Einstellungen', 'Starte'])(
    'kein Programm-Befehl: %s',
    (input) => expect(parseOpenApp(input)).toBeNull()
  );
});

describe('Programm finden', () => {
  it('genaue und ungefähre Namen', () => {
    expect(names('Word')).toEqual(['Word']);
    expect(names('Telegram')).toEqual(['Telegram Desktop']);
    expect(names('Chrome')).toEqual(['Google Chrome']);
    expect(names('Edge')).toEqual(['Microsoft Edge']);
    expect(names('Outlook')).toEqual(['Outlook (classic)']);
    expect(names('Exel')).toEqual(['Excel']); // Spracherkennung verschreibt sich
    expect(names('Taschenrechner')).toEqual(['Rechner']);
    expect(names('Notizen')).toEqual(['Sticky Notes (new)']);
  });
  it('mehrdeutig → mehrere zur Auswahl', () => {
    expect(names('Visual Studio')).toEqual(['Visual Studio Code', 'Visual Studio 2026']);
    expect(names('Browser')).toEqual(['Google Chrome', 'Microsoft Edge', 'Opera-Browser']);
  });
  it('unbekannt → nichts', () => expect(names('Photoshop')).toEqual([]));
  it('Rückfrage beantworten', () => {
    const opts = findApps('Visual Studio', APPS);
    expect(pickChoice('das zweite', opts)?.name).toBe('Visual Studio 2026');
    expect(pickChoice('Code', opts)?.name).toBe('Visual Studio Code');
    expect(pickChoice('keine Ahnung', opts)).toBeNull();
    expect(pickChoice('das erste ist falsch, egal', opts)).toBeNull(); // Fehler aus dem Test in der echten App
    expect(pickChoice('nein, nicht das zweite', opts)).toBeNull();
  });
});

describe('Öffnen', () => {
  const make = (fail = false) => {
    const opened: string[] = [];
    let t = 0;
    const l = new AppLauncher({
      dirs: [],
      openPath: async (p) => {
        opened.push(p);
        return fail ? 'Datei nicht gefunden' : '';
      },
      openExternal: async (u) => void opened.push(u),
      log: () => {},
      clock: () => t
    });
    (l as any).cache = { at: 0, apps: APPS };
    return { l, opened, tick: (ms: number) => (t += ms) };
  };
  it('öffnet und meldet nur bei Erfolg „Ich öffne …“', async () => {
    const { l, opened } = make();
    expect(await l.handle('Jarvis, öffne Word')).toBe('Ich öffne Word.');
    expect(opened).toEqual(['C:\\Start\\Word.lnk']);
    expect(await l.handle('Wie spät ist es?')).toBeNull();
  });
  it('Fehler wird ehrlich gemeldet', async () => {
    const { l } = make(true);
    expect(await l.handle('öffne Excel')).toBe('Excel konnte nicht gestartet werden: Datei nicht gefunden');
  });
  it('fragt nach und öffnet die Auswahl', async () => {
    const { l, opened } = make();
    expect(await l.handle('starte Visual Studio')).toBe('Welches meinst du? 1. Visual Studio Code · 2. Visual Studio 2026');
    expect(await l.handle('das erste')).toBe('Ich öffne Visual Studio Code.');
    expect(opened).toEqual(['C:\\Start\\Visual Studio Code.lnk']);
  });
  it('„abbrechen“ öffnet nichts', async () => {
    const { l, opened } = make();
    await l.handle('starte Visual Studio');
    expect(await l.handle('nein, abbrechen')).toBe('Okay, ich öffne nichts.');
    expect(await l.handle('das erste')).toBeNull();
    expect(opened).toEqual([]);
  });
  it('Rückfrage verfällt nach 60 s', async () => {
    const { l, tick } = make();
    await l.handle('starte Visual Studio');
    tick(61_000);
    expect(await l.handle('das erste')).toBeNull();
  });
  it('unbekanntes Programm', async () => {
    const { l } = make();
    expect(await l.handle('öffne Photoshop')).toBe('Ich habe kein Programm „Photoshop“ in deinem Startmenü gefunden.');
  });
});

describe('Startmenü lesen', () => {
  it('findet Verknüpfungen, überspringt Deinstallieren und Autostart', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-apps-'));
    fs.mkdirSync(path.join(root, 'Zoom'));
    fs.mkdirSync(path.join(root, 'Startup'));
    for (const f of ['Word.lnk', 'Zoom/Zoom Workplace.lnk', 'Zoom/Uninstall Zoom.lnk', 'Startup/Ollama.lnk', 'desktop.ini']) fs.writeFileSync(path.join(root, f), '');
    expect(scanStartMenu([root]).map((a) => a.name).sort()).toEqual(['Word', 'Zoom Workplace']);
  });
});

describe('0.69 „Öffne YouTube“ → Web-Link statt „kein Programm“', () => {
  const links = [
    { name: 'YouTube', url: 'https://www.youtube.com' },
    { name: 'Google Maps', url: 'https://www.google.com/maps' },
    { name: 'Böse', url: 'javascript:alert(1)' }
  ];
  it('findet Web-Links nach Namen', () => {
    expect(findWebLink('youtube', links)?.url).toBe('https://www.youtube.com');
    expect(findWebLink('You Tube', links)?.url).toBe('https://www.youtube.com');
    expect(findWebLink('die Seite YouTube', links)?.url).toBe('https://www.youtube.com');
    expect(findWebLink('google-maps', links)?.url).toBe('https://www.google.com/maps');
    expect(findWebLink('Böse', links)).toBeNull();
    expect(findWebLink('Excel', links)).toBeNull();
  });
  it('öffnet die Webseite nur, wenn kein Programm passt', async () => {
    const opened: string[] = [];
    const mk = (dirs: string[]) =>
      new AppLauncher({ dirs, openPath: async (p) => (opened.push(p), ''), openExternal: async (u) => void opened.push(u), webLinks: () => links, log: () => {} });
    const r = await mk([]).handleDetailed('Öffne YouTube');
    expect(r).toMatchObject({ kind: 'opened', text: 'Ich öffne YouTube im Browser.' });
    expect(opened).toEqual(['https://www.youtube.com']);
    const r2 = await mk([]).handleDetailed('Öffne Fantasieprogramm');
    expect(r2?.kind).toBe('notfound');
    // installiertes Programm hat Vorrang
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-yt-'));
    fs.writeFileSync(path.join(root, 'YouTube.lnk'), '');
    opened.length = 0;
    const r3 = await mk([root]).handleDetailed('Öffne YouTube');
    expect(r3?.text).toBe('Ich öffne YouTube.');
    expect(opened[0]).toMatch(/YouTube\.lnk$/);
    fs.rmSync(root, { recursive: true, force: true });
  });
});
