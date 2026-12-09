/**
 * Gebärden-Gespräch + Mundsteuerung – reine Logik (keine Electron-Importe).
 *
 * Gespräch: Gebärde erkannt (mit Konfidenz) → groß anzeigen → Antwort
 * eingeben → Antwort als großer Text + sign.mt-Link (DGS `gsg`) → nächste
 * Gebärde. Bei niedriger Konfidenz wird ehrlich nachgefragt statt geraten.
 *
 * Mundsteuerung: Zustandslogik aus Mund-Öffnungswerten (0–1), die von der
 * App übergeben werden. Experimentell – ersetzt keine Maus.
 */

// ---------------------------------------------------------------------------
// sign.mt-Link (DGS)
// ---------------------------------------------------------------------------

export const SIGN_MT_BASE = 'https://sign.mt/';
/** Sprachcode für Deutsche Gebärdensprache auf sign.mt. */
export const DGS_CODE = 'gsg';

export function buildSignMtUrl(text: string, opts: { sourceLang?: string; targetLang?: string } = {}): string {
  const clean = text.trim();
  if (!clean) throw new Error('Für den sign.mt-Link wird ein Text benötigt.');
  const sl = opts.sourceLang ?? 'de';
  const tl = opts.targetLang ?? DGS_CODE;
  return `${SIGN_MT_BASE}?sl=${encodeURIComponent(sl)}&tl=${encodeURIComponent(tl)}&text=${encodeURIComponent(clean)}`;
}

export const SIGN_MT_HINWEIS =
  'Der Link öffnet den externen Übersetzer sign.mt (Deutsche Gebärdensprache, gsg). ' +
  'Die Übersetzung ist ein Hilfsmittel und ersetzt keine echte Gebärdensprach-Kommunikation.';

// ---------------------------------------------------------------------------
// Gesprächs-Zustandsmaschine
// ---------------------------------------------------------------------------

export interface RecognizedSign {
  text: string;
  /** 0–1 */
  confidence: number;
  signId?: string;
  alternatives?: { text: string; confidence: number }[];
}

export type ConversationPhase = 'wartetAufGebaerde' | 'zeigtGebaerde' | 'nachfrage' | 'zeigtAntwort';

export interface ConversationTurn {
  id: string;
  recognizedText: string;
  confidence: number;
  wasClarified: boolean;
  answerText?: string;
  signMtUrl?: string;
  startedAt: string;
  answeredAt?: string;
}

export type SignDecision =
  | { action: 'show'; displayText: string }
  | { action: 'askClarification'; displayText: string; clarificationQuestion: string; candidates: string[] };

export const DEFAULT_CONFIDENCE_THRESHOLD = 0.7;

export function decideSignAction(sign: RecognizedSign, threshold = DEFAULT_CONFIDENCE_THRESHOLD): SignDecision {
  if (!sign.text.trim()) throw new Error('Erkannte Gebärde ohne Text.');
  if (sign.confidence < 0 || sign.confidence > 1) throw new Error('Konfidenz muss zwischen 0 und 1 liegen.');
  if (sign.confidence >= threshold) {
    return { action: 'show', displayText: sign.text.trim() };
  }
  const candidates = [
    sign.text.trim(),
    ...(sign.alternatives ?? []).map((a) => a.text.trim()).filter((t) => t && t !== sign.text.trim()),
  ];
  const frage =
    candidates.length > 1
      ? `Meintest du „${candidates[0]}" oder „${candidates[1]}"?`
      : `Meintest du „${candidates[0]}"?`;
  return { action: 'askClarification', displayText: sign.text.trim(), clarificationQuestion: frage, candidates };
}

export interface AnswerPresentation {
  /** Antwort in großer Schrift anzeigen. */
  displayTextLarge: string;
  signMtUrl: string;
  signMtHinweis: string;
  turn: ConversationTurn;
}

export class SignConversation {
  private phase: ConversationPhase = 'wartetAufGebaerde';
  private current: ConversationTurn | null = null;
  private pendingDecision: SignDecision | null = null;
  private history: ConversationTurn[] = [];
  private readonly threshold: number;
  private readonly now: () => Date;
  private counter = 0;

