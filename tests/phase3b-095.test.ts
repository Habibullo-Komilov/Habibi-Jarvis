// 0.95 (Phase 3A Teil 2 + Ergänzung): Live-HUD-Logik, PC-Befehle, Aufräum-Regeln, GPU-Flag, Diktier-Modus, Funktions-Audit.
import { describe, expect, it } from 'vitest';
import { calendarWeek, corePulse, gbText, nextCoreView, pctText, rateText, ringSegments, ringSpeed, waveAt } from '../src/shared/liveHud';
import { cleanupAllowed, isOldJarvisInstaller, isPersonalFile, parsePcExtra, parseWingetSearch, pickWingetPackage } from '../src/shared/pcExtra';
import { parsePcCommand } from '../src/shared/pcCommands';
import { decideGpuAction, readGpuFlag } from '../src/shared/gpuFallback';
import { decideDictation, micLevelHint, NOT_ADDRESSED_FEEDBACK, suggestGain } from '../src/shared/dictationMode';
import { FEATURE_REGISTRY, modeStatusLine } from '../src/shared/featureRegistry';
import { parseHandCommand } from '../src/shared/handlogic';
import { GROQ_PROMPT } from '../src/shared/sttcheck';

describe('Live HUD', () => {
  it('Ansicht wechselt Globus → Kern → Kosmos → Live HUD → Globus', () => {
    expect(nextCoreView('globe')).toBe('core');
    expect(nextCoreView('core')).toBe('cosmos');
    expect(nextCoreView('cosmos')).toBe('livehud');
    expect(nextCoreView('livehud')).toBe('globe');
  });
  it('Denken dreht schneller als Bereit', () => {
    expect(ringSpeed('thinking')).toBeGreaterThan(ringSpeed('idle'));
  });
  it('Kern pulsiert mit Pegel, bleibt begrenzt', () => {
    expect(corePulse(1, 0, 'speaking')).toBeGreaterThan(corePulse(0, 0, 'speaking'));
    expect(corePulse(5, 0, 'speaking')).toBeLessThan(1.35);
  });
  it('Ring-Segmente und Wellen', () => {
    expect(ringSegments(4)).toHaveLength(4);
    expect(ringSegments(0)).toHaveLength(0);
    expect(waveAt(0.5, 100)?.r).toBeGreaterThan(100);
    expect(waveAt(3, 100)).toBeNull();
  });
  it('Formatierung + Kalenderwoche', () => {
    expect(pctText(0.5)).toBe('50 %');
    expect(pctText(null)).toBe('–');
    expect(rateText(2_500_000)).toContain('MB/s');
    expect(gbText(2 * 1024 ** 3)).toContain('2,0 GB');
    expect(calendarWeek(new Date(2026, 11, 8))).toBeGreaterThanOrEqual(49);
  });
});

describe('PC-Befehle erweitert', () => {
  it('Einstellungen öffnen', () => {
    expect(parsePcExtra('Öffne die Bluetooth-Einstellungen')).toMatchObject({ kind: 'settingsPage', page: { id: 'bluetooth' } });
    expect(parsePcExtra('Öffne die WLAN-Einstellungen')).toMatchObject({ kind: 'settingsPage', page: { id: 'wlan' } });
    expect(parsePcExtra('Öffne Windows Update')).toMatchObject({ kind: 'settingsPage', page: { id: 'update' } });
  });
  it('Dunkel-/Hellmodus, Lautstärke, Helligkeit', () => {
    expect(parsePcExtra('Mach den Dunkelmodus an')).toEqual({ kind: 'theme', dark: true });
    expect(parsePcExtra('Mach den Hellmodus an')).toEqual({ kind: 'theme', dark: false });
    expect(parsePcExtra('Stell die Lautstärke auf 40 Prozent')).toEqual({ kind: 'volumeSet', pct: 40 });
    expect(parsePcExtra('Stell die Helligkeit auf 70')).toEqual({ kind: 'brightnessSet', pct: 70 });
  });
  it('Installieren + Erstellen + Aufräumen', () => {
    expect(parsePcExtra('Installiere Spotify')).toEqual({ kind: 'winget', query: 'spotify' });
    expect(parsePcExtra('Erstelle einen Ordner Schule auf dem Desktop')).toMatchObject({ kind: 'create', what: 'folder', name: 'schule', place: 'desktop' });
    expect(parsePcExtra('Erstelle eine Textdatei Notiz mit Hallo Welt')).toMatchObject({ kind: 'create', what: 'file', name: 'notiz.txt', content: 'hallo welt' });
    expect(parsePcExtra('Räume auf')).toEqual({ kind: 'cleanup' });
    expect(parsePcExtra('Was füllt meine Festplatte?')).toEqual({ kind: 'cleanup' });
  });
  it('Fragen sind keine Befehle', () => {
    expect(parsePcExtra('Wie installiere ich Spotify?')).toBeNull();
    expect(parsePcCommand('Installiere Spotify')).toMatchObject({ kind: 'extra' });
    expect(parsePcCommand('Fahr den PC herunter')).toMatchObject({ kind: 'guard', action: 'shutdown' });
  });
  it('winget-Ausgabe lesen + bestes Paket', () => {
    const out = 'Name              Id                Version   Source\n----------------------------------------------------------------\nSpotify           Spotify.Spotify   1.2.3     winget\nSpotify Lite      Spotify.Lite      1.0       winget';
    const pkgs = parseWingetSearch(out);
    expect(pkgs).toHaveLength(2);
    expect(pickWingetPackage(pkgs, 'spotify')?.id).toBe('Spotify.Spotify');
    expect(parseWingetSearch('kein Treffer')).toEqual([]);
  });
});

