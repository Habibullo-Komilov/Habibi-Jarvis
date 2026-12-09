/**
 * Video-Werkbank 4.0 (Phase 7, v1.2.0) für Habibi Jarvis.
 * Schnitt per Anweisung: Alex sagt in einfachen Worten, wie das Video
 * werden soll („Hook vorne, Untertitel groß, Musik leise …“), und dieses
 * Modul macht daraus einen Schnittplan als Daten – plus Untertitel-Spur
 * (SRT) aus Whisper-Wortzeiten und eine Vorher/Nachher-Beschreibung für
 * die Freigabe-Karte. Reine Logik, keine Framework-Importe, kein echtes
 * Rendern. Wie in Werkbank 3.0 gilt: Kein Render ohne Freigabe
 * (needsApproval ist immer true).
 */

// ---------------------------------------------------------------------------
// Schnitt-Anweisung: deutsche Worte → strukturierte Anweisung
// ---------------------------------------------------------------------------

export interface EditInstruction {
  /** Hook (starker Anfang) steht vorne als erste Szene. */
  hookFirst: boolean;
  /** Untertitel-Größe: normal, groß oder riesig. */
  subtitleSize: 'normal' | 'large' | 'xlarge';
  /** Musik-Lautstärke 0..1 (leise 0.15, normal 0.3, laut 0.5). */
  musicVolume: number;
  /** Logo-Szene am Ende. */
  logoAtEnd: boolean;
  /** Ziel-Länge in Sekunden (kürzt den Plan proportional). */
  targetSeconds?: number;
  /** Stil-Wort, z. B. 'ruhig', 'schnell' oder 'erklärend'. */
  style?: string;
  /** Untertitel an/aus („ohne Untertitel“ schaltet sie aus). */
  subtitlesEnabled: boolean;
  /** Der Original-Text der Anweisung (für Anzeige und Protokoll). */
  rawText: string;
}

const DEFAULT_MUSIC_VOLUME = 0.3;

/** Kleinschreibung + Umlaute auf ae/oe/ue/ss falten (tolerantes Matching). */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss');
}

/**
 * Deutscher Anweisungs-Parser (feste Regeln, keine KI).
 * Erkennt z. B.: „Hook vorne“, „Untertitel groß/riesig“, „Musik leise/laut“,
 * „Logo am Ende“, „30 Sekunden“, „unter einer Minute“, „ohne Untertitel“
 * und Stil-Wörter wie „ruhig“, „schnell“, „erklär…“. Groß-/Kleinschreibung
 * ist egal, Umlaute dürfen auch als ae/oe/ue geschrieben sein.
 * Leerer Text = alle Defaults.
 */
