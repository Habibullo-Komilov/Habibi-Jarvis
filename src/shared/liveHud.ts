// 0.95: Live-HUD – reine Logik (Ringe, Puls, Formatierung). Das Zeichnen macht LiveHud.tsx (Canvas, ≤30 fps).
export type CoreView = 'globe' | 'core' | 'cosmos' | 'livehud';
export const CORE_VIEWS: CoreView[] = ['globe', 'core', 'cosmos', 'livehud'];
export const CORE_VIEW_LABEL: Record<CoreView, string> = { globe: '🌍 Globus', core: '✦ KERN', cosmos: '☀ KOSMOS', livehud: '◉ Live HUD' };

export function nextCoreView(v: CoreView): CoreView {
  const i = CORE_VIEWS.indexOf(v);
  return CORE_VIEWS[(i + 1) % CORE_VIEWS.length];
}

/** Drehgeschwindigkeit (rad/s) je Zustand – Denken dreht schneller */
export function ringSpeed(state: string): number {
  if (state === 'thinking' || state === 'transcribing') return 2.4;
  if (state === 'speaking') return 1.4;
  if (state === 'listening') return 1.0;
  return 0.55;
}

/** Kern-Radius-Faktor aus Pegel (0..1) und Zeit – pulsiert mit der Stimme, nie übertrieben */
export function corePulse(level: number, t: number, state: string): number {
  const l = Math.max(0, Math.min(1, level));
  const breathe = state === 'listening' ? 0.04 * Math.sin(t * 4) : 0.02 * Math.sin(t * 1.6);
  return 1 + l * 0.28 + breathe;
}

/** Segment-Winkel für einen Ring mit n Segmenten und Lücke (Grad) */
export function ringSegments(n: number, gapDeg = 6): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  if (n <= 0) return out;
  const step = 360 / n;
  for (let i = 0; i < n; i++) out.push({ start: i * step + gapDeg / 2, end: (i + 1) * step - gapDeg / 2 });
  return out;
}

/** Wellen beim Sprechen: Radius + Deckkraft nach Alter (s) */
export function waveAt(ageSec: number, baseR: number): { r: number; alpha: number } | null {
  if (ageSec < 0 || ageSec > 1.6) return null;
  return { r: baseR * (1.15 + ageSec * 1.9), alpha: Math.max(0, 0.5 * Math.pow(0.3, ageSec)) };
}

export function pctText(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return '–';
  return `${Math.round(Math.max(0, Math.min(1, v)) * 100)} %`;
}

export function rateText(bytesPerSec: number | null | undefined): string {
  if (!bytesPerSec || !Number.isFinite(bytesPerSec) || bytesPerSec < 1) return '0 KB/s';
  if (bytesPerSec >= 1e6) return `${(bytesPerSec / 1e6).toFixed(1).replace('.', ',')} MB/s`;
  return `${Math.round(bytesPerSec / 1e3)} KB/s`;
}

