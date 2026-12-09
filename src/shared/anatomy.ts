/**
 * Anatomie-3D-Lernmodul – reine Logik (keine Electron-/3D-Importe).
 *
 * Enthält: Modell-Katalog (Gehirn, Herz, Skelett), Handsteuerungs-Zuordnung
 * (Gesten-Ereignisse → Kamera-/Anzeige-Befehle als Daten) und Quiz-Logik
 * (MC mit 4 Optionen + Lückentext) auf Azubi-Niveau.
 */

// ---------------------------------------------------------------------------
// Katalog-Typen
// ---------------------------------------------------------------------------

export type AnatomyModelId = 'gehirn' | 'herz' | 'skelett';

export interface AnatomyLayer {
  id: string;
  nameDe: string;
  description: string;
}

export interface AnatomyLabel {
  id: string;
  nameDe: string;
  layerId: string;
  /** Kurz-Erklärung auf Azubi-Niveau. */
  shortExplanation: string;
  /** Lückensatz für den Lückentext – enthält genau ein „___" an Stelle des Namens. */
  clozeSentence: string;
  positionHint?: string;
}

export interface AnatomyModel {
  id: AnatomyModelId;
  nameDe: string;
  description: string;
  layers: AnatomyLayer[];
  labels: AnatomyLabel[];
  /** Quelle des 3D-Modells – freies Modell oder prozedural erzeugt. */
  source: 'freies Modell oder prozedural';
  sourceNote: string;
}

// ---------------------------------------------------------------------------
// Katalog-Daten
// ---------------------------------------------------------------------------

