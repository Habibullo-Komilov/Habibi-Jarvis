// Stufe 1/2 (26.11.2026): Geräusche/Hintergrund herausfiltern, Sprache erkennen
import { describe, expect, it } from 'vitest';
import { assessTranscript, looksLikeNoise, stripSoundTags, appLangFor, langName } from '../src/shared/sttcheck';
import { decideHeard } from '../src/renderer/lib/conversation';
import { audioCtxFor, cleanWhisper, parseWhisperJson, whisperLangAuto } from '../src/main/whisper';

describe('Stufe 1: Geräusch-Zeilen von whisper (echte Beispiele aus dem Protokoll 26.11.)', () => {
  it.each(['[Hoffnungsvolle Musik]', '[Maschinengeräusche]', '[Unverständliches Gespräch] [Unverständliches Gespräch]', '[Gespräch]', '(Zwischenruf)', '*Gelächter*', '*Bedrohliche Musik*', '* Titelmusik *', '*Sie stöhnt.*', '[Geräusche] [Geräusche]', '(upbeat music)', '♪ ♪'])(
    '%s → wird nicht an die KI geschickt',
    (raw) => {
      expect(assessTranscript(raw, 0.9).verdict).toBe('geraeusch');
      expect(cleanWhisper(raw)).toBe('');
    }
  );
  it('Zeichensalat und Dauer-Wiederholung → Geräusch', () => {
    expect(looksLikeNoise('ᶦ ᶦ ᶦ ᶦ ᶦ ᶦ ᶦ ᶦ')).toBe(true);
    expect(looksLikeNoise('Ja. Ja. Ja. Ja. Ja. Ja. Ja. Ja. Ja.')).toBe(true);
    expect(looksLikeNoise('Ja.')).toBe(false); // ein „Ja“ ist eine echte Antwort
  });
  it('echte Fragen bleiben unverändert', () => {
    expect(assessTranscript('Erkläre mir Diabetes einfach.', 0.88)).toEqual({ text: 'Erkläre mir Diabetes einfach.', verdict: 'ok' });
    expect(assessTranscript('Привет, Джарвис, как у тебя дела?', 0.88).verdict).toBe('ok');
    expect(stripSoundTags('Öffne Word [Musik] bitte')).toBe('Öffne Word bitte');
  });
  it('sehr unsicher → nachfragen statt raten', () => {
    expect(assessTranscript('Hängst du in der Karte komplett zu?', 0.3).verdict).toBe('unsicher');
  });
  it('im Gesprächsmodus: sehr lange Aufnahme = Gespräch anderer Personen', () => {
    // echtes Hintergrundgespräch aus dem Protokoll (gekürzt, 50 Wörter)
    const long =
      'Die machen richtig Kram da. Ich muss dazu sagen, Franzosen sind auch wirklich ein komisches Volk. Und die mögen das auch nicht, ne? Die lassen sich auf nichts ein, wenn du da englisch sprichst, die ignorieren dich. Wenn ich da einkaufen gehe, dann will ich mit denen auf Englisch reden, aber die antworten französisch.';
    expect(assessTranscript(long, 0.8, { conversation: true }).verdict).toBe('hintergrund');
    expect(assessTranscript(long, 0.8).verdict).toBe('ok'); // per Knopf darf man lange diktieren
  });
});

describe('Stufe 1: Entscheidung im Gesprächsmodus', () => {
  it('gute Erkennung → senden, Zähler zurück', () => {
    expect(decideHeard('ok', true, 1)).toEqual({ action: 'send', strikes: 0 });
  });
  it('Stille → einfach weiter zuhören', () => {
    expect(decideHeard('leer', true, 1)).toEqual({ action: 'ignore', strikes: 1 });
  });
  it('einmal Geräusch → weiter zuhören, zweimal → Gespräch endet', () => {
    const a = decideHeard('geraeusch', true, 0);
    expect(a).toEqual({ action: 'ignore', strikes: 1 });
    expect(decideHeard('hintergrund', true, a.strikes).action).toBe('end');
  });
  it('einmal unverständlich → kurz nachfragen (ohne KI)', () => {
    expect(decideHeard('unsicher', true, 0).action).toBe('ask-again');
  });
  it('per Knopf: unsicher → Text zum Prüfen ins Eingabefeld, nichts senden', () => {
    expect(decideHeard('unsicher', false, 0).action).toBe('check');
    expect(decideHeard('geraeusch', false, 0).action).toBe('ignore');
  });
});

describe('Stufe 2: Sprache und Geschwindigkeit', () => {
  it('Deutsch/Englisch/Russisch → automatisch erkennen, Tadschikisch/Persisch fest', () => {
    expect(whisperLangAuto('de-DE')).toBe('auto');
    expect(whisperLangAuto('en-GB')).toBe('auto');
    expect(whisperLangAuto('ru-RU')).toBe('auto');
    expect(whisperLangAuto('tg-TJ')).toBe('tg');
    expect(whisperLangAuto('fa-IR')).toBe('fa');
  });
  it('kurze Aufnahmen: kleiner Audio-Ausschnitt (schneller), lange: ganz', () => {
    expect(audioCtxFor(44 + 3 * 32000)).toBe(512);
    expect(audioCtxFor(44 + 20 * 32000)).toBe(1088);
    expect(audioCtxFor(44 + 40 * 32000)).toBe(0);
  });
  it('whisper-JSON → Text, Sprache, Sicherheit', () => {
    const json = {
      result: { language: 'ru' },
      transcription: [{ text: ' Привет, Джарвис!', tokens: [{ text: '[_BEG_]', p: 0.9 }, { text: ' При', p: 0.8 }, { text: 'вет', p: 0.6 }] }]
    };
    const r = parseWhisperJson(json);
    expect(r).toMatchObject({ text: 'Привет, Джарвис!', lang: 'ru' });
    expect(r.confidence).toBeCloseTo(0.7, 5);
    expect(parseWhisperJson({})).toEqual({ text: '', lang: '', confidence: 0 });
  });
  it('Sprachcodes für Stimme und KI', () => {
    expect(appLangFor('ru')).toBe('ru-RU');
    expect(appLangFor('nn')).toBeNull();
    expect(langName('tg')).toBe('Tadschikisch');
  });
});

import { stripPhantoms } from '../src/shared/sttcheck';
describe('Teil 3b: Fantasie-Sätze', () => {
  it('entfernt angehängte und alleinstehende Phantomsätze', () => {
    expect(stripPhantoms('Wie wird das Wetter morgen? Danke fürs Zuschauen.')).toBe('Wie wird das Wetter morgen?');
    expect(stripPhantoms('Untertitel im Auftrag des ZDF, 2021')).toBe('');
    expect(stripPhantoms('Vielen Dank fürs Zusehen!')).toBe('');
    expect(stripPhantoms('Öffne Word. Bis zum nächsten Mal.')).toBe('Öffne Word.');
    expect(stripPhantoms('Untertitel von Stephanie Geiges')).toBe('');
    expect(stripPhantoms('Jarvis, Alex.')).toBe('');
  });
  it('lässt echte Sätze stehen', () => {
    expect(stripPhantoms('Danke, Jarvis.')).toBe('Danke, Jarvis.');
    expect(stripPhantoms('Danke fürs Erinnern an den Termin.')).toBe('Danke fürs Erinnern an den Termin.');
    expect(stripPhantoms('Ich schaue mir das Video an und danke dir.')).toBe('Ich schaue mir das Video an und danke dir.');
  });
});