export function gbText(bytes: number | null | undefined): string {
  if (!bytes || !Number.isFinite(bytes)) return '–';
  return `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;
}

/** Kalender-Woche (ISO) für die HUD-Anzeige */
export function calendarWeek(d: Date): number {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return Math.ceil(((date.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

// --- 0.97: HUD-Erweiterung (Radial-Menü, Wochenkalender, Swap/Festplatten) ---

export type RadialId = 'computer' | 'netzwerk' | 'dokumente' | 'downloads' | 'musik' | 'einstellungen';
export interface RadialItem {
  id: RadialId;
  label: string;
  icon: string;
}
export const RADIAL_ITEMS: RadialItem[] = [
  { id: 'computer', label: 'Computer', icon: '🖥' },
  { id: 'netzwerk', label: 'Netzwerk', icon: '🌐' },
  { id: 'dokumente', label: 'Dokumente', icon: '📄' },
  { id: 'downloads', label: 'Downloads', icon: '⬇' },
  { id: 'musik', label: 'Musik', icon: '♪' },
  { id: 'einstellungen', label: 'Einstellungen', icon: '⚙' }
];

/** Was ein Radial-Menü-Eintrag auslöst (feste Aktionen, keine freien Pfade). */
export type RadialAction =
  | { kind: 'folder'; folder: 'documents' | 'downloads' | 'music' }
  | { kind: 'computer' }
  | { kind: 'network' }
  | { kind: 'settings' };

export function radialAction(id: RadialId): RadialAction {
  switch (id) {
    case 'dokumente':
      return { kind: 'folder', folder: 'documents' };
    case 'downloads':
      return { kind: 'folder', folder: 'downloads' };
    case 'musik':
      return { kind: 'folder', folder: 'music' };
    case 'computer':
      return { kind: 'computer' };
    case 'netzwerk':
      return { kind: 'network' };
    case 'einstellungen':
      return { kind: 'settings' };
  }
}

export function isRadialId(v: unknown): v is RadialId {
  return typeof v === 'string' && RADIAL_ITEMS.some((i) => i.id === v);
}

/** Winkel (Grad, 0 = oben, im Uhrzeigersinn) für Segment i von n im Radial-Menü. */
export function radialAngle(i: number, n: number): number {
  return (360 / Math.max(1, n)) * i;
}

export interface WeekDay {
  label: string; // Mo, Di, …
  day: number; // Tag im Monat
  today: boolean;
}

const WEEK_LABELS = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];

/** Aktuelle Woche (Montag bis Sonntag) mit markiertem heutigen Tag. */
export function weekDays(now: Date): WeekDay[] {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const mondayOffset = (d.getDay() + 6) % 7; // Mo=0
  const monday = new Date(d);
  monday.setDate(d.getDate() - mondayOffset);
  return WEEK_LABELS.map((label, i) => {
    const cur = new Date(monday);
    cur.setDate(monday.getDate() + i);
    return { label, day: cur.getDate(), today: cur.getTime() === d.getTime() };
  });
}

/** Balken-Anteil 0..1 für Prozentanzeigen; unbekannt → null (Anzeige „–“). */
export function barPct(used: number | null | undefined, total: number | null | undefined): number | null {
  if (used === null || used === undefined || total === null || total === undefined) return null;
  if (!Number.isFinite(used) || !Number.isFinite(total) || total <= 0) return null;
  return Math.max(0, Math.min(1, used / total));
}

/** Swap/Auslagerungsdatei: „1,2 von 8,0 GB (15 %)“ oder „–“, wenn Windows keine meldet. */
export function swapText(usedBytes: number | null | undefined, totalBytes: number | null | undefined): string {
  const p = barPct(usedBytes, totalBytes);
  if (p === null) return '–';
  return `${gbText(usedBytes)} von ${gbText(totalBytes)} (${pctText(p)})`;
}

/** Festplatten-Belegung: genutzter Anteil + Text „frei X von Y“. */
export function diskText(freeBytes: number | null | undefined, totalBytes: number | null | undefined): string {
  if (!freeBytes || !totalBytes || !Number.isFinite(freeBytes) || !Number.isFinite(totalBytes) || totalBytes <= 0) return '–';
  return `${gbText(freeBytes)} frei von ${gbText(totalBytes)}`;
}

export function diskUsedPct(freeBytes: number | null | undefined, totalBytes: number | null | undefined): number | null {
  if (!freeBytes || !totalBytes || totalBytes <= 0) return null;
  return barPct(totalBytes - freeBytes, totalBytes);
}

/** Akku-Text: Prozent + lädt/entlädt; ohne Akku ehrlich „–“. */
export function batteryText(level: number | null | undefined, charging: boolean | null | undefined): string {
  if (level === null || level === undefined || !Number.isFinite(level)) return '–';
  return `${pctText(level)}${charging ? ' · lädt' : ' · entlädt'}`;
}

/** Kurze Wetter-Vorschau: heute + morgen (Min/Max), sonst „–“. */
export function forecastText(days: { min: number; max: number }[] | null | undefined): string {
  if (!days || days.length === 0) return '–';
  const f = (d: { min: number; max: number }) => `${Math.round(d.min)}° bis ${Math.round(d.max)}°`;
  return days.length > 1 ? `Heute ${f(days[0])} · Morgen ${f(days[1])}` : `Heute ${f(days[0])}`;
}
