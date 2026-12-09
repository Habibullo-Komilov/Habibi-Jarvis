// 0.96 (Phase 3B): Video-Werkbank – Reel-Pipeline mit FFmpeg (externer Prozess, GPL-Build von BtbN).
// Reine Logik (testbar): Befehls-Erkennung, SRT/ASS-Erzeugung, Pausen-Schnitt, Filtergraph, Schild-Layout, Loop-Schnitt.
// Sicherheit: Originale werden nie verändert; Ausgabe ist immer eine neue Datei; FFmpeg bekommt Argumente als Liste.

export interface SttSegment {
  start: number;
  end: number;
  text: string;
}

export interface SttWord {
  start: number;
  end: number;
  word: string;
}

export interface ReelSettings {
  subtitles: boolean;
  wordSubtitles: boolean;
  vertical: boolean;
  cutSilence: boolean;
  punchIn: boolean;
}

export const REEL_DEFAULTS: ReelSettings = { subtitles: true, wordSubtitles: true, vertical: true, cutSilence: true, punchIn: true };

export type ReelTemplate = 'agenten-reel' | 'sprech-video' | 'einfach';

export interface ReelCommand {
  template: ReelTemplate;
  fileHint: string | null;
}

/**
 * „Mache ein Reel aus <Datei>“ · „Erstelle ein Agenten-Reel“ · „Mache ein Sprech-Video aus …“
 * fileHint = Dateiname/-teil hinter „aus“ (wird über die vorhandene Datei-Suche aufgelöst).
 */
export function parseReelCommand(text: string): ReelCommand | null {
  const t = text.trim().replace(/^(?:hey\s+)?(?:jarvis|jarwis)[,.!:]?\s*/i, '').replace(/[.!?]+$/, '');
  const low = t.toLowerCase();
  if (!/\b(reel|reels|agenten-?reel|sprech-?video|tiktok|shorts?)\b/.test(low)) return null;
  if (/\b(poste|posten|hochlad|lad\w*\s+hoch|veröffentlich|schick|send)\b/.test(low)) return null; // nie automatisch posten
  const template: ReelTemplate = /agenten-?reel/.test(low) ? 'agenten-reel' : /sprech-?video|sprechvideo/.test(low) ? 'sprech-video' : 'einfach';
  const m = t.match(/\baus\s+(?:der\s+datei\s+|dem\s+video\s+|meinem\s+video\s+)?(.+)$/i);
  const fileHint = m ? m[1].trim().replace(/^["„]|["“]$/g, '') : null;
  return { template, fileHint: fileHint && fileHint.length >= 2 ? fileHint : null };
}

/** Sekunden → SRT-Zeit „00:01:23,450“ */
export function srtTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const whole = Math.floor(r);
  const ms = Math.round((r - whole) * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${p(h)}:${p(m)}:${p(whole)},${p(ms, 3)}`;
}

/** Sekunden → ASS-Zeit „0:01:23.45“ */
export function assTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  const whole = Math.floor(r);
  const cs = Math.round((r - whole) * 100);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${h}:${p(m)}:${p(whole)}.${p(cs)}`;
}

/** Groq-STT-Segmente → SRT (leere/kurze Segmente fallen weg, Zeiten werden repariert) */
export function srtFromSegments(segments: SttSegment[]): string {
  const clean = segments
    .map((s) => ({ start: Math.max(0, s.start || 0), end: Math.max(0, s.end || 0), text: String(s.text || '').trim().replace(/\s+/g, ' ') }))
    .filter((s) => s.text.length > 0 && s.end > s.start)
    .sort((a, b) => a.start - b.start);
  return clean.map((s, i) => `${i + 1}\n${srtTime(s.start)} --> ${srtTime(s.end)}\n${s.text}\n`).join('\n');
}

export interface AssOptions {
  width?: number;
  height?: number;
  /** Wörter pro Zeile/Gruppe */
  wordsPerLine?: number;
}

/**
 * Wort-Zeitstempel (Groq verbose_json, timestamp_granularities=word) → ASS mit Karaoke-Hervorhebung:
 * Das gerade gesprochene Wort wird über \k-Dauern eingefärbt. Gruppen von max. 4 Wörtern.
 */
