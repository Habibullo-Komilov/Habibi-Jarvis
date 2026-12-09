/**
 * Video-Werkbank 3.0 (Phase 6, Paket 5) für Habibi Jarvis.
 * HyperFrames-Szenen als Daten → HTML-String (1080×1920), Karaoke-
 * Untertitel aus whisper.cpp-Wortzeiten, Lautheit −14 LUFS, Doctor-Check
 * und der ehrliche Ablauf probe→Schnittplan→Freigabe→Render→Verify.
 * Kein Render ohne Freigabe.
 */

export const VIDEO_WIDTH = 1080;
export const VIDEO_HEIGHT = 1920;
export const TARGET_LUFS = -14;

export interface Scene {
  id: string;
  startSec: number;
  durationSec: number;
  headline: string;
  body: string;
  background: string;
  textColor: string;
  accent: string;
  /** Optional: einfache Figur-Animation (z. B. Stickman-Pose als Daten). */
  figure?: { kind: 'stickman' | 'icon' | 'none'; pose?: string; icon?: string };
}

export interface VideoProject {
  title: string;
  templateId: TemplateId;
  scenes: Scene[];
  fps: number;
}

export type TemplateId = 'pflege-erklaerung' | 'stickman-gedanke' | 'quiz-short';

export interface VideoTemplate {
  id: TemplateId;
  label: string;
  description: string;
  build(topic: string, points: string[]): VideoProject;
}

function scenesFrom(topic: string, points: string[], palette: { background: string; textColor: string; accent: string }, figure: Scene['figure']): Scene[] {
  const scenes: Scene[] = [{ id: 'hook', startSec: 0, durationSec: 3, headline: topic, body: '', ...palette, figure }];
  points.forEach((p, i) => scenes.push({ id: `punkt-${i + 1}`, startSec: 3 + i * 6, durationSec: 6, headline: `Punkt ${i + 1}`, body: p, ...palette, figure }));
  scenes.push({ id: 'ende', startSec: 3 + points.length * 6, durationSec: 3, headline: 'Merke dir das!', body: topic, ...palette, figure });
  return scenes;
}

export const VIDEO_TEMPLATES: VideoTemplate[] = [
  { id: 'pflege-erklaerung', label: 'Pflege-Erklärvideo', description: 'Ein Pflegethema in unter 60 Sekunden erklärt (für Examen + Content).', build: (topic, points) => ({ title: topic, templateId: 'pflege-erklaerung', scenes: scenesFrom(topic, points, { background: '#0b1e3a', textColor: '#ffffff', accent: '#39c2d7' }, { kind: 'icon', icon: 'stethoskop' }), fps: 30 }) },
  { id: 'stickman-gedanke', label: 'Stickman-Gedanke', description: 'Strichmännchen spielt einen Gedanken über das Leben nach.', build: (topic, points) => ({ title: topic, templateId: 'stickman-gedanke', scenes: scenesFrom(topic, points, { background: '#f7f3e8', textColor: '#222222', accent: '#e07a3f' }, { kind: 'stickman', pose: 'nachdenklich' }), fps: 30 }) },
  { id: 'quiz-short', label: 'Quiz-Short', description: 'Frage → Pause zum Mitraten → Auflösung (aus der Wissensbasis).', build: (topic, points) => ({ title: topic, templateId: 'quiz-short', scenes: scenesFrom(topic, points, { background: '#1c1033', textColor: '#ffffff', accent: '#ffd23f' }, { kind: 'icon', icon: 'fragezeichen' }), fps: 30 }) },
];

