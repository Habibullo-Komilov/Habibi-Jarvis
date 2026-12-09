// 0.95: Funktions-Registry für den Funktions-Audit. Jede Kern-Funktion muss in 0.95 erreichbar sein
// (Knopf, Menü oder Sprachbefehl) – der Test prüft das gegen diese Liste. docs/FUNKTIONS-CHECKLISTE.md
// wird aus dieser Liste erzeugt. System-Warnungen (warn/focus) verstecken NIE Einträge.

export interface FeatureEntry {
  id: string;
  label: string;
  /** wie erreichbar: button = sichtbarer Knopf, menu = Menü/Einstellungen, voice = Sprachbefehl */
  via: ('button' | 'menu' | 'voice')[];
  /** Beispiel-Befehl oder Knopf-Text (wird im Test gegen Parser geprüft, wo angegeben) */
  example: string;
  /** Parser-Name für den Erreichbarkeits-Test (leer = nur Knopf/Menü) */
  parser?: string;
}

export const FEATURE_REGISTRY: FeatureEntry[] = [
  { id: 'mic-dictate', label: 'Großer Mikrofon-Knopf (Diktieren)', via: ['button'], example: '🎙 Diktieren' },
  { id: 'hand', label: 'Handsteuerung', via: ['button', 'voice'], example: '✋ Hand', parser: 'hand' },
  { id: 'signs', label: 'Gebärden lernen', via: ['button'], example: '🤟 Gebärden lernen' },
  { id: 'view-globe', label: 'Ansicht Globus', via: ['button', 'menu'], example: '🌍 Globus' },
  { id: 'view-core', label: 'Ansicht Kern', via: ['button', 'menu'], example: '✦ KERN' },
  { id: 'view-cosmos', label: 'Ansicht Kosmos', via: ['button', 'menu'], example: '☀ KOSMOS' },
  { id: 'view-livehud', label: 'Ansicht Live HUD', via: ['button', 'menu'], example: '◉ Live HUD' },
  { id: 'desktop', label: 'Jarvis-Desktop', via: ['button', 'voice'], example: '⬢ Desktop' },
  { id: 'mini', label: 'Mini-Fenster', via: ['button'], example: '▣ Mini' },
  { id: 'settings', label: 'Einstellungen', via: ['button', 'menu'], example: '⚙ Einstellungen' },
  { id: 'settings-tabs', label: 'Einstellungs-Tabs (Allgemein/Stimme/Aussehen/Hände/Kontakte/Konten/Status/Erweitert)', via: ['menu'], example: 'Einstellungen → Tabs' },
  { id: 'mic-test', label: 'Mikrofon-Test', via: ['menu'], example: 'Einstellungen → Stimme → Mikrofon einrichten' },
  { id: 'mail', label: 'E-Mail / Postfach', via: ['menu', 'voice'], example: 'Postfach-Panel links' },
  { id: 'calendar', label: 'Kalender', via: ['menu'], example: 'Kalender-Panel links' },
  { id: 'weather', label: 'Wetter Berlin', via: ['menu'], example: 'Wetter-Panel links' },
  { id: 'notes-memory', label: 'Notizen & Gedächtnis', via: ['menu', 'voice'], example: 'Einstellungen → Kontakte & Notizen' },
  { id: 'pc-guard', label: 'PC-Befehle (Herunterfahren/Sperren/Papierkorb)', via: ['voice'], example: 'Fahr den PC herunter', parser: 'pc' },
  { id: 'pc-settings', label: 'Windows-Einstellungen öffnen', via: ['voice'], example: 'Öffne die Bluetooth-Einstellungen', parser: 'pcExtra' },
  { id: 'pc-theme', label: 'Dunkel-/Hellmodus', via: ['voice'], example: 'Mach den Dunkelmodus an', parser: 'pcExtra' },
  { id: 'pc-winget', label: 'App installieren (winget)', via: ['voice'], example: 'Installiere Spotify', parser: 'pcExtra' },
  { id: 'pc-create', label: 'Ordner/Datei erstellen', via: ['voice'], example: 'Erstelle einen Ordner Test auf dem Desktop', parser: 'pcExtra' },
  { id: 'pc-cleanup', label: 'Aufräum-Assistent', via: ['voice'], example: 'Räume auf', parser: 'pcExtra' },
  { id: 'media', label: 'Medien (Play/Pause/Lautstärke)', via: ['voice', 'button'], example: 'Mach lauter', parser: 'pc' },
  { id: 'emergency', label: 'Notfall-Ablauf', via: ['voice', 'button'], example: 'Notfall' },
  { id: 'camera', label: 'Kamera / Sehen', via: ['button', 'voice'], example: 'Kamera an' },
  { id: 'screen-see', label: 'Bildschirm-Sehen', via: ['voice'], example: 'Was siehst du auf dem Bildschirm?' },
  { id: 'storage', label: 'Speicher-Assistent', via: ['voice'], example: 'Was belegt meinen Speicher?' },
  { id: 'learn', label: 'Lernen (Pflege)', via: ['voice', 'menu'], example: 'Frag mich ab zu Dekubitus' }
];

/** Modus-Statuszeile (sichtbarer Wechsel, ruhiger Hinweis bei warn) */
export function modeStatusLine(mode: string): string {
  return mode === 'alarm' ? 'Modus: NOTFALL' : mode === 'warn' ? 'Modus: Normal · Hinweis beachten' : mode === 'focus' ? 'Modus: Fokus' : 'Modus: Normal';
}
