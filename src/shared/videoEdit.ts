// 0.67: Videos bearbeiten mit ffmpeg (ARM64, offline). Reine Logik (testbar).
// Sicherheit: Das Original wird NIE verändert – das Ergebnis ist immer eine neue Datei daneben, nie überschrieben.
// ffmpeg bekommt die Argumente als Liste (keine Kommandozeile) → keine Einschleusung von Befehlen über Dateinamen.

export type VideoOp = 'trim' | 'small' | 'mp3' | 'vertical' | 'mute';

export const VIDEO_OPS: { op: VideoOp; label: string; hint: string }[] = [
  { op: 'trim', label: 'Kürzen', hint: 'Nur ein Stück behalten (von … bis …)' },
  { op: 'small', label: 'Kleiner machen', hint: 'Für WhatsApp / E-Mail (höchstens 1280 Pixel breit)' },
  { op: 'mp3', label: 'Ton als MP3', hint: 'Nur den Ton speichern (Musik, Sprachaufnahme)' },
  { op: 'vertical', label: 'Hochkant 9:16', hint: 'Für Reels, TikTok, Shorts (Mitte wird ausgeschnitten)' },
  { op: 'mute', label: 'Ton entfernen', hint: 'Video ohne Ton (Bild bleibt unverändert)' }
];

const SUFFIX: Record<VideoOp, string> = { trim: 'gekuerzt', small: 'klein', mp3: 'ton', vertical: 'hochkant', mute: 'ohne-ton' };

export const VIDEO_EXT = ['mp4', 'mov', 'mkv', 'avi', 'webm', 'm4v', '3gp', 'wmv'];