  constructor(opts: { confidenceThreshold?: number; now?: () => Date } = {}) {
    this.threshold = opts.confidenceThreshold ?? DEFAULT_CONFIDENCE_THRESHOLD;
    if (this.threshold <= 0 || this.threshold > 1) throw new Error('Konfidenz-Schwelle muss zwischen 0 und 1 liegen.');
    this.now = opts.now ?? (() => new Date());
  }

  getPhase(): ConversationPhase {
    return this.phase;
  }

  getCurrentTurn(): ConversationTurn | null {
    return this.current ? { ...this.current } : null;
  }

  getHistory(): ConversationTurn[] {
    return this.history.map((t) => ({ ...t }));
  }

  /** Groß anzuzeigender Text je nach Phase (für die UI). */
  getDisplayText(): string {
    if (this.phase === 'nachfrage' && this.pendingDecision?.action === 'askClarification')
      return this.pendingDecision.clarificationQuestion;
    if (this.phase === 'zeigtGebaerde' && this.current) return this.current.recognizedText;
    if (this.phase === 'zeigtAntwort' && this.current?.answerText) return this.current.answerText;
    return '';
  }

  onSignRecognized(sign: RecognizedSign): SignDecision {
    if (this.phase !== 'wartetAufGebaerde')
      throw new Error('Bitte zuerst den laufenden Gesprächsschritt abschließen (Antwort oder nächste Gebärde).');
    const decision = decideSignAction(sign, this.threshold);
    this.pendingDecision = decision;
    this.current = {
      id: `turn-${++this.counter}`,
      recognizedText: sign.text.trim(),
      confidence: sign.confidence,
      wasClarified: false,
      startedAt: this.now().toISOString(),
    };
    this.phase = decision.action === 'show' ? 'zeigtGebaerde' : 'nachfrage';
    return decision;
  }

  /**
   * Antwort auf die Nachfrage: bestätigter oder korrigierter Text.
   * Ohne Text und ohne Bestätigung wird die Gebärde verworfen.
   */
  confirmClarification(confirmedText?: string): SignDecision {
    if (this.phase !== 'nachfrage' || !this.current || this.pendingDecision?.action !== 'askClarification')
      throw new Error('Es steht keine Nachfrage offen.');
    const text = (confirmedText ?? this.pendingDecision.candidates[0]).trim();
    if (!text) throw new Error('Bitte den gemeinten Text bestätigen oder korrigieren.');
    this.current = { ...this.current, recognizedText: text, wasClarified: true };
    this.phase = 'zeigtGebaerde';
    const decision: SignDecision = { action: 'show', displayText: text };
    this.pendingDecision = decision;
    return decision;
  }

  /** Gebärde verwerfen (z. B. wenn die Nachfrage mit „nein" beantwortet wird). */
  discardCurrent(): void {
    if (this.phase === 'wartetAufGebaerde') return;
    this.current = null;
    this.pendingDecision = null;
    this.phase = 'wartetAufGebaerde';
  }

  /** Antwort eingeben (Text oder Stimme-als-Text). Erzeugt großen Text + sign.mt-Link. */
  submitAnswer(answerText: string): AnswerPresentation {
    if (this.phase === 'nachfrage')
      throw new Error('Bitte zuerst die Nachfrage beantworten, bevor geantwortet wird.');
    if (this.phase !== 'zeigtGebaerde' || !this.current)
      throw new Error('Eine Antwort ist erst möglich, wenn eine Gebärde angezeigt wird.');
    const clean = answerText.trim();
    if (!clean) throw new Error('Die Antwort darf nicht leer sein.');
    const turn: ConversationTurn = {
      ...this.current,
      answerText: clean,
      signMtUrl: buildSignMtUrl(clean),
      answeredAt: this.now().toISOString(),
    };
    this.current = turn;
    this.phase = 'zeigtAntwort';
    return { displayTextLarge: clean, signMtUrl: turn.signMtUrl as string, signMtHinweis: SIGN_MT_HINWEIS, turn: { ...turn } };
  }