export function parseEditInstruction(text: string): EditInstruction {
  const rawText = text ?? '';
  const t = fold(rawText);
  const instruction: EditInstruction = {
    hookFirst: false,
    subtitleSize: 'normal',
    musicVolume: DEFAULT_MUSIC_VOLUME,
    logoAtEnd: false,
    subtitlesEnabled: true,
    rawText,
  };
  if (!t.trim()) return instruction;

  // --- Hook vorne ---------------------------------------------------------
  if (
    /hook[^.]{0,25}(vorne|zuerst|am anfang|als erstes|nach vorne)/.test(t) ||
    /(vorne|zuerst)[^.]{0,25}hook/.test(t) ||
    /mit\s+(dem\s+)?hook\s+(starten|beginnen|anfangen)/.test(t) ||
    /hook\s+als\s+erstes/.test(t)
  ) {
    instruction.hookFirst = true;
  }

  // --- Untertitel: aus / Größe ---------------------------------------------
  if (/ohne\s+untertitel/.test(t) || /keine\s+untertitel/.test(t) || /untertitel\s+aus/.test(t)) {
    instruction.subtitlesEnabled = false;
  } else if (
    /untertitel[^.]{0,25}(riesig|sehr gross|extra gross|xxl)/.test(t) ||
    /(riesig\w*|sehr grosse|extra grosse)[^.]{0,25}untertitel/.test(t)
  ) {
    instruction.subtitleSize = 'xlarge';
  } else if (
    /untertitel[^.]{0,25}(gross|groesser)/.test(t) ||
    /(grosse|grossen|gross)\w*\s+untertitel/.test(t)
  ) {
    instruction.subtitleSize = 'large';
  }

  // --- Musik-Lautstärke -----------------------------------------------------
  const percentMatch = t.match(/musik[^.]{0,20}(\d{1,3})\s*(%|prozent)/);
  if (percentMatch) {
    instruction.musicVolume = Math.max(0, Math.min(1, Number(percentMatch[1]) / 100));
  } else if (/musik\s+(aus|weg)/.test(t) || /keine\s+musik/.test(t)) {
    instruction.musicVolume = 0;
  } else if (/musik[^.]{0,15}sehr\s+leise/.test(t) || /sehr\s+leise\s+musik/.test(t)) {
    instruction.musicVolume = 0.08;
  } else if (/musik[^.]{0,15}leise/.test(t) || /leise\s+musik/.test(t)) {
    instruction.musicVolume = 0.15;
  } else if (/musik[^.]{0,15}sehr\s+laut/.test(t) || /sehr\s+laute\s+musik/.test(t)) {
    instruction.musicVolume = 0.7;
  } else if (/musik[^.]{0,15}laut/.test(t) || /laute\s+musik/.test(t)) {
    instruction.musicVolume = 0.5;
  }

  // --- Logo am Ende ----------------------------------------------------------
  if (
    /logo[^.]{0,25}(am ende|ans ende|zum schluss|hinten)/.test(t) ||
    /(am ende|zum schluss)[^.]{0,25}logo/.test(t)
  ) {
    instruction.logoAtEnd = true;
  }

  // --- Ziel-Länge --------------------------------------------------------------
  const secondsMatch = t.match(/(\d+)\s*(sekunden|sekunde|sek\.?)/);
  const minutesMatch = t.match(/(\d+)\s*(minuten|minute|min\.?)/);
  if (secondsMatch) {
    instruction.targetSeconds = Number(secondsMatch[1]);
  } else if (/unter\s+einer\s+minute/.test(t) || /maximal\s+eine\s+minute/.test(t)) {
    instruction.targetSeconds = 60;
  } else if (/halbe\s+minute/.test(t)) {
    instruction.targetSeconds = 30;
  } else if (minutesMatch) {
    instruction.targetSeconds = Number(minutesMatch[1]) * 60;
  } else if (/eine\s+minute/.test(t)) {
    instruction.targetSeconds = 60;
  }

  // --- Stil-Wörter ---------------------------------------------------------------
  if (/\berklaer/.test(t) || /\berklaerend/.test(t)) {
    instruction.style = 'erklärend';
  } else if (/\b(schnell|zuegig|flott)\b/.test(t)) {
    instruction.style = 'schnell';
  } else if (/\b(ruhig|entspannt|sanft)\b/.test(t)) {
    instruction.style = 'ruhig';
  }

  return instruction;
}

// ---------------------------------------------------------------------------
// Schnittplan: Anweisung + Quelle → Szenen als Daten
// ---------------------------------------------------------------------------

export interface CutScene {
  id: string;
  startSec: number;
  endSec: number;
  text?: string;
  kind: 'hook' | 'scene' | 'cta' | 'logo';
}

export interface CutPlan {
  scenes: CutScene[];
  totalSeconds: number;
  instruction: EditInstruction;
  /** Rendern nur nach Alexs Freigabe – immer true. */
  needsApproval: true;
  /** Deutsche Kurzbeschreibung für die Freigabe-Karte. */
  summary: string;
}

const HOOK_SECONDS = 3;
const CTA_SECONDS = 3;
const LOGO_SECONDS = 2;
const CTA_TEXT = 'Merke dir das!';
const LOGO_TEXT = 'Habibi Jarvis';

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Untertitel-Größe als deutsches Wort (für Zusammenfassung und Checks). */
function subtitleSizeLabel(size: EditInstruction['subtitleSize']): string {
  return { normal: 'normal', large: 'groß', xlarge: 'riesig' }[size];
}

/** Musik-Lautstärke als deutsches Wort. */
function musicLabel(volume: number): string {
  if (volume <= 0) return 'aus';
  if (volume <= 0.2) return 'leise';
  if (volume >= 0.45) return 'laut';
  return 'normal';
}

/**
 * Baut den Schnittplan: Hook (3 s) vorne, wenn gewünscht, dann die Szenen
 * gleichmäßig verteilt, CTA (3 s) am Ende und – wenn gewünscht – eine
 * Logo-Szene (2 s) als letzte Szene. targetSeconds kürzt die Szenen
 * proportional (Hook/CTA/Logo bleiben fest), die Gesamtlänge trifft das
 * Ziel genau. Der Plan ist nur ein Plan: needsApproval ist immer true,
 * gerendert wird erst nach Freigabe (wie in Werkbank 3.0).
 */
