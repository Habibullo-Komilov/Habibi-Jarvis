/**
 * Video-Werkbank 2.0 – reine TypeScript-Logik (keine Electron-Importe).
 *
 * Workflow: probe → plan → freigabe → render → verify.
 * Render erzeugt ausschließlich FFmpeg-Argument-Listen (Arrays), niemals
 * Shell-Strings. Externe Abhängigkeiten (z. B. echtes ffprobe) werden
 * über Interfaces injiziert.
 */

// ---------------------------------------------------------------------------
// Grundtypen
// ---------------------------------------------------------------------------

export interface VideoMetadata {
  durationSec: number;
  width: number;
  height: number;
  hasAudio: boolean;
  fps?: number;
}

export type OverlayPosition = 'top' | 'center' | 'bottom';
export type OverlayStyle = 'pill-white' | 'pill-dark' | 'subtitle-large' | 'hook';
export type TransitionKind = 'cut' | 'fade' | 'dissolve';

export interface TextOverlay {
  text: string;
  startSec: number;
  endSec: number;
  position: OverlayPosition;
  style: OverlayStyle;
  fontSize?: number;
}

export interface ZoomEffect {
  startSec: number;
  endSec: number;
  fromScale: number;
  toScale: number;
  /** Fokuspunkt 0–1 (Standard 0.5/0.5). */
  focusX?: number;
  focusY?: number;
}

export interface Segment {
  id: string;
  startSec: number;
  endSec: number;
  /** Wiedergabetempo, 1 = normal. */
  speed: number;
  overlays: TextOverlay[];
  zooms: ZoomEffect[];
  transition: TransitionKind;
}

export interface CutPlan {
  id: string;
  source: VideoMetadata;
  segments: Segment[];
  targetWidth: 1080;
  targetHeight: 1920;
  expectedDurationSec: number;
  styleId?: string;
  createdAt: string;
}

export interface SceneInput {
  id: string;
  startSec: number;
  endSec: number;
  text?: string;
  isHook?: boolean;
}

export interface ProbeProvider {
  probe(filePath: string): Promise<VideoMetadata>;
}

export interface IdProvider {
  nextId(prefix: string): string;
}

let fallbackCounter = 0;
const fallbackIds: IdProvider = {
  nextId: (prefix: string) => `${prefix}-${++fallbackCounter}`,
};

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

// ---------------------------------------------------------------------------
// Schnittplan: Erstellen & Validieren
// ---------------------------------------------------------------------------

export function segmentOutputDuration(seg: Segment): number {
  return (seg.endSec - seg.startSec) / seg.speed;
}

export function validateSegment(seg: Segment, source: VideoMetadata): string[] {
  const errors: string[] = [];
  if (!(seg.endSec > seg.startSec)) errors.push(`Segment ${seg.id}: Ende muss nach Start liegen.`);
  if (seg.startSec < 0) errors.push(`Segment ${seg.id}: Start darf nicht negativ sein.`);
  if (seg.endSec > source.durationSec + 1e-9)
    errors.push(`Segment ${seg.id}: Ende (${seg.endSec}s) liegt hinter der Quelldauer (${source.durationSec}s).`);
  if (!(seg.speed > 0)) errors.push(`Segment ${seg.id}: Tempo muss größer 0 sein.`);
  if (seg.speed > 4) errors.push(`Segment ${seg.id}: Tempo über 4 ist nicht erlaubt.`);
  for (const o of seg.overlays) {
    if (!o.text.trim()) errors.push(`Segment ${seg.id}: Overlay ohne Text.`);
    if (!(o.endSec > o.startSec)) errors.push(`Segment ${seg.id}: Overlay-Ende muss nach Overlay-Start liegen.`);
  }
  for (const z of seg.zooms) {
    if (z.fromScale <= 0 || z.toScale <= 0) errors.push(`Segment ${seg.id}: Zoom-Skalierung muss positiv sein.`);
    if (!(z.endSec > z.startSec)) errors.push(`Segment ${seg.id}: Zoom-Ende muss nach Zoom-Start liegen.`);
  }
  return errors;
}

