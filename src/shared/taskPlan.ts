// 0.81 (GitHub-Liste C, Ideen aus AutoGPT/SuperAGI – ohne deren Programme): Aufgaben in mehreren Schritten.
// Die KI schlägt 3–8 Schritte vor. Ein Schritt mit „JARVIS:“ ist ein Jarvis-Befehl, der erst nach „Ja“ oder Klick läuft
// (durch dieselben Sicherheitsprüfungen wie ein getippter Satz); alles andere machst du selbst und hakst es ab.
// Riskantes (senden, löschen, kaufen, bezahlen …) wird nie ein Jarvis-Schritt. Reine Logik (testbar).
import { isSafeRuleText } from './rules';

export interface PlanStep {
  text: string;
  /** Jarvis-Befehl (nur sichere), sonst Schritt für den Inhaber */
  command?: string;
  done: boolean;
}

export const PLAN_MAX_STEPS = 8;

/** „Hilf mir Schritt für Schritt bei meiner Bewerbung“ · „Mach einen Plan für meinen Umzug“ · „Plane mit mir die Prüfungsvorbereitung“ */
export function parsePlanCommand(text: string): { goal: string } | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[„“”"]/g, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const pats = [
    /^hilf mir schritt für schritt (?:bei|mit|für) (.+)$/i,
    /^(?:mach|mache|erstell(?:e)?) (?:mir )?einen (?:schritt-?für-?schritt-?)?plan (?:für|zu|zum|zur) (.+)$/i,
    /^plane? mit mir (.+)$/i,
    /^(?:schritt für schritt|in schritten)[,:]? (.+)$/i
  ];
  for (const p of pats) {
    const m = t.match(p);
    if (m) {
      const goal = m[1].trim();
      if (goal.length >= 3 && goal.length <= 160) return { goal };
    }
  }
  return null;
}

export const PLAN_SYSTEM =
  'Du bist HABIBI JARVIS, ein Assistent auf einem Windows-Laptop. Zerlege das Ziel des Nutzers in 3 bis 8 kurze, konkrete Schritte auf Deutsch, in sinnvoller Reihenfolge. ' +
  'Schreib jeden Schritt in eine eigene Zeile, beginnend mit „1.“, „2.“ usw. ' +
  'Wenn Jarvis einen Schritt selbst erledigen kann, hänge an die Zeile „ | JARVIS: <Befehl>“ an. Erlaubte Befehle (genau so formulieren): ' +
  '„Erinnere mich <wann> an <was>“, „Setz <was> auf die Einkaufsliste“, „Notiere <was>“, „Erstelle eine Präsentation über <Thema>“, ' +
  '„Erstelle ein Word-Dokument über <Thema>“, „Erstelle eine Excel-Tabelle für <was>“, „Schlag <Begriff> nach“, „Fass mir die Seite <Adresse> zusammen“, ' +
  '„Was steht heute in meinem Kalender?“, „Zeig meine neuen Mails“, „Frag mich ab zu <Thema>“. ' +
  'NIE als Jarvis-Befehl: etwas senden, löschen, kaufen, bezahlen, kündigen, hochladen, posten oder ausschalten – das macht der Nutzer selbst. ' +
  'Keine medizinischen Dosierungen, keine Rechts- oder Steuerberatung im Einzelfall. Keine Einleitung, kein Schluss – nur die Schritte.';

const SELF_COMMAND = /^(?:notiere|erinnere mich|setz(?:e)? .+ auf die (?:einkaufs)?liste|erstelle eine (?:präsentation|excel-tabelle|word-dokument)|erstelle ein word-dokument|schlag(?:e)? .+ nach|frag mich ab zu|fass mir die seite)/i;

/** KI-Antwort → Schritte (Nummerierung, Aufzählungszeichen; unsichere Jarvis-Befehle werden zu normalen Schritten) */
export function parsePlanSteps(raw: string): PlanStep[] {
  const steps: PlanStep[] = [];
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    const m = line.match(/^\s*(?:\d+[.)]|[-*•])\s+(.+)$/);
    if (!m) continue;
    let text = m[1].replace(/\*\*/g, '').trim();
    let command: string | undefined;
    const j = text.match(/^(.*?)\s*\|\s*JARVIS\s*:\s*(.+)$/i);
    if (j) {
      text = j[1].trim();
      const c = j[2].replace(/[„“”"]/g, '').trim();
      if (c.length >= 4 && c.length <= 160 && isSafeRuleText(c)) command = c;
    }
    // kleine Offline-KI vergisst „| JARVIS:“ – ein Schritt, der selbst wie ein erlaubter Jarvis-Befehl klingt, wird einer
    if (!command && SELF_COMMAND.test(text) && isSafeRuleText(text) && text.length <= 160) command = text.replace(/[.!]+$/, '');
    text = text.replace(/[.!]+$/, '').trim();
    if (text.length < 3) text = command ?? '';
    if (!text || text.length > 220) continue;
    steps.push({ text, ...(command ? { command } : {}), done: false });
    if (steps.length >= PLAN_MAX_STEPS) break;
  }
  return steps;
}

/** Nächster offener Schritt (Index) oder -1 */
export const nextStep = (steps: PlanStep[]) => steps.findIndex((s) => !s.done);

/** Ansage für einen Schritt */
export function stepPrompt(steps: PlanStep[], i: number): string {
  const s = steps[i];
  if (!s) return 'Alle Schritte sind erledigt. Gut gemacht!';
  return s.command
    ? `Schritt ${i + 1}: ${s.text}. Das kann ich für dich machen. Soll ich? Sag Ja oder Nein.`
    : `Schritt ${i + 1}: ${s.text}. Das machst du selbst. Sag „erledigt“, wenn du fertig bist.`;
}

/** „erledigt“ · „fertig“ · „nächster Schritt“ · „weiter“ */
export function isStepDone(text: string): boolean {
  return /^(?:(?:schritt )?erledigt|fertig|hab ich|habe ich gemacht|nächster schritt|weiter)$/i.test(text.replace(/^(?:jarvis[,.!:]?\s*)/i, '').replace(/[?.!]+$/, '').trim());
}
