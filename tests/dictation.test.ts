// E-Mail-Antworten diktieren (0.15.0)
import { describe, expect, it } from 'vitest';
import { dictationInstructions, dictationRecipient, offlineDictationPrompt, isDraftCommand, isDraftEdit, isReplyDictation, isSendCommand, isVoiceConfirm } from '../src/shared/routines';
import { extractActions } from '../src/shared/actions';

describe('Diktat erkennen', () => {
  it('Antworten und neue Mails', () => {
    for (const t of [
      'Antworte auf die Mail von Max: Ich komme morgen um zehn',
      'Schreib Anna eine Mail, dass ich später komme',
      'Beantworte die Nachricht vom Vermieter',
      'Ich möchte eine Antwort diktieren',
      'Antworte Lisa: passt mir gut'
    ])
      expect(isReplyDictation(t), t).toBe(true);
  });
  it('keine Diktate', () => {
    for (const t of ['Wie wird das Wetter?', 'Lies mir die Mail von Max vor', 'Hast du neue Mails?', 'Setz Milch auf die Einkaufsliste'])
      expect(isReplyDictation(t), t).toBe(false);
  });
  it('Änderungswünsche am Entwurf', () => {
    for (const t of ['Mach es kürzer', 'Bitte etwas freundlicher', 'Ergänze, dass ich Kuchen mitbringe', 'Statt zehn Uhr lieber elf']) expect(isDraftEdit(t), t).toBe(true);
    expect(isDraftEdit('Wie spät ist es?')).toBe(false);
  });
});

describe('Bestätigen per Sprache', () => {
  it('Entwurf speichern ist erlaubt', () => {
    for (const t of ['Als Entwurf speichern', 'Entwurf', 'Speicher ihn als Entwurf', 'Ja, als Entwurf speichern', 'Speichern']) expect(isDraftCommand(t), t).toBe(true);
    expect(isVoiceConfirm('Ja')).toBe(true);
  });
  it('Senden wird erkannt (und dann abgelehnt – nur per Klick)', () => {
    for (const t of ['Senden', 'Schick sie ab', 'Abschicken bitte', 'Ja, senden', 'Verschicken']) expect(isSendCommand(t), t).toBe(true);
    for (const t of ['Schick Anna eine Mail, dass ich komme', 'Wann wurde die Mail gesendet?']) expect(isSendCommand(t), t).toBe(false);
  });
});

describe('Empfänger und Diktat', () => {
  it('erkennt den Namen', () => {
    expect(dictationRecipient('schreib anna eine mail dass ich später komme')).toBe('Anna');
    expect(dictationRecipient('Antworte auf die Mail von Max: passt')).toBe('Max');
    expect(dictationRecipient('Schreib eine Nachricht an Frau Weber, dass …')).toBe('Frau Weber');
    expect(dictationRecipient('Antworte auf die Mail')).toBeNull();
  });
  it('Diktat wörtlich, Name, fehlendes Google-Konto', () => {
    const t = dictationInstructions('Alex', 'schreib anna eine mail dass ich eine halbe stunde später komme', false);
    expect(t).toContain('«schreib anna eine mail dass ich eine halbe stunde später komme»');
    expect(t).toContain('Empfänger laut Diktat: Anna');
    expect(t).toMatch(/KEIN Google-Konto/);
    expect(t).toMatch(/exakt wie diktiert/);
    expect(dictationInstructions('H', 'x', true)).not.toMatch(/KEIN Google-Konto/);
  });
});

describe('Offline-Diktat', () => {
  it('kleiner Prompt mit Empfänger, Absender und Diktat', () => {
    const p = offlineDictationPrompt('schreib anna eine mail dass ich später komme', 'Alex');
    expect(p.user).toContain('Empfänger: Anna');
    expect(p.user).toContain('Absender: Alex');
    expect(p.user).toContain('Diktat: schreib anna');
    expect(p.system).toMatch(/erfinde nichts/);
    expect(p.system.length).toBeLessThan(500);
  });
});

describe('Anleitung', () => {
  it('fordert Vorlesen, keine erfundenen Fakten, Antwort mit id, Senden nur per Klick', () => {
    const t = dictationInstructions('Alex');
    expect(t).toMatch(/lies den Entwurf vollständig vor/);
    expect(t).toMatch(/Erfinde keine Fakten/);
    expect(t).toContain('"antwortAuf"');
    expect(t).toMatch(/Senden klickst/);
    expect(t).toContain('Alex');
  });
  it('Antwort-Vorschlag wird als E-Mail-Karte erkannt', () => {
    const r = extractActions(
      'An Max, ich lese vor: Hallo Max, ich komme morgen um zehn. Viele Grüße\n```jarvis-aktion\n{"typ":"email","an":"max@beispiel.de","betreff":"Re: Treffen","text":"Hallo Max,\\n\\nich komme morgen um zehn.\\n\\nViele Grüße\\nAlex","antwortAuf":"18c2a"}\n```'
    );
    expect(r.actions).toEqual([
      { typ: 'email', an: 'max@beispiel.de', betreff: 'Re: Treffen', text: 'Hallo Max,\n\nich komme morgen um zehn.\n\nViele Grüße\nAlex', antwortAuf: '18c2a' }
    ]);
  });
});
