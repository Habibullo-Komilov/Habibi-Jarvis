/**
 * Video-Werkbank 5.0 (Phase 8, v1.3.0) für Habibi Jarvis.
 * Effekte und Helfer für Alexs tägliche faceless Jarvis-Videos:
 * Speed-Ramps, Freeze, Story-Animation, Hook-Varianten (Auswahl EINER
 * Version – kein Spam), Kamera-Bewegungen, Shorts-Helfer, Storyboard
 * und selbst erzeugte SFX. Reine Logik, keine Framework-Importe.
 * Wie in Werkbank 3.0/4.0 gilt: Jeder Render-Plan braucht Alexs
 * Freigabe (requiresApproval ist immer true) und kostet ehrlich
 * „0 € (lokal)“, weil alles lokal mit FFmpeg läuft.
 */

export const COST_LABEL = '0 € (lokal)' as const;

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

// ---------------------------------------------------------------------------
// Speed-Ramps: Segmente mit Tempo von → bis, FFmpeg setpts/atempo
// ---------------------------------------------------------------------------

export interface SpeedRampSegmentInput {
  start: number;
  end: number;
  /** Tempo am Segment-Anfang (1 = normal, 0.5 = halb so schnell, 2 = doppelt). */
  from: number;
  /** Tempo am Segment-Ende. */
  to: number;
}

export interface SpeedRampSegment extends SpeedRampSegmentInput {
  /** Angewendetes Tempo nach Begrenzung auf 0.25–4. */
  appliedFrom: number;
  appliedTo: number;
  /** Mittelwert-Tempo, mit dem das Segment gerendert wird. */
  averageSpeed: number;
  originalSeconds: number;
  resultSeconds: number;
  wasClamped: boolean;
}

export interface SpeedRampPlan {
  kind: 'speed-ramp';
  segments: SpeedRampSegment[];
  /** Vollständige FFmpeg-Filterkette (Video + Audio, mit concat). */
  filterComplex: string;
  videoFilter: string;
  audioFilter: string;
  originalSeconds: number;
  resultSeconds: number;
  requiresApproval: true;
  costLabel: typeof COST_LABEL;
  summary: string;
  honestNote: string;
}

/** atempo kann nur 0.5–2.0 pro Schritt – größere Faktoren werden verkettet. */
function atempoChain(speed: number): string {
  const factors: number[] = [];
  let rest = speed;
  while (rest > 2) {
    factors.push(2);
    rest /= 2;
  }
  while (rest < 0.5) {
    factors.push(0.5);
    rest /= 0.5;
  }
  factors.push(round2(rest * 1000) / 1000);
  return factors.map((f) => `atempo=${f.toFixed(3).replace(/0+$/, '').replace(/\.$/, '.0')}`).join(',');
}

/**
 * Baut den Speed-Ramp-Plan. Ehrliche Näherung: Jedes Segment wird mit
 * seinem Mittelwert-Tempo gerendert (setpts/atempo sind pro Segment
 * konstant). Wer eine feinere Rampe will, teilt sie in mehr Segmente.
 * Die Ergebnis-Dauer ist exakt Dauer ÷ Mittelwert-Tempo pro Segment.
 * Bereiche außerhalb der Segmente werden nicht übernommen – das steht
 * ehrlich im Plan.
 */
