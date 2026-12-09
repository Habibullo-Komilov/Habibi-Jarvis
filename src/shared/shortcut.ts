// Tastenkürzel für „Jarvis ein-/ausblenden“ – Prüfung und Anzeige (ohne Electron, deshalb testbar).

export const DEFAULT_TOGGLE_SHORTCUT = 'CommandOrControl+Alt+J';
/** 0.38.1: „Sprechen ohne Hey Jarvis“ – Strg+Alt+M war in Word belegt (Kommentar einfügen) */
// 0.38.2: KEINE Leertaste/Enter – sie lösen markierte Knöpfe aus (Vorfall 28.11.: Laptop heruntergefahren)
export const DEFAULT_TALK_SHORTCUT = 'CommandOrControl+Alt+Shift+J';

/** Bekannte Belegungen in Word, PowerPoint und Edge (Jarvis würde sie dort sonst „stehlen“) */
export const APP_SHORTCUT_CONFLICTS: Record<string, string> = {
  'CommandOrControl+Alt+M': 'Word/PowerPoint: Kommentar einfügen',
  'CommandOrControl+Alt+Space': 'Word: Vorlesen (gemessen 29.11.)',
  'CommandOrControl+Alt+1': 'Word: Überschrift 1',
  'CommandOrControl+Alt+2': 'Word: Überschrift 2',
  'CommandOrControl+Alt+3': 'Word: Überschrift 3',
  'CommandOrControl+Alt+C': 'Word: Copyright-Zeichen',
  'CommandOrControl+Alt+R': 'Word: Marke ®',
  'CommandOrControl+Alt+T': 'Word: Marke ™',
  'CommandOrControl+Alt+F': 'Word: Fußnote',
  'CommandOrControl+Alt+D': 'Word: Endnote',
  'CommandOrControl+Alt+K': 'Word: AutoFormat',
  'CommandOrControl+Alt+N': 'Word: Entwurfsansicht',
  'CommandOrControl+Alt+O': 'Word: Gliederungsansicht',
  'CommandOrControl+Alt+P': 'Word: Seitenlayout',
  'CommandOrControl+Alt+S': 'Word: Fenster teilen',
  'CommandOrControl+Alt+V': 'Word: Inhalte einfügen',
  'CommandOrControl+Alt+L': 'Word: Listennummer',
  'CommandOrControl+Alt+Delete': 'Windows: Sicherheitsbildschirm'
};

/** Warum ein Kürzel nicht geht (oder null, wenn es frei wirkt) */
export function shortcutConflict(accel: string, others: string[]): string | null {
  if (/(^|\+)(Space|Enter)$/.test(accel)) return 'Leertaste und Enter lösen markierte Knöpfe aus – aus Sicherheitsgründen nicht erlaubt.';
  if (others.includes(accel)) return 'Dieses Kürzel nutzt Jarvis schon für etwas anderes.';
  if (APP_SHORTCUT_CONFLICTS[accel]) return `Schon belegt – ${APP_SHORTCUT_CONFLICTS[accel]}.`;
  return null;
}

const MODS = ['CommandOrControl', 'Control', 'Ctrl', 'Alt', 'Shift', 'Super'];
const KEY = /^([A-Z0-9]|F([1-9]|1[0-9]|2[0-4])|Space|Enter|Up|Down|Left|Right|Home|End|PageUp|PageDown|Insert|Delete)$/;

/** Andere Kürzel von Jarvis – dürfen nicht doppelt belegt werden */
export const RESERVED_SHORTCUTS = ['CommandOrControl+Alt+H'];

/**
 * Text aus den Einstellungen („Strg+Alt+J“, „ctrl + alt + j“) → Electron-Schreibweise („CommandOrControl+Alt+J“).
 * null = ungültig. Pflicht: mindestens Strg oder Alt (sonst würde ein normaler Buchstabe beim Tippen fehlen).
 */
export function normalizeShortcut(input: string): string | null {
  const parts = input
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return null;
  const mods = new Set<string>();
  let key: string | null = null;
  for (const raw of parts) {
    const p = raw.toLowerCase();
    if (['strg', 'ctrl', 'control', 'commandorcontrol', 'cmdorctrl'].includes(p)) mods.add('CommandOrControl');
    else if (p === 'alt') mods.add('Alt');
    else if (['shift', 'umschalt', 'umsch'].includes(p)) mods.add('Shift');
    else if (['win', 'super', 'windows'].includes(p)) mods.add('Super');
    else {
      if (key) return null;
      const k = p === 'leertaste' ? 'Space' : p.length === 1 ? p.toUpperCase() : raw.charAt(0).toUpperCase() + raw.slice(1);
      if (!KEY.test(k)) return null;
      key = k;
    }
  }
  if (!key || (!mods.has('CommandOrControl') && !mods.has('Alt'))) return null;
  const order = ['CommandOrControl', 'Alt', 'Shift', 'Super'].filter((m) => mods.has(m));
  return [...order, key].join('+');
}

/** Electron-Schreibweise → deutsch für die Anzeige („Strg+Alt+J“) */
export function shortcutLabel(accel: string): string {
  return accel
    .split('+')
    .map((p) => (p === 'CommandOrControl' || p === 'Control' ? 'Strg' : p === 'Super' ? 'Win' : p === 'Shift' ? 'Umschalt' : p === 'Space' ? 'Leertaste' : p))
    .join('+');
}

export const isKnownModifier = (p: string) => MODS.includes(p);

/** „Mini-Modus“, „mach dich klein“, „Mini-Modus aus“, „Vollbild“, „mach dich groß“ → true (klein) / false (groß) / null */
export function parseMiniCommand(input: string): boolean | null {
  const t = input.trim().toLowerCase().replace(/^(hey\s+)?jarvis[,!.\s]*/, '').replace(/[?!.]+$/, '');
  if (t.length > 50) return null;
  if (/^(mini[-\s]?(modus|fenster|chat)\s+(aus|beenden|schlie(ß|ss)en)|vollbild|gro(ß|ss)es fenster|(mach|werd)\s+(dich\s+)?(wieder\s+)?gro(ß|ss)|hud[-\s]?modus)$/.test(t)) return false;
  if (/^((den\s+)?mini[-\s]?(modus|fenster|chat)(\s+(an|ein|bitte))?|mach\s+dich\s+klein|kleines fenster)$/.test(t)) return true;
  return null;
}

/** Mini-Fenster unten rechts im Arbeitsbereich (über der Taskleiste) */
export function miniBoundsFor(work: { x: number; y: number; width: number; height: number }, size = { width: 380, height: 560 }, margin = 12) {
  const width = Math.min(size.width, work.width - 2 * margin);
  const height = Math.min(size.height, work.height - 2 * margin);
  return { x: work.x + work.width - width - margin, y: work.y + work.height - height - margin, width, height };
}

/** Gespeicherte Position nur verwenden, wenn sie noch sichtbar auf einem Bildschirm liegt */
export function boundsVisible(b: { x: number; y: number; width: number; height: number }, screens: { x: number; y: number; width: number; height: number }[]) {
  return screens.some((s) => b.x + 60 > s.x && b.y + 40 > s.y && b.x < s.x + s.width - 60 && b.y < s.y + s.height - 40);
}
