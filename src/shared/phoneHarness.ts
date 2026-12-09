/**
 * Phone-Harness-Modul für Habibi Jarvis.
 *
 * Reine Logik: keine Electron-/Node-Importe. Das eigentliche Ausführen
 * eines Befehls passiert über das injizierte `CommandRunner`-Interface
 * (im Main-Prozess wird das später mit `execFile` verbunden – niemals
 * mit Shell-Strings).
 *
 * Schutzregeln:
 * - Jede Aktion braucht eine Freigabe (Freigabekarte).
 * - Anrufe brauchen zwei getrennte Bestätigungen.
 * - Banking-, Passwort- und Bezahl-Apps sind blockiert.
 * - Passwort-/PIN-/TAN-Felder sind für Texteingaben blockiert.
 * - Not-Aus bricht alles ab und blockiert bis zum Zurücksetzen.
 * - Das Protokoll speichert keine Inhalte und keine Screenshots.
 */

// ---------------------------------------------------------------------------
// Grundtypen
// ---------------------------------------------------------------------------

export interface ScreenSize {
  width: number;
  height: number;
}

/** Redmi Note 14 5G: 1080 × 2400. */
export const DEFAULT_SCREEN: ScreenSize = { width: 1080, height: 2400 };

export type PhoneAction =
  | { kind: "tap"; x: number; y: number }
  | { kind: "type"; text: string; fieldLabel?: string; fieldType?: string }
  | { kind: "swipe"; x1: number; y1: number; x2: number; y2: number; durationMs?: number }
  | { kind: "openApp"; packageName: string; appName?: string; targetHint?: string }
  | { kind: "call"; number: string }
  | { kind: "screenshot" }
  | { kind: "back" }
  | { kind: "home" };

export interface ActionContext {
  /** Paket der App, die gerade auf dem Handy offen ist. */
  currentPackage?: string;
  /** Name der App, die gerade auf dem Handy offen ist. */
  currentAppName?: string;
  /** Beschriftung des Eingabefelds (für `type`). */
  fieldLabel?: string;
  /** Feldtyp, z. B. "password" (für `type`). */
  fieldType?: string;
}

/** Führt einen Befehl aus. Argumente immer als Array, nie als Shell-String. */
export interface CommandRunner {
  run(args: string[]): Promise<{ exitCode: number; stdout: string; stderr: string }>;
}

// ---------------------------------------------------------------------------
// Blocklist
// ---------------------------------------------------------------------------

/** Paket-Präfixe, die immer blockiert sind (Banking, Bezahlung, Passwörter). */
export const BLOCKED_PACKAGE_PREFIXES: readonly string[] = [
  // Banking (Deutschland + gängige internationale)
  "com.sparkasse",
  "de.sparkasse",
  "com.deutschebank",
  "de.deutschebank",
  "com.commerzbank",
  "de.commerzbank",
  "de.postbank",
  "com.postbank",
  "de.ing",
  "com.ing",
  "de.n26",
  "com.n26",
  "com.revolut",
  "de.dkb",
  "com.dkb",
  "com.targobank",
  "de.targobank",
  "com.comdirect",
  "de.comdirect",
  "com.hypovereinsbank",
  "com.santander",
  "de.santander",
  "com.bunq",
  "com.transferwise", // Wise
  "com.bitpanda",
  "com.coinbase",
  "com.binance",
  // Bezahlung / Wallets
  "com.paypal",
  "com.google.android.apps.walletnfcrel", // Google Wallet
  "com.samsung.android.spay",
  "com.amazon.mShop",
  // TAN-Apps
  "de.commerzbank.photoTAN",
  "com.ing.photoTAN",
  "de.santander.photoTAN",
  "de.dkb.photoTAN",
  // Passwort-Manager & Authenticator
  "com.onepassword",
  "com.agilebits.onepassword",
  "com.x8bit.bitwarden",
  "com.lastpass",
  "com.dashlane",
  "com.nordpass",
  "me.proton.pass",
  "com.keepass",
  "org.keepass",
  "com.google.android.apps.authenticator2", // Google Authenticator
  "com.azure.authenticator", // Microsoft Authenticator
  "com.authy",
  // Sicherheits-Einstellungen
  "com.android.settings.security",
  "com.miui.securitycenter",
];

