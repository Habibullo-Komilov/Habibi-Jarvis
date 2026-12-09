/**
 * Lernspiele-Stationen (Phase 8, v1.3.0) für Habibi Jarvis.
 * Vier Übungs-Stationen für die Pflegeausbildung: Blutdruck messen
 * (Reihenfolge), Hypoglykämie-Symptome erkennen, Händedesinfektion
 * (Reihenfolge) und der FAST-Test. Reine Logik (testbar) – die
 * Anzeige macht der Renderer. Ehrlich: Das sind Übungen zum Lernen,
 * sie ersetzen keine Ausbildung und keine Praxisanleitung. Im
 * echten Notfall gilt immer: 112 wählen und Fachpersonal holen.
 */

export type GameStationId = 'blutdruck-messen' | 'hypo-symptome' | 'haendedesinfektion' | 'fast-test';

export type GameTaskKind = 'order' | 'single' | 'multi';

export interface GameOption {
  id: string;
  label: string;
}

export interface GameTask {
  id: string;
  kind: GameTaskKind;
  prompt: string;
  /** Bei „order“: die zu ordnenden Schritte (gemischt). Bei „single“/„multi“: Auswahlmöglichkeiten. */
  options: GameOption[];
}

export interface GameStation {
  id: GameStationId;
  title: string;
  description: string;
  taskCount: number;
  source: string;
}

export interface StationRun {
  stationId: GameStationId;
  title: string;
  instructions: string;
  tasks: GameTask[];
  source: string;
}

export interface TaskFeedback {
  taskId: string;
  correct: boolean;
  points: number;
  maxPoints: number;
  explanation: string;
}

export interface StationResult {
  stationId: GameStationId;
  points: number;
  maxPoints: number;
  percent: number;
  feedback: TaskFeedback[];
  summary: string;
  source: string;
}

export interface GameProgress {
  totalPoints: number;
  maxPoints: number;
  percent: number;
  level: number;
  levelLabel: string;
  stationsPlayed: number;
  note: string;
}

export const GAME_NOTE: string =
  'Übung zum Lernen – ersetzt keine Ausbildung und keine Praxisanleitung. Im echten Notfall: 112 wählen und Fachpersonal holen.';

const SOURCE: string =
  'Lehrbuch-Wissen, allgemein (Pflegeausbildung) – prüfe die genaue Reihenfolge in deinem Lehrbuch und an deiner Station.';

interface StationDef {
  id: GameStationId;
  title: string;
  description: string;
  instructions: string;
  tasks: GameTask[];
  /** Richtige Reihenfolge je „order“-Aufgabe (Option-IDs). */
  orderAnswers: Record<string, string[]>;
  /** Richtige Option je „single“-Aufgabe. */
  singleAnswers: Record<string, string>;
  /** Richtige Optionen je „multi“-Aufgabe. */
  multiAnswers: Record<string, string[]>;
  explanations: Record<string, string>;
}

