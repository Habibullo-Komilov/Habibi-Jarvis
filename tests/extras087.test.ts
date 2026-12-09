import { describe, expect, it } from 'vitest';
import { convertCurrency, currencyCode, diceText, parseEcbXml, parseSmallCommand, roll } from '../src/shared/smallTools';
import { applyShortened, isPastDate, parseShortened, reviewFlyer, reviewOutline, reviewSentence } from '../src/shared/designReview';
import { fallbackOutline, INTERVIEW_QUESTIONS, interviewQuestion, interviewUserText, isInterviewCancel, isInterviewSkip, parseInterviewCommand } from '../src/shared/interview';
import { outlinePreview, type Outline } from '../src/shared/office';
import type { Flyer } from '../src/shared/flyer';
import { PROJECTS } from '../src/shared/projects';

const XML = `<?xml version="1.0"?><gesmes:Envelope><Cube><Cube time='2026-12-04'><Cube currency='USD' rate='1.0801'/><Cube currency='GBP' rate='0.83413'/><Cube currency='TRY' rate='55.0820'/><Cube currency='CHF' rate='0.9223'/><Cube currency='JPY' rate='173.95'/><Cube currency='PLN' rate='4.4490'/></Cube></Cube></gesmes:Envelope>`;

describe('0.87: Münze, Würfel, Währung', () => {
  it('versteht die Befehle', () => {
    expect(parseSmallCommand('Wirf eine Münze')).toEqual({ kind: 'coin' });
    expect(parseSmallCommand('Kopf oder Zahl?')).toEqual({ kind: 'coin' });
    expect(parseSmallCommand('Würfle')).toEqual({ kind: 'dice', count: 1, sides: 6 });
    expect(parseSmallCommand('Jarvis, würfle zwei Würfel')).toEqual({ kind: 'dice', count: 2, sides: 6 });
    expect(parseSmallCommand('Würfle mit 3 Würfeln')).toEqual({ kind: 'dice', count: 3, sides: 6 });
    expect(parseSmallCommand('Wirf einen W20')).toEqual({ kind: 'dice', count: 1, sides: 20 });
    expect(parseSmallCommand('Wie viel sind 50 Euro in Dollar?')).toEqual({ kind: 'currency', amount: 50, from: 'EUR', to: 'USD' });
    expect(parseSmallCommand('Rechne 100,50 Dollar in Euro um')).toEqual({ kind: 'currency', amount: 100.5, from: 'USD', to: 'EUR' });
    expect(parseSmallCommand('200 € in türkische Lira')).toEqual({ kind: 'currency', amount: 200, from: 'EUR', to: 'TRY' });
    expect(parseSmallCommand('Wie ist der Kurs von Euro zu Pfund?')).toEqual({ kind: 'currency', amount: 1, from: 'EUR', to: 'GBP' });
    expect(parseSmallCommand('Wie viel kostet ein Brot?')).toBeNull();
    expect(parseSmallCommand('Wirf den Müll raus')).toBeNull();
    expect(currencyCode('Somoni')).toBe('TJS');
  });
  it('würfelt im richtigen Bereich und sagt es schön', () => {
    for (let i = 0; i < 200; i++) {
      const v = roll(6);
      expect(v).toBeGreaterThanOrEqual(1);
      expect(v).toBeLessThanOrEqual(6);
    }
    expect(roll(6, () => 0)).toBe(1);
    expect(roll(6, () => 0.9999)).toBe(6);
    expect(diceText([4], 6)).toBe('Eine Vier.');
    expect(diceText([3, 5, 6], 6)).toBe('3, 5 und 6 – zusammen 14.');
  });
  it('rechnet mit den EZB-Kursen um – auch über den Euro', () => {
    const r = parseEcbXml(XML)!;
    expect(r.date).toBe('2026-12-04');
    expect(r.rates.USD).toBe(1.0801);
    const a = convertCurrency(r, 50, 'EUR', 'USD');
    expect(a.value).toBeCloseTo(54.005, 3);
    expect(a.text).toBe('50,00 Euro sind etwa 54,01 US-Dollar (Referenzkurs der Europäischen Zentralbank vom 4.12.2026; Banken und Wechselstuben rechnen mit eigenen Kursen und Gebühren).');
    expect(convertCurrency(r, 100, 'USD', 'GBP').value).toBeCloseTo((100 / 1.0801) * 0.83413, 6);
    expect(convertCurrency(r, 1, 'EUR', 'TJS')).toMatchObject({ ok: false });
    expect(convertCurrency(r, 1, 'EUR', 'TJS').text).toMatch(/Somoni/);
    expect(parseEcbXml('<html>Fehler</html>')).toBeNull();
  });
});

