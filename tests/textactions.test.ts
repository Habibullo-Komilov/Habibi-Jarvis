// Teil B: Texte schreiben, Word-Datei, Einfügen, markierten Text bearbeiten
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import {
  docxFileName,
  editInstruction,
  extractTextBlocks,
  isBlockedWindow,
  isWordDocumentWindow,
  isWriteRequest,
  lastWrittenText,
  matchWindow,
  parseEditSelection,
  parseInsertCommand,
  plainText
} from '../src/shared/textactions';
import { buildDocx, crc32, saveDocx } from '../src/main/docx';
import { WinHelper } from '../src/main/winhelper';

describe('Schreibauftrag erkennen (B1)', () => {
  it.each(['Schreib mir einen Brief an die Krankenkasse wegen meiner Rechnung', 'Jarvis, verfasse bitte eine Einladung zum Geburtstag', 'Schreib eine kurze Entschuldigung an meinen Chef', 'Kannst du mir einen Widerspruch gegen den Bescheid schreiben?'])(
    'ja: %s',
    (t) => expect(isWriteRequest(t)).toBe(true)
  );
  it.each(['Schreib eine E-Mail an Anna', 'Wie schreibt man Rhythmus?', 'schreib das in Word', 'Was steht in dem Brief?'])('nein: %s', (t) => expect(isWriteRequest(t)).toBe(false));
});

describe('Textblöcke', () => {
  const answer = 'Hier ist dein Brief:\n\n```jarvis-text\nSehr geehrte Damen und Herren,\n\nich widerspreche.\n```';
  it('findet den Text und entfernt ihn aus der Anzeige', () => {
    const { clean, texts } = extractTextBlocks(answer);
    expect(clean).toBe('Hier ist dein Brief:');
    expect(texts).toEqual(['Sehr geehrte Damen und Herren,\n\nich widerspreche.']);
  });
  it('„Schreib das in Word“ nimmt den Textblock – sonst die Antwort ohne Markdown', () => {
    expect(lastWrittenText(answer)).toBe('Sehr geehrte Damen und Herren,\n\nich widerspreche.');
    expect(lastWrittenText('**Wichtig:** Morgen\n- Milch\n- Brot')).toBe('Wichtig: Morgen\n• Milch\n• Brot');
    expect(plainText('# Titel\n\nText')).toBe('Titel\n\nText');
  });
});

describe('Einfügen-Befehl (B3)', () => {
  it.each([
    ['Schreib das in Word', 'Word'],
    ['Jarvis, füg den Text in den Editor ein', 'Editor'],
    ['kopier das bitte in Notepad', 'Notepad'],
    ['Setz den Brief in Word ein', 'Word']
  ])('%s → %s', (t, app) => expect(parseInsertCommand(t)).toEqual({ app }));
  it('ohne Programm = zuletzt benutztes Fenster', () => {
    expect(parseInsertCommand('Füg das hier ein')).toEqual({ app: null });
    expect(parseInsertCommand('schreib das in das Fenster')).toEqual({ app: null });
  });
  it.each(['Schreib Milch auf die Einkaufsliste', 'schreib das in die Einkaufsliste', 'Schreib mir einen Brief', 'füge Brot hinzu'])('kein Einfügen: %s', (t) => expect(parseInsertCommand(t)).toBeNull());
});

describe('Markierten Text bearbeiten (B4)', () => {
  it('erkennt Aufgabe und Sprache', () => {
    expect(parseEditSelection('Verbessere den markierten Text')).toEqual({ op: 'verbessern' });
    expect(parseEditSelection('Jarvis, übersetze das Markierte ins Russische')).toEqual({ op: 'übersetzen', lang: 'Russisch' });
    expect(parseEditSelection('übersetze den markierten Text')).toEqual({ op: 'übersetzen', lang: 'Englisch' });
    expect(parseEditSelection('mach den markierten Text kürzer')).toEqual({ op: 'kürzen' });
    expect(parseEditSelection('schreib den markierten Text höflicher')).toEqual({ op: 'höflicher' });
    expect(parseEditSelection('korrigiere die Rechtschreibung im markierten Text')).toEqual({ op: 'korrigieren' });
    expect(parseEditSelection('Verbessere meinen Brief')).toBeNull(); // ohne „markiert“ → normale Frage an die KI
  });
  it('Anweisung an die KI verlangt nur den Text', () => expect(editInstruction('übersetzen', 'Persisch')).toMatch(/ins Persisch[\s\S]*NUR den bearbeiteten Text/));
});

describe('Sicherheit', () => {
  it.each(['Anmelden – Sparkasse', 'PayPal: Log in', 'Online-Banking – Überweisung', 'Passwort ändern', 'Microsoft-Konto: Sign in', 'PIN eingeben'])('gesperrt: %s', (t) => expect(isBlockedWindow(t)).toBe(true));
  it.each(['Dokument1 - Word', 'Unbenannt - Editor', 'Telegram', 'Brief Krankenkasse.docx - Word'])('erlaubt: %s', (t) => expect(isBlockedWindow(t)).toBe(false));
});

