// 0.80 (Fahrplan o): „Jarvis, aktualisiere dich“ – sucht einen neueren Installer auf dem Laptop (kein Internet-Update,
// kein Server). Installiert nur nach „Ja“ oder Klick, danach startet Jarvis von selbst neu. Reine Logik (testbar).

export const INSTALLER_RE = /^Habibi-Jarvis-Setup-(\d+)\.(\d+)\.(\d+)-arm64\.exe$/;

/** „Aktualisiere dich“ · „Gibt es ein Update?“ · „Bist du aktuell?“ · „Such nach Updates“ */
export function isUpdateCommand(text: string): boolean {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?jarvis[,.!:]?\s*/i, '')
    .replace(/[?.!]+$/, '')
    .trim()
    .toLowerCase();
  return /^(?:aktualisier(?:e)? dich(?: bitte)?|update dich|mach (?:ein |dein )?update|gibt es (?:ein |eine )?(?:update|neue version)(?: für dich)?|bist du (?:auf dem neuesten stand|aktuell)|such(?:e)? nach (?:updates?|einer neuen version)|installier(?:e)? (?:das|dein) update)$/.test(t);
}

export function parseVersion(v: string): [number, number, number] | null {
  const m = v.match(/^(\d+)\.(\d+)\.(\d+)$/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** >0 wenn a neuer ist als b */
export function compareVersions(a: string, b: string): number {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return 0;
}

export interface InstallerFile {
  name: string;
  path: string;
  size: number;
}

/** Neuesten Installer finden, der neuer ist als die laufende Version (kleiner als 50 MB = kaputt/unvollständig → ignoriert) */
export function pickInstaller(files: InstallerFile[], current: string): (InstallerFile & { version: string }) | null {
  let best: (InstallerFile & { version: string }) | null = null;
  for (const f of files) {
    const m = f.name.match(INSTALLER_RE);
    if (!m || f.size < 50 * 1024 * 1024) continue;
    const v = `${m[1]}.${m[2]}.${m[3]}`;
    if (compareVersions(v, current) <= 0) continue;
    if (!best || compareVersions(v, best.version) > 0) best = { ...f, version: v };
  }
  return best;
}

/** Antwort zum Vorlesen */
export function updateReply(current: string, newest: { version: string } | null): string {
  if (!newest) return `Ich bin auf dem neuesten Stand, Version ${current}. Ein neuerer Installer liegt nicht auf dem Laptop.`;
  return `Es gibt eine neue Version: ${newest.version}, du hast ${current}. Soll ich sie installieren? Ich starte danach von selbst neu. Sag Ja oder klick auf Installieren.`;
}
