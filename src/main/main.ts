// HABIBI JARVIS – Hauptprozess.
// Hier laufen alle sicherheitskritischen Dinge: API-Schlüssel, Netzwerkanfragen, Dateizugriffe.
// Die Oberfläche (renderer) hat KEINEN direkten Zugriff auf Node.js oder Schlüssel.
import { normalizeShortcut, shortcutConflict, shortcutLabel } from '../shared/shortcut';
import { buildReport, restoreDamagedSettings, tailLines, writeReport } from './selfRepair';
import { app, BrowserWindow, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeImage, net, Notification, powerMonitor, protocol, safeStorage, screen, session, shell, systemPreferences, Tray } from 'electron';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { SecretStore, electronCipher } from './secrets';
import { AppStore, buildContext } from './store';
import { createRegistry, offlineSystemPrompt, offlineTurnNote, spokenLangLine, BUTLER_STYLE, systemPrompt, TALK_STYLES } from './providers';
import { PHONE_NOTE, photoClaimGuard } from '../shared/phoneLearn';
import { dropNoiseTurns } from '../shared/sttcheck';
import { applyEdgeDefault, applyKerstinDefault, migrateVoicePrefs } from '../shared/voices';
import { ProviderError } from './providers/errors';
import { createOllama } from './providers/ollama';
import { createConnectivity } from './connectivity';
import { decideRoute, fitToContext, groqRetryMs, isAuthError, nextBrain, offlineTooSlow } from './router';
import { createLogger, createReloadGuard } from './logger';
import { isDailyQuotaError, QuotaMemory } from './quota';
import { BackupService } from './backup';
import { ListStore, listsForPrompt } from './lists';
import { DocSearch } from './docsearch';
import { docsSpoken, parseDocSearch } from '../shared/docsearch';
import { ParcelStore, parcelsForPrompt } from './parcels';
import { findTrackingNumbers, isParcelQuestion, PARCEL_QUERY, parseParcelCommand, trackingUrl, type Parcel } from '../shared/parcels';
import { DEADLINE_QUERY, DeadlineScanner, findingText, isDeadlineScanRequest, KIND_LABEL } from './deadlines';
import { isWordQuestion, wordForPrompt, wordOfDay, wordSpoken } from '../shared/words';
import { historyForPrompt, historySpoken, isHistoryQuestion, isNewsQuestion, NewsService, newsForPrompt, newsSpoken } from './news';
import { isListQuestion, parseListCommand, type ListName } from '../shared/lists';
import { extractPlace, isWeatherQuestion, WeatherService, weatherForPrompt } from './weather';
import { CalendarService, calendarForPrompt, isCalendarQuestion, validIcsUrl } from './calendar';
import {
  actionInstructions,
  authUrl,
  GmailClient,
  GoogleAuth,
  GoogleCalendarClient,
  isMailQuestion,
  mailForPrompt,
  pkce,
  validClient,
  waitForCode,
  type GoogleClient,
  type GoogleToken
} from './google';
import { validateAction } from '../shared/actions';
import { runSystemCheck } from './syscheckRunner';
import { createWrap, errMsg, type MainCtx } from './engines/context';
import { createRecovery } from './engines/recovery';
import { createAiEngine, keepAliveFor, registerAiIpc } from './engines/ai';
import { selfTestProblems } from '../shared/selftest';
import { registerSettingsIpc } from './engines/settings';
import { createVoice, registerVoiceIpc } from './engines/voice';
import { PerfMeter, secs } from './perf';
import { AppLauncher } from './apps';
import { ConvoMemory } from './convoMemory';
import { olderForSummary } from '../shared/convoSummary';
import { DEFAULT_WEB_LINKS } from '../shared/desktopConfig';
import { ActionLog, SkillRegistry, type SkillOutcome } from './skills';
import type { ParamSpec } from '../shared/skills';
import type { JarvisAction } from '../shared/types';
import { WinHelper } from './winhelper';
import { createTextEngine, registerTextIpc } from './engines/text';
import { registerLearnIpc } from './engines/learn';
import { registerInterpreterIpc } from './engines/interpreter';
import { registerTransferIpc } from './engines/transferIpc';
import { registerVideoIpc } from './engines/videoIpc';
import { createWiki, registerWikiIpc } from './engines/wikiIpc';
import { OnlineQueue } from './onlineQueue';
import { registerMailboxIpc } from './engines/mailboxIpc';
import { registerOutlookIpc } from './engines/outlookIpc';
import { registerFileIpc } from './engines/fileIpc';
import { registerPcExtraIpc } from './engines/pcExtraIpc';
import { decideGpuAction, readGpuFlag } from '../shared/gpuFallback';
import { AutoMemoryStore, autoMemoryFile, registerAutoMemoryIpc } from './engines/autoMemoryIpc';
import { actionClaimGuard } from '../shared/actionGuard';
import { registerRulesIpc } from './engines/rulesIpc';
import { registerFirstAidIpc } from './engines/firstAidIpc';
import { registerUiIpc } from './engines/uiAutomation';
import { registerUpdateIpc } from './engines/updateIpc';
import { registerScreenRecIpc, screenCaptureArmed } from './engines/screenRecIpc';
import { registerDriveIpc } from './engines/driveIpc';
import { registerLocIpc } from './engines/locIpc';
import { registerTechIpc } from './engines/techIpc';
import { loadBrandKit, registerBrandIpc } from './engines/brandIpc';
import { registerSecurityIpc } from './engines/securityIpc';
import { APPS as UI_APPS } from '../shared/uiControl';
import type { Vocab } from '../shared/sttVocab';
import { registerStudyIpc } from './engines/studyIpc';
import { registerSmallIpc } from './engines/smallIpc';
import { registerBooksIpc } from './engines/booksIpc';
import { cleanSignature } from '../shared/mailFormat';
import { parsePlanSteps, PLAN_SYSTEM } from '../shared/taskPlan';
import { QUEUED_NOTE, QUEUED_REPLY, type QueueKind } from '../shared/onlineQueue';
import { definitionTerm, wikiForPrompt } from '../shared/offlineWiki';
import { registerYouTubeIpc } from './engines/youtubeIpc';
import { registerWebAgentIpc } from './engines/webAgent';
// 0.99 (Phase 4): Edge-Stimmen, Wissensbasis, Diagnose, Bahn, Geräte, Kontakte/Konten
import { registerEdgeTtsIpc } from './edgeTts';
import { registerKnowledgeIpc } from './engines/knowledgeIpc';
import { registerDiagnoseIpc } from './engines/diagnoseIpc';
import { registerBahnIpc } from './engines/bahnIpc';
import { registerPhase5Ipc, routerChain, routerQuotaExhausted, routerRecord } from './engines/phase5Ipc';
import { registerPhase6Ipc } from './engines/phase6Ipc';
import { registerPhase7Ipc } from './engines/phase7Ipc';
import { registerPhase8PhoneIpc } from './engines/phase8PhoneIpc';
import { registerPhase8VideoIpc } from './engines/phase8VideoIpc';
import { registerPhase8SystemIpc } from './engines/phase8SystemIpc';
import { registerDevicesIpc } from './engines/devicesIpc';
import { registerContactsIpc } from './engines/contactsIpc';
import { MailAccountsStore } from './mailAccounts';
import { registerReelIpc } from './engines/reelIpc';
import { registerUiaHelperIpc } from './engines/uiaHelper';
import { registerWebModuleIpc } from './engines/webModuleIpc';
import { registerProgrammerIpc } from './engines/programmerIpc';
import { memoryForPrompt } from '../shared/memory';
import { ROLES, roleInstruction } from '../shared/roles';
import { cursorInImage, drawMarker, screenSeeDecision, screenSystemPrompt } from '../shared/screenHelp';
import { findUrl, searchUrl, summaryPrompt } from '../shared/webRead';
import { fetchPage } from './webRead';
import { imagesToPdf, makeQr, mergePdfs } from './docTools';
import { checkQrText } from '../shared/docTools';
import { PhoneBridge } from './phoneBridge';
import { simChat, simPair } from './phoneCrypto';
import { createHandEngine } from './engines/hand';
import { createWindowModes } from './engines/windowModes';
import { createDesktopEngine } from './engines/desktop';
import { createStorageEngine } from './engines/storage';
import { isWriteRequest, writeInstructions } from '../shared/textactions';
import { honestyGuard } from '../shared/reminderParse';
import { mailActionGuard } from '../shared/mailbox';
import { actionRepeat } from '../shared/repeat';
import { doneTodayForPrompt, isReminderQuestion, parseLocal, ReminderStore, remindersForPrompt, repeatText, whenText } from './reminders';
import { TRAVEL_INFO } from '../shared/travel';
import { osmUserAgent } from '../shared/geo';
import { PersonalStore } from './personal';
import { WISH_FILE_HEADER, wishLine } from '../shared/wishes';
import type { CalEvent } from '../shared/types';
import { CHAT_REPLY_HELP, isChatReplyHelp, dictationInstructions, isResearchRequest, offlineDictationPrompt, eveningInstructions, isDraftEdit, isEveningRequest, isLetterRequest, isMorningRequest, isReplyDictation, LETTER_MAX_BYTES, LETTER_TYPES, letterInstructions, morningInstructions } from '../shared/routines';
import { askAboutFile, documentToText, geminiSpeak, visionModels } from './providers/gemini';
import { blockedUntil, isGeminiVoice, JARVIS_STYLE, looksTajik, pickTtsModel } from '../shared/geminiVoices';
import type {
  AiStatus,
  BrainId,
  CalendarInfo,
  ChatEvent,
  ChatRequest,
  GoogleStatus,
  LetterFile,
  MailInfo,
  MailItem,
  ProviderId,
  Result,
  Settings,
  SystemInfo
} from '../shared/types';
import crypto from 'node:crypto';
import { BRAIN_LABELS } from '../shared/types';
import { FREE_PROVIDER_IDS, fallbackOrder } from '../shared/freeProviders';

if (process.env.JARVIS_USERDATA) app.setPath('userData', process.env.JARVIS_USERDATA);
app.setName('Habibi Jarvis');
// 0.95: GPU-Rückfall – Flag aus settings.json VOR app.ready lesen (disableHardwareAcceleration geht nur dann)
let gpuFallbackActive = false;
try {
  const raw = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'settings.json'), 'utf8'));
  gpuFallbackActive = readGpuFlag(raw).disabled;
} catch { /* keine Einstellungen yet */ }
if (gpuFallbackActive) app.disableHardwareAcceleration();
// Sprachausgabe darf ohne vorherigen Klick starten (Begrüßung)
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
// Dateien der Handerkennung (MediaPipe) über eine eigene, sichere Adresse – nur lesen, nur dieser Ordner
protocol.registerSchemesAsPrivileged([{ scheme: 'jarvisres', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true } }]);

const smoke = process.env.JARVIS_SMOKE === '1';
/** Beim Windows-Start mit „--hidden“ gestartet → unsichtbar im Hintergrund (Infobereich) */
const startHidden = process.argv.includes('--hidden');
let tray: Tray | null = null;
let quitting = false;
let trayHintShown = false;
let win: BrowserWindow | null = null;
let memTimer: NodeJS.Timeout | null = null;
let secrets: SecretStore;
let store: AppStore;
// net.fetch nutzt den Netzwerk-Stack von Chromium – inkl. Windows-Proxy-Einstellungen.
const netFetch = ((input: any, init?: any) => net.fetch(input, init)) as typeof fetch;
const registry = createRegistry(netFetch);
// Ollama läuft lokal – normales fetch (ohne Windows-Proxy), damit localhost immer direkt erreicht wird.
const ollama = createOllama(fetch);
// 0.73: im Testmodus lässt sich „kein Internet“ nachstellen (nur JARVIS_SMOKE=1)
let smokeOffline = false;
const connectivity = createConnectivity(netFetch, () => !smokeOffline && net.isOnline());
const running = new Map<string, AbortController>();
// Offline-Stimme Piper (Hilfsprozess wird erst bei Bedarf gestartet)
/** Online-Gehirn: so lange auf das erste Wort warten, dann nächstes Modell / offline */
// Profi-Umbau Teil 5: kommt nach 8 s kein erstes Wort, still zum nächsten Anbieter (vorher 40 s → „erstes Wort 41,7 s“)
const ONLINE_FIRST_WORD_MS = Number(process.env.JARVIS_ONLINE_TIMEOUT_MS) || 8_000;
/** Internet-Recherche (Websuche) braucht länger bis zum ersten Wort */
const RESEARCH_FIRST_WORD_MS = 25_000;
/** Wie oft ein Modell hintereinander hing – beim 2. Mal für heute überspringen */
const hangCount = new Map<string, number>();
/** Stufe 4: Offline-KI – erstes Wort spätestens nach 90 s, ganze Antwort spätestens nach 4 min (vorher unbegrenzt → „Ich denke nach“ hing) */
const OFFLINE_FIRST_WORD_MS = Number(process.env.JARVIS_OFFLINE_TIMEOUT_MS) || 90_000;
const OFFLINE_TOTAL_MS = 240_000;
/** P2: Offline-KI bekommt nur die letzten Nachrichten und höchstens so viel Text (Wortteile, grob) mit */
const OFFLINE_MESSAGES = 6;
const OFFLINE_PROMPT_TOKENS = 2048;
/** P2: Groq „zu viele Anfragen“ – so lange höchstens warten und es nochmal versuchen, statt zur langsamen Offline-KI zu springen */
const GROQ_RETRY_MAX_MS = 20_000; // Stufe 4: bis 20 s warten (vorher 8 s → zu schnell zur langsamen Offline-KI)
/** Groq-Modell mit eingebauter Websuche „browser_search“ (kostenlos im Groq-Kontingent) */
const GROQ_RESEARCH_MODEL = 'openai/gpt-oss-120b';
// Wetter (Open-Meteo); Zwischenspeicher im App-Datenordner, damit offline die letzten Daten da sind
let weather: WeatherService;
// Google Kalender (nur lesen); die private iCal-Adresse liegt verschlüsselt im Tresor
let calendar: CalendarService;

// Google-Konto (Gmail + Kalender eintragen)
let gauth: GoogleAuth;
let gmail: GmailClient;
let gcal: GoogleCalendarClient;
let mailCache: { at: number; info: MailInfo; slot: string } | null = null;
let reminders: ReminderStore;
// 0.43: Kontakte, Notizen, eigener Kalender (verschlüsselt)
let personal: PersonalStore;
let phone: PhoneBridge;
let lists: ListStore;
let deadlineScanner: DeadlineScanner;
let parcels: ParcelStore;
let backups: BackupService;
const docSearch = new DocSearch();
/** F1a: Fähigkeiten-Register (wird in registerIpc mit dem Datenordner angelegt) */
let skills: SkillRegistry;
/** Programme per Sprache öffnen (nur Startmenü + feste Windows-Werkzeuge) */
// Automatische Tests öffnen nie wirklich Programme oder Webseiten – nur protokollieren
const smokeOpen = process.env.JARVIS_SMOKE === '1';
const appLauncher = new AppLauncher({
  openPath: (p) => (smokeOpen ? (log('Test: würde öffnen', path.basename(p)), Promise.resolve('')) : shell.openPath(p)),
  openExternal: (u) => (smokeOpen ? (log('Test: würde Webseite öffnen'), Promise.resolve()) : shell.openExternal(u)),
  // 0.69: eigene Web-Links des Desktops + Standard-Links
  webLinks: () => [...(store?.getSettings().desktopWeb ?? []), ...DEFAULT_WEB_LINKS],
  log: (...a) => log(...a)
});
let news: NewsService;
let convo: ConvoMemory | null = null;
// 0.93: Automatisches Gedächtnis (Fakten + Gesprächsausschnitte, nur lokal)
let autoMem: AutoMemoryStore | null = null;
// 0.73: gemerkte Online-Fragen (Wetter, Mails, Nachrichten) – werden nachgeholt, sobald wieder Internet da ist
let onlineQueue: OnlineQueue | null = null;

async function readJsonSecret<T>(name: 'google_client' | 'google_token' | `google_token:${string}`): Promise<T | null> {
  const v = await secrets.get(name);
  if (!v) return null;
  try {
    return JSON.parse(v) as T;
  } catch {
    return null;
  }
}

// 0.99 (Phase 4, Punkt 10): mehrere Gmail-Konten – der aktive Slot bestimmt den Token im Tresor.
// Der erste Slot ('slot-haupt1') nutzt den bisherigen Namen 'google_token' (Bestand bleibt gültig),
// weitere Slots 'google_token:<slotId>'. Umschalten wirkt sofort (gauth liest den Namen je Aufruf).
let mailAccountsStore: MailAccountsStore | null = null;
function activeMailSlotId(): string | null {
  try {
    mailAccountsStore ??= new MailAccountsStore(app.getPath('userData'));
    return mailAccountsStore.activeId();
  } catch {
    return null;
  }
}
function googleTokenName(): 'google_token' | `google_token:${string}` {
  const id = activeMailSlotId();
  return !id || id === 'slot-haupt1' ? 'google_token' : `google_token:${id}`;
}

/** Verfolgungsseite öffnen – nur die festen Adressen der Paketdienste */
function openParcelPage(p: Parcel) {
  log('Sendungsverfolgung geöffnet:', p.carrier, smoke ? `(Test, nicht geöffnet: ${trackingUrl(p.carrier, p.number)})` : '');
  if (!smoke) void shell.openExternal(trackingUrl(p.carrier, p.number));
}

/** Versand-Mails nach Sendungsnummern durchsuchen (lokal). */
async function scanParcels() {
  if (!(await readJsonSecret<GoogleToken>(googleTokenName()))) return [];
  const fresh = await parcels.scanMail(
    () => gmail.inbox(25, PARCEL_QUERY),
    async (id) => (await gmail.read(id)).text
  );
  if (fresh.length) {
    log(`Pakete aus Mails: ${fresh.length} neu`);
    win?.webContents.send('deadlines:found', 0); // Oberfläche neu laden lassen
  }
  return fresh;
}

/** Mails nach Fristen durchsuchen (lokale Auswertung). notify: Windows-Hinweis bei Neuem */
async function scanDeadlines(notify = false) {
  if (!(await readJsonSecret<GoogleToken>(googleTokenName()))) return { connected: false, fresh: [] as ReturnType<DeadlineScanner['pending']> };
  const fresh = await deadlineScanner.scan(
    () => gmail.inbox(40, DEADLINE_QUERY),
    async (id) => (await gmail.read(id)).text
  );
  log(`Fristen-Suche in Mails: ${fresh.length} neu`);
  if (fresh.length) {
    win?.webContents.send('deadlines:found', fresh.length);
    if (notify && Notification.isSupported()) {
      const n = new Notification({
        title: `HABIBI JARVIS – ${fresh.length === 1 ? 'Mögliche Frist' : `${fresh.length} mögliche Fristen`} in deinen Mails`,
        body: fresh.slice(0, 3).map(findingText).join('\n')
      });
      n.on('click', showWindow);
      n.show();
    }
  }
  return { connected: true, fresh };
}

async function googleStatus(): Promise<GoogleStatus> {
  const [c, t] = await Promise.all([readJsonSecret<GoogleClient>('google_client'), readJsonSecret<GoogleToken>(googleTokenName())]);
  return { clientSet: !!c, connected: !!t, email: t?.email };
}