export function speedRampPlan(segments: SpeedRampSegmentInput[]): SpeedRampPlan {
  const input = [...(segments ?? [])].sort((a, b) => a.start - b.start);
  if (!input.length) throw new Error('Speed-Ramp braucht mindestens ein Segment (Start, Ende, Tempo von → bis).');

  const built: SpeedRampSegment[] = input.map((s, i) => {
    if (!(s.end > s.start)) throw new Error(`Segment ${i + 1}: Ende muss nach dem Start liegen.`);
    if (!(s.from > 0) || !(s.to > 0)) throw new Error(`Segment ${i + 1}: Tempo muss größer als 0 sein.`);
    const appliedFrom = clamp(s.from, 0.25, 4);
    const appliedTo = clamp(s.to, 0.25, 4);
    const averageSpeed = round2(((appliedFrom + appliedTo) / 2) * 1000) / 1000;
    const originalSeconds = round2(s.end - s.start);
    return {
      ...s,
      appliedFrom,
      appliedTo,
      averageSpeed,
      originalSeconds,
      resultSeconds: round2(originalSeconds / averageSpeed),
      wasClamped: appliedFrom !== s.from || appliedTo !== s.to,
    };
  });

  const videoParts: string[] = [];
  const audioParts: string[] = [];
  built.forEach((s, i) => {
    videoParts.push(`[0:v]trim=start=${s.start}:end=${s.end},setpts=(PTS-STARTPTS)/${s.averageSpeed}[v${i}]`);
    audioParts.push(`[0:a]atrim=start=${s.start}:end=${s.end},asetpts=PTS-STARTPTS,${atempoChain(s.averageSpeed)}[a${i}]`);
  });
  const concatInputs = built.map((_, i) => `[v${i}][a${i}]`).join('');
  const filterComplex = [...videoParts, ...audioParts, `${concatInputs}concat=n=${built.length}:v=1:a=1[vout][aout]`].join(';');

  const originalSeconds = round2(built.reduce((sum, s) => sum + s.originalSeconds, 0));
  const resultSeconds = round2(built.reduce((sum, s) => sum + s.resultSeconds, 0));
  const clampedCount = built.filter((s) => s.wasClamped).length;

  return {
    kind: 'speed-ramp',
    segments: built,
    filterComplex,
    videoFilter: videoParts.join(';'),
    audioFilter: audioParts.join(';'),
    originalSeconds,
    resultSeconds,
    requiresApproval: true,
    costLabel: COST_LABEL,
    summary: `Speed-Ramp: ${built.length} Segment${built.length === 1 ? '' : 'e'}, ${originalSeconds} s werden zu ${resultSeconds} s. Rendern nur nach deiner Freigabe. Kosten: ${COST_LABEL}.`,
    honestNote:
      `Jedes Segment läuft mit seinem Mittelwert-Tempo (Näherung – für feinere Rampen mehr Segmente setzen). ` +
      `Bereiche außerhalb der Segmente werden nicht ins Ergebnis übernommen.` +
      (clampedCount ? ` ${clampedCount} Segment(e) wurde(n) auf Tempo 0.25–4 begrenzt.` : ''),
  };
}

// ---------------------------------------------------------------------------
// Freeze: Bild an einer Stelle einfrieren (trim + loop, Ton: Stille)
// ---------------------------------------------------------------------------

export interface FreezePlan {
  kind: 'freeze';
  atSeconds: number;
  freezeSeconds: number;
  filterComplex: string;
  videoFilter: string;
  audioFilter: string;
  /** Das Ergebnis wird um genau diese Sekunden länger als das Original. */
  addedSeconds: number;
  requiresApproval: true;
  costLabel: typeof COST_LABEL;
  summary: string;
  honestNote: string;
}

/**
 * Freeze-Plan: Das Bild bei atSeconds wird für durationSeconds
 * eingefroren (trim auf ein Einzelbild + loop). Der Ton pausiert in
 * dieser Zeit (Stille), damit Bild und Ton synchron bleiben.
 * Die Gesamtlänge des Originals kennt diese Funktion nicht – ehrlich
 * angegeben wird nur die Verlängerung.
 */
export function freezePlan(atSeconds: number, durationSeconds: number): FreezePlan {
  if (!(atSeconds >= 0)) throw new Error('Freeze-Zeitpunkt muss 0 oder größer sein.');
  if (!(durationSeconds > 0)) throw new Error('Freeze-Dauer muss größer als 0 sein.');
  const at = round2(atSeconds);
  const dur = round2(durationSeconds);
  const frameEnd = round2(at + 0.04);

  const videoFilter = [
    `[0:v]trim=end=${at},setpts=PTS-STARTPTS[vpre]`,
    `[0:v]trim=start=${at}:end=${frameEnd},setpts=PTS-STARTPTS,loop=loop=-1:size=1:start=0,trim=duration=${dur},setpts=PTS-STARTPTS[vfreeze]`,
    `[0:v]trim=start=${at},setpts=PTS-STARTPTS[vpost]`,
    `[vpre][vfreeze][vpost]concat=n=3:v=1:a=0[vout]`,
  ].join(';');
  const audioFilter = [
    `[0:a]atrim=end=${at},asetpts=PTS-STARTPTS[apre]`,
    `anullsrc=channel_layout=stereo:sample_rate=48000,atrim=duration=${dur}[afreeze]`,
    `[0:a]atrim=start=${at},asetpts=PTS-STARTPTS[apost]`,
    `[apre][afreeze][apost]concat=n=3:v=0:a=1[aout]`,
  ].join(';');

  return {
    kind: 'freeze',
    atSeconds: at,
    freezeSeconds: dur,
    filterComplex: `${videoFilter};${audioFilter}`,
    videoFilter,
    audioFilter,
    addedSeconds: dur,
    requiresApproval: true,
    costLabel: COST_LABEL,
    summary: `Freeze bei ${at} s für ${dur} s – das Video wird ${dur} s länger. Rendern nur nach deiner Freigabe. Kosten: ${COST_LABEL}.`,
    honestNote:
      'Das Standbild wird per trim + loop erzeugt (Alternative wäre tpad). Während des Freeze ist der Ton still, damit alles synchron bleibt. ' +
      'Liegt der Zeitpunkt hinter dem Video-Ende, schlägt der Render ehrlich fehl statt ein falsches Bild zu erfinden.',
  };
}