describe('Fenster finden', () => {
  const wins = [
    { hwnd: 1, title: 'HABIBI JARVIS 0.27.0', proc: 'Habibi Jarvis' },
    { hwnd: 2, title: 'Unbenannt - Editor', proc: 'Notepad' },
    { hwnd: 3, title: 'Word', proc: 'WINWORD' },
    { hwnd: 4, title: 'Dokument1 - Word', proc: 'WINWORD' }
  ];
  it('nach Programmname', () => {
    expect(matchWindow('Editor', wins)?.hwnd).toBe(2);
    expect(matchWindow('Notepad', wins)?.hwnd).toBe(2);
    expect(matchWindow('Excel', wins)).toBeNull();
  });
  it('Word: nur Fenster mit offenem Dokument, nicht der Startbildschirm', () => {
    expect(wins.filter(isWordDocumentWindow).map((w) => w.hwnd)).toEqual([4]);
  });
});

/** Kleiner ZIP-Leser für den Test */
function unzip(buf: Buffer) {
  const files: Record<string, string> = {};
  let o = 0;
  while (buf.readUInt32LE(o) === 0x04034b50) {
    const crc = buf.readUInt32LE(o + 14);
    const size = buf.readUInt32LE(o + 18);
    const nameLen = buf.readUInt16LE(o + 26);
    const name = buf.slice(o + 30, o + 30 + nameLen).toString('utf8');
    const data = zlib.inflateRawSync(buf.slice(o + 30 + nameLen, o + 30 + nameLen + size));
    expect(crc32(data)).toBe(crc);
    files[name] = data.toString('utf8');
    o += 30 + nameLen + size;
  }
  return files;
}

describe('Word-Datei (B2)', () => {
  it('ist ein gültiges ZIP mit Absätzen, Umlauten und geschützten Zeichen', () => {
    const files = unzip(buildDocx('Sehr geehrte Damen & Herren,\n\nGrüße <Alex>'));
    expect(Object.keys(files)).toEqual(['[Content_Types].xml', '_rels/.rels', 'word/document.xml']);
    const doc = files['word/document.xml'];
    expect(doc).toContain('<w:t xml:space="preserve">Sehr geehrte Damen &amp; Herren,</w:t>');
    expect(doc).toContain('<w:p/>');
    expect(doc).toContain('Grüße &lt;Alex&gt;');
  });
  it('Dateiname aus der ersten Zeile, überschreibt nie', () => {
    const now = new Date(2026, 10, 25, 9, 5);
    expect(docxFileName('Widerspruch gegen Bescheid vom 3.11.\nText', now)).toBe('Widerspruch-gegen-Bescheid-vom-3-11-2026-11-25-0905.docx');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-docx-'));
    const a = saveDocx(dir, 'Hallo', now);
    const b = saveDocx(dir, 'Hallo', now);
    expect(path.basename(a)).toBe('Hallo-2026-11-25-0905.docx');
    expect(path.basename(b)).toBe('Hallo-2026-11-25-0905 (2).docx');
  });
});

describe('Windows-Helfer (Protokoll)', () => {
  it('fragt das vordere Fenster ab und meldet Strg+V-Fehler', async () => {
    const p = new EventEmitter() as any;
    p.stdout = new PassThrough();
    p.stderr = new PassThrough();
    p.stdin = new PassThrough();
    p.kill = () => undefined;
    const sent: any[] = [];
    p.stdin.on('data', (d: Buffer) => {
      for (const line of String(d).split('\n').filter(Boolean)) {
        const q = JSON.parse(line);
        sent.push(q);
        const r = q.cmd === 'fg' ? { id: q.id, win: { hwnd: 42, title: 'Unbenannt - Editor', proc: 'Notepad', pid: 7 } } : { id: q.id, ok: false, error: 'Fenster ist nicht vorne' };
        p.stdout.write(JSON.stringify(r) + '\n');
      }
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jarvis-wh-'));
    const h = new WinHelper(() => {}, path.join(dir, 'w.ps1'), () => {
      setTimeout(() => p.stdout.write('{"ready":true}\n'), 5);
      return p;
    });
    expect(await h.foreground()).toMatchObject({ hwnd: 42, title: 'Unbenannt - Editor' });
    expect(await h.keys(42, 'v')).toEqual({ ok: false, error: 'Fenster ist nicht vorne' });
    expect(sent.map((q) => q.cmd)).toEqual(['fg', 'keys']);
    expect(fs.readFileSync(path.join(dir, 'w.ps1'), 'utf8').startsWith('﻿')).toBe(true);
  });
});