async function mailInfo(force = false): Promise<MailInfo> {
  if (!(await readJsonSecret<GoogleToken>(googleTokenName()))) return { connected: false, unread: 0, items: [] };
  if (!force && mailCache && mailCache.slot === googleTokenName() && Date.now() - mailCache.at < 2 * 60_000) return mailCache.info;
  try {
    const [items, unread] = await Promise.all([gmail.inbox(), gmail.unreadCount()]);
    const info = { connected: true, unread, items };
    mailCache = { at: Date.now(), info, slot: googleTokenName() };
    return info;
  } catch (e) {
    if (mailCache) return { ...mailCache.info, error: errMsg(e) };
    return { connected: true, unread: 0, items: [], error: errMsg(e) };
  }
}

/** Bei Mail-Fragen den Posteingang (und ggf. den Text einer passenden Mail) für die KI holen. */
async function mailContext(question: string, force = false): Promise<string> {
  if (!force && !isMailQuestion(question)) return '';
  const info = await mailInfo();
  if (!info.connected) return 'Gmail: Es ist noch kein Google-Konto verbunden (⚙ Einstellungen → Allgemein → Google-Konto). Sag das freundlich.';
  if (info.error && !info.items.length) return `Gmail: ${info.error} Sag das ehrlich.`;
  let ctx = mailForPrompt(info.items, info.unread);
  // „Lies mir die Mail von … vor“ → Text der passendsten Mail mitgeben
  // („antworte …“: die passende Mail ebenfalls mitgeben, damit die Antwort dazu passt)
  if (/\b(lies|vorlesen|vorgelesen|was steht in|inhalt|zusammenfass\w*|worum geht|antwort\w*|beantwort\w*)/i.test(question) && info.items.length) {
    const words = question.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? [];
    const score = (m: MailItem) => words.filter((w) => `${m.from} ${m.fromAddress} ${m.subject}`.toLowerCase().includes(w)).length;
    const best = [...info.items].sort((a, b) => score(b) - score(a) || Number(b.unread) - Number(a.unread) || b.date - a.date)[0];
    try {
      const full = await gmail.read(best.id);
      ctx += `\n\nVollständiger Text der Mail [id:${best.id}] von ${best.from} – „${best.subject}“:\n${full.text}`;
    } catch (e) {
      log('Mail-Text nicht lesbar:', errMsg(e));
    }
  }
  return ctx;
}

const WRITE_WORDS = /\b(trag\w*|eintragen|termin (an|er)?\w*|erinner\w*|schreib\w*|send\w*|antwort\w*|beantwort\w*|entwurf)\b/i;

/** 0.43: eigene Jarvis-Termine (nächste 30 Tage) im Kalender-Format */
async function localCalEvents(): Promise<CalEvent[]> {
  if (!personal) return [];
  const d = await personal.get().catch(() => null);
  const now = Date.now();
  return (d?.events ?? [])
    .map((e) => {
      const allDay = e.start.length === 10;
      const start = Date.parse(allDay ? e.start + 'T00:00' : e.start);
      return { title: e.title, ...(e.place ? { location: e.place } : {}), start, end: start + (allDay ? 86_400_000 : 3_600_000), allDay, own: true } as CalEvent;
    })
    .filter((e) => Number.isFinite(e.start) && e.end > now - 3_600_000 && e.start < now + 30 * 86_400_000);
}

/** Bei Kalenderfragen die Termine der nächsten 14 Tage für die KI holen. */
async function calendarContext(question: string, force = false): Promise<string> {
  if (!force && !isCalendarQuestion(question)) return '';
  try {
    const r = await calendar.upcoming().catch(() => null);
    const own = await localCalEvents();
    if (!r && !own.length) return 'Kalender: Noch keine Termine. Termine trägt Jarvis selbst ein („Trag morgen um 10 Uhr Zahnarzt ein“); Google Kalender kann man zusätzlich zum Lesen verbinden. Sag das freundlich.';
    const all = [...(r?.events ?? []), ...own].sort((a, b) => a.start - b.start);
    return calendarForPrompt(all, Date.now(), r?.fetchedAt ?? Date.now(), r?.stale === true);
  } catch (e) {
    log('Kalender für Frage nicht abrufbar:', errMsg(e));
    return `Kalender: ${errMsg(e)} Sag das ehrlich, statt Termine zu raten.`;
  }
}

/** Bei Wetterfragen echte Daten für die KI holen (Ort aus der Frage, sonst Wohnort). Leer = keine Wetterfrage/keine Daten. */
async function weatherContext(question: string, s: Settings, force = false): Promise<string> {
  if (!force && !isWeatherQuestion(question)) return '';
  try {
    const asked = extractPlace(question);
    const place = asked ? ((await weather.search(asked))[0] ?? s.weatherPlace) : s.weatherPlace;
    if (!place) return 'Wetter: Es ist noch kein Wohnort festgelegt (⚙ Einstellungen → Allgemein → Wohnort). Bitte den Benutzer darum bitten oder nach einem Ort fragen.';
    return weatherForPrompt(await weather.get(place));
  } catch (e) {
    log('Wetter für Frage nicht abrufbar:', errMsg(e));
    return 'Wetter: Die Wetterdaten sind gerade nicht abrufbar (keine Internetverbindung). Sag das ehrlich, statt zu raten.';
  }
}
// „Hey Jarvis“-Erkennung (offline); läuft nur, wenn eingeschaltet und installiert

// Protokoll mit Größenbegrenzung (1 MB) und Fehlerzähler
const log = createLogger(() => app.getPath('userData'));
// 0.72: Offline-Lexikon (Kiwix-Pakete, nur lesen)
const wiki = createWiki(log);

// ---------- Absturzschutz: unerwartete Fehler abfangen, protokollieren, weiterlaufen ----------
// Teil 4: unerwartete Fehler zusätzlich als Fehlerbericht (höchstens alle 10 Minuten einer) – nie Selbst-Umbau
let lastReportAt = 0;
function autoReport(what: string, e: unknown) {
  try {
    if (Date.now() - lastReportAt < 10 * 60_000) return;
    lastReportAt = Date.now();
    const dir = app.getPath('userData');
    const text = buildReport({ what: `${what}: ${errMsg(e)}`, version: app.getVersion(), logLines: tailLines(path.join(dir, 'jarvis.log'), 40) });
    const f = writeReport(dir, text);
    if (f) log('Fehlerbericht geschrieben:', path.basename(f));
  } catch {
    /* Bericht darf nie selbst abstürzen */
  }
}
process.on('uncaughtException', (e) => {
  log.error('Unerwarteter Fehler', e);
  autoReport('Unerwarteter Fehler', e);
});
process.on('unhandledRejection', (e) => {
  log.error('Unbehandelter Fehler', e);
  autoReport('Unbehandelter Fehler', e);
});
const mayReload = createReloadGuard();
/** Gemini-Modelle, deren Tageskontingent heute aufgebraucht ist */
const quota = new QuotaMemory();

// ---------- Bausteine (Engines) – jeder hat eine klare Aufgabe, siehe src/main/engines ----------
const wrap = createWrap(log);
const ctx: MainCtx = {
  log,
  get store() {
    return store;
  },
  get secrets() {
    return secrets;
  },
  ollama,
  connectivity,
  registry,
  quota,
  netOnline: () => net.isOnline(),
  window: () => win,
  wrap
};
const recovery = createRecovery(ctx);
/** Leistungsmessung (Start, erste Antwort) */
const perf = new PerfMeter();
const { ollamaReady } = recovery;
const ai = createAiEngine(ctx, recovery);
const { keyFor, aiStatus, prepareOllama } = ai;
const voice = createVoice(ctx, {
  onWake: (score) => {
    showWindow();
    win?.webContents.send('wake:detected', score);
  }
});
const { piper, whisper, wake, applyWakeWord } = voice;
// Teil B: Texte als Word-Datei, in Programme einfügen, markierten Text bearbeiten (nur nach Klick)
const winHelper = new WinHelper((...a) => log(...a));
const textEngine = createTextEngine(ctx, {
  helper: winHelper,
  apps: appLauncher,
  ai,
  // 0.52: im Testmodus nie in die echten Dokumente schreiben
  documentsDir: () => (process.env.JARVIS_SMOKE === '1' && process.env.JARVIS_USERDATA ? path.join(process.env.JARVIS_USERDATA, 'Dokumente-Test') : path.join(app.getPath('documents'), 'Jarvis')),
  ownPids: () => {
    try {
      return app.getAppMetrics().map((m) => m.pid);
    } catch {
      return [process.pid];
    }
  },
  showJarvis: () => showWindow(),
  window: () => win,
  // 0.83: „Mein Business-Design“ (null = aus)
  brandKit: () => loadBrandKit(app.getPath('userData'), store.getSettings().brand)
});
// Teil C: Handsteuerung (Kamera nur, solange EIN)
const rendererDir = () => path.join(__dirname, '../renderer');
const handEngine = createHandEngine(ctx, {
  helper: winHelper,
  preload: path.join(__dirname, 'preload.js'),
  page: () => (process.env.VITE_DEV_SERVER_URL ? { url: process.env.VITE_DEV_SERVER_URL.replace(/\/?$/, '/') + 'hand.html' } : { file: path.join(rendererDir(), 'hand.html') }),
  assetsDir: () => path.join(rendererDir(), 'mediapipe'),
  onState: (on, why) => {
    win?.webContents.send('hand:state', on, why);
    refreshTray();
  },
  onGesture: (active) => win?.webContents.send('hand:gesture', active),
  onArmed: (armed, reason) => win?.webContents.send('hand:armed', armed, reason),
  onView: (v) => win?.webContents.send('hand:view', v),
  jarvisFocused: () => !!win && !win.isDestroyed() && win.isFocused()
});
// Ansicht 1: Jarvis-Desktop (Systemwerte, Ordner, Programme, Medien, Freigabe-Aktionen)
const desktopEngine = createDesktopEngine(ctx, {
  helper: winHelper,
  cpuLoad: () => cpuLoad(),
  openApp: async (name) => {
    const r = await appLauncher.handleDetailed(`öffne ${name}`);
    return { ok: r?.kind === 'opened', message: r?.text ?? `${name} konnte ich nicht finden.` };
  },
  handActive: () => handEngine.active(),
  getWin: () => win
});
// Schritt a: Mini-Chatfenster, Anheften, Tastenkürzel Strg+Alt+J (änderbar)
const windowModes = createWindowModes({
  getWin: () => win,
  getSettings: () => store.getSettings(),
  saveSettings: (patch) => store.saveSettings(patch),
  showWindow: () => showWindow(),
  log
});

// ---------- CPU-Auslastung ----------
let lastCpu = os.cpus();
function cpuLoad() {
  const now = os.cpus();
  let idle = 0,
    total = 0;
  now.forEach((c, i) => {
    const p = lastCpu[i] ?? c;
    const t = (k: keyof typeof c.times) => c.times[k] - p.times[k];
    const tot = t('user') + t('nice') + t('sys') + t('idle') + t('irq');
    total += tot;
    idle += t('idle');
  });
  lastCpu = now;
  return total > 0 ? 1 - idle / total : 0;
}