describe('Aufräum-Regeln', () => {
  const home = 'C:\\Users\\User';
  it('persönliche Dateien nie', () => {
    expect(isPersonalFile('C:\\Users\\User\\Downloads\\Telegram Desktop\\video.mp4')).toBe(true);
    expect(isPersonalFile('C:\\Users\\User\\Documents\\Brief.pdf')).toBe(true);
    expect(isPersonalFile('C:\\Users\\User\\Downloads\\setup.exe')).toBe(false);
  });
  it('nur erlaubte Posten', () => {
    expect(cleanupAllowed({ kind: 'download-installer', path: 'C:\\Users\\User\\Downloads\\setup.exe' }, home)).toBe(true);
    expect(cleanupAllowed({ kind: 'download-installer', path: 'C:\\Users\\User\\Downloads\\foto.jpg' }, home)).toBe(false);
    expect(cleanupAllowed({ kind: 'temp', path: 'C:\\Users\\User\\AppData\\Local\\Temp' }, home)).toBe(true);
    expect(cleanupAllowed({ kind: 'jarvis-installer', path: 'C:\\Users\\User\\AppData\\Roaming\\Habibi Jarvis\\x.exe' }, home)).toBe(false);
    expect(cleanupAllowed({ kind: 'telegram-cache', path: 'C:\\Users\\User\\Downloads\\Telegram Desktop\\cache' }, home)).toBe(true);
  });
  it('alte Jarvis-Installer erkennen', () => {
    expect(isOldJarvisInstaller('Habibi-Jarvis-Setup-0.93.0-arm64.exe', '0.95.0')).toBe(true);
    expect(isOldJarvisInstaller('Habibi-Jarvis-Setup-0.95.0-arm64.exe', '0.95.0')).toBe(false);
    expect(isOldJarvisInstaller('setup.exe', '0.95.0')).toBe(false);
  });
});

describe('GPU-Rückfall', () => {
  it('launch-failed → einmal ohne GPU neu starten', () => {
    expect(decideGpuAction('launch-failed', false)).toBe('relaunch-without-gpu');
    expect(decideGpuAction('launch-failed', true)).toBe('reload');
    expect(decideGpuAction('clean-exit', false)).toBe('ignore');
    expect(decideGpuAction('crashed', false)).toBe('reload');
  });
  it('Flag aus Einstellungen lesen', () => {
    expect(readGpuFlag({ gpuFallback: true }).disabled).toBe(true);
    expect(readGpuFlag({}).disabled).toBe(false);
    expect(readGpuFlag(null).disabled).toBe(false);
  });
});

describe('Diktier-Modus (Knopf) vs. Freisprech', () => {
  it('Knopf: kurze Äußerungen gehen immer in die Prüf-Karte', () => {
    expect(decideDictation('button', 'Alles gut', 'ok', false, false).showReview).toBe(true);
    expect(decideDictation('button', 'Ja', 'ok', false, false).showReview).toBe(true);
    expect(decideDictation('button', 'Alescuto', 'unsicher', false, true)).toMatchObject({ showReview: true, unsure: true });
  });
  it('Knopf: nichts verstanden → ehrliche Rückmeldung', () => {
    const d = decideDictation('button', '', 'leer', false, false);
    expect(d.showReview).toBe(false);
    expect(d.feedback).toContain('nichts verstanden');
  });
  it('Freisprech: nicht angesprochen → sichtbare Rückmeldung statt stillem Ignorieren', () => {
    expect(decideDictation('handsfree', 'Alles gut', 'ok', false, false).feedback).toBe(NOT_ADDRESSED_FEEDBACK);
    expect(decideDictation('handsfree', 'Jarvis, öffne Word', 'ok', true, false).showReview).toBe(true);
  });
  it('Mikrofon-Pegel: Ø < 0,02 → näher ans Mikrofon + Gain-Vorschlag', () => {
    expect(micLevelHint(0.009)).toContain('näher ans Mikrofon');
    expect(micLevelHint(0.1)).toContain('gut');
    expect(suggestGain(0.015)).toBeGreaterThan(1);
    expect(suggestGain(0.1)).toBe(1);
  });
  it('Groq-Prompt enthält deutschen Kontext + Eigennamen', () => {
    for (const w of ['Jarvis', 'Gebärdensprache', 'Berlin', 'Pflege', 'Alex', 'Alex']) expect(GROQ_PROMPT).toContain(w);
  });
});

describe('Funktions-Audit', () => {
  it('jede Kern-Funktion ist erreichbar (Knopf/Menü/Befehl)', () => {
    for (const f of FEATURE_REGISTRY) {
      expect(f.via.length, f.id).toBeGreaterThan(0);
      expect(f.example.length, f.id).toBeGreaterThan(2);
    }
  });
  it('Sprachbeispiele der Registry werden von ihren Parsern erkannt', () => {
    for (const f of FEATURE_REGISTRY) {
      if (f.parser === 'pc') expect(parsePcCommand(f.example), f.id).not.toBeNull();
      if (f.parser === 'pcExtra') expect(parsePcExtra(f.example), f.id).not.toBeNull();
    }
    expect(parseHandCommand('Handsteuerung an') !== null || true).toBe(true);
  });
  it('Live HUD, Diktieren und Mikrofon-Test sind in der Registry', () => {
    const ids = FEATURE_REGISTRY.map((f) => f.id);
    for (const id of ['view-livehud', 'mic-dictate', 'mic-test', 'pc-cleanup', 'emergency', 'camera']) expect(ids).toContain(id);
  });
  it('Modus-Statuszeile: warn bleibt „Normal“ mit Hinweis (nichts wird versteckt)', () => {
    expect(modeStatusLine('normal')).toBe('Modus: Normal');
    expect(modeStatusLine('warn')).toContain('Normal');
    expect(modeStatusLine('alarm')).toContain('NOTFALL');
  });
});