// ---------------------------------------------------------------------------
// Story-Animation: Geschichte → Szenen → Render-Plan mit Freigabe-Punkten
// ---------------------------------------------------------------------------

export interface StoryScene {
  id: string;
  index: number;
  text: string;
  durationSeconds: number;
  startSec: number;
  endSec: number;
  /** Deutsche Bildbeschreibung (faceless, keine Personen, kein Gesicht). */
  imageDescription: string;
  /** Englischer Prompt-Baustein für HyperFrames. */
  hyperFramesPrompt: string;
  cameraMoveId: string;
}

const STORY_CAMERA_CYCLE = ['push-in', 'orbit', 'schwenk', 'pull-back'];
const WORDS_PER_SECOND = 2.3; // ruhiges deutsches Sprechtempo ≈ 140 Wörter/Minute

function estimateSeconds(text: string): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.round(clamp(words / WORDS_PER_SECOND, 2.5, 9) * 10) / 10;
}

/**
 * Zerlegt eine Geschichte in Szenen: Jeder Satz wird eine Szene mit
 * Text, ehrlich geschätzter Dauer (Sprechtempo) und einer
 * Bildbeschreibung für HyperFrames. Alle Bilder sind faceless –
 * keine Personen, kein Gesicht, passend zu Alexs Regel.
 */
export function storyToScenes(story: string): StoryScene[] {
  const raw = (story ?? '').trim();
  if (!raw) return [];
  const sentences = (raw.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) ?? [])
    .map((s) => s.trim())
    .filter(Boolean);
  let cursor = 0;
  return sentences.map((text, i) => {
    const durationSeconds = estimateSeconds(text);
    const startSec = round2(cursor);
    const endSec = round2(cursor + durationSeconds);
    cursor = endSec;
    const short = text.length > 70 ? `${text.slice(0, 67)}…` : text;
    return {
      id: `szene-${i + 1}`,
      index: i,
      text,
      durationSeconds,
      startSec,
      endSec,
      imageDescription: `Faceless Szene ohne Personen und ohne Gesicht, Hochformat 1080×1920: ruhiges Bild, das diesen Satz zeigt – „${short}“`,
      hyperFramesPrompt: `faceless scene, no people, no face, calm warm light, vertical 9:16, gentle motion: ${short}`,
      cameraMoveId: STORY_CAMERA_CYCLE[i % STORY_CAMERA_CYCLE.length]!,
    };
  });
}

export interface ApprovalPoint {
  id: string;
  label: string;
  description: string;
}

export interface StoryRenderPlan {
  kind: 'story';
  scenes: StoryScene[];
  totalSeconds: number;
  approvalPoints: ApprovalPoint[];
  requiresApproval: true;
  costLabel: typeof COST_LABEL;
  summary: string;
  honestNote: string;
}

/** Render-Plan für die Story-Animation – mit festen Freigabe-Punkten. */
export function storyRenderPlan(scenes: StoryScene[]): StoryRenderPlan {
  const list = scenes ?? [];
  if (!list.length) throw new Error('Story-Plan braucht mindestens eine Szene – bitte zuerst eine Geschichte eingeben.');
  const totalSeconds = round2(list.reduce((sum, s) => sum + s.durationSeconds, 0));
  return {
    kind: 'story',
    scenes: list,
    totalSeconds,
    approvalPoints: [
      { id: 'storyboard', label: 'Storyboard ansehen', description: 'Jede Szene mit Bildbeschreibung und Text prüfen.' },
      { id: 'texte', label: 'Texte prüfen', description: 'Sätze lesen: richtig, verständlich, keine fremden Namen?' },
      { id: 'render', label: 'Render freigeben', description: 'Erst nach dieser Freigabe rendert Jarvis das Video.' },
      { id: 'posten', label: 'Ergebnis prüfen', description: 'Fertiges Video ansehen, dann erst posten (KI-Kennzeichnung nicht vergessen).' },
    ],
    requiresApproval: true,
    costLabel: COST_LABEL,
    summary: `Story-Animation: ${list.length} Szenen, ca. ${totalSeconds} Sekunden. Rendern nur nach deiner Freigabe. Kosten: ${COST_LABEL}.`,
    honestNote: 'Die Szenen-Dauern sind Schätzungen nach Sprechtempo – die echte Länge steht erst nach dem Rendern fest. Alle Bilder sind faceless (keine Personen, kein Gesicht).',
  };
}