function registerIpc() {
  registerSettingsIpc(ctx, ai, { applyAutoStart, applyWakeWord, refreshTray });
  // 0.55: Gemini-Studio-Stimme (online, kostenloses Kontingent). Text höchstens 1500 Zeichen, nur bekannte Stimmen.
  const ttsBlockFile = () => path.join(app.getPath('userData'), 'gemini-stimmen-sperre.json');
  const ttsBlocked = (): Record<string, number> => {
    try {
      const raw = JSON.parse(fs.readFileSync(ttsBlockFile(), 'utf8')) as Record<string, unknown>;
      return Object.fromEntries(Object.entries(raw).filter(([k, v]) => /^gemini-[\w.-]{3,60}$/.test(k) && typeof v === 'number' && v > Date.now())) as Record<string, number>;
    } catch {
      return {};
    }
  };
  const saveTtsBlocked = (b: Record<string, number>) => {
    try {
      fs.writeFileSync(ttsBlockFile(), JSON.stringify(b), 'utf8');
    } catch {
      /* egal – dann wird beim nächsten Start einmal neu gefragt */
    }
  };
  ipcMain.handle('tts:gemini', (_e, text: unknown, voiceName: unknown, style: unknown) =>
    wrap(async () => {
      if (typeof text !== 'string' || !text.trim() || typeof voiceName !== 'string' || !isGeminiVoice(voiceName)) throw new Error('Ungültige Eingabe.');
      const s = store.getSettings();
      const key = await ai.keyFor('gemini', s);
      if (!key) throw new Error('Für Gemini-Stimmen fehlt der Gemini-Schlüssel.');
      const t0 = Date.now();
      const saveAs = process.env.JARVIS_SMOKE === '1' && typeof style === 'string' && style.startsWith('#save:') ? style.slice(6) : '';
      const st = saveAs ? JARVIS_STYLE : typeof style === 'string' ? style.slice(0, 200) : undefined;
      // 0.55: kostenlos nur 10 Anfragen pro Tag und Modell → Modelle reihum; gesperrte gar nicht erst fragen (kein Netz, kein Warten)
      const blocked = ttsBlocked();
      let wav: Uint8Array | null = null;
      let lastErr = '';
      for (let model = pickTtsModel(blocked, text); model; model = pickTtsModel(blocked, text)) {
        try {
          wav = await geminiSpeak(fetch, key, { text: text.slice(0, 1500), voice: voiceName, style: st, model });
          log(`Gemini-Stimme ${voiceName} (${model}): ${text.length} Zeichen in ${Date.now() - t0} ms`);
          break;
        } catch (e) {
          // Googles genaue Meldung („10 requests per day … retry in 10h50m“) steht in detail
          lastErr = `${errMsg(e)} ${String((e as { detail?: unknown })?.detail ?? '')}`;
          if (!/zu viele|kontingent|429|quota|rate/i.test(lastErr)) throw e; // anderer Fehler (offline, Schlüssel …)
          blocked[model] = blockedUntil(lastErr);
          saveTtsBlocked(blocked);
          log(`Gemini-Stimme: ${model} gesperrt bis ${new Date(blocked[model]).toLocaleString('de-DE')}`);
        }
      }
      if (!wav) {
        // Tadschikisch kann nur das große Modell – ist es gesperrt, ist das KEINE allgemeine Sperre (Deutsch geht evtl. noch)
        if (looksTajik(text) && pickTtsModel(blocked, 'x')) throw new Error('Gemini-Stimmen: Tadschikisch ist heute nicht mehr verfügbar.');
        throw new Error('Gemini-Stimmen: Kontingent aufgebraucht – gerade keine freie Anfrage mehr.');
      }
      // 0.55: nur im Testmodus – Hörprobe als Datei in den Testordner (zum Anhören außerhalb der App)
      if (saveAs && process.env.JARVIS_USERDATA) {
        const name = saveAs.replace(/[^\w.-]/g, '').slice(0, 60);
        const dir = path.join(process.env.JARVIS_USERDATA, 'Hoerproben');
        fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(path.join(dir, name + '.wav'), wav);
      }
      return wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength) as ArrayBuffer;
    })
  );
  registerAiIpc(ctx, ai);
  // 0.85 q1: Wortliste für die Spracherkennung – offene Programme zuerst, Vornamen aus den Kontakten (gehen nur an die Offline-Erkennung)
  const appLabels = [...new Set(Object.values(UI_APPS).map((a) => a.label))];
  let sttVocab: Vocab = { apps: appLabels, names: [] };
  const refreshVocab = async () => {
    try {
      const wins = await winHelper.windows().catch(() => []);
      const procs = new Set(wins.map((w) => String(w.proc || '').toLowerCase().replace(/\.exe$/, '')));
      const open = Object.values(UI_APPS).filter((a) => a.procs.some((p) => procs.has(p))).map((a) => a.label);
      const contacts = personal ? (await personal.get().catch(() => null))?.contacts ?? [] : [];
      const names = contacts.map((c) => String(c.name || '').trim().split(/\s+/)[0]).filter((n) => n.length >= 2);
      sttVocab = { apps: [...new Set([...open, ...appLabels])], names };
    } catch {
      /* alte Liste behalten */
    }
  };
  void refreshVocab();
  setInterval(() => void refreshVocab(), 30_000).unref?.();
  registerVoiceIpc(ctx, voice, () => sttVocab);
  registerTextIpc(ctx, textEngine);
  // 0.88: Meine Bücher (vor dem Lernen registriert – Quiz/Karteikarten nehmen Lernstoff aus den eigenen Büchern)
  const books = registerBooksIpc(ctx, { dir: () => app.getPath('userData'), ask: textEngine.ask });
  registerLearnIpc(ctx, textEngine.ask, () => app.getPath('userData'), (t) => (wiki.available() ? wiki.lookup(t) : null), books);
  registerInterpreterIpc(ctx, textEngine.ask);
  registerTransferIpc(ctx, () => win);
  registerVideoIpc(ctx, () => win);
  registerWikiIpc(ctx, wiki);
  registerRulesIpc(ctx, () => app.getPath('userData'));
  registerFirstAidIpc(ctx, () => app.getPath('userData'));
  registerUiIpc(ctx, () => handEngine.active());
  registerUpdateIpc(ctx, () => handEngine.active());
  registerScreenRecIpc(ctx);
  registerLocIpc(ctx, () => app.getPath('userData'));
  registerTechIpc(ctx, textEngine.ask);
  // 0.84: Sicherheits-/Betrugs-Check und Prüfungs-Lernplan
  registerSecurityIpc(ctx, textEngine.askPrivate);
  // 0.87: Münze/Würfel/Währung (Kurse der EZB)
  registerSmallIpc(ctx, () => app.getPath('userData'));
  registerStudyIpc(ctx, {
    dir: () => app.getPath('userData'),
    addDaily: (text, due) => reminders.add(text, due, 'erinnerung', Date.now(), { repeat: { every: 'day' } }).id,
    removeReminder: (id) => reminders.remove(id)
  });
  registerBrandIpc(ctx, {
    dir: () => app.getPath('userData'),
    getBrand: () => store.getSettings().brand,
    saveBrand: (b) => {
      const next = store.saveSettings({ brand: b });
      win?.webContents.send('settings:changed', next);
    },
    window: () => win
  });
  registerDriveIpc(ctx, () => win, { accessToken: () => gauth.accessToken(), token: () => readJsonSecret<GoogleToken>(googleTokenName()), fetch });
  // 0.81: Aufgaben in mehreren Schritten – die KI plant, ausgeführt wird jeder Schritt erst nach Ja/Klick in der Oberfläche
  ipcMain.handle('plan:make', (_e, goal: unknown) =>
    ctx.wrap(async () => {
      const g = typeof goal === 'string' ? goal.trim().slice(0, 160) : '';
      if (g.length < 3) throw new Error('Wofür soll ich planen?');
      for (let i = 0; i < 2; i++) {
        const steps = parsePlanSteps(await textEngine.ask(PLAN_SYSTEM, `Ziel: ${g}`, 0.4));
        if (steps.length >= 2) {
          log(`Plan erstellt (${steps.length} Schritte, ${steps.filter((x) => x.command).length} für Jarvis)`);
          return steps;
        }
      }
      throw new Error('Die KI hat keinen brauchbaren Plan geliefert. Versuch es bitte noch einmal.');
    })
  );
  registerMailboxIpc(ctx, () => win, { gmail: () => gmail ?? null, connected: async () => !!(await readJsonSecret<GoogleToken>(googleTokenName())) });
  // 0.93: Outlook (Microsoft Graph), Datei-/Web-Aktionen, Auto-Gedächtnis
  registerOutlookIpc(ctx);
  registerFileIpc(ctx);
  registerPcExtraIpc(ctx);
  if (autoMem) registerAutoMemoryIpc(ctx, autoMem);
  registerYouTubeIpc(ctx, () => win, { auth: () => gauth, token: () => readJsonSecret<GoogleToken>(googleTokenName()), uploadFetch: fetch });
  registerWebAgentIpc(ctx, textEngine.ask);
  // 0.96 (Phase 3B): Video-Werkbank, FlaUI-UIA-Helfer, Web-Modul (Playwright + Edge)
  registerReelIpc(ctx, () => win);
  registerUiaHelperIpc(ctx);
  registerWebModuleIpc(ctx, textEngine.ask);
  registerProgrammerIpc(ctx, () => win, () => app.getPath('userData'));
  // 0.99 (Phase 4): professionelle Online-Stimmen, Examen-Wissensbasis, Diagnose/Selbstreparatur,
  // Deutsche Bahn mit Überwachung, Geräte finden, Kontakte-Import + Mail-Konten-Slots
  registerEdgeTtsIpc(ctx);
  registerKnowledgeIpc(ctx, { ask: textEngine.ask, documentsDir: () => path.join(app.getPath('documents'), 'Jarvis-Wissen') });
  registerDiagnoseIpc(ctx);
  registerBahnIpc(ctx, () => win);
  registerPhase5Ipc(ctx, () => win); // 1.0.0 (Phase 5): API-Router, Handy-Steuerung, Video-Werkbank 2.0
  registerPhase6Ipc(ctx, { ask: textEngine.ask, documentsDir: () => path.join(app.getPath('documents'), 'Jarvis-Wissen'), helper: winHelper, window: () => win }); // 1.1.0 (Phase 6): Team, Live-Modi, Offline, RAG, OCR, Recherche, Übersetzer, Video 3.0, Programmierer 2.0
  registerPhase7Ipc(ctx, { ask: textEngine.ask }); // 1.2.0 (Phase 7): Lokal-Status, Echte Funktionen, Video-Werkbank 4.0
  registerPhase8PhoneIpc(ctx); // 1.3.0 (Phase 8): Handy-Einrichtungs-Assistent
  registerPhase8VideoIpc(ctx); // 1.3.0 (Phase 8): Video-Werkbank 5.0
  registerPhase8SystemIpc(ctx); // 1.3.0 (Phase 8): Sicherheit, Fotos, Zuhause
  registerDevicesIpc(ctx, () => win);
  registerContactsIpc(ctx, () => app.getPath('userData'), () => personal);
  // 0.60: Webseite lesen + zusammenfassen (Adresse aus dem Satz, sonst aus der Zwischenablage)
  ipcMain.handle('web:summary', (_e, url: unknown, question: unknown) =>
    wrap(async () => {
      let target = typeof url === 'string' && url ? url : '';
      let fromClipboard = false;
      if (!target) {
        target = findUrl(String(await clipboard.readText()).slice(0, 4000)) ?? '';
        fromClipboard = true;
      }
      if (!target) throw new Error('Welche Seite? Kopier im Browser die Adresse (oben in der Adressleiste markieren und Strg+C) und sag dann noch einmal: Fass mir diese Seite zusammen.');
      const t0 = Date.now();
      const page = await fetchPage(target);
      const q = typeof question === 'string' ? question.slice(0, 300) : '';
      const summary = await textEngine.ask(summaryPrompt(q), `Titel: ${page.title}\nAdresse: ${page.url}\n\nText der Seite:\n${page.text}`, 0.2);
      log(`Webseite gelesen (${page.host}, ${page.text.length} Zeichen${fromClipboard ? ', Adresse aus Zwischenablage' : ''}) in ${Date.now() - t0} ms`);
      // geschützte Bindestriche der KI (U+2011) → normale – sonst fehlen sie beim Vorlesen
      return { title: page.title, host: page.host, url: page.url, summary: summary.replace(/[‐‑‒]/g, '-') };
    })
  );
  // 0.62: PDF- und QR-Werkzeuge (lokal). Ergebnis in Dokumente\Jarvis (Testmodus: Dokumente-Test), danach öffnen.
  const docDir = () => (process.env.JARVIS_SMOKE === '1' && process.env.JARVIS_USERDATA ? path.join(process.env.JARVIS_USERDATA, 'Dokumente-Test') : path.join(app.getPath('documents'), 'Jarvis'));
  const pickFiles = async (pdf: boolean): Promise<string[]> => {
    // Testmodus: Dateien aus der Umgebungsvariable statt Auswahl-Fenster
    if (process.env.JARVIS_SMOKE === '1') return (process.env[pdf ? 'JARVIS_SMOKE_PDFS' : 'JARVIS_SMOKE_IMAGES'] ?? '').split('|').filter(Boolean);
    const r = await dialog.showOpenDialog(win!, {
      title: pdf ? 'PDFs zum Zusammenfügen auswählen (Reihenfolge = Auswahl)' : 'Fotos/Scans für das PDF auswählen',
      properties: ['openFile', 'multiSelections'],
      filters: pdf ? [{ name: 'PDF', extensions: ['pdf'] }] : [{ name: 'Bilder', extensions: ['jpg', 'jpeg', 'png'] }]
    });
    return r.canceled ? [] : r.filePaths;
  };
  ipcMain.handle('doc:qr', (_e, text: unknown) =>
    wrap(async () => {
      const t = typeof text === 'string' ? text : '';
      const bad = checkQrText(t);
      if (bad) throw new Error(bad);
      const r = await makeQr(t, docDir());
      log('QR-Code erstellt');
      return r;
    })
  );
  ipcMain.handle('doc:pdf', (_e, kind: unknown) =>
    wrap(async () => {
      const pdf = kind === 'merge';
      const files = await pickFiles(pdf);
      if (!files.length) return null; // abgebrochen
      const r = pdf ? await mergePdfs(files, docDir()) : await imagesToPdf(files, docDir());
      log(`PDF erstellt (${pdf ? 'zusammengefügt' : 'aus Fotos'}: ${files.length} Dateien, ${r.pages} Seiten)`);
      if (process.env.JARVIS_SMOKE !== '1') void shell.openPath(r.file);
      return { ...r, count: files.length };
    })
  );
  // 0.60: Suche im Standard-Browser (Chrome) öffnen
  ipcMain.handle('web:search', (_e, query: unknown) =>
    wrap(async () => {
      if (typeof query !== 'string' || !query.trim()) throw new Error('Wonach soll ich suchen?');
      const u = searchUrl(query);
      log('Browser-Suche geöffnet');
      if (process.env.JARVIS_SMOKE === '1') return u; // Testmodus: nichts öffnen
      await shell.openExternal(u);
      return u;
    })
  );
  // 0.56: Handy-Brücke (Heim-WLAN). Im Testmodus nur am Laptop selbst erreichbar (keine Firewall-Frage).
  phone = new PhoneBridge(
    () => app.getPath('userData'),
    (...a) => log(...a),
    (m) => {
      const w = ctx.window();
      if (!w || w.isDestroyed()) return false;
      w.webContents.send('phone:message', m);
      return true;
    },
    app.getVersion(),
    process.env.JARVIS_SMOKE === '1' ? '127.0.0.1' : '0.0.0.0',
    undefined,
    // 0.71: Nachrichten-Schlüssel der Handys mit dem Windows-Tresor (DPAPI) schützen
    safeStorage.isEncryptionAvailable()
      ? { encrypt: (s) => safeStorage.encryptString(s).toString('base64'), decrypt: (b) => safeStorage.decryptString(Buffer.from(b, 'base64')) }
      : undefined
  );
  phone.onChange = () => ctx.window()?.webContents.send('phone:status', phone.status());
  // 0.90: Foto vom Handy → auf dem Laptop speichern (Bilder\Jarvis vom Handy) und von der Bild-KI erklären lassen
  phone.onPhoto = async (jpeg, question, device) => {
    const dir = path.join(app.getPath('pictures'), 'Jarvis vom Handy');
    fs.mkdirSync(dir, { recursive: true });
    const d = new Date();
    const p2 = (n: number) => String(n).padStart(2, '0');
    const file = path.join(dir, `Handy-${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}-${p2(d.getMinutes())}-${p2(d.getSeconds())}.jpg`);
    fs.writeFileSync(file, Buffer.from(jpeg, 'base64'));
    log(`Handy-Brücke: Foto von ${device} gespeichert (${Math.round(fs.statSync(file).size / 1024)} KB)`);
    try {
      return `${await askAboutPhoto(jpeg, question)}\n\n📁 Gespeichert auf dem Laptop: Bilder\\Jarvis vom Handy`;
    } catch (e) {
      return `Das Foto ist auf dem Laptop gespeichert (Bilder\\Jarvis vom Handy), aber die Bild-KI konnte es gerade nicht erklären: ${errMsg(e)}`;
    }
  };
  // 0.91: Live-Daten für den Globus – Erdbeben der letzten 24 h (USGS, kostenlos, ohne Anmeldung, keine persönlichen Daten), 10 min zwischengespeichert
  let quakeCache: { at: number; list: { lat: number; lon: number; mag: number; place: string; time: number }[] } | null = null;
  ipcMain.handle('live:quakes', () =>
    wrap(async () => {
      if (quakeCache && Date.now() - quakeCache.at < 10 * 60_000) return quakeCache.list;
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 10_000);
      try {
        const res = await fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson', { signal: ctrl.signal });
        if (!res.ok) throw new Error(`USGS ${res.status}`);
        const j = (await res.json()) as { features?: { geometry?: { coordinates?: number[] }; properties?: { mag?: number; place?: string; time?: number } }[] };
        const list = (j.features ?? [])
          .map((f) => ({ lon: Number(f.geometry?.coordinates?.[0]), lat: Number(f.geometry?.coordinates?.[1]), mag: Number(f.properties?.mag ?? 0), place: String(f.properties?.place ?? '').slice(0, 80), time: Number(f.properties?.time ?? 0) }))
          .filter((q) => Number.isFinite(q.lat) && Number.isFinite(q.lon) && Math.abs(q.lat) <= 90 && Math.abs(q.lon) <= 180)
          .sort((a, b) => b.mag - a.mag)
          .slice(0, 150);
        quakeCache = { at: Date.now(), list };
        log(`Live-Globus: ${list.length} Erdbeben (USGS, 24 h) geladen`);
        return list;
      } catch (e) {
        if (quakeCache) return quakeCache.list;
        throw e;
      } finally {
        clearTimeout(t);
      }
    })
  );
  // 0.90: sichere Adresse (Tailscale serve, https) für die Handy-Seite – dort geht das Mikrofon
  execFile('C:\\Program Files\\Tailscale\\tailscale.exe', ['status', '--json'], { windowsHide: true, timeout: 8000, maxBuffer: 4 * 1024 * 1024 }, (err, out) => {
    try {
      const dns = String(JSON.parse(String(out)).Self?.DNSName ?? '').replace(/\.$/, '');
      if (!err && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/i.test(dns)) phone.secureUrl = `https://${dns}/handy`;
    } catch {
      /* Tailscale nicht da – dann nur die normale Adresse */
    }
  });
  if (store.getSettings().phoneBridge) void phone.start();
  // Testmodus: Handy simulieren (koppeln + eine Nachricht über das echte Netz an sich selbst), Ergebnis ins Protokoll
  if (process.env.JARVIS_SMOKE === '1' && process.env.JARVIS_SMOKE_PHONE) {
    setTimeout(async () => {
      try {
        await phone.start();
        const code = phone.newCode().code;
        const base = `http://127.0.0.1:${phone.boundPort}`;
        // 0.71: verschlüsselt (wie das echte Handy)
        const pair = await simPair(base, code!, 'Test-Handy');
        if ('error' in pair) throw new Error(`Kopplung: ${pair.error}`);
        const t0 = Date.now();
        const r = await simChat(base, pair, process.env.JARVIS_SMOKE_PHONE!);
        log(`SMOKE-HANDY gekoppelt=true status=${r.status} ${Date.now() - t0} ms Klartext-im-Netz=${r.raw.includes(process.env.JARVIS_SMOKE_PHONE!)} Antwort: ${String(r.text ?? r.error).slice(0, 200)}`);
        const again = await fetch(`${base}/api/chat`, { method: 'POST', body: r.raw });
        const plain = await fetch(`${base}/api/chat`, { method: 'POST', body: '{"text":"hallo"}' });
        log(`SMOKE-HANDY wiederholt → ${again.status}, unverschlüsselt → ${plain.status}`);
      } catch (e) {
        log('SMOKE-HANDY Fehler', errMsg(e));
      }
    }, 9000);
  }
  ipcMain.handle('phone:status', () => phone.status());
  ipcMain.handle('phone:set', async (_e, on: unknown) => {
    store.saveSettings({ phoneBridge: on === true });
    if (on === true) {
      await phone.start();
      if (!phone.status().devices.length) phone.newCode();
    } else phone.stop();
    return phone.status();
  });
  ipcMain.handle('phone:newCode', () => phone.newCode());
  ipcMain.handle('phone:remove', (_e, id: unknown) => {
    if (typeof id === 'string' && /^[0-9a-f]{12}$/.test(id)) phone.removeDevice(id);
    return phone.status();
  });
  ipcMain.on('phone:reply', (_e, id: unknown, text: unknown) => {
    if (typeof id === 'string' && typeof text === 'string') phone.reply(id, text.slice(0, 20_000));
  });
  handEngine.register();
  windowModes.register();
  desktopEngine.register();
  // 0.50: Speicher-Assistent
  createStorageEngine(ctx).register();
  // Profi-Umbau: „Automatisch reparieren“ (Status-Reiter) – bekannte Probleme selbst beheben, nie Programmcode ändern
  ipcMain.handle('system:autoRepair', async () => {
    const done: string[] = [];
    quota.clear();
    hangCount.clear();
    done.push('KI-Anbieter werden wieder alle versucht');
    let s = store.getSettings();
    if (!s.providerAuto && !(await secrets.get(s.provider)) && !(s.provider === 'openai' && /localhost|127\.0\.0\.1/.test(s.openaiBaseUrl))) {
      s = store.saveSettings({ providerAuto: true });
      done.push('KI-Anbieter auf „Automatisch“ gestellt (für den gewählten fehlte der Schlüssel)');
    }
    if (s.wakeWord && wake.available() && !wake.running) {
      applyWakeWord(s);
      done.push('„Hey Jarvis“ neu gestartet');
    }
    voice.preload(s);
    done.push('Stimme neu geladen');
    log('Automatisch reparieren:', done.join(' · '));
    void runSelfTest('nach Reparatur');
    win?.webContents.send('settings:changed');
    return { ok: true, message: `Erledigt: ${done.join(', ')}.` };
  });
  // 0.38: Notfall-Protokoll – nur lokal (Datenordner), nur Uhrzeit + Ereignis, keine Namen
  ipcMain.on('notfall:log', (_e, line: unknown) => {
    if (typeof line !== 'string') return;
    try {
      fs.appendFileSync(path.join(app.getPath('userData'), 'notfall-protokoll.txt'), `${new Date().toLocaleDateString('de-DE')} ${line.slice(0, 220)}\n`, 'utf8');
    } catch {
      /* Protokoll darf nie den Notfall stören */
    }
  });
  // Teil 4: „Bericht für Claude Code kopieren“ – geschwärzt, in die Zwischenablage und als Datei
  ipcMain.handle('system:report', () => {
    const dir = app.getPath('userData');
    const text = buildReport({
      what: 'Vom Inhaber angefordert (Status-Reiter).',
      version: app.getVersion(),
      logLines: tailLines(path.join(dir, 'jarvis.log'), 40),
      steps: log.recentErrors().map((e) => `Letzter Fehler: ${e}`)
    });
    clipboard.writeText(text);
    const f = writeReport(dir, text);
    log('Fehlerbericht kopiert', f ? path.basename(f) : '');
    return { ok: true, message: 'Bericht kopiert. Füge ihn bei Claude Code mit Strg+V ein.' };
  });
  ipcMain.handle('talkShortcut:set', (_e, t: unknown) => applyTalkShortcut(typeof t === 'string' ? t.slice(0, 60) : ''));
  ipcMain.handle('window:setFullScreen', (_e, on: unknown) => {
    win?.setFullScreen(on === true);
    return win?.isFullScreen() ?? false;
  });

  // ---------- Oberflächen-Klicks protokollieren (nur Ereignisnamen – nie Schlüssel oder Texte) ----------
  ipcMain.on('ui:error', (_e, msg: unknown) => {
    if (typeof msg === 'string') log.error('Oberfläche', msg.replace(/\s+/g, ' ').slice(0, 300));
  });
  ipcMain.on('ui:log', (_e, ev: unknown) => {
    if (typeof ev === 'string' && /^[\w .:()äöüÄÖÜß-]{1,80}$/.test(ev)) log('Oberfläche:', ev);
  });

  // ---------- Sicherungen ----------
  ipcMain.handle('backup:list', () => backups.list());
  ipcMain.handle('backup:now', () =>
    wrap(async () => {
      const b = backups.backupNow();
      log(`Sicherung angelegt (von Hand): ${b.name}`);
      return b;
    })
  );
  ipcMain.handle('backup:restore', (_e, name: unknown) =>
    wrap(async () => {
      if (typeof name !== 'string') throw new Error('Ungültige Sicherung.');
      const n = backups.restore(name);
      log(`Sicherung ${name} wiederhergestellt (${n} Dateien) – Oberfläche wird neu geladen`);
      setTimeout(() => win?.webContents.reload(), 800);
      return n;
    })
  );

  // ---------- Systemcheck ----------
  ipcMain.handle('system:check', () =>
    runSystemCheck({ log, store, secrets, connectivity, registry, quota, ollama, whisper, piper, wake, googleStatus, backups, errMsg, perf, appMemory })
  );
  ipcMain.handle('chat:send', async (e, req: ChatRequest) => {
    const timing = perf.startAnswer();
    const lastUserText = [...(req.messages ?? [])].reverse().find((m) => m.role === 'user')?.content ?? '';
    const send = (ev: ChatEvent) => {
      // P3 Ehrlichkeits-Wächter: „gespeichert“ behauptet, aber keine Karte → Hinweis anhängen (auch vorgelesen)
      if (ev.type === 'done' && typeof ev.text === 'string') {
        const g1 = honestyGuard(lastUserText, ev.text);
        // 0.76.3: KI behauptet oder verspricht, Mails zu löschen/verschieben/abzumelden → Richtigstellung (kann Jarvis nicht)
        const g2 = mailActionGuard(g1);
        if (g2 !== g1) log('Ehrlichkeits-Wächter: KI sprach von gelöschten/verschobenen Mails – Richtigstellung ergänzt');
        // 0.89.2: KI behauptet ein Foto/eine Aufnahme (06.12. vom Handy: „Foto aufgenommen und gespeichert“ – war erfunden)
        const g3 = photoClaimGuard(g2, !!req.phone);
        if (g3 !== g2) log(`Ehrlichkeits-Wächter: KI behauptete ein Foto/eine Aufnahme${req.phone ? ' (Handy)' : ''} – Hinweis ergänzt`);
        // 0.93: KI behauptet eine ausgeführte Aktion („erledigt/geöffnet/gesendet“), obwohl kein Werkzeug lief → Richtigstellung
        const fixed = actionClaimGuard(g3, false);
        if (fixed !== g3) log('Ehrlichkeits-Wächter: KI behauptete eine Aktion ohne Ausführung – Richtigstellung ergänzt');
        if (fixed !== ev.text) {
          if (g1 !== ev.text) log('Ehrlichkeits-Wächter: KI behauptete „gespeichert“ ohne Karte – Hinweis ergänzt');
          if (!e.sender.isDestroyed()) e.sender.send('chat:event', { requestId: ev.requestId, type: 'chunk', text: fixed.slice(ev.text.length) });
          ev = { ...ev, text: fixed };
        }
      }
      if (ev.type === 'route') timing.route(ev.provider);
      // 0.93: Auto-Gedächtnis lernt aus dem Austausch (Hintergrund, nie bei Routinen mit langem Prompt-Text)
      if (ev.type === 'done' && typeof ev.text === 'string' && autoMem && store.getSettings().autoMemory) autoMem.learn(lastUserText, ev.text);
      if (ev.type === 'chunk' || ev.type === 'done') timing.firstWord();
      if (ev.type === 'done' || ev.type === 'error') {
        const t = timing.finish(ev.type === 'done');
        if (t) log(`Messung: ${t.brain} – erstes Wort ${secs(t.firstWordMs)}, fertig ${secs(t.totalMs)}${t.ok ? '' : ' (Fehler)'}`);
      }
      if (!e.sender.isDestroyed()) e.sender.send('chat:event', ev);
    };
    const s = store.getSettings();
    const ctrl = new AbortController();
    running.set(req.requestId, ctrl);
    const id = req.requestId;
    let chunksSent = false;
    const onChunk = (t: string) => {
      chunksSent = true;
      send({ requestId: id, type: 'chunk', text: t });
    };
    // Derselbe lokale Gesprächsverlauf für beide Gehirne
    // Stufe 3: alte Geräusch-Runden weglassen, damit die KI nicht an Missverständnissen hängen bleibt
    const cleaned = dropNoiseTurns((req.messages ?? []).filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string'));
    const msgs = buildContext(cleaned, s.contextMessages);
    // 0.70: was nicht mehr mitgeht, als kurze Zusammenfassung (Offline-Runden nie online)
    const convoCtx = convo?.noteFor(olderForSummary(cleaned, s.contextMessages)) ?? '';
    // Echte Daten für die Frage (z. B. Wetter) – wird vor dem Antworten geholt
    let extra = '';

    let lowTemp = false;
    let offlineDictation: { text: string; connected: boolean } | null = null;
    let offlineDirect: string | null = null;
    /**
     * Stufe 4: Offline-KI mit Zeitgrenzen. Kommt nach OFFLINE_FIRST_WORD_MS kein Wort (oder dauert alles länger als
     * OFFLINE_TOTAL_MS), wird abgebrochen und verständlich gemeldet – statt endlos „Ich denke nach“.
     */
    const withOfflineLimit = async (fn: (signal: AbortSignal) => Promise<string>) => {
      const local = new AbortController();
      const onUserAbort = () => local.abort();
      ctrl.signal.addEventListener('abort', onUserAbort);
      let why = '';
      const first = setTimeout(() => {
        if (!chunksSent) (why = `nach ${OFFLINE_FIRST_WORD_MS / 1000} Sekunden noch kein Wort`), local.abort();
      }, OFFLINE_FIRST_WORD_MS);
      const total = setTimeout(() => ((why = `nach ${OFFLINE_TOTAL_MS / 60_000} Minuten nicht fertig`), local.abort()), OFFLINE_TOTAL_MS);
      try {
        return await fn(local.signal);
      } catch (e) {
        if (why && !ctrl.signal.aborted) {
          log(`Offline-KI abgebrochen: ${why} · frei ${(os.freemem() / 1024 ** 3).toFixed(1)} GB`);
          throw new ProviderError(
            `Die Offline-KI antwortet nicht (${why}). Vermutlich ist zu wenig Arbeitsspeicher frei (${(os.freemem() / 1024 ** 3).toFixed(1).replace('.', ',')} GB). Bitte schließe ein paar Programme oder versuch es gleich noch einmal.`,
            504,
            'offline-timeout'
          );
        }
        throw e;
      } finally {
        clearTimeout(first);
        clearTimeout(total);
        ctrl.signal.removeEventListener('abort', onUserAbort);
      }
    };
    const runOllama = async (st: AiStatus['ollama'], notice?: string) => {
      if (offlineDirect) {
        send({ requestId: id, type: 'route', provider: 'ollama', model: s.ollamaModel, notice: notice || undefined });
        log('Offline-Antwort direkt aus der Quelle');
        onChunk(offlineDirect);
        send({ requestId: id, type: 'done', text: offlineDirect, provider: 'ollama', model: s.ollamaModel });
        return;
      }
      const warning = await prepareOllama(s, st);
      if (offlineDictation) {
        // Diktat offline: nur die eine Aufgabe „Diktat → E-Mail-Text“, mit kleinem Prompt und wenig Kreativität
        const p = offlineDictationPrompt(offlineDictation.text, s.userName);
        const notes = [notice, warning].filter(Boolean).join(' ');
        send({ requestId: id, type: 'route', provider: 'ollama', model: s.ollamaModel, notice: notes || undefined });
        log('Diktat offline über Ollama', s.ollamaModel);
        const head = offlineDictation.connected
          ? 'Offline-Entwurf (zum Speichern als Entwurf oder Senden brauche ich die Online-Verbindung zu Gmail – du kannst den Text auch kopieren):'
          : 'Es ist kein Google-Konto verbunden, deshalb kann ich die Mail nicht speichern oder senden (⚙ Einstellungen → Allgemein → Google-Konto). Hier ist der Text zum Kopieren:';
        onChunk(head + '\n\n');
        const body = await withOfflineLimit((signal) =>
          ollama.chat({
            baseUrl: s.ollamaUrl,
            model: s.ollamaModel,
            numCtx: 2048,
            keepAliveMin: keepAliveFor(s),
            system: p.system,
            messages: [{ role: 'user', content: p.user }],
            signal,
            onChunk,
            temperature: 0.2
          })
        );
        const tail = '\n\nPasst das so, oder soll ich etwas ändern?';
        onChunk(tail);
        send({ requestId: id, type: 'done', text: `${head}\n\n${body.trim()}${tail}`, provider: 'ollama', model: s.ollamaModel });
        return;
      }
      // P2: kurze gleichbleibende Anweisung + nur die letzten 6 Nachrichten; Uhrzeit/Daten hinten an der letzten Frage
      // (vorher: bis zu 4 096 Wortteile, Uhrzeit vorne → jedes Mal alles neu einlesen → 60–130 s)
      const system = [offlineSystemPrompt(s.userName, !!req.voice), spokenLangLine(req.spokenLang), req.phone ? PHONE_NOTE : ''].filter(Boolean).join('\n');
      // Fenstergröße bleibt wie eingestellt (kein Neuladen des Modells); nur der mitgeschickte Text wird kürzer
      const numCtx = s.ollamaNumCtx;
      const recent = msgs.slice(-OFFLINE_MESSAGES);
      const lastIdx = recent.map((m) => m.role).lastIndexOf('user');
      const withNote = recent.map((m, i) => (i === lastIdx ? { ...m, content: m.content + offlineTurnNote(new Date(), extra) } : m));
      const notes = [notice, warning].filter(Boolean).join(' ');
      send({ requestId: id, type: 'route', provider: 'ollama', model: s.ollamaModel, notice: notes || undefined });
      log('Antwort über Ollama', s.ollamaModel, notes);
      const text = await withOfflineLimit((signal) =>
        ollama.chat({
          baseUrl: s.ollamaUrl,
          model: s.ollamaModel,
          numCtx,
          keepAliveMin: keepAliveFor(s),
          system,
          messages: fitToContext(withNote, Math.min(numCtx, OFFLINE_PROMPT_TOKENS), system.length),
          signal,
          onChunk,
          // Diktat: wenig „Kreativität“, damit nichts dazuerfunden wird
          ...(lowTemp ? { temperature: 0.2 } : {})
        })
      );
      send({ requestId: id, type: 'done', text, provider: 'ollama', model: s.ollamaModel });
    };

    try {
      const lastUser = [...msgs].reverse().find((m) => m.role === 'user')?.content ?? '';
      const evening = isEveningRequest(lastUser);
      const morning = !evening && isMorningRequest(lastUser);
      const routine = morning || evening;
      // Diktat: neue Antwort – oder Änderungswunsch an einem gerade vorgeschlagenen E-Mail-Entwurf
      const lastAssistant = [...req.messages].reverse().find((m) => m.role === 'assistant')?.content ?? '';
      const draftOpen = /jarvis-aktion[\s\S]*"typ"\s*:\s*"email"/.test(lastAssistant);
      const dictation = isReplyDictation(lastUser) || (draftOpen && isDraftEdit(lastUser));
      const letter = !dictation && isLetterRequest(lastUser);
      // 0.51: Rat zu einer Chat-Nachricht/einem Kommentar → 3 Vorschläge, kein E-Mail-/Schreibmodus
      const chatHelp = !dictation && isChatReplyHelp(lastUser);
      const writing = !dictation && !chatHelp && isWriteRequest(lastUser);
      if (writing) log('Schreibauftrag (Textkarte)');
      const remQ = isReminderQuestion(lastUser);
      const newsQ = isNewsQuestion(lastUser);
      const historyQ = isHistoryQuestion(lastUser);
      const [newsData, historyData] = await Promise.all([
        newsQ || morning ? news.headlines() : Promise.resolve(null),
        historyQ ? news.onThisDay() : Promise.resolve(undefined)
      ]);
      const newsCtx = newsData ? newsForPrompt(newsData, morning ? 3 : 6) : '';
      const historyCtx = historyData !== undefined ? historyForPrompt(historyData) : '';
      // Offline (lokales Modell): Nachrichten/Geschichte direkt aus den Quellen – sofort und ohne Erfundenes
      if (!routine && newsData && newsQ) offlineDirect = newsSpoken(newsData);
      else if (!routine && historyQ && historyData !== undefined) offlineDirect = historySpoken(historyData);
      if (newsCtx) log('Nachrichten für die Antwort verwendet');
      if (historyCtx) log('Wikipedia „An diesem Tag“ verwendet');
      const [wx, cal, mail, gs] = await Promise.all([
        weatherContext(lastUser, s, routine),
        calendarContext(lastUser, routine),
        mailContext(lastUser, routine || dictation),
        googleStatus()
      ]);
      const listQ = isListQuestion(lastUser);
      const parcelCtx = isParcelQuestion(lastUser) || routine ? parcelsForPrompt(parcels.open()) : '';
      const rem =
        routine || letter || remQ || listQ
          ? [
              remindersForPrompt(reminders.upcoming()),
              deadlineScanner.pending().length
                ? 'Mögliche Fristen aus E-Mails (noch NICHT bestätigt – nur erwähnen, der Benutzer kann sie links speichern):\n' +
                  deadlineScanner
                    .pending()
                    .slice(0, 5)
                    .map((f) => '- ' + findingText(f))
                    .join('\n')
                : '',
              evening ? doneTodayForPrompt(reminders.all()) : '',
              routine || listQ ? listsForPrompt(lists.all()) : ''
            ]
              .filter(Boolean)
              .join('\n')
          : '';
      // Vorschläge (Mail, Termin nur mit Google-Konto; Erinnerungen immer – lokal)
      // (beim Morgen-/Abend-Briefing keine ungefragten Vorschläge – nur wenn der Benutzer etwas eintragen/schreiben will)
      const act =
        dictation || WRITE_WORDS.test(lastUser) || (!routine && (letter || remQ || mail || cal)) ? actionInstructions(new Date(), gs.connected) : '';
      if (dictation) log('E-Mail diktieren');
      lowTemp = dictation;
      if (dictation && isReplyDictation(lastUser)) offlineDictation = { text: lastUser, connected: gs.connected };
      // Wort des Tages: im Morgen-Briefing und bei Nachfragen („Was heißt das Wort auf Persisch?“)
      const wordCtx = morning || /\bwort\b/i.test(lastUser) ? wordForPrompt(wordOfDay()) : '';
      // 0.58: Gedächtnis (Notizen) – damit Jarvis weiß, was der Inhaber ihm zum Merken gesagt hat
      const memCtx = s.memoryToAi && personal ? memoryForPrompt((await personal.get().catch(() => null))?.notes ?? []) : '';
      // 0.93: Auto-Gedächtnis – passende Fakten + Gesprächsausschnitte mit Datum
      const autoCtx = s.memoryToAi && s.autoMemory && autoMem ? autoMem.promptFor(lastUser) : '';
      // 0.61: aktive Rolle (Bewerbungs-Coach, Lehrer …)
      const roleObj = typeof req.role === 'string' ? ROLES.find((r) => r.id === req.role) : undefined;
      const roleCtx = roleObj ? roleInstruction(roleObj) : '';
      extra = [convoCtx, roleCtx, memCtx, autoCtx, dictation ? dictationInstructions(s.userName, lastUser, gs.connected) : '', wordCtx, parcelCtx, morning ? morningInstructions() : '', evening ? eveningInstructions() : '', newsCtx, historyCtx, letter ? letterInstructions() : '', chatHelp ? CHAT_REPLY_HELP : '', writing ? writeInstructions() : '', wx, cal, mail, rem, act].filter(Boolean).join('\n\n');
      if (morning) log('Morgen-Briefing');
      if (evening) log('Abend-Zusammenfassung');
      if (letter) log('Briefe-Hilfe');
      if (mail) log('Gmail-Daten für die Antwort verwendet');
      if (wx) log('Wetterdaten für die Antwort verwendet');
      if (cal) log('Kalenderdaten für die Antwort verwendet');
      let st = await aiStatus();
      // Kurz nach Start/Aufwachen: WLAN braucht oft ein paar Sekunden – erst warten, dann „kein Internet“ melden
      if (!st.online && s.aiMode !== 'offline' && recovery.recentlyWoke()) {
        log('Noch kein Internet nach Start/Aufwachen – warte bis 15 s');
        if (await recovery.waitOnline(15_000)) st = await aiStatus(true);
      }
      // Kein Gehirn erreichbar, aber Ollama installiert? → Ollama starten und neu prüfen
      if (!st.active && !st.ollama.reachable && (await ollamaReady(s)).reachable) st = await aiStatus();
      // 0.73: kein Internet + Frage braucht aktuelle Daten → merken und später automatisch nachholen
      const qKind: QueueKind | null =
        !st.online && !routine && !dictation && onlineQueue
          ? isWeatherQuestion(lastUser)
            ? 'wetter'
            : isMailQuestion(lastUser)
              ? 'mail'
              : newsQ && (!newsData || newsData.stale)
                ? 'nachrichten'
                : null
          : null;
      if (qKind && onlineQueue) {
        onlineQueue.add(lastUser, qKind);
        extra = [extra, QUEUED_NOTE].filter(Boolean).join('\n\n');
        if (offlineDirect) offlineDirect += ' Die neuesten hole ich nach, sobald wieder Internet da ist.';
        if (!st.active) {
          send({ requestId: id, type: 'route', provider: 'ollama', model: 'Jarvis' });
          onChunk(QUEUED_REPLY);
          send({ requestId: id, type: 'done', text: QUEUED_REPLY, provider: 'ollama', model: 'Jarvis' });
          return;
        }
      }
      if (!st.active) throw new ProviderError(st.message ?? 'Kein KI-Gehirn verfügbar.');

      if (st.active === 'ollama') {
        // 0.72: „Was ist Dekubitus?“ offline → passender Lexikon-Artikel als Hintergrund (nur für die lokale KI)
        const term = !offlineDirect && !offlineDictation ? definitionTerm(lastUser) : null;
        if (term && wiki.available()) {
          try {
            const hit = wiki.lookup(term);
            if (hit) extra = [extra, wikiForPrompt(hit)].filter(Boolean).join('\n\n');
          } catch (e) {
            log('Offline-Lexikon nicht lesbar:', (e as Error).message);
          }
        }
        await runOllama(st.ollama, st.message);
        return;
      }

      let groqRetries = 0;
      const runOnline = async (provider: ProviderId, notice?: string, modelOverride?: string, webSearch = false) => {
        // Gemini überlastet (429/5xx)? Erst andere kostenlose Gemini-Modelle versuchen, bevor es weitergeht
        const all = modelOverride ? [modelOverride] : provider === 'gemini' ? visionModels(s.models.gemini) : [s.models[provider]];
        // heute schon aufgebrauchte Gemini-Modelle gar nicht erst versuchen
        // heute schon aufgebrauchte oder zweimal hängende Modelle gar nicht erst versuchen (alle Anbieter)
        const models = modelOverride ? all : all.filter((m) => !quota.isExhausted(m));
        // 1.0.0 (Phase 5): API-Router – Tageslimit dieses Anbieters erreicht? Dann ehrlich überspringen (Ausweichkette übernimmt).
        if (!modelOverride && (await routerQuotaExhausted(provider))) {
          log(`Router: ${BRAIN_LABELS[provider]} heute am Tageslimit – übersprungen`);
          throw new ProviderError(`${BRAIN_LABELS[provider]}: Tageslimit erreicht (Router).`, 429, 'quota-day');
        }
        if (!models.length) {
          log(`${BRAIN_LABELS[provider]} übersprungen – heute aufgebraucht oder hängt`);
          throw new ProviderError(`${BRAIN_LABELS[provider]}: heute nicht verfügbar.`, 429, 'quota-day');
        }
        for (let i = 0; i < models.length; i++) {
          const model = models[i];
          send({ requestId: id, type: 'route', provider, model, notice: i ? `Gemini ist überlastet – ich nehme ${model}.` : notice });
          // Zeitlimit: kommt nach 40 s noch kein Wort, gilt das Modell als hängend → nächstes Modell / Ausweichen
          const local = new AbortController();
          const onUserAbort = () => local.abort();
          ctrl.signal.addEventListener('abort', onUserAbort);
          let timedOut = false;
          const watchdog = setTimeout(() => {
            if (!chunksSent) {
              timedOut = true;
              local.abort();
            }
          }, webSearch ? RESEARCH_FIRST_WORD_MS : ONLINE_FIRST_WORD_MS);
          try {
            const text = await registry[provider].chat({
              apiKey: await keyFor(provider, s),
              model,
              baseUrl: s.openaiBaseUrl,
              thinkingLevel: s.geminiThinking,
              system: systemPrompt(s.userName, new Date(), false, extra, !!req.voice, req.spokenLang) + (req.phone ? `\n${PHONE_NOTE}` : '') + (s.butlerStyle ? BUTLER_STYLE : s.talkStyle !== 'normal' ? TALK_STYLES[s.talkStyle] : '') + (webSearch ? '\nDu hast gerade Internetzugriff über die Websuche: suche nach aktuellen Informationen und nenne kurz die Quelle (Webseite).' : '') +
                (webSearch && TRAVEL_INFO.test(lastUser)
                  ? '\nBei Fahrplan, Verspätung, Mitnahme (Fahrrad, E-Scooter, Kinderwagen, Hund) oder Barrierefreiheit (Rollator, Rollstuhl, Aufzug): nur Angaben aus offiziellen Quellen (Verkehrsbetrieb, Deutsche Bahn, Verkehrsverbund), Quelle mit Namen nennen und im Fenster verlinken. Regeln unterscheiden sich je nach Zug, Linie und Betrieb – sag am Ende kurz, dass man es vor der Fahrt dort prüfen soll. Nichts erfinden; findest du nichts Offizielles, sag das.'
                  : ''),
              messages: msgs,
              webSearch,
              signal: local.signal,
              onChunk
            });
            hangCount.delete(model);
            void routerRecord(provider); // 1.0.0 (Phase 5): Anfrage ins Router-Tages-Ledger zählen
            send({ requestId: id, type: 'done', text, provider, model });
            return;
          } catch (caught) {
            let err = caught;
            if (timedOut && !ctrl.signal.aborted) {
              log(`${BRAIN_LABELS[provider]} ${model} antwortet nicht (${ONLINE_FIRST_WORD_MS / 1000} s)`);
              err = new ProviderError(`${BRAIN_LABELS[provider]}: keine Antwort nach ${ONLINE_FIRST_WORD_MS / 1000} Sekunden.`, 504, 'timeout');
              const n = (hangCount.get(model) ?? 0) + 1;
              hangCount.set(model, n);
              if (n >= 2) {
                quota.markExhausted(model);
                log(`${BRAIN_LABELS[provider]} ${model}: hängt wiederholt – heute übersprungen`);
              }
            }
            const stt = (err as ProviderError)?.status ?? -1;
            const overloaded = stt === 429 || stt >= 500;
            if (provider === 'gemini' && stt === 429 && isDailyQuotaError(`${errMsg(err)} ${(err as ProviderError)?.detail ?? ''}`)) {
              quota.markExhausted(model);
              log(`Gemini ${model}: Tageskontingent aufgebraucht – bis zum Zurücksetzen übersprungen`);
            }
            // P2: Groq kurz überlastet (Grenze pro Minute) → einmal warten und nochmal, statt zur langsamen Offline-KI
            // Stufe 4: bis zu zweimal warten (Groq-Grenze pro Minute), bevor Jarvis ausweicht
            if (provider === 'groq' && stt === 429 && !chunksSent && groqRetries < 2 && !ctrl.signal.aborted) {
              const wait = groqRetryMs(`${errMsg(err)} ${(err as ProviderError)?.detail ?? ''}`, GROQ_RETRY_MAX_MS);
              if (wait !== null) {
                groqRetries++;
                log(`Groq: zu viele Anfragen – warte ${(wait / 1000).toFixed(1)} s und versuche es nochmal`);
                send({ requestId: id, type: 'route', provider, model, notice: `Groq ist kurz ausgelastet – ich warte ${Math.ceil(wait / 1000)} Sekunden …` });
                await new Promise<void>((resolve) => {
                  const t = setTimeout(resolve, wait);
                  ctrl.signal.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true });
                });
                if (ctrl.signal.aborted) throw err;
                i--;
                continue;
              }
            }
            if (!overloaded || chunksSent || i === models.length - 1) throw err;
            log(`Gemini ${model} überlastet (${stt}) – versuche ${models[i + 1]}`);
          } finally {
            clearTimeout(watchdog);
            ctrl.signal.removeEventListener('abort', onUserAbort);
          }
        }
      };

      // Ausweichkette: gewähltes Online-Gehirn → Gemini → Groq → Ollama
      const geminiReady = !!(await secrets.get('gemini'));
      const groqReady = s.cloudFallback && !!(await secrets.get('groq'));
      // Kostenlose Zusatz-Anbieter: nur die mit Schlüssel, nur wenn „Ausweichen“ eingeschaltet ist
      const extraReady: ProviderId[] = [];
      if (s.cloudFallback) {
        const withKey: string[] = [];
        for (const fp of FREE_PROVIDER_IDS) if (await secrets.get(fp)) withKey.push(fp);
        // 1.0.0 (Phase 5): Reihenfolge der Zusatz-Anbieter nach der Router-Kette fürs Profil „chat“
        const chain = routerChain('chat');
        extraReady.push(...fallbackOrder(withKey).sort((x, y) => (chain.indexOf(x) === -1 ? 99 : chain.indexOf(x)) - (chain.indexOf(y) === -1 ? 99 : chain.indexOf(y))));
      }
      let failed: BrainId = st.active;
      const tried: BrainId[] = [st.active];
      let lastErr: unknown;
      // Internet-Recherche: Groq mit eingebauter Websuche (wenn ein Groq-Schlüssel da ist)
      // (unabhängig vom Schalter „Groq als Ausweich-Gehirn“ – nur ein Groq-Schlüssel ist nötig)
      if (isResearchRequest(lastUser) && (await secrets.get('groq')) && s.aiMode !== 'offline' && (await connectivity.isOnline(true))) {
        try {
          log('Internet-Recherche über Groq-Websuche');
          await runOnline('groq', 'Ich suche im Internet …', GROQ_RESEARCH_MODEL, true);
          return;
        } catch (err) {
          log('Recherche fehlgeschlagen:', errMsg(err));
          if (chunksSent) throw err;
        }
      }
      try {
        await runOnline(st.active, st.message);
        return;
      } catch (err) {
        lastErr = err;
      }
      const reasons: string[] = [];
      for (;;) {
        const pe = lastErr as ProviderError;
        if (pe?.status === 0) connectivity.markOffline();
        const next = nextBrain({
          mode: s.aiMode,
          failed,
          tried,
          err: pe,
          chunksSent,
          geminiReady,
          groqReady,
          extraReady,
          online: await connectivity.isOnline(true)
        });
        if (!next) {
          // Alle Ausweichwege versucht: alle Gründe nennen, damit klar ist, welcher Schlüssel kaputt ist
          if (reasons.length) throw new ProviderError(`${reasons.join(' · ')} · ${errMsg(lastErr)}`, pe?.status);
          throw lastErr;
        }
        const why = isAuthError(pe)
          ? `${BRAIN_LABELS[failed]}-Schlüssel ist ungültig oder abgelaufen (bitte unter ⚙ API-Schlüssel prüfen)`
          : `${BRAIN_LABELS[failed]} ist gerade nicht verfügbar (${pe.status === 429 ? 'Kontingent aufgebraucht' : pe.status === 0 ? 'keine Verbindung' : 'Störung'})`;
        reasons.push(why);
        log(`Ausweichen ${failed} → ${next}:`, errMsg(lastErr));
        tried.push(next);
        if (next !== 'ollama') {
          try {
            await runOnline(next, `${why} – ich antworte über ${BRAIN_LABELS[next]}.`);
            return;
          } catch (err) {
            failed = next;
            lastErr = err;
            continue;
          }
        }
        const ost = await ollamaReady(s);
        const local = decideRoute({ mode: 'offline', online: false, onlineProvider: s.provider, onlineKey: false, ollama: ost });
        if (!local.brain) throw new ProviderError(`${errMsg(lastErr)} Automatischer Wechsel nicht möglich: ${local.message}`);
        // Stufe 4: Automatisches Ausweichen nur, wenn die Offline-KI realistisch antworten kann.
        // Gemessen 26.11.: 0,3 GB frei bei 3,6 GB Bedarf → nach 60 s noch kein Wort. Dann lieber ehrlich sagen, was los ist.
        const offlineBlock = offlineTooSlow(ost, os.freemem());
        if (offlineBlock) {
          log(`Ausweichen auf Ollama übersprungen: ${offlineBlock}`);
          throw new ProviderError(
            `Die Online-KI ist gerade überlastet (${reasons.join(' · ')}). Offline antworte ich jetzt nicht, weil ${offlineBlock} – das würde Minuten dauern. Bitte versuch es in einer Minute noch einmal.`,
            503,
            'offline-low-ram'
          );
        }
        await runOllama(ost, `${why} – ich antworte offline.`);
        return;
      }
    } catch (err) {
      log('Chat-Fehler:', errMsg(err), (err as ProviderError)?.detail ?? '');
      send({ requestId: req.requestId, type: 'error', message: errMsg(err) });
    } finally {
      running.delete(req.requestId);
    }
  });

  ipcMain.handle('chat:abort', (_e, id: string) => {
    running.get(id)?.abort();
  });

  // Zweimal Klatschen erkannt → Fenster nach vorne holen
  ipcMain.handle('app:summon', (_e, source: unknown) => {
    // 0.48: richtige Ursache ins Protokoll (vorher stand bei jedem Wecken „Klatschen“)
    log(source === 'klatschen' ? 'Aufgeweckt (Klatschen)' : source === 'wort' ? 'Aufgeweckt („Hey Jarvis“)' : 'Fenster geholt');
    showWindow();
  });
  ipcMain.handle('app:visible', () => !!win?.isVisible() && !win.isMinimized());

  ipcMain.handle('weather:get', (_e, force: unknown) =>
    wrap(async () => {
      const s = store.getSettings();
      return s.weatherPlace ? weather.get(s.weatherPlace, force === true) : null;
    })
  );
  ipcMain.handle('weather:search', (_e, name: unknown) =>
    wrap(async () => {
      if (typeof name !== 'string' || name.length > 100) throw new Error('Ungültiger Ortsname.');
      return weather.search(name);
    })
  );

  ipcMain.handle('calendar:get', async (_e, force: unknown): Promise<CalendarInfo> => {
    try {
      const own = await localCalEvents();
      const r = await calendar.upcoming(force === true).catch((e) => ({ error: errMsg(e) }) as const);
      if (r && 'error' in r) return { connected: true, events: own, error: r.error };
      const events = [...(r?.events ?? []), ...own].sort((a, b) => a.start - b.start);
      return r ? { connected: true, ...r, events } : { connected: own.length > 0, events };
    } catch (e) {
      return { connected: true, events: [], error: errMsg(e) };
    }
  });
  ipcMain.handle('calendar:set', (_e, url: unknown) =>
    wrap(async (): Promise<CalendarInfo> => {
      if (typeof url !== 'string' || !validIcsUrl(url)) {
        throw new Error('Bitte die „Privatadresse im iCal-Format“ aus Google Kalender einfügen (beginnt mit https://).');
      }
      await secrets.set('calendar_ics', url.trim());
      calendar.clear();
      try {
        const r = await calendar.upcoming(true);
        log('Kalender verbunden');
        return { connected: true, ...r! };
      } catch (e) {
        // ungültige Adresse nicht behalten
        secrets.delete('calendar_ics');
        throw e;
      }
    })
  );
  // ---------- Google-Konto ----------
  ipcMain.handle('google:status', () => googleStatus());
  ipcMain.handle('google:setClient', (_e, id: unknown, secret: unknown) =>
    wrap(async () => {
      const c = { id: String(id ?? '').trim(), secret: String(secret ?? '').trim() };
      if (!validClient(c)) throw new Error('Bitte Client-ID (endet auf .apps.googleusercontent.com) und Client-Schlüssel aus dem Google-Cloud-Projekt einfügen.');
      await secrets.set('google_client', JSON.stringify(c));
      log('Google-Zugangsdaten gespeichert');
      return googleStatus();
    })
  );
  ipcMain.handle('google:connect', () =>
    wrap(async () => {
      const c = await readJsonSecret<GoogleClient>('google_client');
      if (!c) throw new Error('Zuerst Client-ID und Client-Schlüssel speichern.');
      const { verifier, challenge } = pkce();
      const state = crypto.randomUUID();
      const wait = await waitForCode(state);
      await shell.openExternal(authUrl(c, wait.redirectUri, challenge, state));
      const code = await wait.code;
      const token = await gauth.exchange(c, code, verifier, wait.redirectUri);
      await secrets.set(googleTokenName(), JSON.stringify(token));
      try {
        token.email = await gmail.email();
        await secrets.set(googleTokenName(), JSON.stringify(token));
      } catch (e) {
        log('E-Mail-Adresse nicht abrufbar:', errMsg(e));
      }
      // 0.99: aktiven Mail-Slot als verbunden markieren (nur Anzeige; Token bleibt im Tresor)
      try {
        const slotId = activeMailSlotId();
        if (slotId && mailAccountsStore) mailAccountsStore.markConnected(slotId, token.email ?? null);
      } catch { /* Anzeige ist Nebensache */ }
      mailCache = null;
      log('Google-Konto verbunden');
      showWindow();
      return googleStatus();
    })
  );
  ipcMain.handle('google:disconnect', async () => {
    await gauth.revoke();
    // 0.99: nur den aktiven Slot als getrennt markieren
    try {
      const slotId = activeMailSlotId();
      if (slotId && mailAccountsStore) mailAccountsStore.markConnected(slotId, null);
    } catch { /* Anzeige ist Nebensache */ }
    mailCache = null;
    log('Google-Konto getrennt (Zugriff bei Google widerrufen)');
    return googleStatus();
  });
  ipcMain.handle('mail:get', (_e, force: unknown) => mailInfo(force === true));
  // Wird NUR von der Aktions-Karte (Klick) oder nach einem gesprochenen „Ja“ aufgerufen.
  // F1a: läuft über das Fähigkeiten-Register → 🟡 Klick oder „Ja“, 🔴 (Senden) NUR Klick; jede Aktion im Protokoll.
  ipcMain.handle('action:run', (_e, raw: unknown, mode: unknown, via: unknown) =>
    wrap(async () => {
      const a = validateAction(raw);
      if (!a) throw new Error('Ungültige Aktion – nichts ausgeführt.');
      // 0.43: Kontakt → verschlüsselt speichern (lokal, nach Klick oder „Ja“)
      if (a.typ === 'kontakt') {
        const c = await personal.saveContact({ name: a.name, relation: a.beziehung, phone: a.telefon, email: a.email, emergency: a.notfall });
        log(`Kontakte: gespeichert (${c.emergency ? 'Notfallkontakt' : 'Kontakt'})`);
        return `Kontakt ${c.name} gespeichert${c.emergency ? ' – als Notfallkontakt' : ''}.`;
      }
      // 0.43: Termin im eigenen Jarvis-Kalender + Erinnerung 30 Minuten vorher
      if (a.typ === 'termin' && mode === 'local') {
        const ev = await personal.addEvent(a.titel, a.start.slice(0, 16), a.ort);
        const at = Date.parse(ev.start.length === 10 ? ev.start + 'T09:00' : ev.start);
        if (Number.isFinite(at) && at - 30 * 60_000 > Date.now()) reminders.add(`Termin: ${ev.title}`, at - 30 * 60_000);
        log('Kalender: eigener Termin gespeichert');
        return `Termin ${ev.title} eingetragen. Ich erinnere dich eine halbe Stunde vorher.`;
      }
      const id = a.typ === 'email' ? (mode === 'send' ? 'mail_senden' : 'mail_entwurf') : a.typ === 'erinnerung' ? 'erinnerung_speichern' : 'termin_eintragen';
      // ohne Angabe gilt die schwächere Bestätigung (Stimme) – Senden geht dann nicht
      const confirmation = via === 'klick' ? 'klick' : 'stimme';
      const r = await skills.run(id, { aktion: a, modus: mode }, 'ki', confirmation);
      if (r.status !== 'ausgefuehrt') throw new Error(r.text.replace(/^⚠\s*/, ''));
      return r.text;
    })
  );

  // ---------- 0.46: Wunschliste (für Claude Code, nicht verschlüsselt, keine Geheimnisse) ----------
  const wishFile = () => path.join(app.getPath('userData'), 'wuensche.md');
  ipcMain.handle('wishes:add', (_e, text: unknown) =>
    wrap(async () => {
      const t = typeof text === 'string' ? text.trim() : '';
      if (t.length < 3) throw new Error('Der Wunsch ist zu kurz.');
      const f = wishFile();
      if (!fs.existsSync(f)) fs.writeFileSync(f, WISH_FILE_HEADER, 'utf8');
      fs.appendFileSync(f, wishLine(t) + '\n', 'utf8');
      log('Wunschliste: neuer Wunsch');
    })
  );
  ipcMain.handle('wishes:list', () => {
    try {
      return fs.readFileSync(wishFile(), 'utf8').split(/\r?\n/).filter((l) => l.startsWith('- ')).map((l) => l.slice(2));
    } catch {
      return [];
    }
  });

  // ---------- 0.43: Kontakte, Notizen, eigener Kalender ----------
  ipcMain.handle('personal:get', () => personal.get().then((d) => ({ contacts: d.contacts, notes: d.notes, events: d.events })));
  ipcMain.handle('contacts:save', (_e, c: unknown) => wrap(() => personal.saveContact(c)));
  ipcMain.handle('contacts:remove', (_e, id: unknown) => wrap(async () => (typeof id === 'string' ? personal.removeContact(id) : undefined)));
  // Anrufen: Windows „Smartphone-Link“ (tel:) – der Anruf startet erst nach Klick dort; im Test nur protokolliert
  ipcMain.handle('contacts:call', (_e, id: unknown) =>
    wrap(async () => {
      const c = (await personal.get()).contacts.find((x) => x.id === id);
      if (!c?.phone || !/^\+?\d{6,15}$/.test(c.phone)) throw new Error('Für diesen Kontakt ist keine Nummer gespeichert.');
      if (process.env.JARVIS_SMOKE === '1') return void log('Kontakte: Anruf im Test nur protokolliert');
      log('Kontakte: Anruf über Windows geöffnet');
      await shell.openExternal('tel:' + c.phone);
    })
  );
  // 0.95: Notfall-Anruf (112 oder Vertrauensperson) über Windows/Handy öffnen – nur nach Knopf-Klick in der Notfall-Ansicht.
  // Jarvis wählt nie von selbst; die Nummer wird hier streng geprüft. Im Testmodus wird nichts geöffnet.
  ipcMain.handle('emergency:dial', (_e, number: unknown) =>
    wrap(async () => {
      const num = typeof number === 'string' ? number.replace(/[\s/-]/g, '') : '';
      if (!/^\+?\d{3,15}$/.test(num)) throw new Error('Diese Nummer kann ich nicht anrufen. Bitte selbst wählen.');
      if (process.env.JARVIS_SMOKE === '1') {
        log('Notfall-Anruf im Test nur protokolliert');
        return 'Testmodus: Es wurde nichts angerufen.';
      }
      log('Notfall: Anruf über Windows geöffnet');
      await shell.openExternal('tel:' + num);
      return num === '112' ? 'Der Anruf an die 112 wurde geöffnet – bitte auf dem Handy bestätigen und mit der Leitstelle sprechen.' : 'Der Anruf wurde geöffnet – bitte auf dem Handy bestätigen.';
    })
  );
  // E-Mail: nur als Entwurf im Mailprogramm öffnen – gesendet wird dort per Klick
  ipcMain.handle('contacts:mail', (_e, id: unknown, emergency: unknown) =>
    wrap(async () => {
      const c = (await personal.get()).contacts.find((x) => x.id === id);
      if (!c?.email) throw new Error('Für diesen Kontakt ist keine E-Mail gespeichert.');
      const subj = emergency === true ? 'Notfall – bitte melde dich' : '';
      const body = emergency === true ? 'Hallo, ich brauche Hilfe. Bitte ruf mich an oder melde dich sofort.' : '';
      if (process.env.JARVIS_SMOKE === '1') return void log('Kontakte: E-Mail-Entwurf im Test nur protokolliert');
      log('Kontakte: E-Mail-Entwurf geöffnet');
      await shell.openExternal(`mailto:${encodeURIComponent(c.email).replace(/%40/g, '@')}?subject=${encodeURIComponent(subj)}&body=${encodeURIComponent(body)}`);
    })
  );
  ipcMain.handle('notes:add', (_e, text: unknown) => wrap(() => personal.addNote(String(text ?? ''))));
  ipcMain.handle('notes:remove', (_e, id: unknown) => wrap(async () => (typeof id === 'string' ? personal.removeNote(id) : undefined)));
  ipcMain.handle('notes:clear', () => wrap(() => personal.clearNotes()));
  ipcMain.handle('events:remove', (_e, id: unknown) => wrap(async () => (typeof id === 'string' ? personal.removeEvent(id) : undefined)));

  // ---------- Nachrichten ----------
  ipcMain.handle('news:get', (_e, force: unknown) => news.headlines(force === true));
  ipcMain.handle('news:open', (_e, link: unknown) => {
    // nur echte tagesschau.de-Adressen öffnen
    if (typeof link === 'string' && /^https:\/\/www\.tagesschau\.de\/[\w\-./~%]*$/.test(link)) return shell.openExternal(link);
  });

  // ---------- Aufgaben- und Einkaufsliste (lokal) ----------
  const isList = (l: unknown): l is ListName => l === 'aufgaben' || l === 'einkauf';
  ipcMain.handle('lists:get', () => lists.all());
  ipcMain.handle('lists:add', (_e, l: unknown, text: unknown) => {
    if (isList(l) && typeof text === 'string' && text.trim()) lists.add(l, [text.trim()]);
    return lists.all();
  });
  ipcMain.handle('lists:toggle', (_e, id: unknown, done: unknown) => {
    if (typeof id === 'string') lists.setDone(id, done === true);
    return lists.all();
  });
  ipcMain.handle('lists:remove', (_e, id: unknown) => {
    if (typeof id === 'string') lists.remove(id);
    return lists.all();
  });
  ipcMain.handle('lists:clearDone', (_e, l: unknown) => {
    if (isList(l)) lists.clear(l, true);
    return lists.all();
  });
  // ---------- F1a: Fähigkeiten-Register ----------
  // Die bisherigen Satzbefehle laufen jetzt über das Register (gleiche Reihenfolge, gleiches Verhalten),
  // dazu geprüfte Eingaben, Sicherheitsstufe, Abbruch (Esc/„Stopp“) und das Aktionsprotokoll (aktionen.jsonl).
  skills = new SkillRegistry(new ActionLog(path.join(app.getPath('userData'), 'aktionen.jsonl')), (...a) => log(...a));
  const SATZ: Record<string, ParamSpec> = { satz: { typ: 'text', max: 500, pflicht: true } };
  skills.register({
    id: 'programm_oeffnen',
    titel: 'Programm öffnen',
    beschreibung: 'Öffnet ein Programm aus dem Windows-Startmenü (z. B. Word, Chrome, Editor).',
    stufe: 'gruen',
    offline: true,
    eingaben: SATZ,
    beispiele: ['Öffne Word', 'Starte Chrome'],
    // „Öffne Word“ – sofort, ohne KI (auch die Antwort auf „Welches meinst du?“)
    match: (satz) => (appLauncher.mightHandle(satz) ? { satz } : null),
    run: async ({ satz }) => {
      const r = await appLauncher.handleDetailed(String(satz));
      if (!r) return null;
      return { ok: r.kind === 'opened' || r.kind === 'ask' || r.kind === 'cancel', say: r.text, info: { ergebnis: r.kind, ...(r.app ? { programm: r.app } : {}) } };
    }
  });
  skills.register({
    id: 'pakete',
    titel: 'Pakete verfolgen',
    beschreibung: 'Zeigt Sendungen, nimmt Sendungsnummern auf oder markiert Pakete als angekommen.',
    stufe: 'gruen',
    offline: false,
    eingaben: SATZ,
    beispiele: ['Wo ist mein Paket?'],
    match: (satz) => (parseParcelCommand(satz) ? { satz } : null),
    run: async ({ satz }) => {
      const pc = parseParcelCommand(String(satz));
      if (!pc) return null;
      if (pc.op === 'show') await scanParcels().catch(() => undefined);
      log('Paket:', pc.op);
      return { ok: true, say: parcels.run(pc, openParcelPage), info: { art: pc.op } };
    }
  });
  skills.register({
    id: 'dateien_suchen',
    titel: 'Dateien suchen',
    beschreibung: 'Sucht Dateien auf dem Laptop über die Windows-Suche (Wörter und Dateityp).',
    stufe: 'gruen',
    offline: true,
    eingaben: SATZ,
    beispiele: ['Such meinen Mietvertrag'],
    match: (satz) => (!isDeadlineScanRequest(satz) && parseDocSearch(satz) ? { satz } : null),
    run: async ({ satz }) => {
      const dq = parseDocSearch(String(satz));
      if (!dq) return null;
      try {
        let hits = await docSearch.search(dq);
        // P4: mehrere Suchwörter und nichts gefunden → zweiter Versuch nur mit dem wichtigsten (längsten) Wort
        if (!hits.length && dq.terms.length > 1) {
          const main = [...dq.terms].sort((a, b) => b.length - a.length)[0];
          log('Dokumentsuche: 0 Treffer mit allen Wörtern – zweiter Versuch mit einem Wort');
          const again = await docSearch.search({ ...dq, terms: [main] });
          if (again.length) {
            hits = again;
            dq.terms = [main];
          }
        }
        log(`Dokumentsuche: ${hits.length} Treffer (Suchwörter: ${dq.terms.length})`);
        win?.webContents.send('docs:results', { query: dq.terms.join(' ') || dq.exts.join(' '), hits });
        return { ok: true, say: docsSpoken(dq, hits), info: { treffer: hits.length } };
      } catch (e) {
        return { ok: false, say: 'Die Windows-Suche hat gerade nicht geklappt: ' + errMsg(e) };
      }
    }
  });
  skills.register({
    id: 'fristen_in_mails',
    titel: 'Fristen in Mails finden',
    beschreibung: 'Durchsucht die Mails der letzten 60 Tage nach Fristen (nur lesen).',
    stufe: 'gruen',
    offline: false,
    eingaben: SATZ,
    beispiele: ['Hab ich Fristen in meinen Mails?'],
    match: (satz) => (isDeadlineScanRequest(satz) ? { satz } : null),
    run: async (): Promise<SkillOutcome> => {
      try {
        const r = await scanDeadlines(false);
        if (!r.connected)
          return { ok: false, say: 'Dafür muss dein Google-Konto verbunden sein (⚙ Einstellungen → Allgemein → Google-Konto). Briefe als PDF oder Foto kann ich aber jederzeit mit „📄 Brief“ prüfen.', info: { google: false } };
        const pending = deadlineScanner.pending();
        if (!pending.length) return { ok: true, say: 'Ich habe deine Mails der letzten 60 Tage durchgesehen und keine offenen Fristen gefunden.', info: { fristen: 0 } };
        return {
          ok: true,
          say: [
            `Ich habe ${pending.length === 1 ? 'eine mögliche Frist' : `${pending.length} mögliche Fristen`} in deinen Mails gefunden:`,
            ...pending.slice(0, 5).map((f) => '• ' + findingText(f)),
            'Links unter „FRISTEN AUS MAILS“ kannst du sie speichern oder ignorieren.'
          ].join('\n'),
          info: { fristen: pending.length }
        };
      } catch (e) {
        return { ok: false, say: 'Die Mails konnte ich gerade nicht durchsuchen: ' + errMsg(e) };
      }
    }
  });
  skills.register({
    id: 'wort_des_tages',
    titel: 'Wort des Tages',
    beschreibung: 'Nennt und erklärt das deutsche Wort des Tages.',
    stufe: 'gruen',
    offline: true,
    eingaben: SATZ,
    beispiele: ['Was ist das Wort des Tages?'],
    match: (satz) => (isWordQuestion(satz) ? { satz } : null),
    run: async () => {
      log('Wort des Tages');
      return { ok: true, say: wordSpoken(wordOfDay()) };
    }
  });
  skills.register({
    id: 'liste',
    titel: 'Aufgaben- und Einkaufsliste',
    beschreibung: 'Setzt Dinge auf die Aufgaben- oder Einkaufsliste, zeigt sie oder hakt ab (nur lokal).',
    stufe: 'gruen',
    offline: true,
    eingaben: SATZ,
    beispiele: ['Setz Milch auf die Einkaufsliste'],
    match: (satz) => (parseListCommand(satz) ? { satz } : null),
    run: async ({ satz }) => {
      const cmd = parseListCommand(String(satz));
      if (!cmd) return null;
      const reply = lists.run(cmd);
      log('Liste:', cmd.op, cmd.list ?? '');
      return { ok: true, say: reply, info: { art: cmd.op, liste: cmd.list ?? '' } };
    }
  });
  // KI-Vorschläge (Karten): werden NUR nach Bestätigung ausgeführt – 🟡 Klick oder „Ja“, 🔴 nur Klick
  const AKTION: Record<string, ParamSpec> = { aktion: { typ: 'objekt', pflicht: true }, modus: { typ: 'auswahl', werte: ['send', 'draft', 'add', 'save'], pflicht: true } };
  const runCardAction = async (a: JarvisAction, mode: string): Promise<SkillOutcome> => {
    if (a.typ === 'email') {
      if (mode !== 'send' && mode !== 'draft') throw new Error('Ungültige Auswahl.');
      let threadId: string | undefined;
      let inReplyTo: string | undefined;
      let subject = a.betreff;
      if (a.antwortAuf) {
        const orig = (await gmail.read(a.antwortAuf)).item;
        threadId = orig.threadId;
        inReplyTo = orig.messageId;
        if (!/^re:/i.test(subject)) subject = `Re: ${orig.subject}`;
      }
      // 0.81: formatiert (fett, Listen, Links) + Signatur aus den Einstellungen
      const o = { to: a.an, subject, body: a.text, threadId, inReplyTo, formatted: true, signature: cleanSignature(store.getSettings().mailSignature) };
      if (mode === 'send') await gmail.send(o);
      else await gmail.draft(o);
      mailCache = null;
      log(mode === 'send' ? 'E-Mail gesendet (nach Bestätigung)' : 'E-Mail-Entwurf gespeichert (nach Bestätigung)');
      return { ok: true, say: mode === 'send' ? `E-Mail an ${a.an} gesendet.` : 'Entwurf in Gmail gespeichert.' };
    }
    if (a.typ === 'erinnerung') {
      if (mode !== 'save') throw new Error('Ungültige Auswahl.');
      const due = parseLocal(a.wann);
      if (!Number.isFinite(due)) throw new Error('Ungültiger Zeitpunkt.');
      const repeat = actionRepeat(a);
      const r = reminders.add(a.text, due, a.frist ? 'frist' : 'erinnerung', Date.now(), { repeat, category: a.art });
      // P3: erst bestätigen, wenn die Erinnerung wirklich in der Datei steht (neu einlesen)
      if (!reminders.verifySaved(r.id)) {
        log('FEHLER Erinnerung nach dem Speichern nicht in der Datei gefunden');
        throw new Error('Die Erinnerung konnte NICHT gespeichert werden. Bitte noch einmal versuchen.');
      }
      log(r.kind === 'frist' ? 'Frist gespeichert' : repeat ? `Wiederkehrende Erinnerung gespeichert (${repeatText(repeat)})` : 'Erinnerung gespeichert');
      const label = r.kind === 'frist' ? 'Frist' : r.category === 'medikament' ? 'Medikamenten-Erinnerung' : r.category === 'wasser' ? 'Trink-Erinnerung' : 'Erinnerung';
      return { ok: true, say: `${label} gespeichert: ${repeat ? `${repeatText(repeat)}, zuerst ` : ''}${whenText(r.due)}${r.kind === 'frist' ? ' (Vorwarnung einen Tag vorher)' : ''}.`, info: { art: r.kind, wiederholt: !!repeat } };
    }
    if (mode !== 'add' || a.typ !== 'termin') throw new Error('Ungültige Auswahl.');
    await gcal.insert({ title: a.titel, start: a.start, end: a.ende, location: a.ort, allDay: a.ganztags });
    calendar.clear();
    log('Kalendertermin eingetragen (nach Bestätigung)');
    return { ok: true, say: `Termin „${a.titel}“ eingetragen.` };
  };
  const cardSkill = (id: string, titel: string, beschreibung: string, stufe: 'gelb' | 'rot', typ: JarvisAction['typ'], modes: string[]) =>
    skills.register({
      id,
      titel,
      beschreibung,
      stufe,
      offline: typ === 'erinnerung',
      eingaben: AKTION,
      beispiele: [],
      run: async ({ aktion, modus }) => {
        const a = validateAction(aktion);
        if (!a || a.typ !== typ || !modes.includes(String(modus))) throw new Error('Ungültige Aktion – nichts ausgeführt.');
        return runCardAction(a, String(modus));
      }
    });
  cardSkill('erinnerung_speichern', 'Erinnerung speichern', 'Speichert eine vorgeschlagene Erinnerung (lokal).', 'gelb', 'erinnerung', ['save']);
  cardSkill('termin_eintragen', 'Termin eintragen', 'Trägt einen vorgeschlagenen Termin in den Google-Kalender ein.', 'gelb', 'termin', ['add']);
  cardSkill('mail_entwurf', 'E-Mail-Entwurf speichern', 'Speichert eine vorgeschlagene E-Mail als Entwurf in Gmail.', 'gelb', 'email', ['draft']);
  cardSkill('mail_senden', 'E-Mail senden', 'Sendet eine vorgeschlagene E-Mail – nur nach Klick.', 'rot', 'email', ['send']);

  ipcMain.handle('skills:cancel', () => skills.cancelAll());
  ipcMain.handle('quick:answer', async (_e, text: unknown) => {
    if (typeof text !== 'string') return null;
    const r = await skills.trySentence(text);
    return r ? r.text : null;
  });

  // ---------- Pakete ----------
  ipcMain.handle('parcels:list', () => parcels.open());
  ipcMain.handle('parcels:add', (_e, text: unknown, label: unknown) =>
    wrap(async () => {
      const found = typeof text === 'string' ? findTrackingNumbers(text + ' Paket') : [];
      if (!found.length) throw new Error('Das sieht nicht nach einer Sendungsnummer aus.');
      for (const f of found) parcels.add(f.carrier, f.number, typeof label === 'string' ? label : '', 'hand');
      return parcels.open();
    })
  );
  ipcMain.handle('parcels:open', (_e, id: unknown) => {
    const p = typeof id === 'string' ? parcels.get(id) : undefined;
    if (p) openParcelPage(p);
  });
  ipcMain.handle('parcels:done', (_e, id: unknown) => {
    if (typeof id === 'string') parcels.setDone(id);
    return parcels.open();
  });
  ipcMain.handle('parcels:remove', (_e, id: unknown) => {
    if (typeof id === 'string') parcels.remove(id);
    return parcels.open();
  });

  // ---------- Fristen aus E-Mails ----------
  ipcMain.handle('deadlines:list', () => deadlineScanner.pending());
  ipcMain.handle('deadlines:ignore', (_e, id: unknown) => {
    if (typeof id === 'string') deadlineScanner.setStatus(id, 'ignoriert');
    return deadlineScanner.pending();
  });
  ipcMain.handle('deadlines:save', (_e, id: unknown) =>
    wrap(async () => {
      const f = typeof id === 'string' ? deadlineScanner.get(id) : undefined;
      if (!f || f.status !== 'neu') throw new Error('Dieser Vorschlag ist nicht mehr offen.');
      const label = `${KIND_LABEL[f.kind]}: ${f.subject}`.slice(0, 280);
      reminders.add(label, f.due, 'frist');
      // Kündigungen brauchen Vorlauf: zusätzlich 14 Tage vorher erinnern (wenn noch Zeit ist)
      const early = f.due - 14 * 86_400_000;
      if ((f.kind === 'kündigung' || f.kind === 'vertragsende' || f.kind === 'probeabo') && early > Date.now())
        reminders.add(`Kündigung vorbereiten – ${label}`, early, 'erinnerung');
      deadlineScanner.setStatus(f.id, 'gespeichert');
      log('Frist aus Mail gespeichert:', f.kind);
      return `Gespeichert: ${findingText(f)}${early > Date.now() && f.kind !== 'zahlung' && f.kind !== 'widerspruch' && f.kind !== 'frist' ? ' (dazu eine Erinnerung 14 Tage vorher)' : ''}.`;
    })
  );
  ipcMain.handle('deadlines:scan', () =>
    wrap(async () => {
      const r = await scanDeadlines(false);
      if (!r.connected) throw new Error('Dafür muss dein Google-Konto verbunden sein (⚙ Einstellungen → Allgemein).');
      return { found: r.fresh.length, pending: deadlineScanner.pending() };
    })
  );

  // ---------- Erinnerungen ----------
  ipcMain.handle('reminders:list', () => reminders.upcoming());
  ipcMain.handle('reminders:done', (_e, id: unknown) => {
    if (typeof id === 'string') reminders.markDone(id);
    return reminders.upcoming();
  });
  ipcMain.handle('reminders:remove', (_e, id: unknown) => {
    if (typeof id === 'string') reminders.remove(id);
    return reminders.upcoming();
  });

  // ---------- Briefe-Hilfe: Datei öffnen ----------
  const readLetter = async (file: string): Promise<LetterFile> => {
      const ext = path.extname(file).toLowerCase();
      const mime = LETTER_TYPES[ext];
      if (!mime) throw new Error('Dieser Dateityp wird nicht unterstützt (PDF, JPG, PNG, WEBP oder TXT).');
      const size = fs.statSync(file).size;
      if (size > LETTER_MAX_BYTES) throw new Error('Die Datei ist zu groß (höchstens 15 MB).');
      const name = path.basename(file);
      if (mime === 'text/plain') return { name, text: fs.readFileSync(file, 'utf8').slice(0, 30000) };
      // PDF/Foto: Gemini liest den Text (braucht Internet + Gemini-Schlüssel)
      const key = await secrets.get('gemini');
      if (!key) throw new Error('Zum Lesen von PDFs und Fotos braucht Jarvis einen Gemini-Schlüssel (⚙ API-Schlüssel). Textdateien gehen auch ohne.');
      if (store.getSettings().aiMode === 'offline') throw new Error('Im OFFLINE-Modus können nur Textdateien gelesen werden – PDFs/Fotos liest Gemini (online).');
      log('Brief wird von Gemini gelesen:', ext, Math.round(size / 1024) + ' KB');
      const text = await documentToText(netFetch, key, store.getSettings().models.gemini, fs.readFileSync(file), mime);
      return { name, text: text.slice(0, 30000) };
  };
  ipcMain.handle('letter:open', () =>
    wrap(async (): Promise<LetterFile | null> => {
      const pick = await dialog.showOpenDialog(win!, {
        title: 'Brief, PDF oder Foto öffnen',
        properties: ['openFile'],
        filters: [
          { name: 'Briefe (PDF, Foto, Text)', extensions: ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'txt'] }
        ]
      });
      if (pick.canceled || !pick.filePaths[0]) return null;
      return readLetter(pick.filePaths[0]);
    })
  );

  // ---------- Dokumente suchen (Windows-Suche) ----------
  ipcMain.handle('docs:open', (_e, id: unknown) =>
    wrap(async () => {
      const p = typeof id === 'string' ? docSearch.pathOf(id) : undefined;
      if (!p) throw new Error('Diese Datei ist nicht mehr in den Suchergebnissen – bitte neu suchen.');
      log('Dokument geöffnet:', path.extname(p));
      if (smoke) return;
      const err = await shell.openPath(p);
      if (err) throw new Error('Öffnen hat nicht geklappt: ' + err);
    })
  );
  ipcMain.handle('docs:reveal', (_e, id: unknown) => {
    const p = typeof id === 'string' ? docSearch.pathOf(id) : undefined;
    if (p && !smoke) shell.showItemInFolder(p);
  });
  ipcMain.handle('docs:explain', (_e, id: unknown) =>
    wrap(async () => {
      const p = typeof id === 'string' ? docSearch.pathOf(id) : undefined;
      if (!p) throw new Error('Diese Datei ist nicht mehr in den Suchergebnissen – bitte neu suchen.');
      return readLetter(p);
    })
  );

  ipcMain.handle('calendar:remove', () => {
    secrets.delete('calendar_ics');
    calendar.clear();
    log('Kalender getrennt');
  });

  // ---------- Kamera: Foto + Frage → Gemini (Ersatz: andere Gemini-Modelle, dann offline Ollama) ----------
  ipcMain.handle('camera:ask', (_e, jpeg: unknown, question: unknown) =>
    wrap(async () => {
      if (!store.getSettings().cameraEnabled) throw new Error('Die Kamera ist in Jarvis ausgeschaltet (⚙ Einstellungen → Allgemein → Kamera).');
      return askAboutPhoto(jpeg, question);
    })
  );
  // 0.90: Foto → KI (Gemini, sonst offline Ollama) – genutzt von der Laptop-Kamera und von Fotos, die das Handy schickt
  async function askAboutPhoto(jpeg: unknown, question: unknown): Promise<string> {
    {
      const s = store.getSettings();
      if (typeof jpeg !== 'string' || jpeg.length < 100 || jpeg.length > 12_000_000) throw new Error('Ungültiges Foto.');
      const q = (typeof question === 'string' && question.trim() ? question.trim() : 'Was siehst du auf diesem Bild?').slice(0, 1000);
      const system = `Du bist HABIBI JARVIS. ${s.userName} zeigt dir ein Kamerafoto. Antworte kurz, freundlich, auf Deutsch, in gesprochener Sprache (keine Listen). Erkenne keine Personen anhand ihres Gesichts.`;
      const reasons: string[] = [];
      // 1. Online: Gemini – bei Überlastung (429/5xx) nacheinander andere kostenlose Flash-Modelle
      const key = await secrets.get('gemini');
      if (!key) reasons.push('kein Gemini-Schlüssel');
      else if (s.aiMode === 'offline') reasons.push('OFFLINE-Modus');
      else if (!(await connectivity.isOnline(true))) reasons.push('kein Internet');
      else {
        for (const model of visionModels(s.models.gemini)) {
          try {
            log('Kamera-Foto an Gemini', model, '(einmalig, store:false)');
            return await askAboutFile(netFetch, key, model, Buffer.from(jpeg, 'base64'), 'image/jpeg', q, system);
          } catch (e) {
            const st = (e as ProviderError).status ?? -1;
            log('Kamera: Gemini', model, 'fehlgeschlagen:', (e as Error).message);
            if (!(st === 429 || st >= 500 || st === 404)) {
              reasons.push((e as Error).message);
              break;
            }
            reasons.push('Gemini überlastet');
          }
        }
      }
      // 2. Offline: lokales Modell mit Bildverständnis (qwen3.5 kann Bilder) – das Foto bleibt auf dem Laptop
      if (s.aiMode !== 'online') {
        try {
          log('Kamera-Foto an Ollama (lokal)', s.ollamaModel);
          const text = await ollama.chat({
            baseUrl: s.ollamaUrl,
            model: s.ollamaModel,
            numCtx: s.ollamaNumCtx,
            keepAliveMin: keepAliveFor(s),
            system,
            messages: [{ role: 'user', content: q }],
            images: [jpeg]
          });
          const why = [...new Set(reasons)].join(', ');
          return (why ? `(Offline erkannt – ${why}.) ` : '') + text.trim();
        } catch (e) {
          reasons.push((e as Error).message);
        }
      }
      throw new Error('Das Foto konnte nicht erkannt werden: ' + [...new Set(reasons)].join(' · '));
    }
  }

  // ---------- 0.59: Bildschirm-Hilfe – EIN Foto auf Befehl, Mauszeiger markiert, nichts gespeichert ----------
  ipcMain.handle('screen:ask', (_e, question: unknown) =>
    wrap(async () => {
      const s = store.getSettings();
      const q = (typeof question === 'string' && question.trim() ? question.trim() : 'Was ist auf meinem Bildschirm zu sehen?').slice(0, 1000);
      // 0.95: VOR dem Screenshot prüfen – Einstellung + Sperrliste am aktiven Fenster (Bank/Passwort/Anmelden/PIN/TAN).
      // Bei Treffer wird kein Foto gemacht. Ist Jarvis selbst vorne, zählt das nächste Fenster darunter.
      let activeTitle = '';
      try {
        const fg = await winHelper.foreground();
        activeTitle = fg?.title ?? '';
        const own = !fg || /habibi jarvis/i.test(activeTitle) || (fg as { pid?: number }).pid === process.pid;
        if (own) {
          const wins = await winHelper.windows().catch(() => []);
          const other = wins.find((w) => w.title && !/habibi jarvis/i.test(w.title));
          if (other) activeTitle = other.title;
        }
      } catch {
        activeTitle = '';
      }
      const gate = screenSeeDecision({ enabled: s.screenSeeEnabled !== false, title: activeTitle });
      if (!gate.ok) {
        log('Bildschirm-Sehen verweigert (Einstellung/Sperrliste) – kein Screenshot');
        throw new Error(gate.reason);
      }
      // Jarvis kurz ausblenden, damit sein Fenster nicht das Programm verdeckt
      const w = win && !win.isDestroyed() && win.isVisible() ? win : null;
      const cursor = screen.getCursorScreenPoint();
      const disp = screen.getDisplayNearestPoint(cursor);
      if (w) {
        w.hide();
        await new Promise((r) => setTimeout(r, 400));
      }
      let jpeg: Buffer;
      let size = { width: 0, height: 0 };
      try {
        const scale = Math.min(1, 1600 / disp.bounds.width);
        const tw = Math.round(disp.bounds.width * scale);
        const th = Math.round(disp.bounds.height * scale);
        const sources = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: tw, height: th } });
        const src = sources.find((x) => x.display_id === String(disp.id)) ?? sources[0];
        if (!src || src.thumbnail.isEmpty()) throw new Error('Das Bildschirmfoto hat nicht geklappt (Windows hat kein Bild geliefert).');
        size = src.thumbnail.getSize();
        const bmp = new Uint8Array(src.thumbnail.toBitmap());
        const at = cursorInImage(cursor, disp.bounds, size);
        if (at) drawMarker(bmp, size.width, size.height, at.x, at.y);
        jpeg = nativeImage.createFromBitmap(Buffer.from(bmp), size).toJPEG(80);
      } finally {
        if (w) w.showInactive();
      }
      log(`Bildschirm-Hilfe: Foto ${size.width}x${size.height}, ${Math.round(jpeg.length / 1024)} KB (einmalig, nicht gespeichert)`);
      // Testmodus: statt des echten Bildschirms ein vorgegebenes Testbild auswerten (der echte Bildschirm geht im Test nie an die KI)
      if (process.env.JARVIS_SMOKE === '1' && process.env.JARVIS_SMOKE_SCREEN_FILE) jpeg = nativeImage.createFromPath(process.env.JARVIS_SMOKE_SCREEN_FILE).toJPEG(80);
      else if (process.env.JARVIS_SMOKE === '1') throw new Error('Testmodus: echter Bildschirm wird nicht ausgewertet.');
      const system = screenSystemPrompt(s.userName);
      const reasons: string[] = [];
      const key = await secrets.get('gemini');
      if (!key) reasons.push('kein Gemini-Schlüssel');
      else if (s.aiMode === 'offline') reasons.push('OFFLINE-Modus');
      else if (!(await connectivity.isOnline(true))) reasons.push('kein Internet');
      else {
        for (const model of visionModels(s.models.gemini)) {
          try {
            log('Bildschirmfoto an Gemini', model, '(einmalig, store:false)');
            return await askAboutFile(netFetch, key, model, jpeg, 'image/jpeg', q, system);
          } catch (e) {
            const st = (e as ProviderError).status ?? -1;
            log('Bildschirm-Hilfe: Gemini', model, 'fehlgeschlagen:', (e as Error).message);
            if (!(st === 429 || st >= 500 || st === 404)) {
              reasons.push((e as Error).message);
              break;
            }
            reasons.push('Gemini überlastet');
          }
        }
      }
      // offline: lokales Modell mit Bildverständnis – das Foto bleibt auf dem Laptop
      if (s.aiMode !== 'online') {
        try {
          const text = await ollama.chat({ baseUrl: s.ollamaUrl, model: s.ollamaModel, numCtx: s.ollamaNumCtx, keepAliveMin: keepAliveFor(s), system, messages: [{ role: 'user', content: q }], images: [jpeg.toString('base64')] });
          const why = [...new Set(reasons)].join(', ');
          return (why ? `(Offline ausgewertet – ${why}.) ` : '') + text.trim();
        } catch (e) {
          reasons.push((e as Error).message);
        }
      }
      throw new Error('Das Bildschirmfoto konnte nicht ausgewertet werden: ' + [...new Set(reasons)].join(' · '));
    })
  );

  ipcMain.handle('history:load', () => store.loadHistory());
  ipcMain.handle('history:save', (_e, msgs) => store.saveHistory(Array.isArray(msgs) ? msgs : []));
  ipcMain.handle('queue:done', (_e, ids: unknown) => {
    if (Array.isArray(ids)) onlineQueue?.done(ids.filter((x): x is string => typeof x === 'string'));
  });
  ipcMain.handle('queue:clear', () => onlineQueue?.clear() ?? 0);
  ipcMain.handle('queue:list', () => onlineQueue?.list() ?? []);
  if (smoke) ipcMain.handle('smoke:offline', (_e, on: unknown) => void (smokeOffline = on === true));
  ipcMain.handle('history:clear', () => {
    convo?.clear();
    autoMem?.clearEpisodes(); // 0.93: Gesprächsausschnitte gehen mit dem Verlauf; Fakten bleiben (einzeln löschbar)
    return store.clearHistory();
  });

  ipcMain.handle(
    'system:info',
    async (): Promise<SystemInfo> => ({
      platform: process.platform,
      arch: process.arch,
      cpuModel: os.cpus()[0]?.model ?? 'unbekannt',
      cpuCount: os.cpus().length,
      cpuLoad: cpuLoad(),
      memTotal: os.totalmem(),
      memFree: os.freemem(),
      uptime: os.uptime(),
      appVersion: app.getVersion(),
      encryptionAvailable: await safeStorage.isAsyncEncryptionAvailable()
    })
  );
}