/** Schlüsselwörter in Paketname oder App-Name, die eine Blockierung auslösen. */
export const BLOCKED_KEYWORDS: readonly string[] = [
  "bank",
  "sparkasse",
  "volksbank",
  "raiffeisen",
  "paypal",
  "wallet",
  "phototan",
  "pushtan",
  "tan-app",
  "password",
  "passwort",
  "keepass",
  "bitwarden",
  "1password",
  "lastpass",
  "dashlane",
  "nordpass",
  "authenticator",
  "authy",
  "bitcoin",
  "crypto",
  "krypto",
  "coinbase",
  "binance",
];

/** Muster für sensible Eingabefelder (Passwort, PIN, TAN …). */
const SENSITIVE_FIELD_PATTERN =
  /passwor[dt]|passwort|\bpin\b|photo.?tan|push.?tan|\btan\b|\botp\b|einmalcode|sicherheitscode|bestätigungscode|\bcvv\b|\bcvc\b|iban|kreditkarte|geheim|biometr|fingerabdruck|gesichtserkennung|entsperr|sicherheitsfrage/i;

/** Muster für Sicherheits-Einstellungen (PIN/Biometrie ändern). */
const SECURITY_SETTINGS_PATTERN =
  /sicherheit|\bpin\b|passwort|passwor[dt]|biometr|fingerabdruck|gesichtserkennung|entsperr|sperrbildschirm|bildschirmsperre/i;

/** Teure Sondernummern (Deutschland), die Jarvis nie anrufen darf. */
const PREMIUM_NUMBER_PATTERN = /^(0900|090|0137|01805|01806|01807|01808|01809|0190|0191)/;

export interface BlockCheck {
  blocked: boolean;
  /** Ehrliche deutsche Begründung, wenn blockiert. */
  reason?: string;
}

function packageMatchesBlocklist(packageName: string): boolean {
  const pkg = packageName.trim().toLowerCase();
  if (BLOCKED_PACKAGE_PREFIXES.some((prefix) => pkg.startsWith(prefix.toLowerCase()))) {
    return true;
  }
  return BLOCKED_KEYWORDS.some((keyword) => pkg.includes(keyword));
}

function appNameMatchesBlocklist(appName: string): boolean {
  const name = appName.trim().toLowerCase();
  return BLOCKED_KEYWORDS.some((keyword) => name.includes(keyword));
}

/**
 * Prüft, ob eine Aktion durch die Blocklist verweigert werden muss.
 * Die Prüfung läuft beim Vorschlagen UND noch einmal beim Ausführen.
 */
export function checkBlocked(action: PhoneAction, context: ActionContext = {}): BlockCheck {
  // Läuft auf dem Handy gerade eine blockierte App? Dann gar nichts tun.
  if (context.currentPackage && packageMatchesBlocklist(context.currentPackage)) {
    return {
      blocked: true,
      reason: `Auf dem Handy ist gerade eine geschützte App offen (${context.currentPackage}). Jarvis steuert Banking-, Bezahl- und Passwort-Apps nicht.`,
    };
  }
  if (context.currentAppName && appNameMatchesBlocklist(context.currentAppName)) {
    return {
      blocked: true,
      reason: `Auf dem Handy ist gerade eine geschützte App offen (${context.currentAppName}). Jarvis steuert Banking-, Bezahl- und Passwort-Apps nicht.`,
    };
  }

  switch (action.kind) {
    case "openApp": {
      if (packageMatchesBlocklist(action.packageName)) {
        return {
          blocked: true,
          reason: `Die App „${action.appName ?? action.packageName}" ist blockiert. Jarvis öffnet keine Banking-, Bezahl- oder Passwort-Apps.`,
        };
      }
      if (action.appName && appNameMatchesBlocklist(action.appName)) {
        return {
          blocked: true,
          reason: `Die App „${action.appName}" ist blockiert. Jarvis öffnet keine Banking-, Bezahl- oder Passwort-Apps.`,
        };
      }
      const isSettings =
        action.packageName.trim().toLowerCase() === "com.android.settings" ||
        action.packageName.toLowerCase().includes(".settings");
      const hint = action.targetHint ?? action.appName ?? "";
      if (isSettings && SECURITY_SETTINGS_PATTERN.test(hint)) {
        return {
          blocked: true,
          reason:
            "Sicherheits-Einstellungen (PIN, Passwort, Fingerabdruck) sind blockiert. Die änderst du nur selbst, direkt am Handy.",
        };
      }
      return { blocked: false };
    }
    case "type": {
      const fieldLabel = action.fieldLabel ?? context.fieldLabel ?? "";
      const fieldType = action.fieldType ?? context.fieldType ?? "";
      if (fieldType.toLowerCase() === "password" || SENSITIVE_FIELD_PATTERN.test(fieldLabel)) {
        return {
          blocked: true,
          reason:
            "Dieses Feld sieht nach Passwort, PIN oder TAN aus. In solche Felder schreibt Jarvis nichts – das tippst du selbst.",
        };
      }
      return { blocked: false };
    }
    case "call": {
      const digits = action.number.replace(/[^0-9+]/g, "").replace(/^\+49/, "0");
      if (PREMIUM_NUMBER_PATTERN.test(digits)) {
        return {
          blocked: true,
          reason: "Das ist eine teure Sondernummer. Jarvis ruft keine Sondernummern an.",
        };
      }
      if (digits === "110" || digits === "112") {
        return {
          blocked: true,
          reason:
            "Notrufnummern wählt Jarvis nicht automatisch. Bitte selbst anrufen – so geht es am schnellsten und sichersten.",
        };
      }
      return { blocked: false };
    }
    default:
      return { blocked: false };
  }
}