export function buildCutPlan(
  instruction: EditInstruction,
  source: { durationSec: number; sceneTexts: string[] },
): CutPlan {
  const sourceDuration = Math.max(0, source.durationSec || 0);
  // Ziel-Länge kürzt nur (Material wird nicht gestreckt); ohne Quelle zählt das Ziel.
  let total = sourceDuration;
  if (instruction.targetSeconds !== undefined && instruction.targetSeconds > 0) {
    total = sourceDuration > 0 ? Math.min(instruction.targetSeconds, sourceDuration) : instruction.targetSeconds;
  }
  if (total <= 0) total = 30; // ehrlicher Notfall-Default bei leerer Quelle

  const texts = (source.sceneTexts ?? []).map((s) => s.trim()).filter(Boolean);
  const hookText = instruction.hookFirst ? texts[0] : undefined;
  const middleTexts = instruction.hookFirst ? texts.slice(1) : texts;
  const middleCount = Math.max(1, middleTexts.length);

  // Feste Szenen; wenn die Gesamtlänge dafür nicht reicht, alles proportional stauchen.
  let hookSec = instruction.hookFirst ? HOOK_SECONDS : 0;
  let ctaSec = CTA_SECONDS;
  let logoSec = instruction.logoAtEnd ? LOGO_SECONDS : 0;
  const fixedSum = hookSec + ctaSec + logoSec;
  let middleTotal = total - fixedSum;
  if (middleTotal < middleCount * 0.5) {
    const scale = total / (fixedSum + middleCount * 0.5);
    hookSec = round2(hookSec * scale);
    ctaSec = round2(ctaSec * scale);
    logoSec = round2(logoSec * scale);
    middleTotal = total - hookSec - ctaSec - logoSec;
  }
  const middleEach = middleTotal / middleCount;

  const scenes: CutScene[] = [];
  let cursor = 0;
  const push = (id: string, duration: number, kind: CutScene['kind'], text?: string): void => {
    const startSec = round2(cursor);
    const endSec = round2(cursor + duration);
    scenes.push(text !== undefined ? { id, startSec, endSec, text, kind } : { id, startSec, endSec, kind });
    cursor = endSec;
  };

  if (instruction.hookFirst) push('hook', hookSec, 'hook', hookText ?? 'Hook');
  for (let i = 0; i < middleCount; i++) {
    push(`szene-${i + 1}`, middleEach, 'scene', middleTexts[i]);
  }
  push('cta', ctaSec, 'cta', CTA_TEXT);
  if (instruction.logoAtEnd) push('logo', logoSec, 'logo', LOGO_TEXT);

  // Rundungsrest: letzte Szene endet exakt auf der Gesamtlänge.
  const totalSeconds = round2(total);
  const last = scenes[scenes.length - 1]!;
  last.endSec = totalSeconds;
  if (last.endSec <= last.startSec) last.endSec = round2(last.startSec + 0.1);

  const parts: string[] = [`Schnittplan: ${totalSeconds} Sekunden, ${scenes.length} Szenen.`];
  if (instruction.hookFirst) parts.push(`Hook vorne (${hookSec} s).`);
  parts.push(`${middleCount} ${middleCount === 1 ? 'Szene' : 'Szenen'} gleichmäßig verteilt.`);
  parts.push('Call-to-Action am Ende.');
  if (instruction.logoAtEnd) parts.push('Logo am Ende.');
  parts.push(
    instruction.subtitlesEnabled
      ? `Untertitel ${subtitleSizeLabel(instruction.subtitleSize)}.`
      : 'Ohne Untertitel.',
  );
  parts.push(`Musik ${musicLabel(instruction.musicVolume)} (${Math.round(instruction.musicVolume * 100)} %).`);
  if (instruction.style) parts.push(`Stil: ${instruction.style}.`);
  if (instruction.targetSeconds !== undefined) parts.push(`Ziel-Länge: ${instruction.targetSeconds} Sekunden.`);
  parts.push('Rendern nur nach deiner Freigabe.');

  return { scenes, totalSeconds, instruction, needsApproval: true, summary: parts.join(' ') };
}

// ---------------------------------------------------------------------------
// Untertitel-Spur: Whisper-Worte → Cues → SRT
// ---------------------------------------------------------------------------

export interface SubtitleCue {
  startSec: number;
  endSec: number;
  text: string;
}

