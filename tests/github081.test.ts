import { describe, expect, it } from 'vitest';
import { fmtRec, parseRecCommand, recDoneReply, recFileName } from '../src/shared/screenRec';
import { cleanSignature, mailHtml, mailPlain } from '../src/shared/mailFormat';
import { isStepDone, nextStep, parsePlanCommand, parsePlanSteps, stepPrompt } from '../src/shared/taskPlan';
import { BACKUP_FILES, backupName, driveErrorText, hasDriveScope, multipartBody, parseDriveCommand } from '../src/shared/driveBackup';
import { buildRaw, GOOGLE_SCOPES } from '../src/main/google';

describe('0.81 A – Bildschirm-Video', () => {
  it('Befehle', () => {
    expect(parseRecCommand('Nimm meinen Bildschirm auf')).toEqual({ kind: 'start', audio: false });
    expect(parseRecCommand('Jarvis, nimm meinen Bildschirm mit Ton auf')).toEqual({ kind: 'start', audio: true });
    expect(parseRecCommand('Bildschirmaufnahme starten')).toEqual({ kind: 'start', audio: false });
    expect(parseRecCommand('Starte eine Bildschirmaufnahme mit Mikrofon')).toEqual({ kind: 'start', audio: true });
    expect(parseRecCommand('Stopp die Aufnahme')).toEqual({ kind: 'stop' });
    expect(parseRecCommand('Aufnahme beenden')).toEqual({ kind: 'stop' });
    expect(parseRecCommand('Nimm eine Sprachnachricht auf')).toBeNull();
    expect(parseRecCommand('Stopp')).toBeNull();
  });
  it('Name, Zeit, Ansage', () => {
    expect(recFileName(new Date(2026, 11, 5, 22, 7, 9))).toBe('Bildschirm-2026-12-05-220709.webm');
    expect(fmtRec(75_400)).toBe('1:15');
    expect(recDoneReply(42, true)).toMatch(/^Aufnahme gespeichert, rund 42 Sekunden\. .*MP4/);
    expect(recDoneReply(130, false)).toMatch(/rund 2 Minuten\. Sie liegt als WebM/);
  });
});