export const ANATOMY_MODELS: readonly AnatomyModel[] = [
  {
    id: 'herz',
    nameDe: 'Herz',
    description: 'Das Herz pumpt Blut durch den Körper. Vier Hohlräume, Klappen als Ventile.',
    source: 'freies Modell oder prozedural',
    sourceNote: 'Freies anatomisches Modell (offene Lizenz) oder prozedural erzeugte Ersatzgeometrie.',
    layers: [
      { id: 'vorhoefe', nameDe: 'Vorhöfe', description: 'Oberer Bereich: sammelt das Blut.' },
      { id: 'kammern', nameDe: 'Kammern', description: 'Unterer Bereich: pumpt das Blut weiter.' },
      { id: 'klappen', nameDe: 'Klappen', description: 'Ventile, die Rückfluss verhindern.' },
      { id: 'gefaesse', nameDe: 'Gefäße', description: 'Große Zu- und Ableitungen.' },
    ],
    labels: [
      {
        id: 'rechter-vorhof',
        nameDe: 'Rechter Vorhof',
        layerId: 'vorhoefe',
        shortExplanation: 'Sammelt sauerstoffarmes Blut aus dem Körper und gibt es an die rechte Kammer weiter.',
        clozeSentence: 'Der ___ sammelt sauerstoffarmes Blut aus dem Körper.',
        positionHint: 'oben rechts (aus Patientensicht)',
      },
      {
        id: 'linker-vorhof',
        nameDe: 'Linker Vorhof',
        layerId: 'vorhoefe',
        shortExplanation: 'Sammelt sauerstoffreiches Blut aus der Lunge und gibt es an die linke Kammer weiter.',
        clozeSentence: 'Der ___ sammelt sauerstoffreiches Blut aus der Lunge.',
        positionHint: 'oben links (aus Patientensicht)',
      },
      {
        id: 'rechte-kammer',
        nameDe: 'Rechte Kammer',
        layerId: 'kammern',
        shortExplanation: 'Pumpt sauerstoffarmes Blut in die Lunge, wo es Sauerstoff aufnimmt.',
        clozeSentence: 'Die ___ pumpt sauerstoffarmes Blut in die Lunge.',
      },
      {
        id: 'linke-kammer',
        nameDe: 'Linke Kammer',
        layerId: 'kammern',
        shortExplanation: 'Stärkste Kammer: pumpt sauerstoffreiches Blut in den ganzen Körper. Darum ist ihre Wand am dicksten.',
        clozeSentence: 'Die ___ hat die dickste Wand und pumpt Blut in den ganzen Körper.',
      },
      {
        id: 'mitralklappe',
        nameDe: 'Mitralklappe',
        layerId: 'klappen',
        shortExplanation: 'Segelklappe zwischen linkem Vorhof und linker Kammer. Verhindert Rückfluss in den Vorhof.',
        clozeSentence: 'Die ___ sitzt zwischen linkem Vorhof und linker Kammer.',
      },
      {
        id: 'aortenklappe',
        nameDe: 'Aortenklappe',
        layerId: 'klappen',
        shortExplanation: 'Taschenklappe am Ausgang der linken Kammer zur Aorta. Verhindert Rückfluss in die Kammer.',
        clozeSentence: 'Die ___ sitzt am Ausgang der linken Kammer zur Aorta.',
      },
      {
        id: 'aorta',
        nameDe: 'Aorta',
        layerId: 'gefaesse',
        shortExplanation: 'Größte Arterie des Körpers. Verteilt sauerstoffreiches Blut aus der linken Kammer in den Körper.',
        clozeSentence: 'Die ___ ist die größte Arterie des Körpers.',
      },
      {
        id: 'lungenarterie',
        nameDe: 'Lungenarterie',
        layerId: 'gefaesse',
        shortExplanation: 'Führt sauerstoffarmes Blut von der rechten Kammer zur Lunge – Ausnahme: Arterie mit sauerstoffarmem Blut.',
        clozeSentence: 'Die ___ führt sauerstoffarmes Blut von der rechten Kammer zur Lunge.',
      },
    ],
  },
  {
    id: 'gehirn',
    nameDe: 'Gehirn',
    description: 'Steuerzentrale des Körpers: Denken, Bewegung, Sinne und lebenswichtige Funktionen.',
    source: 'freies Modell oder prozedural',
    sourceNote: 'Freies anatomisches Modell (offene Lizenz) oder prozedural erzeugte Ersatzgeometrie.',
    layers: [
      { id: 'grosshirn', nameDe: 'Großhirn', description: 'Denken, Sprache, willkürliche Bewegung.' },
      { id: 'kleinhirn', nameDe: 'Kleinhirn', description: 'Gleichgewicht und Feinsteuerung der Bewegung.' },
      { id: 'zwischenhirn', nameDe: 'Zwischenhirn', description: 'Schaltstelle und Hormonsteuerung.' },
      { id: 'hirnstamm', nameDe: 'Hirnstamm', description: 'Atmung, Kreislauf, Wachsein.' },
    ],
    labels: [
      {
        id: 'grosshirn-label',
        nameDe: 'Großhirn',
        layerId: 'grosshirn',
        shortExplanation: 'Größter Teil des Gehirns. Hier entstehen Denken, Sprache und bewusste Bewegungen.',
        clozeSentence: 'Das ___ ist der größte Teil des Gehirns und Sitz von Denken und Sprache.',
      },
      {
        id: 'kleinhirn-label',
        nameDe: 'Kleinhirn',
        layerId: 'kleinhirn',
        shortExplanation: 'Sitzt hinten unten. Steuert Gleichgewicht und macht Bewegungen fein und sicher.',
        clozeSentence: 'Das ___ steuert Gleichgewicht und Feinbewegungen.',
      },
      {
        id: 'hirnstamm-label',
        nameDe: 'Hirnstamm',
        layerId: 'hirnstamm',
        shortExplanation: 'Verbindet Gehirn und Rückenmark. Steuert lebenswichtige Funktionen wie Atmung und Kreislauf.',
        clozeSentence: 'Der ___ steuert Atmung und Kreislauf und verbindet Gehirn und Rückenmark.',
      },
      {
        id: 'hypothalamus',
        nameDe: 'Hypothalamus',
        layerId: 'zwischenhirn',
        shortExplanation: 'Steuert Hunger, Durst, Körpertemperatur und Hormone über die Hirnanhangsdrüse.',
        clozeSentence: 'Der ___ steuert Hunger, Durst und Körpertemperatur.',
      },
      {
        id: 'hypophyse',
        nameDe: 'Hypophyse',
        layerId: 'zwischenhirn',
        shortExplanation: 'Hirnanhangsdrüse: gibt Hormone ab, die andere Drüsen im Körper steuern.',
        clozeSentence: 'Die ___ ist die Hirnanhangsdrüse und steuert andere Drüsen über Hormone.',
      },
      {
        id: 'rueckenmark-ansatz',
        nameDe: 'Rückenmark-Ansatz',
        layerId: 'hirnstamm',
        shortExplanation: 'Übergang zum Rückenmark: leitet Signale zwischen Gehirn und Körper weiter.',
        clozeSentence: 'Der ___ leitet Signale zwischen Gehirn und Körper weiter.',
      },
    ],
  },
  {
    id: 'skelett',
    nameDe: 'Skelett',
    description: 'Stütz- und Schutzgerüst des Körpers mit über 200 Knochen.',
    source: 'freies Modell oder prozedural',
    sourceNote: 'Freies anatomisches Modell (offene Lizenz) oder prozedural erzeugte Ersatzgeometrie.',
    layers: [
      { id: 'schaedel', nameDe: 'Schädel', description: 'Schützt das Gehirn.' },
      { id: 'wirbelsaeule', nameDe: 'Wirbelsäule', description: 'Trägt den Körper, schützt das Rückenmark.' },
      { id: 'brustkorb', nameDe: 'Brustkorb', description: 'Schützt Herz und Lunge.' },
      { id: 'becken-gliedmassen', nameDe: 'Becken & Gliedmaßen', description: 'Stabilität und Bewegung.' },
    ],
    labels: [
      {
        id: 'schaedel-label',
        nameDe: 'Schädel',
        layerId: 'schaedel',
        shortExplanation: 'Knochenkapsel um das Gehirn. Schützt es vor Stößen.',
        clozeSentence: 'Der ___ schützt das Gehirn wie eine Kapsel.',
      },
      {
        id: 'wirbelsaeule-label',
        nameDe: 'Wirbelsäule',
        layerId: 'wirbelsaeule',
        shortExplanation: 'Besteht aus Wirbeln. Trägt den Körper und schützt das Rückenmark.',
        clozeSentence: 'Die ___ trägt den Körper und schützt das Rückenmark.',
      },
      {
        id: 'rippen',
        nameDe: 'Rippen',
        layerId: 'brustkorb',
        shortExplanation: 'Bilden mit dem Brustbein den Brustkorb und schützen Herz und Lunge.',
        clozeSentence: 'Die ___ schützen Herz und Lunge im Brustkorb.',
      },
      {
        id: 'brustbein',
        nameDe: 'Brustbein',
        layerId: 'brustkorb',
        shortExplanation: 'Flacher Knochen vorne in der Brustmitte. Ansatzpunkt für die Rippen und für die Herzdruckmassage wichtig.',
        clozeSentence: 'Das ___ liegt vorne in der Brustmitte und ist bei der Herzdruckmassage wichtig.',
      },
      {
        id: 'becken',
        nameDe: 'Becken',
        layerId: 'becken-gliedmassen',
        shortExplanation: 'Verbindet Wirbelsäule und Beine. Schützt innere Organe im Unterbauch.',
        clozeSentence: 'Das ___ verbindet Wirbelsäule und Beine.',
      },
      {
        id: 'oberschenkelknochen',
        nameDe: 'Oberschenkelknochen',
        layerId: 'becken-gliedmassen',
        shortExplanation: 'Längster und stärkster Knochen des Körpers (Femur).',
        clozeSentence: 'Der ___ ist der längste und stärkste Knochen des Körpers.',
      },
      {
        id: 'oberarmknochen',
        nameDe: 'Oberarmknochen',
        layerId: 'becken-gliedmassen',
        shortExplanation: 'Knochen des Oberarms (Humerus) zwischen Schulter und Ellbogen.',
        clozeSentence: 'Der ___ liegt zwischen Schulter und Ellbogen.',
      },
    ],
  },
] as const;