/** „90“, „1:30“, „1.30“, „01:02:03“, „1 min 30“ → Sekunden (oder null) */
export function parseTime(s: string): number | null {
  const t = s.trim().toLowerCase();
  if (!t) return null;
  // „1 min 30“, „2 minuten“, „45 sek“
  const mm = t.match(/^(?:(\d+)\s*(?:min(?:uten?)?|m)\.?)?\s*(?:(\d+(?:,\d+)?)\s*(?:sek(?:unden?)?|s)?\.?)?$/);
  if (mm && (mm[1] || mm[2]) && /[a-z]/.test(t)) return Number(mm[1] ?? 0) * 60 + Number((mm[2] ?? '0').replace(',', '.'));
  // „90“, „12,5“ = Sekunden
  if (/^\d+(?:,\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  // „1:30“, „1.30“, „01:02:03“
  const p = t.split(/[:.]/);
  if (p.length < 2 || p.length > 3 || !p.every((x) => /^\d{1,2}$/.test(x))) return null;
  const n = p.map(Number);
  if (n.slice(1).some((x) => x >= 60)) return null;
  return n.length === 3 ? n[0] * 3600 + n[1] * 60 + n[2] : n[0] * 60 + n[1];
}

/** 75.4 → „1:15“ */
export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** Name der neuen Datei neben dem Original – nie eine vorhandene Datei überschreiben */
export function outputPath(input: string, op: VideoOp, exists: (p: string) => boolean): string {
  const i = Math.max(input.lastIndexOf('\\'), input.lastIndexOf('/'));
  const dir = input.slice(0, i + 1);
  const file = input.slice(i + 1);
  const dot = file.lastIndexOf('.');
  const base = (dot > 0 ? file.slice(0, dot) : file).slice(0, 120);
  const ext = op === 'mp3' ? 'mp3' : 'mp4';
  for (let n = 1; n < 1000; n++) {
    const p = `${dir}${base}-${SUFFIX[op]}${n > 1 ? `-${n}` : ''}.${ext}`;
    if (!exists(p)) return p;
  }
  throw new Error('Zu viele Versionen dieser Datei – bitte aufräumen.');
}

export interface TrimRange {
  start: number;
  end: number;
}

/** Prüft „von … bis …“ gegen die Videolänge */
export function checkRange(r: TrimRange, duration: number): string | null {
  if (!Number.isFinite(r.start) || !Number.isFinite(r.end)) return 'Bitte Start und Ende angeben (z. B. 0:10 und 0:45).';
  if (duration > 0 && r.start >= duration) return `Der Start liegt hinter dem Videoende (${fmtTime(duration)}).`;
  if (r.start < 0 || r.end <= r.start) return 'Das Ende muss nach dem Start liegen.';
  if (r.end - r.start < 0.5) return 'Das Stück ist kürzer als eine halbe Sekunde.';
  return null;
}

const ENC = ['-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p'];
const AAC = ['-c:a', 'aac', '-b:a', '128k'];

/** Argumente für ffmpeg (Liste, kein Shell-Text). „-n“ = niemals überschreiben. */
export function ffmpegArgs(op: VideoOp, input: string, output: string, range?: TrimRange): string[] {
  const head = ['-hide_banner', '-nostdin', '-n'];
  const tail = ['-movflags', '+faststart', output];
  switch (op) {
    case 'trim': {
      if (!range) throw new Error('Für „Kürzen“ fehlen Start und Ende.');
      return [...head, '-ss', String(range.start), '-i', input, '-t', String(+(range.end - range.start).toFixed(3)), ...ENC, '-crf', '20', ...AAC, ...tail];
    }
    case 'small':
      return [...head, '-i', input, '-vf', "scale='min(1280,iw)':-2", ...ENC, '-crf', '28', '-c:a', 'aac', '-b:a', '96k', ...tail];
    case 'mp3':
      return [...head, '-i', input, '-vn', '-c:a', 'libmp3lame', '-q:a', '2', output];
    case 'vertical':
      return [
        ...head,
        '-i',
        input,
        '-vf',
        "crop='trunc(min(iw,ih*9/16)/2)*2':'trunc(min(ih,iw*16/9)/2)*2',scale=-2:'min(1920,ih)'",
        ...ENC,
        '-crf',
        '21',
        ...AAC,
        ...tail
      ];
    case 'mute':
      return [...head, '-i', input, '-an', '-c:v', 'copy', ...tail];
  }
}

/** ffmpeg-Fortschritt aus einer stderr-Zeile („… time=00:00:05.12 …“) → 0..100 */
export function progressPct(line: string, duration: number): number | null {
  const m = line.match(/time=(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!m || !(duration > 0)) return null;
  const t = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return Math.max(0, Math.min(100, Math.round((t / duration) * 100)));
}

/** Videolänge aus der ffmpeg-Ausgabe („Duration: 00:01:23.45“) */
export function parseDuration(text: string): number {
  const m = text.match(/Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/);
  return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0;
}

/**
 * „Video bearbeiten“ · „Video schneiden“ · „Schneide das Video von 0:10 bis 0:45“ · „Mach das Video kleiner“
 * „Ton aus dem Video als MP3“ · „Video hochkant für TikTok“ · „Video ohne Ton“
 */
export function parseVideoCommand(text: string): { op: VideoOp | null; range?: TrimRange } | null {
  const t = text
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .toLowerCase();
  if (!/\b(video|videos|clip|film)\b/.test(t)) return null;
  if (/\b(lösch|entfern(?:e|en)?\s+(?:das|mein|die)\s+video|zeig|such|find|übertrag|kopier|speicherkarte|usb|youtube|hochlad|lad\w*\s+hoch|schick|send|teil)/.test(t)) return null;
  const range = t.match(/von\s+([\d:.,]+(?:\s*(?:min(?:uten?)?|sek(?:unden?)?|s))?)\s+bis\s+([\d:.,]+(?:\s*(?:min(?:uten?)?|sek(?:unden?)?|s))?)/);
  if (range) {
    const start = parseTime(range[1]);
    const end = parseTime(range[2]);
    if (start !== null && end !== null) return { op: 'trim', range: { start, end } };
  }
  if (/\b(mp3|nur\s+(?:den\s+)?ton|tonspur|audio)\b/.test(t) && !/ohne/.test(t)) return { op: 'mp3' };
  if (/\b(ohne\s+ton|stumm|ton\s+(?:weg|raus|entfernen|aus))/.test(t)) return { op: 'mute' };
  if (/\b(hochkant|9:16|reel|reels|tiktok|shorts?|story)\b/.test(t)) return { op: 'vertical' };
  if (/\b(kleiner|verkleiner|komprimier|whatsapp|zu groß)/.test(t)) return { op: 'small' };
  if (/\b(schneid|kürz|kuerz|trimm)/.test(t)) return { op: 'trim' };
  if (/\b(bearbeit|editier|schnitt|video-?editor|videos?\s+machen)/.test(t) || /^videos?$/.test(t)) return { op: null };
  return null;
}