/** Selbsttest: wichtigste Teile prüfen → Protokoll; Probleme als Hinweis in der Oberfläche */
/** 0.38.1: Tastenkürzel „Sprechen ohne Hey Jarvis“ setzen – prüft bekannte Belegungen und ob Windows es freigibt */
let talkRegistered = '';
function applyTalkShortcut(text: string): { ok: boolean; accel: string; label: string; message: string } {
  const accel = normalizeShortcut(text);
  if (!accel) return { ok: false, accel: '', label: '', message: '⚠ Ungültig. Schreibweise wie „Strg+Alt+Leertaste“ – mindestens Strg oder Alt plus eine Taste.' };
  const s = store.getSettings();
  const conflict = shortcutConflict(accel, [s.toggleShortcut, 'CommandOrControl+Alt+H']);
  if (conflict) return { ok: false, accel, label: shortcutLabel(accel), message: `⚠ ${shortcutLabel(accel)}: ${conflict}` };
  if (talkRegistered === accel && globalShortcut.isRegistered(accel)) return { ok: true, accel, label: shortcutLabel(accel), message: `✔ ${shortcutLabel(accel)} ist aktiv.` };
  let ok = false;
  try {
    ok = globalShortcut.register(accel, () => {
      showWindow();
      win?.webContents.send('mic:toggle');
    });
  } catch {
    ok = false;
  }
  if (!ok) {
    log(`Tastenkürzel ${shortcutLabel(accel)} ist von einem anderen Programm belegt`);
    return { ok: false, accel, label: shortcutLabel(accel), message: `⚠ ${shortcutLabel(accel)} ist schon von einem anderen Programm belegt.${talkRegistered ? ` ${shortcutLabel(talkRegistered)} bleibt aktiv.` : ''}` };
  }
  if (talkRegistered && talkRegistered !== accel) globalShortcut.unregister(talkRegistered);
  talkRegistered = accel;
  if (s.talkShortcut !== accel) store.saveSettings({ talkShortcut: accel });
  log(`Tastenkürzel ${shortcutLabel(accel)}: sprechen ohne „Hey Jarvis“`);
  return { ok: true, accel, label: shortcutLabel(accel), message: `✔ ${shortcutLabel(accel)} startet jetzt das Zuhören.` };
}