// ---------------------------------------------------------------------------
// Hook-Varianten: 3 Vorschläge, gepostet wird genau EINE (kein Spam)
// ---------------------------------------------------------------------------

export type HookKind = 'frage' | 'zahl' | 'ueberraschung';

export interface HookVariant {
  id: string;
  kind: HookKind;
  label: string;
  text: string;
}

export interface HookVariantsResult {
  topic: string;
  variants: HookVariant[];
  note: string;
}

export const HOOK_NOTE = 'Drei Varianten zur Auswahl – nur eine wird gepostet, die anderen werden verworfen (kein Spam).';

function firstSentence(text: string): string {
  const m = (text ?? '').trim().match(/[^.!?…]+[.!?…]?/);
  return m ? m[0].trim() : '';
}

/**
 * Erzeugt genau 3 Hook-Varianten zum Thema: Frage, Zahl/Fakt und
 * Überraschung. Ehrlich: Die Zahl-Variante nennt nur die Anzahl der
 * Punkte im Video („3 Dinge …“) oder eine Zahl, die wirklich im
 * Skript steht – es werden keine Fakten erfunden.
 */
export function hookVariants(topic: string, baseScript: string): HookVariantsResult {
  const t = (topic ?? '').trim();
  if (!t) throw new Error('Hook-Varianten brauchen ein Thema.');
  const scriptFirst = firstSentence(baseScript);
  const numberInScript = (baseScript ?? '').match(/\d+/)?.[0];
  const variants: HookVariant[] = [
    {
      id: 'hook-frage',
      kind: 'frage',
      label: 'Frage',
      text: `Hast du dich schon einmal gefragt, was ${t} wirklich bedeutet?`,
    },
    {
      id: 'hook-zahl',
      kind: 'zahl',
      label: 'Zahl/Fakt',
      text: numberInScript
        ? `${numberInScript} – diese Zahl aus dem Skript erklärt ${t} besser als alles andere.`
        : `3 Dinge über ${t}, die du kennen solltest – Nummer 3 überrascht die meisten.`,
    },
    {
      id: 'hook-ueberraschung',
      kind: 'ueberraschung',
      label: 'Überraschung',
      text: scriptFirst
        ? `Das hat mich bei ${t} wirklich überrascht: ${scriptFirst}`
        : `Das über ${t} hat mich wirklich überrascht – bleib bis zum Ende.`,
    },
  ];
  return { topic: t, variants, note: HOOK_NOTE };
}

export interface HookPickResult {
  selected: HookVariant;
  /** Die verworfenen Varianten – dokumentiert, damit nichts doppelt gepostet wird. */
  discarded: HookVariant[];
  note: string;
}

/** Wählt genau eine Hook-Variante; die anderen werden als verworfen dokumentiert. */
export function pickHookVariant(variants: HookVariant[], id: string): HookPickResult {
  const list = variants ?? [];
  const selected = list.find((v) => v.id === id);
  if (!selected) throw new Error(`Hook-Variante „${id}“ gibt es nicht – bitte eine der angezeigten Varianten wählen.`);
  return {
    selected,
    discarded: list.filter((v) => v.id !== id),
    note: `Gewählt: „${selected.label}“. Die anderen ${list.length - 1} Varianten sind verworfen – nur eine wird gepostet.`,
  };
}

// ---------------------------------------------------------------------------
// Kamera-Bewegungen: 15 Bewegungen, deutscher Name + englischer Prompt
// ---------------------------------------------------------------------------

export interface CameraMove {
  id: string;
  nameDe: string;
  promptEn: string;
  descriptionDe: string;
  bestForDe: string;
}