export function assFromWords(words: SttWord[], opts: AssOptions = {}): string {
  const W = opts.width ?? 1080;
  const H = opts.height ?? 1920;
  const per = Math.max(1, Math.min(6, opts.wordsPerLine ?? 4));
  const clean = words
    .map((w) => ({ start: Math.max(0, w.start || 0), end: Math.max(0, w.end || 0), word: String(w.word || '').trim() }))
    .filter((w) => w.word && w.end >= w.start)
    .sort((a, b) => a.start - b.start);
  const head = [
    '[Script Info]',
    'Title: Jarvis Wort-Untertitel',
    'ScriptType: v4.00+',
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    'WrapStyle: 2',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    // Weiß mit schwarzer Kontur; SecondaryColour (Karaoke-Füllung) = Gelb
    `Style: Wort,Arial,${Math.round(H * 0.032)},&H00FFFFFF,&H0000D7FF,&H00000000,&H64000000,-1,0,0,0,100,100,0,0,1,4,2,2,60,60,${Math.round(H * 0.14)},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text'
  ].join('\n');
  const lines: string[] = [];
  for (let i = 0; i < clean.length; i += per) {
    const group = clean.slice(i, i + per);
    const start = group[0].start;
    const end = Math.max(group[group.length - 1].end, start + 0.2);
    const text = group
      .map((w) => {
        const cs = Math.max(5, Math.round((w.end - w.start) * 100));
        const safe = w.word.replace(/[{}\\]/g, '');
        return `{\\k${cs}}${safe}`;
      })
      .join(' ');
    lines.push(`Dialogue: 0,${assTime(start)},${assTime(end)},Wort,,0,0,0,,${text}`);
  }
  return head + '\n' + lines.join('\n') + '\n';
}

/** silencedetect-Ausgabe (ffmpeg stderr) → Stille-Bereiche */
export function parseSilenceDetect(stderr: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  let pending: number | null = null;
  for (const line of stderr.split(/\r?\n/)) {
    const s = line.match(/silence_start:\s*([\d.]+)/);
    const e = line.match(/silence_end:\s*([\d.]+)/);
    if (s) pending = Number(s[1]);
    if (e && pending !== null) {
      out.push({ start: pending, end: Number(e[1]) });
      pending = null;
    }
  }
  return out;
}

/**
 * Aus Stille-Bereichen die zu behaltenden Stücke berechnen (mit etwas Luft an den Rändern).
 * Zu kurze Stücke (< 0,3 s) fallen weg; Ergebnis ist sortiert und lückenlos geprüft.
 */
export function keepRanges(silences: { start: number; end: number }[], duration: number, pad = 0.12): { start: number; end: number }[] {
  if (!(duration > 0)) return [];
  const sorted = [...silences].filter((s) => s.end > s.start).sort((a, b) => a.start - b.start);
  const keep: { start: number; end: number }[] = [];
  let cursor = 0;
  for (const s of sorted) {
    const a = Math.max(0, s.start + pad);
    const b = Math.min(duration, s.end - pad);
    if (a > cursor + 0.05) keep.push({ start: cursor, end: Math.min(a, duration) });
    cursor = Math.max(cursor, b);
  }
  if (cursor < duration - 0.05) keep.push({ start: cursor, end: duration });
  return keep.filter((k) => k.end - k.start >= 0.3);
}

/** Behaltene Stücke → Filtergraph-Teile (trim + concat für Bild und Ton) */
export function silenceCutGraph(keep: { start: number; end: number }[]): { filter: string; videoLabel: string; audioLabel: string } {
  if (keep.length <= 1) return { filter: '', videoLabel: '[0:v]', audioLabel: '[0:a]' };
  const parts: string[] = [];
  keep.forEach((k, i) => {
    parts.push(`[0:v]trim=start=${k.start.toFixed(3)}:end=${k.end.toFixed(3)},setpts=PTS-STARTPTS[v${i}]`);
    parts.push(`[0:a]atrim=start=${k.start.toFixed(3)}:end=${k.end.toFixed(3)},asetpts=PTS-STARTPTS[a${i}]`);
  });
  const vIn = keep.map((_, i) => `[v${i}]`).join('');
  const aIn = keep.map((_, i) => `[a${i}]`).join('');
  parts.push(`${vIn}concat=n=${keep.length}:v=1:a=0[vc]`);
  parts.push(`${aIn}concat=n=${keep.length}:v=0:a=1[ac]`);
  return { filter: parts.join(';'), videoLabel: '[vc]', audioLabel: '[ac]' };
}

/** 9:16-Reframe 1080×1920: unscharfer Hintergrund (Standard) oder Mittel-Crop */
export function reframeGraph(mode: 'blur' | 'crop', inLabel = '[0:v]'): { filter: string; outLabel: string } {
  if (mode === 'crop') {
    return { filter: `${inLabel}crop='min(iw,ih*9/16)':'min(ih,iw*16/9)',scale=1080:1920:flags=lanczos,setsar=1[vr]`, outLabel: '[vr]' };
  }
  return {
    filter: `${inLabel}split[bg][fg];[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=24:6[bgb];[fg]scale=1080:-2:flags=lanczos[fgs];[bgb][fgs]overlay=(W-w)/2:(H-h)/2,setsar=1[vr]`,
    outLabel: '[vr]'
  };
}

/** Punch-in-Zoom: Zeitfenster (Betonungen) → crop+scale mit enable-Fenstern */
export function punchInGraph(windows: { start: number; end: number; zoom?: number }[], inLabel = '[vr]'): { filter: string; outLabel: string } {
  const wins = windows.filter((w) => w.end > w.start).slice(0, 12);
  if (!wins.length) return { filter: '', outLabel: inLabel };
  // Ein einziger scale+crop-Schritt mit zeitabhängigem Zoom (zwischen 1 und zoom je Fenster)
  const exprs = wins.map((w) => {
    const z = Math.max(1.05, Math.min(1.6, w.zoom ?? 1.25));
    return `if(between(t,${w.start.toFixed(2)},${w.end.toFixed(2)}),${z.toFixed(2)},1)`;
  });
  const zoomExpr = wins.length === 1 ? exprs[0] : exprs.reduce((acc, e) => `max(${acc},${e})`);
  const filter = `${inLabel}scale=w='1080*(${zoomExpr})':h='1920*(${zoomExpr})':eval=frame,crop=1080:1920:(in_w-1080)/2:(in_h-1920)/2[vp]`;
  return { filter, outLabel: '[vp]' };
}

/** Laute Stellen (Betonungen) aus Wort-Zeitstempeln + Stille-Bereichen ableiten: Wörter weit weg von Stille = Betonung */
export function emphasisWindows(words: SttWord[], silences: { start: number; end: number }[], duration: number): { start: number; end: number; zoom: number }[] {
  const loud = words.filter((w) => {
    const mid = (w.start + w.end) / 2;
    return !silences.some((s) => mid >= s.start - 0.05 && mid <= s.end + 0.05);
  });
  // Lange Wörter (> 0,45 s) gelten als betont; Fenster um das Wort legen und zusammenführen
  const wins = loud
    .filter((w) => w.end - w.start >= 0.45)
    .map((w) => ({ start: Math.max(0, w.start - 0.15), end: Math.min(duration, w.end + 0.35), zoom: 1.25 }))
    .sort((a, b) => a.start - b.start);
  const merged: { start: number; end: number; zoom: number }[] = [];
  for (const w of wins) {
    const last = merged[merged.length - 1];
    if (last && w.start <= last.end + 0.2) last.end = Math.max(last.end, w.end);
    else merged.push({ ...w });
  }
  return merged.slice(0, 8);
}

export interface SignLayout {
  lines: string[];
  fontSize: number;
  boxX: number;
  boxY: number;
  boxW: number;
  boxH: number;
  textX: number;
  lineHeight: number;
}

/**
 * Text-Schild-Layout (Vorbild-Reel): weißes Rechteck oben mittig, ca. 55 % Breite, 12–18 % Höhe,
 * fette schwarze Versalien, gut lesbar. Schriftgröße wird so gewählt, dass der Text in max. 3 Zeilen passt.
 */
export function signLayout(text: string, width = 1080, height = 1920): SignLayout {
  const clean = text.trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 90) || 'JARVIS';
  const boxW = Math.round(width * 0.55);
  const boxX = Math.round((width - boxW) / 2);
  const boxY = Math.round(height * 0.045);
  const words = clean.split(' ');
  // Schriftgröße suchen: Zeilenbreite ≈ Zeichen × 0,62 × Schriftgröße (fette Schrift)
  let fontSize = Math.round(height * 0.045);
  let lines: string[] = [clean];
  for (; fontSize >= 28; fontSize -= 4) {
    const maxChars = Math.max(4, Math.floor((boxW * 0.88) / (fontSize * 0.62)));
    lines = [];
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length <= maxChars) cur = (cur + ' ' + w).trim();
      else {
        if (cur) lines.push(cur);
        cur = w.length > maxChars ? w.slice(0, maxChars) : w;
      }
    }
    if (cur) lines.push(cur);
    if (lines.length <= 3) break;
  }
  const lineHeight = Math.round(fontSize * 1.18);
  const wanted = lineHeight * lines.length + Math.round(fontSize * 0.7);
  const boxH = Math.max(Math.round(height * 0.12), Math.min(Math.round(height * 0.18), wanted));
  return { lines, fontSize, boxX, boxY, boxW, boxH, textX: Math.round(width / 2), lineHeight };
}

/** Text für drawtext sicher machen (FFmpeg-Sonderzeichen) */
export function escapeDrawtext(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'").replace(/%/g, '\\%').replace(/\[/g, '\\[').replace(/\]/g, '\\]').replace(/,/g, '\\,').replace(/;/g, '\\;');
}

/** Schild als drawbox+drawtext-Filter (weißes Rechteck + schwarze Versalien, zentriert) */
export function signGraph(text: string, fontFile: string, inLabel = '[vr]', width = 1080, height = 1920): { filter: string; outLabel: string; layout: SignLayout } {
  const l = signLayout(text, width, height);
  const font = fontFile.replace(/\\/g, '/').replace(/:/g, '\\:');
  const firstY = l.boxY + Math.round((l.boxH - l.lineHeight * l.lines.length) / 2);
  const parts = [`${inLabel}drawbox=x=${l.boxX}:y=${l.boxY}:w=${l.boxW}:h=${l.boxH}:color=white@1:t=fill`];
  l.lines.forEach((line, i) => {
    parts.push(`drawtext=fontfile='${font}':text='${escapeDrawtext(line)}':fontsize=${l.fontSize}:fontcolor=black:x=(w-text_w)/2:y=${firstY + i * l.lineHeight}`);
  });
  return { filter: parts.join(',') + '[vs]', outLabel: '[vs]', layout: l };
}

/**
 * Loop-Schnitt: Das Reel endet hart am Loop-Punkt (letzter Frame = Anfang des ersten Takes, kein Fade).
 * loopBackSec = Sekunde in Clip 2, an der die Aktion wieder am Anfang ist (Standard: Clip-2-Ende).
 */
export function loopCutEnd(clip1Dur: number, clip2Dur: number, loopBackSec?: number): { total: number; clip2End: number } {
  const c1 = Math.max(0, clip1Dur);
  const c2 = Math.max(0, clip2Dur);
  const end2 = loopBackSec !== undefined && loopBackSec > 0.3 && loopBackSec <= c2 ? loopBackSec : c2;
  return { total: +(c1 + end2).toFixed(3), clip2End: +end2.toFixed(3) };
}

/** Ausgabename im Ordner Dokumente\Jarvis-Videos – nie überschreiben */
export function reelOutputName(base: string, template: ReelTemplate, exists: (name: string) => boolean): string {
  const clean = (base.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'video').replace(/\s+/g, '-');
  const suffix = template === 'agenten-reel' ? 'agenten-reel' : template === 'sprech-video' ? 'sprech-video' : 'reel';
  for (let n = 1; n < 1000; n++) {
    const name = `${clean}-${suffix}${n > 1 ? `-${n}` : ''}.mp4`;
    if (!exists(name)) return name;
  }
  throw new Error('Zu viele Versionen dieser Datei – bitte aufräumen.');
}

export interface ReelPlan {
  args: string[];
  filterGraph: string;
  duration: number;
}

const ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p'];
const AAC = ['-c:a', 'aac', '-b:a', '160k', '-ar', '48000'];

/**
 * Einfaches Reel / Sprech-Video: ein Clip → (Pausen schneiden) → 9:16 → (Punch-in) → Untertitel einbrennen → MP4.
 * subtitleFile: SRT- oder ASS-Datei (bereits erzeugt) oder null.
 */
export function reelArgs(input: string, output: string, opts: { keep?: { start: number; end: number }[]; subtitleFile?: string | null; punch?: { start: number; end: number; zoom?: number }[]; reframe?: 'blur' | 'crop' }): ReelPlan {
  const graphs: string[] = [];
  let vLabel = '[0:v]';
  let aLabel = '[0:a]';
  if (opts.keep && opts.keep.length > 1) {
    const cut = silenceCutGraph(opts.keep);
    graphs.push(cut.filter);
    vLabel = cut.videoLabel;
    aLabel = cut.audioLabel;
  }
  const rf = reframeGraph(opts.reframe ?? 'blur', vLabel);
  graphs.push(rf.filter);
  vLabel = rf.outLabel;
  if (opts.punch && opts.punch.length) {
    const p = punchInGraph(opts.punch, vLabel);
    if (p.filter) graphs.push(p.filter);
    vLabel = p.outLabel;
  }
  if (opts.subtitleFile) {
    const sub = opts.subtitleFile.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
    graphs.push(`${vLabel}subtitles='${sub}'[vout]`);
    vLabel = '[vout]';
  }
  const duration = opts.keep && opts.keep.length ? opts.keep.reduce((a, k) => a + (k.end - k.start), 0) : 0;
  return {
    filterGraph: graphs.join(';'),
    duration,
    args: ['-hide_banner', '-nostdin', '-n', '-i', input, '-filter_complex', graphs.join(';'), '-map', vLabel, '-map', aLabel, ...ENC, ...AAC, '-movflags', '+faststart', output]
  };
}

/**
 * Agenten-Reel: Clip 1 (Gesicht) + Clip 2 (Bildschirm-Aktion) hart verbunden, beide 9:16,
 * Text-Schild eingebrannt, optionale Musik (nur des Nutzers Datei) mit Lautstärke + Ausblendung,
 * Loop-Schnitt (harter Rücksprung, kein Fade), Export 1080×1920.
 */
export function agentReelArgs(
  clip1: string,
  clip2: string,
  output: string,
  opts: { signText: string; fontFile: string; clip1Dur: number; clip2Dur: number; loopBackSec?: number; musicFile?: string | null; musicVolume?: number; musicFadeSec?: number }
): ReelPlan {
  const loop = loopCutEnd(opts.clip1Dur, opts.clip2Dur, opts.loopBackSec);
  const graphs: string[] = [];
  // Clip 1 auf 9:16, Clip 2 bis Loop-Punkt kürzen + 9:16, dann hart aneinander (concat)
  graphs.push('[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30[v1]');
  graphs.push(`[1:v]trim=end=${loop.clip2End.toFixed(3)},setpts=PTS-STARTPTS,scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,setsar=1,fps=30[v2]`);
  graphs.push('[v1][v2]concat=n=2:v=1:a=0[vc]');
  const sign = signGraph(opts.signText, opts.fontFile, '[vc]');
  graphs.push(sign.filter);
  const inputs = ['-hide_banner', '-nostdin', '-n', '-i', clip1, '-i', clip2];
  let aLabel: string;
  if (opts.musicFile) {
    inputs.push('-i', opts.musicFile);
    const vol = Math.max(0, Math.min(1.5, opts.musicVolume ?? 0.25));
    const fade = Math.max(0.2, Math.min(5, opts.musicFadeSec ?? 1.5));
    const fadeStart = Math.max(0, loop.total - fade);
    graphs.push(`[0:a]aresample=48000[oa]`);
    graphs.push(`[2:a]aresample=48000,atrim=end=${loop.total.toFixed(3)},asetpts=PTS-STARTPTS,volume=${vol.toFixed(2)},afade=t=out:st=${fadeStart.toFixed(2)}:d=${fade.toFixed(2)}[ma]`);
    graphs.push('[oa][ma]amix=inputs=2:duration=first:dropout_transition=0[aout]');
    aLabel = '[aout]';
  } else {
    graphs.push('[0:a]aresample=48000[aout]');
    aLabel = '[aout]';
  }
  return {
    filterGraph: graphs.join(';'),
    duration: loop.total,
    args: [...inputs, '-filter_complex', graphs.join(';'), '-map', sign.outLabel, '-map', aLabel, ...ENC, ...AAC, '-movflags', '+faststart', '-t', loop.total.toFixed(3), output]
  };
}

/** Musik-Lautstärke aus Prozent (0–100) → FFmpeg-Faktor */
export function musicVolumeFactor(percent: number): number {
  return Math.max(0, Math.min(1.5, (Number.isFinite(percent) ? percent : 25) / 100));
}
