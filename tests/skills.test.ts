// F1a (0.33.0): Fähigkeiten-Register und Sicherheitsregeln des Inhabers
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSpec, displayText, gate, safeInfo, safeMessage, validateInput, type SkillSpec } from '../src/shared/skills';
import { ActionLog, SkillRegistry, type Skill } from '../src/main/skills';
import { AppLauncher } from '../src/main/apps';

const tmpLog = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-skills-')), 'aktionen.jsonl');
const spec = (o: Partial<SkillSpec> = {}): SkillSpec => ({ id: 'test_skill', titel: 'Test', beschreibung: 'x', stufe: 'gruen', offline: true, eingaben: { satz: { typ: 'text', max: 20, pflicht: true } }, beispiele: [], ...o });

describe('F1a: Sicherheits-Tor (Regeln des Inhabers)', () => {
  it('🟢 läuft ohne Rückfrage', () => {
    expect(gate('gruen', 'satzmuster', 'keine')).toEqual({ allowed: true });
  });
  it('🟡 nur mit Klick oder gesprochenem „Ja“', () => {
    expect(gate('gelb', 'ki', 'keine')).toMatchObject({ allowed: false, status: 'bestaetigung_noetig' });
    expect(gate('gelb', 'ki', 'stimme')).toEqual({ allowed: true });
    expect(gate('gelb', 'ki', 'klick')).toEqual({ allowed: true });
  });
  it('🔴 NIE allein durch ein gesprochenes „Ja“ – nur Klick', () => {
    expect(gate('rot', 'ki', 'stimme')).toMatchObject({ allowed: false, status: 'abgelehnt' });
    expect(gate('rot', 'ki', 'keine')).toMatchObject({ allowed: false });
    expect(gate('rot', 'ki', 'klick')).toEqual({ allowed: true });
  });
  it('Inhalte aus Mails/Webseiten/Dokumenten lösen nie selbst etwas aus (🟢 wird 🟡)', () => {
    expect(gate('gruen', 'fremd', 'keine')).toMatchObject({ allowed: false, status: 'bestaetigung_noetig' });
    expect(gate('rot', 'fremd', 'stimme')).toMatchObject({ allowed: false });
  });
});

describe('F1a: Fähigkeiten und Eingaben werden streng geprüft', () => {
  it('verbotene Arten können nicht registriert werden (Shell, PowerShell, Löschen, Installieren …)', () => {
    for (const id of ['powershell_ausfuehren', 'shell_befehl', 'datei_loeschen', 'programm_installieren', 'registry_aendern']) expect(checkSpec(spec({ id }))).toMatch(/nicht erlaubt/);
    expect(checkSpec(spec({ id: 'Böse Fähigkeit' }))).toMatch(/Ungültiger Name/);
    expect(checkSpec(spec())).toBeNull();
  });
  it('Eingaben: Pflicht, Typ, Länge, erlaubte Werte; unbekannte Felder fallen weg', () => {
    const s = spec({ eingaben: { satz: { typ: 'text', max: 5, pflicht: true }, modus: { typ: 'auswahl', werte: ['a', 'b'] }, n: { typ: 'zahl', min: 1, max: 3 } } });
    expect(validateInput(s, {})).toMatchObject({ ok: false });
    expect(validateInput(s, { satz: 42 })).toMatchObject({ ok: false });
    expect(validateInput(s, { satz: 'abc', modus: 'x' })).toMatchObject({ ok: false });
    expect(validateInput(s, { satz: 'abc', n: 9 })).toMatchObject({ ok: false });
    expect(validateInput(s, { satz: 'abcdefgh', modus: 'b', n: 2, boese: 'rm -rf' })).toEqual({ ok: true, value: { satz: 'abcde', modus: 'b', n: 2 } });
    expect(validateInput(s, 'kein Objekt')).toMatchObject({ ok: false });
  });
  it('Protokoll-Angaben: keine Texte, Empfänger, Suchwörter, Schlüssel', () => {
    // künstlicher Testwert (kein echter Schlüssel) – erst zur Laufzeit zusammengesetzt, damit der Schlüssel-Scan sauber bleibt
    const fake = 'AI' + 'za' + 'SyA' + '0'.repeat(28);
    expect(safeInfo({ programm: 'Word', treffer: 12, text: 'geheim', an: 'x@y.de', woerter: 'Pflege', token: 'abc', notiz: `mein Schlüssel ${fake}` })).toEqual({
      programm: 'Word',
      treffer: 12,
      notiz: 'mein Schlüssel [SCHLÜSSEL ENTFERNT]'
    });
  });
  it('Protokoll-Meldung: bei Erfolg keine (Inhalte!), bei Fehler ohne Zitate/Adressen', () => {
    expect(safeMessage('Zu „Mietvertrag“ habe ich 2 Dateien gefunden: vertrag.pdf', 'ausgefuehrt')).toBeUndefined();
    expect(safeMessage('Notiert: Testmilch auf der Einkaufsliste.', 'ausgefuehrt')).toBeUndefined();
    expect(safeMessage('Ich habe kein Programm „Geheimprojekt“ gefunden.', 'fehler')).toBe('Ich habe kein Programm „…“ gefunden.');
    expect(safeMessage('Senden an max@beispiel.de fehlgeschlagen', 'fehler')).toBe('Senden an …@… fehlgeschlagen');
  });
  it('Fehler sehen nie wie Erfolg aus', () => {
    expect(displayText('fehler', 'Ich habe kein Programm gefunden.')).toBe('⚠ Ich habe kein Programm gefunden.');
    expect(displayText('abgelehnt', 'Das darf ich nicht.')).toMatch(/^⚠/);
    expect(displayText('ausgefuehrt', 'Ich öffne Word.')).toBe('Ich öffne Word.');
  });
});