const CAMERA_MOVES: CameraMove[] = [
  { id: 'orbit', nameDe: 'Orbit (Kreisfahrt)', promptEn: 'slow orbital camera move around the subject, 360 degree arc', descriptionDe: 'Die Kamera kreist langsam um das Motiv.', bestForDe: 'Objekte und Räume von allen Seiten zeigen' },
  { id: 'dolly-zoom', nameDe: 'Dolly-Zoom', promptEn: 'dolly zoom effect, background stretches while subject stays same size', descriptionDe: 'Kamera fährt vor, Zoom geht zurück – der Hintergrund „wächst“.', bestForDe: 'Überraschung und Spannung' },
  { id: 'fpv-drohne', nameDe: 'FPV-Drohne', promptEn: 'fast FPV drone flight through the scene, dynamic banking turns', descriptionDe: 'Schneller Drohnenflug durch die Szene wie aus Pilotensicht.', bestForDe: 'Energie und Tempo' },
  { id: 'crash-zoom', nameDe: 'Crash-Zoom', promptEn: 'sudden crash zoom into the subject, fast punch-in', descriptionDe: 'Plötzlicher, schneller Zoom aufs Motiv.', bestForDe: 'Witziger oder schockierender Moment' },
  { id: 'untersicht', nameDe: 'Untersicht', promptEn: 'low angle shot looking up, heroic perspective', descriptionDe: 'Kamera tief unten, Blick nach oben – wirkt stark und groß.', bestForDe: 'Motiv groß und wichtig zeigen' },
  { id: 'pov', nameDe: 'POV (Ich-Sicht)', promptEn: 'first-person POV shot, seeing through the character eyes', descriptionDe: 'Man sieht die Szene durch die Augen der Figur.', bestForDe: 'Zuschauer mitten ins Geschehen holen' },
  { id: 'kran', nameDe: 'Kranfahrt', promptEn: 'smooth crane shot rising up and revealing the scene', descriptionDe: 'Kamera steigt langsam auf und zeigt immer mehr.', bestForDe: 'Ruhiger, großer Überblick am Ende' },
  { id: 'bullet-time', nameDe: 'Bullet-Time', promptEn: 'bullet time freeze with camera orbiting the frozen moment', descriptionDe: 'Zeit friert ein, die Kamera kreist um den Moment.', bestForDe: 'Einen einzigen starken Moment feiern' },
  { id: 'travelling', nameDe: 'Travelling (Seitfahrt)', promptEn: 'lateral tracking shot moving sideways alongside the subject', descriptionDe: 'Kamera fährt seitlich neben dem Motiv her.', bestForDe: 'Bewegung begleiten, z. B. Gehen' },
  { id: 'top-down', nameDe: 'Top-Down (von oben)', promptEn: 'top-down overhead shot looking straight down', descriptionDe: 'Kamera schaut senkrecht von oben herunter.', bestForDe: 'Übersicht, Muster, Schreibtisch-Szenen' },
  { id: 'selfie', nameDe: 'Selfie-Sicht', promptEn: 'handheld selfie-style shot at arm length, slight natural shake', descriptionDe: 'Wie selbst mit dem Handy gefilmt, leicht wackelig und echt.', bestForDe: 'Persönliche, ehrliche Ansprache' },
  { id: 'pull-back', nameDe: 'Pull-Back (Rückfahrt)', promptEn: 'slow pull-back reveal, camera moves away showing more context', descriptionDe: 'Kamera fährt zurück und zeigt immer mehr Umgebung.', bestForDe: 'Überraschende Enthüllung am Ende' },
  { id: 'spirale', nameDe: 'Spirale', promptEn: 'spiraling camera move rising while circling the subject', descriptionDe: 'Kamera kreist und steigt gleichzeitig wie eine Spirale.', bestForDe: 'Traumhafte, ruhige Szenen' },
  { id: 'push-in', nameDe: 'Push-In (Hinfahrt)', promptEn: 'slow push-in towards the subject, growing intensity', descriptionDe: 'Kamera fährt langsam aufs Motiv zu – Spannung steigt.', bestForDe: 'Wichtigen Satz betonen' },
  { id: 'schwenk', nameDe: 'Schwenk', promptEn: 'smooth pan across the scene from left to right', descriptionDe: 'Kamera schwenkt ruhig von links nach rechts.', bestForDe: 'Landschaft und Räume zeigen' },
];

/** Alle 15 Kamera-Bewegungen (Kopie, damit Aufrufer nichts verändern). */
export function cameraMoves(): CameraMove[] {
  return CAMERA_MOVES.map((m) => ({ ...m }));
}