const outline: Outline = {
  title: 'pflegegrade erklärt',
  template: 'business',
  sections: [
    { title: 'Überblick', bullets: ['  was ist ein pflegegrad', 'Was ist ein Pflegegrad.', 'Wer stellt den Antrag und wie lange dauert es ungefähr bis zur Entscheidung der Pflegekasse'], lists: [true, true, true] },
    { title: 'Leer', bullets: [], lists: [] },
    { title: 'Überblick', bullets: ['doppelt'], lists: [true] },
    { title: 'Quellen', bullets: ['Quellen bitte ergänzen'], lists: [true] }
  ]
};

describe('0.87: zweite Prüfung', () => {
  it('entfernt Doppeltes, findet Leeres und zu Langes', () => {
    const r = reviewOutline(outline, 'pptx');
    expect(r.outline.title).toBe('Pflegegrade erklärt');
    expect(r.outline.sections.map((s) => s.title)).toEqual(['Überblick', 'Leer', 'Quellen']);
    expect(r.outline.sections[0].bullets).toEqual(['Was ist ein pflegegrad', 'Wer stellt den Antrag und wie lange dauert es ungefähr bis zur Entscheidung der Pflegekasse']);
    expect(r.long).toEqual([[0, 1]]);
    expect(r.notes).toEqual(['Folie 3 „Leer“ ist leer', '2 doppelte Punkte entfernt']);
    // Ausarbeitung: lange Absätze sind normal
    expect(reviewOutline(outline, 'docx').long).toEqual([]);
  });
  it('setzt die gekürzten Punkte ein – nur, wenn alle passen', () => {
    const r = reviewOutline(outline, 'pptx');
    expect(parseShortened('1. Antrag stellt die versicherte Person, Entscheidung in Wochen', 1)).toEqual(['Antrag stellt die versicherte Person, Entscheidung in Wochen']);
    expect(parseShortened('Hier ist die Liste:\n1. viel zu lang viel zu lang viel zu lang viel zu lang viel zu lang', 1)).toBeNull();
    expect(parseShortened('', 1)).toBeNull();
    const o = applyShortened(r.outline, r.long, ['Antrag: versicherte Person, Entscheidung binnen Wochen']);
    expect(o.sections[0].bullets[1]).toBe('Antrag: versicherte Person, Entscheidung binnen Wochen');
    expect(outlinePreview({ ...o, review: ['ein zu langer Stichpunkt gekürzt'] })).toMatch(/Zweite Prüfung: ein zu langer Stichpunkt gekürzt\./);
    expect(outlinePreview({ ...o, review: [] })).toMatch(/Zweite Prüfung: alles in Ordnung\./);
    expect(outlinePreview(o)).not.toMatch(/Zweite Prüfung/);
  });
  it('Flyer: erfundene Termine, Orte und Kontaktdaten werden Platzhalter', () => {
    const now = new Date(2026, 11, 6);
    expect(isPastDate('15. Mai 2024', now)).toBe(true);
    expect(isPastDate('20.12.2026', now)).toBe(false);
    expect(isPastDate('jeden Montag', now)).toBe(false);
    const f: Flyer = {
      title: 'Neues Büro für Ihr Wohl',
      subtitle: 'Mehr unter www.beispiel-buero.de',
      points: ['Beratung vor Ort', 'Ruf an: 0176 12345678'],
      date: '15. Mai 2024',
      place: 'Berlin, Deutschland',
      contact: 'info@beispiel.de',
      call: 'Schreiben Sie uns',
      style: 'business'
    };
    const r = reviewFlyer(f, 'Eröffnung unseres Beratungsbüros', now);
    expect(r.flyer).toMatchObject({ date: '[Datum]', place: '[Ort]', contact: '[E-Mail]', subtitle: 'Mehr unter [Webseite]' });
    expect(r.flyer.points[1]).toBe('Ruf an: [Telefon]');
    expect(r.notes).toEqual(['das Datum lag in der Vergangenheit – jetzt [Datum]', 'den Ort hatte die KI erfunden – jetzt [Ort]', '3 erfundene Kontaktangaben durch Platzhalter ersetzt']);
    // Ort aus dem Auftrag bleibt
    expect(reviewFlyer({ ...f, place: 'Beispielstadt' }, 'Sommerfest in Beispielstadt', now).flyer.place).toBe('Beispielstadt');
    expect(reviewSentence([])).toBe('Zweite Prüfung: alles in Ordnung.');
  });
});