export function createCutPlan(
  source: VideoMetadata,
  segments: Segment[],
  opts: { id?: string; styleId?: string; now?: () => Date; ids?: IdProvider } = {},
): CutPlan {
  if (source.durationSec <= 0) throw new Error('Quelldauer muss größer 0 sein.');
  if (segments.length === 0) throw new Error('Ein Schnittplan braucht mindestens ein Segment.');
  const sorted = [...segments].sort((a, b) => a.startSec - b.startSec);
  const errors = sorted.flatMap((s) => validateSegment(s, source));
  if (errors.length > 0) throw new Error(errors.join(' '));
  const expected = round3(sorted.reduce((sum, s) => sum + segmentOutputDuration(s), 0));
  return {
    id: opts.id ?? (opts.ids ?? fallbackIds).nextId('plan'),
    source,
    segments: sorted,
    targetWidth: 1080,
    targetHeight: 1920,
    expectedDurationSec: expected,
    styleId: opts.styleId,
    createdAt: (opts.now?.() ?? new Date()).toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Referenz-Stil-Karten
// ---------------------------------------------------------------------------

export interface StyleCard {
  id: string;
  name: string;
  description: string;
  textPills: boolean;
  pillStyle: OverlayStyle;
  zoomStyle: 'slow' | 'fast' | 'none';
  zoomFrom: number;
  zoomTo: number;
  tempo: number;
  transition: TransitionKind;
  subtitlePosition: OverlayPosition;
  subtitleFontSize: number;
  strongFirstSentence: boolean;
  maxSegmentSec: number;
}

export const STYLE_CARDS: readonly StyleCard[] = [
  {
    id: 'sherzodbew-ruhig',
    name: 'sherzodbew-ruhig',
    description: 'Weiße Text-Pillen, langsame Zooms, ruhiger Schnitt wie im Referenz-Reel.',
    textPills: true,
    pillStyle: 'pill-white',
    zoomStyle: 'slow',
    zoomFrom: 1.0,
    zoomTo: 1.15,
    tempo: 1.0,
    transition: 'fade',
    subtitlePosition: 'bottom',
    subtitleFontSize: 42,
    strongFirstSentence: false,
    maxSegmentSec: 6,
  },
  {
    id: 'hook-schnell',
    name: 'hook-schnell',
    description: 'Starker erster Satz als Hook, schnelle Schnitte, kräftige Zooms.',
    textPills: true,
    pillStyle: 'hook',
    zoomStyle: 'fast',
    zoomFrom: 1.0,
    zoomTo: 1.35,
    tempo: 1.15,
    transition: 'cut',
    subtitlePosition: 'center',
    subtitleFontSize: 56,
    strongFirstSentence: true,
    maxSegmentSec: 2.5,
  },
  {
    id: 'erklaer-video',
    name: 'erklaer-video',
    description: 'Ruhiges Erklärvideo mit großen Untertiteln, ohne Text-Pillen.',
    textPills: false,
    pillStyle: 'subtitle-large',
    zoomStyle: 'none',
    zoomFrom: 1.0,
    zoomTo: 1.0,
    tempo: 0.95,
    transition: 'dissolve',
    subtitlePosition: 'bottom',
    subtitleFontSize: 64,
    strongFirstSentence: false,
    maxSegmentSec: 8,
  },
] as const;

export function getStyleCard(id: string): StyleCard {
  const card = STYLE_CARDS.find((c) => c.id === id);
  if (!card) throw new Error(`Unbekannte Stil-Karte: ${id}`);
  return card;
}

/** Erzeugt aus Stil-Karte + Szenen einen Schnittplan. Lange Szenen werden auf maxSegmentSec geteilt. */
export function createPlanFromStyle(
  style: StyleCard,
  source: VideoMetadata,
  scenes: SceneInput[],
  opts: { now?: () => Date; ids?: IdProvider } = {},
): CutPlan {
  if (scenes.length === 0) throw new Error('Mindestens eine Szene nötig.');
  const ids = opts.ids ?? fallbackIds;
  const segments: Segment[] = [];
  scenes.forEach((scene, sceneIdx) => {
    if (!(scene.endSec > scene.startSec)) throw new Error(`Szene ${scene.id}: Ende muss nach Start liegen.`);
    let cursor = scene.startSec;
    let part = 0;
    while (cursor < scene.endSec - 1e-9) {
      const end = Math.min(cursor + style.maxSegmentSec, scene.endSec);
      const overlays: TextOverlay[] = [];
      if (scene.text && part === 0) {
        const isHook = style.strongFirstSentence && (scene.isHook === true || sceneIdx === 0);
        overlays.push({
          text: scene.text,
          startSec: 0,
          endSec: round3(end - cursor),
          position: isHook ? 'center' : style.subtitlePosition,
          style: isHook ? 'hook' : style.pillStyle,
          fontSize: isHook ? Math.max(style.subtitleFontSize, 56) : style.subtitleFontSize,
        });
      }
      const zooms: ZoomEffect[] =
        style.zoomStyle === 'none'
          ? []
          : [
              {
                startSec: 0,
                endSec: round3(end - cursor),
                fromScale: style.zoomFrom,
                toScale: style.zoomTo,
                focusX: 0.5,
                focusY: 0.5,
              },
            ];
      segments.push({
        id: ids.nextId(`seg-${scene.id}`),
        startSec: round3(cursor),
        endSec: round3(end),
        speed: style.tempo,
        overlays,
        zooms,
        transition: part === 0 ? style.transition : 'cut',
      });
      cursor = end;
      part++;
    }
  });
  return createCutPlan(source, segments, { styleId: style.id, now: opts.now, ids });
}

// ---------------------------------------------------------------------------
// FFmpeg-Argumente (immer Arrays, nie Shell-Strings)
// ---------------------------------------------------------------------------

/** Escaped Text für FFmpeg drawtext (Sonderzeichen, die die Filter-Syntax brechen würden). */
export function escapeDrawtext(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function overlayY(position: OverlayPosition): string {
  switch (position) {
    case 'top':
      return 'h*0.08';
    case 'center':
      return '(h-text_h)/2';
    case 'bottom':
      return 'h*0.82';
  }
}

function buildSegmentFilter(seg: Segment, index: number, fps: number): string {
  const parts: string[] = [];
  parts.push(`[0:v]trim=start=${seg.startSec}:end=${seg.endSec},setpts=PTS-STARTPTS`);
  // Auf 1080×1920 bringen (füllen + zentriert zuschneiden)
  parts.push('scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920');
  if (seg.speed !== 1) parts.push(`setpts=PTS/${seg.speed}`);
  for (const z of seg.zooms) {
    const frames = Math.max(1, Math.round((z.endSec - z.startSec) * fps));
    parts.push(
      `zoompan=z='min(${z.fromScale}+(${z.toScale}-${z.fromScale})*on/${frames},${z.toScale})':d=1:s=1080x1920:fps=${fps}`,
    );
  }
  for (const o of seg.overlays) {
    const fontSize = o.fontSize ?? 48;
    const box =
      o.style === 'pill-white'
        ? ':box=1:boxcolor=white@0.92:boxborderw=18:fontcolor=black'
        : o.style === 'pill-dark'
          ? ':box=1:boxcolor=black@0.75:boxborderw=18:fontcolor=white'
          : ':fontcolor=white:borderw=3:bordercolor=black@0.6';
    parts.push(
      `drawtext=text='${escapeDrawtext(o.text)}':fontsize=${fontSize}:x=(w-text_w)/2:y=${overlayY(o.position)}${box}:enable='between(t,${o.startSec},${o.endSec})'`,
    );
  }
  parts.push('setsar=1');
  return `${parts.join(',')}[v${index}]`;
}

/**
 * Baut die FFmpeg-Argumentliste für einen freigegebenen Plan.
 * Rückgabe ist ein Array – der Aufrufer übergibt es an spawn/execFile ohne Shell.
 */
export function buildFfmpegArgs(plan: CutPlan, inputPath: string, outputPath: string): string[] {
  if (!inputPath) throw new Error('Eingabepfad fehlt.');
  if (!outputPath) throw new Error('Ausgabepfad fehlt.');
  const fps = plan.source.fps ?? 30;
  const filters: string[] = [];
  plan.segments.forEach((seg, i) => {
    filters.push(buildSegmentFilter(seg, i, fps));
    if (plan.source.hasAudio) {
      const atempo = seg.speed !== 1 ? `,atempo=${seg.speed}` : '';
      filters.push(`[0:a]atrim=start=${seg.startSec}:end=${seg.endSec},asetpts=PTS-STARTPTS${atempo}[a${i}]`);
    }
  });
  const vLabels = plan.segments.map((_, i) => `[v${i}]`).join('');
  if (plan.source.hasAudio) {
    const aLabels = plan.segments.map((_, i) => `[a${i}]`).join('');
    filters.push(`${vLabels}${aLabels}concat=n=${plan.segments.length}:v=1:a=1[vout][aout]`);
  } else {
    filters.push(`${vLabels}concat=n=${plan.segments.length}:v=1:a=0[vout]`);
  }
  const args: string[] = [
    '-y',
    '-i',
    inputPath,
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[vout]',
  ];
  if (plan.source.hasAudio) args.push('-map', '[aout]', '-c:a', 'aac', '-b:a', '160k');
  args.push(
    '-c:v',
    'libx264',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(fps),
    '-s',
    '1080x1920',
    '-movflags',
    '+faststart',
    outputPath,
  );
  return args;
}

// ---------------------------------------------------------------------------
// Verify
// ---------------------------------------------------------------------------

export interface VerifyResult {
  ok: boolean;
  errors: string[];
  checks: {
    durationOk: boolean;
    resolutionOk: boolean;
    audioOk: boolean;
    expectedDurationSec: number;
    actualDurationSec: number;
    toleranceSec: number;
  };
}

export function verifyResult(plan: CutPlan, result: VideoMetadata, toleranceSec = 1.0): VerifyResult {
  const errors: string[] = [];
  const durationDiff = Math.abs(result.durationSec - plan.expectedDurationSec);
  const durationOk = durationDiff <= toleranceSec;
  if (!durationOk)
    errors.push(
      `Dauer weicht ab: erwartet ${plan.expectedDurationSec}s ±${toleranceSec}s, erhalten ${result.durationSec}s.`,
    );
  const resolutionOk = result.width === 1080 && result.height === 1920;
  if (!resolutionOk) errors.push(`Auflösung falsch: erwartet 1080×1920, erhalten ${result.width}×${result.height}.`);
  const audioOk = plan.source.hasAudio ? result.hasAudio : true;
  if (!audioOk) errors.push('Tonspur fehlt im Ergebnis, obwohl die Quelle Ton hat.');
  return {
    ok: errors.length === 0,
    errors,
    checks: {
      durationOk,
      resolutionOk,
      audioOk,
      expectedDurationSec: plan.expectedDurationSec,
      actualDurationSec: result.durationSec,
      toleranceSec,
    },
  };
}

// ---------------------------------------------------------------------------
// Workflow-Zustandsmaschine
// ---------------------------------------------------------------------------

export type WorkflowPhase = 'idle' | 'probed' | 'planned' | 'approved' | 'rejected' | 'rendered' | 'verified' | 'failed';

export interface WorkflowState {
  phase: WorkflowPhase;
  source?: VideoMetadata;
  plan?: CutPlan;
  approvedBy?: string;
  ffmpegArgs?: string[];
  verify?: VerifyResult;
  rejectionReason?: string;
}

export class VideoWorkbench {
  private state: WorkflowState = { phase: 'idle' };
  private readonly probeProvider?: ProbeProvider;
  private readonly now: () => Date;
  private readonly ids: IdProvider;

  constructor(deps: { probeProvider?: ProbeProvider; now?: () => Date; ids?: IdProvider } = {}) {
    this.probeProvider = deps.probeProvider;
    this.now = deps.now ?? (() => new Date());
    this.ids = deps.ids ?? fallbackIds;
  }

  getState(): WorkflowState {
    return { ...this.state };
  }

  get phase(): WorkflowPhase {
    return this.state.phase;
  }

  probe(metadata: VideoMetadata): VideoMetadata {
    if (metadata.durationSec <= 0) throw new Error('Probe: Dauer muss größer 0 sein.');
    if (metadata.width <= 0 || metadata.height <= 0) throw new Error('Probe: Auflösung muss positiv sein.');
    this.state = { phase: 'probed', source: metadata };
    return metadata;
  }

  async probeFile(filePath: string): Promise<VideoMetadata> {
    if (!this.probeProvider) throw new Error('Kein ProbeProvider injiziert – probe() mit Metadaten nutzen.');
    const meta = await this.probeProvider.probe(filePath);
    return this.probe(meta);
  }

  plan(segments: Segment[]): CutPlan {
    if (this.state.phase !== 'probed' || !this.state.source)
      throw new Error('Plan ist erst nach probe möglich.');
    const plan = createCutPlan(this.state.source, segments, { now: this.now, ids: this.ids });
    this.state = { ...this.state, phase: 'planned', plan };
    return plan;
  }

  planFromStyle(styleId: string, scenes: SceneInput[]): CutPlan {
    if (this.state.phase !== 'probed' || !this.state.source)
      throw new Error('Plan ist erst nach probe möglich.');
    const plan = createPlanFromStyle(getStyleCard(styleId), this.state.source, scenes, {
      now: this.now,
      ids: this.ids,
    });
    this.state = { ...this.state, phase: 'planned', plan };
    return plan;
  }

  approve(approvedBy = 'Alex'): CutPlan {
    if (this.state.phase !== 'planned' || !this.state.plan)
      throw new Error('Freigabe ist nur für einen vorhandenen Plan möglich.');
    const plan = this.state.plan;
    this.state = { ...this.state, phase: 'approved', approvedBy, rejectionReason: undefined };
    return plan;
  }

  reject(reason = ''): void {
    if (this.state.phase !== 'planned') throw new Error('Ablehnung ist nur in der Plan-Phase möglich.');
    this.state = { ...this.state, phase: 'rejected', rejectionReason: reason };
  }

  /** Erzeugt die FFmpeg-Argumentliste. Ohne Freigabe unmöglich. */
  render(inputPath: string, outputPath: string): string[] {
    if (this.state.phase !== 'approved' || !this.state.plan)
      throw new Error('Render ohne Freigabe ist nicht möglich. Bitte zuerst den Plan freigeben.');
    const args = buildFfmpegArgs(this.state.plan, inputPath, outputPath);
    this.state = { ...this.state, phase: 'rendered', ffmpegArgs: args };
    return args;
  }

  verify(result: VideoMetadata, toleranceSec = 1.0): VerifyResult {
    if (this.state.phase !== 'rendered' || !this.state.plan)
      throw new Error('Verify ist erst nach dem Render möglich.');
    const verify = verifyResult(this.state.plan, result, toleranceSec);
    this.state = { ...this.state, phase: verify.ok ? 'verified' : 'failed', verify };
    return verify;
  }

  reset(): void {
    this.state = { phase: 'idle' };
  }
}

// ---------------------------------------------------------------------------
// Remotion-Vorlagen (nur Daten + Szenen-Logik; Verdrahtung erfolgt in der App)
// ---------------------------------------------------------------------------

export interface RemotionSceneTemplate {
  kind: string;
  description: string;
  defaultDurationInFrames: number;
}

export interface RemotionScene {
  id: string;
  kind: string;
  durationInFrames: number;
  props: Record<string, string | number | boolean>;
}

export interface LernkarteProps {
  frage: string;
  antwort: string;
  fach?: string;
  erklaerung?: string;
}

export interface StickmanProps {
  text: string;
  emotion?: 'ruhig' | 'nachdenklich' | 'hoffnungsvoll';
  schlussSatz?: string;
}

export interface AnatomieBeschriftungProps {
  modellName: string;
  beschriftungen: { name: string; erklaerung: string }[];
}

export interface RemotionTemplate<P> {
  id: string;
  name: string;
  description: string;
  fps: number;
  width: 1080;
  height: 1920;
  sceneTemplates: RemotionSceneTemplate[];
  defaultProps: P;
}

export const REMOTION_TEMPLATES: {
  lernkarte: RemotionTemplate<LernkarteProps>;
  stickman: RemotionTemplate<StickmanProps>;
  anatomie: RemotionTemplate<AnatomieBeschriftungProps>;
} = {
  lernkarte: {
    id: 'lernkarte-animation',
    name: 'Lernkarte-Animation',
    description: 'Frage einblenden, Denkpause, Karte dreht sich zur Antwort, kurze Erklärung.',
    fps: 30,
    width: 1080,
    height: 1920,
    sceneTemplates: [
      { kind: 'frage', description: 'Frage groß einblenden', defaultDurationInFrames: 90 },
      { kind: 'denkpause', description: 'Countdown zum Nachdenken', defaultDurationInFrames: 90 },
      { kind: 'antwort', description: 'Karte dreht sich, Antwort erscheint', defaultDurationInFrames: 90 },
      { kind: 'erklaerung', description: 'Kurze Erklärung einblenden', defaultDurationInFrames: 120 },
    ],
    defaultProps: { frage: 'Beispielfrage?', antwort: 'Beispielantwort', fach: 'Pflege' },
  },
  stickman: {
    id: 'stickman-reflexion',
    name: 'Stickman-Reflexion',
    description: 'Stickman geht durch eine ruhige Szene, Reflexionstext erscheint zeilenweise.',
    fps: 30,
    width: 1080,
    height: 1920,
    sceneTemplates: [
      { kind: 'einstieg', description: 'Stickman betritt die Szene', defaultDurationInFrames: 60 },
      { kind: 'reflexion', description: 'Text zeilenweise einblenden', defaultDurationInFrames: 180 },
      { kind: 'schluss', description: 'Schlusssatz mit ruhigem Zoom', defaultDurationInFrames: 90 },
    ],
    defaultProps: { text: 'Geduld ist ein Teil des Lebens.', emotion: 'ruhig' },
  },
  anatomie: {
    id: 'anatomie-beschriftung',
    name: 'Anatomie-Beschriftung',
    description: 'Modell einblenden, Beschriftungen nacheinander hervorheben, Zusammenfassung.',
    fps: 30,
    width: 1080,
    height: 1920,
    sceneTemplates: [
      { kind: 'modell', description: 'Modell erscheint mit Titel', defaultDurationInFrames: 60 },
      { kind: 'beschriftung', description: 'Eine Beschriftung hervorheben', defaultDurationInFrames: 75 },
      { kind: 'zusammenfassung', description: 'Alle Beschriftungen als Liste', defaultDurationInFrames: 90 },
    ],
    defaultProps: { modellName: 'Herz', beschriftungen: [] },
  },
};

export function createLernkarteScenes(props: LernkarteProps): RemotionScene[] {
  if (!props.frage.trim()) throw new Error('Lernkarte: Frage fehlt.');
  if (!props.antwort.trim()) throw new Error('Lernkarte: Antwort fehlt.');
  const scenes: RemotionScene[] = [
    { id: 'frage', kind: 'frage', durationInFrames: 90, props: { text: props.frage, fach: props.fach ?? '' } },
    { id: 'denkpause', kind: 'denkpause', durationInFrames: 90, props: { countdownFrom: 3 } },
    { id: 'antwort', kind: 'antwort', durationInFrames: 90, props: { text: props.antwort } },
  ];
  if (props.erklaerung?.trim())
    scenes.push({ id: 'erklaerung', kind: 'erklaerung', durationInFrames: 120, props: { text: props.erklaerung } });
  return scenes;
}

export function createStickmanScenes(props: StickmanProps): RemotionScene[] {
  if (!props.text.trim()) throw new Error('Stickman: Text fehlt.');
  const lines = props.text.split('\n').map((l) => l.trim()).filter(Boolean);
  const scenes: RemotionScene[] = [
    { id: 'einstieg', kind: 'einstieg', durationInFrames: 60, props: { emotion: props.emotion ?? 'ruhig' } },
  ];
  lines.forEach((line, i) => {
    scenes.push({ id: `reflexion-${i + 1}`, kind: 'reflexion', durationInFrames: 90, props: { text: line } });
  });
  if (props.schlussSatz?.trim())
    scenes.push({ id: 'schluss', kind: 'schluss', durationInFrames: 90, props: { text: props.schlussSatz } });
  return scenes;
}

export function createAnatomieScenes(props: AnatomieBeschriftungProps): RemotionScene[] {
  if (!props.modellName.trim()) throw new Error('Anatomie: Modellname fehlt.');
  if (props.beschriftungen.length === 0) throw new Error('Anatomie: Mindestens eine Beschriftung nötig.');
  const scenes: RemotionScene[] = [
    { id: 'modell', kind: 'modell', durationInFrames: 60, props: { text: props.modellName } },
  ];
  props.beschriftungen.forEach((b, i) => {
    scenes.push({
      id: `beschriftung-${i + 1}`,
      kind: 'beschriftung',
      durationInFrames: 75,
      props: { name: b.name, erklaerung: b.erklaerung },
    });
  });
  scenes.push({
    id: 'zusammenfassung',
    kind: 'zusammenfassung',
    durationInFrames: 90,
    props: { text: props.beschriftungen.map((b) => b.name).join(', ') },
  });
  return scenes;
}

export function totalFrames(scenes: RemotionScene[]): number {
  return scenes.reduce((s, sc) => s + sc.durationInFrames, 0);
}

// ---------------------------------------------------------------------------
// WoopSocial-Post-Entwurf (nur vorbereiten – kein Senden in diesem Modul)
// ---------------------------------------------------------------------------

export type PostDraftStatus = 'entwurf' | 'freigegeben' | 'abgelehnt';

export interface SocialPostDraft {
  id: string;
  caption: string;
  hashtags: string[];
  /** KI-Kennzeichnung ist Pflicht – muss true sein. */
  aiDisclosure: true;
  platforms: string[];
  mediaPath?: string;
  status: PostDraftStatus;
  createdAt: string;
}

export function normalizeHashtags(raw: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const tag of raw) {
    const clean = tag.trim().replace(/^#+/, '').replace(/\s+/g, '');
    if (!clean) continue;
    const normalized = `#${clean}`;
    const key = normalized.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(normalized);
  }
  return out;
}

export function createPostDraft(input: {
  caption: string;
  hashtags?: string[];
  aiDisclosure: boolean;
  platforms?: string[];
  mediaPath?: string;
  id?: string;
  now?: () => Date;
  ids?: IdProvider;
}): SocialPostDraft {
  if (!input.caption.trim()) throw new Error('Caption darf nicht leer sein.');
  if (input.aiDisclosure !== true)
    throw new Error('KI-Kennzeichnung ist Pflicht: aiDisclosure muss true sein.');
  const hashtags = normalizeHashtags(input.hashtags ?? []);
  if (hashtags.length > 5) throw new Error(`Maximal 5 Hashtags erlaubt, erhalten: ${hashtags.length}.`);
  return {
    id: input.id ?? (input.ids ?? fallbackIds).nextId('post'),
    caption: input.caption.trim(),
    hashtags,
    aiDisclosure: true,
    platforms: input.platforms ?? ['instagram'],
    mediaPath: input.mediaPath,
    status: 'entwurf',
    createdAt: (input.now?.() ?? new Date()).toISOString(),
  };
}

export function approvePostDraft(draft: SocialPostDraft): SocialPostDraft {
  if (draft.status !== 'entwurf') throw new Error('Nur ein Entwurf kann freigegeben werden.');
  return { ...draft, status: 'freigegeben' };
}

export function rejectPostDraft(draft: SocialPostDraft): SocialPostDraft {
  if (draft.status !== 'entwurf') throw new Error('Nur ein Entwurf kann abgelehnt werden.');
  return { ...draft, status: 'abgelehnt' };
}

/** Fertiger Caption-Text inkl. Hashtags und KI-Kennzeichnung – zum Übernehmen in WoopSocial. */
export function formatPostText(draft: SocialPostDraft): string {
  const lines = [draft.caption];
  if (draft.hashtags.length > 0) lines.push('', draft.hashtags.join(' '));
  lines.push('', 'Hinweis: Dieses Video wurde mit KI-Unterstützung erstellt.');
  return lines.join('\n');
}