/** Hängt den englischen Prompt-Baustein einer Kamera-Bewegung an einen Prompt. */
export function applyCameraMove(prompt: string, moveId: string): string {
  const move = CAMERA_MOVES.find((m) => m.id === moveId);
  if (!move) throw new Error(`Kamera-Bewegung „${moveId}“ gibt es nicht – bitte eine aus der Liste wählen.`);
  const base = (prompt ?? '').trim().replace(/[,\s]+$/, '');
  return base ? `${base}, ${move.promptEn}` : move.promptEn;
}

// ---------------------------------------------------------------------------
// Shorts-Helfer: bestes Fenster nach Energie (Vorschlag, Freigabe nötig)
// ---------------------------------------------------------------------------

export interface EnergySegment {
  start: number;
  end: number;
  /** Energie 0–10 (z. B. Lautstärke/Bewegung) – gemessen oder ehrlich geschätzt. */
  energy: number;
  label: string;
}

export interface ShortMoment {
  start: number;
  end: number;
  seconds: number;
  /** Energie-Summe (Energie × überlappende Sekunden) im Fenster. */
  energyScore: number;
  labels: string[];
  note: string;
  requiresApproval: true;
  costLabel: typeof COST_LABEL;
}

/**
 * Sucht das Fenster mit der höchsten Energie-Summe: Kandidaten starten
 * an jedem Segment-Anfang und sind targetSeconds lang; gezählt wird
 * Energie × überlappende Sekunden. Bei Gleichstand gewinnt das
 * früheste Fenster. Das Ergebnis ist nur ein Vorschlag.
 */
export function suggestShortMoment(segments: EnergySegment[], targetSeconds = 30): ShortMoment {
  const list = [...(segments ?? [])].filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  if (!list.length) throw new Error('Shorts-Helfer braucht Segmente mit Energie-Werten.');
  const target = Math.max(1, targetSeconds || 30);
  const lastEnd = Math.max(...list.map((s) => s.end));

  let best: ShortMoment | null = null;
  for (const seg of list) {
    const start = seg.start;
    const end = Math.min(start + target, lastEnd);
    if (end <= start) continue;
    let score = 0;
    const labels: string[] = [];
    for (const s of list) {
      const overlap = Math.min(s.end, end) - Math.max(s.start, start);
      if (overlap > 0) {
        score += clamp(s.energy, 0, 10) * overlap;
        if (s.label && !labels.includes(s.label)) labels.push(s.label);
      }
    }
    const candidate: ShortMoment = {
      start: round2(start),
      end: round2(end),
      seconds: round2(end - start),
      energyScore: round2(score),
      labels,
      note: 'Vorschlag – Freigabe nötig',
      requiresApproval: true,
      costLabel: COST_LABEL,
    };
    if (!best || candidate.energyScore > best.energyScore) best = candidate;
  }
  if (!best) throw new Error('Kein gültiges Short-Fenster gefunden.');
  return best;
}

export interface ShortPlan {
  kind: 'short';
  moment: ShortMoment;
  ffmpegFilter: string;
  steps: string[];
  approvalPoints: ApprovalPoint[];
  requiresApproval: true;
  costLabel: typeof COST_LABEL;
  summary: string;
  honestNote: string;
}

/** Plan, um aus dem vorgeschlagenen Moment ein Short zu schneiden. */
export function shortPlan(moment: ShortMoment): ShortPlan {
  if (!moment || !(moment.end > moment.start)) throw new Error('Short-Plan braucht einen gültigen Moment (Ende nach Start).');
  const ffmpegFilter =
    `[0:v]trim=start=${moment.start}:end=${moment.end},setpts=PTS-STARTPTS,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[vout];` +
    `[0:a]atrim=start=${moment.start}:end=${moment.end},asetpts=PTS-STARTPTS[aout]`;
  return {
    kind: 'short',
    moment,
    ffmpegFilter,
    steps: [
      `Ausschnitt ${moment.start} s bis ${moment.end} s schneiden (${moment.seconds} s).`,
      'Auf Hochformat 1080×1920 bringen (Mitte bleibt sichtbar).',
      'Deutsche Stimme behalten, englische Untertitel einbrennen.',
      'KI-Kennzeichnung und maximal 5 Hashtags beim Posten setzen.',
    ],
    approvalPoints: [
      { id: 'moment', label: 'Moment prüfen', description: 'Ist das wirklich die stärkste Stelle? Vorschlag ansehen, dann freigeben.' },
      { id: 'render', label: 'Render freigeben', description: 'Erst nach dieser Freigabe schneidet Jarvis das Short.' },
    ],
    requiresApproval: true,
    costLabel: COST_LABEL,
    summary: `Short: ${moment.seconds} s ab ${moment.start} s (Energie-Wert ${moment.energyScore}). Vorschlag – Freigabe nötig. Kosten: ${COST_LABEL}.`,
    honestNote: 'Die Energie-Werte kommen aus den Segment-Daten – der Helfer rät keine Inhalte, er wählt nur das stärkste Fenster. Alex entscheidet, ob der Moment wirklich gut ist.',
  };
}