/** Endet das Wort einen Satz? (. ! ? … – auch mit Schluss-Anführungszeichen) */
function endsSentence(word: string): boolean {
  return /[.!?…]+["»”']?$/.test(word.trim());
}

/**
 * Gruppiert Whisper-Wortzeiten zu lesbaren Untertitel-Cues: höchstens
 * maxWordsPerCue Wörter pro Cue, ein Satzzeichen (. ! ? …) beendet den
 * Cue sofort. Leere Wörter werden übersprungen, die Reihenfolge folgt
 * den Startzeiten.
 */
export function cuesFromTranscript(
  words: { word: string; start: number; end: number }[],
  maxWordsPerCue = 6,
): SubtitleCue[] {
  const limit = Math.max(1, Math.floor(maxWordsPerCue) || 1);
  const sorted = [...(words ?? [])]
    .filter((w) => w.word.trim().length > 0)
    .sort((a, b) => a.start - b.start);
  const cues: SubtitleCue[] = [];
  let group: { word: string; start: number; end: number }[] = [];
  const flush = (): void => {
    if (group.length === 0) return;
    const startSec = group[0]!.start;
    const endSec = Math.max(startSec, group[group.length - 1]!.end);
    cues.push({ startSec, endSec, text: group.map((w) => w.word.trim()).join(' ') });
    group = [];
  };
  for (const w of sorted) {
    group.push(w);
    if (group.length >= limit || endsSentence(w.word)) flush();
  }
  flush();
  return cues;
}

/** Sekunden → SRT-Zeitstempel „HH:MM:SS,mmm“. */
function srtTimestamp(seconds: number): string {
  const clamped = Math.max(0, seconds || 0);
  const totalMs = Math.round(clamped * 1000);
  const ms = totalMs % 1000;
  const totalSec = Math.floor(totalMs / 1000);
  const sec = totalSec % 60;
  const min = Math.floor(totalSec / 60) % 60;
  const hours = Math.floor(totalSec / 3600);
  const pad = (v: number, len = 2): string => String(v).padStart(len, '0');
  return `${pad(hours)}:${pad(min)}:${pad(sec)},${pad(ms, 3)}`;
}

/** Cues als SRT-Text (nummeriert, Leerzeile zwischen den Blöcken). */
export function cuesToSrt(cues: SubtitleCue[]): string {
  return (cues ?? [])
    .map((cue, i) => `${i + 1}\n${srtTimestamp(cue.startSec)} --> ${srtTimestamp(cue.endSec)}\n${cue.text}`)
    .join('\n\n');
}

// ---------------------------------------------------------------------------
// Vorher/Nachher für die Freigabe-Karte
// ---------------------------------------------------------------------------

export interface BeforeAfter {
  beforeLabel: string;
  afterLabel: string;
  /** Prüfpunkte, die Alex vor der Freigabe ansehen sollte. */
  checks: string[];
}

/**
 * Vergleichsbeschreibung für die Freigabe-Karte: erster Frame des
 * Rohmaterials vs. geplantes Ergebnis, mit Prüfpunkten zu Text-Lesbarkeit,
 * Untertitel-Größe, Musik-Lautstärke und Länge.
 */
export function buildBeforeAfter(plan: CutPlan): BeforeAfter {
  const { instruction } = plan;
  const checks: string[] = [
    'Erster Frame vs. Ergebnis: Anfang und Ende des Videos ansehen – passt der Einstieg?',
    'Text lesbar: Alle Szenen-Texte sind groß genug und haben guten Kontrast.',
  ];
  if (instruction.hookFirst) {
    checks.push('Hook prüfen: Die ersten 3 Sekunden machen neugierig und bleiben im Kopf.');
  }
  checks.push(
    instruction.subtitlesEnabled
      ? `Untertitel-Größe prüfen: ${subtitleSizeLabel(instruction.subtitleSize)} – auf dem Handy gut lesbar?`
      : 'Untertitel sind ausgeschaltet – ist das so gewollt?',
  );
  checks.push(
    `Musik-Lautstärke prüfen: ${musicLabel(instruction.musicVolume)} (${Math.round(instruction.musicVolume * 100)} %) – die Stimme bleibt klar verständlich.`,
  );
  checks.push(
    instruction.targetSeconds !== undefined
      ? `Länge prüfen: ${plan.totalSeconds} Sekunden (Ziel: ${instruction.targetSeconds} Sekunden).`
      : `Länge prüfen: ${plan.totalSeconds} Sekunden.`,
  );
  if (instruction.logoAtEnd) {
    checks.push('Logo prüfen: Das Logo am Ende ist vollständig und nicht abgeschnitten.');
  }
  return {
    beforeLabel: 'Vorher: Rohmaterial (erster Frame)',
    afterLabel: `Nachher: Schnittplan mit ${plan.scenes.length} Szenen, ${plan.totalSeconds} Sekunden`,
    checks,
  };
}