const STATIONS: StationDef[] = [
  {
    id: 'blutdruck-messen',
    title: 'Blutdruck messen',
    description: 'Bringe die Schritte der Blutdruckmessung in die richtige Reihenfolge.',
    instructions: 'Tippe die Schritte in der Reihenfolge an, in der du sie ausführen würdest.',
    tasks: [
      {
        id: 'rr-reihenfolge',
        kind: 'order',
        prompt: 'In welcher Reihenfolge misst du den Blutdruck korrekt?',
        options: [
          { id: 'manschette', label: 'Passende Manschette am Oberarm anlegen (Arm auf Herzhöhe)' },
          { id: 'dokumentieren', label: 'Werte dokumentieren und Auffälligkeiten dem Fachpersonal melden' },
          { id: 'haende', label: 'Hände desinfizieren und Material vorbereiten' },
          { id: 'ablesen', label: 'Manschette langsam ablassen und systolischen/diastolischen Wert ablesen' },
          { id: 'ruhe', label: 'Person 5 Minuten ruhen lassen und Ablauf erklären' },
          { id: 'aufpumpen', label: 'Manschette aufpumpen, bis der Puls nicht mehr tastbar ist – dann noch etwas weiter' },
        ],
      },
    ],
    orderAnswers: {
      'rr-reihenfolge': ['haende', 'ruhe', 'manschette', 'aufpumpen', 'ablesen', 'dokumentieren'],
    },
    singleAnswers: {},
    multiAnswers: {},
    explanations: {
      'rr-reihenfolge':
        'Richtig ist: Hygiene und Material → Ruhephase und Erklärung → Manschette anlegen (Arm auf Herzhöhe) → aufpumpen → langsam ablassen und ablesen → dokumentieren und Auffälligkeiten melden. Ruhe und Herzhöhe verhindern falsche Werte.',
    },
  },
  {
    id: 'hypo-symptome',
    title: 'Hypoglykämie erkennen',
    description: 'Erkenne die typischen Anzeichen einer Unterzuckerung und das richtige Vorgehen in der Übung.',
    instructions: 'Wähle alle passenden Symptome aus und beantworte die Fragen.',
    tasks: [
      {
        id: 'hypo-symptome-auswahl',
        kind: 'multi',
        prompt: 'Welche Anzeichen passen zu einer Hypoglykämie (Unterzuckerung)? Wähle alle passenden aus.',
        options: [
          { id: 'schwitzen', label: 'Kaltes Schwitzen' },
          { id: 'zittern', label: 'Zittern' },
          { id: 'fieber', label: 'Fieber über 39 °C' },
          { id: 'heisshunger', label: 'Heißhunger' },
          { id: 'husten', label: 'Trockener Husten' },
          { id: 'herzklopfen', label: 'Herzklopfen und Unruhe' },
          { id: 'blaesse', label: 'Blässe' },
        ],
      },
      {
        id: 'hypo-erster-schritt',
        kind: 'single',
        prompt: 'Übungsszenario: Ein wacher Patient mit Diabetes schwitzt und zittert. Was ist der wichtigste nächste Schritt?',
        options: [
          { id: 'messen', label: 'Blutzucker messen (nach Stationsstandard) und Fachpersonal informieren' },
          { id: 'abwarten', label: 'Abwarten, ob es von selbst besser wird' },
          { id: 'insulin', label: 'Insulin geben' },
        ],
      },
      {
        id: 'hypo-bewusstlos',
        kind: 'single',
        prompt: 'Übungsszenario: Der Patient ist bewusstlos. Was gilt?',
        options: [
          { id: 'notruf', label: '112 wählen, nichts in den Mund geben, stabile Seitenlage und beobachten' },
          { id: 'saft', label: 'Saft in den Mund geben' },
          { id: 'alleine', label: 'Den Patienten allein lassen und später wiederkommen' },
        ],
      },
    ],
    orderAnswers: {},
    singleAnswers: {
      'hypo-erster-schritt': 'messen',
      'hypo-bewusstlos': 'notruf',
    },
    multiAnswers: {
      'hypo-symptome-auswahl': ['schwitzen', 'zittern', 'heisshunger', 'herzklopfen', 'blaesse'],
    },
    explanations: {
      'hypo-symptome-auswahl':
        'Typisch für eine Unterzuckerung sind kaltes Schwitzen, Zittern, Heißhunger, Herzklopfen/Unruhe und Blässe. Fieber und Husten gehören nicht zu den klassischen Hypo-Anzeichen.',
      'hypo-erster-schritt':
        'Zuerst messen (nach Stationsstandard) und Fachpersonal informieren – nur so weißt du sicher, ob es eine Unterzuckerung ist. Insulin würde den Blutzucker weiter senken und wäre hier falsch.',
      'hypo-bewusstlos':
        'Bei Bewusstlosigkeit: 112 wählen, nichts in den Mund geben (Erstickungsgefahr), stabile Seitenlage, Atmung beobachten, bis Hilfe da ist.',
    },
  },
  {
    id: 'haendedesinfektion',
    title: 'Händedesinfektion',
    description: 'Bringe die sechs Schritte der hygienischen Händedesinfektion in die richtige Reihenfolge.',
    instructions: 'Tippe die Schritte in der richtigen Reihenfolge an. Denke an die Einwirkzeit (in der Regel 30 Sekunden).',
    tasks: [
      {
        id: 'hd-reihenfolge',
        kind: 'order',
        prompt: 'In welcher Reihenfolge desinfizierst du deine Hände?',
        options: [
          { id: 'daumen', label: 'Daumen mit der anderen Hand umfassen und reiben' },
          { id: 'handflaechen', label: 'Handfläche auf Handfläche reiben' },
          { id: 'fingerspitzen', label: 'Fingerspitzen in der anderen Handfläche kreisen' },
          { id: 'handruecken', label: 'Handfläche über den Handrücken der anderen Hand reiben' },
          { id: 'fingerknoechel', label: 'Fingerknöchel in der anderen Handfläche reiben' },
          { id: 'finger-verschraenkt', label: 'Handflächen mit verschränkten Fingern reiben' },
        ],
      },
    ],
    orderAnswers: {
      'hd-reihenfolge': ['handflaechen', 'handruecken', 'finger-verschraenkt', 'fingerknoechel', 'daumen', 'fingerspitzen'],
    },
    singleAnswers: {},
    multiAnswers: {},
    explanations: {
      'hd-reihenfolge':
        'Die sechs Schritte: Handflächen → Handrücken → verschränkte Finger → Fingerknöchel → Daumen → Fingerspitzen. Genug Desinfektionsmittel nehmen, alle Flächen benetzen und die Einwirkzeit (in der Regel 30 Sekunden) einhalten – Hände nicht abtrocknen.',
    },
  },
  {
    id: 'fast-test',
    title: 'FAST-Test',
    description: 'Ordne die Buchstaben des FAST-Tests richtig zu – er hilft, einen Schlaganfall schnell zu erkennen.',
    instructions: 'Beantworte jede Frage. Denke daran: Bei Verdacht auf Schlaganfall zählt jede Minute – 112 wählen.',
    tasks: [
      {
        id: 'fast-f',
        kind: 'single',
        prompt: 'Wofür steht das „F“ im FAST-Test?',
        options: [
          { id: 'face', label: 'Face – hängt ein Mundwinkel oder eine Gesichtshälfte?' },
          { id: 'finger', label: 'Finger – kann die Person die Finger bewegen?' },
          { id: 'fuss', label: 'Fuß – kann die Person laufen?' },
        ],
      },
      {
        id: 'fast-a',
        kind: 'single',
        prompt: 'Wofür steht das „A“ im FAST-Test?',
        options: [
          { id: 'arms', label: 'Arms – sinkt ein Arm ab, wenn beide Arme gehoben werden?' },
          { id: 'atmung', label: 'Atmung – atmet die Person normal?' },
          { id: 'augen', label: 'Augen – sind beide Augen offen?' },
        ],
      },
      {
        id: 'fast-s',
        kind: 'single',
        prompt: 'Wofür steht das „S“ im FAST-Test?',
        options: [
          { id: 'speech', label: 'Speech – ist die Sprache verwaschen oder unverständlich?' },
          { id: 'sehen', label: 'Sehen – sieht die Person alles klar?' },
          { id: 'schlaf', label: 'Schlaf – ist die Person müde?' },
        ],
      },
      {
        id: 'fast-t',
        kind: 'single',
        prompt: 'Wofür steht das „T“ im FAST-Test?',
        options: [
          { id: 'time', label: 'Time – Zeit ist entscheidend: sofort 112 wählen' },
          { id: 'temperatur', label: 'Temperatur – Fieber messen' },
          { id: 'trinken', label: 'Trinken – Wasser geben' },
        ],
      },
    ],
    orderAnswers: {},
    singleAnswers: {
      'fast-f': 'face',
      'fast-a': 'arms',
      'fast-s': 'speech',
      'fast-t': 'time',
    },
    multiAnswers: {},
    explanations: {
      'fast-f': 'F = Face (Gesicht): Person lächeln lassen – hängt ein Mundwinkel, ist das ein Warnzeichen.',
      'fast-a': 'A = Arms (Arme): Beide Arme heben lassen – sinkt einer ab, ist das ein Warnzeichen.',
      'fast-s': 'S = Speech (Sprache): Einen einfachen Satz nachsprechen lassen – verwaschene Sprache ist ein Warnzeichen.',
      'fast-t': 'T = Time (Zeit): Bei einem Warnzeichen sofort 112 wählen. Beim Schlaganfall zählt jede Minute.',
    },
  },
];