let repairedSettingsFrom: string | null = null;
async function runSelfTest(when: string) {
  try {
    const s = store.getSettings();
    // Teil 4: still reparieren, was Jarvis selbst reparieren darf
    if (s.wakeWord && wake.available() && !wake.running) {
      applyWakeWord(s);
      log(`Selbst-Reparatur ${when}: „Hey Jarvis“ neu gestartet`);
    }
    if (repairedSettingsFrom) {
      win?.webContents.send('selftest:result', [`Deine Einstellungen waren beschädigt – ich habe die Sicherung vom ${repairedSettingsFrom} geladen.`]);
      repairedSettingsFrom = null;
    }
    const [st, groq, gemini] = await Promise.all([aiStatus(true), secrets.get('groq'), secrets.get('gemini')]);
    let mic = 'unknown';
    try {
      mic = systemPreferences.getMediaAccessStatus('microphone');
    } catch {
      /* unbekannt */
    }
    const problems = selfTestProblems({
      aiMode: s.aiMode,
      online: st.online,
      onlineKey: Boolean(groq || gemini),
      ollamaReachable: st.ollama.reachable,
      ollamaModelInstalled: st.ollama.installed,
      whisperAvailable: whisper.available(),
      geminiKey: Boolean(gemini),
      wakeWanted: s.wakeWord,
      wakeAvailable: wake.available(),
      wakeRunning: wake.running,
      micAccess: mic
    });
    log(`Selbsttest ${when}: ${problems.length ? problems.join(' · ') : 'alles bereit'} (Gehirn: ${st.active ?? 'keins'}, Internet: ${st.online ? 'ja' : 'nein'}, Ollama: ${st.ollama.reachable ? 'läuft' : 'aus'}, „Hey Jarvis“: ${wake.running ? 'an' : 'aus'})`);
    if (problems.length) win?.webContents.send('selftest:result', problems);
  } catch (e) {
    log.error('Selbsttest', e);
  }
}