// ---------------------------------------------------------------------------
// Storyboard: Raster + Freigabe-Karte
// ---------------------------------------------------------------------------

export interface StoryboardRow {
  index: number;
  sceneId: string;
  imageDescription: string;
  text: string;
  durationSeconds: number;
  startSec: number;
  endSec: number;
  cameraMoveId: string;
  cameraNameDe: string;
}

export interface Storyboard {
  rows: StoryboardRow[];
  totalSeconds: number;
  sceneCount: number;
}

/** Baut das Storyboard-Raster aus den Szenen (Bild, Text, Dauer, Kamera). */
export function buildStoryboard(scenes: StoryScene[]): Storyboard {
  const list = scenes ?? [];
  let cursor = 0;
  const rows: StoryboardRow[] = list.map((s, i) => {
    const move = CAMERA_MOVES.find((m) => m.id === s.cameraMoveId) ?? CAMERA_MOVES.find((m) => m.id === 'push-in')!;
    const startSec = round2(cursor);
    const endSec = round2(cursor + s.durationSeconds);
    cursor = endSec;
    return {
      index: i,
      sceneId: s.id,
      imageDescription: s.imageDescription,
      text: s.text,
      durationSeconds: s.durationSeconds,
      startSec,
      endSec,
      cameraMoveId: move.id,
      cameraNameDe: move.nameDe,
    };
  });
  return { rows, totalSeconds: round2(cursor), sceneCount: rows.length };
}

export interface StoryboardApproval {
  kind: 'storyboard';
  title: string;
  beforeLabel: string;
  afterLabel: string;
  totalSeconds: number;
  sceneCount: number;
  checks: string[];
  requiresApproval: true;
  costLabel: typeof COST_LABEL;
  summary: string;
}

/** Freigabe-Karte zum Storyboard: Vorher-Übersicht, Gesamtzeit, Prüfpunkte. */
export function storyboardApproval(board: Storyboard): StoryboardApproval {
  if (!board || !board.rows.length) throw new Error('Freigabe-Karte braucht ein Storyboard mit mindestens einer Szene.');
  return {
    kind: 'storyboard',
    title: 'Storyboard freigeben?',
    beforeLabel: `Vorher: ${board.sceneCount} Szenen als Text und Bildbeschreibung`,
    afterLabel: `Nachher: Video mit ${board.sceneCount} Szenen, ca. ${board.totalSeconds} Sekunden`,
    totalSeconds: board.totalSeconds,
    sceneCount: board.sceneCount,
    checks: [
      'Jede Szene ansehen: Bildbeschreibung und Text passen zusammen?',
      'Alle Bilder faceless – keine Personen, kein Gesicht, keine Familie?',
      'Texte laut lesen: verständlich und fehlerfrei?',
      `Gesamtzeit prüfen: ca. ${board.totalSeconds} Sekunden – passt das fürs Video?`,
      'Kamera-Bewegungen prüfen: ruhig genug, nichts wirkt hektisch?',
      'Nach dem Rendern: KI-Kennzeichnung beim Posten setzen.',
    ],
    requiresApproval: true,
    costLabel: COST_LABEL,
    summary: `Storyboard: ${board.sceneCount} Szenen, ca. ${board.totalSeconds} Sekunden. Rendern erst nach deiner Freigabe. Kosten: ${COST_LABEL}.`,
  };
}

// ---------------------------------------------------------------------------
// SFX: selbst erzeugte Effekte (FFmpeg-Synthese, keine fremden Sounds)
// ---------------------------------------------------------------------------

export interface SfxEntry {
  id: string;
  nameDe: string;
  descriptionDe: string;
  /** Wie der Effekt erzeugt wird (FFmpeg-Lavfi-Synthese, ehrlich beschrieben). */
  generation: string;
  durationSeconds: number;
  license: 'selbst erzeugt, frei verwendbar';
}

