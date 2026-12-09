/**
 * Simulations-Modelle (Phase 8, v1.3.0) für Habibi Jarvis.
 * Reine Mathematik für drei Lern-Simulationen: Blutkreislauf,
 * Atmung und Blutdruck. Der Renderer animiert die Werte als
 * Canvas/SVG. Ehrlich: Das sind vereinfachte Lernmodelle zum
 * Verstehen – keine Messgeräte, keine Diagnosen, keine
 * medizinischen Ratschläge an echte Patienten. Ersetzt keine
 * Ausbildung; echte Werte immer mit Fachpersonal besprechen.
 */

export type SimulationKind = 'kreislauf' | 'atmung' | 'blutdruck';

export interface CirculationState {
  phase: 'systole' | 'diastole';
  /** Fortschritt im ganzen Herzzyklus (0 bis unter 1). */
  cycleProgress: number;
  /** Fortschritt in der aktuellen Phase (0 bis 1). */
  phaseProgress: number;
  /** Herzgröße für die Animation (1 = Ruhe, größer = zusammengezogen). */
  heartScale: number;
  /** Fluss-Stärke (0–1): in der Systole am stärksten. */
  flowStrength: number;
  /** Positionen der Blut-Partikel auf dem Kreislauf (je 0 bis unter 1). */
  particles: number[];
  bpm: number;
}

export interface BreathingState {
  phase: 'einatmen' | 'ausatmen';
  /** Fortschritt im Atemzyklus (0 bis unter 1). */
  cycleProgress: number;
  /** Lungenvolumen für die Animation (0 = leer, 1 = voll). */
  volume: number;
  ratePerMin: number;
}

export type BloodPressureCategory =
  | 'niedrig'
  | 'optimal'
  | 'normal'
  | 'hochnormal'
  | 'hypertonie-grad-1'
  | 'hypertonie-grad-2'
  | 'hypertonie-grad-3'
  | 'ungueltig';

export interface BloodPressureModel {
  valid: boolean;
  category: BloodPressureCategory;
  /** Deutsche Bezeichnung der Kategorie. */
  label: string;
  systolic: number;
  diastolic: number;
  /** Pulsdruck = systolisch − diastolisch (mmHg). */
  pulsePressure: number;
  /** Mittlerer arterieller Druck (MAP), gerundet (mmHg). */
  meanArterialPressure: number;
  /** Ehrlicher Lern-Hinweis (steht immer dabei). */
  note: string;
}

export interface SimulationQuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  source: string;
}

export const SIMULATION_NOTE: string =
  'Lernmodell, keine Diagnose: Diese Simulation vereinfacht den Körper zum Üben. Echte Messwerte und Beschwerden immer mit Fachpersonal besprechen – im Notfall 112.';

const QUIZ_SOURCE: string =
  'Lehrbuch-Wissen, allgemein (Pflegeausbildung) – prüfe die genaue Formulierung in deinem Lehrbuch.';