/** Arbeitsspeicher aller Jarvis-Prozesse (Hauptprozess, Oberfläche, Hilfsprozesse) in MB */
function appMemory() {
  try {
    return Math.round(app.getAppMetrics().reduce((sum, m) => sum + m.memory.workingSetSize, 0) / 1024);
  } catch {
    return 0;
  }
}

function hardenSession() {
  // Mikrofon erlaubt. Kamera standardmäßig AUS – nur, wenn in den Einstellungen eingeschaltet
  // (und auch dann startet sie nur nach Klick auf 📷 mit sichtbarem Bild). Alles andere wird abgelehnt.
  const camOk = (wc?: Electron.WebContents | null) => store?.getSettings().cameraEnabled === true || (handEngine.active() && handEngine.isHandContents(wc));
  // 0.40: Standort nur für das Jarvis-Hauptfenster (Karte „Mein Standort“), nur wenn Windows ihn freigibt
  const geoOk = (wc?: Electron.WebContents | null) => !!wc && !!win && !win.isDestroyed() && wc.id === win.webContents.id;
  session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
    if (permission === 'geolocation') return cb(geoOk(wc));
    const types = (details as { mediaTypes?: string[] }).mediaTypes ?? [];
    // 0.81: Bildschirm (Video) nur direkt nach dem Aufnahme-Befehl erlaubt
    const ok =
      (permission === 'display-capture' && screenCaptureArmed()) ||
      (permission === 'media' && types.length > 0 && types.every((t) => t === 'audio' || (t === 'video' && (camOk(wc) || screenCaptureArmed()))));
    if (!ok && screenCaptureArmed()) log(`Bildschirm-Freigabe abgelehnt: ${permission} ${types.join('+')}`);
    cb(ok);
  });
  // 0.81: Bildschirm-Video – Quelle nur direkt nach dem Befehl „Nimm meinen Bildschirm auf“ (sonst abgelehnt)
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    if (!screenCaptureArmed()) return cb({});
    void desktopCapturer
      .getSources({ types: ['screen'], thumbnailSize: { width: 0, height: 0 } })
      .then((s) => cb(s[0] ? { video: s[0] } : {}))
      .catch(() => cb({}));
  });
  session.defaultSession.setPermissionCheckHandler((wc, permission, _origin, details) => {
    if (permission === 'geolocation') return geoOk(wc);
    const t = (details as { mediaType?: string }).mediaType;
    if (permission === 'display-capture') return screenCaptureArmed();
    return permission === 'media' && (t === 'audio' || (t === 'video' && (camOk(wc) || screenCaptureArmed())));
  });
  // 0.40: OSM-Kachel-Richtlinie – eigene, eindeutige Kennung statt der Electron-Standardkennung
  session.defaultSession.webRequest.onBeforeSendHeaders({ urls: ['https://tile.openstreetmap.org/*'] }, (details, cb) => {
    cb({ requestHeaders: { ...details.requestHeaders, 'User-Agent': osmUserAgent(app.getVersion()) } });
  });
  protocol.handle('jarvisres', (req) => handEngine.serveAsset(req.url));
}

