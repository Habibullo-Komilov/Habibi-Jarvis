// 0.93: Phase 1 – Auto-Gedächtnis, ehrliche Aktionen, Datei-/Web-Aktionen, Gebärdensprache, Transkript-Prüfung, E-Mail-Regeln
import { describe, expect, it } from 'vitest';
import {
  addEpisode,
  autoMemoryForPrompt,
  extractFactsFromText,
  isSensitiveMemory,
  mergeFacts,
  parseExtractedFacts,
  parseRecallCommand,
  recallAnswer,
  searchMemory,
  type AutoMemoryData
} from '../src/shared/autoMemory';
import { actionClaimGuard } from '../src/shared/actionGuard';
import { parseFileAction, parseFileChoice, safeHttpUrl } from '../src/shared/fileActions';
import { isSignMtUrl, parseSignCommand, signMtUrl } from '../src/shared/signTranslate';
import { parseReviewVoice, reviewPlan } from '../src/shared/transcriptReview';
import { graphSendBody, parseGraphMessages, validateDraft } from '../src/shared/mailSend';

describe('0.93 Auto-Gedächtnis: Fakten erkennen', () => {
  it('erkennt Name, Arbeit, Vorlieben, Ziele', () => {
    expect(extractFactsFromText('Ich heiße Alex und ich arbeite als Pflegekraft.').map((f) => f.text)).toContain('Der Benutzer heißt Alex.');
    expect(extractFactsFromText('Ich arbeite als Pflegekraft.')[0].text).toBe('Der Benutzer arbeitet als Pflegekraft.');
    expect(extractFactsFromText('Ich mag Fußball sehr.')[0].text).toContain('mag Fußball');
    expect(extractFactsFromText('Mein Ziel ist ein eigenes Haus.')[0].text).toContain('eigenes Haus');
  });
  it('Fragen und Geheimnisse werden nie zu Fakten', () => {
    expect(extractFactsFromText('Mag ich Fußball?')).toEqual([]);
    expect(extractFactsFromText('Mein Passwort ist geheim123.')).toEqual([]);
    expect(isSensitiveMemory('Der Code lautet 123456')).toBe(true);
    expect(isSensitiveMemory('Meine Nummer ist 0151 23456789')).toBe(true);
    expect(isSensitiveMemory('Der Benutzer mag Fußball.')).toBe(false);
  });
  it('KI-Vorschläge werden gefiltert', () => {
    const raw = '[{"text":"Der Benutzer wohnt in Beispielstadt.","confidence":0.9},{"text":"Das Passwort ist abc12345","confidence":0.9}]';
    const facts = parseExtractedFacts(raw);
    expect(facts).toHaveLength(1);
    expect(facts[0].text).toContain('Beispielstadt');
    expect(parseExtractedFacts('kein json')).toEqual([]);
  });
});

describe('0.93 Auto-Gedächtnis: Speichern und Erinnern', () => {
  const empty: AutoMemoryData = { facts: [], episodes: [] };
  let n = 0;
  const id = () => `t${n++}`;
  it('Dedup: ähnlicher Fakt wird aktualisiert statt doppelt gespeichert', () => {
    const a = mergeFacts(empty, [{ text: 'Der Benutzer mag Fußball.', confidence: 0.7 }], 'auto', 1000, id);
    const b = mergeFacts(a.data, [{ text: 'Der Benutzer mag Fußball sehr.', confidence: 0.8 }], 'auto', 2000, id);
    expect(b.data.facts).toHaveLength(1);
    expect(b.updated).toBe(1);
    expect(b.data.facts[0].updatedAt).toBe(2000);
  });
  it('Recall findet Fakten und Episoden mit Datum, sonst ehrlich nichts', () => {
    let d = mergeFacts(empty, [{ text: 'Der Benutzer baut einen eigenen Jarvis.', confidence: 0.9 }], 'auto', 1000, id).data;
    d = addEpisode(d, { id: 'e1', at: Date.UTC(2026, 11, 1), user: 'Mein Jarvis soll ein Gedächtnis bekommen', assistant: 'Gern.' });
    const hit = searchMemory(d, 'Jarvis');
    expect(hit.facts).toHaveLength(1);
    expect(hit.episodes).toHaveLength(1);
    expect(recallAnswer(hit)).toContain('Jarvis');
    expect(recallAnswer(searchMemory(d, 'Raumschiff'))).toContain('nichts gefunden');
  });
  it('Erinnerungs-Fragen erkennen', () => {
    expect(parseRecallCommand('Jarvis, erinnerst du dich an mein Projekt?')).toContain('Projekt');
    expect(parseRecallCommand('Was hatten wir über den Urlaub besprochen?')).toContain('Urlaub');
    expect(parseRecallCommand('Was weißt du über mich?')).toBeNull();
    expect(parseRecallCommand('Wie spät ist es?')).toBeNull();
  });
  it('Prompt enthält passende Fakten, aber keine Geheimnisse', () => {
    const d = mergeFacts(empty, [{ text: 'Der Benutzer mag Fußball.', confidence: 0.8 }], 'auto', 1000, id).data;
    const p = autoMemoryForPrompt(d, 'Fußball');
    expect(p).toContain('Fußball');
    expect(autoMemoryForPrompt(empty, 'Fußball')).toBe('');
  });
});