  /** Aktuellen Schritt abschließen und auf die nächste Gebärde warten. */
  nextSign(): void {
    if (this.phase === 'wartetAufGebaerde') return;
    if (this.current && this.phase === 'zeigtAntwort') this.history.push({ ...this.current });
    else if (this.current && this.phase === 'zeigtGebaerde') this.history.push({ ...this.current });
    this.current = null;
    this.pendingDecision = null;
    this.phase = 'wartetAufGebaerde';
  }

  reset(): void {
    this.phase = 'wartetAufGebaerde';
    this.current = null;
    this.pendingDecision = null;
    this.history = [];
  }
}

// ---------------------------------------------------------------------------
// Mundsteuerung
// ---------------------------------------------------------------------------

export const MOUTH_CONTROL_NOTICE =
  'Experimentell: Die Mundsteuerung ist eine Hilfssteuerung und ersetzt keine Maus. ' +
  'Bitte immer eine andere Eingabemöglichkeit bereithalten.';

export interface MouthCalibration {
  /** Unterhalb: Mund gilt als geschlossen. */
  closeThreshold: number;
  /** Oberhalb: Mund gilt als offen. */
  openThreshold: number;
  closedMean: number;
  openMean: number;
}

export const DEFAULT_MOUTH_CALIBRATION: MouthCalibration = {
  closeThreshold: 0.3,
  openThreshold: 0.6,
  closedMean: 0.1,
  openMean: 0.8,
};

function mean(values: number[]): number {
  return values.reduce((s, v) => s + v, 0) / values.length;
}

function clamp01(n: number): number {
  return Math.min(1, Math.max(0, n));
}

/**
 * Kalibrierung aus Messwerten: geschlossene und offene Mund-Messungen (0–1).
 * Schwellen liegen mit Hysterese zwischen den Mittelwerten.
 */
export function calibrateMouth(measurements: { closed: number[]; open: number[] }): MouthCalibration {
  if (measurements.closed.length === 0) throw new Error('Kalibrierung: Messwerte für „Mund geschlossen" fehlen.');
  if (measurements.open.length === 0) throw new Error('Kalibrierung: Messwerte für „Mund offen" fehlen.');
  for (const v of [...measurements.closed, ...measurements.open]) {
    if (v < 0 || v > 1) throw new Error('Mund-Öffnungswerte müssen zwischen 0 und 1 liegen.');
  }
  const closedMean = mean(measurements.closed);
  const openMean = mean(measurements.open);
  if (openMean <= closedMean)
    throw new Error('Kalibrierung ungültig: „offen" muss größer als „geschlossen" sein. Bitte erneut messen.');
  const range = openMean - closedMean;
  return {
    closedMean,
    openMean,
    closeThreshold: clamp01(closedMean + range * 0.3),
    openThreshold: clamp01(closedMean + range * 0.65),
  };
}

export interface MouthSample {
  /** Mund-Öffnung 0–1, von der App übergeben. */
  openness: number;
  timestampMs: number;
}

export type MouthCommand =
  | { type: 'click' }
  | { type: 'scroll'; direction: 'down'; amount: number }
  | { type: 'none' };

export interface MouthControllerOptions {
  /** Entprellung: Mindestabstand zwischen zwei Klicks. */
  debounceMs?: number;
  /** Maximale Dauer Öffnen→Schließen, damit es als Klick zählt. */
  clickWindowMs?: number;
  /** Ab dieser Offen-Dauer beginnt Scrollen. */
  holdMs?: number;
  /** Scroll-Schritte pro Sekunde bei voller Öffnung. */
  scrollRatePerSec?: number;
}

export type MouthState = 'closed' | 'open' | 'held';

export class MouthController {
  private state: MouthState = 'closed';
  private openedAtMs: number | null = null;
  private lastClickAtMs: number | null = null;
  private lastSampleAtMs: number | null = null;
  private readonly calibration: MouthCalibration;
  private readonly debounceMs: number;
  private readonly clickWindowMs: number;
  private readonly holdMs: number;
  private readonly scrollRatePerSec: number;