// ---------------------------------------------------------------------------
// Validierung
// ---------------------------------------------------------------------------

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

const PACKAGE_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;

export function isValidPackageName(packageName: string): boolean {
  return PACKAGE_PATTERN.test(packageName.trim());
}

export function isValidPhoneNumber(number: string): boolean {
  const trimmed = number.trim();
  if (!/^\+?[0-9\s\-()]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/[^0-9]/g, "");
  return digits.length >= 6 && digits.length <= 15;
}

function checkCoordinate(name: string, value: number, max: number, errors: string[]): void {
  if (!Number.isInteger(value) || value < 0 || value > max) {
    errors.push(`${name} (${value}) liegt außerhalb des Bildschirms (erlaubt: 0–${max}).`);
  }
}

export function validateAction(action: PhoneAction, screen: ScreenSize = DEFAULT_SCREEN): ValidationResult {
  const errors: string[] = [];
  switch (action.kind) {
    case "tap":
      checkCoordinate("x", action.x, screen.width, errors);
      checkCoordinate("y", action.y, screen.height, errors);
      break;
    case "swipe":
      checkCoordinate("x1", action.x1, screen.width, errors);
      checkCoordinate("y1", action.y1, screen.height, errors);
      checkCoordinate("x2", action.x2, screen.width, errors);
      checkCoordinate("y2", action.y2, screen.height, errors);
      if (action.durationMs !== undefined && (action.durationMs < 50 || action.durationMs > 5000)) {
        errors.push("Die Wisch-Dauer muss zwischen 50 und 5000 Millisekunden liegen.");
      }
      break;
    case "type":
      if (action.text.length === 0) errors.push("Der Text ist leer.");
      if (action.text.length > 500) errors.push("Der Text ist zu lang (höchstens 500 Zeichen).");
      if (/[\u0000-\u001F\u007F]/.test(action.text)) {
        errors.push("Der Text enthält Steuerzeichen und wird nicht gesendet.");
      }
      break;
    case "openApp":
      if (!isValidPackageName(action.packageName)) {
        errors.push(`„${action.packageName}" ist kein gültiger Paketname.`);
      }
      break;
    case "call":
      if (!isValidPhoneNumber(action.number)) {
        errors.push(`„${action.number}" ist keine gültige Telefonnummer.`);
      }
      break;
    case "screenshot":
    case "back":
    case "home":
      break;
  }
  return { ok: errors.length === 0, errors };
}

// ---------------------------------------------------------------------------
// Befehls-Bau (Argument-Listen, keine Shell-Strings)
// ---------------------------------------------------------------------------

