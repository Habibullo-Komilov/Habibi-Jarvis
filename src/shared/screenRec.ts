// 0.81 (GitHub-Liste A, Ideen aus Recordly/brag): Bildschirm-Video – NUR auf Befehl, mit sichtbarem roten Zeichen,
// Ton nur, wenn ausdrücklich „mit Ton“ gesagt. Datei bleibt auf dem Laptop (Videos\Jarvis). Reine Logik (testbar).

export type RecCommand = { kind: 'start'; audio: boolean } | { kind: 'stop' };

/** Höchstdauer, dann stoppt die Aufnahme von selbst */
export const REC_MAX_MS = 30 * 60_000;
/** Mindestens so viel muss auf C: frei sein */
export const REC_MIN_FREE_GB = 5;

/** „Nimm meinen Bildschirm auf“ · „Bildschirmaufnahme mit Ton starten“ · „Stopp die Aufnahme“ */
export function parseRecCommand(text: string): RecCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (/^(?:stopp?e?|beende|halt|stop)\s+(?:die\s+)?(?:bildschirm-?)?aufnahme$|^(?:bildschirm-?)?aufnahme\s+(?:stoppen|beenden|stopp|aus|fertig)$/.test(t)) return { kind: 'stop' };
  const audio = /\bmit (?:ton|mikrofon|meiner stimme)\b/.test(t);
  const s = t.replace(/\s*mit (?:ton|mikrofon|meiner stimme)\b/, '').trim();
  if (
    /^(?:nimm|zeichne)\s+(?:meinen\s+|den\s+)?bildschirm\s+auf$|^(?:starte?|beginne?)\s+(?:eine\s+|die\s+)?bildschirm-?aufnahme$|^bildschirm-?aufnahme\s+(?:starten|start|an)$|^(?:mach|mache)\s+(?:ein\s+)?(?:bildschirm-?video|video vom bildschirm)$/.test(s)
  )
    return { kind: 'start', audio };
  return null;
}

/** „Bildschirm-2026-12-05-2214.webm“ */
export function recFileName(d: Date, ext = 'webm'): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Bildschirm-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}.${ext}`;
}

/** 75 000 ms → „1:15“ */
export function fmtRec(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Ansage nach dem Stoppen */
export function recDoneReply(seconds: number, mp4: boolean): string {
  const dur = seconds < 60 ? `${Math.max(1, Math.round(seconds))} Sekunden` : `${Math.round(seconds / 60)} ${Math.round(seconds / 60) === 1 ? 'Minute' : 'Minuten'}`;
  return `Aufnahme gespeichert, rund ${dur}. ${mp4 ? 'Ich habe sie als MP4 abgelegt, das geht auch in WhatsApp.' : 'Sie liegt als WebM-Video vor.'} Der Ordner Videos, Jarvis ist offen.`;
}
