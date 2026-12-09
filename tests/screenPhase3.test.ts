import { describe, expect, it } from 'vitest';
import { parseOpenSeenFile, parseScreenCommand, screenSeeDecision, screenTitleBlocked, SCREEN_BLOCKED_TEXT, SCREEN_OFF_TEXT } from '../src/shared/screenHelp';
import { applyKerstinDefault, NEW_DE_DEFAULT, OLD_DE_DEFAULT } from '../src/shared/voices';

describe('0.95: Bildschirm-Sehen – Sperrliste', () => {
  it('Bank/Passwort/Anmelden/PIN/TAN-Titel werden gesperrt', () => {
    for (const title of [
      'Online-Banking – Sparkasse Beispielstadt',
      'Anmelden – Google Konten',
      'Passwort ändern – Microsoft',
      'PayPal Checkout',
      'pushTAN – Bestätigung',
      'PIN eingeben',
      'Windows-Sicherheit',
      'Überweisung – Volksbank',
      'Login – Meine Bank'
    ])
      expect(screenTitleBlocked(title), title).toBe(true);
  });
  it('normale Fenster werden nicht gesperrt', () => {
    for (const title of ['Mietvertrag.pdf – Adobe Acrobat', 'Downloads – Explorer', 'Word – Bewerbung.docx', 'Habibi Jarvis', 'YouTube – Google Chrome', ''])
      expect(screenTitleBlocked(title), title).toBe(false);
  });
  it('Gate: Einstellung aus → ehrliche Verweigerung; Sperrliste → kein Screenshot', () => {
    expect(screenSeeDecision({ enabled: false, title: 'Word' })).toEqual({ ok: false, reason: SCREEN_OFF_TEXT });
    expect(screenSeeDecision({ enabled: true, title: 'Online-Banking' })).toEqual({ ok: false, reason: SCREEN_BLOCKED_TEXT });
    expect(screenSeeDecision({ enabled: true, title: 'Word – Brief.docx' }).ok).toBe(true);
    expect(SCREEN_BLOCKED_TEXT).toMatch(/kein Bildschirmfoto gemacht/);
    expect(SCREEN_OFF_TEXT).toMatch(/Einstellungen ausgeschaltet/);
  });
});

describe('0.95: „Öffne die Datei …, die du siehst“', () => {
  it('erkennt die Befehle und liefert den Suchbegriff', () => {
    expect(parseOpenSeenFile('Öffne die Datei Mietvertrag.pdf, die du siehst')).toEqual({ query: 'Mietvertrag.pdf' });
    expect(parseOpenSeenFile('Jarvis, öffne die Datei Rechnung 2026, die du siehst.')).toEqual({ query: 'Rechnung 2026' });
    expect(parseOpenSeenFile('Öffne die Datei, die du siehst: Bewerbung')).toEqual({ query: 'Bewerbung' });
    expect(parseOpenSeenFile('Öffne die Datei auf meinem Bildschirm Lebenslauf')).toEqual({ query: 'Lebenslauf' });
  });
  it('löst nicht falsch aus', () => {
    expect(parseOpenSeenFile('Öffne die Datei Mietvertrag')).toBeNull();
    expect(parseOpenSeenFile('Was siehst du auf meinem Bildschirm?')).toBeNull();
    expect(parseOpenSeenFile('Öffne die Datei, die du siehst')).toBeNull();
    expect(parseScreenCommand('Was siehst du auf meinem Bildschirm?')).not.toBeNull();
  });
});

describe('0.95: Kerstin als deutsche Standardstimme (Migration)', () => {
  it('alter Standard Thorsten → Kerstin, Thorsten bleibt Ersatz', () => {
    const r = applyKerstinDefault({ voicePerLang: { de: OLD_DE_DEFAULT, en: 'piper:en_GB-alan-medium' }, voiceDefault: OLD_DE_DEFAULT, voiceBackup: {} });
    expect(r.changed).toBe(true);
    expect(r.voicePerLang.de).toBe(NEW_DE_DEFAULT);
    expect(r.voicePerLang.en).toBe('piper:en_GB-alan-medium');
    expect(r.voiceDefault).toBe(NEW_DE_DEFAULT);
    expect(r.voiceBackup.de).toBe(OLD_DE_DEFAULT);
  });
  it('eigene Wahl wird nie überschrieben', () => {
    const r = applyKerstinDefault({ voicePerLang: { de: 'gemini:Charon' }, voiceDefault: 'gemini:Charon', voiceBackup: { de: OLD_DE_DEFAULT } });
    expect(r.voicePerLang.de).toBe('gemini:Charon');
    expect(r.voiceDefault).toBe('gemini:Charon');
    expect(r.voiceBackup.de).toBe(NEW_DE_DEFAULT); // nur der Ersatz wird gehoben
    const r2 = applyKerstinDefault({ voicePerLang: { de: 'piper:de_DE-ramona-low' }, voiceDefault: 'piper:de_DE-ramona-low', voiceBackup: {} });
    expect(r2.changed).toBe(false);
    expect(r2.voicePerLang.de).toBe('piper:de_DE-ramona-low');
  });
  it('idempotent: zweiter Lauf ändert nichts mehr', () => {
    const once = applyKerstinDefault({ voicePerLang: { de: OLD_DE_DEFAULT }, voiceDefault: OLD_DE_DEFAULT, voiceBackup: {} });
    const twice = applyKerstinDefault(once);
    expect(twice.changed).toBe(false);
    expect(twice.voicePerLang.de).toBe(NEW_DE_DEFAULT);
  });
});