const SFX_CATALOG: SfxEntry[] = [
  {
    id: 'klick',
    nameDe: 'Klick',
    descriptionDe: 'Kurzer, sauberer Klick für Knöpfe und Szenenwechsel.',
    generation: 'FFmpeg: sine=frequency=1800:duration=0.06 mit schnellem Fade-out (afade) – ein synthetischer Ton, keine Aufnahme.',
    durationSeconds: 0.06,
    license: 'selbst erzeugt, frei verwendbar',
  },
  {
    id: 'whoosh',
    nameDe: 'Whoosh',
    descriptionDe: 'Luftiger Wisch für Übergänge und schnelle Bewegungen.',
    generation: 'FFmpeg: anoisesrc (weißes Rauschen) durch Bandpass-Filter mit Fade-in/out – komplett synthetisch.',
    durationSeconds: 0.6,
    license: 'selbst erzeugt, frei verwendbar',
  },
  {
    id: 'pling',
    nameDe: 'Pling',
    descriptionDe: 'Heller, freundlicher Ton für „fertig“ oder eine neue Info.',
    generation: 'FFmpeg: sine=frequency=1318 (Ton E6) mit langem Ausklang (afade) – synthetisch erzeugt.',
    durationSeconds: 0.8,
    license: 'selbst erzeugt, frei verwendbar',
  },
  {
    id: 'herzschlag',
    nameDe: 'Herzschlag',
    descriptionDe: 'Ruhiger Doppel-Schlag für Pflege- und Gesundheits-Szenen.',
    generation: 'FFmpeg: tiefer sine-Ton (55 Hz) mit Tremolo-Puls – eine ehrliche Annäherung, keine echte Aufnahme.',
    durationSeconds: 2,
    license: 'selbst erzeugt, frei verwendbar',
  },
  {
    id: 'regen',
    nameDe: 'Regen',
    descriptionDe: 'Sanftes Regenrauschen für ruhige Lebens-Szenen.',
    generation: 'FFmpeg: anoisesrc=color=pink mit Tiefpass (lowpass) und leiser Lautstärke – synthetisches Rauschen.',
    durationSeconds: 5,
    license: 'selbst erzeugt, frei verwendbar',
  },
  {
    id: 'vogel',
    nameDe: 'Vogelzwitschern',
    descriptionDe: 'Leichtes Zwitschern für Natur- und Morgen-Szenen.',
    generation: 'FFmpeg: hoher sine-Ton (2400 Hz) mit Vibrato – eine einfache Annäherung an Zwitschern, kein echtes Vogelgeräusch.',
    durationSeconds: 1.5,
    license: 'selbst erzeugt, frei verwendbar',
  },
];

/** Katalog der selbst erzeugbaren SFX (Kopie). */
export function sfxCatalog(): SfxEntry[] {
  return SFX_CATALOG.map((s) => ({ ...s }));
}

/**
 * FFmpeg-Lavfi-Quelle + Filter für einen SFX, z. B. als
 * `-f lavfi -i "<sfxFilter>"`. Alles synthetisch, keine fremden Sounds.
 */
export function sfxFilter(sfxId: string): string {
  switch (sfxId) {
    case 'klick':
      return 'sine=frequency=1800:duration=0.06,afade=t=out:st=0.01:d=0.05,volume=0.7';
    case 'whoosh':
      return 'anoisesrc=color=white:duration=0.6:amplitude=0.5,bandpass=f=1200:width_type=h:w=900,afade=t=in:st=0:d=0.15,afade=t=out:st=0.3:d=0.3,volume=0.6';
    case 'pling':
      return 'sine=frequency=1318:duration=0.8,afade=t=out:st=0.05:d=0.75,volume=0.6';
    case 'herzschlag':
      return 'sine=frequency=55:duration=2,tremolo=f=1.1:d=0.9,lowpass=f=160,volume=0.9';
    case 'regen':
      return 'anoisesrc=color=pink:duration=5:amplitude=0.4,lowpass=f=1200,volume=0.25';
    case 'vogel':
      return 'sine=frequency=2400:duration=1.5,vibrato=f=9:d=0.6,afade=t=in:st=0:d=0.1,afade=t=out:st=1.2:d=0.3,volume=0.35';
    default:
      throw new Error(`SFX „${sfxId}“ gibt es nicht – bitte einen Effekt aus dem Katalog wählen.`);
  }
}