function stationDef(id: GameStationId): StationDef | undefined {
  return STATIONS.find((s) => s.id === id);
}

/** Alle Spiel-Stationen als Übersicht. */
export function gameStations(): GameStation[] {
  return STATIONS.map((s) => ({
    id: s.id,
    title: s.title,
    description: s.description,
    taskCount: s.tasks.length,
    source: SOURCE,
  }));
}

/**
 * Startet eine Station: Aufgaben ohne Lösungen (die bleiben intern,
 * bis answerStation auswertet). Unbekannte Station → null.
 */
export function startStation(id: GameStationId): StationRun | null {
  const def = stationDef(id);
  if (!def) return null;
  return {
    stationId: def.id,
    title: def.title,
    instructions: def.instructions,
    tasks: def.tasks.map((t) => ({ ...t, options: t.options.map((o) => ({ ...o })) })),
    source: SOURCE,
  };
}

function scoreOrder(task: GameTask, expected: string[], given: string[]): { points: number; maxPoints: number; correct: boolean } {
  const maxPoints = expected.length;
  let points = 0;
  for (let i = 0; i < expected.length; i++) {
    if (given[i] === expected[i]) points++;
  }
  return { points, maxPoints, correct: points === maxPoints };
}

function scoreMulti(expected: string[], given: string[]): { points: number; maxPoints: number; correct: boolean } {
  const expectedSet = new Set(expected);
  const givenSet = new Set(given);
  let hits = 0;
  let wrong = 0;
  for (const g of givenSet) {
    if (expectedSet.has(g)) hits++;
    else wrong++;
  }
  const points = Math.max(0, hits - wrong);
  return { points, maxPoints: expected.length, correct: hits === expected.length && wrong === 0 };
}