describe('0.93 Ehrliche Aktionen: Wächter', () => {
  it('korrigiert unbelegte „erledigt“-Behauptungen', () => {
    const out = actionClaimGuard('Ich habe Word für dich geöffnet. Erledigt!');
    expect(out).toContain('Richtigstellung');
  });
  it('lässt ehrliche Sätze und Karten in Ruhe', () => {
    expect(actionClaimGuard('Soll ich Word öffnen? Sag „Ja“, dann öffne ich es.')).not.toContain('Richtigstellung');
    expect(actionClaimGuard('Ich habe die Erinnerung vorbereitet.\n\n```jarvis-aktion\n{}\n```')).not.toContain('Richtigstellung');
    expect(actionClaimGuard('Ich habe Word geöffnet.', true)).not.toContain('Richtigstellung');
    expect(actionClaimGuard('Heute scheint die Sonne.')).not.toContain('Richtigstellung');
  });
});

describe('0.93 Datei- und Web-Aktionen', () => {
  it('erkennt Datei-Suche, Ordner, Websuche, Status', () => {
    expect(parseFileAction('Jarvis, suche die Datei Mietvertrag')).toEqual({ kind: 'find', query: 'Mietvertrag' });
    expect(parseFileAction('Öffne Downloads')).toEqual({ kind: 'folder', folder: 'downloads' });
    expect(parseFileAction('Suche im Internet nach Wetter Beispielstadt')).toEqual({ kind: 'websearch', query: 'Wetter Beispielstadt' });
    expect(parseFileAction('Wie geht es dem PC?')).toEqual({ kind: 'status' });
    expect(parseFileAction('Was ist ein Mietvertrag?')).toBeNull();
  });
  it('nur sichere Adressen', () => {
    expect(safeHttpUrl('www.example.de')).toBe('https://www.example.de/');
    expect(safeHttpUrl('file:///C:/Windows')).toBeNull();
    expect(safeHttpUrl('https://user:pass@example.de')).toBeNull();
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
  });
  it('Auswahl aus der Trefferliste', () => {
    expect(parseFileChoice('Öffne 1', 3)).toBe(0);
    expect(parseFileChoice('zwei', 3)).toBe(1);
    expect(parseFileChoice('Öffne 9', 3)).toBeNull();
    expect(parseFileChoice('Hallo', 3)).toBeNull();
  });
});

describe('0.93 Gebärdensprache', () => {
  it('erkennt den Befehl und baut die sign.mt-Adresse', () => {
    expect(parseSignCommand('Zeig mir in Gebärdensprache: Guten Morgen')).toBe('Guten Morgen');
    expect(parseSignCommand('Zeig Guten Morgen in Gebärdensprache')).toBe('Guten Morgen');
    expect(parseSignCommand('Wie geht es dir?')).toBeNull();
    const u = signMtUrl('Guten Morgen', 'gsg');
    expect(u).toContain('https://sign.mt/');
    expect(u).toContain('spl=de');
    expect(u).toContain('sgl=gsg');
    expect(isSignMtUrl(u)).toBe(true);
    expect(isSignMtUrl('https://example.de/?text=x')).toBe(false);
  });
});

describe('0.93 Transkript-Prüfung', () => {
  it('unsicher Gehörtes wird nie automatisch gesendet', () => {
    expect(reviewPlan({ confirmTranscript: true, conversation: true, doubt: true, isCommand: true })).toEqual({ show: true, autoSendMs: 0 });
    expect(reviewPlan({ confirmTranscript: true, conversation: true, doubt: false, isCommand: false }).autoSendMs).toBeGreaterThan(0);
    expect(reviewPlan({ confirmTranscript: true, conversation: false, doubt: false, isCommand: false })).toEqual({ show: true, autoSendMs: 0 });
    expect(reviewPlan({ confirmTranscript: false, conversation: true, doubt: false, isCommand: false }).show).toBe(false);
  });
  it('Steuerwörter', () => {
    expect(parseReviewVoice('Senden')).toBe('send');
    expect(parseReviewVoice('Neu sprechen')).toBe('again');
    expect(parseReviewVoice('Abbrechen')).toBe('cancel');
    expect(parseReviewVoice('Öffne Word')).toBeNull();
  });
});

describe('0.93 E-Mail-Regeln (Outlook)', () => {
  it('Senden nur mit bestätigtem Entwurf', () => {
    expect(validateDraft({ to: 'a@b.de', subject: 'Hi', body: 'Text', confirmed: false })).toContain('bestätigen');
    expect(validateDraft({ to: 'keine-mail', subject: 'Hi', body: 'Text', confirmed: true })).toContain('Empfänger');
    expect(validateDraft({ to: 'a@b.de', subject: 'Hi', body: 'Text', confirmed: true })).toBeNull();
  });
  it('Graph-Nachricht und Antwort-Parsing', () => {
    const body = graphSendBody({ to: 'a@b.de', subject: 'Hi', body: 'Text', confirmed: true });
    expect(body.message.toRecipients[0].emailAddress.address).toBe('a@b.de');
    const mails = parseGraphMessages({ value: [{ id: '1', subject: 'Rechnung', from: { emailAddress: { address: 'x@y.de' } }, receivedDateTime: '2026-12-01T10:00:00Z', bodyPreview: 'Hallo', isRead: false }] });
    expect(mails[0].unread).toBe(true);
    expect(mails[0].from).toBe('x@y.de');
    expect(parseGraphMessages(null)).toEqual([]);
  });
});