describe('0.81 B – Schöne E-Mails', () => {
  it('HTML: Absätze, fett, Liste, Link, maskiert, Signatur', () => {
    const h = mailHtml('Hallo Frau K.,\n\n**Wichtig:** bitte bis Freitag.\n\n- Punkt eins\n- Punkt <zwei>\n\nMehr: https://example.org/a', 'Viele Grüße\nAlex');
    expect(h).toContain('<b>Wichtig:</b>');
    expect(h).toContain('<ul><li>Punkt eins</li><li>Punkt &lt;zwei&gt;</li></ul>');
    expect(h).toContain('<a href="https://example.org/a">https://example.org/a</a>');
    expect(h).toContain('--<br>Viele Grüße<br>Alex');
    expect(h).not.toMatch(/<script|<zwei>/);
    expect(mailHtml('javascript:alert(1) [x](http://a.b)')).not.toContain('href');
  });
  it('Text-Teil ohne Markdown-Zeichen', () => {
    expect(mailPlain('**Fett** und *kursiv*\n* Punkt', 'Gruß')).toBe('Fett und kursiv\n- Punkt\n\n-- \nGruß');
    expect(cleanSignature('a\nb\nc\nd\ne\nf\ng')).toBe('a\nb\nc\nd\ne\nf');
    expect(cleanSignature(5)).toBe('');
  });
  it('formatierte Nachricht: Text + HTML, alte Form bleibt', () => {
    const raw = buildRaw({ to: 'a@b.de', subject: 'Test', body: '**Hallo**', formatted: true, signature: 'Gruß' });
    const msg = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    expect(msg).toMatch(/Content-Type: multipart\/alternative; boundary="jarvis_/);
    expect(msg).toContain('Content-Type: text/plain; charset=UTF-8');
    expect(msg).toContain('Content-Type: text/html; charset=UTF-8');
    const parts = msg.split(/--jarvis_\w+/);
    const html = Buffer.from(parts[2].split('\r\n\r\n')[1].replace(/\r\n/g, ''), 'base64').toString('utf8');
    expect(html).toContain('<b>Hallo</b>');
    const plain = buildRaw({ to: 'a@b.de', subject: 'Test', body: 'x' });
    expect(Buffer.from(plain.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')).toContain('Content-Type: text/plain; charset=UTF-8');
  });
});

describe('0.81 C – Aufgaben in Schritten', () => {
  it('Befehle', () => {
    expect(parsePlanCommand('Hilf mir Schritt für Schritt bei meiner Bewerbung')).toEqual({ goal: 'meiner Bewerbung' });
    expect(parsePlanCommand('Jarvis, mach einen Plan für meinen Umzug.')).toEqual({ goal: 'meinen Umzug' });
    expect(parsePlanCommand('Plane mit mir die Prüfungsvorbereitung')).toEqual({ goal: 'die Prüfungsvorbereitung' });
    expect(parsePlanCommand('Wie spät ist es?')).toBeNull();
  });
  it('Schritte: riskante Befehle werden zu eigenen Schritten', () => {
    const steps = parsePlanSteps(
      'Hier dein Plan:\n1. Lebenslauf aktualisieren\n2. Unterlagen sammeln | JARVIS: Notiere Zeugnisse und Lebenslauf zusammensuchen\n3. Bewerbung abschicken | JARVIS: Sende die Bewerbung an die Klinik\n4. **Termin** merken | JARVIS: Erinnere mich Freitag an das Vorstellungsgespräch\nViel Erfolg!'
    );
    expect(steps.map((s) => !!s.command)).toEqual([false, true, false, true]);
    expect(steps[2].text).toBe('Bewerbung abschicken');
    expect(steps[3].text).toBe('Termin merken');
    expect(nextStep(steps)).toBe(0);
    expect(stepPrompt(steps, 1)).toMatch(/^Schritt 2: Unterlagen sammeln\. Das kann ich für dich machen\. Soll ich\?/);
    expect(stepPrompt(steps, 0)).toMatch(/Das machst du selbst/);
    expect(stepPrompt(steps, -1)).toMatch(/Alle Schritte sind erledigt/);
    expect(isStepDone('erledigt')).toBe(true);
    expect(isStepDone('Nächster Schritt.')).toBe(true);
    expect(isStepDone('Was ist erledigt?')).toBe(false);
    expect(parsePlanSteps('1. a\n'.repeat(12)).length).toBe(0);
    expect(parsePlanSteps('1. Schritt eins\n'.repeat(12)).length).toBe(8);
  });
});

describe('0.81 D – Sicherung in Google Drive', () => {
  it('Befehle und Recht', () => {
    expect(parseDriveCommand('Sichere meine Jarvis-Daten in Google Drive')).toBe('backup');
    expect(parseDriveCommand('Backup nach Google Drive')).toBe('backup');
    expect(parseDriveCommand('Lade eine Datei in Google Drive hoch')).toBe('file');
    expect(parseDriveCommand('Sichere meine Daten')).toBeNull();
    expect(GOOGLE_SCOPES).toContain('https://www.googleapis.com/auth/drive.file');
    expect(GOOGLE_SCOPES.some((s) => /auth\/drive$/.test(s))).toBe(false); // nie Vollzugriff
    expect(hasDriveScope('a https://www.googleapis.com/auth/drive.file b')).toBe(true);
    expect(hasDriveScope(undefined)).toBe(false);
  });
  it('nie Schlüssel oder Einstellungen in der Sicherung', () => {
    expect(BACKUP_FILES).not.toContain('secrets.json');
    expect(BACKUP_FILES).not.toContain('settings.json');
    expect(BACKUP_FILES).not.toContain('history.json');
    expect(backupName(new Date(2026, 11, 5, 9, 3))).toBe('Jarvis-Sicherung-2026-12-05-0903.zip');
  });
  it('Upload-Körper und Fehlertexte', () => {
    const b = multipartBody({ name: 'x.zip' }, Buffer.from('DATA'), 'application/zip', 'BND').toString('utf8');
    expect(b).toBe('--BND\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{"name":"x.zip"}\r\n--BND\r\nContent-Type: application/zip\r\n\r\nDATA\r\n--BND--\r\n');
    expect(driveErrorText(403, '{"error":{"status":"PERMISSION_DENIED","reason":"accessNotConfigured"}}')).toMatch(/Google Drive API/);
    expect(driveErrorText(403, '')).toMatch(/neu mit Google verbinden/);
  });
});

import { addLoc, cleanLoc, distM, entriesFor, parseLocCommand } from '../src/shared/locHistory';
import { isSignUrl, parseSignCommand, SIGN_WORDS, signUrl } from '../src/shared/signLearn';
import { isAllowedOpenUrl } from '../src/shared/shareLocation';

describe('0.81 E – Standort-Verlauf (nur lokal)', () => {
  it('Befehle', () => {
    expect(parseLocCommand('Merk dir, wo ich bin')).toEqual({ kind: 'mark' });
    expect(parseLocCommand('Merk dir diesen Ort als Arbeit')).toEqual({ kind: 'mark', label: 'Arbeit' });
    expect(parseLocCommand('Wo war ich gestern?')).toEqual({ kind: 'show', day: 'gestern' });
    expect(parseLocCommand('Zeig meinen Standortverlauf')).toEqual({ kind: 'show', day: 'woche' });
    expect(parseLocCommand('Lösch meinen Standort-Verlauf')).toEqual({ kind: 'forget' });
    expect(parseLocCommand('Wo bin ich?')).toBeNull(); // bleibt bei der Kamera/Karte
  });
  it('alte und kaputte Einträge fliegen raus, Runden, keine Doppelten', () => {
    const now = Date.UTC(2026, 11, 5, 12);
    const list = cleanLoc([{ at: now - 40 * 86_400_000, lat: 1, lon: 1, acc: 5 }, { at: now - 1000, lat: 52.520008, lon: 13.404954, acc: 20.4 }, { at: now, lat: 200, lon: 0, acc: 1 }, null], now);
    expect(list).toEqual([{ at: now - 1000, lat: 52.52, lon: 13.405, acc: 20 }]);
    expect(Math.round(distM({ lat: 52.52, lon: 13.405 }, { lat: 52.53, lon: 13.405 }))).toBe(1112);
    const near = { at: now, lat: 52.5205, lon: 13.405, acc: 10 };
    expect(addLoc(list, near, true)).toBe(list);
    expect(addLoc(list, near, false)).toHaveLength(2);
    const d = new Date(2026, 11, 5, 12);
    const day = (h: number, back = 0) => new Date(2026, 11, 5 - back, h).getTime();
    const l2 = [{ at: day(9, 1), lat: 0, lon: 0, acc: 0 }, { at: day(9), lat: 0, lon: 0, acc: 0 }];
    expect(entriesFor(l2, 'gestern', d)).toHaveLength(1);
    expect(entriesFor(l2, 'heute', d)).toHaveLength(1);
    expect(entriesFor(l2, 'woche', d)).toHaveLength(2);
  });
});

describe('0.81 F – Gebärden lernen', () => {
  it('Befehle und Adressen', () => {
    expect(parseSignCommand('Gebärden lernen')).toEqual({ kind: 'open' });
    expect(parseSignCommand('Wie gebärdet man Danke?')).toEqual({ kind: 'word', word: 'Danke' });
    expect(parseSignCommand('Zeig mir die Gebärde für Schmerzen')).toEqual({ kind: 'word', word: 'Schmerzen' });
    expect(parseSignCommand('Wie gebärdet man <script>')).toBeNull();
    expect(signUrl('Müde')).toBe('https://signdict.org/search?q=M%C3%BCde');
    for (const w of SIGN_WORDS) expect(isAllowedOpenUrl(signUrl(w.word)!, [])).toBe(true);
    expect(isSignUrl('https://signdict.org/search?q=Hallo&x=1')).toBe(false);
    expect(isAllowedOpenUrl('https://signdict.org/admin', [])).toBe(false);
    expect(isAllowedOpenUrl('https://gehoerlosenbund.de/', [])).toBe(true);
  });
});
