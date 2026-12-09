// 0.63: Dateien auf Speicherkarte/USB-Stick übertragen (Idee aus rclone, eigener Code). Reine Logik (testbar).
// Regeln: nie überschreiben; erst kopieren + prüfen; Originale nur nach Klick und nur in den Papierkorb.

export type TransferSource = 'videos' | 'pictures' | 'downloads' | 'documents' | 'music';
export const SOURCE_LABEL: Record<TransferSource, string> = {
  videos: 'Videos',
  pictures: 'Bilder/Fotos',
  downloads: 'Downloads',
  documents: 'Dokumente',
  music: 'Musik'
};

export interface DriveInfo {
  root: string;
  label: string;
  free: number;
  size: number;
}

export interface TransferPlan {
  files: number;
  bytes: number;
  fits: boolean;
}

/** „Übertrag meine Videos auf die Speicherkarte“ · „Speicherkarte“ · „Fotos auf USB-Stick kopieren“ */
export function parseTransferCommand(text: string): { source: TransferSource | null } | null {
  const t = text
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .toLowerCase();
  const drive = /(speicherkarte|sd[- ]?karte|usb[- ]?stick|stick|externe festplatte|usb)/;
  if (!drive.test(t)) return null;
  if (!/^(?:(?:bitte\s+)?(?:übertrag|uebertrag|kopier|verschieb|speicher|sicher|pack|schieb)\w*|dateien|meine|alle|(?:auf|zur|zu)\s|speicherkarte$|sd[- ]?karte$|usb[- ]?stick$)/.test(t) && !/^(speicherkarte|sd[- ]?karte|usb[- ]?stick)$/.test(t)) return null;
  if (/\b(formatier|lösch|leer)/.test(t)) return null; // nie formatieren/löschen per Sprache
  const source: TransferSource | null = /video|film/.test(t)
    ? 'videos'
    : /foto|bild/.test(t)
      ? 'pictures'
      : /download/.test(t)
        ? 'downloads'
        : /dokument|pdf/.test(t)
          ? 'documents'
          : /musik|lieder|songs?/.test(t)
            ? 'music'
            : null;
  return { source };
}

/** Passt es drauf? (5 % bzw. mind. 200 MB Reserve auf dem Ziel) */
export function planFits(bytes: number, free: number): boolean {
  const reserve = Math.max(200 * 1024 * 1024, free * 0.05);
  return bytes <= free - reserve;
}

/** Dateien, die nie mitkopiert werden (Systemdateien, Platzhalter) */
export function skipFile(name: string): boolean {
  return /^(desktop\.ini|thumbs\.db|\.ds_store)$/i.test(name) || name.startsWith('~$') || /\.(tmp|crdownload|partial)$/i.test(name);
}

/** Zielordner auf dem Laufwerk: „E:\Jarvis-Sicherung\Videos 05.12.2026“ */
export function targetFolder(root: string, label: string, now = new Date()): string {
  const d = now.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  return `${root.replace(/[\\/]+$/, '')}\\Jarvis-Sicherung\\${label.replace(/[\\/:*?"<>|]/g, '-')} ${d}`;
}

export const gb = (b: number) => (b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 1024 ** 2))} MB`);
