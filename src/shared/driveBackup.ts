// 0.81 (GitHub-Liste D, Idee aus rclone): Sicherung in Google Drive. Recht „drive.file“ – Jarvis sieht in Drive NUR Dateien,
// die es selbst angelegt hat. Hochladen NUR nach echtem Mausklick. Schlüssel/Passwörter werden nie mitgesichert. Reine Logik (testbar).

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
export const DRIVE_FOLDER = 'Habibi Jarvis Sicherung';
/** Größte Datei, die Jarvis hochlädt (einfacher Upload) */
export const DRIVE_MAX_BYTES = 100 * 1024 * 1024;

/** Jarvis-Daten, die in die Sicherung dürfen (NIE secrets.json, settings.json, Gesprächsverlauf, Protokolle) */
export const BACKUP_FILES = ['lists.json', 'reminders.json', 'rules.json', 'deadlines.json', 'parcels.json', 'learn.json', 'firstaid-approvals.json', 'pending-online.json'];

export function hasDriveScope(scope: string | undefined): boolean {
  return !!scope && scope.split(/\s+/).includes(DRIVE_SCOPE);
}

export type DriveCommand = 'backup' | 'file';

/** „Sichere meine Jarvis-Daten in Google Drive“ · „Lade eine Datei in Google Drive hoch“ */
export function parseDriveCommand(text: string): DriveCommand | null {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[?.!]+$/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  if (!/\b(?:google[- ]?drive|drive)\b/.test(t)) return null;
  if (/^(?:sicher(?:e)?|speicher(?:e)?|back(?:e)? ?up|mach(?:e)? eine sicherung)\b.*\b(?:jarvis-?daten|meine daten|daten|listen|notizen|alles)\b/.test(t) || /^(?:sicherung|backup) (?:in|nach|auf) (?:google[- ]?)?drive$/.test(t))
    return 'backup';
  if (/^(?:lade|leg|speicher(?:e)?|kopier(?:e)?)\s+(?:eine|die|meine|diese)?\s*datei\b.*\b(?:hoch|in|nach|auf)\b/.test(t)) return 'file';
  return null;
}

/** „Jarvis-Sicherung-2026-12-05-2230.zip“ */
export function backupName(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `Jarvis-Sicherung-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.zip`;
}

/** Mehrteiliger Upload-Körper (Metadaten + Datei) für die Drive-API */
export function multipartBody(meta: Record<string, unknown>, data: Buffer, mime: string, boundary: string): Buffer {
  return Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, 'utf8'),
    data,
    Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8')
  ]);
}

/** Verständliche Meldung zu Drive-Fehlern */
export function driveErrorText(status: number, body: string): string {
  if (/accessNotConfigured|has not been used|is disabled|SERVICE_DISABLED/i.test(body))
    return 'In deinem Google-Projekt ist die „Google Drive API“ noch nicht eingeschaltet. In der Google Cloud Console unter APIs und Dienste einmal „Google Drive API“ aktivieren (kostenlos), dann noch einmal.';
  if (status === 401 || status === 403) return 'Google erlaubt Jarvis das Hochladen noch nicht. Bitte in Jarvis einmal neu mit Google verbinden und das Drive-Recht bestätigen.';
  if (status === 413) return 'Die Datei ist zu groß.';
  return `Google Drive hat abgelehnt (Fehler ${status}).`;
}