export function listModels(): AnatomyModel[] {
  return [...ANATOMY_MODELS];
}

export function getModel(id: AnatomyModelId): AnatomyModel {
  const model = ANATOMY_MODELS.find((m) => m.id === id);
  if (!model) throw new Error(`Unbekanntes Anatomie-Modell: ${id}`);
  return model;
}

export function getLabel(model: AnatomyModel, labelId: string): AnatomyLabel {
  const label = model.labels.find((l) => l.id === labelId);
  if (!label) throw new Error(`Beschriftung ${labelId} nicht im Modell ${model.id}.`);
  return label;
}

export function labelsOfLayer(model: AnatomyModel, layerId: string): AnatomyLabel[] {
  return model.labels.filter((l) => l.layerId === layerId);
}

// ---------------------------------------------------------------------------
// Handsteuerungs-Zuordnung (reine Mapping-Logik)
// ---------------------------------------------------------------------------

export interface AnatomyViewState {
  azimuthDeg: number;
  polarDeg: number;
  zoom: number;
  visibleLayers: Record<string, boolean>;
  activeLabelId: string | null;
}

export type GestureEvent =
  | { kind: 'drag'; deltaX: number; deltaY: number }
  | { kind: 'pinch'; scaleDelta: number }
  | { kind: 'twoFingerTap'; layerId: string }
  | { kind: 'point'; labelId: string }
  | { kind: 'openHand' }
  | { kind: 'fist' };