/** Kodiert Text für `adb shell input text` (Leerzeichen → %s, Sonderzeichen escaped). */
export function encodeAdbText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/ /g, "%s")
    .replace(/([&|;<>()$`"'!#~*?[\]{}])/g, "\\$1");
}

/**
 * Baut die ADB-Argument-Liste für eine Aktion.
 * Wirft einen Fehler, wenn die Aktion ungültig ist – der Aufrufer muss
 * vorher validieren (der Controller tut das immer).
 */
export function buildCommand(action: PhoneAction, screen: ScreenSize = DEFAULT_SCREEN): string[] {
  const validation = validateAction(action, screen);
  if (!validation.ok) {
    throw new Error(validation.errors.join(" "));
  }
  switch (action.kind) {
    case "tap":
      return ["adb", "shell", "input", "tap", String(action.x), String(action.y)];
    case "type":
      return ["adb", "shell", "input", "text", encodeAdbText(action.text)];
    case "swipe":
      return [
        "adb",
        "shell",
        "input",
        "swipe",
        String(action.x1),
        String(action.y1),
        String(action.x2),
        String(action.y2),
        String(action.durationMs ?? 300),
      ];
    case "openApp":
      return [
        "adb",
        "shell",
        "monkey",
        "-p",
        action.packageName.trim(),
        "-c",
        "android.intent.category.LAUNCHER",
        "1",
      ];
    case "call": {
      const normalized = action.number.replace(/[\s\-()]/g, "");
      return ["adb", "shell", "am", "start", "-a", "android.intent.action.CALL", "-d", `tel:${normalized}`];
    }
    case "screenshot":
      return ["adb", "exec-out", "screencap", "-p"];
    case "back":
      return ["adb", "shell", "input", "keyevent", "4"];
    case "home":
      return ["adb", "shell", "input", "keyevent", "3"];
  }
}

// ---------------------------------------------------------------------------
// Beschreibungen (Freigabekarte + Protokoll)
// ---------------------------------------------------------------------------

/** Maskiert eine Telefonnummer fürs Protokoll: nur die letzten 2 Ziffern bleiben. */
export function maskPhoneNumber(number: string): string {
  const digits = number.replace(/[^0-9]/g, "");
  if (digits.length <= 2) return "***";
  return `***${digits.slice(-2)}`;
}

/**
 * Menschliche Beschreibung für die Freigabekarte.
 * Darf den zu tippenden Text zeigen (Alex muss ihn vor der Freigabe sehen),
 * wird aber so nie ins Protokoll geschrieben.
 */
export function describeAction(action: PhoneAction): string {
  switch (action.kind) {
    case "tap":
      return `Auf den Bildschirm tippen (Position ${action.x}, ${action.y})`;
    case "type":
      return `Text eingeben: „${action.text.length > 60 ? `${action.text.slice(0, 60)}…` : action.text}"`;
    case "swipe":
      return `Wischen von (${action.x1}, ${action.y1}) nach (${action.x2}, ${action.y2})`;
    case "openApp":
      return `App öffnen: ${action.appName ?? action.packageName}`;
    case "call":
      return `Anrufen: ${action.number}`;
    case "screenshot":
      return "Screenshot vom Handy-Bildschirm machen (wird nicht gespeichert)";
    case "back":
      return "Zurück-Taste drücken";
    case "home":
      return "Zum Startbildschirm gehen";
  }
}

/**
 * Protokoll-Zusammenfassung OHNE Inhalte:
 * kein getippter Text, keine vollständige Nummer, kein Screenshot-Inhalt.
 */
export function logSummary(action: PhoneAction): string {
  switch (action.kind) {
    case "tap":
      return `Tippen auf (${action.x}, ${action.y})`;
    case "type":
      return `Text eingegeben (${action.text.length} Zeichen, Inhalt nicht gespeichert)`;
    case "swipe":
      return `Wischen von (${action.x1}, ${action.y1}) nach (${action.x2}, ${action.y2})`;
    case "openApp":
      return `App geöffnet: ${action.packageName}`;
    case "call":
      return `Anruf: ${maskPhoneNumber(action.number)}`;
    case "screenshot":
      return "Screenshot gemacht (nicht gespeichert)";
    case "back":
      return "Zurück-Taste";
    case "home":
      return "Startbildschirm";
  }
}

// ---------------------------------------------------------------------------
// Aktionsprotokoll (Ring-Puffer, ohne Inhalte)
// ---------------------------------------------------------------------------

export type LogResult = "ausgefuehrt" | "fehlgeschlagen" | "blockiert" | "abgebrochen" | "freigegeben" | "vorgeschlagen";

export interface LogEntry {
  timestamp: string; // ISO-Zeit
  actionKind: PhoneAction["kind"];
  summary: string;
  result: LogResult;
  detail?: string;
}

export class ActionLog {
  private entries: LogEntry[] = [];

  constructor(private readonly capacity: number = 200) {}

  add(entry: LogEntry): void {
    this.entries.push(entry);
    while (this.entries.length > this.capacity) {
      this.entries.shift();
    }
  }

  all(): LogEntry[] {
    return [...this.entries];
  }

  get size(): number {
    return this.entries.length;
  }

  exportText(): string {
    if (this.entries.length === 0) return "Noch keine Handy-Aktionen im Protokoll.";
    return this.entries
      .map((e) => `[${e.timestamp}] ${e.summary} → ${e.result}${e.detail ? ` (${e.detail})` : ""}`)
      .join("\n");
  }
}

// ---------------------------------------------------------------------------
// Verbindungs-Prüfung (adb devices)
// ---------------------------------------------------------------------------

export type ConnectionStatus = "verbunden" | "unauthorized" | "offline" | "nicht-gefunden" | "mehrere";

export interface AdbDevice {
  serial: string;
  state: string;
}

export interface ConnectionCheck {
  status: ConnectionStatus;
  devices: AdbDevice[];
  /** Ehrliche deutsche Statusmeldung für Alex. */
  message: string;
  /** Konkreter nächster Schritt. */
  hint: string;
}

export function parseAdbDevices(output: string): ConnectionCheck {
  const devices: AdbDevice[] = [];
  for (const rawLine of output.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === "" || line.startsWith("List of devices")) continue;
    if (line.startsWith("*")) continue; // Daemon-Meldungen
    const parts = line.split(/\s+/);
    if (parts.length >= 2) {
      devices.push({ serial: parts[0], state: parts[1] });
    }
  }

  if (devices.length === 0) {
    return {
      status: "nicht-gefunden",
      devices,
      message: "Handy nicht gefunden.",
      hint: "USB-Debugging an? Kabel angeschlossen? Handy entsperrt? Dann noch einmal prüfen.",
    };
  }
  if (devices.length > 1) {
    return {
      status: "mehrere",
      devices,
      message: "Mehrere Geräte gefunden. Jarvis steuert nur ein Handy.",
      hint: "Bitte nur das Redmi-Handy verbunden lassen und die anderen Geräte trennen.",
    };
  }

  const device = devices[0];
  switch (device.state) {
    case "device":
      return {
        status: "verbunden",
        devices,
        message: "Handy verbunden und bereit.",
        hint: "Handy entsperrt lassen, damit Jarvis tippen kann.",
      };
    case "unauthorized":
      return {
        status: "unauthorized",
        devices,
        message: "Handy gefunden, aber noch nicht erlaubt.",
        hint: "Auf dem Handy den RSA-Fingerabdruck bestätigen („Von diesem Computer immer zulassen“ anhaken).",
      };
    case "offline":
      return {
        status: "offline",
        devices,
        message: "Handy ist offline.",
        hint: "Kabel kurz abziehen und wieder einstecken oder Handy neu entsperren. Bei WLAN: gleiches WLAN wie der Laptop?",
      };
    default:
      return {
        status: "nicht-gefunden",
        devices,
        message: `Handy meldet den unbekannten Zustand „${device.state}“.`,
        hint: "Handy entsperren, Kabel prüfen und noch einmal versuchen.",
      };
  }
}