export function totalDurationSec(project: VideoProject): number {
  return project.scenes.reduce((max, s) => Math.max(max, s.startSec + s.durationSec), 0);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Erzeugt das HyperFrames-HTML (eine Datei, Szenen als absolut positionierte Divs). */
export function buildHyperFramesHtml(project: VideoProject): string {
  const total = totalDurationSec(project);
  const sceneDivs = project.scenes.map((s, i) => {
    const figure = s.figure?.kind === 'stickman' ? `<div class="stickman" data-pose="${escapeHtml(s.figure.pose ?? 'stehen')}"></div>` : s.figure?.kind === 'icon' ? `<div class="icon">${escapeHtml(s.figure.icon ?? '')}</div>` : '';
    return `<div class="scene clip" id="scene-${i + 1}" data-start="${s.startSec}" data-duration="${s.durationSec}" data-track-index="0" style="background:${s.background};color:${s.textColor}">
  ${figure}
  <h1 style="color:${s.accent}">${escapeHtml(s.headline)}</h1>
  <p>${escapeHtml(s.body)}</p>
</div>`;
  }).join('\n');
  const tweens = project.scenes.map((s, i) => {
    const end = Math.max(s.startSec + 0.3, s.startSec + s.durationSec - 0.3);
    return `tl.fromTo('#scene-${i + 1}', {opacity: 0}, {opacity: 1, duration: 0.3}, ${s.startSec}); tl.to('#scene-${i + 1}', {opacity: 0, duration: 0.3}, ${end});`;
  }).join('\n');
  return `<!DOCTYPE html>
<html lang="de">
<head><meta charset="utf-8"><title>${escapeHtml(project.title)}</title>
<style>
  html,body{margin:0;width:${VIDEO_WIDTH}px;height:${VIDEO_HEIGHT}px;overflow:hidden;font-family:Arial,sans-serif;background:#000}
  .scene{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:80px;box-sizing:border-box;text-align:center;opacity:0}
  h1{font-size:92px;margin:0 0 40px} p{font-size:54px;line-height:1.35;margin:0}
  .stickman{width:220px;height:340px;border:10px solid currentColor;border-radius:120px;margin-bottom:60px}
  .icon{font-size:120px;margin-bottom:60px}
</style>
<script src="https://cdn.jsdelivr.net/npm/gsap@3.12.5/dist/gsap.min.js"></script>
</head>
<body>
<div data-composition-id="jarvis-video" data-width="${VIDEO_WIDTH}" data-height="${VIDEO_HEIGHT}" data-fps="${project.fps}" data-duration="${total}" style="position:relative;width:${VIDEO_WIDTH}px;height:${VIDEO_HEIGHT}px">
${sceneDivs}
</div>
<script>
window.__timelines = window.__timelines || {};
var tl = gsap.timeline({paused: true});
${tweens}
tl.to({}, {duration: ${total}}, 0);
window.__timelines['jarvis-video'] = tl;
</script>
</body></html>`;
}

// ---------------------------------------------------------------------------
// Karaoke-Untertitel aus whisper.cpp-Wortzeiten
// ---------------------------------------------------------------------------

export interface WordTiming {
  word: string;
  startSec: number;
  endSec: number;
}

export interface SubtitleSegment {
  startSec: number;
  endSec: number;
  words: WordTiming[];
  /** Index des gerade gesprochenen Worts zu einem Zeitpunkt (Highlight). */
  activeWordAt(tSec: number): number;
}

/** Baut Untertitel-Segmente (max. N Wörter) aus Wortzeiten. */
export function buildKaraokeSegments(words: WordTiming[], maxWords = 6): SubtitleSegment[] {
  const sorted = [...words].filter((w) => w.word.trim()).sort((a, b) => a.startSec - b.startSec);
  const segments: SubtitleSegment[] = [];
  for (let i = 0; i < sorted.length; i += maxWords) {
    const group = sorted.slice(i, i + maxWords);
    segments.push({
      startSec: group[0]!.startSec,
      endSec: group[group.length - 1]!.endSec,
      words: group,
      activeWordAt(tSec: number): number {
        const idx = group.findIndex((w) => tSec >= w.startSec && tSec < w.endSec);
        return idx;
      },
    });
  }
  return segments;
}

/** Render-Parameter inkl. Lautheits-Ziel (ffmpeg loudnorm). */
export interface RenderParams {
  width: number;
  height: number;
  fps: number;
  targetLufs: number;
  truePeakDb: number;
  loudnormFilter: string;
}

export function renderParams(project: VideoProject): RenderParams {
  return { width: VIDEO_WIDTH, height: VIDEO_HEIGHT, fps: project.fps, targetLufs: TARGET_LUFS, truePeakDb: -1, loudnormFilter: `loudnorm=I=${TARGET_LUFS}:TP=-1:LRA=11` };
}

// ---------------------------------------------------------------------------
// Doctor-Check (Node/Chrome/FFmpeg injizierbar)
// ---------------------------------------------------------------------------

export interface DoctorInput {
  nodeVersion: string | null;
  chromePresent: boolean;
  ffmpegPresent: boolean;
}

export interface DoctorResult {
  hyperframesReady: boolean;
  ffmpegFallback: boolean;
  message: string;
  missing: string[];
}

export function doctorCheck(input: DoctorInput): DoctorResult {
  const missing: string[] = [];
  const nodeMajor = input.nodeVersion ? Number(input.nodeVersion.replace(/^v/, '').split('.')[0]) : 0;
  if (!input.nodeVersion || nodeMajor < 22) missing.push('Node 22+');
  if (!input.chromePresent) missing.push('Chrome/Chromium (headless)');
  if (!input.ffmpegPresent) missing.push('FFmpeg');
  const ready = missing.length === 0;
  if (ready) return { hyperframesReady: true, ffmpegFallback: false, missing, message: 'HyperFrames kann rendern: Node, Chrome und FFmpeg sind da.' };
  if (input.ffmpegPresent) return { hyperframesReady: false, ffmpegFallback: true, missing, message: `HyperFrames fehlt: ${missing.join(', ')}. Ehrlicher Fallback: Die reinen FFmpeg-Vorlagen (Werkbank 2.0) funktionieren trotzdem.` };
  return { hyperframesReady: false, ffmpegFallback: false, missing, message: `Video-Rendering ist nicht möglich – es fehlt: ${missing.join(', ')}. Bitte FFmpeg installieren (winget install Gyan.FFmpeg).` };
}

// ---------------------------------------------------------------------------
// Ablauf: probe → Schnittplan → Freigabe → Render → Verify
// ---------------------------------------------------------------------------

export type WorkbenchStep = 'probe' | 'schnittplan' | 'freigabe' | 'render' | 'verify' | 'fertig' | 'abgebrochen';

export interface ProbeResult {
  durationSec: number;
  width: number;
  height: number;
  hasAudio: boolean;
}

export interface VerifyResult {
  ok: boolean;
  checks: { name: string; ok: boolean; detail: string }[];
  message: string;
}

export class VideoJob {
  step: WorkbenchStep = 'probe';
  readonly history: string[] = [];
  private approved = false;

  constructor(readonly project: VideoProject, readonly doctor: DoctorResult) {}

  private go(step: WorkbenchStep, note: string): void {
    this.step = step;
    this.history.push(`${step}: ${note}`);
  }

  /** Schritt 1: probe – Quelldaten ehrlich prüfen. */
  probe(source: ProbeResult | null): { ok: boolean; message: string } {
    if (this.step !== 'probe') return { ok: false, message: `Probe ist schon vorbei (aktueller Schritt: ${this.step}).` };
    if (source && (source.durationSec <= 0 || !source.hasAudio)) {
      this.go('abgebrochen', 'Quelle unbrauchbar');
      return { ok: false, message: 'Die Quelle ist unbrauchbar (keine Dauer oder kein Ton). Bitte andere Quelle wählen.' };
    }
    this.go('schnittplan', source ? `Quelle geprüft: ${source.durationSec}s, ${source.width}×${source.height}` : 'Neues Projekt ohne Quelle');
    return { ok: true, message: 'Probe ok – Schnittplan wird erstellt.' };
  }

  /** Schritt 2: Schnittplan (Szenen + Parameter) zur Freigabe vorlegen. */
  createPlan(): { ok: boolean; message: string; plan?: string } {
    if (this.step !== 'schnittplan') return { ok: false, message: 'Schnittplan ist jetzt nicht dran.' };
    const p = renderParams(this.project);
    const plan = `„${this.project.title}“ · ${this.project.scenes.length} Szenen · ${totalDurationSec(this.project)} s · ${p.width}×${p.height} · ${p.fps} fps · Lautheit ${p.targetLufs} LUFS · Renderer: ${this.doctor.hyperframesReady ? 'HyperFrames' : this.doctor.ffmpegFallback ? 'FFmpeg-Vorlagen (Fallback)' : 'KEINER – Rendern nicht möglich'}`;
    this.go('freigabe', plan);
    return { ok: true, message: 'Schnittplan liegt vor. Bitte freigeben oder ändern.', plan };
  }

  /** Schritt 3: Freigabe (nur Alex). */
  approve(byUser: boolean): { ok: boolean; message: string } {
    if (this.step !== 'freigabe') return { ok: false, message: 'Freigabe ist jetzt nicht dran.' };
    if (!byUser) {
      this.go('schnittplan', 'Freigabe verweigert – Plan überarbeiten');
      return { ok: false, message: 'Nicht freigegeben. Der Schnittplan geht zurück zur Überarbeitung – es wird nichts gerendert.' };
    }
    this.approved = true;
    this.go('render', 'Freigabe erteilt');
    return { ok: true, message: 'Freigegeben. Rendern darf starten.' };
  }

  /** Schritt 4: Render – ohne Freigabe unmöglich. */
  render(): { ok: boolean; message: string; html?: string; params?: RenderParams } {
    if (!this.approved || this.step !== 'render') return { ok: false, message: 'Kein Render ohne Freigabe. Bitte erst den Schnittplan freigeben.' };
    if (!this.doctor.hyperframesReady && !this.doctor.ffmpegFallback) return { ok: false, message: this.doctor.message };
    const html = this.doctor.hyperframesReady ? buildHyperFramesHtml(this.project) : undefined;
    this.go('verify', 'Render-Auftrag erstellt');
    return { ok: true, message: this.doctor.hyperframesReady ? 'HyperFrames-HTML ist bereit für den Render.' : 'FFmpeg-Fallback: Vorlagen-Render bereit.', html, params: renderParams(this.project) };
  }

  /** Schritt 5: Verify – Dauer/Auflösung/Ton ehrlich gegen das Ziel prüfen. */
  verify(output: ProbeResult | null): VerifyResult {
    if (this.step !== 'verify') return { ok: false, checks: [], message: 'Verify ist erst nach dem Render dran.' };
    if (!output) {
      this.go('abgebrochen', 'Keine Ausgabedatei');
      return { ok: false, checks: [{ name: 'Datei vorhanden', ok: false, detail: 'Keine Ausgabedatei gefunden.' }], message: 'Der Render hat keine Datei erzeugt. Bitte Fehlermeldung prüfen – nichts wird als „fertig“ gemeldet.' };
    }
    const expected = totalDurationSec(this.project);
    const checks = [
      { name: 'Dauer', ok: Math.abs(output.durationSec - expected) <= 1.5, detail: `${output.durationSec}s (erwartet ca. ${expected}s)` },
      { name: 'Auflösung', ok: output.width === VIDEO_WIDTH && output.height === VIDEO_HEIGHT, detail: `${output.width}×${output.height} (erwartet ${VIDEO_WIDTH}×${VIDEO_HEIGHT})` },
      { name: 'Ton vorhanden', ok: output.hasAudio, detail: output.hasAudio ? 'Tonspur vorhanden' : 'Keine Tonspur!' },
    ];
    const ok = checks.every((c) => c.ok);
    this.go(ok ? 'fertig' : 'abgebrochen', ok ? 'Verify bestanden' : 'Verify fehlgeschlagen');
    return { ok, checks, message: ok ? 'Video ist fertig und geprüft (Dauer, Auflösung, Ton stimmen).' : `Das Video ist NICHT in Ordnung: ${checks.filter((c) => !c.ok).map((c) => `${c.name} – ${c.detail}`).join('; ')}. Es wird nicht als fertig gemeldet.` };
  }
}