describe('0.87: Projekt-Interview', () => {
  it('versteht Start, Überspringen und Abbrechen', () => {
    expect(parseInterviewCommand('Plan mit mir mein neues Angebot')).toEqual({ topic: 'neues Angebot' });
    expect(parseInterviewCommand('Jarvis, Projekt-Interview zu meinem Online-Kurs')).toEqual({ topic: 'Online-Kurs' });
    expect(parseInterviewCommand('Projekt-Interview')).toEqual({ topic: 'mein Projekt' });
    expect(parseInterviewCommand('Hilf mir, meinen Flohmarktstand zu planen')).toEqual({ topic: 'Flohmarktstand' });
    expect(parseInterviewCommand('Plan mit mir meinen Lernplan für die Prüfung')).toBeNull();
    expect(parseInterviewCommand('Wie plane ich eine Party?')).toBeNull();
    expect(isInterviewSkip('Weiß ich nicht')).toBe(true);
    expect(isInterviewSkip('Überspringen.')).toBe(true);
    expect(isInterviewCancel('Abbrechen')).toBe(true);
    expect(isInterviewCancel('Ich biete Kurse an')).toBe(false);
    expect(interviewQuestion(0)).toBe(`Frage 1 von 6: ${INTERVIEW_QUESTIONS[0]}`);
  });
  it('baut den Auftrag an die KI und einen Ersatz ohne KI', () => {
    const answers = ['Kunden gewinnen', '', 'Beratung zur Pflege zu Hause', '', 'bis März', 'Flyer drucken'];
    const u = interviewUserText('Beratungsangebot', answers);
    expect(u).toMatch(/Projekt: Beratungsangebot/);
    expect(u).toMatch(/Antwort: \(übersprungen\)/);
    const o = fallbackOutline('beratungsangebot', answers);
    expect(o.title).toBe('Projektplan: Beratungsangebot');
    expect(o.sections.map((s) => s.title)).toEqual(['Ziel', 'Zielgruppe', 'Angebot', 'Preis und Budget', 'Zeitplan und Schritte', 'Nächster Schritt', 'Offene Fragen']);
    expect(o.sections[1].bullets).toEqual(['noch offen']);
    expect(o.sections[6].bullets).toEqual(['Zielgruppe', 'Preis und Budget']);
  });
});

describe('0.87: GitHub-Liste', () => {
  it('Ideen aus drei Links sind drin', () => {
    for (const r of ['renfei-design/Design-Jarvis', 'ethanplusai/jarvis', 'swapagarwal/JARVIS-on-Messenger']) expect(PROJECTS.find((p) => p.repo === r)?.status).toBe('drin');
  });
});