export type ViewCommand =
  | { type: 'rotateCamera'; azimuthDeltaDeg: number; polarDeltaDeg: number }
  | { type: 'zoomCamera'; factor: number }
  | { type: 'toggleLayer'; layerId: string; visible: boolean }
  | { type: 'showLabel'; labelId: string }
  | { type: 'hideLabels' }
  | { type: 'resetView' }
  | { type: 'none' };

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 4;
export const POLAR_MIN = 10;
export const POLAR_MAX = 170;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function createInitialViewState(model: AnatomyModel): AnatomyViewState {
  const visibleLayers: Record<string, boolean> = {};
  for (const layer of model.layers) visibleLayers[layer.id] = true;
  return { azimuthDeg: 0, polarDeg: 90, zoom: 1, visibleLayers, activeLabelId: null };
}

/** Ordnet ein Gesten-Ereignis Befehlen zu – ohne Zustand zu verändern. */
export function mapGestureToCommands(event: GestureEvent, state: AnatomyViewState): ViewCommand[] {
  switch (event.kind) {
    case 'drag': {
      if (event.deltaX === 0 && event.deltaY === 0) return [{ type: 'none' }];
      return [{ type: 'rotateCamera', azimuthDeltaDeg: event.deltaX * 0.5, polarDeltaDeg: event.deltaY * 0.5 }];
    }
    case 'pinch': {
      if (!(event.scaleDelta > 0) || event.scaleDelta === 1) return [{ type: 'none' }];
      return [{ type: 'zoomCamera', factor: event.scaleDelta }];
    }
    case 'twoFingerTap': {
      const visible = !(state.visibleLayers[event.layerId] ?? true);
      return [{ type: 'toggleLayer', layerId: event.layerId, visible }];
    }
    case 'point':
      return [{ type: 'showLabel', labelId: event.labelId }];
    case 'openHand':
      return [{ type: 'hideLabels' }];
    case 'fist':
      return [{ type: 'resetView' }];
  }
}

/** Wendet Befehle auf den Anzeige-Zustand an (rein, gibt neuen Zustand zurück). */
export function applyCommands(state: AnatomyViewState, commands: ViewCommand[], model?: AnatomyModel): AnatomyViewState {
  let next: AnatomyViewState = { ...state, visibleLayers: { ...state.visibleLayers } };
  for (const cmd of commands) {
    switch (cmd.type) {
      case 'rotateCamera':
        next = {
          ...next,
          azimuthDeg: ((next.azimuthDeg + cmd.azimuthDeltaDeg) % 360 + 360) % 360,
          polarDeg: clamp(next.polarDeg + cmd.polarDeltaDeg, POLAR_MIN, POLAR_MAX),
        };
        break;
      case 'zoomCamera':
        next = { ...next, zoom: clamp(next.zoom * cmd.factor, ZOOM_MIN, ZOOM_MAX) };
        break;
      case 'toggleLayer':
        next = { ...next, visibleLayers: { ...next.visibleLayers, [cmd.layerId]: cmd.visible } };
        if (!cmd.visible && next.activeLabelId && model) {
          const active = model.labels.find((l) => l.id === next.activeLabelId);
          if (active && active.layerId === cmd.layerId) next = { ...next, activeLabelId: null };
        }
        break;
      case 'showLabel':
        next = { ...next, activeLabelId: cmd.labelId };
        break;
      case 'hideLabels':
        next = { ...next, activeLabelId: null };
        break;
      case 'resetView': {
        const layers: Record<string, boolean> = {};
        for (const key of Object.keys(next.visibleLayers)) layers[key] = true;
        next = { azimuthDeg: 0, polarDeg: 90, zoom: 1, visibleLayers: layers, activeLabelId: null };
        break;
      }
      case 'none':
        break;
    }
  }
  return next;
}

/** Komfort: Geste direkt auf den Zustand anwenden. */
export function applyGesture(
  state: AnatomyViewState,
  event: GestureEvent,
  model?: AnatomyModel,
): { commands: ViewCommand[]; state: AnatomyViewState } {
  const commands = mapGestureToCommands(event, state);
  return { commands, state: applyCommands(state, commands, model) };
}

// ---------------------------------------------------------------------------
// Quiz-Logik
// ---------------------------------------------------------------------------

export type RandomFn = () => number;