describe('F1a: Register führt nur registrierte Fähigkeiten aus und protokolliert alles', () => {
  const make = () => {
    const file = tmpLog();
    const reg = new SkillRegistry(new ActionLog(file));
    return { reg, file, entries: () => new ActionLog(file).recent() };
  };
  const skill = (o: Partial<Skill> = {}): Skill => ({ ...spec(), run: async ({ satz }) => ({ ok: true, say: `Erledigt: ${satz}`, info: { laenge: String(satz).length } }), ...o });

  it('unbekannte Fähigkeit → abgelehnt, nichts ausgeführt, im Protokoll', async () => {
    const { reg, entries } = make();
    const r = await reg.run('powershell', { satz: 'Remove-Item C:\\' }, 'ki', 'klick');
    expect(r.status).toBe('abgelehnt');
    expect(r.text).toMatch(/^⚠ Das kann ich nicht/);
    expect(entries()[0]).toMatchObject({ faehigkeit: 'unbekannt:powershell', status: 'abgelehnt', stufe: '-' });
    expect(JSON.stringify(entries())).not.toContain('Remove-Item');
  });
  it('🟢 aus Satzmuster läuft und wird mit Stufe, Herkunft, Dauer protokolliert (ohne Satz-Inhalt)', async () => {
    const { reg, entries } = make();
    reg.register(skill());
    const r = await reg.run('test_skill', { satz: 'geheimes' }, 'satzmuster', 'keine');
    expect(r).toEqual({ status: 'ausgefuehrt', text: 'Erledigt: geheimes', skill: 'test_skill' });
    const e = entries()[0];
    expect(e).toMatchObject({ faehigkeit: 'test_skill', stufe: 'gruen', herkunft: 'satzmuster', bestaetigung: 'keine', status: 'ausgefuehrt', info: { laenge: 8 } });
    expect(typeof e.dauer_ms).toBe('number');
  });
  it('🔴 per „Ja“ → abgelehnt und NICHT ausgeführt; per Klick → ausgeführt', async () => {
    const { reg } = make();
    let runs = 0;
    reg.register(skill({ id: 'mail_senden', stufe: 'rot', run: async () => (runs++, { ok: true, say: 'gesendet' }) }));
    expect((await reg.run('mail_senden', { satz: 'x' }, 'ki', 'stimme')).status).toBe('abgelehnt');
    expect(runs).toBe(0);
    expect((await reg.run('mail_senden', { satz: 'x' }, 'ki', 'klick')).status).toBe('ausgefuehrt');
    expect(runs).toBe(1);
  });
  it('Fehler in einer Fähigkeit → „fehler“ mit verständlichem Text, nie Erfolg', async () => {
    const { reg } = make();
    reg.register(skill({ run: async () => { throw new Error('Windows-Suche antwortet nicht.'); } }));
    const r = await reg.run('test_skill', { satz: 'x' }, 'satzmuster', 'keine');
    expect(r.status).toBe('fehler');
    expect(r.text).toBe('⚠ Test hat nicht geklappt: Windows-Suche antwortet nicht.');
    reg.register(skill({ id: 'test_zwei', run: async () => ({ ok: false, say: 'Ich habe kein Programm „X“ gefunden.' }) }));
    expect((await reg.run('test_zwei', { satz: 'x' }, 'satzmuster', 'keine')).text).toBe('⚠ Ich habe kein Programm „X“ gefunden.');
  });
  it('Esc/„Stopp“ während einer Aktion → abgebrochen, Ergebnis verworfen', async () => {
    const { reg } = make();
    let release!: () => void;
    reg.register(skill({ run: () => new Promise((res) => (release = () => res({ ok: true, say: 'fertig' }))) }));
    const p = reg.run('test_skill', { satz: 'x' }, 'satzmuster', 'keine');
    await new Promise((r) => setTimeout(r, 5));
    reg.cancelAll();
    release();
    expect(await p).toMatchObject({ status: 'abgebrochen' });
  });
  it('Satzmuster: erste passende Fähigkeit gewinnt; „doch nicht zuständig“ → nächste; nichts passt → null (KI)', async () => {
    const { reg, entries } = make();
    reg.register(skill({ id: 'erste', match: (s) => (/öffne/.test(s) ? { satz: s } : null), run: async () => null }));
    reg.register(skill({ id: 'zweite', match: (s) => (/öffne|such/.test(s) ? { satz: s } : null), run: async () => ({ ok: true, say: 'zweite' }) }));
    expect(await reg.trySentence('öffne Word')).toMatchObject({ status: 'ausgefuehrt', text: 'zweite', skill: 'zweite' });
    expect(await reg.trySentence('Wie geht es dir?')).toBeNull();
    expect(entries().map((e) => e.faehigkeit)).toEqual(['zweite']); // „nicht zuständig“ wird nicht protokolliert
  });
  it('doppelte oder verbotene Fähigkeit → Fehler beim Registrieren', () => {
    const { reg } = make();
    reg.register(skill());
    expect(() => reg.register(skill())).toThrow(/gibt es schon/);
    expect(() => reg.register(skill({ id: 'datei_loeschen' }))).toThrow(/nicht erlaubt/);
  });
});