function clamp(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function frac(x: number): number {
  return x - Math.floor(x);
}

/** Sanfte Kurve 0→1→0-Anstieg (Sinus), für weiche Animationen. */
function smooth01(x: number): number {
  return (1 - Math.cos(Math.PI * clamp(x, 0, 1, 0))) / 2;
}

const SYSTOLE_SHARE = 0.35;
const PARTICLE_COUNT = 8;

/**
 * Blutkreislauf-Zustand zur Zeit t (Sekunden) bei gegebener Herzfrequenz.
 * Die Systole (Auswurfphase) nimmt etwa 35 % des Zyklus ein, die
 * Diastole (Füllungsphase) den Rest. Partikel laufen in der Systole
 * schneller – vereinfacht, aber zum Lernen anschaulich.
 */
export function circulationState(t: number, bpm: number): CirculationState {
  const safeBpm = clamp(bpm, 30, 200, 72);
  const safeT = Number.isFinite(t) && t > 0 ? t : 0;
  const cycleSeconds = 60 / safeBpm;
  const cycleProgress = frac(safeT / cycleSeconds);
  const inSystole = cycleProgress < SYSTOLE_SHARE;
  const phaseProgress = inSystole
    ? cycleProgress / SYSTOLE_SHARE
    : (cycleProgress - SYSTOLE_SHARE) / (1 - SYSTOLE_SHARE);
  // Herz zieht sich in der Systole zusammen (wird in der Animation kleiner
  // gezeichnet wirkt „gepresst“ – hier als Skalierung über 1 für den Puls).
  const heartScale = inSystole ? 1 + 0.18 * Math.sin(Math.PI * phaseProgress) : 1 + 0.04 * Math.sin(Math.PI * phaseProgress);
  const flowStrength = inSystole ? 0.4 + 0.6 * Math.sin(Math.PI * phaseProgress) : 0.15 + 0.1 * (1 - phaseProgress);
  // Partikel: Grundlauf plus Systolen-Schub, Positionen immer 0 bis unter 1.
  const travel = safeT / cycleSeconds;
  const boost = inSystole ? 0.08 * phaseProgress : 0.08;
  const particles = Array.from({ length: PARTICLE_COUNT }, (_, i) => frac(i / PARTICLE_COUNT + travel * 0.25 + boost));
  return {
    phase: inSystole ? 'systole' : 'diastole',
    cycleProgress,
    phaseProgress,
    heartScale,
    flowStrength,
    particles,
    bpm: safeBpm,
  };
}

const INHALE_SHARE = 0.4;

/**
 * Atmungs-Zustand zur Zeit t (Sekunden) bei gegebener Atemfrequenz.
 * Einatmen nimmt etwa 40 % des Zyklus ein (Lunge füllt sich),
 * Ausatmen etwa 60 % (Lunge leert sich) – vereinfachtes Lernmodell.
 */
export function breathingState(t: number, ratePerMin: number): BreathingState {
  const safeRate = clamp(ratePerMin, 4, 40, 14);
  const safeT = Number.isFinite(t) && t > 0 ? t : 0;
  const cycleSeconds = 60 / safeRate;
  const cycleProgress = frac(safeT / cycleSeconds);
  const inhaling = cycleProgress < INHALE_SHARE;
  const volume = inhaling
    ? smooth01(cycleProgress / INHALE_SHARE)
    : 1 - smooth01((cycleProgress - INHALE_SHARE) / (1 - INHALE_SHARE));
  return {
    phase: inhaling ? 'einatmen' : 'ausatmen',
    cycleProgress,
    volume,
    ratePerMin: safeRate,
  };
}

/** Stufe eines Einzelwerts nach den üblichen Schwellen (0 = optimal … 5 = Grad 3). */
function systolicBand(v: number): number {
  if (v < 120) return 0;
  if (v < 130) return 1;
  if (v < 140) return 2;
  if (v < 160) return 3;
  if (v < 180) return 4;
  return 5;
}

function diastolicBand(v: number): number {
  if (v < 80) return 0;
  if (v < 85) return 1;
  if (v < 90) return 2;
  if (v < 100) return 3;
  if (v < 110) return 4;
  return 5;
}

const BAND_RESULT: { category: BloodPressureCategory; label: string }[] = [
  { category: 'optimal', label: 'Optimal (unter 120/80)' },
  { category: 'normal', label: 'Normal (120–129 / 80–84)' },
  { category: 'hochnormal', label: 'Hochnormal / erhöht (130–139 / 85–89)' },
  { category: 'hypertonie-grad-1', label: 'Hypertonie Grad 1 (140–159 / 90–99)' },
  { category: 'hypertonie-grad-2', label: 'Hypertonie Grad 2 (160–179 / 100–109)' },
  { category: 'hypertonie-grad-3', label: 'Hypertonie Grad 3 (ab 180 / ab 110)' },
];

/**
 * Blutdruck-Lernmodell: ordnet systolischen/diastolischen Wert in die
 * üblichen Kategorien ein (die höhere der beiden Stufen zählt) und
 * berechnet Pulsdruck und MAP. Ungültige Eingaben (z. B. systolisch
 * nicht größer als diastolisch) werden ehrlich als „ungueltig“
 * gemeldet statt falsch einsortiert.
 */
export function bloodPressureModel(systolic: number, diastolic: number): BloodPressureModel {
  const valid =
    Number.isFinite(systolic) &&
    Number.isFinite(diastolic) &&
    systolic > diastolic &&
    systolic >= 40 &&
    systolic <= 300 &&
    diastolic >= 20 &&
    diastolic <= 200;
  if (!valid) {
    return {
      valid: false,
      category: 'ungueltig',
      label: 'Ungültige Eingabe – prüfe die Werte (systolisch muss größer sein als diastolisch).',
      systolic: Number.isFinite(systolic) ? systolic : 0,
      diastolic: Number.isFinite(diastolic) ? diastolic : 0,
      pulsePressure: 0,
      meanArterialPressure: 0,
      note: SIMULATION_NOTE,
    };
  }
  const pulsePressure = Math.round(systolic - diastolic);
  const meanArterialPressure = Math.round(diastolic + (systolic - diastolic) / 3);
  if (systolic < 90 || diastolic < 60) {
    return {
      valid: true,
      category: 'niedrig',
      label: 'Niedrig (unter 90 systolisch oder unter 60 diastolisch)',
      systolic,
      diastolic,
      pulsePressure,
      meanArterialPressure,
      note: SIMULATION_NOTE,
    };
  }
  const band = Math.max(systolicBand(systolic), diastolicBand(diastolic));
  const result = BAND_RESULT[band];
  return {
    valid: true,
    category: result.category,
    label: result.label,
    systolic,
    diastolic,
    pulsePressure,
    meanArterialPressure,
    note: SIMULATION_NOTE,
  };
}

const QUIZZES: Record<SimulationKind, SimulationQuizQuestion[]> = {
  kreislauf: [
    {
      question: 'Was passiert in der Systole?',
      options: [
        'Das Herz zieht sich zusammen und wirft Blut aus.',
        'Das Herz erschlafft und füllt sich mit Blut.',
        'Die Lunge nimmt Sauerstoff auf.',
      ],
      correctIndex: 0,
      explanation: 'Systole = Auswurfphase: Der Herzmuskel kontrahiert und drückt Blut in die Arterien. Die Füllungsphase heißt Diastole.',
      source: QUIZ_SOURCE,
    },
    {
      question: 'Welcher Weg beschreibt den großen (Körper-)Kreislauf richtig?',
      options: [
        'Linke Herzhälfte → Körper → rechte Herzhälfte',
        'Rechte Herzhälfte → Lunge → linke Herzhälfte',
        'Lunge → Körper → Lunge',
      ],
      correctIndex: 0,
      explanation: 'Der große Kreislauf versorgt den Körper: von der linken Herzhälfte in den Körper und zurück zur rechten Herzhälfte. Der Weg über die Lunge ist der kleine Kreislauf.',
      source: QUIZ_SOURCE,
    },
    {
      question: 'Eine Ruhe-Herzfrequenz von 72 Schlägen pro Minute ist bei Erwachsenen …',
      options: ['im üblichen Bereich (etwa 60–100)', 'viel zu niedrig', 'viel zu hoch'],
      correctIndex: 0,
      explanation: 'Als üblicher Ruhebereich für Erwachsene gelten etwa 60–100 Schläge pro Minute. Einzelwerte immer im Zusammenhang sehen – das hier ist ein Lernmodell.',
      source: QUIZ_SOURCE,
    },
  ],
  atmung: [
    {
      question: 'Was geschieht beim Einatmen?',
      options: [
        'Das Zwerchfell senkt sich, der Brustkorb weitet sich, Luft strömt ein.',
        'Das Zwerchfell hebt sich und drückt die Luft heraus.',
        'Die Lunge zieht sich aktiv zusammen wie ein Muskel.',
      ],
      correctIndex: 0,
      explanation: 'Beim Einatmen senkt sich das Zwerchfell und die Zwischenrippenmuskeln weiten den Brustkorb – die Lunge folgt passiv und füllt sich.',
      source: QUIZ_SOURCE,
    },
    {
      question: 'Welche Atemfrequenz gilt bei Erwachsenen in Ruhe als üblich?',
      options: ['Etwa 12–20 Atemzüge pro Minute', 'Etwa 2–4 pro Minute', 'Etwa 60–80 pro Minute'],
      correctIndex: 0,
      explanation: 'Üblich sind etwa 12–20 Atemzüge pro Minute in Ruhe. Abweichungen können viele Ursachen haben – im echten Fall Fachpersonal informieren.',
      source: QUIZ_SOURCE,
    },
    {
      question: 'Wo findet der Gasaustausch (Sauerstoff/Kohlendioxid) statt?',
      options: ['In den Lungenbläschen (Alveolen)', 'In der Luftröhre', 'Im Zwerchfell'],
      correctIndex: 0,
      explanation: 'In den Alveolen geht Sauerstoff ins Blut über und Kohlendioxid wird abgegeben.',
      source: QUIZ_SOURCE,
    },
  ],
  blutdruck: [
    {
      question: 'Welcher Wert gilt als „optimal“?',
      options: ['Unter 120/80 mmHg', '140/90 mmHg', '160/100 mmHg'],
      correctIndex: 0,
      explanation: 'Optimal ist unter 120 systolisch und unter 80 diastolisch. Ab 140/90 beginnt im Lernmodell die Hypertonie Grad 1.',
      source: QUIZ_SOURCE,
    },
    {
      question: 'Was bedeutet der erste (systolische) Wert?',
      options: [
        'Druck in den Arterien während der Auswurfphase des Herzens',
        'Druck während der Füllungsphase des Herzens',
        'Die Herzfrequenz pro Minute',
      ],
      correctIndex: 0,
      explanation: 'Systolisch = höchster Druck beim Auswerfen des Blutes. Diastolisch = niedrigster Druck in der Füllungsphase.',
      source: QUIZ_SOURCE,
    },
    {
      question: 'Wie groß ist der Pulsdruck bei 120/80 mmHg?',
      options: ['40 mmHg', '20 mmHg', '200 mmHg'],
      correctIndex: 0,
      explanation: 'Pulsdruck = systolisch − diastolisch = 120 − 80 = 40 mmHg.',
      source: QUIZ_SOURCE,
    },
  ],
};

/** Drei Quizfragen zur gewählten Simulation (mit Erklärung und Quelle). */
export function simulationQuiz(kind: SimulationKind): SimulationQuizQuestion[] {
  return (QUIZZES[kind] ?? []).map((q) => ({ ...q, options: [...q.options] }));
}
