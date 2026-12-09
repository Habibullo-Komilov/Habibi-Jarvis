import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isRealPointerClick } from '../shared/realClick';
import {
  AI_MODE_LABELS,
  BRAIN_LABELS,
  DEFAULT_SETTINGS,
  type AiMode,
  type AiStatus,
  type ChatEvent,
  type ChatMessage,
  type KeyStatus,
  type Settings
} from '../shared/types';
import { Globe, type JarvisState } from './components/Globe';
import { audioMeters } from './lib/audioLevels';
import { CalendarPanel, Clock, DeadlinePanel, DocResultsPanel, ListPanel, MailPanel, NewsPanel, ParcelPanel, ReminderPanel, SystemPanel, WeatherPanel, WordPanel } from './components/Hud';
import { EVENING_PROMPT, letterMessage, MORNING_PROMPT, shouldAutoEvening, shouldAutoMorning } from '../shared/routines';
import { SettingsPanel } from './components/SettingsPanel';
import { Recorder } from './lib/recorder';
import { SentenceStreamer, Speaker, type SpeakOptions } from './lib/tts';
import { createPiperBackend } from './lib/piperAudio';
import { loadVoiceCatalog } from './lib/voiceCatalog';
import { SAMPLE_TEXT, voiceCandidates, voiceLangOf, type VoiceInfo } from '../shared/voices';
import { ClapListener, playChime } from './lib/clap';
import { extractActions } from '../shared/actions';
import { EDIT_LABEL, extractTextBlocks, lastWrittenText, parseEditSelection, parseInsertCommand } from '../shared/textactions';
import { TextCard } from './components/TextCard';
import { handVoiceText, parseCoreGestureCommand, parseHandCommand } from '../shared/handlogic';
import { parseMiniCommand } from '../shared/shortcut';
import { nextVoice, parseSelfCommand, safePatch } from '../shared/selfCommands';
import { parseModeCommand, type ManualMode } from '../shared/hudMode';
import { outlinePreview, parseOfficeCommand, type Outline } from '../shared/office';
import { isVoiceCancel, parsePcCommand } from '../shared/pcCommands';
import { parseFileAction, parseFileChoice } from '../shared/fileActions';
import { parseSignCommand as parseSignTranslateCommand, signMtUrl, SIGN_TARGETS, type SignTarget } from '../shared/signTranslate';
import { reviewPlan, parseReviewVoice } from '../shared/transcriptReview';
import { parseRecallCommand } from '../shared/autoMemory';
import { CosmosCore } from './components/CosmosCore';
import { LiveHud } from './components/LiveHud';
import { CORE_VIEW_LABEL, nextCoreView } from '../shared/liveHud';
import { decideDictation, type MicMode } from '../shared/dictationMode';
import { modeStatusLine } from '../shared/featureRegistry';
import { PLACE_LABEL, type CleanupCandidate, type PcExtraCommand, type WingetPackage } from '../shared/pcExtra';
import { bytesText } from '../shared/storage';
import { parseWishCommand } from '../shared/wishes';
import { parseGlobeCommand } from '../shared/globeCommands';
import { parseMakeCommand } from '../shared/sheet';
import { endSilence } from '../shared/speechTiming';
import { BARGE_CONTINUE_MS, chainStep, dropLastSentence, joinFragments, looksUnfinished, parseDictationCommand, PENDING_WAIT_MS, type Chain } from '../shared/listenFlow';
import { applyLocalEdit, extractWishes, parseOutlineEdit, wishesAfter, type OfficeWishes } from '../shared/officeWishes';
import { shouldFreshen } from '../shared/freshen';
import { contactCardReply, eventCardReply, findContact, parseContactCommand, parseContactQuery, parseEventCommand, parseNoteCommand, phoneForCheck } from '../shared/personal';
import { BAHN_URL, MODE_LABEL, mapsRouteUrl, mapsSearchUrl, parseMapCommand, parseTravelCommand } from '../shared/travel';
import { MapPanel, type MapTarget } from './components/MapPanel';
import { EmergencyContacts } from './components/EmergencyContacts';
import { StoragePanel } from './components/StoragePanel';
import { isStorageCommand } from '../shared/storage';
import { isMicSetupCommand } from '../shared/micSetup';
import { CPR_HEADER, CPR_TEXTS, elapsedText, parseCprCommand, protocolLine } from '../shared/cpr';
import { CprOverlay } from './components/CprOverlay';
import { MicSetup } from './components/MicSetup';
import { Recorder as RecorderClass } from './lib/recorder';
import { GUARDED_TEXT, type GuardedAction } from '../shared/desktopConfig';
import { viewBus } from './lib/viewBus';
import { FOLDER_LABELS, parseFolderCommand, parseViewCommand } from '../shared/desktopConfig';
import { JarvisDesktop, WireSphere } from './components/JarvisDesktop';
import type { WeatherReport, WindowModeState } from '../shared/types';
import { ActionCard } from './components/ActionCard';
import { parseReminderCommand, reminderCardReply } from '../shared/reminderParse';
import { reminderIcon } from '../shared/repeat';
import { isAddressed } from '../shared/addressee';
import { askAgainText, BargeInMonitor, countRealWords, decideHeard, echoOverlap, endNoiseText, followUpMs, isConversationEnd, spokenError } from './lib/conversation';
import { isDraftCommand, isSendCommand, isVoiceConfirm } from '../shared/routines';
import { CAMERA_SHOOT_EVENT, CameraPanel } from './components/CameraPanel';
import { parseLookCommand, splitMed, splitPlace, type LookMode } from '../shared/lookAround';
import { renderMarkdown } from './lib/markdown';
import { LearningPanel, type LearnStart, type LearnVoiceHandler } from './components/LearningPanel';
import { PhonePanel } from './components/PhonePanel';
import { InterpreterPanel, type InterpItem } from './components/InterpreterPanel';
import { INTERP_LANGS, interpIntro, parseInterpreterCommand } from '../shared/interpreter';
import { findMemory, memorySpoken, parseMemoryCommand } from '../shared/memory';
import { parseOpenSeenFile, parseScreenCommand, SCREEN_OFF_TEXT } from '../shared/screenHelp';
import {
  EMERGENCY_END,
  EMERGENCY_LENGTH_SCALE,
  EMERGENCY_TEXTS,
  emergencyNext,
  emergencyStart,
  isEmergencyStartCommand,
  parseEmergencyAnswer,
  skipReviewInEmergency,
  type EmergencyAnswers,
  type EmergencyState
} from '../shared/emergency';
import { EmergencyFlow } from './components/EmergencyFlow';
import { EmergencyButton } from './components/EmergencyButton';
import { controlActive, dictateLabel, handLabel } from '../shared/uiControls';
import { parseWebCommand } from '../shared/webRead';
import { isProjectsCommand } from '../shared/projects';
import { parseDocCommand } from '../shared/docTools';
import { parseTransferCommand, type TransferSource } from '../shared/transfer';
import { TransferPanel } from './components/TransferPanel';
import { VideoPanel } from './components/VideoPanel';
import { ReelPanel } from './components/ReelPanel';
import { WikiPanel } from './components/WikiPanel';
import { MailboxPanel } from './components/MailboxPanel';
import { RulesPanel } from './components/RulesPanel';
import { FirstAidPanel } from './components/FirstAidPanel';
import { isFirstAidCommand } from '../shared/firstAid';
import { UiPanel } from './components/UiPanel';
import { parseUiCommand, uiBlockReason, uiSpokenName, uiTypeLabel, type UiItem } from '../shared/uiControl';
import { isUpdateCommand, updateReply } from '../shared/selfUpdate';
import { fmtRec, parseRecCommand, recDoneReply, REC_MAX_MS } from '../shared/screenRec';
import { parseDriveCommand } from '../shared/driveBackup';
import { isStepDone, nextStep, parsePlanCommand, stepPrompt, type PlanStep } from '../shared/taskPlan';
import { PlanPanel } from './components/PlanPanel';
import { LocPanel, SignPanel } from './components/LocSignPanels';
import { entriesFor, LOC_AUTO_MIN, parseLocCommand, type LocEntry } from '../shared/locHistory';
import { parseSignCommand, signUrl } from '../shared/signLearn';
import { parseControlCommand } from '../shared/controlGuard';
import { parseTechCommand, TECH_PACKAGES, techSpoken } from '../shared/techLex';
import { parseBrandCommand } from '../shared/brand';
import { doubtStep, parseChoice } from '../shared/sttVocab';
import type { SttResult } from '../shared/sttcheck';
import { isWakeCalibCommand } from '../shared/wakeCalib';
import { convertCurrency, diceText, parseSmallCommand, roll } from '../shared/smallTools';
import { INTERVIEW_QUESTIONS, interviewQuestion, isInterviewCancel, isInterviewSkip, parseInterviewCommand } from '../shared/interview';
import { TechPanel, type TechResult } from './components/TechPanel';
import { ScamPanel, SecurityPanel, type ScamFull } from './components/SafetyPanels';
import { StudyPanel } from './components/StudyPanel';
import { BooksPanel, type BooksStart } from './components/BooksPanel';
import { HudDashboard } from './components/HudDashboard';
import { booksSummary, compareTerms, parseBookCommand, searchQuery } from '../shared/books';
import { isQuizStop, phoneAnswer, phoneBookAnswer, phoneCards, phoneHonesty, phonePlain, phoneQuestion, phoneQuizEnd, type PhoneQuiz } from '../shared/phoneLearn';
import { LEARN_HINT } from '../shared/learnSources';
import { parseScamCommand, scamSpoken } from '../shared/scamCheck';
import { isSecurityCommand, type SecItem } from '../shared/securityCheck';
import { dateText, daysBetween, nextOpenDay, parseStudyCommand, studySummary, studyToday, ymd, type StudyDraft, type StudyPlan } from '../shared/studyPlan';
import { describeRule, dueTimeRules, isRulesListCommand, parseRuleCommand, rulesFor, today as dayKey, type Rule } from '../shared/rules';
import { DELETE_WISH_REPLY, parseMailboxCommand } from '../shared/mailbox';
import { BFARM_URL, medReply, parseMedCommand, withoutDosing } from '../shared/medInfo';
import { parseWikiCommand, type WikiHit } from '../shared/offlineWiki';
import { isQueueClearCommand, replayAnnouncement } from '../shared/onlineQueue';
import { HOLD_MAX_MS, HOLD_MS, PressTracker } from '../shared/pushToTalk';
import { YouTubePanel } from './components/YouTubePanel';
import { parseYouTubeCommand } from '../shared/youtube';
import { parseVideoCommand, type TrimRange, type VideoOp } from '../shared/videoEdit';
import { parseReelCommand, type ReelTemplate } from '../shared/videoReel';
import { parseClickByName } from '../shared/uiaProtocol';
import { parseWebModuleCommand } from '../shared/webModule';
import { WebAgentPanel } from './components/WebAgentPanel';
import { findContact as findLocContact, parseShareLocation, shareText, waLink, waNumber } from '../shared/shareLocation';
import { parseWebAgentCommand } from '../shared/webAgent';
import { parseRoleCommand, roleList, ROLES } from '../shared/roles';
import { ProjectsPanel } from './components/ProjectsPanel';
import { ProgrammerPanel } from './components/ProgrammerPanel';
import { isPhoneCommand } from '../shared/phoneBridge';
import { parseAnswerLetter, parseLearnCommand, parseLearnVoice } from '../shared/learn';
import { ToolsAgentPanel } from './components/ToolsAgentPanel';
// 0.99 (Phase 4): Wissensbasis, Bahn, Avatar, Geräte
import { KnowledgePanel } from './components/KnowledgePanel';
import { BahnPanel } from './components/BahnPanel';
import { AnatomyPanel } from './components/AnatomyPanel';
import { PhoneHarnessPanel } from './components/PhoneHarnessPanel';
import { TeamPanel } from './components/TeamPanel';
import { PrayerPanel } from './components/PrayerPanel';
import { CareAgentsPanel } from './components/CareAgentsPanel';
import { FunctionsPanel } from './components/FunctionsPanel';
// 1.3.0 (Phase 8): Handy-Assistent, Lernen 3.0, Pflege-Simulationen, Content, Gesundheit, Sicherheit, Fotos, Solo-Firma, Zuhause, Raum, Kosmos-Erweiterungen, Kamera-Hilfe, Prompt-Verbesserer, Nutzung, Avatar-Büro
import { PhoneSetupPanel } from './components/PhoneSetupPanel';
import { DevicesOverviewPanel } from './components/DevicesOverviewPanel';
import { Learning3Panel } from './components/Learning3Panel';
import { CareSimPanel } from './components/CareSimPanel';
import { CaseTrainingPanel } from './components/CaseTrainingPanel';
import { ContentPanel } from './components/ContentPanel';
import { HealthPanel } from './components/HealthPanel';
import { SystemSecurityPanel } from './components/SystemSecurityPanel';
import { PhotoPanel } from './components/PhotoPanel';
import { SoloPanel } from './components/SoloPanel';
import { HomePanel } from './components/HomePanel';
import { RoomPlannerPanel } from './components/RoomPlannerPanel';
import { KosmosExtraStage } from './components/KosmosExtraStage';
import { CameraAssistPanel } from './components/CameraAssistPanel';
import { PromptImproverCard } from './components/PromptImproverCard';
import { UsageStatsSection } from './components/UsageStatsSection';
import { AvatarOffice } from './components/AvatarOffice';
import { advanceWalk, avatarStep, createAvatarLife, idleBehavior, zoneForCommand, type AvatarLifeState, type ZoneId } from '../shared/avatarLife';
import { gradeCard, newCard, type Grade, type ReviewCard } from '../shared/spacedRepetition';
import type { FlashcardSuggestion, StudyFact, TenTerm } from '../shared/studySheet';
import type { KnowledgeEntry } from '../shared/knowledgeNet';
import type { ContentIdea } from '../shared/contentPipeline';
import { emptyStats, recordUse, togglePanelHidden, type UsageStats } from '../shared/usageStats';
import { sleepReminderDue, type SleepReminderSettings } from '../shared/healthPanel';
import { LocalStatusChip } from './components/LocalStatusChip';
import { ParticleStage } from './components/ParticleStage';
import { dueReminder, isSalamGreeting, nextPrayer, salamReply, type PrayerSettings } from '../shared/prayerTimes';
import { buildPromptFromInput, EFFORT_LEVELS, listTemplates, type EffortLevel, type TemplateId } from '../shared/promptTemplates';
import { AvatarFigure } from './components/AvatarFigure';
import { parseBahnCommand } from '../shared/bahn';
import { parseFindCommand } from '../shared/devices';
import { parseLiveSeeCommand } from '../shared/liveSee';

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

const STATE_TEXT: Record<JarvisState, string> = {
  idle: 'BEREIT',
  listening: 'HÖRE ZU …',
  transcribing: 'VERARBEITE SPRACHE …',
  thinking: 'DENKE NACH …',
  speaking: 'SPRECHE …',
  error: 'FEHLER'
};

function greeting(name: string) {
  const h = new Date().getHours();
  const g = h < 11 ? 'Guten Morgen' : h < 18 ? 'Guten Tag' : 'Guten Abend';
  return `${g}, ${name}. Alle Systeme sind bereit. Wie kann ich helfen?`;
}

const MODE_HELP: Record<AiMode, string> = {
  auto: 'Automatisch: Gemini mit Internet, sonst lokal mit Ollama',
  online: 'Immer das Online-Gehirn (braucht Internet)',
  offline: 'Immer lokal mit Ollama – nichts verlässt den Laptop'
};

/** V1: verfügbare Stimmen (Piper + Windows) – wird beim Start geladen; leer = bisheriges Verhalten */
let voiceCatalog: VoiceInfo[] = [];

/** Stimm-Einstellungen für die Sprachausgabe – V1: Stimme je Sprache + Rückfall, unabhängig vom KI-Anbieter */
/** 0.53: Lern-Fenster offen? Dann gelten „B“, „weiter“, „umdrehen“ … im Gespräch als angesprochen */
let learnOpen = false;
/** 0.53.1: Antwortfeld (Fallbeispiel/Pflegeplanung) offen → Diktat ohne „Jarvis“ annehmen; zuletzt vorgelesener Lerntext (Echo-Schutz) */
let learnDictation = false;
let learnLastSaid = '';

/** 0.37: Ist der Satz ein bekannter Jarvis-Befehl? Dann gilt er im Gespräch immer als angesprochen. */
function isKnownCommand(text: string, s: Settings): boolean {
  return Boolean(
    parseLearnCommand(text) !== null ||
      isPhoneCommand(text) ||
      parseInterpreterCommand(text) !== null ||
      parseMemoryCommand(text) !== null ||
      parseScreenCommand(text) !== null ||
      parseOpenSeenFile(text) !== null ||
      isEmergencyStartCommand(text) ||
      parseWebCommand(text) !== null ||
      isProjectsCommand(text) ||
      parseDocCommand(text) !== null ||
      parseTransferCommand(text) !== null ||
      parseVideoCommand(text) !== null ||
      parseWikiCommand(text) !== null ||
      parseMailboxCommand(text) !== null ||
      parseMedCommand(text) !== null ||
      parseRuleCommand(text) !== null ||
      isRulesListCommand(text) ||
      isFirstAidCommand(text) ||
      parseUiCommand(text) !== null ||
      isUpdateCommand(text) ||
      parseRecCommand(text) !== null ||
      parseDriveCommand(text) !== null ||
      parsePlanCommand(text) !== null ||
      parseLocCommand(text) !== null ||
      parseSignCommand(text) !== null ||
      parseTechCommand(text) !== null ||
      parseBrandCommand(text) !== null ||
      isWakeCalibCommand(text) ||
      parseSmallCommand(text) !== null ||
      (() => {
        const bc = parseBookCommand(text);
        return !!bc && !(bc.kind === 'ask' && bc.soft);
      })() ||
      parseInterviewCommand(text) !== null ||
      parseScamCommand(text) !== null ||
      isSecurityCommand(text) ||
      parseStudyCommand(text) !== null ||
      isQueueClearCommand(text) ||
      parseYouTubeCommand(text) !== null ||
      parseWebAgentCommand(text) !== null ||
      parseShareLocation(text) !== null ||
      parseRoleCommand(text) !== null ||
      parseDictationCommand(text, false) !== null ||
      (learnOpen && (parseAnswerLetter(text) !== null || parseLearnVoice(text) !== null)) ||
    parseSelfCommand(text, s) ||
      parseModeCommand(text) !== undefined ||
      parseOfficeCommand(text) ||
      parseBahnCommand(text) !== null ||
      parseFindCommand(text) !== null ||
      /^\s*(prüfe mich|pruefe mich|quiz mich|teste mich|diagnose|frage an mein wissen)\b/i.test(text) ||
      parsePcCommand(text) ||
      parseViewCommand(text) ||
      parseFolderCommand(text) ||
      parseMiniCommand(text) !== null ||
      parseHandCommand(text) !== null ||
      parseCoreGestureCommand(text) !== null ||
      parseReminderCommand(text) ||
      parseCprCommand(text) !== null ||
      parseTravelCommand(text) !== null ||
      parseMapCommand(text) !== null ||
      parseLookCommand(text) !== null ||
      parseContactCommand(text) !== null ||
      parseContactQuery(text) !== null ||
      parseNoteCommand(text) !== null ||
      parseWishCommand(text) !== null ||
      isStorageCommand(text) ||
      parseGlobeCommand(text) !== null ||
      parseMakeCommand(text) !== null ||
      parseOutlineEdit(text) !== null ||
      parseEventCommand(text) !== null ||
      isVoiceConfirm(text) ||
      isVoiceCancel(text) ||
      /^(?:hey\s+)?(?:jarvis[,.!]?\s*)?(?:öffne|starte|schließe?|zeig|mach|setz|erstelle?|schreib|sprich|nimm|fahr|sperr|leere?|dreh|spiel|lies|such|erinnere|notiere?)\b/i.test(text.trim())
  );
}

/** 0.37: Zeitpunkte für den Rückspeicher (performance.now) */
let lastSpeakEnd = 0;
let lastWakeAt = 0;
/** 0.54: Ende der letzten eigenen Aufnahme – der Vorlauf darf nie Ton aus der vorigen Aufnahme enthalten (sonst wird ein Satzstück doppelt erkannt) */
let lastRecStop = 0;

/** 0.37: Steckt in mehreren erkannten Sätzen genau ein Jarvis-Befehl, nur diesen Satz nehmen (Rest war Hintergrund) */
function pickCommandSentence(text: string, s: Settings): string {
  const parts = text.split(/(?<=[.!?…])\s+/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 2) return text;
  // 0.38.1: „Ja“/„Nein“ NIE aus einem Gemisch herauspicken – ein „Ja“ aus dem Fernseher dürfte sonst eine Karte
  // bestätigen (im Test gemessen: „Zwei Wochen war ich oben. … Ja. Jetzt bin ich besetzt.“ zählte als Bestätigung)
  const hit = parts.find((p) => !isVoiceConfirm(p) && !isVoiceCancel(p) && isKnownCommand(p, s));
  return hit ?? text;
}

function voiceOpts(s: Settings): SpeakOptions {
  const base: SpeakOptions = {
    lang: s.speechLang,
    voiceName: s.voiceName,
    rate: s.speechRate,
    engine: s.ttsEngine,
    piperLengthScale: s.piperLengthScale,
    volume: s.voiceVolume,
    maxSentences: s.speakShort ? 2 : 0
  };
  if (!voiceCatalog.length) return base;
  const prefs = { perLang: s.voicePerLang, defaultVoice: s.voiceDefault, fallback: s.voiceFallback, backup: s.voiceBackup };
  // Teil 3c: feste Stimme = immer die Stimme der Hauptsprache, egal welche Sprache der Satz zu haben scheint
  const main = voiceLangOf(s.speechLang) ?? 'de';
  return { ...base, pick: (lang) => voiceCandidates(s.voiceFixed ? main : voiceLangOf(lang) ?? 'de', prefs, voiceCatalog) };
}

/** 0.95: Notfall-Stimme – langsamer und deutlich (Piper length_scale größer), keine Satz-Kürzung */
function emergencyVoiceOpts(s: Settings): SpeakOptions {
  return { ...voiceOpts(s), piperLengthScale: EMERGENCY_LENGTH_SCALE, rate: Math.min(s.speechRate, 0.85), maxSentences: 0 };
}

function brainModel(s: Settings, b: AiStatus['active']) {
  if (!b) return '';
  return b === 'ollama' ? s.ollamaModel : s.models[b];
}