describe('F1a: Programme öffnen über das Register – Verhalten wie bisher', () => {
  const apps = [
    { name: 'Word', target: 'C:\\w.lnk' },
    { name: 'Visual Studio Code', target: 'C:\\c.lnk' },
    { name: 'Visual Studio Installer', target: 'C:\\i.lnk' }
  ];
  const launcher = (fail = false) => {
    const opened: string[] = [];
    const l = new AppLauncher({ dirs: [], openPath: async (p) => (fail ? 'Zugriff verweigert' : (opened.push(p), '')), openExternal: async () => {}, log: () => {} });
    (l as any).cache = { at: Date.now(), apps };
    return { l, opened };
  };
  it('geöffnet / nicht gefunden / Rückfrage / Fehler werden unterschieden', async () => {
    const { l, opened } = launcher();
    expect(await l.handleDetailed('öffne Word')).toMatchObject({ kind: 'opened', app: 'Word', text: 'Ich öffne Word.' });
    expect(opened).toEqual(['C:\\w.lnk']);
    expect(await l.handleDetailed('öffne WhatsApp')).toMatchObject({ kind: 'notfound' });
    expect(await l.handleDetailed('öffne Visual Studio')).toMatchObject({ kind: 'ask' });
    expect(l.mightHandle('das erste')).toBe(true); // Antwort auf die Rückfrage
    expect(await l.handleDetailed('das erste')).toMatchObject({ kind: 'opened' });
    expect(await launcher(true).l.handleDetailed('öffne Word')).toMatchObject({ kind: 'failed' });
    expect(l.mightHandle('Wie geht es dir?')).toBe(false);
  });
  it('handle() liefert weiter dieselben Texte wie vorher', async () => {
    const { l } = launcher();
    expect(await l.handle('öffne Word')).toBe('Ich öffne Word.');
    expect(await l.handle('Wie wird das Wetter?')).toBeNull();
  });
});
