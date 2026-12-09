import type { SttResult } from './sttcheck';
import { FREE_PROVIDERS, FREE_PROVIDER_IDS, type FreeProviderId } from './freeProviders';
import { DEFAULT_APP_TILES, DEFAULT_WEB_LINKS, type AppTile, type WebLink } from './desktopConfig';
// Gemeinsame Typen für Hauptprozess (main) und Oberfläche (renderer).

// Claude (Anthropic) wurde in 0.11.0 entfernt – kostenpflichtig; Jarvis nutzt nur noch kostenlose Gehirne.
/** Die drei ursprünglichen Online-Gehirne */
export type CoreProviderId = 'gemini' | 'openai' | 'groq';
/** + alle kostenlosen, OpenAI-kompatiblen Anbieter aus freeProviders.ts */
export type ProviderId = CoreProviderId | FreeProviderId;

export const CORE_PROVIDERS: CoreProviderId[] = ['gemini', 'openai', 'groq'];

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  gemini: 'Google Gemini',
  openai: 'OpenAI-kompatibel (OpenAI, Ollama, …)',
  groq: 'Groq',
  ...(Object.fromEntries(FREE_PROVIDERS.map((p) => [p.id, p.label])) as Record<FreeProviderId, string>)
};

export const ALL_PROVIDERS: ProviderId[] = [...CORE_PROVIDERS, ...FREE_PROVIDER_IDS];

export interface WindowModeState {
  mini: boolean;
  pinned: boolean;
  /** z. B. „Strg+Alt+J“ */
  shortcut: string;
}

export const isFreeProvider =(p: string): p is FreeProviderId => (FREE_PROVIDER_IDS as string[]).includes(p);

/** Groq: kostenlos (ca. 30 Anfragen/Min., 1.000/Tag), OpenAI-kompatibel */
export const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

/** Das lokale Offline-Gehirn. Getrennt von ProviderId, weil es keinen API-Schlüssel braucht. */
export type LocalBrainId = 'ollama';
/** Jedes Gehirn, das eine Antwort liefern kann: online (Gemini/Groq/OpenAI) oder lokal (Ollama). */
export type BrainId = ProviderId | LocalBrainId;

export const BRAIN_LABELS: Record<BrainId, string> = {
  ...PROVIDER_LABELS,
  ollama: 'Ollama (lokal)'
};

/**
 * Betriebsart:
 *  - auto:    Online-Gehirn, wenn Internet + Schlüssel da sind, sonst automatisch Ollama.
 *  - online:  immer das Online-Gehirn (Fehlermeldung ohne Internet).
 *  - offline: immer Ollama, nichts verlässt den Laptop.
 */
export type AiMode = 'auto' | 'online' | 'offline';

export const AI_MODE_LABELS: Record<AiMode, string> = {
  auto: 'AUTO',
  online: 'ONLINE',
  offline: 'OFFLINE'
};

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  content: string;
  createdAt: number;
  /** Fehlermeldung statt Antwort */
  error?: boolean;
  provider?: BrainId;
  model?: string;
  /** Erledigte Aktions-Vorschläge dieser Antwort (Index → Ergebnis), damit nichts doppelt ausgeführt wird */
  actionsDone?: Record<number, string>;
  /** Teil B: Karte zum Einfügen/Ersetzen (von Jarvis selbst erzeugt, nie von der KI) */
  textCard?: TextCardData;
  /** Ergebnis der Text-Karten dieser Nachricht (Index → Ergebnis) */
  textDone?: Record<number, string>;
}

export type TextCardData =
  | { kind: 'einfuegen'; app: string | null; text: string }
  | { kind: 'ersetzen'; vorher: string; nachher: string; title: string; hwnd: number; label: string };