// ---------------------------------------------------------------------------
// Freigabe-Zustandsmaschine (Controller)
// ---------------------------------------------------------------------------

export type ProposalStatus =
  | "vorgeschlagen"
  | "anruf-vorbereitet" // erste von zwei Anruf-Bestätigungen ist da
  | "freigegeben"
  | "ausgefuehrt"
  | "abgebrochen"
  | "blockiert";

export interface Proposal {
  id: string;
  action: PhoneAction;
  status: ProposalStatus;
  createdAt: string;
  /** Begründung bei Blockierung/Fehler. */
  reason?: string;
  /** Ergebnis-Meldung nach dem Ausführen. */
  resultMessage?: string;
}

export interface ExecuteResult {
  ok: boolean;
  message: string;
  /** Nur bei Screenshot: Größe in Zeichen. Der Inhalt wird nie gespeichert. */
  screenshotSize?: number;
}

export interface ControllerOptions {
  runner: CommandRunner;
  screen?: ScreenSize;
  logCapacity?: number;
  now?: () => Date;
}

export class PhoneHarnessController {
  private readonly runner: CommandRunner;
  private readonly screen: ScreenSize;
  private readonly now: () => Date;
  private proposals = new Map<string, Proposal>();
  private counter = 0;
  private emergencyStopped = false;
  readonly log: ActionLog;