async function createWindow() {
  win = new BrowserWindow({
    width: 1480,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    backgroundColor: '#070b12',
    title: `HABIBI JARVIS ${app.getVersion()}`,
    show: false,
    autoHideMenuBar: true,
    icon: path.join(__dirname, '../../build/icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      // Im Hintergrund weiter auf Klatschen hören, auch wenn das Fenster versteckt ist
      backgroundThrottling: false
    }
  });
  // Versionsnummer im Fenstertitel behalten (die Seite würde sonst „HABIBI JARVIS“ setzen)
  win.on('page-title-updated', (e) => e.preventDefault());
  // Stürzt die Oberfläche ab, lädt Jarvis sie automatisch neu (höchstens 3-mal in 5 Minuten)
  win.webContents.on('render-process-gone', (_e, details) => {
    log.error('Oberfläche abgestürzt', details.reason);
    // 0.95: launch-failed (Grafik) → Flag setzen und EINMAL ohne Hardwarebeschleunigung neu starten
    if (decideGpuAction(details.reason, gpuFallbackActive) === 'relaunch-without-gpu') {
      try {
        store.saveSettings({ gpuFallback: true });
        log('GPU-Rückfall: Grafik-Start fehlgeschlagen – Neustart ohne Hardwarebeschleunigung');
        app.relaunch();
        app.exit(0);
        return;
      } catch (e) {
        log.error('GPU-Rückfall fehlgeschlagen', e);
      }
    }
    if (details.reason !== 'clean-exit' && mayReload()) setTimeout(() => win?.webContents.reload(), 1000);
  });
  win.webContents.on('unresponsive', () => log.error('Oberfläche', 'reagiert nicht'));
  // 0.46.1: Speicher-Verlauf alle 30 Minuten – zeigt beim nächsten Mal, ob die Oberfläche über Tage wächst
  if (!memTimer)
    memTimer = setInterval(() => {
      try {
        const pid = win && !win.isDestroyed() ? win.webContents.getOSProcessId() : -1;
        const ui = app.getAppMetrics().find((m) => m.pid === pid);
        log(`Messung: Speicher Jarvis ${appMemory()} MB · Oberfläche ${ui ? Math.round(ui.memory.workingSetSize / 1024) : '?'} MB · frei ${Math.round(os.freemem() / 1024 ** 2)} MB · Laufzeit ${Math.round(process.uptime() / 3600)} h`);
      } catch {
        /* nur Messung */
      }
    }, 30 * 60_000);
  win.once('ready-to-show', () => {
    perf.startupMs = Math.round(process.uptime() * 1000);
    log(`Messung: Start bis Fenster bereit ${secs(perf.startupMs)} · RAM Jarvis ${appMemory()} MB · frei ${Math.round(os.freemem() / 1024 ** 2)} MB`);
    if (!startHidden || smoke) win?.show();
  });
  // Schließen (X) = in den Infobereich verstecken, solange „Im Hintergrund weiterlaufen“ an ist
  win.on('close', (e) => {
    if (quitting || smoke || !store.getSettings().runInBackground) return;
    e.preventDefault();
    win?.hide();
    if (!trayHintShown && tray) {
      trayHintShown = true;
      tray.displayBalloon({
        title: 'HABIBI JARVIS läuft weiter',
        content: 'Jarvis wartet unten rechts im Infobereich. Rechtsklick auf das Symbol → „Beenden“ schließt ihn ganz.'
      });
    }
  });

  // Keine fremden Seiten im App-Fenster öffnen – Links gehen in den normalen Browser.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (ev, url) => {
    if (!url.startsWith('file://') && !url.startsWith(process.env.VITE_DEV_SERVER_URL ?? '\0')) ev.preventDefault();
  });

  if (process.env.VITE_DEV_SERVER_URL) await win.loadURL(process.env.VITE_DEV_SERVER_URL);
  else await win.loadFile(path.join(__dirname, '../renderer/index.html'));

  if (smoke) {
    win.webContents.on('console-message', (e: any) => console.log('[renderer]', e.message ?? e));
    // Automatischer Test: optional ein Skript in der Oberfläche ausführen, dann Screenshot und beenden.
    if (process.env.JARVIS_SMOKE_SCRIPT) {
      const code = fs.readFileSync(process.env.JARVIS_SMOKE_SCRIPT, 'utf8');
      setTimeout(() => win?.webContents.executeJavaScript(code).catch((e) => console.log('smoke script error', e)), 2500);
    }
    setTimeout(async () => {
      const img = await win!.webContents.capturePage();
      fs.writeFileSync(process.env.JARVIS_SMOKE_OUT ?? 'smoke.png', img.toPNG());
      app.quit();
    }, Number(process.env.JARVIS_SMOKE_DELAY ?? 4000));
  }
}