export interface Settings {
  /** Betriebsart Online/Offline/Automatisch */
  aiMode: AiMode;
  /** Das Online-Gehirn (nur wirksam, wenn providerAuto aus ist) */
  provider: ProviderId;
  /** „Automatisch“: Jarvis nimmt selbst den schnellsten verfügbaren Anbieter mit Schlüssel (Standard an) */
  providerAuto: boolean;
  models: Record<ProviderId, string>;
  /** Basis-URL für OpenAI-kompatible Anbieter (z. B. http://localhost:11434/v1 für Ollama) */
  openaiBaseUrl: string;
  /** Sprachausgabe automatisch nach jeder Antwort */
  autoSpeak: boolean;
  voiceName: string;
  speechRate: number;
  /** Sprache für Spracherkennung/-ausgabe */
  speechLang: 'de-DE' | 'ru-RU' | 'fa-IR' | 'tg-TJ';
  /** 0.90: dazu vier Komplett-Designs (Hintergrund, Rahmen, Schrift, Ecken, Leuchten) */
  theme: 'blue' | 'green' | 'gold' | 'ironman' | 'neon' | 'glass' | 'edel';
  designStyle: 'hologram' | 'minimal-dark' | 'light';
  /** Anzahl der letzten Nachrichten, die als Kontext mitgeschickt werden */
  contextMessages: number;
  userName: string;
  /** 0.81: Signatur unter formatierten E-Mail-Entwürfen (höchstens 6 Zeilen) */
  mailSignature?: string;
  /** 0.81: Standort automatisch merken (höchstens alle 30 min, nur lokal, verschlüsselt) – Standard AUS */
  locHistoryAuto?: boolean;
  /** 0.83: „Mein Business-Design“ für Präsentationen, Word, Flyer und Excel (Standard aus) */
  brand?: import('./brand').Brand;
  /** Offline-Gehirn: Adresse des lokalen Ollama-Servers */
  ollamaUrl: string;
  /** Offline-Gehirn: Modell (auf 16 GB RAM: qwen3.5:4b) */
  ollamaModel: string;
  /** Kontextfenster in Tokens – größer = mehr RAM */
  ollamaNumCtx: number;
  /** Minuten, die das Modell nach der letzten Antwort im RAM bleibt */
  ollamaKeepAliveMin: number;
  /** Gemini: Denkstufe – low = schnelle Antworten (empfohlen für Gespräche) */
  geminiThinking: 'low' | 'medium' | 'high';
  /** Sprachausgabe: Piper (offline, natürlicher) oder Windows-Stimmen */
  ttsEngine: 'piper' | 'windows';
  /** Piper-Sprechtempo: 1.0 = normal, 1.15 = ruhig (größer = langsamer) */
  piperLengthScale: number;
  /** V1: gewählte Stimme je Sprache (Stimmen-ID, '' = automatisch) – unabhängig vom KI-Anbieter */
  voicePerLang: Partial<Record<'de' | 'en' | 'ru' | 'fa' | 'tg', string>>;
  /** V1: Standardstimme (Begrüßung/Test und ihre Sprache, wenn dort nichts gewählt ist) */
  voiceDefault: string;
  /** V1: Rückfall, wenn eine Stimme nicht geht */
  voiceFallback: 'piper-windows' | 'windows-piper' | 'off';
  /** V1: Lautstärke der Sprachausgabe 0…1 */
  voiceVolume: number;
  /** V1: alte Stimm-Einstellungen wurden einmalig übernommen */
  voicesMigrated: boolean;
  /** 0.55: Ersatzstimme je Sprache (bisherige Wahl), wenn die Gemini-Stimme gebremst/offline ist */
  voiceBackup: Partial<Record<'de' | 'en' | 'ru' | 'fa' | 'tg', string>>;
  /** 0.55: Gemini-Stimmen wurden einmalig eingestellt */
  geminiVoicesMigrated: boolean;
  /** Mit Windows starten (unsichtbar im Infobereich) */
  autoStart: boolean;
  /** Schließen (X) versteckt Jarvis nur – er läuft im Infobereich weiter */
  runInBackground: boolean;
  /** Zweimal Klatschen holt Jarvis nach vorne und startet das Zuhören */
  clapWake: boolean;
  /** Empfindlichkeit der Klatsch-Erkennung 0 (unempfindlich) … 1 (sehr empfindlich) */
  clapSensitivity: number;
  /** „Hey Jarvis“ sagen → Jarvis erscheint (offline, openWakeWord) */
  wakeWord: boolean;
  /** Empfindlichkeit „Hey Jarvis“ 0 … 1 */
  wakeSensitivity: number;
  /** Fällt das Online-Gehirn aus (Kontingent, Störung), zuerst Groq versuchen, dann Ollama */
  cloudFallback: boolean;
  /** Wohnort für das Wetter (null = noch nicht festgelegt) */
  weatherPlace: WeatherPlace | null;
  /** 0.39: Heimadresse für „Wie komme ich von zu Hause nach …“ (leer = nicht festgelegt; nur lokal gespeichert) */
  homeAddress: string;
  /** Morgens (5–11 Uhr) einmal am Tag von selbst das Morgen-Briefing geben, sobald Jarvis erscheint */
  autoMorning: boolean;
  /** Spracherkennung: whisper = offline auf dem Laptop (Gemini nur als Ersatz), gemini = online zuerst */
  sttEngine: 'whisper' | 'gemini';
  /** Kamera in Jarvis erlaubt (Standard AUS). Auch dann läuft sie nur nach Klick auf 📷 und mit sichtbarem Bild. */
  cameraEnabled: boolean;
  /** 0.56: Handy-Brücke im Heim-WLAN (aus, bis der Inhaber sie einschaltet) */
  phoneBridge: boolean;
  /** 0.58: Gedächtnis (Notizen) im Gespräch an die KI geben */
  memoryToAi: boolean;
  /** 0.93: Automatisches Gedächtnis – dauerhafte Fakten aus Gesprächen lernen (ohne „Merk dir …“), abschaltbar */
  autoMemory: boolean;
  /** 0.93: Gehörtes vor dem Senden zeigen (ändern, neu sprechen, abbrechen); unsicher Gehörtes nie automatisch senden */
  confirmTranscript: boolean;
  /** 0.95: Notfall – eigene Adresse für die Leitstelle (nur lokal gespeichert) */
  emergencyAddress: string;
  /** 0.95: Notfall – Vertrauensperson (Name + Nummer) für die vorbereitete Nachricht */
  trustedName: string;
  trustedPhone: string;
  /** 0.95: Bildschirm-Sehen erlaubt (Standard an; Sperrliste für Bank/Passwort gilt immer) */
  screenSeeEnabled: boolean;
  /** 0.95: deutsche Standardstimme wurde einmalig auf Kerstin umgestellt (nur wo Thorsten stand) */
  kerstinVoiceMigrated: boolean;
  /** 0.95: GPU-Rückfall aktiv (Hardwarebeschleunigung aus nach launch-failed) – in Erweitert zurücksetzbar */
  gpuFallback: boolean;
  /** 0.99: deutsche Standardstimme wurde einmalig auf die Online-Stimme Conrad (Edge) umgestellt (nur wo Kerstin/Thorsten-Standard stand) */
  edgeVoiceMigrated: boolean;
  /** 0.99: Kamera immer an (nur wirksam mit cameraEnabled; sichtbarer Indikator, keine Speicherung) — Standard AUS */
  cameraAlwaysOn: boolean;
  /** 0.99: Live-Sehen — Kamera erkennt laufend Gegenstände/Texte/Daten und meldet Wichtiges (Standard AUS, keine Bildspeicherung) */
  liveSeeEnabled: boolean;
  /** 0.99: Augensteuerung (experimentell): Blickpunkt steuert einen Zeiger in der App, Verweilen = Klick — Standard AUS */
  gazeControl: boolean;
  /** 1.0.0 (Phase 5): Mundsteuerung (experimentell, Barrierefreiheit) – Mund auf/zu = Klick, Halten = Scrollen. Standard AUS. */
  mouthControl: boolean;
  /** 1.1.0 (Phase 6): lokales Vision-Modell für Kamera/Bildschirm (Ollama) */
  /** 1.1.0 (Phase 6): Spracherkennung lokal bevorzugen (whisper.cpp zuerst, Groq nur Rückfall). Standard an. */
  sttPreferLocal?: boolean;
  /** 0.99: Live-Avatar-Figur im HUD anzeigen */
  avatarEnabled: boolean;
  /** 0.99: gewählte Avatar-Figur */
  avatarFigure: 'mann' | 'frau' | 'maedchen' | 'katze' | 'aus';
  /** 0.95: Spracherkennung einmalig auf feste Sprache (Deutsch) gestellt – automatische Erkennung hörte Englisch */
  sttLangFixed095: boolean;
  /** 0.95: Mikrofon-Verstärkung je Gerät (Geräte-ID → Faktor 1–4) */
  micGainByDevice: Record<string, number>;
  /** Tag (toDateString) des letzten automatischen Morgen-Briefings */
  lastMorningDay: string | null;
  /** Abends (18–23 Uhr) einmal am Tag von selbst die Abend-Zusammenfassung geben */
  autoEvening: boolean;
  /** Gesprächsmodus: nach „Hey Jarvis“ hin und her reden, ohne Knopf */
  conversationMode: boolean;
  /** Zuhören-Reparatur: so lange (Sekunden, 3–30) wartet Jarvis nach einer Antwort auf den nächsten Satz; danach wieder „Hey Jarvis“ */
  followUpSeconds: number;
  /** Handsteuerung: Zeiger-Geschwindigkeit 0.6 … 1.6 */
  handSpeed: number;
  /** Handsteuerung: kleines Kamerabild mit Fingerpunkten zeigen */
  handPreview: boolean;
  /** Handsteuerung: bis zu 2 Hände erkennen und anzeigen (langsamer); aus = 1 Hand */
  handTwoHands: boolean;
  /** Spracherkennung: Sprache automatisch erkennen (aus = fest die eingestellte Sprache, Standard) */
  sttAutoLang: boolean;
  /** Teil 3c: eine feste Stimme für alles (Standard an); aus = Stimme je erkannter Sprache */
  voiceFixed: boolean;
  /** Teil 3c: höchstens 2 Sätze vorlesen, der Rest steht nur im Fenster (Standard an) */
  speakShort: boolean;
  /** 0.42: ruhiger, höflicher Butler-Stil (wie J.A.R.V.I.S., ohne die Film-Stimme zu kopieren) */
  butlerStyle: boolean;
  /** 0.65: Gesprächston – normal, professionell (Business), locker */
  talkStyle: 'normal' | 'professionell' | 'locker';
  /** 0.65: Hologramm auf dem Jarvis-Desktop: Gesicht oder eigene Rüstung */
  desktopAvatar: 'gesicht' | 'ruestung';
  /** 0.49: länger warten, bevor Jarvis die Aufnahme beendet (für Sprechpausen) */
  morePause: boolean;
  /** Teil 3b: Online-Spracherkennung über Groq Whisper (Aufnahme geht an Groq; Standard aus, offline bleibt Rückfall) */
  sttGroq: boolean;
  /** 0.96: Offline-Spracherkennung (whisper.cpp) als Fallback ohne Internet + Zweitmeinung bei niedriger Groq-Konfidenz (Standard an) */
  offlineStt: boolean;
  /** 0.36: Groq-Erkennung einmalig eingeschaltet (Inhaber-Ja 28.11.2026) – danach zählt nur seine Wahl */
  sttGroqMigrated: boolean;
  /** 0.37: Mikrofon (vom Assistenten „Mikrofon einrichten“ gewählt): Gerät ('' = Windows-Standard), Rauschfilter, Sprach-Isolation */
  micDeviceId: string;
  micNoiseSuppression: boolean;
  micVoiceIsolation: boolean;
  /** Ergebnis der letzten Einrichtung, z. B. „7 von 8“ */
  micSetupResult: string;
  /** 0.38: strenger Hör-Modus – im Gespräch nur Name, Befehl oder Antwort auf Jarvis' Frage (Hintergrund ignorieren) */
  hearStrict: boolean;
  /** 0.38.1: Tastenkürzel „Sprechen ohne Hey Jarvis“ (Electron-Schreibweise, Standard Strg+Alt+Leertaste) */
  talkShortcut: string;
  /** Schritt b: Zwei-Hand-Zoom auch in anderen Programmen (Strg+Mausrad). Standard AUS – dann nur in Jarvis */
  handZoomOtherApps: boolean;
  /** Ansicht: klassisches HUD oder Jarvis-Desktop (Vollbild-Oberfläche mit echten Funktionen) */
  viewMode: 'hud' | 'desktop';
  /** Jarvis-Desktop: Programm-Kacheln und Web-Schnellzugriff (in den Einstellungen änderbar) */
  desktopApps: AppTile[];
  desktopWeb: WebLink[];
  /** Tastenkürzel „Jarvis ein-/ausblenden“ (Electron-Schreibweise, Standard Strg+Alt+J) */
  toggleShortcut: string;
  /** Mini-Chatfenster: zuletzt benutzter Modus, „Anheften“ (immer im Vordergrund) und Position */
  miniMode: boolean;
  miniPinned: boolean;
  miniBounds: { x: number; y: number; width: number; height: number } | null;
  /** Handsteuerung: Kamera (leer = Standardkamera) */
  handCameraId: string;
  /** Mitte der Oberfläche: bisheriger Globus oder neuer 3D-Holo-Kern */
  coreView: 'globe' | 'core' | 'cosmos' | 'livehud';
  /** einmalige Umstellung auf den 3D-Kern als Standard (0.30.1) ist erledigt – danach zählt nur noch die Wahl des Benutzers */
  coreViewMigrated: boolean;
  /** 1.2.0 (Phase 7): Kosmos-Modus – Kosmos, Partikel-Gesicht mit Live-Untertiteln oder humanoide Figur */
  kosmosMode: 'kosmos' | 'face' | 'figure' | 'extra';
  /** 1.2.0 (Phase 7): Gebetszeiten – fester Ort (Standard Berlin), offline berechnet */
  prayerLat: number;
  prayerLng: number;
  prayerMethod: 'MWL' | 'ISNA' | 'Egypt' | 'Diyanet';
  prayerAsr: 'hanafi' | 'shafii';
  /** Sanfte Gebets-Erinnerung – Standard AUS, nur nach Einschalten */
  prayerReminder: boolean;
  prayerReminderMinutes: number;
  prayerSound: boolean;
  // 1.3.0 (Phase 8): lebendige Figur im Büro + Ruhe-Modus
  avatarLife: boolean;
  avatarQuiet: boolean;
  /** 3D-Kern: Animationsqualität */
  coreQuality: 'auto' | 'low' | 'medium' | 'high';
  /** 3D-Kern: Partikelanzahl in % der Qualitätsstufe (25 … 200) */
  coreParticles: number;
  /** 3D-Kern: Animationsgeschwindigkeit 0.5 … 2 */
  coreSpeed: number;
  /** 3D-Kern: Helligkeit in % (30 … 150) */
  coreBrightness: number;
  /** 3D-Kern: Lichtstrahlen */
  coreRays: boolean;
  lastEveningDay: string | null;
}

// ---------- Google-Konto (Gmail, Kalender eintragen) ----------
export interface MailItem {
  id: string;
  threadId: string;
  from: string;
  fromAddress: string;
  subject: string;
  date: number;
  snippet: string;
  unread: boolean;
  messageId?: string;
}
export interface GoogleStatus {
  /** Client-ID/-Geheimnis aus dem eigenen Google-Cloud-Projekt hinterlegt */
  clientSet: boolean;
  connected: boolean;
  email?: string;
  error?: string;
}
export interface MailInfo {
  connected: boolean;
  unread: number;
  items: MailItem[];
  error?: string;
}
/** Von Jarvis vorgeschlagene Aktion – wird erst nach Klick des Benutzers ausgeführt */
export type JarvisAction =
  | { typ: 'email'; an: string; betreff: string; text: string; antwortAuf?: string }
  | { typ: 'termin'; titel: string; start: string; ende?: string; ort?: string; ganztags?: boolean }
  /** 0.43: Kontakt speichern (lokal, verschlüsselt) */
  | { typ: 'kontakt'; name: string; beziehung?: string; telefon?: string; email?: string; notfall: boolean }
  | {
      typ: 'erinnerung';
      text: string;
      wann: string;
      frist?: boolean;
      /** Wiederholung: täglich, wöchentlich oder stündlich (alle „stunden“ Stunden, optional nur zwischen „von“ und „bis“) */
      wiederholen?: 'täglich' | 'wöchentlich' | 'stündlich';
      stunden?: number;
      von?: string;
      bis?: string;
      /** Art – nur für Symbol und Ansage */
      art?: 'medikament' | 'wasser';
    };

