// 0.95 (Phase 3A): Notfall-Ablauf – ruhige Schritt-für-Schritt-Führung in kurzen Sätzen.
// Reine Logik (testbar); die große Notfall-Ansicht steht in components/EmergencyFlow.tsx.
// Jarvis ersetzt NIE den Notruf: Die 112 ruft immer ein Mensch an, die Leitstelle leitet an.
// Die Erste-Hilfe-Schritte hier sind bewusst kurz und allgemein (Prüfen–Rufen–Drücken,
// Druckverband, Seitenlage) und verweisen immer auf die Anweisungen der Leitstelle.

import { parseModeCommand } from './hudMode';

/** Notfall-Stimme: langsamer und deutlich (Piper length_scale größer = langsamer) */
export const EMERGENCY_LENGTH_SCALE = 1.35;

export type EmergencyStepId = 'call112' | 'location' | 'conscious' | 'breathing' | 'bleeding' | 'cpr' | 'wait';

export interface EmergencyAnswers {
  /** 112 angerufen (oder Anruf läuft)? */
  called112?: boolean;
  conscious?: boolean;
  breathing?: boolean;
  bleeding?: boolean;
}

export interface EmergencyState {
  active: boolean;
  /** Testmodus: Ablauf zeigen, aber NIE wirklich anrufen */
  testMode: boolean;
  step: EmergencyStepId;
  answers: EmergencyAnswers;
  startedAt: number;
}

export const emergencyStart = (testMode: boolean, now = Date.now()): EmergencyState => ({
  active: true,
  testMode,
  step: 'call112',
  answers: {},
  startedAt: now
});

export const EMERGENCY_END: EmergencyState = { active: false, testMode: false, step: 'call112', answers: {}, startedAt: 0 };

/** Kurze, ruhige Sätze zum Vorlesen (Notfall-Stimme) und Anzeigen */
export const EMERGENCY_TEXTS: Record<EmergencyStepId, { title: string; spoken: string; hint: string }> = {
  call112: {
    title: 'Schritt 1: Ruf die 112 an',
    spoken: 'Bleib ruhig. Ich bin bei dir. Ruf jetzt die 112 an.',
    hint: 'Sag der Leitstelle: Wo du bist. Was passiert ist. Wie viele Personen betroffen sind. Lege nicht auf – die Leitstelle stellt Rückfragen.'
  },
  location: {
    title: 'Schritt 2: Wo bist du?',
    spoken: 'Sag der Leitstelle genau, wo du bist. Die Adresse steht groß auf dem Bildschirm.',
    hint: 'Lies die Adresse unten laut vor. Wenn du sie nicht kennst: Sag Straßenname, Hausnummer oder ein bekanntes Gebäude in der Nähe.'
  },
  conscious: {
    title: 'Schritt 3: Reagiert die Person?',
    spoken: 'Sprich die Person laut an. Rüttle sanft an den Schultern. Reagiert sie?',
    hint: 'Reagiert sie nicht, ist sie bewusstlos. Dann sofort die Atmung prüfen (nächster Schritt).'
  },
  breathing: {
    title: 'Schritt 4: Atmet die Person normal?',
    spoken: 'Schau auf die Brust. Hebt und senkt sie sich normal? Atmet die Person normal?',
    hint: 'Atmet sie nicht normal: sofort Herzdruckmassage. Ich gebe dir den Takt. Folge den Anweisungen der Leitstelle.'
  },
  bleeding: {
    title: 'Schritt 5: Blutet die Person stark?',
    spoken: 'Blutet die Person stark? Dann drücke fest auf die Wunde.',
    hint: 'Mit einem sauberen Tuch oder Verband direkt auf die Wunde drücken. Nicht loslassen. Verletzten Teil hochhalten, wenn es geht.'
  },
  cpr: {
    title: 'Herzdruckmassage',
    spoken: 'Drücke jetzt im Takt fest in die Mitte der Brust. Ich zähle mit. Folge den Anweisungen der Leitstelle.',
    hint: 'Person auf harter Unterlage. Handballen in die Mitte der Brust, Arme gestreckt. Fest drücken, nach jedem Druck ganz entlasten. Nicht aufhören, bis Hilfe da ist oder die Person normal atmet. Folge den Anweisungen der Leitstelle.'
  },
  wait: {
    title: 'Bleib bei der Person',
    spoken: 'Gut gemacht. Bleib bei der Person. Sprich ruhig mit ihr. Der Rettungsdienst ist unterwegs.',
    hint: 'Person warm halten (Decke/Jacke). Atmung immer wieder prüfen. Ändert sich etwas: der Leitstelle sagen. Folge den Anweisungen der Leitstelle.'
  }
};

/** Fester Hinweis in jeder Notfall-Ansicht */
export const EMERGENCY_LEITSTELLE_HINT = 'Folge den Anweisungen der Leitstelle. Jarvis ersetzt keinen Notruf.';