/** Jarvis nach vorne holen – auch aus dem Infobereich und vor andere Fenster. */
function showWindow() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  // Windows verhindert sonst manchmal, dass ein Hintergrund-Fenster nach vorne springt
  win.setAlwaysOnTop(true);
  win.focus();
  setTimeout(() => win?.setAlwaysOnTop(false), 400);
}

/** Mit Windows starten (nur in der installierten App, nicht im Testmodus). */
function applyAutoStart(s: Settings) {
  if (!app.isPackaged || smoke) return;
  app.setLoginItemSettings({ openAtLogin: s.autoStart, path: process.execPath, args: ['--hidden'] });
}

function refreshTray() {
  if (!tray) return;
  const s = store.getSettings();
  const ears = [s.wakeWord && wake.available() ? '„Hey Jarvis“' : '', s.clapWake ? 'zweimal Klatschen' : ''].filter(Boolean).join(' und ');
  tray.setToolTip(ears ? `HABIBI JARVIS – hört auf ${ears}` : 'HABIBI JARVIS');
  const toggle = (patch: Partial<Settings>) => {
    const next = store.saveSettings(patch);
    applyAutoStart(next);
    applyWakeWord(next);
    win?.webContents.send('settings:changed', next);
    refreshTray();
  };
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: 'HABIBI JARVIS öffnen', click: showWindow },
      { type: 'separator' },
      { label: 'Auf „Hey Jarvis“ hören', type: 'checkbox', checked: s.wakeWord, enabled: wake.available(), click: () => toggle({ wakeWord: !s.wakeWord }) },
      { label: 'Auf zweimal Klatschen hören', type: 'checkbox', checked: s.clapWake, click: () => toggle({ clapWake: !s.clapWake }) },
      { label: 'Mit Windows starten', type: 'checkbox', checked: s.autoStart, enabled: app.isPackaged, click: () => toggle({ autoStart: !s.autoStart }) },
      { type: 'separator' },
      {
        label: 'Beenden',
        click: () => {
          quitting = true;
          app.quit();
        }
      }
    ])
  );
}

function createTray() {
  if (smoke) return;
  const icon = nativeImage.createFromPath(path.join(__dirname, '../../build/icon.png')).resize({ width: 16, height: 16 });
  tray = new Tray(icon);
  tray.on('click', showWindow);
  refreshTray();
}

const gotLock = smoke || app.requestSingleInstanceLock();
if (!gotLock) app.quit();
else {
  // Zweiter Start (z. B. Klick auf die Desktop-Verknüpfung) → vorhandenes Fenster zeigen
  app.on('second-instance', () => showWindow());
  app.on('before-quit', () => {
    quitting = true;
  });
  app.whenReady().then(async () => {
    powerMonitor.on('resume', () => {
      recovery.markWake();
      const s = store.getSettings();
      voice.afterWake(s);
      recovery.prewarm(s);
      void connectivity.isOnline(true);
      setTimeout(() => void runSelfTest('nach dem Aufwachen'), 20_000);
    });
    const dir = app.getPath('userData');
    secrets = new SecretStore(dir, electronCipher(safeStorage));
    const purged = secrets.purgeLegacy();
    if (purged.length) log("Claude entfernt: alter Schlüssel gelöscht");
    // Teil 4: beschädigte Einstellungen vor dem Laden aus der letzten Sicherung holen
    repairedSettingsFrom = restoreDamagedSettings(dir, log);
    store = new AppStore(dir);
    // 0.30.1 (Wunsch des Inhabers): 3D-Kern EINMAL als Standard einstellen – danach zählt nur noch die eigene Wahl (Knopf oben)
    if (!store.getSettings().coreViewMigrated) {
      store.saveSettings({ coreView: 'core', coreViewMigrated: true });
      log('Ansicht: 3D-Kern als Standard eingestellt (einmalig)');
    }
    // 0.32.0 (V1 Stimmen): bisherige Stimm-Einstellungen EINMAL übernehmen (Thorsten/Alan bleiben, Tempo bleibt unverändert)
    if (!store.getSettings().voicesMigrated) {
      const old = store.getSettings();
      const p = migrateVoicePrefs({ ttsEngine: old.ttsEngine, voiceName: old.voiceName, speechLang: old.speechLang });
      store.saveSettings({ voicePerLang: p.perLang, voiceDefault: p.defaultVoice, voiceFallback: p.fallback, voicesMigrated: true });
      log(`Stimmen übernommen (einmalig): ${Object.entries(p.perLang).map(([l, id]) => `${l}=${id}`).join(', ') || 'automatisch'} · Rückfall ${p.fallback}`);
    }
    // 0.55 (Inhaber 04.12.: „Alle“ Gemini-Stimmen wählbar): EINMAL Gemini-Stimme Charon für alle Sprachen; die bisherige Wahl wird Ersatz
    if (!store.getSettings().geminiVoicesMigrated) {
      const old = store.getSettings();
      const backup: Settings['voiceBackup'] = {};
      for (const [l, id] of Object.entries(old.voicePerLang)) if (id && /^(piper|windows):/.test(id)) backup[l as keyof Settings['voiceBackup']] = id;
      const perLang = { de: 'gemini:Charon', en: 'gemini:Charon', ru: 'gemini:Charon', fa: 'gemini:Charon', tg: 'gemini:Charon' };
      store.saveSettings({ voicePerLang: perLang, voiceDefault: 'gemini:Charon', voiceBackup: backup, geminiVoicesMigrated: true });
      log(`Stimmen: Gemini „Charon“ für alle Sprachen eingestellt (einmalig) · Ersatz: ${Object.entries(backup).map(([l, id]) => `${l}=${id}`).join(', ') || 'automatisch'}`)
    }
    // 0.95 (Phase 3A): deutsche Standardstimme EINMAL auf Kerstin – nur wo noch Thorsten stand;
    // eine eigene Wahl (Gemini/Ramona/Windows …) bleibt. Thorsten bleibt Ersatzstimme.
    if (!store.getSettings().kerstinVoiceMigrated) {
      const old = store.getSettings();
      const k = applyKerstinDefault({ voicePerLang: old.voicePerLang, voiceDefault: old.voiceDefault, voiceBackup: old.voiceBackup });
      store.saveSettings({ voicePerLang: k.voicePerLang, voiceDefault: k.voiceDefault, voiceBackup: k.voiceBackup, kerstinVoiceMigrated: true });
      log(k.changed ? 'Stimmen: deutsche Standardstimme auf Kerstin umgestellt (einmalig, Thorsten bleibt Ersatz)' : 'Stimmen: eigene Stimmwahl bleibt unverändert (Kerstin-Umstellung geprüft)');
    }
    // 0.99 (Phase 4): deutsche Standardstimme EINMAL auf die professionelle Online-Stimme Conrad (Edge) –
    // nur wo noch ein App-Standard stand (Kerstin/Thorsten/Charon-Migration); eigene Wahlen bleiben.
    // Offline springt Kerstin (Piper) als Ersatzstimme ein.
    if (!store.getSettings().edgeVoiceMigrated) {
      const old = store.getSettings();
      const e = applyEdgeDefault({ voicePerLang: old.voicePerLang, voiceDefault: old.voiceDefault, voiceBackup: old.voiceBackup });
      store.saveSettings({ voicePerLang: e.voicePerLang, voiceDefault: e.voiceDefault, voiceBackup: e.voiceBackup, edgeVoiceMigrated: true });
      log(e.changed ? 'Stimmen: deutsche Standardstimme auf Conrad (Edge, online) umgestellt (einmalig, Kerstin bleibt Offline-Ersatz)' : 'Stimmen: eigene Stimmwahl bleibt unverändert (Edge-Umstellung geprüft)');
    }
    // 0.36 (Inhaber-Ja 28.11.): Online-Erkennung über Groq EINMAL einschalten – offline bleibt Rückfall
    if (!store.getSettings().sttGroqMigrated) {
      store.saveSettings({ sttGroq: true, sttGroqMigrated: true });
      log('Spracherkennung: Groq online eingeschaltet (einmalig, offline bleibt Rückfall)');
    }
    // 0.95: automatische Spracherkennung hörte Englisch („All is good.“ statt „Alles gut“) – EINMAL auf feste
    // Sprache (Deutsch) stellen. In Einstellungen → Stimme jederzeit wieder einschaltbar.
    if (!store.getSettings().sttLangFixed095) {
      store.saveSettings({ sttAutoLang: false, sttLangFixed095: true });
      log('Spracherkennung: Sprache fest auf Deutsch gestellt (einmalig, 0.95 – in den Einstellungen änderbar)');
    }
    if (gpuFallbackActive) log('GPU-Rückfall aktiv: Hardwarebeschleunigung aus (zurücksetzbar in Einstellungen → Erweitert)');
    weather = new WeatherService(netFetch, path.join(dir, 'weather-cache.json'));
    calendar = new CalendarService(netFetch, () => secrets.get('calendar_ics'), path.join(dir, 'calendar-cache.json'));
    gauth = new GoogleAuth(
      netFetch,
      () => readJsonSecret<GoogleClient>('google_client'),
      () => readJsonSecret<GoogleToken>(googleTokenName()),
      async (t) => (t ? secrets.set(googleTokenName(), JSON.stringify(t)) : secrets.delete(googleTokenName()))
    );
    gmail = new GmailClient(gauth);
    gcal = new GoogleCalendarClient(gauth);
    reminders = new ReminderStore(dir);
    personal = new PersonalStore(dir, electronCipher(safeStorage));
    lists = new ListStore(dir);
    deadlineScanner = new DeadlineScanner(dir);
    parcels = new ParcelStore(dir);
    backups = new BackupService(dir);
    // Tägliche Sicherung: 1 Minute nach dem Start (falls heute noch keine) und danach stündlich prüfen
    const dailyBackup = () => {
      try {
        if (!backups.hasToday()) {
          const b = backups.backupNow();
          log(`Sicherung angelegt: ${b.name} (${b.files} Dateien)`);
        }
      } catch (e) {
        log.error('Sicherung', e);
      }
    };
    if (!smoke) {
      setTimeout(dailyBackup, 60_000);
      setInterval(dailyBackup, 3600_000);
    }
    // Sendungsnummern aus Versand-Mails: 3 min nach dem Start und alle 2 h (nur mit Google-Konto, lokale Auswertung)
    if (!smoke) {
      setTimeout(() => void scanParcels().catch(() => undefined), 180_000);
      setInterval(() => void scanParcels().catch(() => undefined), 2 * 3600_000);
    }
    // Fristen aus Mails: 2 min nach dem Start (wenn länger als 6 h her) und dann alle 6 h – nur mit verbundenem Google-Konto
    if (!smoke) {
      setTimeout(() => {
        if (Date.now() - deadlineScanner.lastScan > 6 * 3600_000) void scanDeadlines(true).catch(() => undefined);
      }, 120_000);
      setInterval(() => void scanDeadlines(true).catch(() => undefined), 6 * 3600_000);
    }
    news = new NewsService(netFetch, path.join(dir, 'news-cache.json'));
    // 0.70: Gesprächs-Gedächtnis – ältere Nachrichten zusammengefasst; NUR online, Offline-Runden nie
    convo = new ConvoMemory({
      file: path.join(dir, 'convo-summary.json'),
      log: (...a) => log(...a),
      summarize: async (system, user) => {
        const s = store.getSettings();
        const st = await aiStatus();
        if (!st.active || st.active === 'ollama') return null;
        const p = st.onlineProvider;
        return registry[p].chat({ apiKey: await keyFor(p, s), model: s.models[p], baseUrl: s.openaiBaseUrl, thinkingLevel: s.geminiThinking, system, messages: [{ role: 'user', content: user }] });
      }
    });
    // 0.93: Auto-Gedächtnis – Fakten lernen (feste Muster immer, KI-Vorschlag nur online wie beim Gesprächs-Gedächtnis)
    autoMem = new AutoMemoryStore(autoMemoryFile(dir), {
      log: (...a) => log(...a),
      extractOnline: async (system, user) => {
        const s = store.getSettings();
        const st = await aiStatus();
        if (!st.active || st.active === 'ollama') return null;
        const p = st.onlineProvider;
        return registry[p].chat({ apiKey: await keyFor(p, s), model: s.models[p], baseUrl: s.openaiBaseUrl, thinkingLevel: s.geminiThinking, system, messages: [{ role: 'user', content: user }] });
      }
    });
    onlineQueue = new OnlineQueue(path.join(dir, 'pending-online.json'), (...a) => log(...a));
    // 0.73: alle 20 s – gemerkte Fragen da und wieder Internet? → an die Oberfläche zum Nachholen
    setInterval(() => {
      if (!onlineQueue?.size() || !win) return;
      void connectivity.isOnline(true).then((on) => {
        if (!on || !onlineQueue || !win) return;
        const due = onlineQueue.take();
        if (due.length) {
          log(`Warteschlange: wieder online – ${due.length} Frage(n) zum Nachholen`);
          win.webContents.send('queue:due', due);
        }
      });
    }, smoke ? 3000 : 20_000);
    // Jede halbe Minute: fällige Erinnerungen als Windows-Benachrichtigung (+ Jarvis liest sie vor)
    const checkReminders = () => {
      for (const { r, early } of reminders.takeDue()) {
        const title = early
          ? '⏰ Frist morgen'
          : r.kind === 'frist'
            ? '⏰ Frist heute'
            : r.category === 'medikament'
              ? '💊 Medikament'
              : r.category === 'wasser'
                ? '💧 Wasser trinken'
                : '🔔 Erinnerung';
        log('Erinnerung gemeldet', early ? '(Vorwarnung)' : '');
        if (Notification.isSupported()) {
          const n = new Notification({ title: `HABIBI JARVIS – ${title}`, body: r.text, silent: false });
          n.on('click', showWindow);
          n.show();
        }
        win?.webContents.send('reminder:due', r, early);
      }
    };
    if (!smoke) setInterval(checkReminders, 30_000);
    setTimeout(checkReminders, 5_000);
    log('Start', app.getVersion(), process.platform, process.arch);
    hardenSession();
    registerIpc();
    await createWindow();
    windowModes.attach();
    if (win && process.platform === 'win32') textEngine.watchFocus(win);
    createTray();
    applyAutoStart(store.getSettings());
    applyWakeWord(store.getSettings());
    if (startHidden) log('Im Hintergrund gestartet (Autostart)');
    voice.preload(store.getSettings());
    recovery.prewarm(store.getSettings());
    // Selbsttest 20 s nach dem Start (Ollama/„Hey Jarvis“ haben Zeit zum Hochfahren)
    setTimeout(() => void runSelfTest('nach dem Start'), Number(process.env.JARVIS_SELFTEST_MS) || 20_000);
    // 0.38.1: „Sprechen ohne Hey Jarvis“ – änderbar (Standard Strg+Alt+Leertaste; Strg+Alt+M war in Word belegt)
    applyTalkShortcut(shortcutLabel(store.getSettings().talkShortcut));
    // Teil 4: alle 10 Minuten still nachsehen und reparieren
    setInterval(() => void runSelfTest('regelmäßig'), 10 * 60_000);
  });
  app.on('window-all-closed', () => {
    if (!store?.getSettings().runInBackground || quitting) app.quit();
  });
  app.on('will-quit', () => {
    wiki.close();
    voice.dispose();
    handEngine.dispose();
    windowModes.dispose();
    winHelper.dispose();
  });
}