/** Wiederholung einer Erinnerung */
/** Frist-Vorschlag aus einer E-Mail */
export interface DeadlineSuggestion {
  id: string;
  mailId: string;
  from: string;
  subject: string;
  kind: 'kündigung' | 'vertragsende' | 'zahlung' | 'widerspruch' | 'probeabo' | 'frist';
  due: number;
  sentence: string;
  status: 'neu' | 'gespeichert' | 'ignoriert';
  foundAt: number;
}

export interface ReminderRepeat {
  every: 'day' | 'week' | 'hours';
  /** bei „hours“: Abstand in Stunden (1–12) */
  hours?: number;
  /** bei „hours“: nur zwischen diesen Uhrzeiten (HH:MM), z. B. Wasser 08:00–20:00 */
  from?: string;
  until?: string;
}

/** Lokale Erinnerung oder Frist */
export interface Reminder {
  id: string;
  text: string;
  due: number;
  kind: 'erinnerung' | 'frist';
  done: boolean;
  createdAt: number;
  notified?: boolean;
  /** Frist: Vorwarnung einen Tag vorher wurde gezeigt */
  preNotified?: boolean;
  /** Zeitpunkt, zu dem „erledigt“ geklickt wurde (bei Wiederholungen: zuletzt erledigt) */
  doneAt?: number;
  repeat?: ReminderRepeat;
  category?: 'medikament' | 'wasser';
}

/** Datei (Brief, PDF, Foto) für die Briefe-Hilfe */
export interface LetterFile {
  name: string;
  text: string;
}

// ---------- Kalender (nur lesen, iCal) ----------
export interface CalEvent {
  title: string;
  location?: string;
  start: number;
  end: number;
  allDay: boolean;
  /** 0.43: eigener Jarvis-Termin */
  own?: boolean;
}
export interface CalendarInfo {
  connected: boolean;
  events: CalEvent[];
  fetchedAt?: number;
  stale?: boolean;
  error?: string;
}

// ---------- Wetter (Open-Meteo) ----------
export interface WeatherPlace {
  name: string;
  admin?: string;
  country?: string;
  latitude: number;
  longitude: number;
}
export interface WeatherHour {
  time: string;
  temp: number;
  precip: number | null;
  text: string;
  icon: string;
}
export interface WeatherDay {
  date: string;
  weekday: string;
  min: number;
  max: number;
  precip: number | null;
  text: string;
  icon: string;
  sunrise: string;
  sunset: string;
}
export interface WeatherReport {
  place: WeatherPlace;
  fetchedAt: number;
  current: { temp: number; feelsLike: number; humidity: number | null; wind: number; text: string; icon: string; isDay: boolean };
  hours: WeatherHour[];
  days: WeatherDay[];
  /** true = ohne Internet, ältere gespeicherte Daten */
  stale?: boolean;
}

export type PiperLang = 'de' | 'en';
export interface PiperStatusInfo {
  available: boolean;
  voices: { lang: string; id: string; installed: boolean }[];
  reason?: string;
}

/** Empfohlene Gemini-Modelle (Interactions API, Stand 11/2026) */
export const GEMINI_RECOMMENDED: { id: string; label: string }[] = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash – schnell, stabil (Standard)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen – klüger, etwas langsamer' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash – bisheriges Modell' }
];

export const DEFAULT_SETTINGS: Settings = {
  aiMode: 'auto',
  provider: 'gemini',
  providerAuto: true,
  models: {
    gemini: 'gemini-3.8-flash',
    openai: 'gpt-5-mini',
    groq: 'openai/gpt-oss-120b',
    ...(Object.fromEntries(FREE_PROVIDERS.map((p) => [p.id, p.defaultModel])) as Record<FreeProviderId, string>)
  },
  openaiBaseUrl: 'https://api.openai.com/v1',
  autoSpeak: true,
  voiceName: '',
  speechRate: 1.0,
  speechLang: 'de-DE',
  theme: 'blue',
  designStyle: 'hologram',
  contextMessages: 30,
  userName: 'Alex',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'qwen3.5:4b',
  ollamaNumCtx: 4096,
  ollamaKeepAliveMin: 5,
  geminiThinking: 'low',
  ttsEngine: 'piper',
  piperLengthScale: 1.15,
  voicePerLang: { de: 'piper:de_DE-kerstin-medium', en: 'piper:en_GB-alan-medium' },
  voiceDefault: 'piper:de_DE-kerstin-medium',
  voiceFallback: 'piper-windows',
  voiceVolume: 1,
  voicesMigrated: false,
  voiceBackup: {},
  geminiVoicesMigrated: false,
  autoStart: true,
  runInBackground: true,
  clapWake: true,
  clapSensitivity: 0.5,
  wakeWord: true,
  wakeSensitivity: 0.5,
  cloudFallback: true,
  weatherPlace: null,
  homeAddress: '',
  autoMorning: true,
  sttEngine: 'whisper',
  cameraEnabled: false,
  phoneBridge: false,
  memoryToAi: true,
  autoMemory: true,
  confirmTranscript: true,
  emergencyAddress: '',
  trustedName: '',
  trustedPhone: '',
  screenSeeEnabled: true,
  kerstinVoiceMigrated: false,
  gpuFallback: false,
  edgeVoiceMigrated: false,
  cameraAlwaysOn: false,
  liveSeeEnabled: false,
  gazeControl: false,
  mouthControl: false,
  sttPreferLocal: true,
  avatarEnabled: true,
  avatarFigure: 'mann',
  sttLangFixed095: false,
  micGainByDevice: {},
  lastMorningDay: null,
  autoEvening: true,
  conversationMode: true,
  followUpSeconds: 6,
  handSpeed: 1,
  handPreview: false,
  handTwoHands: true,
  sttAutoLang: false,
  voiceFixed: true,
  speakShort: true,
  butlerStyle: false,
  talkStyle: 'normal',
  desktopAvatar: 'gesicht',
  morePause: false,
  sttGroq: false,
  offlineStt: true,
  sttGroqMigrated: false,
  micDeviceId: '',
  micNoiseSuppression: true,
  micVoiceIsolation: true,
  micSetupResult: '',
  hearStrict: true,
  talkShortcut: 'CommandOrControl+Alt+Shift+J',
  handZoomOtherApps: false,
  viewMode: 'hud',
  desktopApps: DEFAULT_APP_TILES,
  desktopWeb: DEFAULT_WEB_LINKS,
  toggleShortcut: 'CommandOrControl+Alt+J',
  miniMode: false,
  miniPinned: true,
  miniBounds: null,
  handCameraId: '',
  coreView: 'core',
  coreViewMigrated: false,
  kosmosMode: 'kosmos',
  prayerLat: 52.52,
  prayerLng: 13.405,
  prayerMethod: 'MWL',
  prayerAsr: 'hanafi',
  prayerReminder: false,
  prayerReminderMinutes: 10,
  prayerSound: false,
  avatarLife: true,
  avatarQuiet: false,
  coreQuality: 'auto',
  coreParticles: 100,
  coreSpeed: 1,
  coreBrightness: 100,
  coreRays: true,
  lastEveningDay: null
};

/** Zustand des Offline-Gehirns */
export interface OllamaStatus {
  reachable: boolean;
  model: string;
  installed: boolean;
  /** Ist das gewählte Modell gerade im Arbeitsspeicher? */
  loaded: boolean;
  /** Alle Modelle, die Ollama gerade im RAM hält */
  loadedModels: string[];
  /** Größe des Modells auf der Festplatte (≈ RAM-Bedarf) in Bytes, 0 wenn unbekannt */
  sizeBytes: number;
}

/** Gesamtzustand für die Anzeige in der Oberfläche */
export interface AiStatus {
  mode: AiMode;
  online: boolean;
  onlineProvider: ProviderId;
  onlineKey: boolean;
  ollama: OllamaStatus;
  /** Welches Gehirn die nächste Nachricht beantworten würde (null = keins verfügbar) */
  active: BrainId | null;
  /** Verständliche Erklärung, falls etwas fehlt */
  message?: string;
  memFree: number;
  memTotal: number;
}

export interface KeyStatus {
  provider: ProviderId;
  configured: boolean;
  /** Nur die letzten 4 Zeichen – der Schlüssel selbst verlässt nie den Hauptprozess */
  hint?: string;
}

export interface SystemInfo {
  platform: string;
  arch: string;
  cpuModel: string;
  cpuCount: number;
  cpuLoad: number; // 0..1
  memTotal: number;
  memFree: number;
  uptime: number;
  appVersion: string;
  encryptionAvailable: boolean;
}

export interface ChatRequest {
  requestId: string;
  messages: Pick<ChatMessage, 'role' | 'content' | 'error' | 'provider'>[];
  /** per Sprache gestellt → kurze, vorlesbare Antwort */
  voice?: boolean;
  /** Stufe 2: von der Spracherkennung erkannte Sprache (whisper-Code, z. B. de/en/ru) → Antwort in derselben Sprache */
  spokenLang?: string;
  /** 0.61: aktive Rolle (z. B. „bewerbung“) */
  role?: string;
  /** 0.89.2: Nachricht kommt vom Handy (Handy-Seite/App) – Benutzer ist nicht am Laptop */
  phone?: boolean;
}

export type ChatEvent =
  | { requestId: string; type: 'chunk'; text: string }
  /** Welches Gehirn antwortet – mit Hinweis, falls automatisch gewechselt wurde */
  | { requestId: string; type: 'route'; provider: BrainId; model: string; notice?: string }
  | { requestId: string; type: 'done'; text: string; provider: BrainId; model: string }
  | { requestId: string; type: 'error'; message: string };