/**
 * Wertet eine Station aus: Punkte je Aufgabe plus ehrliches Feedback
 * mit Erklärung. Antworten: je Aufgabe eine Option-ID („single“),
 * eine Liste in gewählter Reihenfolge („order“) oder eine Liste der
 * gewählten Optionen („multi“). Fehlende Antworten geben 0 Punkte.
 */
export function answerStation(id: GameStationId, answers: Record<string, string | string[]>): StationResult | null {
  const def = stationDef(id);
  if (!def) return null;
  const feedback: TaskFeedback[] = [];
  let points = 0;
  let maxPoints = 0;

  for (const task of def.tasks) {
    const raw = answers?.[task.id];
    let scored: { points: number; maxPoints: number; correct: boolean };
    if (task.kind === 'order') {
      const given = Array.isArray(raw) ? raw : [];
      scored = scoreOrder(task, def.orderAnswers[task.id] ?? [], given);
    } else if (task.kind === 'multi') {
      const given = Array.isArray(raw) ? raw : raw ? [raw] : [];
      scored = scoreMulti(def.multiAnswers[task.id] ?? [], given);
    } else {
      const given = typeof raw === 'string' ? raw : '';
      const ok = given !== '' && given === def.singleAnswers[task.id];
      scored = { points: ok ? 1 : 0, maxPoints: 1, correct: ok };
    }
    points += scored.points;
    maxPoints += scored.maxPoints;
    feedback.push({
      taskId: task.id,
      correct: scored.correct,
      points: scored.points,
      maxPoints: scored.maxPoints,
      explanation: def.explanations[task.id] ?? '',
    });
  }

  const percent = maxPoints === 0 ? 0 : Math.round((points / maxPoints) * 100);
  const summary =
    percent >= 90
      ? `Stark! ${points} von ${maxPoints} Punkten bei „${def.title}“. ${GAME_NOTE}`
      : percent >= 60
        ? `Gut unterwegs: ${points} von ${maxPoints} Punkten bei „${def.title}“. Lies die Erklärungen und versuche es noch einmal. ${GAME_NOTE}`
        : `${points} von ${maxPoints} Punkten bei „${def.title}“. Kein Problem – lies die Erklärungen in Ruhe und übe die Station noch einmal. ${GAME_NOTE}`;
  return { stationId: def.id, points, maxPoints, percent, feedback, summary, source: SOURCE };
}

/**
 * Gesamt-Fortschritt über mehrere Stationen: Punkte, Prozent und ein
 * Spiel-Level. Ehrlich: Das Level zeigt nur deinen Spielstand,
 * keine echte Qualifikation.
 */
export function gameProgress(results: { stationId: GameStationId; points: number; maxPoints: number }[]): GameProgress {
  const list = results ?? [];
  const totalPoints = list.reduce((sum, r) => sum + Math.max(0, r.points || 0), 0);
  const maxPoints = list.reduce((sum, r) => sum + Math.max(0, r.maxPoints || 0), 0);
  const percent = maxPoints === 0 ? 0 : Math.round((totalPoints / maxPoints) * 100);
  const played = new Set(list.map((r) => r.stationId)).size;
  let level = 1;
  let levelLabel = 'Starter';
  if (percent >= 90 && played >= 3) {
    level = 4;
    levelLabel = 'Spiel-Profi';
  } else if (percent >= 70) {
    level = 3;
    levelLabel = 'Sicher unterwegs';
  } else if (percent >= 40) {
    level = 2;
    levelLabel = 'Am Üben';
  }
  return {
    totalPoints,
    maxPoints,
    percent,
    level,
    levelLabel,
    stationsPlayed: played,
    note: 'Das Level zeigt nur deinen Spielstand in der Übung – keine echte Qualifikation. Ersetzt keine Ausbildung.',
  };
}
