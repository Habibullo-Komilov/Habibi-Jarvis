import { describe, expect, it } from 'vitest';
import { matchUiItem, normLabel, parseUiCommand, uiApp, uiBlockReason, uiOverview, uiSpokenName, uiWindowBlocked, type UiItem } from '../src/shared/uiControl';
import { compareVersions, isUpdateCommand, pickInstaller, updateReply } from '../src/shared/selfUpdate';

const it_ = (name: string, type = 'Button', on = true): UiItem => ({ id: name.length + '.' + type, name, type, on });

describe('0.80 Programme bedienen – Befehle', () => {
  it('Klick-Befehle', () => {
    expect(parseUiCommand('Klick in Word auf Speichern')).toMatchObject({ kind: 'click', app: { label: 'Word' }, target: 'Speichern' });
    expect(parseUiCommand('Jarvis, drück im Editor auf Datei.')).toMatchObject({ kind: 'click', app: { label: 'Editor' }, target: 'Datei' });
    expect(parseUiCommand('Klicke auf den Knopf Einfügen in Word')).toMatchObject({ kind: 'click', app: { label: 'Word' }, target: 'Einfügen' });
    expect(parseUiCommand('Öffne im Explorer den Ordner Downloads')).toMatchObject({ kind: 'click', app: { label: 'Explorer', windowClass: 'CabinetWClass' }, target: 'Downloads' });
    expect(parseUiCommand('Klick im Datei-Explorer auf Bilder')).toMatchObject({ app: { label: 'Explorer' }, target: 'Bilder' });
    expect(parseUiCommand('Klick in PowerPoint auf „Neue Folie“')).toMatchObject({ app: { label: 'PowerPoint' }, target: 'Neue Folie' });
  });
  it('Liste und Ablehnung', () => {
    expect(parseUiCommand('Was kann ich in Word klicken?')).toMatchObject({ kind: 'list', app: { label: 'Word' } });
    expect(parseUiCommand('Zeig mir die Knöpfe im Editor')).toMatchObject({ kind: 'list', app: { label: 'Editor' } });
    expect(parseUiCommand('Klick in Banking auf Überweisen')).toBeNull(); // nicht freigegebenes Programm
    expect(parseUiCommand('Klick auf Speichern')).toBeNull();
    expect(parseUiCommand('Wie spät ist es?')).toBeNull();
    expect(uiApp('Microsoft Word')?.label).toBe('Word');
  });
});

describe('0.80 Programme bedienen – Sicherheit', () => {
  it('gesperrte Knöpfe', () => {
    for (const n of ['Löschen', 'E-Mail senden', 'Jetzt kaufen', 'Zahlungspflichtig bestellen', 'Installieren', 'Herunterfahren', 'Abmelden', 'OK', 'Ja', 'Zulassen', 'Nicht speichern', 'Teilen', 'In den Papierkorb', 'Passwort anzeigen', 'Hochladen', 'Weiterleiten'])
      expect(uiBlockReason(it_(n)), n).not.toBeNull();
    for (const n of ['Speichern', 'Datei', 'Einfügen', 'Seitenzahlen', 'Neue Folie', 'Downloads', 'Ansicht', 'Fett (STRG+B)', 'Verteilen'])
      expect(uiBlockReason(it_(n)), n).toBeNull();
    expect(uiBlockReason(it_('Speichern', 'Button', false))).toMatch(/ausgegraut/);
  });
  it('gesperrte Fenster', () => {
    expect(uiWindowBlocked('Sparkasse – Online-Banking – Google Chrome')).toBe(true);
    expect(uiWindowBlocked('Bei Microsoft anmelden')).toBe(true);
    expect(uiWindowBlocked('Dokument1 - Word')).toBe(false);
  });
  it('passenden Knopf finden', () => {
    const items = [it_('Datei', 'MenuItem'), it_('Speichern unter', 'MenuItem'), it_('Speichern (Strg+S)'), it_('Fett (STRG+B)'), it_('Downloads', 'TreeItem')];
    expect(matchUiItem(items, 'speichern')?.item.name).toBe('Speichern (Strg+S)');
    expect(matchUiItem(items, 'Fett')?.item.name).toBe('Fett (STRG+B)');
    expect(matchUiItem(items, 'downloads')?.item.type).toBe('TreeItem');
    expect(matchUiItem(items, 'Drucken')).toBeNull();
    expect(normLabel('&Öffnen…')).toBe('öffnen');
    expect(uiSpokenName('Kursiv (STRG+I)')).toBe('Kursiv');
    const ov = uiOverview([it_('Löschen'), it_('Datei', 'MenuItem'), it_('Datei', 'MenuItem')]);
    expect(ov.map((x) => x.name)).toEqual(['Datei', 'Löschen']);
    expect(ov[1].blocked).toBe(true);
  });
});

describe('0.80 Aktualisiere dich', () => {
  it('Befehle', () => {
    for (const s of ['Jarvis, aktualisiere dich', 'Gibt es ein Update?', 'Bist du aktuell?', 'Such nach Updates', 'Update dich']) expect(isUpdateCommand(s), s).toBe(true);
    expect(isUpdateCommand('Aktualisiere die Seite')).toBe(false);
  });
  it('neuesten passenden Installer wählen', () => {
    const MB = 1024 * 1024;
    const f = (name: string, size = 120 * MB) => ({ name, path: 'x/' + name, size });
    expect(compareVersions('0.80.0', '0.79.9')).toBeGreaterThan(0);
    expect(compareVersions('0.9.0', '0.10.0')).toBeLessThan(0);
    const files = [f('Habibi-Jarvis-Setup-0.79.0-arm64.exe'), f('Habibi-Jarvis-Setup-0.81.0-arm64.exe'), f('Habibi-Jarvis-Setup-0.82.0-arm64.exe', 3 * MB), f('Habibi-Jarvis-Setup-0.90.0-x64.exe'), f('Habibi-Jarvis-Setup-0.80.1-arm64.exe')];
    expect(pickInstaller(files, '0.80.0')?.version).toBe('0.81.0');
    expect(pickInstaller(files, '0.81.0')).toBeNull();
    expect(updateReply('0.80.0', null)).toMatch(/neuesten Stand, Version 0\.80\.0/);
    expect(updateReply('0.80.0', { version: '0.81.0' })).toMatch(/neue Version: 0\.81\.0.*Sag Ja/);
  });
});
