// 0.87 (GitHub-Liste: ethanplusai/jarvis – Idee „im Gespräch eine Frage nach der anderen, dann ein Dokument“, eigener Code):
// Projekt-Interview – Jarvis stellt sechs kurze Fragen und schreibt daraus einen Projektplan als Word-Datei
// (bei eingeschaltetem „Mein Business-Design“ im eigenen Design). Reine Logik (testbar).
import type { Outline } from './office';

export const INTERVIEW_QUESTIONS = [
  'Worum geht es genau, und was soll am Ende erreicht sein?',
  'Für wen ist es – wer ist die Zielgruppe?',
  'Was bietest du an, und was macht es besonders?',
  'Was soll es kosten, oder welches Budget hast du?',
  'Bis wann soll es fertig sein, und welche Schritte siehst du schon?',
  'Was ist der nächste kleine Schritt, den du diese Woche machen kannst?'
];
const SECTION = ['Ziel', 'Zielgruppe', 'Angebot', 'Preis und Budget', 'Zeitplan und Schritte', 'Nächster Schritt'];

const strip = (text: string) =>
  text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();

/** „Plan mit mir mein neues Angebot“ · „Projekt-Interview zu meinem Online-Kurs“ · „Hilf mir, meinen Flohmarktstand zu planen“ */
export function parseInterviewCommand(text: string): { topic: string } | null {
  const t = strip(text);
  const clean = (s: string) =>
    s
      .replace(/^(?:zu|zum|zur|über|für)\s+/i, '')
      .replace(/^(?:mein(?:e|en|em)?|unser(?:e|en|em)?|ein(?:e|en)?)\s+/i, '')
      .trim()
      .slice(0, 80);
  let m = t.match(/^(?:plan(?:e)?|planen wir|lass uns)\s+(?:mit mir\s+)?(.{3,80}?)(?:\s+(?:planen|durch))?$/i);
  if (m && /^(?:plan|lass uns .* planen|planen wir)/i.test(t) && !/lernplan|prüfung|klausur|examen/i.test(t)) return { topic: clean(m[1].replace(/\s+planen$/i, '')) };
  m = t.match(/^(?:starte?\s+(?:ein\s+)?)?projekt-?interview(?:\s+(.{3,80}))?$/i);
  if (m) return { topic: m[1] ? clean(m[1]) : 'mein Projekt' };
  m = t.match(/^hilf mir,?\s+(.{3,80}?)\s+zu planen$/i);
  if (m) return { topic: clean(m[1]) };
  return null;
}

export const isInterviewCancel = (text: string) => /^(?:abbrechen|abbruch|stopp?|interview (?:beenden|abbrechen)|beende das interview|lass(?:en wir)? das)$/i.test(strip(text));
export const isInterviewSkip = (text: string) => /^(?:überspringen|weiter|weiß (?:ich )?nicht|keine ahnung|nächste frage|später|egal|noch offen)$/i.test(strip(text));

/** Frage mit Nummer */
export const interviewQuestion = (i: number) => `Frage ${i + 1} von ${INTERVIEW_QUESTIONS.length}: ${INTERVIEW_QUESTIONS[i]}`;

/** Anweisung an die KI: Plan nur aus den Antworten, nichts erfinden */
export const INTERVIEW_SYSTEM =
  'Du schreibst aus den Antworten eines Interviews einen klaren, freundlichen Projektplan auf Deutsch. Format genau so:\n# Titel\n## Überschrift\nAbsatz in ganzen Sätzen.\n' +
  'Abschnitte in dieser Reihenfolge: Ziel, Zielgruppe, Angebot, Preis und Budget, Zeitplan und Schritte (Schritte als Liste mit „- “), Nächster Schritt, Offene Fragen. ' +
  'Erfinde NICHTS: keine Zahlen, Preise, Daten oder Namen, die nicht in den Antworten stehen. Fehlt eine Antwort, schreibe im Abschnitt „noch offen“ und nimm sie unter „Offene Fragen“ auf. ' +
  'Höchstens 400 Wörter. Keine Einleitung außerhalb des Formats.';

export function interviewUserText(topic: string, answers: string[]): string {
  return [`Projekt: ${topic}`, ...INTERVIEW_QUESTIONS.map((q, i) => `${q}\nAntwort: ${answers[i]?.trim() || '(übersprungen)'}`)].join('\n\n');
}

/** Ersatz ohne KI: die Antworten selbst als Abschnitte */
export function fallbackOutline(topic: string, answers: string[]): Outline {
  const open = SECTION.filter((_, i) => !answers[i]?.trim());
  const sections = SECTION.map((title, i) => ({ title, bullets: [answers[i]?.trim() || 'noch offen'], lists: [false] }));
  if (open.length) sections.push({ title: 'Offene Fragen', bullets: open.map((t) => t), lists: open.map(() => true) });
  return { title: `Projektplan: ${topic.charAt(0).toUpperCase() + topic.slice(1)}`, sections, template: 'business' };
}