export function App() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [loaded, setLoaded] = useState(false);
  const [keys, setKeys] = useState<KeyStatus[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  // 0.54: Zuhören – Diktat, unfertiger Satz (wartet auf Fortsetzung), behaltener Text (nichts geht verloren)
  const [draft, setDraftState] = useState<{ mode: 'dictation' | 'pending' | 'kept'; text: string } | null>(null);
  const draftRef = useRef(draft);
  const setDraft = (d: { mode: 'dictation' | 'pending' | 'kept'; text: string } | null) => {
    draftRef.current = d;
    setDraftState(d);
  };
  const chainRef = useRef<Chain | null>(null);
  const lastVoiceSentRef = useRef<{ text: string; voiceEnd: number } | null>(null);
  const [state, setState] = useState<JarvisState>('idle');
  const [showSettings, setShowSettings] = useState<false | 'ai' | 'keys' | 'general' | 'check'>(false);
  const [showLearning, setShowLearning] = useState(false);
  // 0.56: Handy-Brücke – Fenster und „leise“ (Antworten auf Handy-Nachrichten nicht am Laptop vorlesen)
  const [showPhone, setShowPhone] = useState(false);
  const phoneQuietRef = useRef(false);
  // 0.61: Projekt-Bibliothek und aktive Rolle
  const [showProjects, setShowProjects] = useState(false);
  const [showProgrammer, setShowProgrammer] = useState(false);
  // 0.62: zuletzt erstellter QR-Code (Anzeige)
  const [qr, setQr] = useState<{ dataUrl: string; text: string } | null>(null);
  // 0.63: Übertragen-Fenster (mit vorgewählter Quelle)
  const [transfer, setTransfer] = useState<{ source: TransferSource | null } | null>(null);
  const [ytPanel, setYtPanel] = useState<'stats' | 'upload' | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [firstAidOpen, setFirstAidOpen] = useState(false);
  const [knowledgeOpen, setKnowledgeOpen] = useState(false);
  const [bahnOpen, setBahnOpen] = useState(false);
  const [anatomyOpen, setAnatomyOpen] = useState(false);
  const [harnessOpen, setHarnessOpen] = useState(false);
  // 1.1.0 (Phase 6): Agenten-Team + Live-Modi
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamGoal, setTeamGoal] = useState('');
  // 1.2.0 (Phase 7): Gebetszeiten, Pflege-Agenten, Echte Funktionen, Partikel-Untertitel
  const [prayerOpen, setPrayerOpen] = useState(false);
  const [careOpen, setCareOpen] = useState(false);
  const [careTab, setCareTab] = useState<'agents' | 'morning'>('agents');
  const [functionsOpen, setFunctionsOpen] = useState(false);
  // 1.3.0 (Phase 8): Panels, Lernkarten, Content, Nutzung, Avatar-Leben
  type P8Panel = 'phone-setup' | 'devices' | 'learning3' | 'caresim' | 'cases' | 'content' | 'health' | 'security' | 'photos' | 'solo' | 'home' | 'room' | 'usage' | null;
  const [p8Panel, setP8Panel] = useState<P8Panel>(null);
  const [showPromptHelper, setShowPromptHelper] = useState(false);
  const [reviewCards, setReviewCards] = useState<ReviewCard[]>(() => {
    try {
      const raw = localStorage.getItem('jarvis-review-cards');
      return raw ? (JSON.parse(raw) as ReviewCard[]) : [];
    } catch {
      return [];
    }
  });
  const [contentIdeas, setContentIdeas] = useState<ContentIdea[]>(() => {
    try {
      const raw = localStorage.getItem('jarvis-content-ideas');
      return raw ? (JSON.parse(raw) as ContentIdea[]) : [];
    } catch {
      return [];
    }
  });
  const [usageStats, setUsageStats] = useState<UsageStats>(() => {
    try {
      const raw = localStorage.getItem('jarvis-usage-v1');
      return raw ? (JSON.parse(raw) as UsageStats) : emptyStats();
    } catch {
      return emptyStats();
    }
  });
  const noteUse = useCallback((id: string) => {
    setUsageStats((s) => {
      const next = recordUse(s, id, new Date());
      try {
        localStorage.setItem('jarvis-usage-v1', JSON.stringify(next));
      } catch {
        /* Speicher voll – Zähler läuft im Speicher weiter */
      }
      return next;
    });
  }, []);
  const openP8 = useCallback(
    (panel: Exclude<P8Panel, null>, usageId: string) => {
      noteUse(usageId);
      setP8Panel(panel);
    },
    [noteUse]
  );
  const [avatarLife, setAvatarLife] = useState<AvatarLifeState>(() => createAvatarLife(Date.now()));
  const avatarLifeRef = useRef(avatarLife);
  avatarLifeRef.current = avatarLife;
  const p8Say = useCallback((t: string) => {
    const s = settingsRef.current;
    speaker.stop();
    if (t.trim()) speaker.speak(t, voiceOpts(s));
  }, []);
  const p8Chat = useCallback((msg: string) => {
    setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
  }, []);
  // Avatar-Leben: Geh-Schritte + Idle-Verhalten (nur Anzeige, Aktionen bleiben echt)
  useEffect(() => {
    if (settings.avatarLife === false) return;
    const iv = window.setInterval(() => {
      setAvatarLife((prev) => {
        let next = advanceWalk(prev, 150);
        next = avatarStep(next, { type: 'idle-tick', nowMs: Date.now() }, Date.now());
        next = idleBehavior(next, Date.now(), 7);
        return next;
      });
    }, 150);
    return () => window.clearInterval(iv);
  }, [settings.avatarLife]);
  // Avatar reagiert auf Jarvis-Zustand (zuhören/denken/sprechen)
  useEffect(() => {
    if (settings.avatarLife === false) return;
    if (state === 'listening') setAvatarLife((p) => avatarStep(p, { type: 'listening' }, Date.now()));
    else if (state === 'thinking') setAvatarLife((p) => avatarStep(p, { type: 'thinking' }, Date.now()));
    else if (state === 'speaking') setAvatarLife((p) => avatarStep(p, { type: 'speaking' }, Date.now()));
  }, [state, settings.avatarLife]);
  const anyApprovalPendingRef = useRef(false);
  // Ruhe-Modus an die Figur melden
  useEffect(() => {
    if (settings.avatarLife === false) return;
    setAvatarLife((p) => avatarStep(p, { type: 'quiet', on: settings.avatarQuiet }, Date.now()));
  }, [settings.avatarQuiet, settings.avatarLife]);
  // Schlaf-Erinnerung (Standard AUS, nur wenn im Gesundheits-Panel eingeschaltet)
  useEffect(() => {
    const check = () => {
      try {
        const raw = localStorage.getItem('jarvis-health-v1');
        if (!raw) return;
        const parsed = JSON.parse(raw) as { sleep?: SleepReminderSettings; days?: unknown };
        if (!parsed.sleep) return;
        const res = sleepReminderDue(parsed.sleep, new Date());
        if (res.due && res.message) {
          p8Chat('🌙 ' + res.message);
          const s = settingsRef.current;
          if (s.autoSpeak) speaker.speak(res.message, voiceOpts(s));
          parsed.sleep = { ...parsed.sleep, lastRemindedDate: new Date().toISOString().slice(0, 10) };
          localStorage.setItem('jarvis-health-v1', JSON.stringify(parsed));
        }
      } catch {
        /* defekte Daten ignorieren */
      }
    };
    check();
    const iv = window.setInterval(check, 60_000);
    return () => window.clearInterval(iv);
  }, [p8Chat]);
  // Nutzungs-Zähler für bestehende Panels (nur lokal, keine Inhalte)
  useEffect(() => {
    if (teamOpen) noteUse('team');
  }, [teamOpen, noteUse]);
  useEffect(() => {
    if (functionsOpen) noteUse('funktionen');
  }, [functionsOpen, noteUse]);
  const [lastCaption, setLastCaption] = useState('');
  const prayerNotifiedRef = useRef(new Set<string>());

  // 1.2.0 (Phase 7): Gebets-Erinnerung – prüft jede Minute, meldet nur wenn eingeschaltet (Standard AUS)
  useEffect(() => {
    const id = window.setInterval(() => {
      const s = settingsRef.current;
      if (!s.prayerReminder) return;
      const ps: PrayerSettings = {
        lat: s.prayerLat, lng: s.prayerLng, method: s.prayerMethod, asr: s.prayerAsr,
        reminderEnabled: s.prayerReminder, reminderMinutesBefore: s.prayerReminderMinutes, soundEnabled: s.prayerSound
      };
      const due = dueReminder(new Date(), ps);
      if (!due) return;
      const key = due.name + '-' + due.time.toISOString();
      if (prayerNotifiedRef.current.has(key)) return;
      prayerNotifiedRef.current.add(key);
      const msg = '🕌 Erinnerung: ' + due.label + ' ist um ' + due.time.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr.';
      setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
      if (s.prayerSound) speaker.speak(msg.replace('🕌 ', ''), voiceOpts(s));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);
  const teamReportedRef = useRef(new Set<string>());
  // 1.0.0 (Phase 5): Prompt-Vorlagen + Arbeitsweise (Schnell/Gründlich)
  const [templateId, setTemplateId] = useState<TemplateId | null>(null);
  const [effort, setEffort] = useState<EffortLevel>('schnell');
  // 0.99 (4b): Anruf wartet auf die zweite Bestätigung („Ja, anrufen“)
  const [pendingCall, setPendingCall] = useState<{ id: string; name: string } | null>(null);
  const pendingCallRef = useRef<{ id: string; name: string } | null>(null);
  pendingCallRef.current = pendingCall;
  // 0.80: Programme bedienen + „Aktualisiere dich“ – beides nur nach Freigabe
  const [uiPanel, setUiPanel] = useState<{ label: string; title: string; items: UiItem[] } | null>(null);
  const [pendingUi, setPendingUi] = useState<{ label: string; title: string; item: UiItem } | null>(null);
  const pendingUiRef = useRef<typeof pendingUi>(null);
  pendingUiRef.current = pendingUi;
  const uiShownAt = useRef(0);
  const [pendingUpdate, setPendingUpdate] = useState<{ version: string; mb: number; current: string } | null>(null);
  const pendingUpdateRef = useRef<typeof pendingUpdate>(null);
  pendingUpdateRef.current = pendingUpdate;
  const runUiClick = useCallback(async (p: { label: string; item: UiItem }) => {
    setPendingUi(null);
    const r = await window.jarvis.uiClick(p.label, p.item.id, p.item.name);
    return r.ok ? `Erledigt, ich habe in ${p.label} auf ${uiSpokenName(p.item.name)} geklickt.` : r.error ?? 'Das hat nicht geklappt.';
  }, []);
  // 0.81 A: Bildschirm-Video (nur auf Befehl, rotes Zeichen sichtbar)
  const recRef = useRef<{ mr: MediaRecorder; streams: MediaStream[]; timer: number; done: Promise<void> } | null>(null);
  const [recAt, setRecAt] = useState<number | null>(null);
  const [, setRecTick] = useState(0);
  useEffect(() => {
    if (!recAt) return;
    const id = window.setInterval(() => setRecTick((x) => x + 1), 1000);
    return () => window.clearInterval(id);
  }, [recAt]);
  // 0.81 E: Standort automatisch merken – nur wenn eingeschaltet (Standard aus), alle 30 Minuten
  useEffect(() => {
    if (!settings.locHistoryAuto) return;
    const tick = () =>
      void window.jarvis
        .travelWhereAmI()
        .then((p) => p && window.jarvis.locAdd({ lat: p.lat, lon: p.lon, acc: p.accuracy }, true))
        .catch(() => undefined);
    const first = window.setTimeout(tick, 60_000);
    const id = window.setInterval(tick, LOC_AUTO_MIN * 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [settings.locHistoryAuto]);
  const stopRec = useCallback(async (): Promise<string> => {
    const r = recRef.current;
    if (!r) return 'Es läuft gerade keine Aufnahme.';
    recRef.current = null;
    window.clearTimeout(r.timer);
    try {
      r.mr.stop();
    } catch {
      /* schon gestoppt */
    }
    await r.done;
    r.streams.forEach((st) => st.getTracks().forEach((t) => t.stop()));
    setRecAt(null);
    const e = await window.jarvis.recEnd();
    return e.ok && e.value ? recDoneReply(e.value.seconds, e.value.mp4) : e.error ?? 'Die Aufnahme konnte ich nicht speichern.';
  }, []);
  const stopRecRef = useRef(stopRec);
  stopRecRef.current = stopRec;
  const startRec = useCallback(async (audio: boolean): Promise<string> => {
    if (recRef.current) return 'Die Aufnahme läuft schon. Sag „Aufnahme stoppen“, wenn du fertig bist.';
    const src = await window.jarvis.recSource();
    if (!src.ok || !src.value) return src.error ?? 'Ich finde keinen Bildschirm zum Aufnehmen.';
    const streams: MediaStream[] = [];
    try {
      const screen = await navigator.mediaDevices.getUserMedia({ audio: false, video: { mandatory: { chromeMediaSource: 'desktop', chromeMediaSourceId: src.value, maxFrameRate: 30 } } } as unknown as MediaStreamConstraints);
      streams.push(screen);
      if (audio) {
        try {
          streams.push(await navigator.mediaDevices.getUserMedia({ audio: true }));
        } catch {
          /* ohne Ton weiter */
        }
      }
    } catch (err) {
      streams.forEach((st) => st.getTracks().forEach((t) => t.stop()));
      window.jarvis.uiLog(`Bildschirm-Aufnahme abgelehnt: ${String((err as Error)?.name ?? 'Fehler').slice(0, 40)}`);
      return 'Windows lässt die Bildschirmaufnahme gerade nicht zu.';
    }
    const b = await window.jarvis.recBegin();
    if (!b.ok) {
      streams.forEach((st) => st.getTracks().forEach((t) => t.stop()));
      return b.error ?? 'Die Aufnahme konnte ich nicht starten.';
    }
    const tracks = streams.flatMap((st) => st.getTracks());
    const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : 'video/webm';
    const mr = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    let chain = Promise.resolve();
    mr.ondataavailable = (e) => {
      if (e.data.size) chain = chain.then(async () => void (await window.jarvis.recChunk(await e.data.arrayBuffer())));
    };
    const done = new Promise<void>((res) => {
      mr.onstop = () => void chain.then(() => res());
    });
    mr.start(3000);
    const timer = window.setTimeout(() => {
      void stopRecRef.current().then((m) => setNotice('⏹ 30 Minuten erreicht – ' + m));
    }, REC_MAX_MS);
    recRef.current = { mr, streams, timer, done };
    setRecAt(Date.now());
    window.jarvis.uiLog(`Bildschirm-Aufnahme läuft (${audio && streams.length > 1 ? 'mit Ton' : 'ohne Ton'})`);
    return `Aufnahme läuft${audio ? (streams.length > 1 ? ', mit Ton vom Mikrofon' : ', aber ohne Ton, das Mikrofon war nicht frei') : ', ohne Ton'}. Oben siehst du den roten Punkt. Sag „Aufnahme stoppen“, wenn du fertig bist.`;
  }, []);
  // 0.81 C: Aufgaben in mehreren Schritten
  const [plan, setPlan] = useState<{ goal: string; steps: PlanStep[]; cur: number } | null>(null);
  const planRef = useRef<typeof plan>(null);
  planRef.current = plan;
  const runPlanCommand = useCallback(async (cmd: string) => {
    const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
    for (let i = 0; i < 60 && sendingRef.current; i++) await wait(250);
    window.jarvis.uiLog('Plan: Jarvis-Schritt ausgeführt (Freigabe des Inhabers)');
    await sendRef.current(cmd);
  }, []);
  // 0.81 D: Sicherung in Google Drive – Hochladen nur nach echtem Mausklick
  const [pendingDrive, setPendingDrive] = useState<{ id: string; name: string; kb: number; parts: string[] } | null>(null);
  // 0.81 E/F: Standort-Verlauf (nur lokal) und Gebärden lernen
  const [locView, setLocView] = useState<{ title: string; entries: LocEntry[] } | null>(null);
  const [signOpen, setSignOpen] = useState(false);
  // 0.82: Technik-Lexikon (DevDocs offline)
  const [tech, setTech] = useState<{ pkg: string; term: string; hit: TechResult | null } | null>(null);
  const pendingDriveRef = useRef<typeof pendingDrive>(null);
  pendingDriveRef.current = pendingDrive;
  const runUpdate = useCallback(async (version: string) => {
    setPendingUpdate(null);
    const r = await window.jarvis.updateInstall(version);
    return r.ok ? `Ich installiere jetzt Version ${version} und bin gleich wieder da.` : r.error ?? 'Das Update hat nicht geklappt.';
  }, []);
  const [mailbox, setMailbox] = useState<{ view: 'alle' | 'abos'; group?: import('../shared/mailbox').MailGroup } | null>(null);
  const [wiki, setWiki] = useState<{ term: string; hit: WikiHit | null } | null>(null);
  const [videoEdit, setVideoEdit] = useState<{ op: VideoOp | null; range?: TrimRange } | null>(null);
  const [reel, setReel] = useState<{ template: ReelTemplate; fileHint: string | null } | null>(null);
  const [uiaCard, setUiaCard] = useState<{ found: string; window: string; card: string } | null>(null);
  const [formCard, setFormCard] = useState<string | null>(null);
  // 0.64: Web-Hilfe
  const [webAgent, setWebAgent] = useState<{ url: string | null; task: string } | null>(null);
  const [role, setRoleState] = useState<string | null>(null);
  const roleRef = useRef<string | null>(null);
  const setRole = (id: string | null) => {
    roleRef.current = id;
    setRoleState(id);
  };
  // 0.57: Dolmetscher (a = eigene Sprache, b = Sprache des Gegenübers)
  const [interp, setInterpState] = useState<{ a: string; b: string; items: InterpItem[]; busy: boolean } | null>(null);
  const interpRef = useRef(interp);
  const setInterp = (v: typeof interp) => {
    interpRef.current = v;
    setInterpState(v);
  };
  const interpLastSaid = useRef('');
  // 0.53: Lernen PFK – Start per Sprachbefehl und Sprach-Eingaben ans Lern-Fenster
  const [learnStart, setLearnStart] = useState<LearnStart | null>(null);
  // 0.88: Meine Bücher
  const [booksView, setBooksView] = useState<BooksStart | null>(null);
  // 0.89.1: Quiz im Handy-Chat
  const phoneQuizRef = useRef<PhoneQuiz | null>(null);
  // 0.92: Arc-Reaktor-Startanimation (nur „Design Iron Man“, 2,8 s)
  const [arcBoot, setArcBoot] = useState(true);
  useEffect(() => {
    const t = setTimeout(() => setArcBoot(false), 2800);
    return () => clearTimeout(t);
  }, []);
  // 0.85 q2: Rückfrage bei unsicher verstandenem Befehl
  const [choice, setChoice] = useState<{ options: string[] } | null>(null);
  const choiceRef = useRef(choice);
  choiceRef.current = choice;
  // 0.87: laufendes Projekt-Interview (Thema + bisherige Antworten)
  const interviewRef = useRef<{ topic: string; answers: string[] } | null>(null);
  // 0.84: Betrugs-Check, Sicherheits-Check, Prüfungs-Lernplan
  const [scamView, setScamView] = useState<{ text: string; result: ScamFull | null; autoAi?: boolean } | null>(null);
  const [secView, setSecView] = useState<{ items: SecItem[]; level: 'ok' | 'warn' | 'bad' } | null>(null);
  const [studyView, setStudyView] = useState<{ draft: StudyDraft | null; nonce: number } | null>(null);
  const studyPlanRef = useRef<StudyPlan | null>(null);
  const pendingStudyRef = useRef<(StudyDraft & { exam: string }) | null>(null);
  useEffect(() => {
    void window.jarvis.studyGet().then((r) => {
      if (r.ok && r.value) studyPlanRef.current = r.value.plan;
    });
  }, []);
  const learnVoiceRef = useRef<LearnVoiceHandler | null>(null);
  const showLearningRef = useRef(false);
  showLearningRef.current = showLearning;
  learnOpen = showLearning;
  const [showToolsAgent, setShowToolsAgent] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [ai, setAi] = useState<AiStatus | null>(null);
  /** Termine neu laden, z. B. nach dem Verbinden in den Einstellungen */
  const [calRefresh, setCalRefresh] = useState(0);

  const refreshAi = useCallback(() => window.jarvis.aiStatus().then(setAi).catch(() => undefined), []);

  // Online/Offline-Zustand regelmäßig prüfen – und sofort, wenn Windows einen Wechsel meldet
  useEffect(() => {
    refreshAi();
    const t = setInterval(refreshAi, 8000);
    window.addEventListener('online', refreshAi);
    window.addEventListener('offline', refreshAi);
    return () => {
      clearInterval(t);
      window.removeEventListener('online', refreshAi);
      window.removeEventListener('offline', refreshAi);
    };
  }, [refreshAi]);

  const activeReq = useRef<string | null>(null);
  /** Zerlegt die gerade entstehende Antwort in Sätze zum sofortigen Vorlesen */
  const sentenceStream = useRef<SentenceStreamer | null>(null);
  /** Antwort, deren Vorlesen der Benutzer unterbrochen hat – spät eintreffende Stücke nicht mehr sprechen */
  const mutedReq = useRef<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  // 0.99: Bahn-Alarme (Verspätung/Ausfall der überwachten Fahrt) anzeigen + vorlesen
  useEffect(() => {
    const off = window.jarvis.onBahnAlert?.((text) => {
      setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: text, createdAt: Date.now() }]);
      const s = settingsRef.current;
      if (s.autoSpeak) speaker.speak(text, voiceOpts(s));
    });
    return () => off?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // 0.99: Handy lässt den Laptop klingeln → Meldung + Ansage (Ton macht der Hauptprozess)
  useEffect(() => {
    const off = window.jarvis.onDevicesRingLaptop?.(() => {
      const text = '🔔 Dein Handy sucht dich – hier ist dein Laptop. Ich bin an und verbunden.';
      setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: text, createdAt: Date.now() }]);
      const s = settingsRef.current;
      if (s.autoSpeak) speaker.speak('Dein Handy sucht dich. Hier ist dein Laptop.', voiceOpts(s));
    });
    return () => off?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wenn eine Satz-Lücke entsteht, während die Antwort noch geschrieben wird → „denke nach“ statt „bereit“
  /** 0.57: nach dem Sprechen im Gespräch sicher wieder zuhören (auch wenn der Zustand schon „idle“ war) */
  const kickListenRef = useRef<() => void>(() => undefined);
  const speaker = useMemo(() => {
    const sp = new Speaker(
      (on) => {
        if (!on) lastSpeakEnd = performance.now(); // 0.37: ab hier darf der Rückspeicher Stimme des Inhabers liefern
        if (!on) setTimeout(() => kickListenRef.current(), 450);
        setState((s) => (on ? 'speaking' : s === 'speaking' ? (activeReq.current ? 'thinking' : 'idle') : s));
      },
      createPiperBackend((msg) => console.warn('Piper:', msg))
    );
    // Fällt Piper aus, spricht automatisch die Windows-Stimme (Hedda/Katja/Stefan) – einmal kurz darauf hinweisen
    let warned = false;
    sp.onFallback = (reason) => {
      window.jarvis.uiLog(`Stimme: ${reason}`);
      if (!warned) setNotice(reason);
      warned = true;
    };
    // 0.75: spürbare Pausen zwischen Sätzen protokollieren (z. B. wenn der Arbeitsspeicher voll ist)
    sp.onPause = (ms) => window.jarvis.uiLog(`Vorlesen: Pause ${ms} ms zwischen zwei Sätzen`);
    // V1: welche Stimme hat zuletzt gesprochen (für den Systemcheck/automatische Tests, nur im Speicher)
    sp.onVoiceUsed = (v, text) => {
      const w = window as unknown as { __jarvisVoiceLog?: { voice: string; text: string; at: number }[] };
      (w.__jarvisVoiceLog ??= []).push({ voice: v ? v.id : 'windows:automatisch', text: text.slice(0, 60), at: Date.now() });
      if (w.__jarvisVoiceLog.length > 50) w.__jarvisVoiceLog.shift();
    };
    return sp;
  }, []);
  // 1.1.0: Team-Berichte landen im Chat (mit Stimme), auch wenn das Panel zu ist
  useEffect(
    () =>
      window.jarvis.onTeamProgress((b) => {
        for (const t of b.tasks) {
          if ((t.status === 'erledigt' || t.status === 'fehlgeschlagen' || t.status === 'abgebrochen') && t.ergebnis && !teamReportedRef.current.has(t.id)) {
            teamReportedRef.current.add(t.id);
            const report = t.ergebnis;
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: report, createdAt: Date.now() }]);
            const st = settingsRef.current;
            if (st.autoSpeak) speaker.speak(report.slice(0, 600), voiceOpts(st));
          }
        }
      }),
    []
  );
  /** V1: Hörprobe genau dieser einen Stimme (ohne Rückfall – so hört man, ob SIE funktioniert) */
  const previewVoice = useCallback(
    (v: VoiceInfo) => {
      const s = settingsRef.current;
      window.jarvis.uiLog(`Hörprobe: ${v.name} (${v.lang}, ${v.engine})`);
      speaker.speak(SAMPLE_TEXT[v.lang](s.userName), { ...voiceOpts(s), pick: () => [v] });
    },
    [speaker]
  );
  // V1: Stimmen-Katalog laden (Piper + Windows); danach gelten die Stimmen je Sprache
  const [, setVoiceCount] = useState(0);
  useEffect(() => {
    void loadVoiceCatalog().then((c) => {
      voiceCatalog = c;
      setVoiceCount(c.length);
      window.jarvis.uiLog(`Stimmen gefunden: ${c.map((v) => `${v.name} (${v.lang}, ${v.engine})`).join(', ') || 'keine'}`);
    });
  }, []);
  const stopRecordingRef = useRef<() => void>(() => undefined);
  const recorder = useMemo(() => new Recorder(() => stopRecordingRef.current()), []);

  // ---------- Start ----------
  useEffect(() => {
    (async () => {
      const [s, k, h, st] = await Promise.all([
        window.jarvis.getSettings(),
        window.jarvis.getKeyStatus(),
        window.jarvis.loadHistory(),
        window.jarvis.aiStatus()
      ]);
      setSettings(s);
      setKeys(k);
      setMessages(h);
      setAi(st);
      setLoaded(true);
      if (!st.active) {
        setNotice(st.message ?? 'Kein KI-Gehirn verfügbar.');
      } else if (st.message) {
        setNotice(st.message);
      } else if (
        ((s.autoMorning && shouldAutoMorning(s.lastMorningDay)) || (s.autoEvening && shouldAutoEvening(s.lastEveningDay))) &&
        (await window.jarvis.isVisible())
      ) {
        setTimeout(() => morningRef.current(), 800);
      } else if (s.autoSpeak) {
        setTimeout(() => speaker.speak(greeting(s.userName), voiceOpts(s)), 600);
      }
    })();
  }, [speaker]);

  // Verlauf speichern
  useEffect(() => {
    if (!loaded || activeReq.current) return;
    window.jarvis.saveHistory(messages);
  }, [messages, loaded, state]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  // ---------- Antworten der KI empfangen ----------
  useEffect(() => {
    return window.jarvis.onChatEvent((ev: ChatEvent) => {
      if (ev.requestId !== activeReq.current) return;
      if (ev.type === 'route') {
        setMessages((ms) => ms.map((m) => (m.id === ev.requestId ? { ...m, provider: ev.provider, model: ev.model } : m)));
        setNotice(ev.notice ?? null);
      } else if (ev.type === 'chunk') {
        if (reqStartedAt.current) {
          setLastLatency(Date.now() - reqStartedAt.current);
          window.jarvis.uiLog(`Erstes Wort nach ${Date.now() - reqStartedAt.current} ms`);
          reqStartedAt.current = 0;
        }
        setMessages((ms) => ms.map((m) => (m.id === ev.requestId ? { ...m, content: m.content + ev.text } : m)));
        // Satz für Satz vorlesen, während die Antwort noch entsteht (Online und Offline gleich)
        const s = settingsRef.current;
        if (s.autoSpeak && !phoneQuietRef.current && mutedReq.current !== ev.requestId) {
          if (!sentenceStream.current) {
            sentenceStream.current = new SentenceStreamer();
            speaker.beginStream(voiceOpts(s));
          }
          if (speaker.streaming) for (const sentence of sentenceStream.current.push(ev.text)) speaker.enqueue(sentence);
        }
      } else if (ev.type === 'done') {
        activeReq.current = null;
        setMessages((ms) => ms.map((m) => (m.id === ev.requestId ? { ...m, content: ev.text, provider: ev.provider, model: ev.model } : m)));
        const s = settingsRef.current;
        window.jarvis.aiStatus().then(setAi).catch(() => undefined);
        const streamer = sentenceStream.current;
        sentenceStream.current = null;
        if (streamer && speaker.streaming) {
          // Rest der Antwort vorlesen; Sprechen endet, wenn die Warteschlange leer ist
          for (const sentence of streamer.flush()) speaker.enqueue(sentence);
          speaker.endStream();
        } else if (!streamer && s.autoSpeak && !phoneQuietRef.current && mutedReq.current !== ev.requestId) {
          // Anbieter ohne Teilstücke: ganze Antwort vorlesen
          speaker.speak(ev.text, voiceOpts(s));
        }
        setState(speaker.speaking ? 'speaking' : 'idle');
      } else if (ev.type === 'error') {
        activeReq.current = null;
        window.jarvis.aiStatus().then(setAi).catch(() => undefined);
        const aborted = ev.message === 'Abgebrochen.';
        const streamer = sentenceStream.current;
        sentenceStream.current = null;
        if (streamer && speaker.streaming) {
          if (aborted) speaker.stop();
          else speaker.endStream(); // bereits gesprochene Sätze zu Ende sprechen, Fehler nicht vorlesen
        }
        setMessages((ms) =>
          ms
            .map((m) => (m.id === ev.requestId ? { ...m, content: m.content || (aborted ? '' : ev.message), error: !aborted && !m.content } : m))
            .filter((m) => m.content)
        );
        setState(aborted ? 'idle' : 'error');
        if (!aborted) setTimeout(() => setState((s) => (s === 'error' ? 'idle' : s)), 3500);
        // Stufe 4: im Gespräch den Grund kurz SAGEN (sonst wartet man vergeblich) – nur den ersten Satz
        const st = settingsRef.current;
        if (!aborted && convRef.current && st.autoSpeak && !(streamer && speaker.streaming)) speaker.speak(spokenError(ev.message), voiceOpts(st));
      }
    });
  }, [speaker]);

  // Stufe 4: Sicherheitsnetz – „Ich denke nach“ höchstens 5 Minuten (der Hauptprozess bricht selbst nach 40 s/4 min ab)
  useEffect(() => {
    if (state !== 'thinking') return;
    const t = setTimeout(() => {
      const id = activeReq.current;
      if (!id) return;
      window.jarvis.uiLog('Sicherheitsnetz: Antwort hat über 5 Minuten gedauert - abgebrochen');
      void window.jarvis.abortChat(id);
      activeReq.current = null;
      setState('idle');
      setNotice('Das hat zu lange gedauert – ich habe die Anfrage abgebrochen. Bitte versuch es noch einmal.');
    }, 300_000);
    return () => clearTimeout(t);
  }, [state]);

  const saveSettings = useCallback(async (patch: Partial<Settings>) => {
    const s = await window.jarvis.saveSettings(patch);
    setSettings(s);
    setKeys(await window.jarvis.getKeyStatus());
    window.jarvis.aiStatus().then(setAi).catch(() => undefined);
  }, []);

  const setMode = useCallback(
    async (mode: AiMode) => {
      await saveSettings({ aiMode: mode });
      const st = await window.jarvis.aiStatus();
      setAi(st);
      setNotice(st.active ? (st.message ?? null) : (st.message ?? 'Kein KI-Gehirn verfügbar.'));
    },
    [saveSettings]
  );

  /** Nach einer Antwort ohne KI (Listen, Bestätigung): Gesprächsmodus weiterführen */
  const afterReplyRef = useRef<() => void>(() => undefined);
  /** true, solange send() noch vor der KI-Anfrage arbeitet */
  const sendingRef = useRef(false);
  // ---------- Gesprächsmodus ----------
  const [conv, setConv] = useState(false);
  const convRef = useRef(false);

  /** Stufe 1: wie oft hintereinander nur Geräusch/Hintergrund kam · Stufe 2: zuletzt erkannte gesprochene Sprache */
  const noiseStrikes = useRef(0);
  // Teil 6: Zeitmessung (erstes Wort) und Modus-Wahl des Inhabers („Jarvis, Notfall“ / „Fokus“ / „alles gut“)
  const reqStartedAt = useRef(0);
  const [lastLatency, setLastLatency] = useState<number | null>(null);
  const [manualMode, setManualMode] = useState<ManualMode>(null);
  const manualModeRef = useRef<ManualMode>(null);
  manualModeRef.current = manualMode;
  // 0.95: Notfall-Ablauf (große Ansicht, ruhige Führung) + „Bildschirm wird angesehen“-Hinweis
  const [emergency, setEmergency] = useState<EmergencyState>(EMERGENCY_END);
  const emergencyRef = useRef<EmergencyState>(EMERGENCY_END);
  emergencyRef.current = emergency;
  const [phoneReady, setPhoneReady] = useState(false);
  const [screenSeeing, setScreenSeeing] = useState(false);
  // 0.36: offene PC-Freigabe (Herunterfahren …) – bestätigt per Klick oder gesprochenem „Ja“, nie per Geste
  const [pendingPc, setPendingPc] = useState<GuardedAction | null>(null);
  // 0.95: offene PC-Freigabe (erweiterter Zugriff) + Aufräum-Liste + winget-Treffer
  const [pendingPcExtra, setPendingPcExtra] = useState<PcExtraCommand | null>(null);
  const pendingPcExtraRef = useRef<PcExtraCommand | null>(null);
  pendingPcExtraRef.current = pendingPcExtra;
  const [wingetPkgs, setWingetPkgs] = useState<WingetPackage[] | null>(null);
  const [cleanup, setCleanup] = useState<{ candidates: CleanupCandidate[]; freeBefore: number; freeNow: number } | null>(null);
  const [pcBusy, setPcBusy] = useState(false);
  // 0.95: Knopf-Modus (Diktieren) vs. Freisprech-Modus („Hey Jarvis“)
  const micModeRef = useRef<MicMode>('button');
  const [recUi, setRecUi] = useState<{ startedAt: number; bars: number[] } | null>(null);
  const [diskFree, setDiskFree] = useState<number | null>(null);
  useEffect(() => {
    const load = () => void window.jarvis.desktopStats().then((d) => setDiskFree(d.diskFree)).catch(() => undefined);
    load();
    const id = setInterval(load, 30_000);
    return () => clearInterval(id);
  }, []);
  // Aufnahme-Anzeige: Pegel + Zeit, solange aufgenommen wird
  useEffect(() => {
    if (state !== 'listening') { setRecUi(null); return; }
    const startedAt = Date.now();
    setRecUi({ startedAt, bars: [] });
    const id = setInterval(() => setRecUi((r) => (r ? { startedAt: r.startedAt, bars: [...r.bars.slice(-47), Math.min(1, recorder.level)] } : r)), 120);
    return () => clearInterval(id);
  }, [state, recorder]);
  // 0.93: Prüf-Karte für Gehörtes, Datei-Treffer, Gebärdensprache-Karte
  const [review, setReview] = useState<{ text: string; autoSendMs: number } | null>(null);
  const reviewRef = useRef<{ text: string; autoSendMs: number } | null>(null);
  reviewRef.current = review;
  const reviewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [fileHits, setFileHits] = useState<{ name: string; path: string; folder: string; size: number; modified: number }[] | null>(null);
  const fileHitsRef = useRef<typeof fileHits>(null);
  fileHitsRef.current = fileHits;
  const [signCard, setSignCard] = useState<string | null>(null);
  // 0.38.3: Countdown vor Herunterfahren/Neustart/Abmelden (30 s, abbrechbar)
  const [power, setPower] = useState<{ title: string; until: number } | null>(null);
  const powerRef = useRef(power);
  powerRef.current = power;
  const [powerNow, setPowerNow] = useState(Date.now());
  useEffect(() => window.jarvis.onPowerCountdown((v) => setPower(v ? { title: v.title, until: v.until } : null)), []);
  useEffect(() => {
    if (!power) return;
    const id = setInterval(() => setPowerNow(Date.now()), 250);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && void window.jarvis.powerAbort('Esc-Taste');
    window.addEventListener('keydown', esc);
    return () => {
      clearInterval(id);
      window.removeEventListener('keydown', esc);
    };
  }, [power]);
  // 0.38: Notfall-Taktgeber und Notfall-Protokoll
  const [cpr, setCpr] = useState<{ running: boolean; startedAt: number }>({ running: false, startedAt: 0 });
  const [protocol, setProtocol] = useState<string[]>([]);
  const protocolOn = useRef(false);
  const beats = useRef(0);
  const addProtocol = useCallback((event: string) => {
    const line = protocolLine(new Date(), event);
    setProtocol((p) => [...p, line]);
    window.jarvis.notfallLog(line);
  }, []);
  const stopCpr = useCallback(() => {
    setCpr((c) => {
      if (c.running) {
        const sec = (Date.now() - c.startedAt) / 1000;
        window.jarvis.uiLog(`Takt gemessen: ${beats.current} Schlaege in ${sec.toFixed(1)} s - ${Math.round((beats.current - 1) / (sec / 60))} pro Minute`);
        beats.current = 0;
        const line = protocolLine(new Date(), `Takt beendet nach ${elapsedText(Date.now() - c.startedAt)}`);
        setProtocol((p) => [...p, line]);
        window.jarvis.notfallLog(line);
      }
      return { running: false, startedAt: 0 };
    });
  }, []);
  const speakEmergency = useCallback((text: string) => {
    const s = settingsRef.current;
    speaker.stop();
    if (text.trim()) speaker.speak(text, emergencyVoiceOpts(s));
  }, [speaker]);
  const startEmergencyFlow = useCallback(
    (testMode: boolean) => {
      const st = emergencyStart(testMode);
      setEmergency(st);
      emergencyRef.current = st;
      if (!testMode) {
        setManualMode('alarm');
        protocolOn.current = true;
        addProtocol('Notfall-Ablauf gestartet');
      }
      void window.jarvis
        .phoneStatus()
        .then((ps) => setPhoneReady(ps.running && ps.devices.length > 0))
        .catch(() => setPhoneReady(false));
      window.jarvis.uiLog(testMode ? 'Notfall: Testmodus gestartet' : 'Notfall: Ablauf gestartet');
      speakEmergency((testMode ? 'Testmodus. ' : '') + EMERGENCY_TEXTS.call112.spoken);
    },
    [addProtocol, speakEmergency]
  );
  const endEmergencyFlow = useCallback(() => {
    const wasTest = emergencyRef.current.testMode;
    setEmergency(EMERGENCY_END);
    emergencyRef.current = EMERGENCY_END;
    setManualMode(null);
    stopCpr();
    if (protocolOn.current) addProtocol('Notfall beendet („Alles gut“)');
    protocolOn.current = false;
    setTimeout(() => setProtocol([]), 400);
    window.jarvis.uiLog(wasTest ? 'Notfall: Test beendet' : 'Notfall: beendet');
    speakEmergency(wasTest ? 'Test beendet. Es wurde nichts angerufen.' : 'Alles klar. Ich bin wieder im normalen Modus. Pass auf dich auf.');
  }, [addProtocol, speakEmergency, stopCpr]);
  const answerEmergency = useCallback(
    (patch: EmergencyAnswers) => {
      const next = emergencyNext(emergencyRef.current, patch);
      setEmergency(next);
      emergencyRef.current = next;
      if (!next.testMode) addProtocol(`Notfall-Schritt: ${EMERGENCY_TEXTS[next.step].title}`);
      speakEmergency(EMERGENCY_TEXTS[next.step].spoken);
    },
    [addProtocol, speakEmergency]
  );
  // 0.38: Gliederung wartet auf Bestätigung (Klick oder „Ja“)
  const [pendingOffice, setPendingOffice] = useState<{ kind: 'pptx' | 'docx'; outline: Outline; topic?: string; wishes?: OfficeWishes } | null>(null);
  // 1.3.0 (Phase 8): Avatar wartet sichtbar an der Freigabe-Karte (überspringt nie eine Freigabe)
  const anyApprovalPending = !!(pendingPc || pendingPcExtra || pendingOffice || pendingUi || pendingUpdate || pendingDrive);
  anyApprovalPendingRef.current = anyApprovalPending;
  const approvalWasPending = useRef(false);
  useEffect(() => {
    if (settingsRef.current.avatarLife === false) return;
    if (anyApprovalPending && !approvalWasPending.current) setAvatarLife((p) => avatarStep(p, { type: 'approval-needed' }, Date.now()));
    if (!anyApprovalPending && approvalWasPending.current) setAvatarLife((p) => avatarStep(p, { type: 'approval-done' }, Date.now()));
    approvalWasPending.current = anyApprovalPending;
  }, [anyApprovalPending]);
  const pendingOfficeRef = useRef(pendingOffice);
  pendingOfficeRef.current = pendingOffice;
  const buildPendingOffice = useCallback(async () => {
    const p = pendingOfficeRef.current;
    if (!p) return 'Gerade liegt keine Gliederung bereit.';
    setPendingOffice(null);
    setState('thinking');
    setNotice(p.kind === 'pptx' ? '📊 Ich baue die Folien …' : '📝 Ich schreibe die Ausarbeitung …');
    const r = await window.jarvis.officeBuild(p.kind, p.outline).catch((err) => ({ ok: false, error: String(err) }) as const);
    setNotice(null);
    setState('idle');
    if (!r.ok || !('value' in r) || !r.value) return `Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`;
    const inBrand = r.value.brand ? ' in deinem Business-Design' : '';
    return p.kind === 'pptx'
      ? `Fertig. Die Präsentation „${r.value.title}“ hat ${r.value.parts + 1} Folien mit Sprechernotizen${inBrand} und ist in PowerPoint geöffnet. Gespeichert in Dokumente, Ordner Jarvis-Dokumente.`
      : `Fertig. Die Ausarbeitung „${r.value.title}“${inBrand} ist in Word geöffnet. Gespeichert in Dokumente, Ordner Jarvis-Dokumente.`;
  }, []);
  // 0.37: Assistent „Mikrofon einrichten“ (Einstellungen → Stimme oder „Jarvis, richte das Mikrofon ein“)
  const [showMicSetup, setShowMicSetup] = useState(false);
  // 0.40: Karte im Jarvis-Fenster (bleibt stehen, bis man sie schließt)
  const [mapOpen, setMapOpen] = useState(false);
  // 0.50: Speicher-Assistent
  const [showStorage, setShowStorage] = useState(false);
  const [mapBig, setMapBig] = useState(false);
  const [mapTarget, setMapTarget] = useState<MapTarget | null>(null);
  const mapTargetRef = useRef<MapTarget | null>(null);
  mapTargetRef.current = mapTarget;
  // 0.38.4: Während der Einrichtung hört NUR der Assistent zu – sonst führt Jarvis die Testsätze als Befehle aus
  // (gemessen 28.11., 19:49: „Jarvis, öffne Word“ öffnete Word, „Erstelle eine Präsentation …“ baute eine Gliederung, „Mein Name ist …“ änderte den Namen)
  const showMicSetupRef = useRef(false);
  showMicSetupRef.current = showMicSetup;
  useEffect(() => {
    if (showMicSetup && convRef.current) endConversationRef.current(undefined, 'Mikrofon einrichten');
  }, [showMicSetup]);
  useEffect(() => {
    RecorderClass.choice = { deviceId: settings.micDeviceId, noiseSuppression: settings.micNoiseSuppression, voiceIsolation: settings.micVoiceIsolation, gain: settings.micGainByDevice[settings.micDeviceId] ?? 1 };
  }, [settings.micDeviceId, settings.micNoiseSuppression, settings.micVoiceIsolation, settings.micGainByDevice]);
  useEffect(() => {
    const open = () => setShowMicSetup(true);
    window.addEventListener('jarvis:mic-setup', open);
    return () => window.removeEventListener('jarvis:mic-setup', open);
  }, []);
  const pendingPcRef = useRef<GuardedAction | null>(null);
  pendingPcRef.current = pendingPc;
  // Schutz gegen versehentliche Klicks: Bestätigen zählt erst 1 s nach dem Erscheinen der Karte
  const pcShownAt = useRef(0);
  useEffect(() => {
    if (pendingPc) pcShownAt.current = Date.now();
  }, [pendingPc]);
  const runPc = useCallback(async (a: GuardedAction, via: 'Klick' | 'Stimme') => {
    setPendingPc(null);
    window.jarvis.uiLog(`PC-Freigabe ${a} per ${via}`);
    const r = await window.jarvis.desktopGuarded(a);
    return r.message || (r.ok ? 'Erledigt.' : 'Das hat nicht geklappt.');
  }, []);
  // 0.95: erweiterten PC-Befehl nach Freigabe ausführen – ehrliche Meldung aus dem Hauptprozess
  const runPcExtra = useCallback(async (cmd: PcExtraCommand, via: 'Klick' | 'Stimme'): Promise<string> => {
    window.jarvis.uiLog(`PC-Freigabe ${cmd.kind} per ${via}`);
    setPcBusy(true);
    try {
      if (cmd.kind === 'settingsPage') {
        const r = await window.jarvis.pcOpenSettings(cmd.page.id);
        return r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Die Einstellungen konnten nicht geöffnet werden.'}`;
      }
      if (cmd.kind === 'theme') {
        const r = await window.jarvis.pcSetTheme(cmd.dark);
        return r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Der Modus konnte nicht geändert werden.'}`;
      }
      if (cmd.kind === 'volumeSet') {
        const r = await window.jarvis.pcSetVolume(cmd.pct);
        return r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Die Lautstärke konnte nicht gesetzt werden.'}`;
      }
      if (cmd.kind === 'brightnessSet') {
        const r = await window.jarvis.pcSetBrightness(cmd.pct);
        return r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Die Helligkeit konnte nicht gesetzt werden.'}`;
      }
      if (cmd.kind === 'create') {
        const r = await window.jarvis.pcCreate(cmd.what, cmd.name, cmd.place, cmd.content);
        return r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Das konnte nicht erstellt werden.'}`;
      }
      if (cmd.kind === 'winget') {
        const r = await window.jarvis.pcWingetSearch(cmd.query);
        if (!r.ok || !r.value?.length) return `Nicht ausgeführt: ${r.error ?? 'Kein Paket gefunden.'}`;
        setWingetPkgs(r.value);
        const b = r.value[0];
        return `Ich habe ein Paket gefunden: ${b.name}, Version ${b.version}, Quelle ${b.source} (ID ${b.id}). Installiert wird erst, wenn du in der Karte auf „Installieren“ klickst.`;
      }
      // cleanup: nur scannen (lesend), gelöscht wird je Posten nach eigener Freigabe
      const r = await window.jarvis.pcCleanupScan();
      if (!r.ok || !r.value) return `Nicht ausgeführt: ${r.error ?? 'Der Scan ist fehlgeschlagen.'}`;
      setCleanup({ candidates: r.value.candidates, freeBefore: r.value.freeBefore, freeNow: r.value.freeBefore });
      const del = r.value.candidates.filter((c) => c.deletable);
      const sum = del.reduce((x, c) => x + c.bytes, 0);
      return del.length
        ? `Ich habe ${del.length} Posten gefunden, zusammen ${bytesText(sum)}. Die Liste steht unten – gelöscht wird nur, was du einzeln freigibst. Persönliche Dateien sind nie dabei.`
        : 'Ich habe nichts zum Aufräumen gefunden. Persönliche Dateien schaue ich mir dafür nicht an.';
    } finally {
      setPcBusy(false);
    }
  }, []);
  const pcExtraTitle = (cmd: PcExtraCommand): { title: string; what: string; btn: string } => {
    switch (cmd.kind) {
      case 'settingsPage': return { title: `${cmd.page.label} öffnen?`, what: `Windows öffnet die Seite „${cmd.page.label}“. Geändert wird dabei nichts.`, btn: 'Öffnen' };
      case 'theme': return { title: cmd.dark ? 'Dunkelmodus einschalten?' : 'Hellmodus einschalten?', what: 'Jarvis ändert die Windows-Farbeinstellung und prüft danach den neuen Wert. Rückgängig geht es mit dem Gegenbefehl.', btn: cmd.dark ? 'Dunkelmodus an' : 'Hellmodus an' };
      case 'volumeSet': return { title: `Lautstärke auf ${cmd.pct} % stellen?`, what: 'Jarvis stellt die Windows-Lautstärke und liest den Wert danach zurück.', btn: 'Stellen' };
      case 'brightnessSet': return { title: `Helligkeit auf ${cmd.pct} % stellen?`, what: 'Jarvis stellt die Bildschirm-Helligkeit und liest den Wert danach zurück. Geht das auf diesem Laptop nicht, sagt Jarvis es ehrlich.', btn: 'Stellen' };
      case 'winget': return { title: `„${cmd.query}“ installieren?`, what: 'Jarvis sucht zuerst nur (winget, lesend) und zeigt dir das genaue Paket. Installiert wird erst nach deinem Klick auf „Installieren“ in der nächsten Karte.', btn: 'Paket suchen' };
      case 'create': return { title: cmd.what === 'folder' ? `Ordner „${cmd.name}“ erstellen?` : `Datei „${cmd.name}“ erstellen?`, what: `Ziel: ${PLACE_LABEL[cmd.place]}\${cmd.name}${cmd.content ? ` · Inhalt: „${cmd.content.slice(0, 80)}“` : ''}. Gibt es das schon, stoppt Jarvis und überschreibt nichts.`, btn: 'Erstellen' };
      case 'cleanup': return { title: 'Aufräum-Scan starten?', what: 'Jarvis schaut nur (liest Größen) und zeigt eine Liste. Gelöscht wird danach nur, was du einzeln freigibst. Persönliche Dateien werden nie vorgeschlagen.', btn: 'Scannen' };
    }
  };
  const spokenLang = useRef('');
  // ---------- Senden ----------
  // 1.0.0 (Phase 5): gewählte Prompt-Vorlage + Arbeitsweise auf den Eingabetext anwenden
  const applyTemplate = (text: string): string => {
    const clean = text.trim();
    if (!clean) return text;
    if (templateId) {
      try {
        return buildPromptFromInput(templateId, effort, clean).fullPrompt;
      } catch (err) {
        setNotice(err instanceof Error ? err.message : 'Die Vorlage braucht noch eine Angabe.');
        return text;
      }
    }
    if (effort === 'gruendlich') return `${clean}\n\nArbeitsweise: ${EFFORT_LEVELS.gruendlich.systemText}`;
    return text;
  };

  const send = useCallback(
    async (text: string, opts: { voice?: boolean } = {}) => {
      const content = text.trim();
      if (!content || activeReq.current) return;
      // 1.3.0 (Phase 8): Die Büro-Figur geht sichtbar zum passenden Bereich (echte Aktion läuft normal weiter)
      if (settingsRef.current.avatarLife !== false) {
        const zone: ZoneId = zoneForCommand(content);
        setAvatarLife((p) => avatarStep(p, { type: 'command', target: zone }, Date.now()));
      }
      // 0.53: Antworten/Steuerwörter/Diktat ans offene Lern-Fenster
      // 0.57: „Ich brauche einen Übersetzer, Deutsch und Persisch“ → Dolmetscher
      const icmd = parseInterpreterCommand(content);
      if (icmd) {
        sendingRef.current = false;
        setInput('');
        afterReplyRef.current();
        if (icmd.kind === 'stop') return stopInterpRef.current();
        if (icmd.kind === 'swap') {
          if (interpRef.current) setInterp({ ...interpRef.current, a: interpRef.current.b, b: interpRef.current.a });
          return;
        }
        if (!icmd.b) {
          const msg = 'Für welche Sprache? Sag zum Beispiel: Dolmetscher Deutsch und Persisch.';
          setMessages((ms) => [...ms, { id: uid(), role: 'user', content, createdAt: Date.now() }, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() + 1 }]);
          const s = settingsRef.current;
          if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
          return;
        }
        startInterpRef.current(icmd.a, icmd.b);
        return;
      }
      // 0.56: „Handy verbinden“ → Fenster mit Adresse und Kopplungscode
      if (isPhoneCommand(content)) {
        sendingRef.current = false;
        setInput('');
        setShowPhone(true);
        afterReplyRef.current();
        return;
      }
      // 0.54: Diktat starten („Jarvis, hör zu“, „Diktat“, Kachel „Diktat“)
      if (parseDictationCommand(content, false) === 'start') {
        sendingRef.current = false;
        setInput('');
        startDictationRef.current();
        afterReplyRef.current();
        return;
      }
      if (draftRef.current && draftRef.current.mode !== 'dictation') setDraft(null);
      // 0.89.1: Antworten vom Handy gehören nicht ins Lernfenster am Laptop
      if (!phoneQuietRef.current && showLearningRef.current && learnVoiceRef.current?.(content, isKnownCommand(content, settingsRef.current))) {
        sendingRef.current = false; // 0.54: sonst hört Jarvis nach einer Quiz-Antwort per Stimme nicht weiter zu
        setInput('');
        setNotice(null);
        afterReplyRef.current();
        return;
      }
      // 0.53: „Frag mich ab zu …“, „Karteikarten …“, „Fallbeispiel“, „Pflegeplanung üben“, „Prüfungsmodus“, „Was soll ich heute lernen?“
      // 0.88: „Frag mich … aus meinem Buch“ wird weiter unten bei den Büchern behandelt
      // 0.89.1: vom Handy → Quiz im Handy-Chat (weiter unten), nicht im Lernfenster am Laptop
      const learnCmd = phoneQuietRef.current || parseBookCommand(content)?.kind === 'learn' ? null : parseLearnCommand(content);
      // 0.84: „Was soll ich heute lernen?“ mit Lernplan → Plan von heute (weiter unten)
      if (learnCmd && !(learnCmd.kind === 'suggest' && studyPlanRef.current && studyPlanRef.current.exam >= ymd(new Date()))) {
        sendingRef.current = false;
        window.jarvis.uiLog(`Lernen: ${learnCmd.kind}`);
        setLearnStart({ ...learnCmd, nonce: Date.now() });
        setShowLearning(true);
        setInput('');
        setNotice(null);
        afterReplyRef.current();
        return;
      }
      if (/^(?:hey\s+)?(?:jarvis[,.!]?\s*)?(?:lernmodus|lernen|ausbildungsmodus|ausbildung)$/i.test(content)) {
        sendingRef.current = false;
        setShowLearning(true);
        setInput('');
        setNotice(null);
        afterReplyRef.current();
        return;
      }
      speaker.stop();
      setNotice(null);
      sendingRef.current = true;
      try {
      // Teil B: „Schreib das in Word“ → Rückfrage-Karte (eingefügt wird erst nach Klick)
      const reply = (msg: string, extra: Partial<ChatMessage> = {}) => {
        const now = Date.now();
        setMessages((ms) => [...ms, { id: uid(), role: 'user', content, createdAt: now }, { id: uid(), role: 'assistant', content: msg, createdAt: now + 1, ...extra }]);
        setInput('');
        const s = settingsRef.current;
        setLastCaption(msg);
        if (s.autoSpeak && !phoneQuietRef.current) speaker.speak(msg, voiceOpts(s));
        afterReplyRef.current();
      };
      // 0.95: Notfall-Antworten mit langsamer, deutlicher Notfall-Stimme
      const replyEmergency = (msg: string) => {
        const now = Date.now();
        setMessages((ms) => [...ms, { id: uid(), role: 'user', content, createdAt: now }, { id: uid(), role: 'assistant', content: msg, createdAt: now + 1 }]);
        setInput('');
        speakEmergency(msg);
        afterReplyRef.current();
      };
      // 0.38.3 (Vorrang vor allem): laufender Ein/Aus-Countdown – „Stopp“, „Abbrechen“, „Nein“ brechen ab
      if (powerRef.current && (isVoiceCancel(content) || /\b(stopp?|abbrechen|halt|nicht)\b/i.test(content))) {
        const ok = await window.jarvis.powerAbort(`Stimme: ${content.slice(0, 40)}`);
        return reply(ok ? 'Abgebrochen. Der Laptop bleibt an.' : 'Es läuft gerade kein Countdown.');
      }
      // 0.95: Notfall-Ablauf – Antworten haben Vorrang; Start per „Notfall“/„Hilfe“ (Knopf geht auch)
      if (emergencyRef.current.active) {
        const ea = parseEmergencyAnswer(content);
        if (ea === 'end') {
          endEmergencyFlow();
          return replyEmergency('Alles gut. Der Notfall-Ablauf ist beendet.');
        }
        if (ea === 'cpr') {
          setCpr({ running: true, startedAt: Date.now() });
          protocolOn.current = true;
          addProtocol('Wiederbelebung: Takt gestartet (Notfall-Ablauf)');
          const st = emergencyRef.current;
          setEmergency({ ...st, step: 'cpr', answers: { ...st.answers, breathing: false } });
          emergencyRef.current = { ...st, step: 'cpr', answers: { ...st.answers, breathing: false } };
          return replyEmergency(EMERGENCY_TEXTS.cpr.spoken);
        }
        if (ea === 'yes' || ea === 'no') {
          const step = emergencyRef.current.step;
          const yes = ea === 'yes';
          const patch: EmergencyAnswers =
            step === 'call112'
              ? { called112: yes }
              : step === 'conscious'
                ? { conscious: yes }
                : step === 'breathing' || step === 'cpr'
                  ? { breathing: yes }
                  : step === 'bleeding'
                    ? { bleeding: yes }
                    : {};
          if (step === 'breathing' && !yes) {
            setCpr({ running: true, startedAt: Date.now() });
            protocolOn.current = true;
            addProtocol('Wiederbelebung: Takt gestartet (keine normale Atmung)');
          }
          answerEmergency(patch);
          return replyEmergency(EMERGENCY_TEXTS[emergencyRef.current.step].spoken);
        }
        if (parseModeCommand(content) === null) {
          endEmergencyFlow();
          return replyEmergency('Alles klar, zurück im normalen Modus.');
        }
        return replyEmergency('Sag bitte „Ja“ oder „Nein“. Mit „Alles gut“ beendest du den Notfall-Ablauf.');
      }
      if (isEmergencyStartCommand(content)) {
        startEmergencyFlow(false);
        return replyEmergency(EMERGENCY_TEXTS.call112.spoken);
      }
      // 0.38: „Jarvis, Wiederbelebung“ / „Notfall-Protokoll“ / „notiere …“ / „Takt aus“
      const cc = parseCprCommand(content);
      // 0.43: „Notiere …“ gehört nur im Notfall ins Notfall-Protokoll – sonst ist es eine normale Notiz
      if (cc && !(cc === 'note' && !protocolOn.current && manualModeRef.current !== 'alarm')) {
        if (cc === 'start') {
          setManualMode('alarm');
          setCpr({ running: true, startedAt: Date.now() });
          protocolOn.current = true;
          addProtocol('Wiederbelebung: Takt gestartet');
          return reply(`${CPR_TEXTS.start} ${CPR_HEADER}`);
        }
        if (cc === 'protocol') {
          protocolOn.current = true;
          addProtocol('Notfall-Protokoll gestartet');
          return reply('Notfall-Protokoll läuft. Sag „notiere …“, dann schreibe ich die Uhrzeit dazu. Ohne Namen, nur auf diesem Laptop.');
        }
        if (cc === 'note') {
          if (!protocolOn.current) addProtocol('Notfall-Protokoll gestartet');
          protocolOn.current = true;
          addProtocol(content.replace(/^(hey\s+)?jarvis[,.!:]?\s*/i, '').replace(/^(notiere?|notiz|protokolliere?)\s*:?\s*/i, '') || 'Ereignis');
          return reply('Notiert.');
        }
        stopCpr();
        return reply(CPR_TEXTS.stop);
      }
      // 0.37: „Jarvis, richte das Mikrofon ein“
      if (isMicSetupCommand(content)) {
        if (convRef.current) endConversationRef.current(undefined, 'Mikrofon einrichten');
        setShowMicSetup(true);
        return reply('Gern. Lies einfach die Sätze vor, die ich dir zeige.');
      }
      // 0.87: Projekt-Interview läuft → jede Eingabe ist die Antwort auf die aktuelle Frage
      if (interviewRef.current) {
        const iv = interviewRef.current;
        if (isInterviewCancel(content)) {
          interviewRef.current = null;
          window.jarvis.uiLog('Projekt-Interview abgebrochen');
          return reply('Gut, ich habe das Interview beendet. Es wurde nichts gespeichert.');
        }
        const answers = [...iv.answers, isInterviewSkip(content) ? '' : content.slice(0, 1500)];
        if (answers.length < INTERVIEW_QUESTIONS.length) {
          interviewRef.current = { ...iv, answers };
          return reply(interviewQuestion(answers.length));
        }
        interviewRef.current = null;
        setState('thinking');
        setNotice('📝 Ich schreibe deinen Projektplan …');
        const r = await window.jarvis.interviewBuild(iv.topic, answers);
        setNotice(null);
        setState('idle');
        if (!r.ok || !r.value) return reply(`Das hat nicht geklappt: ${r.error ?? 'unbekannter Fehler'}`);
        window.jarvis.uiLog('Projekt-Interview: Plan erstellt');
        return reply(
          `Fertig. Dein Projektplan „${r.value.title}“${r.value.brand ? ' in deinem Business-Design' : ''} ist in Word geöffnet. Gespeichert in Dokumente, Ordner Jarvis-Dokumente. Was du übersprungen hast, steht unter Offene Fragen.`
        );
      }
      // 0.84: vorbereiteter Lernplan per Stimme bestätigen oder verwerfen
      if (pendingStudyRef.current && (isVoiceConfirm(content) || isVoiceCancel(content))) {
        const d = pendingStudyRef.current;
        pendingStudyRef.current = null;
        if (isVoiceCancel(content)) return reply('Gut, ich lege keinen Lernplan an.');
        const r = await window.jarvis.studyCreate(d, true);
        if (!r.ok || !r.value) return reply(r.error ?? 'Das hat nicht geklappt.');
        studyPlanRef.current = r.value;
        setStudyView({ draft: null, nonce: Date.now() });
        window.jarvis.uiLog('Lernplan per Stimme angelegt');
        return reply(studySummary(r.value, ymd(new Date())));
      }
      // 0.89.1: Handy – laufendes Quiz im Chat (A–D), Lernen im Chat starten
      if (phoneQuietRef.current) {
        const pq = phoneQuizRef.current;
        if (pq) {
          if (isQuizStop(content)) {
            phoneQuizRef.current = null;
            return reply(`Quiz beendet. ${phoneQuizEnd(pq, LEARN_HINT)}`);
          }
          const letter = parseAnswerLetter(content);
          if (letter !== null && letter < pq.items[pq.idx].options.length) {
            const r = phoneAnswer(pq, letter, LEARN_HINT);
            phoneQuizRef.current = r.next;
            window.jarvis.uiLog(`Handy: Quiz-Antwort (${r.next ? `Frage ${r.next.idx + 1}` : 'fertig'})`);
            return reply(r.text);
          }
          phoneQuizRef.current = null; // anderes Thema → Quiz endet still
        }
        const pb = parseBookCommand(content);
        const lc = pb?.kind === 'learn' ? { kind: pb.learn, topic: pb.topic, book: true } : (() => {
          const l = parseLearnCommand(content);
          return l ? { kind: l.kind, topic: l.topic, book: false } : null;
        })();
        if (lc) {
          if (lc.kind !== 'quiz' && lc.kind !== 'exam' && lc.kind !== 'cards')
            return reply('Fallbeispiele, Pflegeplanung und Karteikarten-Wiederholung gehen im Lernfenster am Laptop. Hier auf dem Handy kann ich dich abfragen – sag zum Beispiel „Frag mich 10 Prüfungsfragen zu Diabetes“.');
          if (lc.book) {
            const found = await window.jarvis.booksSearch(lc.topic);
            if (!found.ok || !found.value?.length) return reply(`Zu ${lc.topic} habe ich in deinen Büchern nichts gefunden. Sag einfach „Frag mich ab zu ${lc.topic}“.`);
          }
          window.jarvis.uiLog(`Handy: Lernen im Chat (${lc.kind})`);
          const r = await window.jarvis.learnMake(lc.kind, lc.topic);
          if (!r.ok || !r.value) return reply(r.error ?? 'Das Lernmaterial ließ sich gerade nicht erstellen.');
          const v = r.value;
          if (lc.kind === 'cards') return reply(v.cards?.length ? phoneCards(v.cards, v.topic, v.source, LEARN_HINT) : 'Es kamen keine Karteikarten zurück.');
          if (!v.quiz?.length) return reply('Es kamen keine Fragen zurück. Versuch es bitte noch einmal.');
          const quiz: PhoneQuiz = { items: v.quiz, idx: 0, score: 0, topic: v.topic, exam: lc.kind === 'exam', source: v.source };
          phoneQuizRef.current = quiz;
          return reply(phoneQuestion(quiz));
        }
      }
      // 0.88: Meine Bücher – „Lerne mein Pflegebuch“ · „Meine Bücher“ · „Was steht in meinem Buch über …“ · „Frag mich 10 Fragen zu … aus meinem Buch“
      const bookCmd = parseBookCommand(content);
      if (bookCmd) {
        // 0.89.1: vom Handy – kein Fenster, alles als Text
        if (phoneQuietRef.current && bookCmd.kind === 'add') return reply('Ein neues Buch fügst du am Laptop hinzu (dort die PDF-Datei auswählen). Fragen zu deinen Büchern kannst du mir hier stellen.');
        if (phoneQuietRef.current && bookCmd.kind === 'open') {
          const l = await window.jarvis.booksList();
          const list = l.ok && l.value ? l.value.books : [];
          return reply(list.length ? `${booksSummary(l.value!)}\n${list.map((b) => `• ${b.title} (${b.status === 'ready' ? `${b.pages} Seiten` : `${b.done} von ${b.pages || '?'} Seiten gelesen`})`).join('\n')}` : 'Noch kein Buch. Füge am Laptop eins hinzu: „Lerne mein Pflegebuch“.');
        }
        if (bookCmd.kind === 'add') {
          window.jarvis.uiLog('Bücher: Buch hinzufügen');
          setBooksView({ nonce: Date.now(), add: true });
          return reply('Gern. Wähl bitte die PDF-Datei aus. Ich lese das Buch dann Seite für Seite im Hintergrund – bei einem dicken Buch dauert das eine Weile, du kannst Jarvis dabei normal benutzen.');
        }
        if (bookCmd.kind === 'open') {
          setBooksView({ nonce: Date.now() });
          return reply('Hier sind deine Bücher.');
        }
        const listed = await window.jarvis.booksList();
        const hasBooks = !!listed.ok && !!listed.value?.books.some((b) => b.done > 0);
        if (!hasBooks && !(bookCmd.kind === 'ask' && bookCmd.soft)) {
          setBooksView({ nonce: Date.now() });
          return reply('Du hast mir noch kein Buch gegeben. Sag „Lerne mein Pflegebuch“ und wähle die PDF-Datei aus.');
        }
        if (bookCmd.kind === 'learn' && hasBooks) {
          const found = await window.jarvis.booksSearch(bookCmd.topic);
          if (!found.ok || !found.value?.length) return reply(`Zu ${bookCmd.topic} habe ich in deinen Büchern nichts gefunden. Sag einfach „Frag mich ab zu ${bookCmd.topic}“, dann nehme ich das allgemeine Lernmaterial.`);
          window.jarvis.uiLog(`Bücher: Lernen aus dem Buch (${bookCmd.learn})`);
          setLearnStart({ kind: bookCmd.learn, topic: bookCmd.topic, nonce: Date.now() });
          setShowLearning(true);
          setInput('');
          setNotice(null);
          sendingRef.current = false;
          afterReplyRef.current();
          return;
        }
        if (bookCmd.kind === 'ask' && hasBooks) {
          setState('thinking');
          setNotice('📚 Ich suche in deinen Büchern …');
          const r = await window.jarvis.booksAsk(bookCmd.question);
          setNotice(null);
          setState('idle');
          if (!r.ok || !r.value) return reply(`Das hat nicht geklappt: ${r.error ?? 'unbekannter Fehler'}`);
          const a = r.value;
          window.jarvis.uiLog(`Bücher: Frage ${a.found ? 'beantwortet' : 'ohne Treffer'}${bookCmd.soft ? ' (Pflege-Konzept)' : ''}${phoneQuietRef.current ? ' – Handy' : ''}`);
          // 0.89.1: aufs Handy die ganze Antwort mit Fundstellen (das Fenster ist ja am Laptop)
          if (phoneQuietRef.current && (a.found || !bookCmd.soft)) return reply(phoneBookAnswer(a));
          if (a.found) {
            setBooksView({ nonce: Date.now(), question: bookCmd.question, answer: a });
            return reply(`${a.spoken || 'Ich habe passende Stellen gefunden.'} ${a.answer ? 'Die ganze Antwort mit den Fundstellen habe ich dir ins Fenster gelegt.' : ''}`.trim());
          }
          // Pflege-Konzept ohne Treffer in den Büchern → ganz normal weiter mit der KI
          if (!bookCmd.soft) {
            setBooksView({ nonce: Date.now(), question: bookCmd.question, answer: a });
            return reply('Dazu steht in deinen Büchern nichts Passendes. Frag mich ohne „Buch“, dann antworte ich aus meinem allgemeinen Wissen.');
          }
        }
      }
      // 0.38: offene Gliederung per Stimme bestätigen oder abbrechen
      if (pendingOfficeRef.current) {
        // 0.47: Gliederung per Sprache ändern, bevor gebaut wird
        const oe = parseOutlineEdit(content);
        if (oe) {
          const p = pendingOfficeRef.current;
          if (oe.kind === 'remove' || oe.kind === 'rename' || oe.kind === 'swap') {
            const next = applyLocalEdit(p.outline, oe);
            if (!next) return reply(`Diese Nummer gibt es nicht. Die Gliederung hat ${p.kind === 'docx' ? 'Abschnitt' : 'Folie'} 2 bis ${p.outline.sections.length + 1}.`);
            setPendingOffice({ ...p, outline: next });
            window.jarvis.uiLog(`Office: Gliederung geändert (${oe.kind})`);
            return reply(`Geändert. ${outlinePreview(next, p.kind)}`);
          }
          const wishes = oe.kind === 'redo' ? p.wishes ?? {} : wishesAfter(oe, p.wishes ?? {}, p.outline.sections.length + 1);
          setState('thinking');
          setNotice('📊 Ich plane die Gliederung neu …');
          const r = await window.jarvis.officeOutline(p.kind, p.topic ?? p.outline.title, wishes).catch((err) => ({ ok: false, error: String(err) }) as const);
          setNotice(null);
          setState('idle');
          if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
          setPendingOffice({ ...p, outline: r.value, wishes });
          window.jarvis.uiLog(`Office: Gliederung neu (${oe.kind})`);
          return reply(`Neue Gliederung. ${outlinePreview(r.value, p.kind)}`);
        }
        if (isVoiceConfirm(content)) return reply(await buildPendingOffice());
        if (isVoiceCancel(content)) {
          setPendingOffice(null);
          return reply('In Ordnung, ich baue sie nicht.');
        }
      }
      // 0.80: offene Klick-Freigabe / Update-Freigabe per Stimme
      if (pendingUiRef.current) {
        const p = pendingUiRef.current;
        if (isVoiceConfirm(content)) return reply(await runUiClick(p));
        if (isVoiceCancel(content)) {
          setPendingUi(null);
          return reply('In Ordnung, ich klicke nicht.');
        }
      }
      if (pendingUpdateRef.current) {
        const u = pendingUpdateRef.current;
        if (isVoiceConfirm(content)) return reply(await runUpdate(u.version));
        if (isVoiceCancel(content)) {
          setPendingUpdate(null);
          return reply('In Ordnung, ich bleibe bei dieser Version.');
        }
      }
      // 0.81: laufender Plan – „Ja“ (Jarvis-Schritt), „erledigt“/„weiter“, „Plan beenden“
      if (planRef.current) {
        const p = planRef.current;
        if (/^(?:jarvis[,.!:]?\s*)?(?:plan (?:beenden|schließen|stoppen|abbrechen)|beende den plan)[.!]?$/i.test(content.trim())) {
          setPlan(null);
          return reply('Plan beendet.');
        }
        const step = p.steps[p.cur];
        if (step && step.command && isVoiceConfirm(content)) {
          const steps = p.steps.map((x, i) => (i === p.cur ? { ...x, done: true } : x));
          setPlan({ ...p, steps, cur: nextStep(steps) });
          setTimeout(() => void runPlanCommand(step.command!), 50);
          return reply('Mach ich. Wenn das erledigt ist, sag „nächster Schritt“.');
        }
        if (step && isVoiceCancel(content)) {
          const steps = p.steps.map((x, i) => (i === p.cur ? { ...x, done: true } : x));
          const n = nextStep(steps);
          setPlan({ ...p, steps, cur: n });
          return reply('Gut, den Schritt lasse ich aus. ' + stepPrompt(steps, n));
        }
        if (isStepDone(content)) {
          const steps = step ? p.steps.map((x, i) => (i === p.cur ? { ...x, done: true } : x)) : p.steps;
          const n = nextStep(steps);
          setPlan({ ...p, steps, cur: n });
          return reply(stepPrompt(steps, n));
        }
      }
      // 0.81: Drive-Hochladen nie per Stimme
      if (pendingDriveRef.current && isVoiceConfirm(content)) return reply('Hochladen geht nur mit einem Klick auf „Hochladen“ im Fenster. So kann nichts aus Versehen rausgehen.');
      // 0.95: offene PC-Freigabe (erweitert) per Stimme bestätigen oder abbrechen
      if (pendingPcExtraRef.current) {
        const cmd = pendingPcExtraRef.current;
        if (isVoiceConfirm(content)) {
          setPendingPcExtra(null);
          return reply(await runPcExtra(cmd, 'Stimme'));
        }
        if (isVoiceCancel(content)) {
          setPendingPcExtra(null);
          return reply('In Ordnung, abgebrochen. Es wurde nichts ausgeführt.');
        }
      }
      // 0.36: offene PC-Freigabe per Stimme bestätigen oder abbrechen
      if (pendingPcRef.current) {
        const a = pendingPcRef.current;
        if (isVoiceConfirm(content)) return reply(await runPc(a, 'Stimme'));
        if (isVoiceCancel(content)) {
          setPendingPc(null);
          return reply('In Ordnung, abgebrochen.');
        }
      }
      // 0.36: PC-Befehle – geschützte nur mit Bestätigung, Lautstärke sofort
      const pcc = parsePcCommand(content);
      if (pcc) {
        if (pcc.kind === 'extra') {
          setPendingPcExtra(pcc.cmd);
          window.jarvis.uiLog(`PC-Befehl erkannt: ${pcc.cmd.kind} – wartet auf Freigabe`);
          const t = pcExtraTitle(pcc.cmd);
          return reply(`${t.title} ${t.what} Sag „Ja“ oder klick auf „${t.btn}“.`);
        }
        if (pcc.kind === 'media') {
          for (let i = 0; i < pcc.times; i++) await window.jarvis.desktopMedia(pcc.key);
          window.jarvis.uiLog(`PC-Befehl ${pcc.key}`);
          return reply(pcc.key === 'volup' ? 'Lauter gestellt.' : pcc.key === 'voldown' ? 'Leiser gestellt.' : pcc.key === 'mute' ? 'Ton umgeschaltet.' : 'Erledigt.');
        }
        setPendingPc(pcc.action);
        window.jarvis.uiLog(`PC-Befehl erkannt: ${pcc.action} – wartet auf Bestätigung`);
        return reply(`${GUARDED_TEXT[pcc.action].title}? ${GUARDED_TEXT[pcc.action].undo} Sag „Ja“ oder klick auf Bestätigen.`);
      }
      // 0.93: Datei-Auswahl aus der Trefferliste („Öffne 1“ / „eins“)
      if (fileHitsRef.current) {
        const pick = parseFileChoice(content, fileHitsRef.current.length);
        if (pick !== null) {
          const hit = fileHitsRef.current[pick];
          const r = await window.jarvis.filesOpen(hit.path);
          if (r.ok) setFileHits(null);
          return reply(r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Die Datei konnte nicht geöffnet werden.'}`);
        }
        if (isVoiceCancel(content)) {
          setFileHits(null);
          return reply('In Ordnung, ich öffne keine Datei.');
        }
      }
      // 0.93: Gebärdensprache – Satz sichtbar in der Karte, sign.mt erst nach Klick
      const signSentence = parseSignTranslateCommand(content);
      if (signSentence) {
        setSignCard(signSentence);
        window.jarvis.uiLog('Gebärdensprache: Karte gezeigt');
        return reply(`Ich zeige dir den Satz in Gebärdensprache: „${signSentence}“. Er steht in der Karte unten – klick dort auf „Zeigen“, dann öffnet sich sign.mt im Browser und ein Avatar gebärdet den Satz. Der Satz wird dabei an sign.mt geschickt (externer Online-Übersetzer).`);
      }
      // 0.93: Erinnerungs-Frage („Erinnerst du dich an …?“) – ehrlich aus dem Auto-Gedächtnis
      const recallQ = parseRecallCommand(content);
      if (recallQ) {
        const r = await window.jarvis.autoMemRecall(recallQ);
        window.jarvis.uiLog('Auto-Gedächtnis: Erinnerungs-Frage');
        return reply(r.ok ? r.value! : 'Dazu habe ich in meinem Gedächtnis nichts gefunden.');
      }
      // 0.93: Datei suchen (nur lesend), Ordner/Websuche/Webseite öffnen, Systemstatus – nur mit Nachweis
      const fa = parseFileAction(content);
      // Ordner öffnet die vorhandene Ordner-Logik weiter unten (parseFolderCommand)
      if (fa && fa.kind !== 'folder') {
        if (fa.kind === 'find') {
          const r = await window.jarvis.filesFind(fa.query);
          if (!r.ok) return reply(`Nicht ausgeführt: ${r.error ?? 'Die Suche ist fehlgeschlagen.'}`);
          const hits = r.value!;
          if (!hits.length) return reply(`Nicht ausgeführt: Ich habe keine Datei mit „${fa.query}“ in Desktop, Downloads oder Dokumente gefunden.`);
          setFileHits(hits);
          return reply(`Ich habe ${hits.length} ${hits.length === 1 ? 'Datei' : 'Dateien'} gefunden. Die Liste steht unten – sag „Öffne 1“ oder klick auf die Datei. Geöffnet wird erst nach deiner Auswahl.`);
        }
        if (fa.kind === 'websearch') {
          const r = await window.jarvis.webSearch(fa.query);
          return reply(r.ok ? `Ausgeführt: Websuche nach „${fa.query}“ im Browser geöffnet.` : `Nicht ausgeführt: ${r.error ?? 'Die Suche konnte nicht geöffnet werden.'}`);
        }
        if (fa.kind === 'openurl') {
          const r = await window.jarvis.webOpenUrl(fa.url);
          return reply(r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Die Seite konnte nicht geöffnet werden.'}`);
        }
        const r = await window.jarvis.filesStatus();
        return reply(r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Den Status konnte ich nicht lesen.'}`);
      }
      // 0.85: „Hey Jarvis einmessen“ → Einstellungen, Allgemein, Abschnitt Aufwecken
      if (isWakeCalibCommand(content)) {
        setShowSettings('general');
        return reply(
          settingsRef.current.wakeWord
            ? 'Unter Allgemein, Abschnitt Aufwecken, findest du Hey Jarvis einmessen. Klick darauf und folge den Schritten.'
            : 'Schalte unter Allgemein, Abschnitt Aufwecken, zuerst Hey Jarvis ein, dann kannst du es dort einmessen.'
        );
      }
      // 0.87: Münze, Würfel, Währung (Referenzkurse der EZB)
      const small = parseSmallCommand(content);
      if (small) {
        if (small.kind === 'coin') return reply(roll(2) === 1 ? 'Kopf.' : 'Zahl.');
        if (small.kind === 'dice') {
          const values = Array.from({ length: small.count }, () => roll(small.sides));
          return reply(diceText(values, small.sides));
        }
        const r = await window.jarvis.smallRates();
        if (!r.ok || !r.value) return reply(r.error ?? 'Ich komme gerade nicht an die Kurse.');
        const c = convertCurrency(r.value, small.amount, small.from, small.to);
        window.jarvis.uiLog(`Währung umgerechnet (${small.from} → ${small.to})`);
        return reply(c.text);
      }
      // 0.87: Projekt-Interview starten
      const ivc = parseInterviewCommand(content);
      if (ivc) {
        interviewRef.current = { topic: ivc.topic, answers: [] };
        window.jarvis.uiLog('Projekt-Interview gestartet');
        return reply(
          `Gern, lass uns „${ivc.topic}“ planen. Ich stelle dir ${INTERVIEW_QUESTIONS.length} kurze Fragen – sag jederzeit überspringen oder abbrechen. Am Ende schreibe ich dir einen Projektplan als Word-Datei. ${interviewQuestion(0)}`
        );
      }
      // 0.84: „Ist das Betrug?“ – Nachricht prüfen (Links werden nie geöffnet)
      const scamCmd = parseScamCommand(content);
      if (scamCmd) {
        if (scamCmd.kind === 'open') {
          setScamView({ text: '', result: null });
          return reply('Füg die Nachricht ins Fenster ein oder klick auf Aus Zwischenablage einfügen. Dann prüfe ich sie.');
        }
        // feste Regeln sofort (Ampel + Gründe), die KI-Einschätzung holt das Fenster nach – kein Warten, wenn die KI beschäftigt ist
        const r = await window.jarvis.scamCheck(scamCmd.text, false);
        if (!r.ok || !r.value) return reply(r.error ?? 'Das konnte ich nicht prüfen.');
        setScamView({ text: scamCmd.text, result: r.value, autoAi: true });
        window.jarvis.uiLog(`Betrugs-Check: ${r.value.level}`);
        return reply(scamSpoken(r.value.level, r.value.signs.length + r.value.links.filter((l) => l.warn.length).length));
      }
      // 0.84: Sicherheits-Check (nur lesen)
      if (isSecurityCommand(content)) {
        setNotice('🔒 Ich prüfe Virenschutz, Firewall und Updates …');
        const r = await window.jarvis.securityCheck();
        setNotice(null);
        if (!r.ok || !r.value) return reply(r.error ?? 'Windows hat mir die Sicherheitsdaten nicht verraten.');
        setSecView({ items: r.value.items, level: r.value.level });
        window.jarvis.uiLog(`Sicherheits-Check: ${r.value.level}`);
        return reply(r.value.spoken);
      }
      // 0.84: Prüfungs-Lernplan – anlegen, heute, erledigt, zeigen, löschen
      const stc = parseStudyCommand(content) ?? (parseLearnCommand(content)?.kind === 'suggest' && studyPlanRef.current ? ({ kind: 'today' } as const) : null);
      if (stc) {
        const day = ymd(new Date());
        if (stc.kind === 'make') {
          setStudyView({ draft: stc.draft, nonce: Date.now() });
          if (!stc.draft.exam || stc.draft.exam <= day) return reply('Bis wann soll der Plan gehen? Trag das Prüfungsdatum im Fenster ein, oder sag zum Beispiel: Lernplan bis zum 20. März.');
          pendingStudyRef.current = { ...stc.draft, exam: stc.draft.exam };
          const n = daysBetween(day, stc.draft.exam);
          const what = stc.draft.topics.length ? `${stc.draft.topics.length} ${stc.draft.topics.length === 1 ? 'Thema' : 'Themen'}` : 'typische Ausbildungsthemen, deine schwachen zuerst';
          return reply(`Ich habe den Lernplan bis zum ${dateText(stc.draft.exam)} vorbereitet: ${n} ${n === 1 ? 'Tag' : 'Tage'}, ${what}, Erinnerung um ${stc.draft.time.replace(/^0/, '').replace(':00', '')} Uhr. Sag Ja, oder klick auf Lernplan erstellen.`);
        }
        if (stc.kind === 'open' || stc.kind === 'delete') {
          setStudyView({ draft: null, nonce: Date.now() });
          return reply(stc.kind === 'delete' ? 'Unten im Fenster kannst du den Plan mit zwei Klicks löschen.' : 'Hier ist dein Lernplan.');
        }
        const got = await window.jarvis.studyGet();
        const plan = got.ok && got.value ? got.value.plan : null;
        studyPlanRef.current = plan;
        if (!plan) return reply('Du hast noch keinen Lernplan. Sag zum Beispiel: Mach mir einen Lernplan bis zur Prüfung am 20. März, Themen Anatomie und Hygiene.');
        if (stc.kind === 'done') {
          const r = await window.jarvis.studyDone(day);
          if (!r.ok || !r.value) return reply(r.error ?? 'Das konnte ich nicht abhaken.');
          studyPlanRef.current = r.value;
          const nx = nextOpenDay(r.value, day);
          return reply(`Abgehakt, gut gemacht!${nx ? ` Als Nächstes kommt ${nx.topics.slice(0, 3).join(', ')}.` : ''}`);
        }
        const t = studyToday(plan, day);
        if (t.start) {
          setLearnStart({ kind: t.start.kind, topic: t.start.topic, nonce: Date.now() });
          setShowLearning(true);
        }
        window.jarvis.uiLog('Lernplan: heute');
        return reply(t.text);
      }
      // 0.83: „Mein Business-Design“ – öffnen, an, aus
      const bc = parseBrandCommand(content);
      if (bc) {
        if (bc.kind === 'open') {
          setShowSettings('general');
          return reply('Ich habe dir die Einstellungen geöffnet. Unter Allgemein findest du Mein Business-Design mit Firmenname, Farben, Schrift und Logo.');
        }
        const r = await window.jarvis.brandSet(bc.kind === 'on');
        if (!r.ok) return reply(r.error ?? 'Das konnte ich nicht speichern.');
        window.jarvis.uiLog(`Business-Design ${bc.kind === 'on' ? 'an' : 'aus'}`);
        if (bc.kind === 'off') return reply('Business-Design ist aus. Neue Dateien bekommen wieder das normale Jarvis-Design.');
        return reply(
          r.value?.name
            ? 'Business-Design ist an. Neue Präsentationen, Word-Dateien, Flyer und Tabellen zu Business-Themen bekommen jetzt dein Design.'
            : 'Business-Design ist an. Trag in den Einstellungen unter Allgemein noch deinen Firmennamen ein, dann steht er auf jeder Datei.'
        );
      }
      // 0.52: Excel-Tabelle / Profi-Flyer nach Bedarf
      const mk = parseMakeCommand(content);
      if (mk) {
        setState('thinking');
        setNotice(mk.kind === 'xlsx' ? `📗 Ich baue die Excel-Tabelle für ${mk.topic} …` : `🖼 Ich gestalte den Flyer für ${mk.topic} …`);
        const r = await window.jarvis.officeMake(mk.kind, mk.topic).catch((err) => ({ ok: false, error: String(err) }) as const);
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        window.jarvis.uiLog(`Office ${mk.kind}: erstellt`);
        return reply(
          mk.kind === 'xlsx'
            ? `Fertig. Die Tabelle „${r.value.title}“ ist in Excel geöffnet, mit ${r.value.rows} Zeilen${r.value.brand ? ', in deinen Firmenfarben' : ''}. Gespeichert in Dokumente, Ordner Jarvis-Dokumente.`
            : `Fertig. Der Flyer „${r.value.title}“${r.value.brand ? ' in deinem Business-Design' : ''} ist als PDF geöffnet, dazu gibt es ein Bild zum Teilen. Gespeichert in Dokumente, Ordner Jarvis. Platzhalter in eckigen Klammern trägst du noch selbst ein.${r.value.review ? ' ' + r.value.review : ''}`
        );
      }
      // 0.38: „Erstelle eine Präsentation über …“ → erst Gliederung zeigen, nach „Ja“ oder Klick bauen
      const oc = parseOfficeCommand(content);
      if (oc && oc.kind === 'xlsx') {
        // 0.99: Excel-Tabelle direkt bauen (wie parseMakeCommand)
        setState('thinking');
        setNotice(`📗 Ich baue die Excel-Tabelle für ${oc.topic} …`);
        const r = await window.jarvis.officeMake('xlsx', oc.topic).catch((err) => ({ ok: false, error: String(err) }) as const);
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        window.jarvis.uiLog('Office xlsx: erstellt');
        return reply(`Fertig. Die Tabelle „${r.value.title}“ ist in Excel geöffnet, mit ${r.value.rows} Zeilen${r.value.brand ? ', in deinen Firmenfarben' : ''}. Gespeichert in Dokumente, Ordner Jarvis-Dokumente.`);
      }
      if (oc && oc.kind !== 'xlsx') {
        const ocKind: 'pptx' | 'docx' = oc.kind;
        setState('thinking');
        setNotice(ocKind === 'pptx' ? `📊 Ich plane die Präsentation über ${oc.topic} …` : `📝 Ich plane die Ausarbeitung über ${oc.topic} …`);
        // 0.47: Wünsche aus dem Befehl („mit 10 Folien für Azubis, Schwerpunkt Prophylaxe“)
        const ex = extractWishes(oc.topic);
        const r = await window.jarvis.officeOutline(ocKind, ex.topic, ex.wishes).catch((err) => ({ ok: false, error: String(err) }) as const);
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        setPendingOffice({ kind: ocKind, outline: r.value, topic: ex.topic, wishes: ex.wishes });
        window.jarvis.uiLog(`Office ${ocKind}: Gliederung gezeigt`);
        return reply(outlinePreview(r.value, ocKind));
      }
      // 0.99 (Phase 4): Deutsche Bahn – Verbindung suchen / Fahrt überwachen
      const bc99 = parseBahnCommand(content, { home: settingsRef.current.weatherPlace?.name });
      if (bc99) {
        if (bc99.kind === 'watch') {
          if (bc99.to) {
            const jr = await window.jarvis.bahnJourneys(bc99.from ?? '', bc99.to, bc99.when ?? '').catch((err) => ({ ok: false, error: String(err) }) as const);
            if (!jr.ok || !('value' in jr) || !jr.value?.length) return reply(`Das hat nicht geklappt: ${('error' in jr && jr.error) || 'keine Verbindung gefunden'}`);
            const wr = await window.jarvis.bahnWatch(jr.value[0]).catch((err) => ({ ok: false, error: String(err) }) as const);
            if (!wr.ok || !('value' in wr) || !wr.value) return reply(`Das hat nicht geklappt: ${('error' in wr && wr.error) || 'unbekannter Fehler'}`);
            return reply(wr.value);
          }
          const r = await window.jarvis.bahnWatchLast().catch((err) => ({ ok: false, error: String(err) }) as const);
          if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
          return reply(r.value);
        }
        setState('thinking');
        setNotice('🚆 Ich suche die Zugverbindung …');
        const r = await window.jarvis.bahnSearch(bc99.from ?? '', bc99.to, bc99.when ?? '').catch((err) => ({ ok: false, error: String(err) }) as const);
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        setBahnOpen(true);
        return reply(r.value);
      }
      // 0.99: Geräte finden („Finde mein Handy“)
      const fc99 = parseFindCommand(content);
      if (fc99) {
        if (fc99.kind === 'ring') {
          const r = await window.jarvis.devicesRing(fc99.device).catch((err) => ({ ok: false, error: String(err) }) as const);
          if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
          return reply(r.value);
        }
        const r = await window.jarvis.devicesFind(fc99.device).catch((err) => ({ ok: false, error: String(err) }) as const);
        if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        return reply(r.value);
      }
      // 1.0.0 (Phase 5): Anatomie + Handy-Steuerung öffnen
      if (/^\s*(?:öffne\s+|zeig(?:e)?\s+(?:mir\s+)?)?(anatomie|anatomie 3d|körper lernen)\b/i.test(content)) {
        setAnatomyOpen(true);
        return reply('Ich habe das Anatomie-3D-Modul geöffnet. Dort kannst du Gehirn, Herz und Skelett drehen, Beschriftungen ansehen und ein Quiz spielen – perfekt fürs Examen.');
      }
      if (/^\s*(?:öffne\s+)?(handy-steuerung|handy steuern|steuere mein handy|mein handy steuern)\b/i.test(content)) {
        setHarnessOpen(true);
        return reply('Ich habe die Handy-Steuerung geöffnet. Dort siehst du, ob dein Handy verbunden ist. Jede Aktion braucht erst deine Freigabe auf der Karte – Anrufe sogar zweimal.');
      }
      // 1.1.1 (Phase 6): Agenten-Team + Übersetzer + Recherche + OCR
      const teamCmd = content.match(/^\s*(?:aufgabe|team-aufgabe)\s*[:,-]?\s*(.{4,500})$/i);
      if (teamCmd) {
        setState('thinking');
        setNotice('👥 Das Team plant deine Aufgabe …');
        const r = await window.jarvis.teamPlan(teamCmd[1]).catch((err) => ({ ok: false, error: String(err) }) as const);
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Die Aufgabe konnte nicht geplant werden: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        await window.jarvis.teamRun().catch(() => undefined);
        setTeamGoal(teamCmd[1]);
        setTeamOpen(true);
        return reply('Das Team arbeitet an deiner Aufgabe. Ich habe das Team-Panel geöffnet – dort siehst du die Schritte. PC- und Programmierer-Schritte brauchen erst deine Freigabe auf der Karte. Den Bericht bekommst du hier im Chat.');
      }
      // 1.2.0 (Phase 7): Salam-Gruß, Gebetszeiten, Pflege-Agenten, Echte Funktionen
      const prayerSettingsOf = (s: Settings): PrayerSettings => ({
        lat: s.prayerLat, lng: s.prayerLng, method: s.prayerMethod, asr: s.prayerAsr,
        reminderEnabled: s.prayerReminder, reminderMinutesBefore: s.prayerReminderMinutes, soundEnabled: s.prayerSound
      });
      if (isSalamGreeting(content)) {
        return reply(salamReply(new Date(), prayerSettingsOf(settingsRef.current), settingsRef.current.userName || 'Alex'));
      }
      if (/gebetszeit|gebet\b|namaz/i.test(content)) {
        setPrayerOpen(true);
        const np = nextPrayer(new Date(), prayerSettingsOf(settingsRef.current));
        return reply(np ? `Ich habe die Gebetszeiten geöffnet. Das nächste Gebet ist ${np.prayer.label} um ${np.prayer.time.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr.` : 'Ich habe die Gebetszeiten geöffnet.');
      }
      if (/morgen-?seite/i.test(content)) {
        setCareTab('morning');
        setCareOpen(true);
        return reply('Hier ist deine Morgen-Seite – Termine, Aufgaben und die nächste Gebetszeit auf einen Blick. Du kannst sie dir auch vorlesen lassen.');
      }
      if (/pflege-?agenten/i.test(content)) {
        setCareTab('agents');
        setCareOpen(true);
        return reply('Ich habe die Pflege-Agenten-Karte geöffnet: sechs KI-Helfer für einen Pflegedienst – als Planung zum Lernen, ganz ohne echte Patientendaten.');
      }
      if (/echte funktionen|funktionen prüfen|funktionen pruefen|was kannst du wirklich/i.test(content)) {
        setFunctionsOpen(true);
        return reply('Ich prüfe ehrlich, was wirklich bereit ist – ohne Fake-Status. Das Ergebnis steht im Panel „Echte Funktionen“.');
      }
      if (/^\s*(?:öffne\s+|zeig(?:e)?\s+(?:mir\s+)?)?(agenten-?team|mein team|team)\b/i.test(content)) {
        setTeamOpen(true);
        return reply('Ich habe das Agenten-Team geöffnet. Gib eine Aufgabe ein oder sag „Aufgabe: …“ – Jarvis verteilt sie an Recherche, Lernen, Video, PC, Schreiben, Programmieren und Notfall.');
      }
      const trCmd = content.match(/^\s*(?:übersetze|uebersetze|übersetz)\s+(?:mir\s+)?(?:ins?\s+(deutsch|englisch|englische|russisch|russische|tadschikisch|tadschikische)\s*[:,-]?\s*)?(.{2,500})$/i);
      if (trCmd) {
        const toMap: Record<string, string> = { deutsch: 'de', englisch: 'en', englische: 'en', russisch: 'ru', russische: 'ru', tadschikisch: 'tg', tadschikische: 'tg' };
        const to = toMap[(trCmd[1] ?? 'deutsch').toLowerCase()] ?? 'de';
        setState('thinking');
        const r = await window.jarvis.translateText(trCmd[2], to).catch((err) => ({ ok: false, error: String(err) }) as const);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Übersetzung fehlgeschlagen: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        return reply(r.value.translated ? `Übersetzung (${r.value.from} → ${r.value.to}): ${r.value.translated}

${r.value.message}` : r.value.message);
      }
      const resCmd = content.match(/^\s*(?:recherchiere|recherche zu|suche quellen zu)\s*[:,-]?\s*(.{3,300})$/i);
      if (resCmd) {
        setState('thinking');
        setNotice('🔍 Ich recherchiere mit Quellen …');
        const r = await window.jarvis.researchRun(resCmd[1], false).catch((err) => ({ ok: false, error: String(err) }) as const);
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Recherche fehlgeschlagen: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        const rep = r.value;
        return reply(`Recherche-Bericht: ${rep.topic}

${rep.claims.map((c) => `• ${c.text} (${c.sourceTitle}, ${c.sourceUrl})`).join('\n') || 'Keine verwertbaren Quellen gefunden.'}

${rep.message}`);
      }
      if (/^\s*(text lesen|lies den text|lies mir den text vor)\b/i.test(content)) {
        setShowCamera(true);
        return reply('Ich habe die Kamera geöffnet. Halte den Text vor die Kamera und tippe auf „📖 Text lesen“ – ich zeige dir eine Prüfkarte, bevor ich etwas damit mache. Das Bild wird nicht gespeichert.');
      }
      // 0.99: Wissensbasis („Prüfe mich“, „Frage an mein Wissen: …“)
      if (/^\s*(prüfe mich|pruefe mich|quiz mich|teste mich)\b/i.test(content)) {
        setKnowledgeOpen(true);
        return reply('Sehr gern. Ich habe deine Wissensbasis geöffnet – dort startet „Prüfe mich“ das Quiz aus deinen Unterlagen.');
      }
      const kq99 = content.match(/^\s*(?:frage an mein wissen|aus meinem wissen|in meinem wissen)\s*[:,-]?\s*(.{3,300})$/i);
      if (kq99) {
        setState('thinking');
        setNotice('📚 Ich schaue in deiner Wissensbasis …');
        const r = await window.jarvis.knowledgeAsk(kq99[1]).catch((err) => ({ ok: false, error: String(err) }) as const);
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(`Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
        return reply(r.value);
      }
      // 0.99: Diagnose öffnen
      if (/^\s*(diagnose|selbstreparatur|repariere dich|prüfe dich selbst)\b/i.test(content)) {
        setShowSettings('check');
        return reply('Ich habe die Diagnose geöffnet (Einstellungen → Status). Dort prüfst du alles mit einem Klick und kannst sichere Reparaturen starten.');
      }
      // 0.99: Live-Sehen per Satz („Live-Sehen an/aus“)
      const ls99 = parseLiveSeeCommand(content);
      if (ls99 !== null) {
        if (ls99 && !settingsRef.current.cameraEnabled) return reply('Live-Sehen braucht die Kamera. Schalte sie zuerst ein: ⚙ Einstellungen → Hand → Kamera erlauben.');
        await saveSettings({ liveSeeEnabled: ls99, ...(ls99 ? { cameraAlwaysOn: true } : {}) });
        if (ls99) setShowCamera(true);
        else setShowCamera(false);
        return reply(ls99 ? 'Live-Sehen ist an. Ich schaue laufend hin und melde mich nur bei Wichtigem, zum Beispiel bei abgelaufenen Daten. Keine Bilder werden gespeichert.' : 'Live-Sehen ist aus.');
      }
      // 0.99 (4b): Anruf über Kontakte – nur nach doppelter Bestätigung
      const call99 = content.match(/^\s*(?:rufe|ruf)\s+(.{2,60}?)\s+an[.!?]*$/i);
      if (call99 && !/^(mich|jarvis)\b/i.test(call99[1])) {
        const name = call99[1].trim();
        const personal = await window.jarvis.personalGet().catch(() => null);
        const hit = personal?.contacts?.find((c: { name: string }) => c.name.toLowerCase().includes(name.toLowerCase()));
        if (!hit) return reply(`Einen Kontakt „${name}“ habe ich nicht gefunden. Du kannst Kontakte in den Einstellungen unter „Menschen“ hinzufügen oder importieren.`);
        setPendingCall({ id: hit.id, name: hit.name });
        return reply(`Soll ich ${hit.name} wirklich anrufen? Sag „Ja, anrufen“ zum Bestätigen – oder „Abbrechen“.`);
      }
      if (pendingCallRef.current && /^\s*(ja,?\s*(anrufen|ruf an|bitte)|anrufen)\s*[.!?]*$/i.test(content)) {
        const pc = pendingCallRef.current;
        setPendingCall(null);
        const r = await window.jarvis.contactCall(pc.id).catch((err) => ({ ok: false, error: String(err) }) as const);
        if (!r.ok) return reply(`Der Anruf konnte nicht geöffnet werden: ${('error' in r && r.error) || 'unbekannter Fehler'}. Bitte wähle die Nummer selbst.`);
        return reply(`Ich öffne den Anruf bei ${pc.name}. Du bestätigst den Anruf auf dem Handy noch einmal selbst.`);
      }
      if (pendingCallRef.current && /^\s*(abbrechen|nein|stopp)\b/i.test(content)) {
        setPendingCall(null);
        return reply('Abgebrochen. Es wurde niemand angerufen.');
      }
      // Teil 6: Modus per Sprache
      const mcmd = parseModeCommand(content);
      if (mcmd !== undefined) {
        setManualMode(mcmd);
        if (mcmd === 'alarm') {
          startEmergencyFlow(false);
          return replyEmergency(EMERGENCY_TEXTS.call112.spoken);
        }
        if (mcmd === null) {
          if (emergencyRef.current.active) endEmergencyFlow();
          stopCpr();
          if (protocolOn.current) addProtocol('Notfall beendet („Alles gut“)');
          protocolOn.current = false;
          setTimeout(() => setProtocol([]), 400); // Anzeige zu, die Datei notfall-protokoll.txt bleibt
        }
        if (mcmd !== null && settingsRef.current.viewMode !== 'desktop') await saveSettings({ viewMode: 'desktop' });
        return reply(mcmd === 'focus' ? 'Fokus ist an. Ich bin leise, bis du mich brauchst.' : 'Alles klar, zurück im normalen Modus.');
      }
      // 0.47: Globus/Kern per Sprache drehen und zoomen (sanft in 12 Schritten, gleicher Kanal wie die Handgeste)
      const gm = parseGlobeCommand(content);
      if (gm) {
        for (let i = 0; i < 12; i++)
          setTimeout(() => viewBus.emit({ ...(gm.zoom ? { zoom: Math.pow(gm.zoom, 1 / 12) } : {}), ...(gm.rotate ? { rotate: gm.rotate / 12 } : {}) }), i * 35);
        window.jarvis.uiLog(`Globus per Sprache: ${gm.zoom ? 'Zoom' : 'Drehen'}`);
        return reply(gm.zoom ? (gm.zoom > 1 ? 'Näher heran.' : 'Weiter weg.') : 'Gedreht.');
      }
      // Profi-Umbau Teil 3: Einstellungen selbst ändern statt eine Anleitung zu geben
      const sc = parseSelfCommand(content, settingsRef.current);
      if (sc) {
        const s0 = settingsRef.current;
        if (sc.kind === 'patch') {
          await saveSettings(safePatch(sc.patch));
          window.jarvis.uiLog('Selbst-Einstellung: ' + Object.keys(sc.patch).join(','));
          return reply(sc.reply);
        }
        if (sc.kind === 'voiceNamed') {
          // 0.55: Stimme mit Namen – Gemini-Stimmen sprechen alle Sprachen → für alle Sprachen setzen, sonst nur für die Hauptsprache
          const lang = voiceLangOf(s0.speechLang) ?? 'de';
          const catalog = await loadVoiceCatalog().catch(() => [] as VoiceInfo[]);
          const want = sc.name.toLowerCase();
          const hit = catalog.find((v) => v.name.toLowerCase() === want && v.lang === lang) ?? catalog.find((v) => v.name.toLowerCase().startsWith(want) && v.lang === lang);
          if (!hit) return reply(`Eine Stimme namens ${sc.name} habe ich nicht.`);
          const perLang = hit.engine === 'gemini' ? { de: hit.id, en: hit.id, ru: hit.id, fa: hit.id, tg: hit.id } : { ...s0.voicePerLang, [lang]: hit.id };
          await saveSettings({ voicePerLang: perLang, ...(hit.engine === 'gemini' ? { voiceDefault: hit.id } : {}) });
          window.jarvis.uiLog(`Selbst-Einstellung: Stimme ${hit.name}`);
          return reply(`Sehr gern. Ab jetzt spreche ich als ${hit.name}.`);
        }
        if (sc.kind === 'voiceNext') {
          const lang = voiceLangOf(s0.speechLang) ?? 'de';
          const catalog = await loadVoiceCatalog().catch(() => [] as VoiceInfo[]);
          const cur = s0.voicePerLang[lang] || voiceCandidates(lang, { perLang: s0.voicePerLang, defaultVoice: s0.voiceDefault, fallback: s0.voiceFallback }, catalog)[0]?.id || '';
          // 0.74: ohne Internet (oder Betriebsart Offline) nur Stimmen, die auch offline sprechen
          const st = await window.jarvis.aiStatus().catch(() => null);
          const offline = s0.aiMode === 'offline' || (st ? !st.online : !navigator.onLine);
          const nv = nextVoice(lang, cur, offline ? catalog.filter((v) => v.engine !== 'gemini') : catalog, sc.gender);
          if (!nv) return reply(sc.gender ? 'Eine passende andere Stimme ist nicht installiert.' : 'Es ist nur diese eine Stimme installiert.');
          await saveSettings({ voicePerLang: { ...s0.voicePerLang, [lang]: nv.id } });
          window.jarvis.uiLog('Selbst-Einstellung: Stimme gewechselt');
          return reply(`Ich bin jetzt ${nv.name}.`);
        }
        if (sc.kind === 'place') {
          const r = await window.jarvis.weatherSearch(sc.name).catch(() => null);
          const hit = r && r.ok && r.value?.[0];
          if (!hit) return reply(`Den Ort ${sc.name} habe ich nicht gefunden.`);
          await saveSettings({ weatherPlace: hit });
          setCalRefresh((n) => n + 1);
          return reply(`Dein Wohnort ist jetzt ${hit.name}.`);
        }
        const r = await window.jarvis.setShortcut(sc.text);
        return reply(r.ok ? `${r.label} blendet mich jetzt ein und aus.` : r.message.replace(/^⚠\s*/, ''));
      }
      // Ansicht 1: „Jarvis, Desktop“ / „normale Ansicht“ · „öffne Downloads“
      const vc = parseViewCommand(content);
      if (vc) {
        await saveSettings({ viewMode: vc });
        return reply(vc === 'desktop' ? 'Hier ist dein Jarvis-Desktop.' : 'Zurück in der normalen Ansicht.');
      }
      // 0.41: Kamera offen → „Ja“ macht das Foto (sichtbar, auf Befehl); „Nein“ schließt die Kamera
      if (showCameraRef.current && isVoiceConfirm(content)) {
        window.dispatchEvent(new Event(CAMERA_SHOOT_EVENT));
        window.jarvis.uiLog('Kamera: Foto per Stimme ausgelöst');
        return reply('Einen Moment, ich schaue mir das an.');
      }
      if (showCameraRef.current && isVoiceCancel(content)) {
        setShowCamera(false);
        setLookMode(null);
        return reply('Kamera ist aus.');
      }
      // 0.41: „Wo bin ich?“ / „Was siehst du?“
      const look = parseLookCommand(content);
      if (look) {
        if (!settingsRef.current.cameraEnabled) return reply('Dafür brauche ich die Kamera. Sie ist in Jarvis ausgeschaltet. Einschalten kannst du sie unter Einstellungen, Allgemein, Kamera.');
        setLookMode(look);
        setShowCamera(true);
        window.jarvis.uiLog(`Kamera: ${look === 'where' ? 'Wo bin ich' : look === 'letter' ? 'Brief lesen' : look === 'med' ? 'Packung erkennen' : 'Umgebung'} geöffnet`);
        return reply(
          look === 'med'
            ? 'Ich mache die Kamera an. Halte die Packung mit dem Namen nach vorn hell vor die Kamera und sag dann Ja. Ich lese nur Name, Wirkstoff und PZN ab.'
            : look === 'where'
            ? 'Ich mache die Kamera an. Zeig sie auf ein Schild, eine Straße oder ein Gebäude und sag dann Ja.'
            : look === 'letter'
              ? 'Ich mache die Kamera an. Halte den Brief gerade und hell vor die Kamera und sag dann Ja. Das Foto geht erst dann zur Auswertung an Gemini.'
              : 'Ich mache die Kamera an. Sag Ja, wenn ich schauen soll.'
        );
      }
      // 0.40: Karte im Fenster steuern
      const mapCmd = parseMapCommand(content);
      if (mapCmd) {
        window.jarvis.uiLog(`Karte: ${mapCmd}`);
        if (mapCmd === 'close') {
          setMapOpen(false);
          setMapBig(false);
          return reply('Karte geschlossen.');
        }
        setMapOpen(true);
        if (mapCmd === 'big') setMapBig(true);
        if (mapCmd === 'small') setMapBig(false);
        return reply(mapCmd === 'big' ? 'Die Karte ist jetzt groß.' : mapCmd === 'small' ? 'Die Karte ist wieder klein.' : 'Hier ist die Karte mit deinem Standort.');
      }
      // 0.39: Wege und Fahrten – Google Maps (kostenlose Maps URLs), bahn.de, Fahrt merken, Heimadresse
      const tc = parseTravelCommand(content, new Date(), { lastDest: mapTargetRef.current?.query });
      if (tc) {
        const s = settingsRef.current;
        if (tc.kind === 'setHome') {
          void saveSettings({ homeAddress: tc.address });
          window.jarvis.uiLog('Wege: Heimadresse gespeichert');
          return reply('Gemerkt. Diese Adresse nehme ich, wenn du „von zu Hause“ sagst. Sie bleibt nur auf diesem Laptop.');
        }
        if (tc.kind === 'bahn') {
          const r = await window.jarvis.travelOpen(BAHN_URL);
          return reply(r.ok ? 'Ich habe die Seite der Deutschen Bahn geöffnet.' : 'Die Bahn-Seite konnte ich nicht öffnen.');
        }
        if (tc.kind === 'place') {
          // 0.40: Orte zeigt Jarvis in seiner eigenen Karte; nur „Öffne Google Maps“ öffnet den Browser
          if (tc.query) {
            setMapTarget({ query: tc.query, mode: 'transit' });
            setMapOpen(true);
            window.jarvis.uiLog('Wege: Ort in der Karte');
            return reply(`Ich zeige dir ${tc.query} auf der Karte. Sag „Wie komme ich dahin“, dann zeige ich dir den Weg.`);
          }
          const r = await window.jarvis.travelOpen(mapsSearchUrl(''));
          return reply(r.ok ? 'Ich habe Google Maps geöffnet.' : 'Google Maps konnte ich nicht öffnen.');
        }
        if (tc.kind === 'route') {
          if (!tc.dest) return reply('Wohin möchtest du? Sag zum Beispiel: Wie komme ich zum Bahnhof Berlin.');
          let origin: string | undefined;
          let note = '';
          if (tc.origin === 'home') {
            if (s.homeAddress) origin = s.homeAddress;
            else note = ' Deine Heimadresse kenne ich noch nicht, darum starte ich bei deinem Standort. Sag einfach: Meine Adresse ist …';
          } else if (tc.origin !== 'here') origin = tc.origin;
          setMapTarget({ query: tc.dest, mode: tc.mode });
          setMapOpen(true);
          const r = await window.jarvis.travelOpen(mapsRouteUrl(tc.dest, tc.mode, origin));
          window.jarvis.uiLog(`Wege: Route ${tc.mode}`);
          if (!r.ok) return reply('Google Maps konnte ich nicht öffnen.');
          const extra = tc.mode === 'transit' ? ' Dort siehst du die nächsten Busse und Züge mit Abfahrtszeiten.' : '';
          return reply(`Ich zeige dir den Weg nach ${tc.dest} ${MODE_LABEL[tc.mode]}.${extra}${note}`);
        }
        // Fahrt merken → Erinnerungskarte 30 Minuten vor Abfahrt (gespeichert erst nach Klick oder „Ja“)
        if (!tc.draft) return reply(`Wann fährst du nach ${tc.dest}? Sag zum Beispiel: Ich fahre morgen um 8 mit der S5 nach ${tc.dest}.`);
        window.jarvis.uiLog('Wege: Fahrt erkannt – Erinnerungskarte gezeigt');
        return reply(`Ich merke mir deine Fahrt nach ${tc.dest} und erinnere dich eine halbe Stunde vorher. ${reminderCardReply(tc.draft)}`);
      }
      const fc = parseFolderCommand(content);
      if (fc) {
        const r = await window.jarvis.desktopOpenFolder(fc);
        return reply(r.ok ? `Ich habe ${FOLDER_LABELS[fc]} geöffnet.` : `${FOLDER_LABELS[fc]} konnte ich nicht öffnen.`);
      }
      // Schritt a: „Mini-Modus“ / „Vollbild“
      const mc = parseMiniCommand(content);
      if (mc !== null) {
        await window.jarvis.setMini(mc);
        return reply(mc ? 'Ich bin jetzt klein unten rechts.' : 'Ich bin wieder groß.');
      }
      // Teil C: „Handsteuerung an/aus“
      // 0.86 (FAHRPLAN u): Kern-Gesten – Hand steuert den Kern statt der Maus
      const cg = parseCoreGestureCommand(content);
      if (cg !== null) {
        if (!cg) {
          await window.jarvis.handCoreMode(false);
          return reply('Kern-Modus ist aus. Die Hand steuert wieder den Mauszeiger, solange die Handsteuerung an ist.');
        }
        const wasOn = await window.jarvis.handState();
        if (!wasOn) await window.jarvis.handSet(true);
        await window.jarvis.handCoreMode(true);
        window.jarvis.uiLog('Kern-Modus an');
        return reply(
          `Kern-Modus ist an${wasOn ? '' : ', die Kamera läuft dafür'}. Offene Hand: der Kern fliegt auseinander. Faust: er setzt sich wieder zusammen. Daumen und Zeigefinger zusammen: greifen und mit der Hand drehen. Zweimal kurz greifen: Ansicht wechseln. Beenden mit Kern-Gesten aus.`
        );
      }
      const hc = parseHandCommand(content);
      if (hc !== null) {
        const on = await window.jarvis.handSet(hc);
        return reply(
          on
            ? 'Handsteuerung ist an. Zeigefinger bewegt den Mauszeiger, Daumen und Zeigefinger kurz zusammen ist ein Klick, Pinch halten und bewegen zieht, zwei Finger hoch oder runter scrollen. Not-Aus: offene Hand still halten, Esc drücken oder die echte Maus bewegen – dann stoppt die Steuerung sofort. Mit beiden Händen: auseinander ziehen zoomt, drehen dreht. Ausschalten: Strg+Alt+H oder „Handsteuerung aus“.'
            : 'Handsteuerung ist aus, die Kamera ist abgeschaltet.'
        );
      }
      // 0.94: Steuer-Modus ausdrücklich starten/stoppen (Not-Aus)
      const ctl = parseControlCommand(content);
      if (ctl) {
        if (ctl.kind === 'disarm') {
          await window.jarvis.handArm(false);
          return reply('Steuerung gestoppt. Die Maus folgt deiner Hand nicht mehr. Starten geht mit „Steuer-Modus an“ oder dem Knopf im Handfenster.');
        }
        const wasOn = await window.jarvis.handState();
        if (!wasOn) await window.jarvis.handSet(true);
        const armed = await window.jarvis.handArm(true);
        return reply(
          armed
            ? 'Steuer-Modus ist an. Zeigefinger bewegt den Mauszeiger, Pinch ist ein Klick, zwei Finger scrollen. Not-Aus: offene Hand still halten, Esc oder die echte Maus bewegen.'
            : 'Die Steuerung konnte nicht starten. Schalte zuerst die Handsteuerung ein.'
        );
      }
      const ins = parseInsertCommand(content);
      if (ins) {
        const last = [...messagesRef.current].reverse().find((m) => m.role === 'assistant' && !m.error && m.content && !m.textCard);
        const txt = last ? lastWrittenText(last.content) : '';
        if (!txt) return reply('Ich habe noch keinen Text, den ich einfügen könnte. Sag zum Beispiel: „Schreib mir einen Brief an …“.');
        window.jarvis.uiLog('Einfügen vorgeschlagen');
        return reply(`Soll ich den Text ${ins.app ? `in ${ins.app}` : 'in das zuletzt benutzte Fenster'} einfügen? Bitte klick auf „Einfügen“.`, {
          textCard: { kind: 'einfuegen', app: ins.app, text: txt }
        });
      }
      // Teil B: „Verbessere den markierten Text“ → Markierung holen, KI bearbeitet, Vorher/Nachher-Karte
      const ed = parseEditSelection(content);
      if (ed) {
        setState('thinking');
        setNotice('✍ Ich hole den markierten Text …');
        const r = await window.jarvis.textEditSelection(ed.op, ed.lang);
        setNotice(null);
        setState('idle');
        if (!r.ok || !r.value) return reply(r.error ?? 'Das hat nicht geklappt.');
        const label = ed.op === 'übersetzen' ? `übersetzt ins ${ed.lang}` : EDIT_LABEL[ed.op];
        return reply(`Hier ist der Text – ${label}. Klick auf „Ersetzen“, dann setze ich ihn im Fenster ein.`, {
          textCard: { kind: 'ersetzen', ...r.value, label }
        });
      }
      // 0.43: Kontakte – Karte zum Prüfen, gespeichert erst nach „Ja“/Klick
      const contactDraft = parseContactCommand(content);
      if (contactDraft) {
        window.jarvis.uiLog('Kontakte: Karte gezeigt');
        return reply(contactCardReply(contactDraft));
      }
      const cq = parseContactQuery(content);
      if (cq) {
        const { contacts } = await window.jarvis.personalGet();
        if (cq.kind === 'list') {
          const list = contacts.filter((c) => !cq.emergencyOnly || c.emergency);
          if (!list.length) return reply(cq.emergencyOnly ? 'Du hast noch keine Notfallkontakte. Sag zum Beispiel: Füge Mama als Notfallkontakt hinzu, Nummer …' : 'Du hast noch keine Kontakte gespeichert.');
          const lines = list.map((c) => `- **${c.name}**${c.relation && c.relation !== c.name ? ` (${c.relation})` : ''}${c.phone ? ` · ${phoneForCheck(c.phone)}` : ''}${c.email ? ` · ${c.email}` : ''}${c.emergency ? ' · 🆘' : ''}`);
          return reply(`${cq.emergencyOnly ? 'Deine Notfallkontakte' : 'Deine Kontakte'}: ${list.map((c) => c.name).join(', ')}. Ich habe dir die Liste ins Fenster gelegt.\n\n${lines.join('\n')}`);
        }
        const c = findContact(contacts, cq.name);
        if (!c) return reply(`${cq.name} habe ich nicht in deinen Kontakten. Sag zum Beispiel: Füge ${cq.name} als Kontakt hinzu, Nummer …`);
        if (cq.kind === 'call') {
          const r = await window.jarvis.contactCall(c.id);
          return reply(r.ok ? `Ich öffne den Anruf an ${c.name} über dein Handy. Bestätige ihn dort.` : r.error ?? 'Das ging nicht.');
        }
        const r = await window.jarvis.contactMail(c.id, false);
        return reply(r.ok ? `Ich habe eine E-Mail an ${c.name} geöffnet. Gesendet wird erst, wenn du dort auf Senden klickst.` : r.error ?? 'Das ging nicht.');
      }
      // 0.50: Speicher-Assistent („Räum meinen Speicher auf“) – nur Fenster öffnen; aufgeräumt wird per Klick
      if (isStorageCommand(content)) {
        setShowStorage(true);
        window.jarvis.uiLog('Speicher-Assistent geöffnet');
        return reply('Ich schaue nach, was deinen Speicher belegt. Du entscheidest dann im Fenster, was weg darf. Gelöscht wird nur in den Papierkorb.');
      }
      // 0.46: Wunschliste – Jarvis ändert seinen Code nicht selbst, er sammelt Wünsche für Claude Code
      const wc = parseWishCommand(content);
      if (wc) {
        if (wc.kind === 'add') {
          const r = await window.jarvis.wishAdd(wc.text);
          return reply(r.ok ? 'Ich habe es auf deine Wunschliste geschrieben. Beim nächsten Umbau wird es eingebaut.' : r.error ?? 'Das ging nicht.');
        }
        const wishes = await window.jarvis.wishList();
        if (!wishes.length) return reply('Deine Wunschliste ist noch leer. Sag zum Beispiel: Merk dir als Wunsch, Musik abspielen.');
        return reply(`Du hast ${wishes.length === 1 ? 'einen Wunsch' : `${wishes.length} Wünsche`} notiert. Ich habe dir die Liste ins Fenster gelegt.\n\n${wishes.slice(-15).map((w) => `- ${w}`).join('\n')}`);
      }
      // 0.95: „Öffne die Datei X, die du siehst“ → Datei-Suche + Freigabe-Karte (nie direkt öffnen)
      const seenFile = parseOpenSeenFile(content);
      if (seenFile) {
        const r = await window.jarvis.filesFind(seenFile.query);
        if (!r.ok) return reply(`Nicht ausgeführt: ${r.error ?? 'Die Suche ist fehlgeschlagen.'}`);
        const hits = r.value!;
        if (!hits.length) return reply(`Nicht ausgeführt: Ich habe keine Datei mit „${seenFile.query}“ in Desktop, Downloads oder Dokumente gefunden. Ich öffne nichts, was ich nicht gefunden habe.`);
        setFileHits(hits);
        window.jarvis.uiLog('Bildschirm-Datei: Trefferkarte gezeigt');
        return reply(
          `Ich habe ${hits.length} ${hits.length === 1 ? 'Datei' : 'Dateien'} zu „${seenFile.query}“ gefunden. Die Freigabe-Karte steht unten – klick auf die Datei oder sag „Öffne 1“. Geöffnet wird erst nach deiner Freigabe.`
        );
      }
      // 0.59: Bildschirm-Hilfe – „Schau auf meinen Bildschirm: …“ → EIN Foto, Auswertung, Erklärung (Jarvis klickt nicht selbst)
      // 0.95: Einstellungs-Gate + sichtbarer Hinweis „Bildschirm wird angesehen …“; Sperrliste prüft der Hauptprozess vor dem Foto.
      const scr = parseScreenCommand(content);
      if (scr) {
        if (settingsRef.current.screenSeeEnabled === false) return reply(SCREEN_OFF_TEXT);
        setState('thinking');
        setScreenSeeing(true);
        setNotice('Bildschirm wird angesehen … (ein Foto, wird nicht gespeichert)');
        window.jarvis.uiLog('Bildschirm-Hilfe angefragt');
        const r = await window.jarvis.screenAsk(scr.question).catch((e) => ({ ok: false as const, error: String(e) }));
        setScreenSeeing(false);
        setNotice(null);
        setState('idle');
        return reply(r.ok && 'value' in r && r.value ? r.value : `Das hat nicht geklappt: ${('error' in r && r.error) || 'unbekannter Fehler'}`);
      }
      // 0.66: „Teile meinen Standort“ / „Schick meinen Standort an Mama“ – WhatsApp öffnet sich nur mit Text, SENDEN drückt der Inhaber
      const sl = parseShareLocation(content);
      if (sl) {
        setNotice('📍 Ich frage den Standort bei Windows ab …');
        // wie die Karte (0.40): zuerst der Windows-Standortdienst, dann Chromium als Reserve
        const win = await window.jarvis.travelWhereAmI().catch(() => null);
        const pos = win
          ? { coords: { latitude: win.lat, longitude: win.lon, accuracy: win.accuracy } }
          : await new Promise<GeolocationPosition | null>((res) => {
              if (!navigator.geolocation) return res(null);
              navigator.geolocation.getCurrentPosition(res, () => res(null), { enableHighAccuracy: true, timeout: 8_000, maximumAge: 60_000 });
            });
        setNotice(null);
        if (!pos)
          return reply('Ich bekomme gerade keinen Standort. Bitte in Windows einschalten: Einstellungen, Datenschutz und Sicherheit, Standort – „Standortdienste“ und „Apps den Zugriff erlauben“ an.');
        const text = shareText(pos.coords.latitude, pos.coords.longitude, pos.coords.accuracy);
        try {
          await navigator.clipboard.writeText(text);
        } catch {
          /* Zwischenablage egal */
        }
        window.jarvis.uiLog('Standort geteilt (Link erstellt)');
        if (!sl.to) return reply(`Dein Standort-Link liegt in der Zwischenablage – mit Strg+V überall einfügen.\n\n${text}`);
        const { contacts } = await window.jarvis.personalGet();
        const c = findLocContact(contacts, sl.to);
        const num = c?.phone ? waNumber(c.phone) : null;
        if (!c) return reply(`${sl.to} habe ich nicht in deinen Kontakten. Der Link liegt in der Zwischenablage.\n\n${text}`);
        if (!num) return reply(`Bei ${c.name} ist keine Handynummer gespeichert. Der Link liegt in der Zwischenablage.\n\n${text}`);
        void window.jarvis.safeOpen(waLink(num, text));
        return reply(`WhatsApp öffnet sich mit deinem Standort für ${c.name}. Senden drückst du selbst.`);
      }
      // 0.64: „Web-Hilfe“ · „Hilf mir auf der Seite www.x.de: …“ → eigener Browser, Schritte nur per Klick
      const wa = parseWebAgentCommand(content);
      if (wa) {
        setWebAgent(wa);
        return reply('Die Web-Hilfe ist offen. Gib oder sag die Seite und was ich erledigen soll – jeden Schritt schlage ich vor, ausgeführt wird erst nach deinem Klick.');
      }
      // 0.81 A: Bildschirm-Video
      const rec = parseRecCommand(content);
      if (rec) return reply(rec.kind === 'stop' ? await stopRec() : await startRec(rec.audio));
      // 0.81 E: Standort-Verlauf – nur lokal, verschlüsselt
      const lc = parseLocCommand(content);
      if (lc) {
        if (lc.kind === 'mark') {
          const p = await window.jarvis.travelWhereAmI().catch(() => null);
          if (!p) return reply('Windows verrät mir gerade keinen Standort. Ist die Standortermittlung in Windows an?');
          const r = await window.jarvis.locAdd({ lat: p.lat, lon: p.lon, acc: p.accuracy, ...(lc.label ? { label: lc.label } : {}) }, false);
          return reply(r.ok ? `Gemerkt${lc.label ? ` als ${lc.label}` : ''}. Das bleibt nur auf diesem Laptop, verschlüsselt.` : r.error ?? 'Das konnte ich nicht speichern.');
        }
        if (lc.kind === 'forget') {
          setLocView({ title: 'löschen', entries: await window.jarvis.locList() });
          return reply('Ich habe dir den Verlauf ins Fenster gelegt. Unten kannst du ihn mit zwei Klicks ganz löschen.');
        }
        const all = await window.jarvis.locList();
        const list = entriesFor(all, lc.day, new Date());
        setLocView({ title: lc.day === 'woche' ? 'letzte 7 Tage' : lc.day, entries: list });
        if (!all.length) return reply('Ich habe noch keinen Standort-Verlauf. Sag „Merk dir, wo ich bin“, oder schalte es in den Einstellungen ein.');
        return reply(list.length ? `Ich habe ${list.length === 1 ? 'einen Ort' : `${list.length} Orte`} gespeichert und dir ins Fenster gelegt.` : 'Für diesen Zeitraum ist nichts gespeichert.');
      }
      // 0.82: Technik-Lexikon – „Technik-Lexikon Python print“ · „Was ist flex in CSS?“
      const techCmd = parseTechCommand(content);
      if (techCmd) {
        if (techCmd.kind === 'open') {
          setTech({ pkg: 'python', term: '', hit: null });
          return reply('Hier ist das Technik-Lexikon. Wähl oben Python, JavaScript, HTML, CSS, PowerShell, Bash oder Git und tipp einen Begriff ein.');
        }
        const label = TECH_PACKAGES.find((p) => p.key === techCmd.pkg)?.label ?? techCmd.pkg;
        setNotice(`💻 Ich schlage ${techCmd.term} in ${label} nach …`);
        const r = await window.jarvis.techLookup(techCmd.pkg, techCmd.term, true);
        setNotice(null);
        if (!r.ok) return reply(r.error ?? 'Das Technik-Lexikon ist gerade nicht lesbar.');
        setTech({ pkg: techCmd.pkg, term: techCmd.term, hit: r.value ?? null });
        if (!r.value) return reply(`Zu ${techCmd.term} habe ich in der ${label}-Dokumentation nichts gefunden. Im Fenster kannst du einen anderen Begriff probieren.`);
        const sp = techSpoken(r.value.german);
        return reply(`${sp ? sp + ' ' : ''}Die Erklärung mit Beispiel und den Originaltext habe ich dir ins Fenster gelegt.`);
      }
      // 0.81 F: Gebärden lernen (DGS)
      const sg = parseSignCommand(content);
      if (sg) {
        if (sg.kind === 'open') {
          setSignOpen(true);
          return reply('Hier sind wichtige Gebärden für Pflege und Alltag. Ein Klick zeigt dir die Videos.');
        }
        const u = signUrl(sg.word);
        if (u) void window.jarvis.safeOpen(u);
        return reply(`Ich habe dir die Gebärde für ${sg.word} im freien Wörterbuch SignDict geöffnet.`);
      }
      // 0.81 C: Plan in Schritten
      const pc0 = parsePlanCommand(content);
      if (pc0) {
        setNotice('🧭 Ich plane die Schritte …');
        const r = await window.jarvis.planMake(pc0.goal);
        setNotice(null);
        if (!r.ok || !r.value) return reply(r.error ?? 'Den Plan konnte ich nicht machen.');
        setPlan({ goal: pc0.goal, steps: r.value, cur: 0 });
        return reply(`Ich habe ${r.value.length} Schritte geplant und dir ins Fenster gelegt. ${stepPrompt(r.value, 0)}`);
      }
      // 0.81 D: Sicherung in Google Drive
      const driveCmd = parseDriveCommand(content);
      if (driveCmd) {
        const st = await window.jarvis.driveStatus();
        if (!st.connected) return reply('Dafür muss Google verbunden sein. Das geht in den Einstellungen, Allgemein, Google-Konto.');
        if (!st.drive)
          return reply('Google erlaubt Jarvis das Hochladen nach Drive noch nicht. Bitte in den Einstellungen einmal neu mit Google verbinden und das Drive-Recht bestätigen. Falls Google dann einen Fehler meldet, muss im Google-Projekt die Google Drive API eingeschaltet werden, das ist kostenlos.');
        const r = driveCmd === 'backup' ? await window.jarvis.drivePrepareBackup() : await window.jarvis.drivePrepareFile();
        if (!r.ok) return reply(r.error ?? 'Das konnte ich nicht vorbereiten.');
        if (!r.value) return reply('In Ordnung, keine Datei ausgewählt.');
        setPendingDrive(r.value);
        return reply(`Bereit: ${r.value.name}. Klick im Fenster auf Hochladen, dann lege ich sie in deinen Drive-Ordner. Per Stimme lade ich nichts hoch.`);
      }
      // 0.80: „Aktualisiere dich“ – nur Installer auf dem Laptop, Installation erst nach Ja
      if (isUpdateCommand(content)) {
        const u = await window.jarvis.updateCheck();
        if (u.newest) setPendingUpdate({ ...u.newest, current: u.current });
        return reply(updateReply(u.current, u.newest));
      }
      // 0.80: Programme bedienen – „Klick in Word auf Speichern“ · „Was kann ich im Editor klicken?“
      const uic = parseUiCommand(content);
      if (uic) {
        const label = uic.app.label;
        if (uic.kind === 'list') {
          const r = await window.jarvis.uiScan(label);
          if (!r.ok || !r.value) return reply(r.error ?? `${label} konnte ich nicht auslesen.`);
          setUiPanel({ label, title: r.value.title, items: r.value.items });
          return reply(`Ich habe dir die Knöpfe aus ${label} ins Fenster gelegt. Sag zum Beispiel: Klick in ${label} auf Datei.`);
        }
        const r = await window.jarvis.uiFind(label, uic.target);
        if (!r.ok || !r.value) return reply(r.error ?? `${label} konnte ich nicht auslesen.`);
        const m = r.value.match;
        if (!m) return reply(`In ${label} finde ich ${uic.target} nicht. Sag: Was kann ich in ${label} klicken? Dann zeige ich dir die Knöpfe.`);
        if (m.blocked) return reply(m.blocked);
        uiShownAt.current = Date.now();
        setPendingUi({ label, title: r.value.title, item: m });
        window.jarvis.uiLog(`Programme bedienen: Klick wartet auf Freigabe (${label})`);
        return reply(`In ${label} habe ich den ${uiTypeLabel(m.type)} ${uiSpokenName(m.name)} gefunden. Soll ich klicken? Sag Ja oder Nein.`);
      }
      // 0.79: Erste-Hilfe-Karten (Entwurf bis zur Freigabe mit der Praxisanleitung)
      if (isFirstAidCommand(content)) {
        setFirstAidOpen(true);
        return reply('Hier sind die Erste-Hilfe-Karten. Sie sind noch Entwurf, bis du sie mit deiner Praxisanleitung geprüft und freigegeben hast. Im Notfall gilt immer: eins eins zwei anrufen.');
      }
      // 0.78: Wenn-Dann-Regeln – „Jeden Tag um 7 Uhr: Morgen-Briefing“ · „Zeig meine Regeln“
      if (isRulesListCommand(content)) {
        setRulesOpen(true);
        return reply('Hier sind deine Regeln. Du kannst sie an- und ausschalten oder löschen.');
      }
      const ruleCmd = parseRuleCommand(content);
      if (ruleCmd) {
        if ('error' in ruleCmd) return reply(ruleCmd.error);
        const r = await window.jarvis.rulesAdd(ruleCmd.rule);
        if (!r.ok || !r.value) return reply(r.error ?? 'Die Regel konnte ich nicht speichern.');
        return reply(`Regel gespeichert: ${describeRule(r.value)}. Mit „Zeig meine Regeln“ kannst du sie ansehen oder ausschalten.`);
      }
      // 0.77: „Beipackzettel Ibuprofen“ → Lexikon OHNE Dosierungen + offizielle BfArM-Datenbank (Name in der Zwischenablage)
      const med = parseMedCommand(content);
      if (med) {
        try {
          await navigator.clipboard.writeText(med.name);
        } catch {
          /* Zwischenablage egal */
        }
        void window.jarvis.safeOpen(BFARM_URL);
        const r = await window.jarvis.wikiLookup(med.name).catch(() => null);
        const hit = r && r.ok && r.value ? withoutDosing(r.value) : null;
        if (hit) setWiki({ term: med.name, hit });
        window.jarvis.uiLog(`Medikament nachgeschlagen (Lexikon ${hit ? 'ja' : 'nein'})`);
        return reply(medReply(med.name, !!hit, hit?.spoken ?? ''));
      }
      // 0.76: „Räum mein Postfach auf“ · „Zeig meine Abos“ → Tabelle (nur lesen)
      const mb = parseMailboxCommand(content);
      if (mb) {
        setMailbox({ view: mb.view, group: mb.group });
        if (mb.deleteWish) return reply(DELETE_WISH_REPLY);
        return reply(mb.view === 'abos' ? 'Ich suche deine Abos und Newsletter heraus. Einen Moment.' : 'Ich schaue mir dein Postfach an. Einen Moment, ich lese nur.');
      }
      // 0.73: „Vergiss die gemerkten Fragen“ → Warteschlange leeren
      if (isQueueClearCommand(content)) {
        const n = await window.jarvis.queueClear();
        return reply(n ? `Erledigt. Ich habe ${n === 1 ? 'die gemerkte Frage' : `${n} gemerkte Fragen`} vergessen.` : 'Ich hatte keine Fragen gemerkt.');
      }
      // 0.72: „Schlag Dekubitus nach“ · „Lexikon Anamnese“ → Offline-Wikipedia (ohne Internet), Artikel im Fenster
      const wk = parseWikiCommand(content);
      if (wk) {
        if (!wk.term) {
          setWiki({ term: '', hit: null });
          return reply('Das Offline-Lexikon ist offen. Sag oder tipp, was ich nachschlagen soll.');
        }
        const r = await window.jarvis.wikiLookup(wk.term);
        if (!r.ok) return reply(r.error ?? 'Das Offline-Lexikon ist gerade nicht lesbar.');
        setWiki({ term: wk.term, hit: r.value ?? null });
        if (!r.value) return reply(`Zu ${wk.term} habe ich im Offline-Lexikon nichts gefunden. Im Fenster kannst du ein anderes Wort probieren.`);
        return reply(`${r.value.spoken} Den ganzen Artikel habe ich dir ins Fenster gelegt.`);
      }
      // 0.68: „Mein YouTube-Kanal“ · „Lade das Video auf YouTube hoch“ → Fenster (Hochladen nur per Klick + Bestätigung)
      const yt = parseYouTubeCommand(content);
      if (yt) {
        setYtPanel(yt.mode);
        return reply(
          yt.mode === 'upload'
            ? 'Ich habe das YouTube-Fenster geöffnet. Wähle das Video, gib einen Titel ein – hochgeladen wird erst nach deinem Klick, voreingestellt als privat.'
            : 'Ich habe das YouTube-Fenster mit deinem Kanal geöffnet.'
        );
      }
      // 0.96: Video-Werkbank („Mache ein Reel aus …“, „Agenten-Reel“, „Sprech-Video“) → Werkbank-Fenster mit Freigabe-Karte
      const reelCmd = parseReelCommand(content);
      if (reelCmd) {
        setReel({ template: reelCmd.template, fileHint: reelCmd.fileHint });
        return reply('Ich habe die Video-Werkbank geöffnet. Prüfe die Karte und gib dann frei – erzeugt wird erst nach deinem Klick. Gepostet wird nichts.');
      }
      // 0.96: „Klicke auf <Name>“ über den FlaUI-Helfer – erst suchen, Klick nur nach Freigabe-Karte
      const clickName = parseClickByName(content);
      if (clickName) {
        const r = await window.jarvis.uiaFind(clickName);
        if (!r.ok || !r.value) return reply(r.error ?? 'Nicht ausgeführt: Der Klick konnte nicht vorbereitet werden.');
        if (!r.value.ok) return reply(r.value.text ?? 'Nicht ausgeführt.');
        setUiaCard({ found: r.value.found ?? clickName, window: r.value.window ?? '', card: r.value.card ?? '' });
        return reply(r.value.card ?? `Ich habe „${clickName}“ gefunden. Soll ich klicken?`);
      }
      // 0.96: Web-Modul („Lies die Webseite …“, „Recherchiere …“, Formular vorbereiten)
      const webCmd = parseWebModuleCommand(content);
      if (webCmd) {
        if (webCmd.kind === 'read') {
          const r = await window.jarvis.webmodRead(webCmd.url);
          return reply(r.ok && r.value ? r.value.text : (r.error ?? 'Nicht ausgeführt: Die Seite konnte nicht gelesen werden.'));
        }
        if (webCmd.kind === 'research') {
          const r = await window.jarvis.webmodResearch(webCmd.topic);
          return reply(r.ok && r.value ? r.value.text : (r.error ?? 'Nicht ausgeführt: Die Recherche hat nicht geklappt.'));
        }
        const r = await window.jarvis.webmodFormPrepare({ url: webCmd.url, fields: webCmd.fields });
        if (!r.ok || !r.value) return reply(r.error ?? 'Nicht ausgeführt: Das Formular konnte nicht vorbereitet werden.');
        setFormCard(r.value.card);
        return reply(r.value.card);
      }
      // 0.67: „Video bearbeiten“ · „Schneide das Video von 0:10 bis 0:45“ → Fenster (Original bleibt, Start nur per Klick)
      const vEdit = parseVideoCommand(content);
      if (vEdit) {
        setVideoEdit(vEdit);
        return reply('Ich habe das Video-Fenster geöffnet. Wähle das Video aus und klick auf Start – das Original bleibt unverändert.');
      }
      // 0.63: „Übertrag meine Videos auf die Speicherkarte“ → Fenster (kopiert erst nach Klick)
      const trc = parseTransferCommand(content);
      if (trc) {
        setTransfer({ source: trc.source });
        return reply('Ich habe das Fenster zum Übertragen geöffnet. Wähle Ziel und Ordner – kopiert wird erst, wenn du auf Kopieren klickst.');
      }
      // 0.62: „Mach einen QR-Code für …“ · „Füge PDFs zusammen“ · „Mach aus den Fotos ein PDF“
      const dc = parseDocCommand(content);
      if (dc) {
        if (dc.kind === 'qr') {
          const r = await window.jarvis.docQr(dc.text);
          if (!r.ok || !r.value) return reply(r.error ?? 'Den QR-Code konnte ich nicht erstellen.');
          setQr({ dataUrl: r.value.dataUrl, text: dc.text });
          return reply('Fertig. Der QR-Code ist im Fenster und gespeichert in Dokumente, Ordner Jarvis.');
        }
        setNotice(dc.kind === 'merge' ? '📄 Bitte die PDFs auswählen (in der gewünschten Reihenfolge) …' : '📷 Bitte die Fotos oder Scans auswählen …');
        const r = await window.jarvis.docPdf(dc.kind);
        setNotice(null);
        if (!r.ok) return reply(r.error ?? 'Das hat nicht geklappt.');
        if (!r.value) return reply('Abgebrochen – es wurde nichts ausgewählt.');
        return reply(
          `Fertig. ${dc.kind === 'merge' ? `${r.value.count} PDFs sind zu einem zusammengefügt` : `Aus ${r.value.count} ${r.value.count === 1 ? 'Foto' : 'Fotos'} ist ein PDF geworden`}, ${r.value.pages} ${r.value.pages === 1 ? 'Seite' : 'Seiten'}. Ich habe es geöffnet; es liegt in Dokumente, Ordner Jarvis.`
        );
      }
      // 0.61: Projekt-Bibliothek („Zeig meine GitHub-Projekte“) und Rollen („Sei mein Bewerbungs-Coach“ … „Rolle beenden“)
      if (isProjectsCommand(content)) {
        setShowProjects(true);
        return reply('Hier ist deine Projekt-Bibliothek mit allen GitHub-Links. Ich habe sie ins Fenster gelegt.');
      }
      // 0.97: Programmierer öffnen („Öffne den Programmierer“)
      if (/\b(programmierer|openhands)\b/i.test(content) && /(\böffne\b|\bzeige\b|\bstarte\b|\bzeig\b)/i.test(content)) {
        setShowProgrammer(true);
        return reply('Hier ist der Programmierer. Wähle eine Vorlage, prüfe die Freigabe-Karte und drücke erst dann auf Starten.');
      }
      const rc = parseRoleCommand(content);
      if (rc) {
        if (rc.kind === 'list') return reply(`Ich kann diese Rollen übernehmen: ${roleList()}. Sag zum Beispiel: Sei mein Bewerbungs-Coach. Beenden mit: Rolle beenden.`);
        if (rc.kind === 'stop') {
          const was = ROLES.find((r) => r.id === roleRef.current);
          setRole(null);
          return reply(was ? `Rolle ${was.name} beendet. Ich bin wieder ganz normal Jarvis.` : 'Gerade ist keine Rolle aktiv.');
        }
        setRole(rc.role.id);
        window.jarvis.uiLog(`Rolle: ${rc.role.id}`);
        return reply(rc.role.intro);
      }
      // 0.60: „Google mal nach …“ (Browser) · „Fass mir diese Seite zusammen“ (Adresse im Satz oder in der Zwischenablage)
      const wc2 = parseWebCommand(content);
      if (wc2) {
        if (wc2.kind === 'search') {
          const r = await window.jarvis.webSearch(wc2.query);
          return reply(r.ok ? `Ich habe die Suche nach „${wc2.query}“ im Browser geöffnet.` : r.error ?? 'Das hat nicht geklappt.');
        }
        setState('thinking');
        setNotice('🌐 Ich lese die Seite …');
        const r = await window.jarvis.webSummary(wc2.url, wc2.question).catch((e) => ({ ok: false as const, error: String(e) }));
        setNotice(null);
        setState('idle');
        if (!r.ok || !('value' in r) || !r.value) return reply(('error' in r && r.error) || 'Die Seite konnte ich nicht lesen.');
        return reply(`${r.value.summary}\n\nQuelle: ${r.value.title ? `${r.value.title} – ` : ''}${r.value.host}`);
      }
      // 0.58: Gedächtnis – „Was weißt du über mich?“, „Vergiss das mit …“, „Gedächtnis aus/an“
      const memc = parseMemoryCommand(content);
      if (memc) {
        if (memc.kind === 'toggle') {
          await saveSettings({ memoryToAi: memc.on });
          return reply(memc.on ? 'Gedächtnis ist an. Was du mir zum Merken sagst, nutze ich im Gespräch.' : 'Gedächtnis ist aus. Deine Notizen bleiben gespeichert, ich nutze sie aber nicht mehr im Gespräch.');
        }
        const { notes } = await window.jarvis.personalGet();
        if (memc.kind === 'list') {
          const list = [...notes].sort((a, b) => b.at - a.at).slice(0, 30);
          return reply(memorySpoken(notes) + (list.length ? '\n\n' + list.map((n) => `- ${new Date(n.at).toLocaleDateString('de-DE')}: ${n.text}`).join('\n') : '') + (settingsRef.current.memoryToAi ? '' : '\n\n(Gedächtnis ist gerade aus – sag „Gedächtnis an“.)'));
        }
        const f = findMemory(notes, memc.what);
        if (f.hit) {
          const r = await window.jarvis.noteRemove(f.hit.id);
          window.jarvis.uiLog('Gedächtnis: Eintrag vergessen');
          return reply(r.ok ? `Erledigt, vergessen: ${f.hit.text}` : 'Das konnte ich nicht löschen.');
        }
        if (f.candidates.length) return reply(`Ich habe mehrere passende Einträge. Welchen meinst du?\n\n${f.candidates.map((n) => `- ${n.text}`).join('\n')}`);
        return reply('Dazu habe ich mir nichts gemerkt.');
      }
      // 0.43: Notizen
      const nc = parseNoteCommand(content);
      if (nc) {
        if (nc.kind === 'add') {
          const r = await window.jarvis.noteAdd(nc.text);
          window.jarvis.uiLog('Notizen: neue Notiz');
          return reply(r.ok ? (settingsRef.current.memoryToAi ? 'Gemerkt.' : 'Notiert.') : r.error ?? 'Die Notiz konnte ich nicht speichern.');
        }
        if (nc.kind === 'clear') return reply('Notizen lösche ich nicht per Sprache. In den Einstellungen unter Kontakte & Notizen kannst du jede einzeln löschen.');
        const { notes } = await window.jarvis.personalGet();
        if (!notes.length) return reply('Du hast noch keine Notizen. Sag zum Beispiel: Notiere, Praxisanleitung fragen.');
        const last = notes.slice(-10).reverse();
        return reply(
          `Du hast ${notes.length === 1 ? 'eine Notiz' : `${notes.length} Notizen`}. Die neueste: ${last[0].text}. Ich habe dir die Liste ins Fenster gelegt.\n\n` +
            last.map((n) => `- ${new Date(n.at).toLocaleDateString('de-DE')}: ${n.text}`).join('\n')
        );
      }
      // 0.43: Termin im eigenen Jarvis-Kalender
      const ev = parseEventCommand(content);
      if (ev) {
        window.jarvis.uiLog('Kalender: Termin-Karte gezeigt');
        return reply(eventCardReply(ev));
      }
      // P3: „Erinnere mich morgen um 9 Uhr an …“ → sofort eine Karte, ohne KI (online wie offline). Gespeichert wird erst nach Klick/„Ja“.
      const remDraft = parseReminderCommand(content);
      if (remDraft) {
        window.jarvis.uiLog('Erinnerung erkannt (ohne KI) – Karte gezeigt');
        return reply(reminderCardReply(remDraft));
      }
      // Listen-Befehle („Setz Milch auf die Einkaufsliste“) sofort und offline ausführen – ohne KI
      const listReply = await window.jarvis.quickAnswer(content).catch(() => null);
      if (listReply) {
        const now = Date.now();
        setMessages((ms) => [
          ...ms,
          { id: uid(), role: 'user', content, createdAt: now },
          { id: uid(), role: 'assistant', content: listReply, createdAt: now + 1 }
        ]);
        setInput('');
        setCalRefresh((n) => n + 1);
        const s = settingsRef.current;
        if (s.autoSpeak) speaker.speak(listReply, voiceOpts(s));
        afterReplyRef.current();
        return;
      }
      // „Ja“ / „Speichern“ (getippt oder gesprochen) bestätigt offene Erinnerungs-Vorschläge der letzten Antwort.
      // Nur Erinnerungen (lokal, harmlos) – E-Mails und Termine brauchen weiterhin einen Klick.
      // E-Mails: „Als Entwurf speichern“ per Sprache ja – SENDEN nur per Klick (Sicherheit)
      const confirmWord = isVoiceConfirm(content) || isDraftCommand(content);
      if (confirmWord || isSendCommand(content)) {
        const last = [...messagesRef.current].reverse().find((m) => m.role === 'assistant' && !m.error && m.content);
        const acts = last ? extractActions(last.content).actions : [];
        const pending = acts.map((a, i) => ({ a, i })).filter(({ i }) => !last!.actionsDone?.[i]);
        const hasMail = pending.some(({ a }) => a.typ === 'email');
        const open = pending.filter(({ a }) => a.typ === 'erinnerung' || a.typ === 'kontakt' || (a.typ === 'termin' && confirmWord) || (a.typ === 'email' && confirmWord));
        if (last && isSendCommand(content) && hasMail) {
          const reply = 'Senden mache ich aus Sicherheitsgründen nicht per Sprache. Bitte klicke in der Karte auf „Senden“ – oder sag „als Entwurf speichern“.';
          const now = Date.now();
          setMessages((ms) => [...ms, { id: uid(), role: 'user', content, createdAt: now }, { id: uid(), role: 'assistant', content: reply, createdAt: now + 1 }]);
          setInput('');
          const s = settingsRef.current;
          if (s.autoSpeak) speaker.speak(reply, voiceOpts(s));
          return;
        }
        if (last && open.length) {
          const results: Record<number, string> = {};
          const lines: string[] = [];
          for (const { a, i } of open) {
            const r = await window.jarvis.runAction(a, a.typ === 'email' ? 'draft' : a.typ === 'termin' ? 'local' : 'save', 'stimme');
            results[i] = r.ok ? '✔ ' + r.value : '✖ ' + (r.error ?? 'Fehlgeschlagen.');
            lines.push(r.ok ? r.value! : r.error ?? 'Fehlgeschlagen.');
          }
          const now = Date.now();
          const reply = lines.join(' ');
          setMessages((ms) => [
            ...ms.map((x) => (x.id === last.id ? { ...x, actionsDone: { ...(x.actionsDone ?? {}), ...results } } : x)),
            { id: uid(), role: 'user', content, createdAt: now },
            { id: uid(), role: 'assistant', content: reply, createdAt: now + 1 }
          ]);
          setInput('');
          setCalRefresh((n) => n + 1);
          const s = settingsRef.current;
          if (s.autoSpeak) speaker.speak(reply, voiceOpts(s));
          afterReplyRef.current();
          return;
        }
      }
      // 0.36: loses „Ja“/„Nein“ ohne offene Frage nie an die KI (sie könnte sonst eine Aktion behaupten, die nie lief)
      if (isVoiceConfirm(content) || isVoiceCancel(content)) {
        const lastA = [...messagesRef.current].reverse().find((m) => m.role === 'assistant' && !m.error && m.content);
        if (!lastA || !/\?\s*$/.test(lastA.content.trim())) return reply('Gerade wartet nichts auf deine Bestätigung.');
      }
      const userMsg: ChatMessage = { id: uid(), role: 'user', content, createdAt: Date.now() };
      const reqId = uid();
      const history = [...messagesRef.current, userMsg];
      setMessages([...history, { id: reqId, role: 'assistant', content: '', createdAt: Date.now() }]);
      setInput('');
      setState('thinking');
      activeReq.current = reqId;
      sendingRef.current = false;
      reqStartedAt.current = Date.now();
      await window.jarvis.chat({ requestId: reqId, voice: !!opts.voice, spokenLang: opts.voice ? spokenLang.current || undefined : undefined, role: roleRef.current ?? undefined, ...(phoneQuietRef.current ? { phone: true } : {}), messages: history.map((m) => ({ role: m.role, content: m.content, error: m.error, provider: m.provider })) });
      } finally {
        sendingRef.current = false;
      }
    },
    [speaker]
  );

  // ---------- Morgen-Briefing ----------
  // Automatisch: morgens (5–11 Uhr) einmal am Tag, sobald Jarvis erscheint. Gibt true zurück, wenn es gestartet wurde.
  const morningRef = useRef<() => boolean>(() => false);
  morningRef.current = () => {
    const s = settingsRef.current;
    if (activeReq.current) return false;
    const today = new Date().toDateString();
    if (s.autoMorning && shouldAutoMorning(s.lastMorningDay)) {
      void saveSettings({ lastMorningDay: today });
      void send(MORNING_PROMPT);
      return true;
    }
    // Abends (18–23 Uhr) einmal am Tag: Abend-Zusammenfassung
    if (s.autoEvening && shouldAutoEvening(s.lastEveningDay)) {
      void saveSettings({ lastEveningDay: today });
      void send(EVENING_PROMPT);
      return true;
    }
    return false;
  };
  useEffect(() => {
    const onFocus = () => {
      if (loaded) morningRef.current();
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [loaded]);

  // ---------- Erinnerungen: fällig → Hinweis + vorlesen ----------
  useEffect(
    () =>
      window.jarvis.onReminder((r, early) => {
        const head = early
          ? 'Frist morgen'
          : r.kind === 'frist'
            ? 'Frist heute'
            : r.category === 'medikament'
              ? 'Medikament'
              : r.category === 'wasser'
                ? 'Zeit für ein Glas Wasser'
                : 'Erinnerung';
        setNotice(`${reminderIcon(r)} ${head}: ${r.text}`);
        setCalRefresh((n) => n + 1);
        const s = settingsRef.current;
        if (s.autoSpeak && !activeReq.current)
          speaker.speak(
            early
              ? `Kleine Vorwarnung: Morgen ist die Frist für ${r.text}.`
              : r.category === 'medikament'
                ? `Zeit für dein Medikament: ${r.text}.`
                : r.category === 'wasser'
                  ? `Kleine Erinnerung: Trink bitte ein Glas Wasser.`
                  : `Erinnerung: ${r.text}`,
            voiceOpts(s)
          );
      }),
    [speaker]
  );

  // ---------- Start-Prüfung: Erlaubt Windows Mikrofon und Kamera? ----------
  const [privacy, setPrivacy] = useState<{ kind: 'microphone' | 'camera'; text: string } | null>(null);
  useEffect(() => {
    if (!loaded) return;
    (async () => {
      const acc = await window.jarvis.mediaAccess().catch(() => null);
      if (!acc) return;
      const blocked = (v: string) => v === 'denied' || v === 'restricted';
      if (blocked(acc.microphone)) {
        setPrivacy({
          kind: 'microphone',
          text: '🎙 Windows blockiert das Mikrofon – „Hey Jarvis“ und Sprechen gehen nicht. Einschalten: Datenschutz → Mikrofon → „Mikrofonzugriff“ und „Desktop-Apps den Zugriff erlauben“.'
        });
        return;
      }
      if (blocked(acc.camera)) {
        setPrivacy({
          kind: 'camera',
          text: '📷 Windows blockiert die Kamera. Einschalten: Datenschutz → Kamera → „Kamerazugriff“ und „Desktop-Apps den Zugriff erlauben“.'
        });
      }
    })();
  }, [loaded]);

  // ---------- Kamera ----------
  const [showCamera, setShowCamera] = useState(false);
  const showCameraRef = useRef(false);
  showCameraRef.current = showCamera;
  const [lookMode, setLookMode] = useState<LookMode | null>(null);
  const lookModeRef = useRef<LookMode | null>(null);
  lookModeRef.current = lookMode;
  const openCamera = useCallback(() => {
    setLookMode(null);
    if (!settingsRef.current.cameraEnabled) {
      setNotice('📷 Die Kamera ist in Jarvis ausgeschaltet (Schutz deiner Privatsphäre). Einschalten: ⚙ Einstellungen → Allgemein → Kamera.');
      return;
    }
    setShowCamera(true);
  }, []);
  // 0.99: „Kamera immer an“ / Live-Sehen – Kamera beim Start automatisch öffnen (nur mit Alexs Schalter)
  const cameraAutoOpened = useRef(false);
  useEffect(() => {
    if (cameraAutoOpened.current) return;
    const s = settingsRef.current;
    if (s.cameraEnabled && (s.cameraAlwaysOn || s.liveSeeEnabled)) {
      cameraAutoOpened.current = true;
      setShowCamera(true);
    }
  }, [settings.cameraEnabled, settings.cameraAlwaysOn, settings.liveSeeEnabled]);
  const cameraAnswer = useCallback(
    (q: string, raw: string) => {
      // 0.41: „Wo bin ich?“ → erkannten Ort auf der Karte zeigen und den Weg anbieten
      let a = raw;
      // 0.79: Packung erkannt → nur Name/Wirkstoff/PZN übernehmen (KI-Text mit evtl. Dosierungen wird verworfen),
      // dann wie „Beipackzettel …“: Lexikon ohne Dosierungen + BfArM-Seite, Name in der Zwischenablage
      if (lookModeRef.current === 'med') {
        setLookMode(null);
        const m = splitMed(raw);
        const name = m.agent ?? m.name;
        window.jarvis.uiLog(`Packung: Name ${name ? 'erkannt' : 'unbekannt'} - PZN ${m.pzn ? 'gültig' : 'keine'}`);
        const now = Date.now();
        const post = (text: string) => {
          setMessages((ms) => [
            ...ms,
            { id: uid(), role: 'user', content: '📷 ' + q, createdAt: now },
            { id: uid(), role: 'assistant', content: text, createdAt: now + 1, provider: 'gemini' }
          ]);
          const s = settingsRef.current;
          if (s.autoSpeak) speaker.speak(text, voiceOpts(s));
        };
        if (!name) return post('Den Namen auf der Packung konnte ich nicht sicher lesen. Halte die Packung näher und heller vor die Kamera und versuch es noch einmal, oder sag zum Beispiel: Beipackzettel Ibuprofen.');
        void (async () => {
          try {
            await navigator.clipboard.writeText(m.pzn ?? name);
          } catch {
            /* Zwischenablage egal */
          }
          void window.jarvis.safeOpen(BFARM_URL);
          const r = await window.jarvis.wikiLookup(name).catch(() => null);
          const hit = r && r.ok && r.value ? withoutDosing(r.value) : null;
          if (hit) setWiki({ term: name, hit });
          const seen = m.name && m.agent && m.name.toLowerCase() !== m.agent.toLowerCase() ? `${m.name} mit dem Wirkstoff ${m.agent}` : name;
          const lex = medReply(name, !!hit, hit?.spoken ?? '');
          post(`Auf der Packung lese ich ${seen}. ` + (m.pzn ? lex.replace('der Name liegt in der Zwischenablage', 'die PZN liegt in der Zwischenablage') : lex));
        })();
        return;
      }
      if (lookModeRef.current) {
        const sp = splitPlace(raw);
        a = sp.text || 'Ich konnte auf dem Bild nichts Sicheres erkennen.';
        if (lookModeRef.current === 'where') {
          if (sp.place) {
            setMapTarget({ query: sp.place, mode: 'walking' });
            setMapOpen(true);
            a += ` Ich habe dir ${sp.place} auf der Karte gezeigt. Wenn du willst, sag zum Beispiel: Wie komme ich zum Bahnhof.`;
          } else a += ' Den Ort kann ich nicht sicher sagen. Zeig mir am besten ein Straßen- oder Ortsschild.';
          window.jarvis.uiLog(`Wo bin ich: Ort ${sp.place ? 'erkannt' : 'unbekannt'}`);
        }
        setLookMode(null);
      }
      const now = Date.now();
      setMessages((ms) => [
        ...ms,
        { id: uid(), role: 'user', content: '📷 ' + q, createdAt: now },
        { id: uid(), role: 'assistant', content: a, createdAt: now + 1, provider: 'gemini' }
      ]);
      const s = settingsRef.current;
      if (s.autoSpeak) speaker.speak(a, voiceOpts(s));
    },
    [speaker]
  );

  // ---------- Briefe-Hilfe: Datei öffnen ----------
  const openLetter = useCallback(async () => {
    setNotice('📄 Brief wird gelesen …');
    const r = await window.jarvis.openLetter();
    if (!r.ok) return setNotice(r.error ?? 'Der Brief konnte nicht gelesen werden.');
    setNotice(null);
    if (r.value) void send(letterMessage(r.value.name, r.value.text));
  }, [send]);

  // Gefundenes Dokument erklären lassen (gleich wie „📄 Brief“)
  const explainDoc = useCallback(
    async (id: string) => {
      setNotice('📄 Datei wird gelesen …');
      const r = await window.jarvis.docExplain(id);
      if (!r.ok) return setNotice(r.error ?? 'Die Datei konnte nicht gelesen werden.');
      setNotice(null);
      if (r.value) void send(letterMessage(r.value.name, r.value.text));
    },
    [send]
  );

  // ---------- Unterbrechen ----------
  const interrupt = useCallback(() => {
    // Sofort still: laufender Satz und alle wartenden Sätze werden verworfen
    sentenceStream.current = null;
    mutedReq.current = activeReq.current;
    speaker.stop();
    if (activeReq.current) window.jarvis.abortChat(activeReq.current);
    if (recorder.active) recorder.cancel();
    void window.jarvis.skillsCancel(); // F1a: laufende Aktionen abbrechen
    setState('idle');
  }, [speaker, recorder]);

  // ---------- 0.54: Diktat und unfertige Sätze ----------
  const sendRef = useRef(send);
  sendRef.current = send;
  const startDictationRef = useRef<() => void>(() => undefined);
  // 0.56: Nachricht vom Handy → läuft wie ein getippter Satz durch Jarvis; die Antwort geht zurück ans Handy (Laptop bleibt still).
  // Bestätigen/Abbrechen von Karten NIE vom Handy (Freigaben nur am Laptop).
  useEffect(
    () =>
      window.jarvis.onPhoneMessage(async (m) => {
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        // 0.89.1: „Stopp“/„Abbrechen“ beendet ein laufendes Handy-Quiz – das ist keine Freigabe
        if ((isVoiceConfirm(m.text) || isVoiceCancel(m.text)) && !(phoneQuizRef.current && isQuizStop(m.text))) {
          window.jarvis.phoneReply(m.id, 'Bestätigen oder Abbrechen geht aus Sicherheitsgründen nur direkt am Laptop.');
          return;
        }
        for (let i = 0; i < 120 && (activeReq.current || sendingRef.current || phoneQuietRef.current); i++) await wait(500);
        window.jarvis.uiLog(`Handy: Nachricht von ${m.device}`);
        const before = messagesRef.current.length;
        phoneQuietRef.current = true;
        try {
          await sendRef.current(m.text);
          for (let i = 0; i < 240 && (activeReq.current || sendingRef.current); i++) await wait(500);
          await wait(400);
          const added = messagesRef.current.slice(before).filter((x) => x.role === 'assistant' && x.content);
          const out = added.map((x) => x.content).join('\n\n').trim();
          // 0.89.2: reiner Text + ehrlicher Hinweis, falls die KI eine Aktion erfindet
          window.jarvis.phoneReply(m.id, out ? phoneHonesty(phonePlain(out)) : 'Erledigt – das Ergebnis siehst du am Laptop.');
        } catch (e) {
          window.jarvis.phoneReply(m.id, 'Am Laptop ist ein Fehler aufgetreten.');
        } finally {
          phoneQuietRef.current = false;
        }
      }),
    []
  );
  // 0.73: Wieder Internet → gemerkte Fragen (Wetter, Mails, Nachrichten) nacheinander neu stellen, vorher kurz ansagen
  useEffect(
    () =>
      window.jarvis.onQueueDue(async (items) => {
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        for (let i = 0; i < 240 && (activeReq.current || sendingRef.current || phoneQuietRef.current); i++) await wait(500);
        if (activeReq.current || sendingRef.current) return; // noch beschäftigt – kommt beim nächsten Mal wieder
        const msg = replayAnnouncement(items);
        setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
        const s = settingsRef.current;
        if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
        await wait(3500);
        const done: string[] = [];
        for (const it of items) {
          for (let i = 0; i < 240 && (activeReq.current || sendingRef.current); i++) await wait(500);
          window.jarvis.uiLog(`Warteschlange: hole ${it.kind}-Frage nach`);
          await sendRef.current(it.text);
          for (let i = 0; i < 240 && (activeReq.current || sendingRef.current); i++) await wait(500);
          done.push(it.id);
        }
        await window.jarvis.queueDone(done);
      }),
    [speaker]
  );
  // 0.78: Wenn-Dann-Regeln ausführen – jede Aktion läuft wie ein getippter Satz (gleiche Sicherheitsprüfungen)
  const runRule = useCallback(
    async (r: Rule) => {
      const wait = (ms: number) => new Promise((res) => setTimeout(res, ms));
      for (let i = 0; i < 240 && (activeReq.current || sendingRef.current || phoneQuietRef.current); i++) await wait(500);
      if (activeReq.current || sendingRef.current) return;
      window.jarvis.uiLog(`Regel ausgeführt: ${r.trigger.kind} - ${r.action.kind}`);
      if (r.action.kind === 'say') {
        const msg = `⏰ ${r.action.text}`;
        setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
        const s = settingsRef.current;
        if (s.autoSpeak) speaker.speak(r.action.text, voiceOpts(s));
        return;
      }
      await sendRef.current(r.action.kind === 'briefing' ? (r.action.which === 'morgen' ? MORNING_PROMPT : EVENING_PROMPT) : r.action.text);
    },
    [speaker]
  );
  const runRuleRef = useRef(runRule);
  runRuleRef.current = runRule;
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      const rules = await window.jarvis.rulesList().catch(() => [] as Rule[]);
      const now = new Date();
      for (const r of dueTimeRules(rules, now)) {
        if (stop) return;
        await window.jarvis.rulesRan(r.id, dayKey(now)); // zuerst merken – nie doppelt
        await runRuleRef.current(r);
      }
    };
    const iv = setInterval(() => void tick(), 30_000);
    // Beim Start: Start-Regeln nach kurzer Pause (Fenster und Stimme sind dann bereit)
    const startT = setTimeout(async () => {
      for (const r of rulesFor(await window.jarvis.rulesList().catch(() => [] as Rule[]), 'start')) if (!stop) await runRuleRef.current(r);
      void tick();
    }, 9000);
    let lastOnline = 0;
    const onOnline = async () => {
      if (Date.now() - lastOnline < 120_000) return; // WLAN-Flackern: höchstens alle 2 Minuten
      lastOnline = Date.now();
      await new Promise((res) => setTimeout(res, 5000));
      for (const r of rulesFor(await window.jarvis.rulesList().catch(() => [] as Rule[]), 'online')) if (!stop) await runRuleRef.current(r);
    };
    window.addEventListener('online', onOnline);
    return () => {
      stop = true;
      clearInterval(iv);
      clearTimeout(startT);
      window.removeEventListener('online', onOnline);
    };
  }, []);
  const flushPendingRef = useRef<() => void>(() => undefined);
  const finishDictationRef = useRef<(sendIt: boolean) => void>(() => undefined);
  finishDictationRef.current = (sendIt) => {
    const t = draftRef.current?.text.trim() ?? '';
    setDraft(null);
    window.jarvis.uiLog(`Diktat ${sendIt ? 'abgeschickt' : 'verworfen'} (${t.split(/\s+/).filter(Boolean).length} Wörter)`);
    if (sendIt && t) {
      sendingRef.current = true;
      firstTurnRef.current = false;
      void sendRef.current(t, { voice: convRef.current });
      return;
    }
    const s = settingsRef.current;
    if (!sendIt && s.autoSpeak) speaker.speak('Verworfen.', voiceOpts(s));
    setState((st) => (st === 'transcribing' || st === 'listening' ? 'idle' : st));
  };
  /** Behaltenen Text (unsicher verstanden) oder wartenden Satz per Knopf absenden */
  const sendDraft = () => {
    const d = draftRef.current;
    if (!d || !d.text.trim()) return;
    if (d.mode === 'dictation') return finishDictationRef.current(true);
    if (d.mode === 'pending') return flushPendingRef.current();
    setDraft(null);
    void send(d.text.trim(), { voice: convRef.current });
  };

  // ---------- Mikrofon ----------
  /** 0.85: nur für automatische Tests – eine Aufnahme so verarbeiten, als käme sie vom Mikrofon */
  const testWavRef = useRef<ArrayBuffer | null>(null);
  const testHeardRef = useRef<SttResult | null>(null);
  const stopRecording = useCallback(async () => {
    if (!recorder.active && !testWavRef.current) return;
    setState('transcribing');
    lastRecStop = performance.now();
    const testWav = testWavRef.current;
    testWavRef.current = null;
    const wav = testWav ?? (await recorder.stop());
    if (!wav && fromBargeIn.current) {
      // Dazwischenreden ohne verwertbare Stimme → einfach normal weitersprechen
      fromBargeIn.current = false;
      speaker.hold(false);
      setState(speaker.speaking ? 'speaking' : 'idle');
      return;
    }
    if (!wav) {
      const li = recorder.lastInfo;
      if (li) window.jarvis.sttLog({ device: li.device, durationMs: li.durationMs, prerollMs: li.prerollMs, rms: li.rms, peak: li.peak, engine: '-', text: '', result: `keine Stimme erkannt (Stimme ${li.voicedMs} ms)` });
      setState('idle');
      if (!convRef.current) setNotice('Ich habe nichts gehört. Bitte noch einmal versuchen.');
      return;
    }
    // 0.85: Test-Erkennung (nur automatische Tests) oder echte Erkennung; bei offener Rückfrage kurze Antworten erwarten
    const fake = testHeardRef.current;
    testHeardRef.current = null;
    const r: { ok: boolean; value?: SttResult; error?: string } = fake
      ? { ok: true, value: fake }
      : await window.jarvis.transcribe(wav, settingsRef.current.speechLang, { conversation: convRef.current, lastLang: spokenLang.current || undefined, autoLang: !!interpRef.current, answer: !!choiceRef.current });
    // 0.37: Protokoll pro Äußerung – Gerät, Dauer, Pegel, Erkennung, Text, Ergebnis (kein Ton)
    const logU = (result: string) => {
      const li = recorder.lastInfo;
      window.jarvis.sttLog({
        device: li?.device ?? '',
        durationMs: li?.durationMs ?? 0,
        prerollMs: li?.prerollMs ?? 0,
        rms: li?.rms ?? 0,
        peak: li?.peak ?? 0,
        engine: r.ok && r.value ? (r.value.engine ?? '?') : '-',
        text: r.ok && r.value ? r.value.text : '',
        result
      });
    };
    // Zuhören-Reparatur: kam die Aufnahme aus einem „Dazwischenreden“, spricht Jarvis gerade leiser weiter (gehalten)
    const heldForBargeIn = fromBargeIn.current;
    const releaseHold = () => {
      fromBargeIn.current = false;
      speaker.hold(false);
      setState(speaker.speaking ? 'speaking' : 'idle');
    };
    if (!r.ok || !r.value) {
      logU('Fehler: ' + (r.error ?? 'unbekannt'));
      if (heldForBargeIn) return releaseHold();
      setState('error');
      setNotice(r.error ?? 'Spracherkennung fehlgeschlagen.');
      setTimeout(() => setState((s) => (s === 'error' ? 'idle' : s)), 3500);
      return;
    }
    // Stufe 1: Geräusche, Musik, Hintergrundgespräche und Unverständliches NICHT an die KI schicken
    const heard = r.value;
    // 0.37: Mischung aus Befehl und Hintergrund (Fernseher, andere Personen) → nur den Befehls-Satz nehmen
    const text = pickCommandSentence(heard.text.trim(), settingsRef.current);
    if (text !== heard.text.trim()) window.jarvis.uiLog('Spracherkennung: Befehl aus Hintergrund-Gemisch herausgefiltert');
    const d = decideHeard(heard.verdict, convRef.current, noiseStrikes.current);
    noiseStrikes.current = d.strikes;
    if (d.action !== 'send') logU(`verworfen: ${heard.verdict} (${d.action})${heldForBargeIn ? ', beim Dazwischenreden' : ''}`);
    if (heldForBargeIn && d.action !== 'send') {
      // Geräusch/Fernseher/Unverständliches während Jarvis spricht → NICHT abbrechen, normal weitersprechen
      window.jarvis.uiLog(`Gespräch: Dazwischenreden war ${heard.verdict} - Jarvis spricht weiter`);
      noiseStrikes.current = 0;
      return releaseHold();
    }
    // 0.95: Knopf-Modus (Diktieren) – alles Gehörte geht in die Prüf-Karte, nie still verwerfen
    if (micModeRef.current === 'button' && !convRef.current) {
      const dd = decideDictation('button', text, heard.verdict, true, !!heard.doubt);
      if (dd.showReview) {
        logU(dd.unsure ? 'Diktieren: nicht sicher verstanden – Prüf-Karte' : 'Diktieren: Prüf-Karte');
        setReview({ text, autoSendMs: 0 });
        if (dd.feedback) setNotice(dd.feedback);
        setState('idle');
        return;
      }
      logU('Diktieren: nichts verstanden');
      setNotice(dd.feedback);
      setState('idle');
      return;
    }
    if (d.action !== 'send') {
      if (heard.verdict !== 'leer') window.jarvis.uiLog(`Gespräch: ${heard.verdict} - ${d.action}`);
      setState('idle'); // im Gespräch: weiter zuhören
      // 0.54: im Diktat nie nachfragen oder beenden; bei wartendem Satz statt Beenden absenden
      if (draftRef.current?.mode === 'dictation' || interpRef.current) return;
      if (draftRef.current?.mode === 'pending') {
        if (d.action === 'end') flushPendingRef.current();
        return;
      }
      if (d.action === 'end') endConversationRef.current(endNoiseText(spokenLang.current), 'nur Hintergrundgeräusche');
      else if (d.action === 'ask-again') {
        const s = settingsRef.current;
        const ask = askAgainText(heard.lang || spokenLang.current);
        if (s.autoSpeak) speaker.speak(ask, voiceOpts(s));
        else setNotice(ask);
        // 0.54: nichts geht verloren – das Gehörte bleibt sichtbar, zum Ändern und Absenden
        if (countRealWords(text) >= 2) setDraft({ mode: 'kept', text });
      } else if (d.action === 'check') {
        setDraft({ mode: 'kept', text });
        setInput(text);
        setNotice('Ich bin nicht sicher, ob ich dich richtig verstanden habe. Bitte prüfe den Text und drück Enter.');
      } else if (!convRef.current) setNotice('Ich konnte nichts verstehen. Bitte deutlicher oder näher am Mikrofon sprechen.');
      return;
    }
    // 0.93: Prüf-Karte offen → „Senden“ / „Neu sprechen“ / „Abbrechen“ oder Korrektur-Satz
    if (reviewRef.current) {
      const rv = parseReviewVoice(text);
      if (rv === 'send') {
        const t = reviewRef.current.text;
        if (reviewTimer.current) clearTimeout(reviewTimer.current);
        setReview(null);
        logU('Prüf-Karte: per Stimme gesendet');
        sendingRef.current = true;
        firstTurnRef.current = false;
        send(t, { voice: true });
        return;
      }
      if (rv === 'again') {
        if (reviewTimer.current) clearTimeout(reviewTimer.current);
        setReview(null);
        logU('Prüf-Karte: neu sprechen');
        setState('idle');
        if (!convRef.current) void toggleMicRef.current();
        return;
      }
      if (rv === 'cancel') {
        if (reviewTimer.current) clearTimeout(reviewTimer.current);
        setReview(null);
        logU('Prüf-Karte: abgebrochen');
        setState('idle');
        if (!convRef.current) setNotice('Verworfen. Nichts wurde gesendet.');
        return;
      }
      // Korrektur: der neue Satz ersetzt den geprüften Text
      if (reviewTimer.current) clearTimeout(reviewTimer.current);
      setReview({ text, autoSendMs: convRef.current ? 3000 : 0 });
      if (convRef.current) {
        reviewTimer.current = setTimeout(() => {
          const r = reviewRef.current;
          if (r) {
            setReview(null);
            sendingRef.current = true;
            firstTurnRef.current = false;
            sendRef.current(r.text, { voice: true });
          }
        }, 3000);
      }
      logU('Prüf-Karte: Text korrigiert');
      setState('idle');
      return;
    }
    // 0.57: Dolmetscher – jeden Satz (ohne „Jarvis“) übersetzen und vorlesen; eigene Übersetzung (Echo) ignorieren
    if (interpRef.current) {
      const ic = parseInterpreterCommand(text);
      // nur ausdrücklich beenden – „Danke“ gehört im Gespräch mit dem Gegenüber dazu
      if (ic?.kind === 'stop' || /^stopp?[.!]?$/i.test(text.trim())) {
        logU('Dolmetscher: beendet');
        stopInterpRef.current();
        return;
      }
      if (interpLastSaid.current && echoOverlap(text, interpLastSaid.current) >= 0.5) {
        logU('Dolmetscher: eigenes Echo ignoriert');
        setState('idle');
        return;
      }
      logU('Dolmetscher: übersetze');
      await translateRef.current(text);
      return;
    }
    // 0.54: Diktat – alles Gesagte sammeln, nichts senden, bis „schick ab“ (oder Knopf)
    if (draftRef.current?.mode === 'dictation') {
      const cmd = parseDictationCommand(text, true);
      if (cmd === 'send' || cmd === 'cancel') {
        logU(`Diktat: ${cmd}`);
        finishDictationRef.current(cmd === 'send');
        return;
      }
      if (cmd === 'undo') {
        logU('Diktat: letzter Satz gelöscht');
        setDraft({ mode: 'dictation', text: dropLastSentence(draftRef.current.text) });
        setState('idle');
        return;
      }
      if (cmd === 'start' || echoOverlap(text, DICT_HINT) >= 0.5) {
        logU('Diktat: Hinweis/Echo ignoriert');
        setState('idle');
        return;
      }
      if (isConversationEnd(text) && countRealWords(text) <= 2) {
        logU('Diktat: pausiert');
        endConversationRef.current(undefined, 'Diktat pausiert');
        return;
      }
      logU('Diktat: angehängt');
      setDraft({ mode: 'dictation', text: joinFragments([draftRef.current.text, text]) });
      setState('idle');
      return;
    }
    let echo = 0;
    let lastAnswer = '';
    if (convRef.current) {
      const last = [...messagesRef.current].reverse().find((m) => m.role === 'assistant' && !m.error && m.content);
      lastAnswer = learnOpen && learnLastSaid ? learnLastSaid : (last?.content ?? '');
      echo = last ? echoOverlap(text, last.content) : 0;
      window.jarvis.uiLog(`Gespräch: gehört ${text.split(/\s+/).length} Wörter${echo >= 0.6 ? ' - ECHO-Verdacht' : ''} (${Math.round(echo * 100)} Prozent wie letzte Antwort)`);
    }
    // Zuhören-Reparatur: Dazwischenreden nur dann als echte Unterbrechung werten, wenn ein verständlicher Satz (≥ 2 Wörter)
    // kam, der nicht Jarvis' eigenes Echo ist. Sonst: weitersprechen. „Stopp“ & Co. beenden immer (siehe unten).
    if (heldForBargeIn && !isConversationEnd(text) && (countRealWords(text) < 2 || echo >= 0.6)) {
      window.jarvis.uiLog('Gespräch: Dazwischenreden war Echo oder nur ein Wort - Jarvis spricht weiter');
      logU('verworfen: Echo oder ein Wort beim Dazwischenreden');
      return releaseHold();
    }
    // 0.54: Satzstücke zusammenkleben – ein Gedanke darf Denkpausen haben. Eine Kette gilt als angesprochen, sobald ein
    // Stück angesprochen war (z. B. „Jarvis“ am Anfang). Früher fielen Folgestücke ohne Namen weg („nicht angesprochen“).
    const li2 = recorder.lastInfo;
    const now2 = performance.now();
    let addressedNow = true;
    let why = '';
    if (convRef.current && !isConversationEnd(text)) {
      const a = isAddressed(text, {
        firstAfterWake: firstTurnRef.current && !heldForBargeIn && !wokeByClapRef.current,
        lastAnswer,
        // 0.85: „eins“, „zwei“, „ja“, „nein“ als Antwort auf eine Rückfrage gelten als angesprochen
        isCommand:
          isKnownCommand(text, settingsRef.current) ||
          (learnOpen && learnDictation) ||
          (!!choiceRef.current && parseChoice(text, choiceRef.current.options.length) !== null) ||
          // 0.87: Antworten im Projekt-Interview brauchen kein „Jarvis“
          !!interviewRef.current,
        strict: settingsRef.current.hearStrict
      });
      addressedNow = a.addressed;
      why = a.reason;
    }
    const pendingBefore = draftRef.current?.mode === 'pending';
    let said = text;
    if (convRef.current && why !== 'echo') {
      const step = chainStep(chainRef.current, { text, firstVoiceAt: li2?.firstVoiceAt || now2, lastVoiceAt: li2?.lastVoiceAt || now2, addressed: addressedNow }, pendingBefore);
      chainRef.current = step.chain;
      if (step.continued && step.chain.addressed) {
        if (!addressedNow) window.jarvis.uiLog('Gespräch: Satzstück gehört zum selben Gedanken - angenommen');
        addressedNow = true;
        said = joinFragments(step.chain.texts);
      }
    }
    if (!addressedNow) {
      const a = { reason: why };
        window.jarvis.uiLog(`Gespräch: nicht angesprochen (${a.reason})`);
        logU(`nicht angesprochen (${a.reason})`);
        if (heldForBargeIn) return releaseHold();
        // 0.95: nie mehr kommentarlos – sichtbare Rückmeldung mit Weg zum Diktieren
        setNotice(decideDictation('handsfree', text, heard.verdict, false, !!heard.doubt).feedback);
        setState('idle'); // weiter zuhören, bis die Wartezeit abläuft
        return;
    }
    logU('angenommen');
    if (heldForBargeIn) {
      // echte Unterbrechung durch den Benutzer → jetzt still sein und auf ihn eingehen
      window.jarvis.uiLog('Gespräch: Benutzer unterbricht - Jarvis verstummt');
      sentenceStream.current = null;
      mutedReq.current = activeReq.current;
      speaker.stop();
      if (activeReq.current) window.jarvis.abortChat(activeReq.current);
      activeReq.current = null;
      // 0.54: Hat der Benutzer nur kurz Luft geholt und redet weiter, gehört das zum gerade gesendeten Satz
      const prev = lastVoiceSentRef.current;
      if (prev && (li2?.firstVoiceAt || now2) - prev.voiceEnd < BARGE_CONTINUE_MS && !isKnownCommand(prev.text, settingsRef.current) && !isKnownCommand(said, settingsRef.current) && !isConversationEnd(said)) {
        said = joinFragments([prev.text, said]);
        window.jarvis.uiLog('Gespräch: Benutzer hat weitergesprochen - Rest an den Satz angehängt');
      }
    }
    spokenLang.current = heard.lang;
    if (convRef.current && isConversationEnd(said)) {
      void window.jarvis.skillsCancel(); // F1a: „Stopp“ bricht auch laufende Aktionen ab
      // Ansprache-Prüfung: „Danke“ allein (kann auch aus dem Fernseher kommen) beendet still – nur mit Namen antwortet Jarvis
      endConversationRef.current(/jarvis|джарвис/i.test(said) ? 'Gern geschehen.' : undefined, 'Abschiedswort');
      return;
    }
    // Nach einem Dazwischenreden nur ein einzelnes Wort gehört → fast immer Jarvis' eigenes Echo oder ein Geräusch: nicht senden, weiter zuhören
    const wasBargeIn = fromBargeIn.current;
    fromBargeIn.current = false;
    if (convRef.current && wasBargeIn && !heldForBargeIn && countRealWords(said) < 2) {
      window.jarvis.uiLog('Gespräch: nach Dazwischenreden nur ein Wort gehört - verworfen, höre weiter zu');
      setState('idle');
      return;
    }
    if (showMicSetupRef.current) {
      window.jarvis.uiLog('Gespräch: Mikrofon-Einrichtung läuft - Satz nicht als Befehl ausgeführt');
      setState('idle');
      return;
    }
    // 0.54: klingt der Satz unfertig („… und“, „zum Beispiel“, nur „Jarvis“), auf die Fortsetzung warten statt dazwischenzureden
    if (convRef.current && looksUnfinished(said) && !isConversationEnd(said)) {
      logU('wartet auf Fortsetzung');
      window.jarvis.uiLog('Gespräch: Satz klingt unfertig - warte auf Fortsetzung');
      setDraft({ mode: 'pending', text: said });
      setState('idle');
      return;
    }
    // 0.85 q2: Antwort auf eine Rückfrage („eins“, „zwei“, „ja“, „nein“)
    let chosen = false;
    const ch = choiceRef.current;
    if (ch) {
      const pick = parseChoice(said, ch.options.length);
      setChoice(null);
      if (pick === 'cancel') {
        window.jarvis.uiLog('Rückfrage: abgebrochen');
        const s = settingsRef.current;
        if (s.autoSpeak) speaker.speak('Gut, ich mache nichts.', voiceOpts(s));
        setState('idle');
        return;
      }
      if (pick !== null) {
        said = ch.options[pick];
        chosen = true;
        window.jarvis.uiLog(`Rückfrage: Möglichkeit ${pick + 1} gewählt`);
      }
    }
    // 0.85 q2: Befehl unsicher verstanden → zweite Erkennung vergleichen, sonst nachfragen (statt etwas Falsches zu tun)
    if (!chosen && heard.doubt && isKnownCommand(said, settingsRef.current) && !isVoiceConfirm(said) && !isVoiceCancel(said)) {
      let second: string | null = null;
      if (heard.secondId) {
        setNotice('Ich höre zur Sicherheit noch einmal hin …');
        const r2 = await window.jarvis.speechSecond(heard.secondId).catch(() => null);
        setNotice(null);
        second = r2 && r2.ok && r2.value ? r2.value.text : null;
      }
      const step = doubtStep(said, second);
      if (step.kind === 'ask') {
        setChoice({ options: step.options });
        window.jarvis.uiLog(`Rückfrage: ${step.options.length === 2 ? 'zwei Erkennungen weichen ab' : 'Befehl unsicher verstanden'}`);
        const s = settingsRef.current;
        if (s.autoSpeak) speaker.speak(step.question, voiceOpts(s));
        else setNotice(step.question);
        setState('idle');
        return;
      }
      said = step.text;
      window.jarvis.uiLog('Rückfrage nicht nötig: zweite Erkennung bestätigt den Befehl');
    }
    setDraft(null);
    chainRef.current = { texts: [], addressed: true, lastVoiceAt: li2?.lastVoiceAt || now2 };
    lastVoiceSentRef.current = { text: said, voiceEnd: li2?.lastVoiceAt || now2 };
    // 0.93: Gehörtes vor dem Senden zeigen – unsicher Gehörtes wird nie automatisch gesendet
    // 0.95: Im Notfall wird die Prüf-Karte übersprungen (Tempo) – Antworten gehen direkt durch
    const plan = skipReviewInEmergency(emergencyRef.current)
      ? { show: false, autoSendMs: 0 }
      : reviewPlan({ confirmTranscript: settingsRef.current.confirmTranscript, conversation: convRef.current, doubt: !!heard.doubt, isCommand: isKnownCommand(said, settingsRef.current) });
    if (plan.show) {
      if (heard.doubt) setNotice('Nicht sicher verstanden. Bitte prüfe den Text oder sprich noch einmal.');
      setReview({ text: said, autoSendMs: plan.autoSendMs });
      logU(heard.doubt ? 'Prüf-Karte: unsicher, wartet auf Entscheidung' : 'Prüf-Karte: zeigt Gehörtes');
      setState('idle');
      if (plan.autoSendMs > 0) {
        reviewTimer.current = setTimeout(() => {
          const r = reviewRef.current;
          if (r) {
            setReview(null);
            sendingRef.current = true;
            firstTurnRef.current = false;
            sendRef.current(r.text, { voice: true });
          }
        }, plan.autoSendMs);
      }
      return;
    }
    sendingRef.current = true;
    firstTurnRef.current = false; // ab jetzt sind es Folgesätze (Ansprache-Prüfung)
    send(said, { voice: true });
  }, [recorder, send, speaker]);
  stopRecordingRef.current = stopRecording;

  const toggleMic = useCallback(async () => {
    micModeRef.current = 'button'; // 0.95: Knopf = Diktieren (keine Ansprache-Prüfung)
    if (recorder.active) return stopRecording();
    interrupt(); // Sprechen unterbrechen, wenn der Benutzer redet
    try {
      await recorder.start({ maxMs: 30_000, silenceMs: endSilence(settingsRef.current.morePause).button });
      setState('listening');
      if (recorder.muted) {
        recorder.cancel();
        setState('idle');
        setMicMuted(true);
        return;
      }
      setNotice(null);
    } catch (e) {
      setState('error');
      setNotice('Kein Zugriff auf das Mikrofon. Bitte in Windows → Datenschutz → Mikrofon den Zugriff für Desktop-Apps erlauben.');
    }
  }, [recorder, stopRecording, interrupt]);
  const toggleMicRef = useRef(toggleMic);
  toggleMicRef.current = toggleMic;
  // 0.38: Strg+Alt+M (global) = Mikrofon an/aus – sprechen ohne Weckwort
  useEffect(() => window.jarvis.onMicToggle(() => (showMicSetupRef.current ? window.jarvis.uiLog('Sprech-Taste während der Mikrofon-Einrichtung ignoriert') : void toggleMicRef.current())), []);

  // ---------- Gesprächsmodus: zuhören → antworten → wieder zuhören ----------
  // Piper-Stimme als Bezug: so weiß der Wächter, wie laut Jarvis' eigenes Echo im Mikrofon ist (Windows-Stimme: altes Verfahren)
  const bargeIn = useMemo(
    () => new BargeInMonitor(() => (settingsRef.current.ttsEngine === 'piper' ? audioMeters.voice.rmsNow() : undefined)),
    []
  );
  const fromBargeIn = useRef(false);
  /** Ansprache-Prüfung: true = nächster gehörter Satz ist der erste nach „Hey Jarvis“ */
  const firstTurnRef = useRef(true);
  const listenTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const endConversationRef = useRef<(farewell?: string, why?: string) => void>(() => undefined);
  endConversationRef.current = (farewell?: string, why = 'Esc oder Knopf') => {
    if (!convRef.current) return;
    window.jarvis.uiLog(`Gespräch beendet (${why})`);
    convRef.current = false;
    // 0.54: nichts geht verloren – ein wartender Satz bleibt zum Absenden stehen
    if (draftRef.current?.mode === 'pending') setDraft({ mode: 'kept', text: draftRef.current.text });
    chainRef.current = null;
    setConv(false);
    bargeIn.stop();
    fromBargeIn.current = false;
    speaker.hold(false);
    if (listenTimer.current) clearTimeout(listenTimer.current);
    if (recorder.active) recorder.cancel();
    recorder.release(); // 0.37: Mikrofon nach dem Gespräch ganz schließen
    setState('idle');
    const s = settingsRef.current;
    if (farewell && s.autoSpeak) speaker.speak(farewell, voiceOpts(s));
  };
  /**
   * Im Gespräch zuhören (ohne Knopf). 1,2 s Pause = fertig.
   * Zuhören-Reparatur: Nach einer Antwort wartet Jarvis nur die eingestellte Zeit (Standard 6 s, Einstellung
   * „Wartezeit nach einer Antwort“) auf den nächsten Satz – danach Ruhe bis „Hey Jarvis“. So kann ein Fernseher
   * nicht endlos mitgehört werden. Gleich nach „Hey Jarvis“ gibt es mindestens 8 s Zeit zum Anfangen.
   */
  const listenRef = useRef<(preroll?: { chunks: Float32Array[]; rate: number }, opts?: { bargeIn?: boolean; first?: boolean }) => Promise<void>>(async () => undefined);
  listenRef.current = async (preroll, opts) => {
    if (!convRef.current || recorder.active) return;
    if (!opts?.bargeIn && (activeReq.current || sendingRef.current)) return;
    const dict = draftRef.current?.mode === 'dictation' || !!interpRef.current;
    const pend = draftRef.current?.mode === 'pending';
    // 0.54: im Diktat bis zu 2 Minuten Denkpause; wartet ein unfertiger Satz, nach kurzer Zeit absenden
    const waitMs = dict ? 120_000 : pend ? PENDING_WAIT_MS : Math.max(followUpMs(settingsRef.current.followUpSeconds), opts?.first ? 8000 : 0);
    // 0.37: Satzanfang aus dem Dauer-Mikrofon übernehmen – nach „Hey Jarvis“ ab 2 s vor dem Erkennen (der ganze Satz),
    // im Gespräch erst ab Ende von Jarvis' eigener Stimme (kein Echo) und nur, wenn dort wirklich Stimme war
    if (!preroll && clap.current?.running) {
      const since = opts?.first ? lastWakeAt - 2000 : Math.max(lastSpeakEnd + 250, lastRecStop + 50);
      // 0.54: alles seit der letzten eigenen Aufnahme (höchstens 7 s) – vorher nur 2,5 s, dadurch fehlten Satzanfänge
      const pr = clap.current.recent(since, opts?.first ? 4000 : 7000);
      if (pr && (opts?.first || pr.peak > 0.06)) preroll = { chunks: pr.chunks, rate: pr.rate };
    }
    try {
      // 0.54: höchstens 45 s am Stück (Diktat 60 s; vorher 12 s – lange Gedanken wurden abgeschnitten)
      micModeRef.current = 'handsfree';
      await recorder.start({
        keepAlive: true,
        maxMs: dict ? 60_000 : 45_000,
        silenceMs: endSilence(dict || settingsRef.current.morePause).conversation,
        noSpeechMs: waitMs,
        onNoSpeech: pend ? () => flushPendingRef.current() : () => endConversationRef.current(undefined, dict ? 'Diktat: 2 Minuten Stille' : `${Math.round(waitMs / 1000)} s keine Antwort`),
        preroll
      });
      if (recorder.muted) {
        recorder.cancel();
        setMicMuted(true);
        endConversationRef.current();
        return;
      }
      setState('listening');
    } catch {
      endConversationRef.current();
      setNotice('Kein Zugriff auf das Mikrofon. Bitte in Windows → Datenschutz → Mikrofon den Zugriff für Desktop-Apps erlauben.');
    }
  };
  const DICT_HINT = 'Ich höre zu. Sprich in Ruhe. Wenn du fertig bist, sag: schick ab.';
  // ---------- 0.57: Dolmetscher ----------
  /** Übersetzung mit einer Stimme der Zielsprache vorlesen (Gemini-Stimme spricht alle Sprachen, sonst Piper/Windows der Sprache) */
  const speakInterp = (text: string, to: string) => {
    const s = settingsRef.current;
    const L = INTERP_LANGS[to];
    interpLastSaid.current = text;
    const prefs = { perLang: s.voicePerLang, defaultVoice: s.voiceDefault, fallback: s.voiceFallback, backup: s.voiceBackup };
    const chosen = s.voicePerLang.de ?? s.voiceDefault;
    const gem = chosen?.startsWith('gemini:') ? voiceCatalog.find((v) => v.id === chosen) : undefined;
    const pick = () => (L?.voice ? voiceCandidates(L.voice, prefs, voiceCatalog) : gem ? [gem] : []);
    speaker.speak(text, { ...voiceOpts(s), lang: L?.tts ?? to, maxSentences: 0, rawSpeech: to !== 'de', pick });
  };
  const translateRef = useRef<(text: string) => Promise<void>>(async () => undefined);
  translateRef.current = async (text) => {
    const cur = interpRef.current;
    if (!cur) return;
    setInterp({ ...cur, busy: true });
    setState('thinking');
    const r = await window.jarvis.interpTranslate(text, cur.a, cur.b).catch((e) => ({ ok: false as const, error: String(e) }));
    const now = interpRef.current;
    if (!now) return;
    if (!r.ok || !('value' in r) || !r.value) {
      setInterp({ ...now, busy: false });
      setState('idle');
      setNotice(('error' in r && r.error) || 'Übersetzung fehlgeschlagen.');
      return;
    }
    const to = r.value.target;
    const from = to === now.a ? now.b : now.a;
    setInterp({ ...now, busy: false, items: [...now.items, { id: uid(), from, src: text, to, dst: r.value.text }].slice(-30) });
    setState('idle');
    speakInterp(r.value.text, to);
  };
  const startInterpRef = useRef<(a: string, b: string) => void>(() => undefined);
  const stopInterpRef = useRef<() => void>(() => undefined);
  startInterpRef.current = (a, b) => {
    window.jarvis.uiLog(`Dolmetscher gestartet: ${a}-${b}`);
    setDraft(null);
    setInterp({ a, b, items: [], busy: false });
    const s = settingsRef.current;
    const intro = interpIntro(a, b);
    interpLastSaid.current = intro;
    if (s.autoSpeak) speaker.speak(intro, voiceOpts(s));
    if (!convRef.current) startConversationRef.current();
  };
  stopInterpRef.current = () => {
    if (!interpRef.current) return;
    window.jarvis.uiLog(`Dolmetscher beendet (${interpRef.current.items.length} Sätze)`);
    setInterp(null);
    interpLastSaid.current = '';
    speaker.stop();
    endConversationRef.current('Dolmetscher beendet.', 'Dolmetscher beendet');
  };
  startDictationRef.current = () => {
    window.jarvis.uiLog('Diktat gestartet');
    setDraft({ mode: 'dictation', text: draftRef.current?.mode === 'dictation' ? draftRef.current.text : '' });
    const s = settingsRef.current;
    if (s.autoSpeak) speaker.speak(DICT_HINT, voiceOpts(s));
    if (!convRef.current) startConversationRef.current();
  };
  flushPendingRef.current = () => {
    const d = draftRef.current;
    if (!d || d.mode !== 'pending') return;
    if (recorder.active) recorder.cancel();
    setDraft(null);
    const end = chainRef.current?.lastVoiceAt || performance.now();
    chainRef.current = { texts: [], addressed: true, lastVoiceAt: end };
    lastVoiceSentRef.current = { text: d.text, voiceEnd: end };
    window.jarvis.uiLog('Gespräch: keine Fortsetzung - Satz wird jetzt gesendet');
    sendingRef.current = true;
    firstTurnRef.current = false;
    void sendRef.current(d.text, { voice: true });
  };
  const startConversationRef = useRef<() => void>(() => undefined);
  const startConversation = useCallback(() => {
    window.jarvis.uiLog('Gespräch gestartet');
    convRef.current = true;
    firstTurnRef.current = true; // erster Satz nach „Hey Jarvis“ gilt immer als angesprochen
    noiseStrikes.current = 0;
    setConv(true);
    setNotice(null);
    void listenRef.current(undefined, { first: true });
  }, []);
  startConversationRef.current = startConversation;
  // 0.57: Fehler behoben – sprach Jarvis (Begrüßung/Hinweis), während die erste Aufnahme schon lief, stand der Zustand danach
  // schon auf „idle“ und niemand startete das Zuhören neu (Dolmetscher/Diktat blieben taub). Jetzt: nach jedem Sprechende prüfen.
  kickListenRef.current = () => {
    if (convRef.current && !speaker.speaking && !activeReq.current && !sendingRef.current && !recorder.active) void listenRef.current();
  };
  // Antwort fertig (nichts mehr in Arbeit, Jarvis schweigt) → wieder zuhören
  useEffect(() => {
    if (!conv) return;
    if (state === 'idle') {
      listenTimer.current = setTimeout(() => {
        if (convRef.current && !speaker.speaking && !activeReq.current && !sendingRef.current && !recorder.active) void listenRef.current();
      }, 450);
      return () => {
        if (listenTimer.current) clearTimeout(listenTimer.current);
      };
    }
  }, [conv, state, speaker, recorder]);
  // Während Jarvis spricht: nur auf Dazwischenreden achten (eigener Stream mit Echo-Unterdrückung)
  useEffect(() => {
    if (!conv || state !== 'speaking') {
      bargeIn.stop();
      return;
    }
    bargeIn
      .start((preroll) => {
        // Zuhören-Reparatur: Bei einem Geräusch NICHT mehr sofort abbrechen. Jarvis spricht leiser weiter und hört zu.
        // Erst wenn ein verständlicher Satz des Benutzers erkannt ist (oder „Stopp“), verstummt er (siehe stopRecording).
        window.jarvis.uiLog('Gespräch: mögliches Dazwischenreden - Jarvis wird leiser und hört zu');
        speaker.hold(true);
        fromBargeIn.current = true;
        setTimeout(() => void listenRef.current(preroll, { bargeIn: true }), 0);
      })
      .catch(() => undefined);
    return () => bargeIn.stop();
  }, [conv, state, bargeIn, speaker]);
  // Listen-/Bestätigungs-/Sofort-Antworten (ohne KI): Der Zustand „idle/speaking“ führt das Gespräch weiter.
  // Fehlerbehebung: Ohne Sprachausgabe blieb der Zustand auf „transcribing“ hängen → Jarvis hörte nicht weiter zu.
  // Jetzt: nicht sprechend → zurück auf „idle“ (das Weiter-Zuhören prüft selbst noch einmal, dass Jarvis schweigt).
  afterReplyRef.current = () => setState((s) => (s === 'transcribing' || s === 'listening' ? 'idle' : s));
  // Für automatische Tests (Gesprächsmodus ohne echtes „Hey Jarvis“)
  (window as unknown as { __jarvisTest?: object }).__jarvisTest = {
    startConversation,
    // V1-Test: Text mit den aktuellen Stimm-Einstellungen sprechen
    speak: (text: string) => speaker.speak(text, voiceOpts(settingsRef.current)),
    saveSettings, // V1-Test: Einstellungen wie über die Oberfläche ändern

    speaking: () => speaker.speaking,
    conversation: () => convRef.current,
    // 0.85: Test-Aufnahme (WAV, Base64) durch den normalen Sprach-Weg schicken
    hearWav: (b64: string) => {
      const bin = atob(b64);
      const buf = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      testWavRef.current = buf.buffer;
      return stopRecordingRef.current();
    },
    choice: () => choiceRef.current,
    // 0.85: Erkennungs-Ergebnis vorgeben (prüft Rückfrage & Co. ohne Zufall der Spracherkennung)
    hearText: (text: string, extra: Partial<SttResult> = {}) => {
      testHeardRef.current = { text, lang: 'de', confidence: 0.9, verdict: 'ok', engine: 'whisper', ...extra };
      testWavRef.current = new ArrayBuffer(44);
      return stopRecordingRef.current();
    },
    state: () => state,
    // Echo-Test: eigener Wächter (neu = mit Piper-Bezug, alt = ohne) auf dem echten Mikrofon
    makeBargeIn: (legacy: boolean) => new BargeInMonitor(legacy ? undefined : () => audioMeters.voice.rmsNow())
  };

  // ---------- Schritt a: Mini-Chatfenster (Zustand kommt vom Hauptprozess) ----------
  const [winMode, setWinMode] = useState<WindowModeState>({ mini: false, pinned: true, shortcut: 'Strg+Alt+J' });
  useEffect(() => {
    void window.jarvis.windowMode().then(setWinMode);
    return window.jarvis.onWindowMode(setWinMode);
  }, []);
  const mini = winMode.mini;
  // Ansicht 1: Jarvis-Desktop (nicht im Mini-Modus)
  const showDesktop = settings.viewMode === 'desktop' && !mini;
  const [deskWeather, setDeskWeather] = useState<WeatherReport | null>(null);
  useEffect(() => {
    if (!showDesktop) return;
    void window.jarvis
      .weather()
      .then((r) => setDeskWeather(r.ok && r.value ? r.value : null))
      .catch(() => undefined);
  }, [showDesktop, settings.weatherPlace]);
  // Teil 3e: wie lange die laufende Aufgabe schon dauert (Anzeige im Desktop)
  const [busySec, setBusySec] = useState(0);
  useEffect(() => {
    if (state !== 'thinking' && state !== 'transcribing') return setBusySec(0);
    const t0 = Date.now();
    const id = setInterval(() => setBusySec(Math.round((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(id);
  }, [state]);

  // ---------- Teil C: Handsteuerung (Zustand kommt vom Hauptprozess) ----------
  const [handOn, setHandOn] = useState(false);
  const [handArmed, setHandArmed] = useState(false);
  useEffect(() => {
    void window.jarvis.handState().then(setHandOn);
    void window.jarvis.handArmedGet().then(setHandArmed).catch(() => undefined);
    const offArmed = window.jarvis.onHandArmed((armed, reason) => {
      setHandArmed(armed);
      if (!armed && reason && reason !== 'Knopf/Sprache' && reason !== 'Handsteuerung aus')
        setNotice(`🎯 Steuerung gestoppt (${reason}). Starten: „Steuer-Modus an“ oder Knopf im Handfenster.`);
    });
    const offState = window.jarvis.onHandState((on, why) => {
      setHandOn(on);
      if (!on) setHandArmed(false);
      if (!on && why && why !== 'Knopf/Sprache') setNotice(`✋ Handsteuerung aus (${why}) – Kamera abgeschaltet.`);
    });
    return () => {
      offArmed();
      offState();
    };
  }, []);
  // Schritt b: Zoomen/Drehen mit zwei Händen → Globus/Kern
  useEffect(() => window.jarvis.onHandView((v) => viewBus.emit(v)), []);
  // 0.86: zweimal gegriffen → Ansicht wechseln (Kern ↔ Globus)
  useEffect(
    () =>
      viewBus.on((v) => {
        if (!v.cycle) return;
        const next = nextCoreView(settingsRef.current.coreView);
        window.jarvis.uiLog(`Kern-Geste: Ansicht ${CORE_VIEW_LABEL[next]}`);
        void saveSettings({ coreView: next });
      }),
    [saveSettings]
  );
  // ✋ 2 s = aktiv · ✊ = Pause → kurze Sprachrückmeldung (nur wenn Sprechen an ist und gerade kein Gespräch läuft)
  useEffect(
    () =>
      window.jarvis.onHandGesture((active) => {
        const s = settingsRef.current;
        if (!s.autoSpeak || convRef.current || speaker.speaking) return;
        speaker.speak(handVoiceText(active, s.speechLang), voiceOpts(s));
      }),
    [speaker]
  );

  // Windows hat das Mikrofon stummgeschaltet → klarer Hinweis (sonst hört Jarvis nur Stille)
  const [micMuted, setMicMuted] = useState(false);

  // ---------- Zweimal Klatschen → Jarvis erscheint ----------
  const clap = useRef<ClapListener | null>(null);
  const [clapOn, setClapOn] = useState(false);
  const wakeRef = useRef<(source?: 'wort' | 'klatschen') => void>(() => undefined);
  // 0.48: nach Klatschen (oder einem Geräusch, das so klingt) gilt der erste Satz NICHT automatisch als angesprochen
  // (gemessen 04.12.: Geräusch weckte Jarvis, dann beantwortete er „What's the noise?“ aus dem Raum)
  const wokeByClapRef = useRef(false);
  wakeRef.current = async (source = 'wort') => {
    if (convRef.current) return; // läuft schon ein Gespräch
    if (showMicSetupRef.current) return void window.jarvis.uiLog('„Hey Jarvis“ während der Mikrofon-Einrichtung ignoriert');
    lastWakeAt = performance.now();
    wokeByClapRef.current = source === 'klatschen';
    await window.jarvis.summon(source);
    playChime();
    if (morningRef.current()) return; // erstes Erscheinen am Morgen → gleich das Briefing
    const s = settingsRef.current;
    const geminiKey = keys.some((k) => k.provider === 'gemini' && k.configured);
    const offlineStt = (await window.jarvis.sttStatus().catch(() => null))?.available;
    if (offlineStt || (geminiKey && s.aiMode !== 'offline')) {
      // gleich zuhören – wie nach „Hey Siri“; im Gesprächsmodus danach immer weiter
      if (s.conversationMode) setTimeout(() => startConversation(), 350);
      else setTimeout(() => void toggleMicRef.current(), 350);
    } else {
      setNotice('Ich bin da. Tippe deine Frage – für die Spracheingabe fehlt die Offline-Spracherkennung (whisper.cpp) bzw. ein Gemini-Schlüssel mit Internet.');
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  };

  // „Hey Jarvis“: Erkennung im Hilfsprozess (offline) – hier nur Audio liefern und auf „erkannt“ reagieren
  const [wakeOn, setWakeOn] = useState(false);
  useEffect(() => window.jarvis.onWake(() => wakeRef.current('wort')), []);
  useEffect(() => {
    if (!loaded) return;
    let alive = true;
    const check = () =>
      window.jarvis.wakeStatus().then((st) => {
        if (!alive) return;
        const on = settings.wakeWord && st.running;
        setWakeOn(on);
        // (window.__jarvisTestFeed: nur für automatische Tests – dann liefert der Test das Audio statt des Mikrofons)
        if (clap.current)
          clap.current.onPcm16 = on
            ? (pcm) => {
                if (!(window as unknown as { __jarvisTestFeed?: boolean }).__jarvisTestFeed) window.jarvis.wakeAudio(pcm.buffer as ArrayBuffer);
              }
            : null;
      });
    const t = setTimeout(check, 1500); // Erkenner braucht ~1 s zum Starten
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [loaded, settings.wakeWord, settings.wakeSensitivity, clapOn]);

  useEffect(() => {
    if (!loaded) return;
    // Das Mikrofon läuft, wenn Klatschen ODER „Hey Jarvis“ eingeschaltet ist
    if (!settings.clapWake && !settings.wakeWord) {
      clap.current?.stop();
      clap.current = null;
      setClapOn(false);
      return;
    }
    if (!clap.current) {
      // Doppelklatschen nur auswerten, wenn es eingeschaltet ist
      const l = new ClapListener(() => {
        if (settingsRef.current.clapWake) wakeRef.current('klatschen');
      }, settings.clapSensitivity);
      clap.current = l;
      l.onMuteChange = setMicMuted;
      l.start().then(
        () => setClapOn(true),
        () => {
          clap.current = null;
          setClapOn(false);
          setNotice('Klatsch-Erkennung: kein Zugriff auf das Mikrofon. Bitte in Windows → Datenschutz → Mikrofon erlauben.');
        }
      );
    }
    clap.current.detector.setSensitivity(settings.clapSensitivity);
  }, [loaded, settings.clapWake, settings.wakeWord, settings.clapSensitivity]);

  // Während Jarvis zuhört, nachdenkt oder spricht, nicht auf Klatschen reagieren
  useEffect(() => {
    clap.current?.setPaused(state === 'listening' || state === 'transcribing' || state === 'speaking');
  }, [state]);
  useEffect(() => () => clap.current?.stop(), []);

  // Änderungen aus dem Infobereich-Menü übernehmen
  useEffect(() => window.jarvis.onSettingsChanged(setSettings), []);
  // Selbsttest nach Start/Aufwachen: Probleme als Hinweis zeigen
  useEffect(() => window.jarvis.onSelfTest((p) => setNotice(`⚠ Selbsttest: ${p.join(' · ')}`)), []);

  // 0.75: Drücken zum Sprechen – Knopf gedrückt halten = aufnehmen, loslassen = senden; kurzer Klick wie bisher
  const press = useRef(new PressTracker());
  const pressTimer = useRef<number | null>(null);
  const holdRec = useRef<{ starting: boolean; released: boolean; discard?: boolean } | null>(null);
  const finishHold = useCallback(
    (discard: boolean) => {
      holdRec.current = null;
      setNotice(null);
      if (!recorder.active) return;
      if (discard) {
        recorder.cancel();
        setState('idle');
        window.jarvis.uiLog('Drücken zum Sprechen: zu kurz gehalten - verworfen');
        return;
      }
      window.jarvis.uiLog('Drücken zum Sprechen: losgelassen - wird erkannt');
      void stopRecording();
    },
    [recorder, stopRecording]
  );
  const startHold = useCallback(async () => {
    if (recorder.active || showMicSetupRef.current) return;
    holdRec.current = { starting: true, released: false };
    interrupt();
    try {
      // Stille beendet beim Halten nicht – nur das Loslassen (oder die Höchstdauer)
      micModeRef.current = 'button';
      await recorder.start({ maxMs: HOLD_MAX_MS, silenceMs: HOLD_MAX_MS });
      if (recorder.muted) {
        recorder.cancel();
        holdRec.current = null;
        setState('idle');
        setMicMuted(true);
        return;
      }
      setState('listening');
      setNotice('🎙 Ich höre zu, solange du gedrückt hältst – loslassen zum Senden.');
      window.jarvis.uiLog('Drücken zum Sprechen: Aufnahme läuft');
      const h = holdRec.current;
      if (h) h.starting = false;
      if (h?.released) finishHold(!!h.discard);
    } catch {
      holdRec.current = null;
      setState('error');
      setNotice('Kein Zugriff auf das Mikrofon. Bitte in Windows → Datenschutz → Mikrofon den Zugriff für Desktop-Apps erlauben.');
    }
  }, [recorder, interrupt, finishHold]);
  const micDown = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.button !== 0) return;
      if (recorder.active) return; // läuft schon → das Loslassen zählt als Klick und beendet wie bisher
      press.current.down(performance.now());
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId); // Loslassen auch außerhalb des Knopfs mitbekommen
      } catch {
        /* unbekannter Zeiger – egal */
      }
      if (pressTimer.current) clearTimeout(pressTimer.current);
      pressTimer.current = window.setTimeout(() => {
        if (press.current.tick(performance.now()) === 'holdStart') void startHold();
      }, HOLD_MS);
    },
    [recorder, startHold]
  );
  const micUp = useCallback(() => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
    const wasDown = press.current.isDown;
    const ev = press.current.up(performance.now());
    if (!wasDown) {
      if (recorder.active && !holdRec.current) void toggleMic(); // Klick auf ■ während normaler Aufnahme
      return;
    }
    if (ev === 'click') return void toggleMic();
    const h = holdRec.current;
    if (h?.starting) {
      // Start läuft noch – direkt danach beenden (zu kurz → verwerfen)
      h.released = true;
      h.discard = ev === 'holdTooShort';
      return;
    }
    finishHold(ev === 'holdTooShort');
  }, [recorder, toggleMic, finishHold]);
  const micButton = {
    onPointerDown: micDown,
    onPointerUp: micUp,
    onPointerCancel: micUp,
    // Tastatur (Enter/Leertaste auf dem Knopf): wie bisher an/aus
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) void toggleMic();
    }
  };

  // Tastenkürzel: Esc = Stopp, Strg+M = Mikrofon
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (showSettings) return;
      if (e.key === 'Escape') {
        interrupt();
        endConversationRef.current();
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMic();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [interrupt, toggleMic, showSettings]);

  const level = useCallback(() => recorder.level, [recorder]);
  // Nur für den automatischen Test: einen Satz mit der eingestellten Stimme sprechen lassen
  useEffect(() => {
    (window as unknown as { __jarvisSay?: (t: string) => void }).__jarvisSay = (t: string) => speaker.speak(t, voiceOpts(settingsRef.current));
  }, [speaker]);
  const keyOk =
    keys.some((k) => k.provider === settings.provider && k.configured) ||
    (settings.provider === 'openai' && /localhost|127\.0\.0\.1/.test(settings.openaiBaseUrl));
  const busy = state === 'thinking' || state === 'transcribing';
  // 0.46.1: Nach 24 h Laufzeit Oberfläche in Ruhe neu laden (Absturz „oom“ nach ~3 Tagen am 03.12.) – nie bei Notfall/Gespräch/Karte
  const lastActivity = useRef(Date.now());
  useEffect(() => {
    lastActivity.current = Date.now();
  }, [messages.length, state]);
  const freshenRef = useRef<() => void>(() => undefined);
  freshenRef.current = () => {
    const critical = manualMode === 'alarm' || cpr.running || !!power || !!pendingPc || !!pendingPcExtra || !!pendingOffice || !!pendingUi || !!pendingUpdate || !!recAt || !!pendingDrive || showMicSetup || showCamera;
    if (!shouldFreshen({ uptimeMs: performance.now(), idleMs: Date.now() - lastActivity.current, conversation: convRef.current, speaking: speaker.speaking, busy, critical })) return;
    window.jarvis.uiLog('Auffrischung der Oberfläche nach 24 h in Ruhe (Speicher vorbeugen)');
    setTimeout(() => window.location.reload(), 800);
  };
  useEffect(() => {
    const id = setInterval(() => freshenRef.current(), 10 * 60_000);
    return () => clearInterval(id);
  }, []);
  const active = ai?.active ?? null;
  const activeLabel = active ? `${BRAIN_LABELS[active]} · ${brainModel(settings, active)}` : 'KEIN KI-GEHIRN VERFÜGBAR';
  // Schlüssel-Button nur, wenn der fehlende Schlüssel wirklich das Problem ist
  const needsKey = !keyOk && settings.aiMode !== 'offline' && (!active || active === 'ollama');

  async function clearHistory() {
    if (!confirm('Den gesamten Gesprächsverlauf wirklich löschen? Das kann nicht rückgängig gemacht werden.')) return;
    await window.jarvis.clearHistory();
    setMessages([]);
  }

  return (
    <div className={`app theme-${settings.theme} design-${settings.designStyle} state-${state}${mini ? ' mini' : ''}`}>
      {arcBoot && settings.theme === 'ironman' && !mini && (
        <div className="arc-boot" aria-hidden="true">
          <div className="arc-core">
            <i />
            <i />
            <i />
          </div>
          <div className="arc-text">J.A.R.V.I.S.</div>
          <div className="arc-sub">SYSTEME WERDEN GESTARTET …</div>
        </div>
      )}
      <div className="scanlines" />
      {pendingOffice && (
        <div className="pc-confirm" role="dialog" aria-label="Gliederung bestätigen" style={{ borderColor: 'var(--accent)' }}>
          <div className="pc-confirm-title" style={{ color: 'var(--accent)' }}>GLIEDERUNG PRÜFEN</div>
          <b>{pendingOffice.outline.title}</b>
          <ol style={{ margin: '8px 0 0', paddingLeft: 20, fontSize: 13, maxHeight: 220, overflow: 'auto' }}>
            {pendingOffice.outline.sections.map((s, i) => (
              <li key={i}>{s.title}</li>
            ))}
          </ol>
          <div className="row">
            <button className="btn" onClick={() => setPendingOffice(null)}>
              Abbrechen
            </button>
            <button className="btn primary" onClick={(e) => {
              window.jarvis.uiLog(`Office: Gliederung per Klick bestätigt (${e.nativeEvent.isTrusted ? 'echt' : 'programm'})`);
              void buildPendingOffice().then((m) => setNotice(m));
            }}>
              Erstellen
            </button>
          </div>
        </div>
      )}
      {screenSeeing && <div className="screen-seeing" role="status">👁 Bildschirm wird angesehen …</div>}
      <EmergencyFlow
        state={emergency}
        userName={settings.userName}
        address={settings.emergencyAddress}
        place={settings.weatherPlace?.name ?? 'Berlin'}
        trustedName={settings.trustedName}
        trustedPhone={settings.trustedPhone}
        phoneReady={phoneReady}
        onAnswer={answerEmergency}
        onDial={async (num) => {
          const r = await window.jarvis.emergencyDial(num);
          return r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Der Anruf konnte nicht geöffnet werden. Bitte selbst wählen.'}`;
        }}
        onStartCpr={() => {
          setCpr({ running: true, startedAt: Date.now() });
          protocolOn.current = true;
          addProtocol('Wiederbelebung: Takt gestartet (Notfall-Ansicht)');
          speakEmergency(EMERGENCY_TEXTS.cpr.spoken);
        }}
        onFirstAid={() => setFirstAidOpen(true)}
        onEnd={endEmergencyFlow}
        say={speakEmergency}
        avatarFigure={settings.avatarEnabled ? settings.avatarFigure : 'aus'}
      />
      {!emergency.active && <EmergencyButton onStart={(testMode) => startEmergencyFlow(testMode)} />}
      {(manualMode === 'alarm' || cpr.running) && <EmergencyContacts />}
      <CprOverlay
        running={cpr.running}
        startedAt={cpr.startedAt}
        protocol={protocol}
        onStop={() => (cpr.running ? stopCpr() : setProtocol([]))}
        onNote={(e) => addProtocol(e)}
        onBeat={() => (beats.current += 1)}
      />
      {showStorage && <StoragePanel onClose={() => setShowStorage(false)} />}
      {mapOpen && (
        <MapPanel
          target={mapTarget}
          big={mapBig}
          homeAddress={settings.homeAddress}
          fallback={settings.weatherPlace ? { lat: settings.weatherPlace.latitude, lon: settings.weatherPlace.longitude, name: settings.weatherPlace.name } : null}
          onToggleBig={() => setMapBig((b) => !b)}
          onClose={() => {
            setMapOpen(false);
            setMapBig(false);
          }}
        />
      )}
      {showMicSetup && <MicSetup settings={settings} onChange={saveSettings} onClose={() => setShowMicSetup(false)} />}
      {power && (
        <div className="power-back" role="alertdialog" aria-label="Countdown">
          <div className="power-title">{power.title} in</div>
          <div className="power-sec">{Math.max(0, Math.ceil((power.until - powerNow) / 1000))}</div>
          <button type="button" className="power-abort" onClick={(e) => void window.jarvis.powerAbort(`Klick ${e.nativeEvent.isTrusted ? 'echt' : 'programm'} d=${e.detail} p=${(e.nativeEvent as PointerEvent).pointerType || '-'}`)}>
            ABBRECHEN
          </button>
          <div className="power-hint">oder sag „Stopp“ · Esc-Taste</div>
        </div>
      )}
      {locView && (
        <LocPanel
          title={locView.title}
          entries={locView.entries}
          onClose={() => setLocView(null)}
          onShow={(e) => {
            setMapTarget({ query: `${e.lat}, ${e.lon}`, mode: 'walking' });
            setMapOpen(true);
          }}
          onForget={() => {
            void window.jarvis.locForget().then(() => {
              setLocView(null);
              setNotice('📍 Standort-Verlauf gelöscht.');
            });
          }}
        />
      )}
      {signOpen && (
        <SignPanel
          onClose={() => setSignOpen(false)}
          onUseText={(t) => {
            setInput(t);
            setSignOpen(false);
            setNotice('Gebärden-Satz steht im Eingabefeld – prüfe ihn und sende ihn mit Enter. PC-Befehle brauchen wie immer deine Freigabe.');
            setTimeout(() => inputRef.current?.focus(), 50);
          }}
        />
      )}
      {tech && <TechPanel key={`${tech.pkg}:${tech.term}`} initial={tech.term ? tech : null} onClose={() => setTech(null)} />}
      {scamView && <ScamPanel initial={scamView} onClose={() => setScamView(null)} />}
      {secView && <SecurityPanel initial={secView} onClose={() => setSecView(null)} />}
      {booksView && (
        <BooksPanel
          key={booksView.nonce}
          start={booksView}
          onQuiz={(q) => {
            const ct = compareTerms(q);
            setLearnStart({ kind: 'quiz', topic: ct ? `${ct[0]} und ${ct[1]}` : searchQuery(q) || q, nonce: Date.now() });
            setShowLearning(true);
            setBooksView(null);
          }}
          onClose={() => setBooksView(null)}
        />
      )}
      {studyView && (
        <StudyPanel
          key={studyView.nonce}
          draft={studyView.draft}
          onStart={(kind, topic) => {
            setLearnStart({ kind, topic, nonce: Date.now() });
            setShowLearning(true);
            setStudyView(null);
          }}
          onChanged={(p) => {
            studyPlanRef.current = p;
            pendingStudyRef.current = null;
          }}
          onClose={() => {
            setStudyView(null);
            pendingStudyRef.current = null;
          }}
        />
      )}
      {recAt && (
        <div className="rec-badge" role="status" aria-label="Bildschirmaufnahme läuft">
          <span className="rec-dot">●</span> AUFNAHME {fmtRec(Date.now() - recAt)}
          <button className="btn small" type="button" onClick={() => void stopRec().then((m) => setNotice(m))}>
            Stopp
          </button>
        </div>
      )}
      {plan && (
        <PlanPanel
          goal={plan.goal}
          steps={plan.steps}
          cur={plan.cur}
          onClose={() => setPlan(null)}
          onToggle={(i) =>
            setPlan((p) => {
              if (!p) return p;
              const steps = p.steps.map((x, j) => (j === i ? { ...x, done: !x.done } : x));
              return { ...p, steps, cur: nextStep(steps) };
            })
          }
          onRun={(i) => {
            const st = plan.steps[i];
            if (!st?.command) return;
            const steps = plan.steps.map((x, j) => (j === i ? { ...x, done: true } : x));
            setPlan({ ...plan, steps, cur: nextStep(steps) });
            void runPlanCommand(st.command);
          }}
        />
      )}
      {pendingDrive && (
        <div className="pc-confirm" role="dialog" aria-label="Google Drive hochladen">
          <div className="pc-confirm-title">GOOGLE DRIVE</div>
          <b>
            {pendingDrive.name} ({pendingDrive.kb} KB) hochladen?
          </b>
          <p className="muted">
            Ziel: Ordner „Habibi Jarvis Sicherung“ in deinem Google Drive.{pendingDrive.parts.length ? ` Enthält: ${pendingDrive.parts.join(', ')} – keine Schlüssel, keine Einstellungen.` : ''}
          </p>
          <div className="row">
            <button
              className="btn"
              onClick={() => {
                setPendingDrive(null);
                void window.jarvis.driveCancel();
              }}
            >
              Abbrechen
            </button>
            <button
              type="button"
              tabIndex={-1}
              className="btn primary"
              onClick={(e) => {
                if (!isRealPointerClick({ isTrusted: e.nativeEvent.isTrusted, detail: e.detail, pointerType: (e.nativeEvent as PointerEvent).pointerType })) return; // nur echter Mausklick
                const id = pendingDrive.id;
                setPendingDrive(null);
                setNotice('☁ Lade hoch …');
                void window.jarvis.driveUpload(id).then((r) => setNotice(r.ok && r.value ? `☁ Hochgeladen: ${r.value.name} → Google Drive, Ordner „${r.value.folder}“.` : r.error ?? 'Hochladen fehlgeschlagen.'));
              }}
            >
              Hochladen
            </button>
          </div>
        </div>
      )}
      {pendingUi && (
        <div className="pc-confirm" role="dialog" aria-label="Klick freigeben">
          <div className="pc-confirm-title">KLICK FREIGEBEN</div>
          <b>
            {pendingUi.label}: {uiTypeLabel(pendingUi.item.type)} „{uiSpokenName(pendingUi.item.name)}“
          </b>
          <p className="muted">Fenster: {pendingUi.title}. Sag „Ja“ oder „Nein“.</p>
          <div className="row">
            <button className="btn" onClick={() => setPendingUi(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              tabIndex={-1}
              className="btn primary"
              onClick={(e) => {
                if (!isRealPointerClick({ isTrusted: e.nativeEvent.isTrusted, detail: e.detail, pointerType: (e.nativeEvent as PointerEvent).pointerType })) return;
                if (Date.now() - uiShownAt.current < 800) return;
                void runUiClick(pendingUi).then((m) => setNotice(m));
              }}
            >
              Klicken
            </button>
          </div>
        </div>
      )}
      {pendingUpdate && (
        <div className="pc-confirm" role="dialog" aria-label="Update freigeben">
          <div className="pc-confirm-title">UPDATE</div>
          <b>
            Version {pendingUpdate.version} installieren? (jetzt {pendingUpdate.current}, {pendingUpdate.mb} MB)
          </b>
          <p className="muted">Jarvis schließt sich kurz und startet von selbst neu. Sag „Ja“ oder „Nein“.</p>
          <div className="row">
            <button className="btn" onClick={() => setPendingUpdate(null)}>
              Später
            </button>
            <button
              type="button"
              tabIndex={-1}
              className="btn primary"
              onClick={(e) => {
                if (!isRealPointerClick({ isTrusted: e.nativeEvent.isTrusted, detail: e.detail, pointerType: (e.nativeEvent as PointerEvent).pointerType })) return;
                void runUpdate(pendingUpdate.version).then((m) => setNotice(m));
              }}
            >
              Installieren
            </button>
          </div>
        </div>
      )}
      {uiPanel && (
        <UiPanel
          label={uiPanel.label}
          title={uiPanel.title}
          items={uiPanel.items}
          onClose={() => setUiPanel(null)}
          onPick={(item) => {
            const block = uiBlockReason(item);
            if (block) return setNotice(block);
            uiShownAt.current = Date.now();
            setPendingUi({ label: uiPanel.label, title: uiPanel.title, item });
            setUiPanel(null);
          }}
        />
      )}
      {pendingPc && (
        <div className="pc-confirm" role="dialog" aria-label="Freigabe nötig">
          <div className="pc-confirm-title">FREIGABE NÖTIG</div>
          <b>{GUARDED_TEXT[pendingPc].title}</b>
          <p>{GUARDED_TEXT[pendingPc].what}</p>
          <p className="muted">{GUARDED_TEXT[pendingPc].undo} Sag „Ja“ oder „Nein“.</p>
          <div className="row">
            <button className="btn" onClick={() => setPendingPc(null)}>
              Abbrechen
            </button>
            <button
              type="button"
              tabIndex={-1}
              className="btn danger"
              onClick={(e) => {
                if (!isRealPointerClick({ isTrusted: e.nativeEvent.isTrusted, detail: e.detail, pointerType: (e.nativeEvent as PointerEvent).pointerType })) return; // NUR echter Maus-/Fingerklick, nie Tastatur (Vorfall 28.11.)
                if (Date.now() - pcShownAt.current < 1000) return; // zu schnell – wohl ein versehentlicher Klick
                void runPc(pendingPc, 'Klick').then((m) => setNotice(m));
              }}
            >
              Bestätigen
            </button>
          </div>
        </div>
      )}
      {pendingPcExtra && (
        <div className="pc-confirm" role="dialog" aria-label="Freigabe nötig">
          <div className="pc-confirm-title">FREIGABE NÖTIG</div>
          <b>{pcExtraTitle(pendingPcExtra).title}</b>
          <p>{pcExtraTitle(pendingPcExtra).what}</p>
          <p className="muted">Sag „Ja“ oder „Nein“. Ausgeführt wird nur nach deiner Freigabe – und Jarvis meldet ehrlich, ob es geklappt hat.</p>
          <div className="row">
            <button className="btn" onClick={() => setPendingPcExtra(null)}>Abbrechen</button>
            <button
              type="button"
              className="btn primary"
              disabled={pcBusy}
              onClick={() => {
                const cmd = pendingPcExtra;
                setPendingPcExtra(null);
                void runPcExtra(cmd, 'Klick').then((m) => { setNotice(m); const s2 = settingsRef.current; if (s2.autoSpeak) speaker.speak(m, voiceOpts(s2)); });
              }}
            >
              {pcExtraTitle(pendingPcExtra).btn}
            </button>
          </div>
        </div>
      )}
      {wingetPkgs && (
        <div className="draft-box kept" role="region" aria-label="Paket gefunden">
          <div className="draft-head">📦 Paket gefunden – bitte genau prüfen:</div>
          {wingetPkgs.slice(0, 3).map((pkg) => (
            <p key={pkg.id} style={{ margin: '6px 0' }}>
              <b>{pkg.name}</b> · Version {pkg.version} · Quelle {pkg.source} · ID {pkg.id}{' '}
              <button
                className="btn primary small"
                type="button"
                disabled={pcBusy}
                onClick={() => {
                  setPcBusy(true);
                  void window.jarvis.pcWingetInstall(pkg.id).then((r) => {
                    setPcBusy(false);
                    const m = r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'Die Installation ist fehlgeschlagen.'}`;
                    setNotice(m);
                    if (r.ok) setWingetPkgs(null);
                    const s2 = settingsRef.current;
                    if (s2.autoSpeak) speaker.speak(m, voiceOpts(s2));
                  });
                }}
              >
                Installieren
              </button>
            </p>
          ))}
          <div className="draft-actions"><button className="btn small" type="button" onClick={() => setWingetPkgs(null)}>Abbrechen</button></div>
        </div>
      )}
      {cleanup && (
        <div className="draft-box kept" role="region" aria-label="Aufräum-Liste">
          <div className="draft-head">🧹 Aufräumen – frei: {bytesText(cleanup.freeBefore)} → jetzt {bytesText(cleanup.freeNow)}. Gelöscht wird nur, was du freigibst (in den Papierkorb, Papierkorb-Posten endgültig):</div>
          {cleanup.candidates.length === 0 && <p>Nichts gefunden.</p>}
          {cleanup.candidates.map((c) => (
            <p key={c.id} style={{ margin: '6px 0' }}>
              {c.label} · <b>{bytesText(c.bytes)}</b>{c.warn ? ` · ⚠ ${c.warn}` : ''}{' '}
              {c.deletable ? (
                <button
                  className="btn small"
                  type="button"
                  disabled={pcBusy}
                  onClick={() => {
                    setPcBusy(true);
                    void window.jarvis.pcCleanupDelete(c.id).then((r) => {
                      setPcBusy(false);
                      if (r.ok && r.value) {
                        setCleanup((cl) => (cl ? { ...cl, candidates: cl.candidates.filter((x) => x.id !== c.id), freeNow: r.value!.freeAfter } : cl));
                        setNotice(`Ausgeführt: „${c.label}“ entfernt. Freier Platz jetzt: ${bytesText(r.value.freeAfter)}.`);
                      } else setNotice(`Nicht ausgeführt: ${r.error ?? 'Das Löschen ist fehlgeschlagen.'}`);
                    });
                  }}
                >
                  Freigeben &amp; löschen
                </button>
              ) : (
                <span className="muted">(nur Hinweis, wird nicht gelöscht)</span>
              )}
            </p>
          ))}
          <div className="draft-actions"><button className="btn small" type="button" onClick={() => setCleanup(null)}>Schließen</button></div>
        </div>
      )}
      {showDesktop && (
        <JarvisDesktop
          settings={settings}
          state={state === 'error' ? 'idle' : state}
          handOn={handOn}
          onToggleHand={() => void window.jarvis.handSet(!handOn)}
          busy={busy}
          lastReply={(() => {
            const last = [...messages].reverse().find((m) => m.role === 'assistant' && m.content && !m.error);
            const t = (last?.content ?? '').replace(/```[\s\S]*?```/g, '').replace(/[*#>`_\[\]]/g, '').replace(/\s+/g, ' ').trim();
            return t.length > 220 ? t.slice(0, 217) + ' …' : t;
          })()}
          onSend={(t) => void send(t)}
          onOpenAgent={() => setShowToolsAgent(true)}
          onMic={toggleMic}
          onExit={() => void saveSettings({ viewMode: 'hud' })}
          onSettings={() => setShowSettings('general')}
          weather={deskWeather}
          busySeconds={busySec}
          lastLatencyMs={lastLatency}
          online={ai?.online !== false}
          aiAvailable={!ai || !!ai.active}
          manualMode={manualMode}
          onModeChange={(m, why) => {
            window.jarvis.uiLog(`Modus: ${m}`);
            if (m === 'alarm') playChime();
            if ((m === 'warn' || m === 'alarm') && why) {
              setNotice('⚠ ' + why);
              const s = settingsRef.current;
              if (s.autoSpeak && !speaker.speaking) speaker.speak(why, voiceOpts(s));
            }
          }}
        />
      )}
      {mini && (
        <header className="mini-bar">
          <span className={'mini-orb state-' + state} />
          <span className="mini-id">
            <b className="mini-brand">Jarvis</b>
            <span className="mini-state">{STATE_TEXT[state]}</span>
          </span>
          <span className="spacer" />
          <button
            className={'mic small' + (state === 'listening' ? ' live' : '')}
            {...micButton}
            disabled={state === 'transcribing'}
            aria-label={state === 'listening' ? 'Aufnahme beenden' : 'Sprachnachricht aufnehmen'}
            title="Sprachnachricht (Strg+M) – klicken: an/aus · gedrückt halten: sprechen, loslassen zum Senden"
          >
            {state === 'listening' ? '■' : '🎙'}
          </button>
          {(state === 'speaking' || state === 'thinking' || state === 'listening') && (
            <button className="btn small stop" onClick={interrupt} aria-label="Jarvis unterbrechen" title="Unterbrechen (Esc)">
              ⏹
            </button>
          )}
          <button
            className={'btn small' + (winMode.pinned ? ' primary' : '')}
            onClick={() => void window.jarvis.setPinned(!winMode.pinned)}
            title={winMode.pinned ? 'Angeheftet: bleibt immer im Vordergrund – klicken zum Lösen' : 'Nicht angeheftet – klicken, damit das Fenster immer im Vordergrund bleibt'}
          >
            📌
          </button>
          <button className="btn small" onClick={() => void window.jarvis.setMini(false)} title="Wieder großes Fenster (HUD)">
            ⛶
          </button>
          <button className="btn small ghost" onClick={() => setShowSettings('general')} title="Einstellungen" aria-label="Einstellungen">
            ⚙
          </button>
        </header>
      )}
      {!mini && !showDesktop && (
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">◉</span> HABIBI <span className="brand-j">J.A.R.V.I.S.</span>
          <span className="brand-sub">Persönlicher KI-Assistent</span>
        </div>
        <Clock />
        <div className="top-actions">
          <div className="ctl-group" role="group" aria-label="Haupt-Steuerung" style={{ flexWrap: 'wrap', rowGap: 6, maxWidth: '100%' }}>
          <button
            className={'ctl-btn' + (controlActive('hand', { listening: state === 'listening', handOn, coreView: settings.coreView }) ? ' is-active' : '')}
            onClick={() => void window.jarvis.handSet(!handOn)}
            aria-pressed={handOn}
            title={handOn ? (handArmed ? 'Handsteuerung an, Steuerung AKTIV – klicken schaltet aus. Not-Aus: ✋/Esc/eigene Maus' : 'Handsteuerung an, Steuerung aus – klicken schaltet die Kamera aus. Steuerung starten: „Steuer-Modus an“') : 'Handsteuerung einschalten: Mauszeiger mit dem Finger steuern (Kamera läuft nur solange) – auch Strg+Alt+H'}
          >
            <span className={'ctl-dot' + (handOn ? ' on' : '')} aria-hidden="true" />✋ {handLabel(handOn)}
          </button>
          <button
            className="ctl-btn"
            onClick={() => setSignOpen(true)}
            title="Gebärden lernen: eigene Gebärden mit der Kamera aufnehmen (3–5 Aufnahmen) und erkennen lassen – alles lokal, keine Bilder gespeichert"
          >
            🤟 Gebärden
          </button>
          <button className="ctl-btn" onClick={() => setShowProgrammer(true)} title="Programmierer: OpenHands baut Webseiten und Programme in deinem Arbeitsordner (nur nach deiner Freigabe)">
            ⌨ Programmierer
          </button>
          <button className="ctl-btn" onClick={() => void send('Video bearbeiten')} title="Video bearbeiten: schneiden, Reel bauen – das Original bleibt, Start nur per Klick">
            🎬 Video
          </button>
          <button className="ctl-btn" onClick={() => setKnowledgeOpen(true)} title="Wissensbasis für dein Examen: PDFs und Texte importieren, Fragen mit Quellen stellen, „Prüfe mich“ – Quiz und Lernkarten aus deinem Wissen">
            📚 Wissen
          </button>
          <button className="ctl-btn" onClick={() => setBahnOpen(true)} title="Deutsche Bahn: Verbindungen suchen und eine Fahrt überwachen lassen – Jarvis meldet Verspätung oder Ausfall von selbst">
            🚆 Zug
          </button>
          <button className="ctl-btn" onClick={() => setHarnessOpen(true)} title="Handy-Steuerung: Jarvis steuert dein Handy (Apps öffnen, tippen, anrufen) – jede Aktion nur mit deiner Freigabe, Anrufe mit doppelter Bestätigung, Not-Aus immer sichtbar">
            📱 Handy
          </button>
          <button className="ctl-btn" onClick={() => setAnatomyOpen(true)} title="Anatomie 3D: Gehirn, Herz und Skelett drehen, Schichten und Beschriftungen ansehen, Quiz fürs Examen">
            🧠 Anatomie
          </button>
          <button className="ctl-btn" onClick={() => setTeamOpen(true)} title="Agenten-Team: Jarvis verteilt Aufgaben an Recherche, Lernen, Video, PC, Schreiben, Programmieren und Notfall – PC-Schritte nur mit deiner Freigabe. Sag einfach: Aufgabe: …">
            👥 Team
          </button>
          <button className="ctl-btn" onClick={() => setPrayerOpen(true)} title="Gebetszeiten: alle 5 Zeiten offline berechnet für Berlin, mit Countdown. Erinnerung nur, wenn du sie einschaltest.">
            🕌 Gebetszeiten
          </button>
          <button className="ctl-btn" onClick={() => { setCareTab('agents'); setCareOpen(true); }} title="Pflege-Agenten: Welche KI-Helfer braucht ein Pflegedienst? Planung zum Lernen, keine Patientendaten – plus deine Morgen-Seite.">
            🏥 Pflege
          </button>
          <button className="ctl-btn" onClick={() => setFunctionsOpen(true)} title="Echte Funktionen: ehrlicher Status aus echten Prüfungen – bereit, Einrichtung fehlt oder offline. Kein Fake.">
            ✅ Funktionen
          </button>
          {/* 1.3.0 (Phase 8) */}
          {!usageStats.hiddenPanels.includes('phone-setup') && (
            <button className="ctl-btn" onClick={() => openP8('phone-setup', 'handy')} title="Handy einrichten: geführter Assistent in 4 Schritten – Entwickleroptionen, USB-Debugging, Verbindung, Test.">
              📱 Handy-Einrichtung
            </button>
          )}
          {!usageStats.hiddenPanels.includes('devices') && (
            <button className="ctl-btn" onClick={() => openP8('devices', 'geraete')} title="Verbundene Geräte: was geht mit welchem Gerät – Handy, Laptop und später eigene Geräte.">
              🖥️ Geräte
            </button>
          )}
          {!usageStats.hiddenPanels.includes('learning3') && (
            <button className="ctl-btn" onClick={() => openP8('learning3', 'lernen')} title="Lernen 3.0: Wiederholung mit Fälligkeit, Wissens-Netz und Lernblätter aus deinen Karten.">
              📚 Lernen 3.0
            </button>
          )}
          {!usageStats.hiddenPanels.includes('caresim') && (
            <button className="ctl-btn" onClick={() => openP8('caresim', 'simulation')} title="Pflege-Simulationen: Blutkreislauf, Atmung und Blutdruck als Lernmodelle mit Quiz.">
              🩺 Simulation
            </button>
          )}
          {!usageStats.hiddenPanels.includes('cases') && (
            <button className="ctl-btn" onClick={() => openP8('cases', 'falltraining')} title="Fall-Training und Lernspiele: übe Entscheidungen an 6 Fällen – ersetzt keine Ausbildung.">
              🎓 Fall-Training
            </button>
          )}
          {!usageStats.hiddenPanels.includes('content') && (
            <button className="ctl-btn" onClick={() => openP8('content', 'content')} title="Content-Team: Idee → Skript → Video → Post → Zahlen, alles als Entwurf mit Freigabe.">
              🎬 Content
            </button>
          )}
          {!usageStats.hiddenPanels.includes('health') && (
            <button className="ctl-btn" onClick={() => openP8('health', 'gesundheit')} title="Gesundheit: tägliche Häkchen für Schlaf, Bewegung, Wasser und Lernzeit – plus optionale Schlaf-Erinnerung.">
              ❤️ Gesundheit
            </button>
          )}
          {!usageStats.hiddenPanels.includes('security') && (
            <button className="ctl-btn" onClick={() => openP8('security', 'sicherheit')} title="Sicherheit: echte Prüfung von Verbindungen und Windows-Updates – nur Verteidigung.">
              🛡️ Sicherheit
            </button>
          )}
          {!usageStats.hiddenPanels.includes('photos') && (
            <button className="ctl-btn" onClick={() => openP8('photos', 'fotos')} title="Fotos sortieren: lokal nach Datum gruppieren, Duplikate finden – gelöscht wird nie ohne deine Freigabe.">
              🖼️ Fotos
            </button>
          )}
          {!usageStats.hiddenPanels.includes('solo') && (
            <button className="ctl-btn" onClick={() => openP8('solo', 'solo')} title="Solo-Firma: Angebots- und Rechnungs-Entwürfe mit Platzhaltern – keine Steuerberatung.">
              🧾 Solo-Firma
            </button>
          )}
          {!usageStats.hiddenPanels.includes('home') && (
            <button className="ctl-btn" onClick={() => openP8('home', 'zuhause')} title="Zuhause: eigene Geräte im Heimnetz verwalten – nur Geräte, die du selbst verbindest.">
              🏠 Zuhause
            </button>
          )}
          {!usageStats.hiddenPanels.includes('room') && (
            <button className="ctl-btn" onClick={() => openP8('room', 'raum')} title="Raum-Planer: Raummaße eingeben, Möbel verschieben, Ansicht von oben.">
              🛋️ Raum-Planer
            </button>
          )}
          <button className="ctl-btn" onClick={() => openP8('usage', 'nutzung')} title="Nutzung: welche Funktionen du wirklich nutzt – nur lokal gezählt, keine Inhalte, keine Cloud.">
            📊 Nutzung
          </button>
          <button
            className={'ctl-btn' + (controlActive('view', { listening: state === 'listening', handOn, coreView: settings.coreView }) ? ' is-active' : '')}
            onClick={() => void saveSettings({ coreView: nextCoreView(settings.coreView) })}
            aria-label={`Ansicht: ${CORE_VIEW_LABEL[settings.coreView]} – klicken wechselt zu Kosmos oder Live HUD`}
            title={`Ansicht wechseln: Globus → Kern → Kosmos → Live HUD (jetzt: ${CORE_VIEW_LABEL[settings.coreView]})`}
          >
            {CORE_VIEW_LABEL[settings.coreView]}
          </button>
          </div>
          {clapOn && (wakeOn || settings.clapWake) && (
            <span
              className="wake-pill"
              title={`Jarvis hört auf ${[wakeOn ? '„Hey Jarvis“' : '', settings.clapWake ? 'zweimal Klatschen' : ''].filter(Boolean).join(' und ')} – alles lokal, nichts wird aufgenommen. Aus: ⚙ Einstellungen → Allgemein`}
            >
              {wakeOn ? '🎙 „HEY JARVIS“' : ''}
              {wakeOn && settings.clapWake ? ' · ' : ''}
              {settings.clapWake ? '👏👏' : ''} BEREIT
            </span>
          )}
          <LocalStatusChip aiMode={settings.aiMode} onToggleLocalOnly={(localOnly) => void saveSettings({ aiMode: localOnly ? 'offline' : 'auto' })} />
          <div className="mode-switch" role="radiogroup" aria-label="Betriebsart">
            {(['auto', 'online', 'offline'] as AiMode[]).map((m) => (
              <button
                key={m}
                role="radio"
                aria-checked={settings.aiMode === m}
                className={'mode-btn mode-' + m + (settings.aiMode === m ? ' active' : '')}
                onClick={() => setMode(m)}
                title={MODE_HELP[m]}
              >
                {AI_MODE_LABELS[m]}
              </button>
            ))}
            <span
              className={'mode-live ' + (active === 'ollama' ? 'local' : active ? 'cloud' : 'none')}
              title={ai?.message ?? activeLabel}
            >
              {active === 'ollama' ? '● LOKAL' : active ? '● ONLINE' : '● AUS'}
            </span>
          </div>
          <button className="ctl-btn ctl-btn-quiet" onClick={() => void saveSettings({ viewMode: 'desktop' })} title="Jarvis-Desktop: ganzer Bildschirm mit Programmen, Ordnern, Systemwerten (auch „Jarvis, Desktop“)">
            ⬢ Desktop
          </button>
          <button
            className="ctl-btn ctl-btn-quiet"
            onClick={() => void window.jarvis.setMini(true)}
            title={`Mini-Chatfenster unten rechts (Ein-/Ausblenden jederzeit mit ${winMode.shortcut})`}
          >
            ▣ Mini
          </button>
          <button className="btn ghost settings-btn" onClick={() => setShowSettings('ai')} title="Einstellungen" aria-label="Einstellungen">
            ⚙<span className="btn-label"> Einstellungen</span>
          </button>
        </div>
      </header>
      )}

      <main className="layout" style={showDesktop ? { display: 'none' } : undefined}>
        {!mini && !showDesktop && (
        <aside className="left">
          <WeatherPanel settings={settings} onSetPlace={() => setShowSettings('general')} />
          <CalendarPanel onConnect={() => setShowSettings('general')} refreshKey={calRefresh} />
          <MailPanel refreshKey={calRefresh} />
          <DocResultsPanel onExplain={explainDoc} />
          <DeadlinePanel refreshKey={calRefresh} onSaved={() => setCalRefresh((n) => n + 1)} />
          <ReminderPanel refreshKey={calRefresh} />
          <ListPanel refreshKey={calRefresh} />
          <ParcelPanel refreshKey={calRefresh} />
          <NewsPanel />
          <WordPanel />
          <SystemPanel settings={settings} ai={ai} keyOk={keyOk} />
        </aside>
        )}

        {!mini && !showDesktop && (
        <section className="center">
          <div className="hud-corners" />
          {/* 0.91: HUD-Dashboard nach den Vorlage-Bildern – mit „Design Iron Man“ */}
          {settings.theme === 'ironman' && <HudDashboard level={level} state={state} />}
          {settings.avatarEnabled && settings.avatarFigure !== 'aus' && (
            <div className="avatar-hud">
              {settings.avatarLife !== false ? (
                <>
                  <AvatarOffice
                    figure={settings.avatarFigure}
                    state={state}
                    lifeState={avatarLife}
                    quiet={settings.avatarQuiet}
                    width={300}
                    onZonePress={(zone: ZoneId) => {
                      if (zone === 'team') setTeamOpen(true);
                      else if (zone === 'wissen') setKnowledgeOpen(true);
                      else if (zone === 'handy') openP8('phone-setup', 'handy');
                      else if (zone === 'gebetszeiten') setPrayerOpen(true);
                      else if (zone === 'funktionen') setFunctionsOpen(true);
                      else if (zone === 'video') openP8('content', 'content');
                    }}
                  />
                  <div style={{ display: 'flex', gap: 10, fontSize: 12 }}>
                    <label>
                      <input type="checkbox" checked={true} onChange={(e) => void saveSettings({ avatarLife: e.target.checked })} /> Figur-Leben
                    </label>
                    <label>
                      <input type="checkbox" checked={settings.avatarQuiet === true} onChange={(e) => void saveSettings({ avatarQuiet: e.target.checked })} /> Ruhe-Modus
                    </label>
                  </div>
                </>
              ) : (
                <>
                  <AvatarFigure figure={settings.avatarFigure} speaking={state === 'speaking'} gesture={state === 'listening' ? 'denken' : 'ruhig'} />
                  <label style={{ fontSize: 12 }}>
                    <input type="checkbox" checked={false} onChange={(e) => void saveSettings({ avatarLife: e.target.checked })} /> Figur-Leben an
                  </label>
                </>
              )}
            </div>
          )}
          {settings.coreView === 'livehud' ? (
            // 0.95: Live HUD – Reaktor-Kern mit echten Live-Werten
            <LiveHud state={state === 'error' ? 'idle' : state} onSettings={() => setShowSettings('general')} />
          ) : settings.coreView === 'cosmos' ? (
            // 0.93: lebendiger Kosmos – Sonne mit Planeten, zustandsreaktiv
            // 1.2.0 (Phase 7): wählbar Kosmos / Partikel-Gesicht mit Live-Untertiteln / humanoide Figur
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
              {settings.kosmosMode === 'extra' ? (
                <KosmosExtraStage />
              ) : settings.kosmosMode === 'face' || settings.kosmosMode === 'figure' ? (
                <ParticleStage
                  mode={settings.kosmosMode}
                  state={state === 'error' ? 'idle' : state}
                  captionText={lastCaption}
                  say={(t) => {
                    const s = settingsRef.current;
                    speaker.stop();
                    if (t.trim()) speaker.speak(t, voiceOpts(s));
                  }}
                />
              ) : (
                <CosmosCore state={state === 'error' ? 'idle' : state} />
              )}
              <div style={{ position: 'absolute', right: 12, bottom: 12, display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: '70%' }}>
                {([['kosmos', '✨ Kosmos'], ['face', '◉ Gesicht'], ['figure', '🧍 Figur'], ['extra', '🎆 Formen & Szenen']] as const).map(([m, label]) => (
                  <button
                    key={m}
                    className={'btn small' + (settings.kosmosMode === m ? ' primary' : '')}
                    onClick={() => void saveSettings({ kosmosMode: m })}
                    title={m === 'face' ? 'Partikel-Gesicht: Jarvis’ Worte werden als Live-Untertitel geformt' : m === 'figure' ? 'Humanoide Partikel-Figur: atmet und leuchtet beim Sprechen' : 'Kosmos 2.0 mit Handsteuerung'}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ) : settings.coreView === 'core' ? (
            // Teil 6: Drahtgitter-Kugel statt Lichtpunkt-Figur (Wunsch des Inhabers), bis das Gesichts-Hologramm kommt
            <WireSphere
              c={({ green: '#34D399', gold: '#F5A524', ironman: '#00D8FF', neon: '#FF4FD8', glass: '#9BE7FF', edel: '#D4AF37' } as Record<string, string>)[settings.theme] ?? '#2ED3F0'}
              c2={settings.theme === 'ironman' ? '#FF3333' : settings.theme === 'neon' ? '#8B5CF6' : '#FF8A1F'}
              state={state === 'error' ? 'idle' : state}
              calm={false}
              level={level}
              style={{ position: 'relative', width: 'min(560px, 70vmin)', height: 'min(560px, 70vmin)', display: 'block', margin: '0 auto' }}
            />
          ) : (
            <Globe theme={settings.theme} state={state} level={level} />
          )}
          {conv && (
            <div className={'conv-banner conv-' + state}>
              <span className="conv-dot" />
              {state === 'listening'
                ? '🎙 ICH HÖRE ZU – sprich einfach'
                : state === 'transcribing' || state === 'thinking'
                  ? '💭 ICH DENKE NACH …'
                  : state === 'speaking'
                    ? '🔊 ICH SPRECHE – zum Unterbrechen einfach reden'
                    : '… GLEICH HÖRE ICH WIEDER ZU'}
              <button className="btn small" onClick={() => endConversationRef.current()} title="Gespräch beenden (Esc)">
                Gespräch beenden
              </button>
            </div>
          )}
          <div className="core-status">
            <div className="core-label" role="status" aria-live="polite" aria-atomic="true">{STATE_TEXT[state]}</div>
            <div className={'core-sub' + (active ? '' : ' err')}>
              {AI_MODE_LABELS[settings.aiMode]} · {activeLabel}
            </div>
            <div className="mode-line" role="status">{modeStatusLine(manualMode === 'alarm' ? 'alarm' : manualMode === 'focus' ? 'focus' : diskFree !== null && diskFree < 20 * 1024 ** 3 ? 'warn' : 'normal')}{diskFree !== null && diskFree < 20 * 1024 ** 3 && manualMode !== 'alarm' ? ` · Festplatte: ${bytesText(diskFree)} frei – „Räume auf“ hilft` : ''}</div>
          </div>
          {recUi && state === 'listening' && (
            <div className="rec-bar" role="status" aria-label="Aufnahme läuft">
              <span className="rec-time">● {Math.floor((Date.now() - recUi.startedAt) / 1000)} s</span>
              <span className="rec-wave" aria-hidden="true">{recUi.bars.map((b, i) => <i key={i} style={{ height: `${Math.max(3, b * 26)}px` }} />)}</span>
              <span className="rec-time">Tippen zum Stoppen</span>
            </div>
          )}
          <div className="mic-dock">
            <button
              type="button"
              className={'dictate-btn' + (controlActive('dictate', { listening: state === 'listening', handOn, coreView: settings.coreView }) ? ' live is-active' : '')}
              onClick={() => void toggleMic()}
              disabled={state === 'transcribing'}
              aria-label={state === 'listening' ? 'Aufnahme stoppen' : 'Diktieren: Aufnahme starten'}
              title="Diktieren: tippen, sprechen, nochmal tippen – der Text erscheint zum Prüfen. Alles Aufgenommene wird genommen."
            >
              {dictateLabel(state === 'listening')}
            </button>
            <button
              className={'mic' + (state === 'listening' ? ' live' : '')}
              {...micButton}
              disabled={state === 'transcribing'}
              aria-label={state === 'listening' ? 'Aufnahme beenden' : 'Sprachnachricht aufnehmen'}
              title="Mikrofon (Strg+M) – klicken: an/aus · gedrückt halten: sprechen, loslassen zum Senden"
            >
              {state === 'listening' ? '■' : '🎙'}
            </button>
            {(state === 'speaking' || state === 'thinking' || state === 'listening') && (
              <button className="btn stop" onClick={interrupt} aria-label="Jarvis unterbrechen" title="Unterbrechen (Esc)">
                ⏹ Stopp
              </button>
            )}
          </div>
        </section>
        )}

        <aside className="right panel chat">
          <div className="panel-title">
            ◈ KOMMUNIKATION
            <span className="spacer" />
            <span className="ctx">{Math.min(messages.length, settings.contextMessages)} im Kontext</span>
          </div>
          <div
            className="messages"
            ref={listRef}
            role="log"
            aria-label="Gesprächsverlauf"
            aria-live="polite"
            aria-relevant="additions"
            aria-busy={busy}
            tabIndex={0}
          >
            {messages.length === 0 && (
              <div className="msg assistant intro">
                <div className="bubble">{greeting(settings.userName)}</div>
              </div>
            )}
            {messages.map((m) => (
              <div key={m.id} className={`msg ${m.role}${m.error ? ' error' : ''}`}>
                <div className="bubble">
                  {m.content ? (
                    m.role === 'assistant' && !m.error ? (
                      (() => {
                        // Vorschläge (Mail/Termin) als Karten statt als Codeblock
                        const { clean: noActions, actions } = extractActions(m.content);
                        const { clean, texts } = extractTextBlocks(noActions);
                        const streaming = activeReq.current === m.id;
                        return (
                          <>
                            <div dangerouslySetInnerHTML={{ __html: renderMarkdown(streaming ? m.content.replace(/```\s*jarvis-(aktion|text)[\s\S]*$/i, '') : clean) }} />
                            {!streaming &&
                              actions.map((a, i) => (
                                <ActionCard
                                  key={i}
                                  action={a}
                                  done={m.actionsDone?.[i]}
                                  onDone={(r) => {
                                    setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, actionsDone: { ...(x.actionsDone ?? {}), [i]: r } } : x)));
                                    if (a.typ === 'erinnerung') setCalRefresh((n) => n + 1);
                                  }}
                                />
                              ))}
                            {texts.map((t, i) =>
                              streaming ? (
                                <pre key={'t' + i} className="action-text-preview">{t}</pre>
                              ) : (
                                <TextCard
                                  key={'t' + i}
                                  card={{ kind: 'text', text: t }}
                                  done={m.textDone?.[i]}
                                  onDone={(r) => setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, textDone: { ...(x.textDone ?? {}), [i]: r } } : x)))}
                                />
                              )
                            )}
                            {m.textCard && (
                              <TextCard
                                card={m.textCard}
                                done={m.textDone?.[-1]}
                                onDone={(r) => setMessages((ms) => ms.map((x) => (x.id === m.id ? { ...x, textDone: { ...(x.textDone ?? {}), [-1]: r } } : x)))}
                              />
                            )}
                          </>
                        );
                      })()
                    ) : (
                      m.content
                    )
                  ) : (
                    <span className="typing">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </div>
                <div className="meta">
                  {new Date(m.createdAt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}
                  {m.role === 'assistant' && m.provider && (
                    <span className={'brain-tag ' + (m.provider === 'ollama' ? 'local' : 'cloud')} title={`${BRAIN_LABELS[m.provider]} · ${m.model ?? ''}`}>
                      {m.provider === 'ollama' ? 'LOKAL' : 'ONLINE'}
                    </span>
                  )}
                  {m.role === 'assistant' && m.content && !m.error && (
                    <button
                      className="link"
                      onClick={() => speaker.speak(m.content, voiceOpts(settings))}
                      aria-label="Antwort vorlesen"
                      title="Vorlesen"
                    >
                      🔊
                    </button>
                  )}
                  {m.role === 'assistant' && m.content && (
                    <button className="link" onClick={() => navigator.clipboard.writeText(m.content)} aria-label="Antwort kopieren" title="Kopieren">
                      ⧉
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {micMuted && (
            <div className="notice">
              🎙 Das Mikrofon ist in Windows <b>stummgeschaltet</b> – Jarvis hört nur Stille. Einschalten: Mikrofon-Taste auf der Tastatur
              (Taste mit durchgestrichenem Mikrofon) oder unten rechts Schnelleinstellungen → Mikrofon-Symbol antippen.
              <button className="btn primary small" onClick={() => window.jarvis.openPrivacySettings('sound')}>
                Sound-Einstellungen
              </button>
              <button className="link" onClick={() => setMicMuted(false)}>
                ✕
              </button>
            </div>
          )}
          {privacy && (
            <div className="notice">
              {privacy.text}
              <button className="btn primary small" onClick={() => window.jarvis.openPrivacySettings(privacy.kind)}>
                Windows-Einstellung öffnen
              </button>
              <button className="link" onClick={() => setPrivacy(null)}>
                ✕
              </button>
            </div>
          )}
          {notice && (
            <div className="notice">
              {notice}
              {needsKey && (
                <button className="btn primary small" onClick={() => setShowSettings('keys')}>
                  Schlüssel eintragen
                </button>
              )}
              <button className="link" onClick={() => setNotice(null)}>
                ✕
              </button>
            </div>
          )}
          <form
            className="composer"
            aria-label="Nachricht an Jarvis"
            onSubmit={(e) => {
              e.preventDefault();
              send(applyTemplate(input));
            }}
          >
            <div className="composer-templates" role="group" aria-label="Prompt-Vorlagen">
              {listTemplates().map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={'btn small' + (templateId === t.id ? ' primary' : '')}
                  aria-pressed={templateId === t.id}
                  title={t.description}
                  onClick={() => setTemplateId(templateId === t.id ? null : t.id)}
                >
                  {t.name.split(' – ')[0]}
                </button>
              ))}
              <span className="composer-effort" role="group" aria-label="Arbeitsweise">
                {(['schnell', 'gruendlich'] as EffortLevel[]).map((lv) => (
                  <button
                    key={lv}
                    type="button"
                    className={'btn small' + (effort === lv ? ' primary' : '')}
                    aria-pressed={effort === lv}
                    title={EFFORT_LEVELS[lv].description}
                    onClick={() => setEffort(lv)}
                  >
                    {EFFORT_LEVELS[lv].label}
                  </button>
                ))}
              </span>
            </div>
            <button type="button" className="btn small" onClick={() => setShowPromptHelper((v) => !v)} title="Prompt-Verbesserer: macht aus einer vagen Anfrage einen präzisen Prompt – Vorher/Nachher, Ausführung nur nach deinem Klick.">
              ✨ Prompt verbessern
            </button>
            {showPromptHelper && (
              <PromptImproverCard
                initialInput={input}
                onExecute={(prompt: string) => {
                  setShowPromptHelper(false);
                  setInput('');
                  void send(prompt);
                }}
              />
            )}
            <span id="composer-hint" className="sr-only">Enter sendet die Nachricht. Umschalt+Enter fügt einen Zeilenumbruch ein.</span>
            <textarea
              ref={inputRef}
              className="input"
              rows={2}
              value={input}
              placeholder={mini ? 'Nachricht an Jarvis …' : 'Nachricht an Jarvis … (Enter = senden, Umschalt+Enter = neue Zeile)'}
              aria-label="Nachricht an Jarvis"
              aria-describedby="composer-hint"
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  send(applyTemplate(input));
                }
              }}
            />
            <div className="composer-tools">
              <button
                className="btn small"
                type="button"
                disabled={busy}
                onClick={() => send(MORNING_PROMPT)}
                title="Wetter, heutige Termine, wichtige Mails und Fristen"
              >
                ☀ Morgen
              </button>
              <button
                className="btn small"
                type="button"
                disabled={busy}
                onClick={() => send(EVENING_PROMPT)}
                title="Rückblick auf heute, Termine und Wetter morgen, offene Erinnerungen"
              >
                🌙 Abend
              </button>
              <button className="btn small" type="button" disabled={busy} onClick={openCamera} title="Kamera öffnen – Jarvis sagt dir, was er sieht (nur nach Klick, Gemini online)">
                📷 Kamera
              </button>
              <button
                className="btn small"
                type="button"
                disabled={busy}
                onClick={openLetter}
                title="Brief als PDF, Foto oder Text öffnen – Jarvis erklärt ihn einfach und hilft bei der Antwort. PDFs und Fotos liest Gemini (online); Textdateien bleiben bis zur Frage lokal."
              >
                📄 Brief
              </button>
            </div>
            <button
              className="btn small"
              type="button"
              onClick={() => void toggleMic()}
              disabled={state === 'transcribing'}
              title="Diktieren: tippen, sprechen, nochmal tippen – der Text erscheint zum Prüfen"
              aria-label="Diktieren"
            >
              🎙 Diktieren
            </button>
            <button className="btn primary send" type="submit" disabled={busy || !input.trim()}>
              Senden ➤
            </button>
          </form>
        </aside>
      </main>

      {showCamera && (
        <>
        <CameraPanel
          mode={lookMode}
          onClose={() => {
            setShowCamera(false);
            setLookMode(null);
          }}
          onAnswer={cameraAnswer}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
          onOpenWindowsSettings={() => window.jarvis.openPrivacySettings('camera')}
          onLiveSeeAlert={(t) => {
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: '👁 ' + t, createdAt: Date.now() }]);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(t, voiceOpts(s));
          }}
        />
        {/* 1.3.0 (Phase 8): Erkennungs-Kästen (nur Gegenstände/Text) + Müdigkeits-Wächter (Standard AUS) */}
        <CameraAssistPanel
          cameraOn={showCamera}
          onReminder={(msg) => {
            p8Chat('👁 ' + msg);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
          }}
        />
        </>
      )}

      {review && (
        <div className="draft-box kept" role="region" aria-label="Gehörtes prüfen">
          <div className="draft-head">
            🎙 Das habe ich gehört – stimmt es? Du kannst den Text ändern.{review.autoSendMs > 0 ? ` Ich sende in ${Math.round(review.autoSendMs / 1000)} Sekunden von selbst – oder sag „Senden“, „Neu sprechen“ oder „Abbrechen“.` : ' Sag „Senden“, „Neu sprechen“ oder „Abbrechen“ – oder klick:'}
          </div>
          <textarea
            value={review.text}
            rows={2}
            aria-label="Gehörter Text"
            onChange={(e) => {
              if (reviewTimer.current) clearTimeout(reviewTimer.current);
              setReview({ text: e.target.value, autoSendMs: 0 });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                const t = review.text.trim();
                if (!t) return;
                setReview(null);
                void send(t, { voice: true });
              }
            }}
          />
          <div className="draft-actions">
            <button
              className="btn primary small"
              type="button"
              onClick={() => {
                const t = review.text.trim();
                if (!t) return;
                if (reviewTimer.current) clearTimeout(reviewTimer.current);
                setReview(null);
                void send(t, { voice: true });
              }}
            >
              Senden
            </button>
            <button
              className="btn small"
              type="button"
              onClick={() => {
                if (reviewTimer.current) clearTimeout(reviewTimer.current);
                setReview(null);
                if (!convRef.current) void toggleMicRef.current();
              }}
            >
              Neu sprechen
            </button>
            <button
              className="btn small"
              type="button"
              onClick={() => {
                if (reviewTimer.current) clearTimeout(reviewTimer.current);
                setReview(null);
                setNotice('Verworfen. Nichts wurde gesendet.');
              }}
            >
              Abbrechen
            </button>
          </div>
        </div>
      )}
      {fileHits && (
        <div className="draft-box kept" role="region" aria-label="Datei-Treffer">
          <div className="draft-head">📁 Gefundene Dateien – klick zum Öffnen oder sag „Öffne 1“:</div>
          <div className="draft-actions" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
            {fileHits.map((f, i) => (
              <button
                key={f.path}
                className="btn small"
                type="button"
                style={{ textAlign: 'left' }}
                onClick={() => {
                  void window.jarvis.filesOpen(f.path).then((r) => {
                    if (r.ok) {
                      setFileHits(null);
                      setNotice(r.value!);
                    } else setNotice(`Nicht ausgeführt: ${r.error ?? 'Die Datei konnte nicht geöffnet werden.'}`);
                  });
                }}
              >
                {i + 1}. {f.name} <span className="muted">({f.folder} · {new Date(f.modified).toLocaleDateString('de-DE')})</span>
              </button>
            ))}
            <button className="btn small" type="button" onClick={() => setFileHits(null)}>
              Abbrechen
            </button>
          </div>
        </div>
      )}
      {signCard && (
        <div className="draft-box kept" role="region" aria-label="Gebärdensprache">
          <div className="draft-head">🤟 Gebärdensprache – dieser Satz wird gezeigt:</div>
          <p style={{ margin: '6px 0', fontSize: 16 }}>„{signCard}“</p>
          <p className="muted" style={{ margin: '4px 0' }}>
            ⚠ Externer Online-Übersetzer: Beim Klick öffnet sich sign.mt im Browser und der Satz wird an sign.mt geschickt. Dort gebärdet ein Avatar den Satz.
          </p>
          <div className="draft-actions">
            {(['gsg', 'sgg'] as SignTarget[]).map((t) => (
              <button
                key={t}
                className="btn primary small"
                type="button"
                title={SIGN_TARGETS[t].note}
                onClick={() => {
                  void window.jarvis.signOpen(signMtUrl(signCard, t)).then((r) => {
                    setNotice(r.ok ? r.value! : `Nicht ausgeführt: ${r.error ?? 'sign.mt konnte nicht geöffnet werden.'}`);
                    if (r.ok) setSignCard(null);
                  });
                }}
              >
                Zeigen: {SIGN_TARGETS[t].label}
              </button>
            ))}
            <button
              className="btn small"
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(signCard).catch(() => undefined);
                setNotice('Satz kopiert – du kannst ihn bei sign.mt einfügen.');
              }}
            >
              Satz kopieren
            </button>
            <button className="btn small" type="button" onClick={() => setSignCard(null)}>
              Abbrechen
            </button>
          </div>
          <p className="muted" style={{ margin: '4px 0' }}>{SIGN_TARGETS.gsg.note} {SIGN_TARGETS.sgg.note}</p>
        </div>
      )}
      {choice && (
        <div className="draft-box kept" role="region" aria-label="Rückfrage">
          <div className="draft-head">Ich war nicht sicher, was du gesagt hast – sag „{choice.options.length > 1 ? 'eins“ oder „zwei' : 'Ja“ oder „Nein'}“ oder klick:</div>
          <div className="draft-actions">
            {choice.options.map((o, i) => (
              <button
                key={i}
                className="btn primary small"
                type="button"
                onClick={() => {
                  setChoice(null);
                  window.jarvis.uiLog(`Rückfrage: Möglichkeit ${i + 1} geklickt`);
                  void send(o, { voice: true });
                }}
              >
                {choice.options.length > 1 ? `${i + 1}: ` : 'Ja: '}
                {o}
              </button>
            ))}
            <button className="btn small" type="button" onClick={() => setChoice(null)}>
              {choice.options.length > 1 ? 'Keins davon' : 'Nein'}
            </button>
          </div>
        </div>
      )}
      {draft && (
        <div className={`draft-box ${draft.mode}`} role="region" aria-label="Was Jarvis gehört hat">
          <div className="draft-head">
            {draft.mode === 'dictation'
              ? conv
                ? '🎙 Diktat läuft – sprich in Ruhe, Pausen sind erlaubt. „Schick ab“ sendet · „Letzten Satz löschen“ · „Verwerfen“.'
                : '⏸ Diktat pausiert – dein Text bleibt hier. Absenden per Knopf oder „Hey Jarvis, hör zu“ zum Weitersprechen.'
              : draft.mode === 'pending'
                ? '… ich höre weiter zu – sprich einfach weiter.'
                : 'Ich war nicht sicher. Stimmt der Text? Du kannst ihn ändern und absenden.'}
          </div>
          <textarea
            value={draft.text}
            rows={draft.mode === 'dictation' ? 4 : 2}
            placeholder="Sprich einfach …"
            onChange={(e) => setDraft({ mode: draft.mode, text: e.target.value })}
          />
          <div className="draft-actions">
            <button className="btn primary small" type="button" disabled={!draft.text.trim()} onClick={sendDraft}>
              Absenden
            </button>
            {draft.mode === 'dictation' && (
              <button className="btn small" type="button" onClick={() => setDraft({ mode: 'dictation', text: dropLastSentence(draft.text) })}>
                Letzten Satz löschen
              </button>
            )}
            <button className="btn small" type="button" onClick={() => (draft.mode === 'dictation' ? finishDictationRef.current(false) : setDraft(null))}>
              Verwerfen
            </button>
          </div>
        </div>
      )}
      {showPhone && <PhonePanel onClose={() => setShowPhone(false)} />}
      {webAgent && <WebAgentPanel initialUrl={webAgent.url} initialTask={webAgent.task} userName={settings.userName} onClose={() => setWebAgent(null)} />}
      {ytPanel && (
        <YouTubePanel
          initialMode={ytPanel}
          onClose={() => setYtPanel(null)}
          onDone={(msg) => {
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
          }}
        />
      )}
      {rulesOpen && <RulesPanel onClose={() => setRulesOpen(false)} />}
      {firstAidOpen && (
        <FirstAidPanel
          onClose={() => setFirstAidOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {knowledgeOpen && (
        <KnowledgePanel
          onClose={() => setKnowledgeOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {bahnOpen && (
        <BahnPanel
          onClose={() => setBahnOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {anatomyOpen && (
        <AnatomyPanel
          onClose={() => setAnatomyOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {harnessOpen && (
        <PhoneHarnessPanel
          onClose={() => setHarnessOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {prayerOpen && (
        <PrayerPanel
          settings={settings}
          onSave={(patch) => void saveSettings(patch)}
          onClose={() => setPrayerOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {careOpen && (
        <CareAgentsPanel
          initialTab={careTab}
          onClose={() => setCareOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {/* 1.3.0 (Phase 8): neue Panels */}
      {p8Panel === 'phone-setup' && (
        <PhoneSetupPanel onClose={() => setP8Panel(null)} say={p8Say} />
      )}
      {p8Panel === 'devices' && (
        <DevicesOverviewPanel onClose={() => setP8Panel(null)} onOpenPhoneSetup={() => openP8('phone-setup', 'handy')} />
      )}
      {p8Panel === 'learning3' && (
        <Learning3Panel
          onClose={() => setP8Panel(null)}
          say={p8Say}
          cards={reviewCards}
          onGrade={(cardId: string, grade: Grade) => {
            setReviewCards((cs) => {
              const next = cs.map((c) => (c.id === cardId ? gradeCard(c, grade) : c));
              try {
                localStorage.setItem('jarvis-review-cards', JSON.stringify(next));
              } catch {
                /* ignorieren */
              }
              return next;
            });
          }}
          knowledgeEntries={((): KnowledgeEntry[] => {
            const byTopic = new Map<string, KnowledgeEntry>();
            for (const c of reviewCards) {
              const e = byTopic.get(c.topic) ?? { topic: c.topic, sourceFile: 'Eigene Lernkarten', terms: [], cardIds: [] };
              e.terms.push(...c.front.split(/[^A-Za-zÄÖÜäöüß]+/).filter((w) => w.length > 4));
              e.cardIds = [...(e.cardIds ?? []), c.id];
              byTopic.set(c.topic, e);
            }
            return [...byTopic.values()];
          })()}
          studyTopics={((): { topic: string; facts: StudyFact[] }[] => {
            const byTopic = new Map<string, StudyFact[]>();
            for (const c of reviewCards) {
              const list = byTopic.get(c.topic) ?? [];
              list.push({ text: c.front + ' – ' + c.back, source: 'Eigene Lernkarte' });
              byTopic.set(c.topic, list);
            }
            return [...byTopic.entries()].map(([topic, facts]) => ({ topic, facts }));
          })()}
          studyTerms={reviewCards.slice(0, 10).map((c): TenTerm => ({ term: c.front.slice(0, 40), short: c.back.slice(0, 80), source: 'Eigene Lernkarte' }))}
          onSaveFlashcards={(suggestions: FlashcardSuggestion[]) => {
            setReviewCards((cs) => {
              const next = [...cs, ...suggestions.map((s2) => newCard({ topic: s2.topic, front: s2.front, back: s2.back }))];
              try {
                localStorage.setItem('jarvis-review-cards', JSON.stringify(next));
              } catch {
                /* ignorieren */
              }
              return next;
            });
            p8Chat('📚 ' + suggestions.length + ' Lernkarten aus dem Lernblatt gespeichert. Sie erscheinen jetzt bei „Lernen 3.0“ zur Wiederholung.');
          }}
        />
      )}
      {p8Panel === 'caresim' && <CareSimPanel onClose={() => setP8Panel(null)} say={p8Say} />}
      {p8Panel === 'cases' && (
        <CaseTrainingPanel
          onClose={() => setP8Panel(null)}
          say={p8Say}
          onOpenEmergencyGuide={() => {
            setP8Panel(null);
            setFirstAidOpen(true);
          }}
        />
      )}
      {p8Panel === 'content' && (
        <div className="card" style={{ padding: 12 }}>
          <ContentPanel
            initialIdeas={contentIdeas}
            onIdeasChange={(ideas) => {
              setContentIdeas(ideas);
              try {
                localStorage.setItem('jarvis-content-ideas', JSON.stringify(ideas));
              } catch {
                /* ignorieren */
              }
            }}
          />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {p8Panel === 'health' && (
        <div className="card" style={{ padding: 12 }}>
          <HealthPanel />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {p8Panel === 'security' && (
        <div className="card" style={{ padding: 12 }}>
          <SystemSecurityPanel
            onProbe={async () => {
              const r = await window.jarvis.securityProbe(anyApprovalPendingRef.current ? 1 : 0);
              if (!r.ok || !r.value) throw new Error(r.error ?? 'Die Prüfung ist fehlgeschlagen.');
              return r.value.report;
            }}
          />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {p8Panel === 'photos' && (
        <div className="card" style={{ padding: 12 }}>
          <PhotoPanel
            onScan={async (folder: string) => {
              const r = await window.jarvis.photosScan(folder);
              if (!r.ok || !r.value) throw new Error(r.error ?? 'Der Ordner konnte nicht gelesen werden.');
              return r.value;
            }}
          />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {p8Panel === 'solo' && (
        <div className="card" style={{ padding: 12 }}>
          <SoloPanel />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {p8Panel === 'home' && (
        <div className="card" style={{ padding: 12 }}>
          <HomePanel
            onProbe={async (devices) => {
              const r = await window.jarvis.homeProbe(devices);
              if (!r.ok || !r.value) throw new Error(r.error ?? 'Die Prüfung ist fehlgeschlagen.');
              return r.value.devices;
            }}
          />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {p8Panel === 'room' && (
        <div className="card" style={{ padding: 12 }}>
          <RoomPlannerPanel />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {p8Panel === 'usage' && (
        <div className="card" style={{ padding: 12 }}>
          <UsageStatsSection
            stats={usageStats}
            onTogglePanelHidden={(panelId: string) => {
              setUsageStats((s) => {
                const next = togglePanelHidden(s, panelId);
                try {
                  localStorage.setItem('jarvis-usage-v1', JSON.stringify(next));
                } catch {
                  /* ignorieren */
                }
                return next;
              });
            }}
          />
          <button className="btn small" onClick={() => setP8Panel(null)}>
            Schließen
          </button>
        </div>
      )}
      {functionsOpen && (
        <FunctionsPanel
          onClose={() => setFunctionsOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
          onOpenCamera={() => { setFunctionsOpen(false); setShowCamera(true); }}
          onOpenPhone={() => { setFunctionsOpen(false); setHarnessOpen(true); }}
          onOpenKnowledge={() => { setFunctionsOpen(false); setKnowledgeOpen(true); }}
          onOpenSettings={() => { setFunctionsOpen(false); setShowSettings('general'); }}
        />
      )}
      {teamOpen && (
        <TeamPanel
          initialGoal={teamGoal}
          onClose={() => setTeamOpen(false)}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            if (t.trim()) speaker.speak(t, voiceOpts(s));
          }}
          onReport={(msg) => {
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(msg.slice(0, 600), voiceOpts(s));
          }}
        />
      )}
      {mailbox && (
        <MailboxPanel
          view={mailbox.view}
          group={mailbox.group}
          onClose={() => setMailbox(null)}
          onResult={(msg) => {
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
          }}
        />
      )}
      {wiki && <WikiPanel key={`${wiki.term}:${wiki.hit?.title ?? ''}`} term={wiki.term} hit={wiki.hit} onClose={() => setWiki(null)} />}
      {reel && (
        <ReelPanel
          initialTemplate={reel.template}
          fileHint={reel.fileHint}
          onClose={() => setReel(null)}
          onDone={(msg) => {
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
          }}
        />
      )}
      {uiaCard && (
        <div className="card" role="dialog" aria-label="Klick-Freigabe">
          <strong>Freigabe-Karte: Klick</strong>
          <p>{uiaCard.card}</p>
          <button
            onClick={async () => {
              const r = await window.jarvis.uiaClick();
              setUiaCard(null);
              const msg = r.ok && r.value ? r.value.text : (r.error ?? 'Nicht ausgeführt: Der Klick hat nicht geklappt.');
              setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            }}
          >
            Ja, klicken
          </button>{' '}
          <button
            onClick={async () => {
              await window.jarvis.uiaCancel();
              setUiaCard(null);
              setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: 'Nicht ausgeführt: Klick abgebrochen.', createdAt: Date.now() }]);
            }}
          >
            Abbrechen
          </button>
        </div>
      )}
      {formCard && (
        <div className="card" role="dialog" aria-label="Formular-Freigabe">
          <strong>Freigabe-Karte: Formular vorbereiten</strong>
          <p style={{ whiteSpace: 'pre-wrap' }}>{formCard}</p>
          <button
            onClick={async () => {
              const r = await window.jarvis.webmodFormFill();
              setFormCard(null);
              const msg = r.ok && r.value ? r.value.text : (r.error ?? 'Nicht ausgeführt: Das Formular konnte nicht ausgefüllt werden.');
              setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            }}
          >
            Felder ausfüllen (nicht absenden)
          </button>{' '}
          <button
            onClick={async () => {
              await window.jarvis.webmodFormCancel();
              setFormCard(null);
            }}
          >
            Abbrechen
          </button>
        </div>
      )}
      {videoEdit && (
        <VideoPanel
          initialOp={videoEdit.op}
          initialRange={videoEdit.range}
          onClose={() => setVideoEdit(null)}
          onDone={(msg) => {
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
          }}
        />
      )}
      {transfer && (
        <TransferPanel
          initial={transfer.source}
          onClose={() => setTransfer(null)}
          onDone={(msg) => {
            setMessages((ms) => [...ms, { id: uid(), role: 'assistant', content: msg, createdAt: Date.now() }]);
            const s = settingsRef.current;
            if (s.autoSpeak) speaker.speak(msg, voiceOpts(s));
          }}
        />
      )}
      {qr && (
        <div className="qr-box" role="dialog" aria-label="QR-Code">
          <img src={qr.dataUrl} alt={`QR-Code für ${qr.text}`} />
          <small>{qr.text}</small>
          <button className="btn small" type="button" onClick={() => setQr(null)}>
            Schließen
          </button>
        </div>
      )}
      {showProgrammer && <ProgrammerPanel onClose={() => setShowProgrammer(false)} />}
      {showProjects && <ProjectsPanel onClose={() => setShowProjects(false)} onOpen={(u) => void window.jarvis.safeOpen(u)} />}
      {role && (
        <div className="role-chip" role="status">
          🎭 Rolle: {ROLES.find((r) => r.id === role)?.name}
          <button className="link" type="button" onClick={() => setRole(null)} title="Rolle beenden">
            ✕
          </button>
        </div>
      )}
      {interp && (
        <InterpreterPanel
          a={interp.a}
          b={interp.b}
          items={interp.items}
          busy={interp.busy}
          listening={state === 'listening'}
          onType={(t) => void translateRef.current(t)}
          onRepeat={(it) => speakInterp(it.dst, it.to)}
          onClose={() => stopInterpRef.current()}
        />
      )}
      {showLearning && (
        <LearningPanel
          onClose={() => {
            setShowLearning(false);
            learnDictation = false;
            learnLastSaid = '';
            setLearnStart(null); // sonst startet beim nächsten Öffnen der alte Befehl erneut
          }}
          start={learnStart}
          voiceRef={learnVoiceRef}
          onFirstAid={() => setFirstAidOpen(true)}
          onDictation={(on) => {
            learnDictation = on;
          }}
          say={(t) => {
            const s = settingsRef.current;
            speaker.stop();
            learnLastSaid = t;
            if (s.autoSpeak && t.trim()) speaker.speak(t, voiceOpts(s));
          }}
        />
      )}
      {showToolsAgent && <ToolsAgentPanel busy={busy} onClose={() => setShowToolsAgent(false)} onSend={(text) => void send(text)} />}

      {showSettings && (
        <SettingsPanel
          settings={settings}
          initialTab={showSettings}
          onChange={saveSettings}
          onClose={() => {
            setShowSettings(false);
            window.jarvis.getKeyStatus().then(setKeys);
            refreshAi();
            setCalRefresh((n) => n + 1);
          }}
          onClearHistory={clearHistory}
          onPreviewVoice={previewVoice}
          onTestVoice={(which) => {
            // V1: „Standardstimme testen“ → genau die Standardstimme
            const def = !which ? voiceCatalog.find((v) => v.id === settings.voiceDefault) : undefined;
            if (def) return previewVoice(def);
            speaker.speak(
              which === 'en'
                ? 'Good evening, sir. All systems are online, and I am at your service.'
                : which === 'de'
                  ? `Guten Abend, ${settings.userName}. Alle Systeme sind bereit. Womit kann ich dienen?`
                  : settings.speechLang === 'ru-RU'
                ? 'Здравствуйте! Я Джарвис, ваш личный помощник.'
                : settings.speechLang === 'fa-IR'
                  ? 'سلام! من جارویس هستم، دستیار شخصی شما.'
                  : settings.speechLang === 'tg-TJ'
                    ? 'Салом! Ман Ҷарвис, ёрдамчии шахсии шумо.'
                    : `Hallo ${settings.userName}, ich bin Jarvis, dein persönlicher Assistent.`,
              voiceOpts(settings)
            );
          }}
        />
      )}
    </div>
  );
}