  constructor(options: ControllerOptions) {
    this.runner = options.runner;
    this.screen = options.screen ?? DEFAULT_SCREEN;
    this.now = options.now ?? (() => new Date());
    this.log = new ActionLog(options.logCapacity ?? 200);
  }

  private timestamp(): string {
    return this.now().toISOString();
  }

  private addLog(action: PhoneAction, result: LogResult, detail?: string): void {
    this.log.add({
      timestamp: this.timestamp(),
      actionKind: action.kind,
      summary: logSummary(action),
      result,
      detail,
    });
  }

  isEmergencyStopped(): boolean {
    return this.emergencyStopped;
  }

  getProposal(id: string): Proposal | undefined {
    return this.proposals.get(id);
  }

  /**
   * Schlägt eine Aktion vor. Blockierte/ungültige Aktionen werden sofort
   * als „blockiert“ markiert und können nie freigegeben werden.
   */
  propose(action: PhoneAction, context: ActionContext = {}): Proposal {
    const id = `aktion-${++this.counter}`;
    const proposal: Proposal = {
      id,
      action,
      status: "vorgeschlagen",
      createdAt: this.timestamp(),
    };

    if (this.emergencyStopped) {
      proposal.status = "blockiert";
      proposal.reason = "Not-Aus ist aktiv. Erst den Not-Aus zurücksetzen, dann geht es weiter.";
      this.addLog(action, "blockiert", "Not-Aus aktiv");
      this.proposals.set(id, proposal);
      return proposal;
    }

    const block = checkBlocked(action, context);
    if (block.blocked) {
      proposal.status = "blockiert";
      proposal.reason = block.reason;
      this.addLog(action, "blockiert", block.reason);
      this.proposals.set(id, proposal);
      return proposal;
    }

    const validation = validateAction(action, this.screen);
    if (!validation.ok) {
      proposal.status = "blockiert";
      proposal.reason = validation.errors.join(" ");
      this.addLog(action, "blockiert", proposal.reason);
      this.proposals.set(id, proposal);
      return proposal;
    }

    this.addLog(action, "vorgeschlagen");
    this.proposals.set(id, proposal);
    return proposal;
  }

  /**
   * Die Beschriftung des Bestätigungs-Knopfs für die Freigabekarte.
   * Anrufe: erst „Anruf vorbereiten“, dann „Ja, wirklich anrufen“.
   */
  confirmationLabel(proposal: Proposal): string {
    if (proposal.action.kind === "call") {
      return proposal.status === "anruf-vorbereitet" ? "Ja, wirklich anrufen" : "Anruf vorbereiten";
    }
    return "Freigeben";
  }

  /**
   * Freigabe erteilen. Normale Aktionen: ein Klick genügt.
   * Anrufe: erster Klick → „anruf-vorbereitet“, zweiter Klick → „freigegeben“.
   */
  approve(id: string): Proposal {
    const proposal = this.requireProposal(id);
    if (this.emergencyStopped) {
      proposal.status = "abgebrochen";
      proposal.reason = "Not-Aus ist aktiv. Die Aktion wurde abgebrochen.";
      this.addLog(proposal.action, "abgebrochen", "Not-Aus aktiv");
      return proposal;
    }
    if (proposal.action.kind === "call" && proposal.status === "vorgeschlagen") {
      proposal.status = "anruf-vorbereitet";
      this.addLog(proposal.action, "freigegeben", "Anruf vorbereitet, zweite Bestätigung fehlt");
      return proposal;
    }
    if (proposal.status === "vorgeschlagen" || proposal.status === "anruf-vorbereitet") {
      proposal.status = "freigegeben";
      this.addLog(proposal.action, "freigegeben");
      return proposal;
    }
    return proposal; // blockiert/ausgeführt/abgebrochen: nichts zu tun
  }

  /** Aktion ablehnen/abbrechen (vor dem Ausführen). */
  abort(id: string): Proposal {
    const proposal = this.requireProposal(id);
    if (proposal.status === "vorgeschlagen" || proposal.status === "anruf-vorbereitet" || proposal.status === "freigegeben") {
      proposal.status = "abgebrochen";
      this.addLog(proposal.action, "abgebrochen", "Von Alex abgebrochen");
    }
    return proposal;
  }

