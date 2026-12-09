import { beforeEach, describe, expect, it } from 'vitest';
import { SentenceStreamer, Speaker } from '../src/renderer/lib/tts';

/** Eine Antwort so zerstückeln, wie sie beim Streaming ankommt. */
function feed(text: string, size = 3) {
  const s = new SentenceStreamer();
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(...s.push(text.slice(i, i + size)));
  return { out, rest: s.flush() };
}

describe('SentenceStreamer (Satz für Satz)', () => {
  it('gibt jeden Satz aus, sobald er fertig ist – der letzte kommt beim Abschluss', () => {
    const { out, rest } = feed('Guten Abend, Alex. Das Wetter ist heute schön! Brauchst du noch etwas?');
    expect(out).toEqual(['Guten Abend, Alex.', 'Das Wetter ist heute schön!']);
    expect(rest).toEqual(['Brauchst du noch etwas?']);
  });

  it('wartet beim Punkt auf das nächste Zeichen (könnte „3.5“ werden)', () => {
    const s = new SentenceStreamer();
    expect(s.push('Die Version ist 3.')).toEqual([]);
    expect(s.push('5 und läuft gut. Weiter')).toEqual(['Die Version ist 3.5 und läuft gut.']);
  });

  it('trennt nicht bei Abkürzungen und Aufzählungszahlen', () => {
    const { out, rest } = feed('Zum Beispiel z. B. Äpfel, bzw. Birnen usw. sind gesund. Am 1. Mai ist frei. Dr. Weber kommt.');
    expect(out).toEqual(['Zum Beispiel z. B. Äpfel, bzw. Birnen usw. sind gesund.', 'Am 1. Mai ist frei.']);
    expect(rest).toEqual(['Dr. Weber kommt.']);
  });

  it('fasst sehr kurze Sätze mit dem nächsten zusammen (flüssiger)', () => {
    const { out } = feed('Gut. Ja. Ich erledige das sofort für dich. Fertig');
    expect(out).toEqual(['Gut. Ja. Ich erledige das sofort für dich.']);
  });

  it('Listen: jede Zeile ist ein Satz', () => {
    const { out, rest } = feed('Drei Punkte:\n- Erstens die Planung\n- Zweitens der Test\n- Drittens');
    expect(out).toEqual(['Drei Punkte:', '- Erstens die Planung', '- Zweitens der Test']);
    expect(rest).toEqual(['- Drittens']);
  });

  it('trennt nicht innerhalb von Codeblöcken', () => {
    const { out } = feed('Hier ist Code:\n```\nx = 1. y = 2.\nprint(x)\n```\nDas war schon alles. Ende');
    expect(out[0]).toBe('Hier ist Code:');
    expect(out[1]).toContain('```');
    expect(out[1]).toContain('x = 1. y = 2.\nprint(x)');
    expect(out.at(-1)).toBe('Das war schon alles.');
  });

  it('Persisch/Russisch: Satzzeichen werden erkannt', () => {
    expect(feed('سلام دوست من؟ حالت چطور است').out).toEqual(['سلام دوست من؟']);
    expect(feed('Привет, Хабибулло! Как дела').out).toEqual(['Привет, Хабибулло!']);
  });

  it('Anführungszeichen nach dem Satzende bleiben beim Satz', () => {
    expect(feed('Er sagte: „Ich komme.“ Dann ging er').out).toEqual(['Er sagte: „Ich komme.“']);
  });
});

// ---------- Sprach-Warteschlange mit simulierter Windows-Sprachausgabe ----------
class FakeUtterance {
  text: string;
  lang = '';
  voice: unknown = null;
  rate = 1;
  onend: null | (() => void) = null;
  onerror: null | (() => void) = null;
  constructor(t: string) {
    this.text = t;
  }
}
let queue: FakeUtterance[] = [];
let cancelled = 0;
beforeEach(() => {
  queue = [];
  cancelled = 0;
  (globalThis as any).SpeechSynthesisUtterance = FakeUtterance;
  (globalThis as any).speechSynthesis = {
    getVoices: () => [],
    speak: (u: FakeUtterance) => queue.push(u),
    cancel: () => {
      cancelled++;
      queue = [];
    }
  };
});
const finishNext = () => queue.shift()?.onend?.();

describe('Speaker – Satz-für-Satz-Ausgabe', () => {
  const opts = { lang: 'de-DE', voiceName: '', rate: 1 };

  it('spricht den ersten Satz sofort und hängt die nächsten ohne Lücke an', () => {
    const states: boolean[] = [];
    const sp = new Speaker((s) => states.push(s));
    sp.beginStream(opts);
    sp.enqueue('Erster Satz.');
    expect(queue.map((u) => u.text)).toEqual(['Erster Satz.']);
    expect(sp.speaking).toBe(true);
    sp.enqueue('Zweiter Satz.');
    expect(queue).toHaveLength(2); // direkt in die Warteschlange von Windows
    finishNext();
    finishNext();
    expect(sp.speaking).toBe(true); // Antwort noch nicht fertig → nicht „fertig“ melden
    sp.endStream();
    expect(sp.speaking).toBe(false);
    expect(states).toEqual([true, false]);
  });

  it('endet erst, wenn nach endStream auch der letzte Satz gesprochen ist', () => {
    const sp = new Speaker(() => undefined);
    sp.beginStream(opts);
    sp.enqueue('Satz eins.');
    sp.endStream();
    expect(sp.speaking).toBe(true);
    finishNext();
    expect(sp.speaking).toBe(false);
  });

  it('Unterbrechen: sofort still, spätere Sätze dieser Antwort werden ignoriert', () => {
    const sp = new Speaker(() => undefined);
    sp.beginStream(opts);
    sp.enqueue('Ein langer Satz, der gerade gesprochen wird.');
    sp.enqueue('Noch einer in der Warteschlange.');
    sp.stop();
    expect(cancelled).toBeGreaterThan(0);
    expect(queue).toHaveLength(0);
    expect(sp.speaking).toBe(false);
    expect(sp.streaming).toBe(false);
    sp.enqueue('Verspätetes Stück nach dem Unterbrechen.');
    expect(queue).toHaveLength(0);
  });

  it('Markdown und Emojis werden vor dem Sprechen entfernt', () => {
    const sp = new Speaker(() => undefined);
    sp.beginStream(opts);
    sp.enqueue('**Wichtig:** Das ist `Code` 🚀.');
    expect(queue[0].text).toBe('Wichtig, Das ist Code.');
  });

  it('erkennt die Sprache pro Satz (Russisch mitten im deutschen Text)', () => {
    const sp = new Speaker(() => undefined);
    sp.beginStream(opts);
    sp.enqueue('Hallo zusammen.');
    sp.enqueue('Привет, как дела?');
    expect(queue.map((u) => u.lang)).toEqual(['de-DE', 'ru-RU']);
  });
});