export interface Result<T> {
  ok: boolean;
  value?: T;
  error?: string;
}

/** Die Schnittstelle, die preload.ts im Fenster als window.jarvis bereitstellt. */
/** 0.88: Antwort aus den eigenen Büchern */
export interface BookAnswer {
  found: boolean;
  answer: string;
  spoken: string;
  /** „Fundstellen: „Titel“ S. 12, 30“ */
  line: string;
  sources: { n: number; bookId: string; title: string; page: number; snippet: string }[];
  where: 'offline' | 'online' | null;
}
export interface BookProgress {
  id: string;
  title: string;
  done: number;
  pages: number;
  status: import('./books').BookStatus;
  error?: string;
}


// ---------------------------------------------------------------------------
// 1.0.0 (Phase 5): API-Router, Handy-Steuerung, Video-Werkbank 2.0
// ---------------------------------------------------------------------------
export interface RouterProviderStatus {
  provider: string;
  displayName: string;
  requiresKey: boolean;
  hasKey: boolean;
  keyMarkedInvalid: boolean;
  usedToday: number;
  dailyLimit: number | null;
  remaining: number | null;
  exhausted: boolean;
  resetsAt: string;
}

export interface RouterChatResult {
  content: string;
  provider: string;
  displayName: string;
  model: string;
}

export type HarnessActionInput =
  | { kind: 'tap'; x: number; y: number }
  | { kind: 'type'; text: string }
  | { kind: 'swipe'; x1: number; y1: number; x2: number; y2: number; durationMs?: number }
  | { kind: 'openApp'; packageName: string; appName?: string }
  | { kind: 'call'; number: string }
  | { kind: 'screenshot' }
  | { kind: 'back' }
  | { kind: 'home' };

export interface HarnessStatus {
  adbFound: boolean;
  adbPath: string;
  status: 'verbunden' | 'unauthorized' | 'offline' | 'nicht-gefunden' | 'mehrere';
  message: string;
  hint: string;
  deviceId?: string;
  emergencyStopped: boolean;
}

export interface HarnessProposalView {
  id: string;
  description: string;
  confirmationLabel: string;
  status: string;
  reason?: string;
  resultMessage?: string;
  isCall: boolean;
}

export interface HarnessLogView {
  timestamp: string;
  summary: string;
  result: string;
  detail?: string;
}

export interface WbVideoInfo {
  name: string;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  size: number;
}

export interface WbPlanView {
  styleName: string;
  segmentCount: number;
  outputDurationSec: number;
  segments: { startSec: number; endSec: number; text?: string }[];
}

export interface WbRenderResult {
  outputName: string;
  size: number;
  seconds: number;
  verifyOk: boolean;
  verifyMessage: string;
}

// ---------- 1.1.0 (Phase 6): Agenten-Team, Live-Modi, Offline, RAG, OCR, Recherche, Übersetzer ----------
export interface TeamStepView {
  id: string;
  agentId: string;
  agentName: string;
  emoji: string;
  beschreibung: string;
  status: string;
  ergebnisText?: string;
  quellen: { label: string; ref?: string }[];
  fehler?: string;
}
export interface TeamTaskView {
  id: string;
  titel: string;
  ziel: string;
  status: string;
  schritte: TeamStepView[];
  ergebnis?: string;
  erstelltAm: string;
}
export interface TeamBoardView {
  cards: import('./agentTeam').AgentCard[];
  tasks: TeamTaskView[];
  log: { zeit: string; message: string }[];
}
export interface OfflineStatusView {
  ollamaReachable: boolean;
  ollamaMessage: string;
  models: { role: string; model: string; label: string; installed: boolean; sizeGb: number | null; ramMessage: string }[];
  installedModels: string[];
  whisper: { available: boolean; model: string | null; reason?: string };
  sttSource: string;
  sttMessage: string;
  memFreeGb: number;
  diskFreeGb: number;
}
export interface RagStatusView {
  ready: boolean;
  engine: string;
  message: string;
  chunks: number;
  sources: number;
  embeddingModel: string;
}
export interface RagAskResult {
  found: boolean;
  answer: string;
  sources: { fileName: string; page: number; label: string }[];
  via: string;
}
export interface OcrReadResult {
  status: string;
  text: string;
  confidence: number | null;
  language: string | null;
  stageUsed: string | null;
  medicationHits: string[];
  warnings: string[];
  message: string;
  attempts: { stage: string; outcome: string }[];
  winrtLanguages: string[];
  rapidOcrAvailable: boolean;
}
export interface ResearchReportView {
  ok: boolean;
  message: string;
  topic: string;
  claims: { text: string; sourceTitle: string; sourceUrl: string; sourceType: string; publishedAt: string | null }[];
  sources: { type: string; title: string; url: string; publishedAt: string | null }[];
  agentReach: string;
}
export interface TranslateResultView {
  status: string;
  original: string;
  translated: string;
  from: string;
  to: string;
  via: string | null;
  message: string;
  bergamotPackages: { id: string; label: string; sizeMb: number; installed: boolean }[];
}
export interface Video3StatusView {
  hyperframesReady: boolean;
  ffmpegFallback: boolean;
  message: string;
  missing: string[];
  templates: { id: string; label: string; description: string }[];
}
export interface Programmer2StatusView {
  opencodeAvailable: boolean;
  opencodeMessage: string;
  engineChoice: string;
  skills: string[];
  mcpServers: { id: string; label: string; purpose: string; limitNote: string | null }[];
  templates: { id: string; label: string; description: string }[];
  configPath: string;
}