  /**
   * Führt eine freigegebene Aktion aus. Prüft Blocklist und Not-Aus
   * noch einmal direkt vor dem Ausführen.
   */
  async execute(id: string, context: ActionContext = {}): Promise<ExecuteResult> {
    const proposal = this.requireProposal(id);

    if (this.emergencyStopped) {
      proposal.status = "abgebrochen";
      proposal.reason = "Not-Aus ist aktiv. Nichts wurde ausgeführt.";
      this.addLog(proposal.action, "abgebrochen", "Not-Aus aktiv");
      return { ok: false, message: proposal.reason };
    }
    if (proposal.status !== "freigegeben") {
      const message =
        proposal.action.kind === "call" && proposal.status === "anruf-vorbereitet"
          ? "Der Anruf ist nur vorbereitet. Bitte noch einmal mit „Ja, wirklich anrufen“ bestätigen."
          : "Diese Aktion ist nicht freigegeben und wird nicht ausgeführt.";
      return { ok: false, message };
    }

    const block = checkBlocked(proposal.action, context);
    if (block.blocked) {
      proposal.status = "blockiert";
      proposal.reason = block.reason;
      this.addLog(proposal.action, "blockiert", block.reason);
      return { ok: false, message: block.reason ?? "Aktion blockiert." };
    }

    let args: string[];
    try {
      args = buildCommand(proposal.action, this.screen);
    } catch (error) {
      proposal.status = "blockiert";
      proposal.reason = error instanceof Error ? error.message : "Ungültige Aktion.";
      this.addLog(proposal.action, "blockiert", proposal.reason);
      return { ok: false, message: proposal.reason };
    }

    const result = await this.runner.run(args);
    if (result.exitCode !== 0) {
      proposal.status = "abgebrochen";
      proposal.resultMessage = "Das Handy hat die Aktion nicht ausgeführt. Ist das Handy noch verbunden und entsperrt?";
      this.addLog(proposal.action, "fehlgeschlagen", `Exit-Code ${result.exitCode}`);
      return { ok: false, message: proposal.resultMessage };
    }

    proposal.status = "ausgefuehrt";
    proposal.resultMessage = "Erledigt.";
    this.addLog(proposal.action, "ausgefuehrt");

    if (proposal.action.kind === "screenshot") {
      // Inhalt wird bewusst NICHT gespeichert – nur die Größe geht zurück,
      // der Main-Prozess zeigt das Bild direkt an und verwirft es danach.
      return { ok: true, message: "Screenshot gemacht (wird nicht gespeichert).", screenshotSize: result.stdout.length };
    }
    return { ok: true, message: "Erledigt." };
  }

  /**
   * Not-Aus: bricht alle offenen Aktionen ab und blockiert neue,
   * bis `resetEmergencyStop()` aufgerufen wird.
   */
  emergencyStop(): void {
    this.emergencyStopped = true;
    for (const proposal of this.proposals.values()) {
      if (
        proposal.status === "vorgeschlagen" ||
        proposal.status === "anruf-vorbereitet" ||
        proposal.status === "freigegeben"
      ) {
        proposal.status = "abgebrochen";
        proposal.reason = "Durch Not-Aus abgebrochen.";
        this.addLog(proposal.action, "abgebrochen", "Not-Aus");
      }
    }
  }

  resetEmergencyStop(): void {
    this.emergencyStopped = false;
  }

  /** Fragt `adb devices` ab und wertet die Ausgabe aus. */
  async checkConnection(): Promise<ConnectionCheck> {
    const result = await this.runner.run(["adb", "devices"]);
    if (result.exitCode !== 0) {
      return {
        status: "nicht-gefunden",
        devices: [],
        message: "Die Handy-Prüfung ist fehlgeschlagen.",
        hint: "Ist ADB auf dem Laptop eingerichtet? Jarvis richtet das beim ersten Start ein – sonst Muse fragen.",
      };
    }
    return parseAdbDevices(result.stdout);
  }

  private requireProposal(id: string): Proposal {
    const proposal = this.proposals.get(id);
    if (!proposal) {
      throw new Error(`Unbekannte Aktion: ${id}`);
    }
    return proposal;
  }
}