/**
 * Antwort verarbeiten → nächster Schritt (reine Zustandsmaschine).
 * Ablauf: 112 → Standort → Bewusstsein → Atmung (nein → CPR) → Blutung → Warten.
 * Bei Bewusstsein=ja geht es direkt zur Blutungs-Frage (Atmung ist dann vorhanden).
 */
export function emergencyNext(st: EmergencyState, patch: EmergencyAnswers): EmergencyState {
  const answers = { ...st.answers, ...patch };
  let step: EmergencyStepId = st.step;
  switch (st.step) {
    case 'call112':
      step = 'location';
      break;
    case 'location':
      step = 'conscious';
      break;
    case 'conscious':
      step = answers.conscious ? 'bleeding' : 'breathing';
      break;
    case 'breathing':
      step = answers.breathing ? 'bleeding' : 'cpr';
      break;
    case 'bleeding':
      step = 'wait';
      break;
    case 'cpr':
      step = answers.breathing ? 'bleeding' : 'cpr';
      break;
    case 'wait':
      step = 'wait';
      break;
  }
  return { ...st, answers, step };
}

export type EmergencyVoiceAnswer = 'yes' | 'no' | 'end' | 'cpr' | null;

/** Gesprochene Antworten im Notfall-Ablauf: „Ja“, „Nein“, „Alles gut“ (beendet), „Wiederbelebung“ */
export function parseEmergencyAnswer(text: string): EmergencyVoiceAnswer {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t || t.length > 60) return null;
  if (/^(alles gut|alles okay|alles ok|entwarnung|notfall aus|beenden|stopp|stop|abbrechen)$/.test(t)) return 'end';
  if (/^(wiederbelebung|reanimation|herzdruckmassage|takt starten|takt an)$/.test(t)) return 'cpr';
  if (/^(ja|jawohl|genau|stimmt|richtig|sie atmet|atmet|sie reagiert|reagiert|ja sie atmet|ja sie reagiert|angerufen|habe angerufen|112 angerufen|ja angerufen)$/.test(t)) return 'yes';
  if (/^(nein|nein sie atmet nicht|atmet nicht|sie atmet nicht|reagiert nicht|sie reagiert nicht|keine atmung|nicht angerufen|noch nicht)$/.test(t)) return 'no';
  return null;
}

/**
 * Startet der Satz den Notfall-Ablauf? „Notfall“/„Notruf“ (über parseModeCommand) oder
 * ein kurzes „Hilfe“/„Hilf mir“/„Ich brauche Hilfe“. Lange Sätze lösen nie aus.
 */
export function isEmergencyStartCommand(text: string): boolean {
  if (parseModeCommand(text) === 'alarm') return true;
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!t || t.length > 40) return false;
  return /^(hilfe|hilf mir|ich brauche hilfe|notruf|ruf die 112|ruf den notruf|112 anrufen|notfall hilfe|hilfe notfall)$/.test(t);
}

/** Im Notfall wird die Prüf-Karte übersprungen (Tempo): Sprachantworten gehen direkt durch */
export const skipReviewInEmergency = (st: Pick<EmergencyState, 'active'> | null | undefined): boolean => st?.active === true;

export interface TrustedMessageInput {
  userName: string;
  /** Notfall-Adresse aus den Einstellungen (kann leer sein) */
  address: string;
  /** Ort (z. B. Beispielstadt) */
  place: string;
  answers: EmergencyAnswers;
  testMode: boolean;
}

/** Nachricht an die Vertrauensperson vorbereiten (gesendet wird nur per Knopf – oder kopiert) */
export function buildTrustedMessage(i: TrustedMessageInput): string {
  const where = [i.address.trim(), i.place.trim()].filter(Boolean).join(', ') || 'meinem Standort';
  const parts: string[] = [`Hallo, hier ist ${i.userName || 'Jarvis'}. Ich brauche Hilfe. Es ist ein Notfall.`];
  parts.push(`Ich bin hier: ${where}.`);
  if (i.answers.called112) parts.push('Die 112 ist angerufen.');
  if (i.answers.conscious === false) parts.push('Eine Person ist bewusstlos.');
  if (i.answers.breathing === false) parts.push('Sie atmet nicht normal – Wiederbelebung läuft.');
  if (i.answers.bleeding) parts.push('Es gibt eine starke Blutung.');
  parts.push('Bitte komm her oder ruf mich sofort an.');
  if (i.testMode) parts.unshift('[TEST – kein echter Notfall]');
  return parts.join(' ');
}

/** Standort-Zeile für die Leitstelle: Adresse (Einstellungen) + Ort, sonst ehrlich „nicht eingetragen“ */
export function emergencyLocationLine(address: string, place: string): string {
  const a = address.trim();
  const p = place.trim();
  if (a && p) return `${a}, ${p}`;
  if (a) return a;
  if (p) return `${p} (genaue Adresse nicht eingetragen – bitte in den Einstellungen eintragen)`;
  return 'Adresse nicht eingetragen – bitte in den Einstellungen eintragen oder der Leitstelle Straßenname und Hausnummer sagen.';
}