export interface JarvisApi {
  getSettings(): Promise<Settings>;
  saveSettings(s: Partial<Settings>): Promise<Settings>;
  getKeyStatus(): Promise<KeyStatus[]>;
  setKey(provider: ProviderId, key: string): Promise<Result<KeyStatus>>;
  /** Schlüssel direkt aus der Zwischenablage speichern (kein Einfügen nötig); leert danach die Zwischenablage */
  setKeyFromClipboard(provider: ProviderId): Promise<Result<KeyStatus>>;
  /** Systemcheck: alle wichtigen Teile prüfen (ohne Geheimnisse) */
  systemCheck(): Promise<import('./syscheck').CheckItem[]>;
  /** Klick in der Oberfläche ins Protokoll schreiben (nur Ereignisname, nie Inhalte) */
  uiLog(event: string): void;
  /** Fehler der Oberfläche ins Protokoll */
  uiError(message: string): void;
  /** Sicherungen der Jarvis-Daten */
  backups(): Promise<{ name: string; files: number; bytes: number }[]>;
  backupNow(): Promise<Result<{ name: string; files: number; bytes: number }>>;
  backupRestore(name: string): Promise<Result<number>>;
  deleteKey(provider: ProviderId): Promise<Result<KeyStatus>>;
  testProvider(provider: ProviderId): Promise<Result<string>>;
  listModels(provider: ProviderId): Promise<Result<string[]>>;
  chat(req: ChatRequest): Promise<void>;
  abortChat(requestId: string): Promise<void>;
  onChatEvent(cb: (e: ChatEvent) => void): () => void;
  /** Stufe 1/2: Text + erkannte Sprache + Bewertung (Geräusch, unsicher, Hintergrundgespräch …) */
  /** lastLang: zuletzt gesprochene Sprache (z. B. „ru“) – Rückfall, wenn die automatische Erkennung eine fremde Sprache rät */
  transcribe(wav: ArrayBuffer, lang: string, opts?: { conversation?: boolean; lastLang?: string; autoLang?: boolean; answer?: boolean }): Promise<Result<SttResult>>;
  /** 0.85: zweite Erkennung (offline) für eine unsicher erkannte Aufnahme */
  speechSecond(id: string): Promise<Result<{ text: string; confidence: number } | null>>;
  /** 0.85: „Hey Jarvis“ einmessen – höchster Wert in ms Millisekunden (null = keine Messung) */
  wakeMeasure(ms: number): Promise<Result<number | null>>;
  /** 0.87: EZB-Referenzkurse (zwischengespeichert, höchstens alle 6 h neu) */
  smallRates(): Promise<Result<import('./smallTools').EcbRates>>;
  /** 0.87: Projekt-Interview → Word-Datei */
  interviewBuild(topic: string, answers: string[]): Promise<Result<{ file: string; title: string; parts: number; brand?: boolean }>>;
  /** 0.91: Live-Globus – Erdbeben der letzten 24 h (USGS), stärkste zuerst */
  liveQuakes(): Promise<Result<{ lat: number; lon: number; mag: number; place: string; time: number }[]>>;
  /** 0.88: Meine Bücher */
  booksList(): Promise<Result<import('./books').BookLibrary & { reading: string | null }>>;
  booksAdd(): Promise<Result<import('./books').BookMeta | null>>;
  booksResume(id: string): Promise<Result<import('./books').BookMeta>>;
  booksCancel(): Promise<Result<boolean>>;
  booksRemove(id: string): Promise<Result<boolean>>;
  booksOnline(on: boolean): Promise<Result<boolean>>;
  booksSearch(q: string): Promise<Result<import('./books').BookHit[]>>;
  booksAsk(q: string): Promise<Result<BookAnswer>>;
  booksPage(id: string, page: number): Promise<Result<string>>;
  onBooksProgress(cb: (p: BookProgress) => void): () => void;
  /** 0.57: Dolmetscher – Satz in die andere Sprache übersetzen */
  interpTranslate(text: string, a: string, b: string): Promise<Result<{ target: string; text: string }>>;
  loadHistory(): Promise<ChatMessage[]>;
  saveHistory(msgs: ChatMessage[]): Promise<void>;
  clearHistory(): Promise<void>;
  systemInfo(): Promise<SystemInfo>;
  /** Online/Offline-Zustand, Ollama-Status und aktives Gehirn */
  aiStatus(): Promise<AiStatus>;
  /** Installierte Ollama-Modelle */
  listOllamaModels(): Promise<Result<string[]>>;
  /** Offline-Gehirn testen */
  testOllama(): Promise<Result<string>>;
  /** Piper-Stimme: installiert? */
  piperStatus(): Promise<PiperStatusInfo>;
  /** Einen Satz mit Piper sprechen lassen → WAV-Daten */
  piperSynth(text: string, lang: string, lengthScale: number): Promise<Result<ArrayBuffer>>;
  /** 0.42: weitere echte Stimmen */
  piperCatalog(): Promise<{ id: string; bytes: number; installed: boolean }[]>;
  /** 0.43: Kontakte, Notizen, eigener Kalender */
  personalGet(): Promise<{ contacts: import('./personal').Contact[]; notes: import('./personal').Note[]; events: import('./personal').LocalEvent[] }>;
  contactSave(c: Partial<import('./personal').Contact>): Promise<Result<import('./personal').Contact>>;
  contactRemove(id: string): Promise<Result<void>>;
  contactCall(id: string): Promise<Result<void>>;
  contactMail(id: string, emergency: boolean): Promise<Result<void>>;
  noteAdd(text: string): Promise<Result<import('./personal').Note>>;
  noteRemove(id: string): Promise<Result<void>>;
  notesClear(): Promise<Result<void>>;
  eventRemove(id: string): Promise<Result<void>>;
  /** 0.46: Wunschliste */
  wishAdd(text: string): Promise<Result<void>>;
  /** 0.50: Speicher-Assistent */
  storageScan(): Promise<import('./storage').StorageReport>;
  storageShow(path: string): Promise<void>;
  storageSettings(which: 'apps' | 'cleanup'): Promise<void>;
  storageTrash(path: string): Promise<Result<{ freed: number; test?: boolean }>>;
  storageToCard(path: string, letter: string): Promise<Result<{ freed: number; test?: boolean; target?: string }>>;
  wishList(): Promise<string[]>;
  piperSample(id: string): Promise<Result<ArrayBuffer>>;
  piperDownload(id: string): Promise<Result<{ id: string; already: boolean; test?: boolean }>>;
  onPiperProgress(cb: (p: { id: string; pct: number }) => void): () => void;
  /** Wartende Piper-Sätze verwerfen (Stopp/Esc) */
  piperCancel(): Promise<void>;
  /** Jarvis-Fenster nach vorne holen (nach Klatschen) */
  summon(source?: 'wort' | 'klatschen'): Promise<void>;
  /** Ist das Fenster gerade sichtbar? */
  isVisible(): Promise<boolean>;
  /** Einstellungen wurden außerhalb des Fensters geändert (Infobereich-Menü) */
  onSettingsChanged(cb: (s: Settings) => void): () => void;
  /** Ist die „Hey Jarvis“-Erkennung installiert und aktiv? */
  wakeStatus(): Promise<{ available: boolean; running: boolean }>;
  /** 16-kHz-Audio an die lokale Erkennung (wird nicht gespeichert) */
  /** 0.37: Protokoll pro Äußerung (nur Messwerte und erkannter Text, kein Ton) */
  /** 0.38: Strg+Alt+M gedrückt (globales Tastenkürzel) */
  onMicToggle(cb: () => void): () => void;
  /** 0.38: Zeile ins lokale Notfall-Protokoll (nur Uhrzeit + Ereignis) */
  notfallLog(line: string): void;
  /** 0.38.3: laufenden Ein/Aus-Countdown abbrechen (true = abgebrochen) */
  powerAbort(why?: string): Promise<boolean>;
  onPowerCountdown(cb: (v: { action: string; title: string; until: number } | null) => void): () => void;
  sttLog(e: { device: string; durationMs: number; prerollMs: number; rms: number; peak: number; engine: string; text: string; result: string }): void;
  wakeAudio(pcm: ArrayBuffer): void;
  /** „Hey Jarvis“ wurde erkannt */
  onWake(cb: (score: number) => void): () => void;
  /** Wetter für den Wohnort (null = kein Wohnort festgelegt) */
  weather(force?: boolean): Promise<Result<WeatherReport | null>>;
  /** Orte für das Wetter suchen */
  weatherSearch(name: string): Promise<Result<WeatherPlace[]>>;
  /** Termine der nächsten 14 Tage (nur lesen) */
  calendar(force?: boolean): Promise<CalendarInfo>;
  /** Private iCal-Adresse speichern (verschlüsselt) und prüfen */
  setCalendarUrl(url: string): Promise<Result<CalendarInfo>>;
  /** Kalender trennen */
  removeCalendar(): Promise<void>;
  /** Google-Konto */
  googleStatus(): Promise<GoogleStatus>;
  googleSetClient(id: string, secret: string): Promise<Result<GoogleStatus>>;
  /** Öffnet den Browser zur Google-Anmeldung und wartet auf die Rückmeldung */
  googleConnect(): Promise<Result<GoogleStatus>>;
  googleDisconnect(): Promise<GoogleStatus>;
  /** Posteingang (letzte Tage) */
  mail(force?: boolean): Promise<MailInfo>;
  /** Vorgeschlagene Aktion ausführen – NUR nach Klick des Benutzers. mode: senden / entwurf / eintragen / speichern */
  /** F1a: via = wie bestätigt wurde (Klick auf die Karte oder gesprochenes „Ja“) – Senden nur per Klick */
  runAction(action: JarvisAction, mode: 'send' | 'draft' | 'add' | 'save' | 'local', via: 'klick' | 'stimme'): Promise<Result<string>>;
  /** F1a: laufende Aktionen abbrechen (Esc/„Stopp“) */
  skillsCancel(): Promise<void>;
  /** Erinnerungen und Fristen */
  reminders(): Promise<Reminder[]>;
  reminderDone(id: string): Promise<Reminder[]>;
  reminderRemove(id: string): Promise<Reminder[]>;
  /** Fällige Erinnerung (zum Vorlesen) */
  /** Teil B: Text als Word-Datei speichern und öffnen */
  textToDocx(text: string): Promise<Result<string>>;
  /** Teil B: Text in ein Programm einfügen (app = Name, hwnd = bestimmtes Fenster, beides leer = zuletzt benutztes Fenster) */
  textInsert(target: { app?: string | null; hwnd?: number | null }, text: string): Promise<Result<string>>;
  /** Teil B: markierten Text im zuletzt benutzten Fenster holen und von der KI bearbeiten lassen */
  textEditSelection(op: string, lang?: string): Promise<Result<{ vorher: string; nachher: string; title: string; hwnd: number }>>;
  /** Teil C: Handsteuerung ein/aus – liefert den neuen Zustand */
  handSet(on: boolean): Promise<boolean>;
  handState(): Promise<boolean>;
  onHandState(cb: (on: boolean, why?: string) => void): () => void;
  /** (nur Handfenster) Gesten → Mausaktionen */
  /** Handsteuerung per Geste aktiv (true) / pausiert (false) */
  onHandGesture(cb: (active: boolean) => void): () => void;
  /** Schritt b: Zoomen/Drehen mit zwei Händen für Globus und Kern */
  onHandView(cb: (v: { zoom?: number; rotate?: number }) => void): () => void;
  /** Profi-Umbau: bekannte Probleme selbst beheben */
  autoRepair(): Promise<{ ok: boolean; message: string }>;
  /** Teil 4: geschwärzten Fehlerbericht in die Zwischenablage kopieren */
  copyReport(): Promise<{ ok: boolean; message: string }>;
  /** 0.36: Präsentation (pptx) oder Ausarbeitung (docx) erstellen, in Dokumente\Jarvis speichern und öffnen */
  /** 0.38: erst Gliederung (zum Bestätigen), dann bauen */
  officeOutline(kind: 'pptx' | 'docx', topic: string, wishes?: import('./officeWishes').OfficeWishes): Promise<Result<import('./office').Outline>>;
  /** 0.52: Excel-Tabelle oder Flyer bauen und öffnen */
  /** 0.55: Gemini-Studio-Stimme → WAV */
  ttsGemini(text: string, voice: string, style?: string): Promise<Result<ArrayBuffer>>;
  /** 0.99: Edge-Online-Stimme → MP3 (voiceId = ShortName, z. B. de-DE-ConradNeural) */
  edgeSynth(text: string, voiceId: string): Promise<Result<ArrayBuffer>>;
  /** 0.99: Edge-Stimmen erreichbar? (kurzer Test) */
  edgeTest(): Promise<Result<string>>;
  /** 0.99: Wissensbasis (Examen) */
  knowledgeImport(): Promise<Result<import('./knowledge').KnowledgeSource[]>>;
  knowledgeList(): Promise<Result<import('./knowledge').KnowledgeSource[]>>;
  knowledgeRemove(name: string): Promise<Result<import('./knowledge').KnowledgeSource[]>>;
  knowledgeAsk(question: string): Promise<Result<string>>;
  knowledgeQuizStart(count?: number): Promise<Result<import('./knowledge').QuizQuestion[]>>;
  knowledgeQuizAnswer(questionId: string, answer: string): Promise<Result<import('./knowledge').QuizGrade>>;
  knowledgeCards(): Promise<Result<import('./knowledge').KnowledgeCard[]>>;
  /** 0.99: Diagnose & sichere Reparaturen */
  diagnoseRun(devices?: { mic: boolean; camera: boolean }): Promise<Result<import('./diagnose').DiagnoseReport>>;
  diagnoseRepair(actionId: string): Promise<Result<string>>;
  /** 0.99: Deutsche Bahn */
  bahnSearch(from: string, to: string, when: string): Promise<Result<string>>;
  bahnJourneys(from: string, to: string, when: string): Promise<Result<import('./bahn').BahnJourney[]>>;
  bahnWatch(journey: import('./bahn').BahnJourney): Promise<Result<string>>;
  bahnWatchLast(): Promise<Result<string>>;
  bahnUnwatch(): Promise<Result<string>>;
  bahnStatus(): Promise<Result<import('./bahn').BahnWatchStatus | null>>;
  /** 1.0.0 (Phase 5): API-Router – Verbrauch je Anbieter heute */
  routerStatus(): Promise<Result<RouterProviderStatus[]>>;
  /** 1.0.0 (Phase 5): eine Frage über den API-Router (Profil chat/planung/code/offline) */
  routerChat(profile: string, text: string): Promise<Result<RouterChatResult>>;
  /** 1.0.0 (Phase 5): Handy-Steuerung (ADB) */
  harnessStatus(): Promise<Result<HarnessStatus>>;
  harnessPropose(action: HarnessActionInput): Promise<Result<HarnessProposalView>>;
  harnessConfirm(id: string): Promise<Result<HarnessProposalView>>;
  harnessAbort(id: string): Promise<Result<HarnessProposalView>>;
  harnessStop(): Promise<Result<boolean>>;
  harnessResetStop(): Promise<Result<boolean>>;
  harnessLog(): Promise<Result<HarnessLogView[]>>;
  harnessOpenGuide(): Promise<Result<boolean>>;
  /** 1.0.0 (Phase 5): Video-Werkbank 2.0 (Plan → Freigabe → Render → Prüfung) */
  wbPick(): Promise<Result<WbVideoInfo | null>>;
  wbPlan(styleId: string, scenes: { text: string; startSec: number; endSec: number }[]): Promise<Result<WbPlanView>>;
  wbApprove(): Promise<Result<WbPlanView>>;
  wbRender(): Promise<Result<WbRenderResult>>;
  wbShow(): Promise<Result<boolean>>;
  onWbProgress(cb: (pct: number) => void): () => void;
  /** 1.1.0 (Phase 6): Agenten-Team */
  teamBoard(): Promise<Result<TeamBoardView>>;
  teamPlan(goal: string): Promise<Result<TeamBoardView>>;
  teamRun(): Promise<Result<TeamBoardView>>;
  teamApprove(taskId: string, stepId: string): Promise<Result<TeamBoardView>>;
  teamReject(taskId: string, stepId: string): Promise<Result<TeamBoardView>>;
  teamCancel(taskId: string): Promise<Result<TeamBoardView>>;
  onTeamProgress(cb: (b: TeamBoardView) => void): () => void;
  // 1.3.0 (Phase 8): Handy-Einrichtung, Video-Werkbank 5.0, Sicherheit, Fotos, Zuhause
  phoneProbe(): Promise<Result<import('./phoneSetup').PhoneSetupProbe>>;
  phoneTestClock(approved: boolean): Promise<Result<{ needsApproval: boolean; clockTestOk: boolean; message: string }>>;
  video5Plan(payload: Record<string, unknown>): Promise<Result<Record<string, unknown>>>;
  video5Render(payload: Record<string, unknown>): Promise<Result<{ outputName: string; size: number; seconds: number; verifyOk: boolean; verifyMessage: string }>>;
  securityProbe(openApprovals: number): Promise<Result<{ report: import('./securityPanel').SecurityReport; netstatRaw: string; updateRaw: string }>>;
  photosScan(folder: string): Promise<Result<import('./photoOrganizer').PhotoInfo[]>>;
  homeProbe(devices: import('./homePanel').HomeDevice[]): Promise<Result<{ devices: import('./homePanel').HomeDevice[]; notes: string[] }>>;
  /** 1.2.0 (Phase 7): „100% lokal“-Status, Echte-Funktionen-Proben, Video-Werkbank 4.0 */
  localStatus(): Promise<Result<import('./localStatus').LocalStatus>>;
  functionsProbes(): Promise<Result<import('./functionStatus').FunctionProbes>>;
  functionsTest(id: string): Promise<Result<string>>;
  video4Plan(instruction: string, scenes: { text: string }[]): Promise<Result<{ plan: import('./videoWorkbench4').CutPlan; beforeAfter: import('./videoWorkbench4').BeforeAfter }>>;
  video4Render(plan: import('./videoWorkbench4').CutPlan): Promise<Result<WbRenderResult & { srtName?: string }>>;
  /** 1.1.0 (Phase 6): Offline-Status (Ollama-Modelle, Whisper, STT-Quelle) */
  offlineStatus(): Promise<Result<OfflineStatusView>>;
  /** 1.1.0 (Phase 6): RAG-Wissensbasis */
  ragStatus(): Promise<Result<RagStatusView>>;
  ragRebuild(): Promise<Result<RagStatusView>>;
  ragAsk(question: string): Promise<Result<RagAskResult>>;
  ragQuiz(count?: number): Promise<Result<{ question: string; kind: string; options?: string[]; sourceLabel: string }[]>>;
  ragQuizCheck(index: number, answer: string): Promise<Result<{ correct: boolean; message: string }>>;
  ragCards(): Promise<Result<{ front: string; back: string; sourceLabel: string }[]>>;
  /** 1.1.0 (Phase 6): OCR „Text lesen“ (Bild nur im Speicher) */
  ocrRead(jpegBase64: string): Promise<Result<OcrReadResult>>;
  /** 1.1.0 (Phase 6): Recherche mit Quellen (Versand gesperrt) */
  researchRun(query: string, onlyLast30Days?: boolean): Promise<Result<ResearchReportView>>;
  /** 1.1.0 (Phase 6): Übersetzer (Bergamot-Status + LLM-Weg, Prüfkarte) */
  translateText(text: string, to: string, from?: string): Promise<Result<TranslateResultView>>;
  /** 1.1.0 (Phase 6): Video-Werkbank 3.0 */
  video3Status(): Promise<Result<Video3StatusView>>;
  video3Render(templateId: string, scenes: { text: string; seconds: number }[]): Promise<Result<WbRenderResult>>;
  /** 1.1.0 (Phase 6): Programmierer 2.0 */
  programmer2Status(): Promise<Result<Programmer2StatusView>>;
  programmer2Setup(): Promise<Result<Programmer2StatusView>>;
  programmer2WebsiteCheck(url: string): Promise<Result<{ ok: boolean; message: string; screenshotPath: string }>>;
  onBahnAlert(cb: (text: string) => void): () => void;
  /** 0.99: Geräte finden */
  devicesList(): Promise<Result<import('./devices').DeviceInfo[]>>;
  devicesFind(device: 'handy' | 'laptop'): Promise<Result<string>>;
  devicesRing(device: 'handy' | 'laptop'): Promise<Result<string>>;
  /** 0.99: Das Handy lässt den Laptop klingeln */
  onDevicesRingLaptop(cb: (info: { at: number }) => void): () => void;
  /** 0.99: Kontakte-Import + Mail-Konten-Slots */
  contactsImport(): Promise<Result<import('./contacts').ImportedContact[]>>;
  contactsAdd(c: import('./contacts').ImportedContact): Promise<Result<import('./contacts').ImportedContact[]>>;
  mailAccountsList(): Promise<Result<import('./mailAccounts').MailAccountSlot[]>>;
  mailAccountsAdd(label: string): Promise<Result<import('./mailAccounts').MailAccountSlot[]>>;
  mailAccountsRemove(id: string): Promise<Result<import('./mailAccounts').MailAccountSlot[]>>;
  mailAccountsSetActive(id: string): Promise<Result<import('./mailAccounts').MailAccountSlot[]>>;
  /** 0.56: Handy-Brücke */
  phoneStatus(): Promise<import('../main/phoneBridge').PhoneBridgeStatus>;
  phoneSet(on: boolean): Promise<import('../main/phoneBridge').PhoneBridgeStatus>;
  phoneNewCode(): Promise<import('../main/phoneBridge').PhoneBridgeStatus>;
  phoneRemove(id: string): Promise<import('../main/phoneBridge').PhoneBridgeStatus>;
  phoneReply(id: string, text: string): void;
  onPhoneMessage(cb: (m: { id: string; text: string; device: string }) => void): () => void;
  onPhoneStatus(cb: (s: import('../main/phoneBridge').PhoneBridgeStatus) => void): () => void;
  /** 0.53: Lernen PFK */
  learnGet(): Promise<Result<import('./learn').LearnStats>>;
  learnSave(s: import('./learn').LearnStats): Promise<Result<boolean>>;
  learnMake(kind: 'quiz' | 'exam' | 'cards' | 'case' | 'plan', topic: string): Promise<Result<{ topic: string; source?: string; quiz?: import('./learn').QuizItem[]; cards?: import('./learn').FlashCard[]; fall?: import('./learn').CaseStudy }>>;
  learnGrade(kind: 'case' | 'plan', story: string, questions: string[], answers: string[]): Promise<Result<import('./learn').Feedback>>;
  officeMake(kind: 'xlsx' | 'flyer', topic: string): Promise<Result<{ file: string; title: string; rows?: number; cols?: number; image?: string; brand?: boolean; review?: string }>>;
  officeBuild(kind: 'pptx' | 'docx', outline: import('./office').Outline): Promise<Result<{ file: string; title: string; parts: number; brand?: boolean }>>;
  officeCreate(kind: 'pptx' | 'docx', topic: string): Promise<Result<{ file: string; title: string; parts: number }>>;
  /** Ansicht 1: Jarvis-Desktop */
  desktopStats(): Promise<{ cpu: number; ramUsed: number; ramTotal: number; diskFree: number; diskTotal: number; swapUsed: number; swapTotal: number; disks: { letter: string; free: number; total: number }[]; netDown: number; netUp: number; binCount: number; binBytes: number }>;
  desktopOpenFolder(f: string): Promise<{ ok: boolean; message: string }>;
  desktopOpenWeb(url: string): Promise<{ ok: boolean; message: string }>;
  /** 0.66: GitHub-Seiten der Bibliothek und WhatsApp-Links öffnen */
  safeOpen(url: string): Promise<{ ok: boolean; message: string }>;
  /** 0.97: Live-HUD-Radial-Menü (Computer/Netzwerk öffnen) */
  hudOpen(what: 'computer' | 'network'): Promise<{ ok: boolean; message: string }>;
  /** 0.39: Google Maps / bahn.de öffnen (nur diese Adressen) */
  travelOpen(url: string): Promise<{ ok: boolean; message: string }>;
  /** 0.40: Ort für die Karte suchen (Nominatim, höchstens 1/s) */
  travelGeocode(query: string): Promise<{ lat: number; lon: number; name: string } | null>;
  /** 0.40: eigener Standort (Windows-Standortdienst) */
  travelWhereAmI(): Promise<{ lat: number; lon: number; accuracy: number } | null>;
  desktopOpenApp(name: string): Promise<{ ok: boolean; message: string }>;
  desktopMedia(key: 'play' | 'next' | 'prev' | 'volup' | 'voldown' | 'mute'): Promise<boolean>;
  desktopGuarded(action: string): Promise<{ ok: boolean; message: string }>;
  /** 0.95: erweiterter PC-Zugriff – alles nur nach Freigabe-Karte in der Oberfläche */
  pcOpenSettings(pageId: string): Promise<Result<string>>;
  pcSetTheme(dark: boolean): Promise<Result<string>>;
  pcSetVolume(pct: number): Promise<Result<string>>;
  pcSetBrightness(pct: number): Promise<Result<string>>;
  pcWingetSearch(query: string): Promise<Result<import('./pcExtra').WingetPackage[]>>;
  pcWingetInstall(id: string): Promise<Result<string>>;
  pcCreate(what: 'folder' | 'file', name: string, place: string, content?: string): Promise<Result<string>>;
  pcCleanupScan(): Promise<Result<{ candidates: import('./pcExtra').CleanupCandidate[]; freeBefore: number }>>;
  pcCleanupDelete(id: string): Promise<Result<{ freed: number; freeAfter: number }>>;
  setFullScreen(on: boolean): Promise<boolean>;
  /** Schritt a: Mini-Chatfenster, Anheften, Tastenkürzel */
  windowMode(): Promise<WindowModeState>;
  setMini(on: boolean): Promise<WindowModeState>;
  setPinned(on: boolean): Promise<WindowModeState>;
  /** 0.38.1: Kürzel „Sprechen ohne Hey Jarvis“ setzen */
  setTalkShortcut(text: string): Promise<{ ok: boolean; accel: string; label: string; message: string }>;
  setShortcut(text: string): Promise<{ ok: boolean; accel: string; label: string; message: string }>;
  onWindowMode(cb: (s: WindowModeState) => void): () => void;
  handActions(actions: unknown[]): void;
  /** 0.94: Steuer-Modus ausdrücklich starten/stoppen (Maus wirkt nur dann; Not-Aus per ✋/Esc/eigener Maus) */
  handArm(on: boolean): Promise<boolean>;
  handArmedGet(): Promise<boolean>;
  onHandArmed(cb: (armed: boolean, reason?: string) => void): () => void;
  /** 0.86: Kern-Modus der Handsteuerung (Hand steuert den Kern statt der Maus) */
  handCoreMode(on: boolean): Promise<boolean>;
  handCoreModeGet(): Promise<boolean>;
  onHandCoreMode(cb: (on: boolean) => void): () => void;
  /** (nur Handfenster) Gesten-Modell als Bytes */
  handModel(): Promise<ArrayBuffer>;
  onHandNotice(cb: (msg: string) => void): () => void;
  /** Selbsttest hat Probleme gefunden (Start/Aufwachen) */
  onSelfTest(cb: (problems: string[]) => void): () => void;
  onReminder(cb: (r: Reminder, early: boolean) => void): () => void;
  /** Brief/PDF/Foto auswählen und als Text lesen (PDF/Foto über Gemini) */
  openLetter(): Promise<Result<LetterFile | null>>;
  /** Offline-Spracherkennung (whisper.cpp) installiert? */
  sttStatus(): Promise<{ available: boolean; model: string | null; reason?: string }>;
  /** Windows-Datenschutz: Darf Jarvis Mikrofon und Kamera benutzen? ('granted' | 'denied' | 'restricted' | 'unknown' | 'not-determined') */
  mediaAccess(): Promise<{ microphone: string; camera: string }>;
  /** Öffnet die passende Windows-Datenschutz-Einstellung */
  openPrivacySettings(kind: 'microphone' | 'camera' | 'sound'): Promise<void>;
  /** Foto (JPEG, Base64) + Frage → Antwort von Gemini */
  cameraAsk(jpegBase64: string, question: string): Promise<Result<string>>;
  /** 0.59: Bildschirm-Hilfe – ein Bildschirmfoto auf Befehl auswerten */
  screenAsk(question: string): Promise<Result<string>>;
  /** 0.95: Notfall – Anruf über Windows/Handy öffnen (tel:); Nummer wird im Hauptprozess geprüft. Nur nach Knopf-Klick. */
  emergencyDial(number: string): Promise<Result<string>>;
  /** 0.60: Webseite lesen und zusammenfassen; Suche im Browser */
  webSummary(url: string | null, question: string): Promise<Result<{ title: string; host: string; url: string; summary: string }>>;
  webSearch(query: string): Promise<Result<string>>;
  /** 0.64: Web-Hilfe */
  webAgentOpen(url: string): Promise<Result<{ url: string; title: string; elements: number }>>;
  webAgentSuggest(task: string, userName: string): Promise<Result<{ action: string; explain: string; target: string; text: string; risk: 'ok' | 'confirm' | 'forbidden'; why: string }>>;
  webAgentRun(sure: boolean): Promise<Result<{ ok: boolean }>>;
  webAgentClose(): Promise<void>;
  webAgentPeek(selector: string): Promise<string | null>;
  /** 0.63: Übertragen auf Speicherkarte/USB */
  transferDrives(): Promise<Result<import('./transfer').DriveInfo[]>>;
  transferScan(source: import('./transfer').TransferSource | 'custom'): Promise<Result<{ id: string; folder: string; label: string; files: number; bytes: number; truncated: boolean } | null>>;
  transferStart(scanId: string, drive: string): Promise<Result<{ jobId: string; copied: number; skipped: number; failed: string[]; failedCount: number; bytes: number; dest: string; verified: number; freeable: number; cancelled: boolean }>>;
  transferCancel(): Promise<void>;
  transferTrash(jobId: string): Promise<Result<{ trashed: number; freed: number }>>;
  onTransferProgress(cb: (p: { done: number; total: number; bytes: number }) => void): () => void;
  /** 0.68: YouTube – eigener Kanal und Hochladen (nur nach Klick + Bestätigung) */
  youtubeStatus(): Promise<{ connected: boolean; youtube: boolean | null }>;
  youtubeOverview(): Promise<Result<{ channel: import('./youtube').YtChannel | null; videos: import('./youtube').YtVideo[] }>>;
  youtubePick(): Promise<Result<{ id: string; name: string; size: number; title: string } | null>>;
  youtubeUpload(id: string, meta: import('./youtube').YtUpload, sure: boolean): Promise<Result<{ id: string; privacy: string; test: boolean }>>;
  youtubeCancel(): Promise<void>;
  youtubeStudio(videoId: string): Promise<boolean>;
  onYoutubeProgress(cb: (pct: number) => void): () => void;
  /** 0.78: Wenn-Dann-Regeln */
  rulesList(): Promise<import('./rules').Rule[]>;
  rulesAdd(rule: Omit<import('./rules').Rule, 'id' | 'createdAt'>): Promise<Result<import('./rules').Rule>>;
  rulesToggle(id: string, on: boolean): Promise<import('./rules').Rule[]>;
  rulesDelete(id: string): Promise<import('./rules').Rule[]>;
  rulesRan(id: string, day: string): Promise<void>;
  firstAidList(): Promise<Record<string, import('./firstAid').FirstAidApproval>>;
  firstAidApprove(id: string, by: string): Promise<Record<string, import('./firstAid').FirstAidApproval>>;
  firstAidRevoke(id: string): Promise<Record<string, import('./firstAid').FirstAidApproval>>;
  recSource(): Promise<Result<string>>;
  recBegin(): Promise<Result<boolean>>;
  recChunk(data: ArrayBuffer): Promise<boolean>;
  recEnd(): Promise<Result<{ file: string; seconds: number; mp4: boolean }>>;
  driveStatus(): Promise<{ connected: boolean; drive: boolean }>;
  drivePrepareBackup(): Promise<Result<{ id: string; name: string; kb: number; parts: string[] }>>;
  drivePrepareFile(): Promise<Result<{ id: string; name: string; kb: number; parts: string[] } | null>>;
  driveUpload(id: string): Promise<Result<{ name: string; folder: string }>>;
  driveCancel(): Promise<boolean>;
  planMake(goal: string): Promise<Result<import('./taskPlan').PlanStep[]>>;
  locList(): Promise<import('./locHistory').LocEntry[]>;
  locAdd(e: { lat: number; lon: number; acc: number; label?: string }, auto: boolean): Promise<Result<number>>;
  locForget(): Promise<boolean>;
  techStatus(): Promise<string[]>;
  /** 0.84: Sicherheits-Check (nur lesen), Betrugs-Check, Prüfungs-Lernplan */
  securityCheck(): Promise<Result<{ items: import('./securityCheck').SecItem[]; level: 'ok' | 'warn' | 'bad'; spoken: string }>>;
  securityOpen(which: 'defender' | 'update'): Promise<boolean>;
  scamCheck(
    text: string,
    useAi: boolean
  ): Promise<Result<import('./scamCheck').ScamResult & { ai: { level: import('./scamCheck').ScamLevel; reason: string; tip: string; where: 'offline' | 'online' } | null }>>;
  scamClipboard(): Promise<string>;
  studyGet(): Promise<Result<{ plan: import('./studyPlan').StudyPlan | null; moved: number }>>;
  studyCreate(draft: { title: string; exam: string; topics: string[]; time: string }, remind: boolean): Promise<Result<import('./studyPlan').StudyPlan>>;
  studyDone(day?: string): Promise<Result<import('./studyPlan').StudyPlan>>;
  studyRemind(on: boolean): Promise<Result<import('./studyPlan').StudyPlan>>;
  studyDelete(): Promise<Result<boolean>>;
  /** 0.83: Business-Design – Logo als data:-Adresse ('' = keins), wählen, entfernen, an/aus */
  brandLogo(): Promise<string>;
  brandPickLogo(): Promise<Result<{ brand: import('./brand').Brand; dataUrl: string; width: number; height: number } | null>>;
  brandRemoveLogo(): Promise<Result<import('./brand').Brand>>;
  brandSet(on: boolean): Promise<Result<import('./brand').Brand>>;
  techLookup(pkg: string, term: string, explain: boolean): Promise<Result<{ pkg: string; title: string; text: string; german: string; suggestions: string[] } | null>>;
  uiScan(app: string): Promise<{ ok: boolean; error?: string; label?: string; value?: { title: string; items: import('./uiControl').UiItem[] } }>;
  uiFind(app: string, target: string): Promise<{ ok: boolean; error?: string; label?: string; value?: { title: string; match: (import('./uiControl').UiItem & { blocked: string | null; alternatives: number }) | null } }>;
  uiClick(app: string, id: string, name: string): Promise<{ ok: boolean; error?: string; value?: string }>;
  updateCheck(): Promise<{ current: string; newest: { version: string; mb: number } | null }>;
  updateInstall(version: string): Promise<{ ok: boolean; error?: string }>;
  /** 0.76: Postfach-Analyse + Abos (nur lesen; null = kein Google-Konto) */
  mailboxAnalyze(): Promise<Result<{ rows: import('./mailbox').SenderRow[]; mails: number; days: number } | null>>;
  // 0.93: Outlook, Datei-/Web-Aktionen, Gebärdensprache, Auto-Gedächtnis
  outlookStatus(): Promise<Result<{ connected: boolean; email?: string; clientSet: boolean }>>;
  outlookSetClient(id: string): Promise<Result<{ connected: boolean; email?: string; clientSet: boolean }>>;
  outlookConnect(): Promise<Result<{ connected: boolean; email?: string; clientSet: boolean }>>;
  outlookDisconnect(): Promise<Result<{ connected: boolean; email?: string; clientSet: boolean }>>;
  outlookSearch(q: string): Promise<Result<import('./mailSend').OutlookMail[]>>;
  outlookSend(draft: import('./mailSend').MailDraftInput): Promise<Result<string>>;
  filesFind(q: string): Promise<Result<{ name: string; path: string; folder: string; size: number; modified: number }[]>>;
  filesOpen(p: string): Promise<Result<string>>;
  filesFolder(folder: string): Promise<Result<string>>;
  filesStatus(): Promise<Result<string>>;
  webOpenUrl(u: string): Promise<Result<string>>;
  signOpen(u: string): Promise<Result<string>>;
  autoMemList(): Promise<Result<{ facts: import('./autoMemory').AutoFact[]; episodes: number }>>;
  autoMemDelete(id: string): Promise<Result<boolean>>;
  autoMemRecall(q: string): Promise<Result<string>>;
  mailboxOpenUnsub(url: string): Promise<boolean>;
  onMailboxProgress(cb: (p: { done: number; total: number }) => void): () => void;
  /** 0.73: gemerkte Online-Fragen (ohne Internet gestellt) */
  queueDone(ids: string[]): Promise<void>;
  queueClear(): Promise<number>;
  queueList(): Promise<import('./onlineQueue').QueueItem[]>;
  onQueueDue(cb: (items: import('./onlineQueue').QueueItem[]) => void): () => void;
  /** nur Testmodus: „kein Internet“ nachstellen */
  smokeOffline(on: boolean): Promise<void>;
  /** 0.72: Offline-Lexikon (Kiwix-Pakete, ohne Internet) */
  wikiStatus(): Promise<{ available: boolean; packages: string[] }>;
  wikiLookup(term: string): Promise<Result<import('./offlineWiki').WikiHit | null>>;
  /** 0.67: Videos bearbeiten (ffmpeg, Original bleibt) */
  videoStatus(): Promise<{ available: boolean }>;
  videoPick(): Promise<Result<{ id: string; name: string; duration: number; size: number; hasAudio: boolean } | null>>;
  videoRun(id: string, op: import('./videoEdit').VideoOp, range: import('./videoEdit').TrimRange | null): Promise<Result<{ output: string; name: string; size: number; seconds: number }>>;
  videoCancel(): Promise<void>;
  videoShow(file: string): Promise<boolean>;
  onVideoProgress(cb: (pct: number) => void): () => void;
  /** 0.96: Video-Werkbank (Reels mit FFmpeg) */
  reelStatus(): Promise<{ ffmpeg: boolean; ffprobe: boolean; font: string; outDir: string }>;
  reelPick(kind: 'clip' | 'music'): Promise<Result<{ id: string; name: string; duration: number; size: number; hasAudio: boolean; file?: string } | null>>;
  reelFind(hint: string): Promise<Result<{ id: string; name: string; duration: number; size: number; hasAudio: boolean } | null>>;
  reelRun(opts: { template: import('./videoReel').ReelTemplate; clip1: string; clip2?: string; signText?: string; musicFile?: string | null; musicPercent?: number; settings: import('./videoReel').ReelSettings }): Promise<Result<{ output: string; name: string; size: number; seconds: number; width: number; height: number; duration: number; hasAudio: boolean }>>;
  reelOpenFolder(file: string): Promise<boolean>;
  reelOpenVideo(file: string): Promise<boolean>;
  onReelProgress(cb: (p: { pct: number; phase: string }) => void): () => void;
  /** 0.96: FlaUI-UIA-Helfer („Klicke auf …“) */
  uiaStatus(): Promise<{ available: boolean }>;
  uiaFind(name: string): Promise<Result<{ ok: boolean; text?: string; found?: string; window?: string; card?: string }>>;
  uiaClick(): Promise<Result<{ text: string; status: string }>>;
  uiaCancel(): Promise<void>;
  /** 0.96: Web-Modul (Playwright + Edge) */
  webmodStatus(): Promise<Result<{ available: boolean; engine: string }>>;
  webmodRead(url: string): Promise<Result<{ title: string; summary: string; source: string; text: string }>>;
  webmodResearch(topic: string): Promise<Result<{ text: string; sources: string[] }>>;
  webmodFormPrepare(form: { url: string; fields: Record<string, string> }): Promise<Result<{ card: string }>>;
  webmodFormFill(): Promise<Result<{ text: string }>>;
  webmodFormCancel(): Promise<void>;
  /** 0.97: Programmierer (OpenHands lokal in Docker) */
  progStatus(): Promise<Result<import('./programmer').ProgrammerStatus>>;
  progPickWorkspace(): Promise<Result<import('./programmer').ProgrammerStatus | null>>;
  progProjects(): Promise<Result<import('./programmer').ProjectInfo[]>>;
  progPrepare(templateId: string, project: string, task: string): Promise<Result<import('./programmer').Approval>>;
  progRun(approval: import('./programmer').Approval): Promise<Result<import('./programmer').RunResult>>;
  progCancel(): Promise<Result<boolean>>;
  progStopContainer(): Promise<Result<import('./programmer').ProgrammerStatus>>;
  progPreview(project: string): Promise<Result<{ url: string }>>;
  progOpenFolder(project: string): Promise<Result<boolean>>;
  onProgEvent(cb: (p: { line: string }) => void): () => void;
  /** 0.62: QR-Code und PDF-Werkzeuge */
  docQr(text: string): Promise<Result<{ file: string; dataUrl: string }>>;
  docPdf(kind: 'merge' | 'images'): Promise<Result<{ file: string; pages: number; count: number } | null>>;
  /** Aufgaben- und Einkaufsliste (lokal) */
  lists(): Promise<import('./lists').ListItem[]>;
  listAdd(list: import('./lists').ListName, text: string): Promise<import('./lists').ListItem[]>;
  listToggle(id: string, done: boolean): Promise<import('./lists').ListItem[]>;
  listRemove(id: string): Promise<import('./lists').ListItem[]>;
  listClearDone(list: import('./lists').ListName): Promise<import('./lists').ListItem[]>;
  /** Schlagzeilen von tagesschau.de */
  news(force?: boolean): Promise<{ items: { title: string; link: string; summary: string; date: number }[]; fetchedAt: number; stale: boolean; error?: string }>;
  /** Meldung im Browser öffnen (nur tagesschau.de) */
  openNews(link: string): Promise<void>;
  /** Suchergebnisse (Dokumente per Sprache) – kommen nach einer Suche */
  onDocResults(cb: (r: { query: string; hits: import('./docsearch').DocHit[] }) => void): () => void;
  docOpen(id: string): Promise<Result<void>>;
  docReveal(id: string): Promise<void>;
  /** Gefundenes Dokument für die Briefe-Hilfe lesen */
  docExplain(id: string): Promise<Result<LetterFile>>;
  /** Pakete (lokale Liste) */
  parcels(): Promise<import('./parcels').Parcel[]>;
  /** Sendungsnummer eintippen (Paketdienst wird erkannt) */
  parcelAdd(text: string, label?: string): Promise<Result<import('./parcels').Parcel[]>>;
  /** Verfolgungsseite des Paketdienstes im Browser öffnen */
  parcelOpen(id: string): Promise<void>;
  parcelDone(id: string): Promise<import('./parcels').Parcel[]>;
  parcelRemove(id: string): Promise<import('./parcels').Parcel[]>;
  /** Fristen aus E-Mails (lokal erkannt, noch nicht bestätigt) */
  deadlines(): Promise<DeadlineSuggestion[]>;
  /** Vorschlag als Frist speichern (Kündigung: zusätzlich Erinnerung 14 Tage vorher) */
  deadlineSave(id: string): Promise<Result<string>>;
  deadlineIgnore(id: string): Promise<DeadlineSuggestion[]>;
  /** Jetzt die Mails durchsuchen */
  deadlineScan(): Promise<Result<{ found: number; pending: DeadlineSuggestion[] }>>;
  onDeadlinesFound(cb: (count: number) => void): () => void;
  /** Sofort-Antwort ohne KI (Listen-Befehle, Wort des Tages). null = normal an die KI */
  quickAnswer(text: string): Promise<string | null>;
}