  constructor(calibration: MouthCalibration = DEFAULT_MOUTH_CALIBRATION, opts: MouthControllerOptions = {}) {
    if (calibration.openThreshold <= calibration.closeThreshold)
      throw new Error('Kalibrierung ungültig: openThreshold muss größer als closeThreshold sein.');
    this.calibration = calibration;
    this.debounceMs = opts.debounceMs ?? 400;
    this.clickWindowMs = opts.clickWindowMs ?? 600;
    this.holdMs = opts.holdMs ?? 800;
    this.scrollRatePerSec = opts.scrollRatePerSec ?? 600;
  }

  getState(): MouthState {
    return this.state;
  }

  getNotice(): string {
    return MOUTH_CONTROL_NOTICE;
  }

  reset(): void {
    this.state = 'closed';
    this.openedAtMs = null;
    this.lastSampleAtMs = null;
  }

  /** Ein Messwert hinein → Befehle heraus (Klick / Scrollen / keine). */
  feed(sample: MouthSample): MouthCommand[] {
    if (sample.openness < 0 || sample.openness > 1)
      throw new Error('Mund-Öffnungswert muss zwischen 0 und 1 liegen.');
    const commands: MouthCommand[] = [];
    const isOpen = sample.openness >= this.calibration.openThreshold;
    const isClosed = sample.openness <= this.calibration.closeThreshold;
    const dtMs = this.lastSampleAtMs === null ? 0 : Math.max(0, sample.timestampMs - this.lastSampleAtMs);
    this.lastSampleAtMs = sample.timestampMs;

    if (this.state === 'closed') {
      if (isOpen) {
        this.state = 'open';
        this.openedAtMs = sample.timestampMs;
      }
      return commands.length ? commands : [{ type: 'none' }];
    }

    // state 'open' oder 'held'
    if (isClosed) {
      const openDuration = this.openedAtMs === null ? Infinity : sample.timestampMs - this.openedAtMs;
      const wasHeld = this.state === 'held';
      this.state = 'closed';
      this.openedAtMs = null;
      if (!wasHeld && openDuration <= this.clickWindowMs) {
        const sinceLastClick = this.lastClickAtMs === null ? Infinity : sample.timestampMs - this.lastClickAtMs;
        if (sinceLastClick >= this.debounceMs) {
          this.lastClickAtMs = sample.timestampMs;
          commands.push({ type: 'click' });
        }
        // sonst: Entprellung – Klick wird unterdrückt
      }
      return commands.length ? commands : [{ type: 'none' }];
    }

    if (isOpen) {
      const openDuration = this.openedAtMs === null ? 0 : sample.timestampMs - this.openedAtMs;
      if (openDuration >= this.holdMs) {
        this.state = 'held';
        const strength = clamp01(
          (sample.openness - this.calibration.openThreshold) /
            Math.max(1e-9, 1 - this.calibration.openThreshold),
        );
        const amount = Math.round(((dtMs / 1000) * this.scrollRatePerSec * (0.3 + 0.7 * strength)) * 10) / 10;
        commands.push({ type: 'scroll', direction: 'down', amount });
      }
    }
    // Zwischen den Schwellen (Hysterese): Zustand bleibt, kein Befehl.
    return commands.length ? commands : [{ type: 'none' }];
  }
}

/** Bequemlichkeit: ganze Messreihe auswerten und nur echte Befehle zurückgeben. */
export function evaluateMouthSamples(
  samples: MouthSample[],
  calibration: MouthCalibration = DEFAULT_MOUTH_CALIBRATION,
  opts: MouthControllerOptions = {},
): MouthCommand[] {
  const controller = new MouthController(calibration, opts);
  const out: MouthCommand[] = [];
  for (const sample of samples) {
    for (const cmd of controller.feed(sample)) {
      if (cmd.type !== 'none') out.push(cmd);
    }
  }
  return out;
}