/** Deterministischer Zufallsgenerator (mulberry32) für reproduzierbare Tests/Quizze. */
export function seededRandom(seed: number): RandomFn {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: RandomFn): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export interface McQuestion {
  id: string;
  type: 'mc';
  modelId: AnatomyModelId;
  labelId: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ClozeQuestion {
  id: string;
  type: 'cloze';
  modelId: AnatomyModelId;
  labelId: string;
  prompt: string;
  correctAnswer: string;
  explanation: string;
}

export type QuizQuestion = McQuestion | ClozeQuestion;

export function generateMcQuestion(model: AnatomyModel, label: AnatomyLabel, rng: RandomFn = Math.random): McQuestion {
  const distractors = shuffle(
    model.labels.filter((l) => l.id !== label.id),
    rng,
  ).slice(0, 3);
  if (distractors.length < 3) throw new Error(`Modell ${model.id}: zu wenige Beschriftungen für MC-Fragen.`);
  const options = shuffle([label.nameDe, ...distractors.map((d) => d.nameDe)], rng);
  return {
    id: `mc-${model.id}-${label.id}`,
    type: 'mc',
    modelId: model.id,
    labelId: label.id,
    prompt: `Welche Struktur ist gemeint? ${label.shortExplanation}`,
    options,
    correctIndex: options.indexOf(label.nameDe),
    explanation: `${label.nameDe}: ${label.shortExplanation}`,
  };
}

export function generateClozeQuestion(model: AnatomyModel, label: AnatomyLabel): ClozeQuestion {
  return {
    id: `cloze-${model.id}-${label.id}`,
    type: 'cloze',
    modelId: model.id,
    labelId: label.id,
    prompt: label.clozeSentence,
    correctAnswer: label.nameDe,
    explanation: `${label.nameDe}: ${label.shortExplanation}`,
  };
}

export function generateQuiz(
  modelId: AnatomyModelId,
  opts: { count?: number; types?: Array<'mc' | 'cloze'>; rng?: RandomFn; seed?: number } = {},
): QuizQuestion[] {
  const model = getModel(modelId);
  const rng = opts.rng ?? (opts.seed !== undefined ? seededRandom(opts.seed) : Math.random);
  const types = opts.types ?? ['mc', 'cloze'];
  const labels = shuffle(model.labels, rng);
  const count = Math.min(opts.count ?? labels.length, labels.length);
  return labels.slice(0, count).map((label, i) => {
    const type = types[i % types.length];
    return type === 'mc' ? generateMcQuestion(model, label, rng) : generateClozeQuestion(model, label);
  });
}

function normalizeAnswer(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

export interface AnswerResult {
  correct: boolean;
  explanation: string;
  correctAnswer: string;
}

export function evaluateAnswer(question: QuizQuestion, answer: string | number): AnswerResult {
  if (question.type === 'mc') {
    const correct =
      typeof answer === 'number'
        ? answer === question.correctIndex
        : normalizeAnswer(answer) === normalizeAnswer(question.options[question.correctIndex]);
    return { correct, explanation: question.explanation, correctAnswer: question.options[question.correctIndex] };
  }
  const correct = typeof answer === 'string' && normalizeAnswer(answer) === normalizeAnswer(question.correctAnswer);
  return { correct, explanation: question.explanation, correctAnswer: question.correctAnswer };
}

// ---------------------------------------------------------------------------
// Fortschritt pro Modell
// ---------------------------------------------------------------------------

export interface LabelProgress {
  attempts: number;
  correct: number;
}

export interface AnatomyProgress {
  modelId: AnatomyModelId;
  answered: number;
  correctCount: number;
  perLabel: Record<string, LabelProgress>;
}

export function createProgress(modelId: AnatomyModelId): AnatomyProgress {
  return { modelId, answered: 0, correctCount: 0, perLabel: {} };
}

export function recordAnswer(progress: AnatomyProgress, question: QuizQuestion, result: AnswerResult): AnatomyProgress {
  const prev = progress.perLabel[question.labelId] ?? { attempts: 0, correct: 0 };
  return {
    ...progress,
    answered: progress.answered + 1,
    correctCount: progress.correctCount + (result.correct ? 1 : 0),
    perLabel: {
      ...progress.perLabel,
      [question.labelId]: { attempts: prev.attempts + 1, correct: prev.correct + (result.correct ? 1 : 0) },
    },
  };
}

/** Eine Beschriftung gilt als gelernt, wenn sie mindestens 2× richtig beantwortet wurde. */
export function isLabelMastered(progress: AnatomyProgress, labelId: string): boolean {
  return (progress.perLabel[labelId]?.correct ?? 0) >= 2;
}

export function masteredCount(progress: AnatomyProgress, model: AnatomyModel): number {
  return model.labels.filter((l) => isLabelMastered(progress, l.id)).length;
}

export function progressPercent(progress: AnatomyProgress, model: AnatomyModel): number {
  if (model.labels.length === 0) return 0;
  return Math.round((masteredCount(progress, model) / model.labels.length) * 100);
}

export function accuracyPercent(progress: AnatomyProgress): number {
  if (progress.answered === 0) return 0;
  return Math.round((progress.correctCount / progress.answered) * 100);
}
