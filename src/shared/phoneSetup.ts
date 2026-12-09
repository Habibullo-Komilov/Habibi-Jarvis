/**
 * Geführter Handy-Einrichtungs-Assistent (Phase 8, v1.3.0) für Habibi Jarvis.
 * Alex hat die Handy-Steuerung (ADB) noch nicht eingerichtet – dieser
 * Assistent führt ihn Schritt für Schritt durch die Einrichtung: ein Schritt
 * pro Karte, jede Karte mit eigener Prüfen-Aktion. Ehrlichkeits-Regel:
 * Ein Schritt gilt nur als erledigt, wenn eine echte Probe (adb-Ausgabe,
 * Test-Ergebnis) das belegt. Was sich nicht prüfen lässt (z. B.
 * Entwickleroptionen ohne Verbindung), wird ehrlich als „noch nicht
 * prüfbar“ beschrieben statt als Erfolg verkauft. Reine Logik ohne
 * Framework-Importe; die App liefert die Proben, der Renderer zeigt die
 * Karten und löst über `checkAction` echte Prüfungen aus.
 */

export type PhoneSetupStepId =
  | 'developer-options'
  | 'usb-debugging'
  | 'connect'
  | 'test';

export interface PhoneSetupStep {
  id: PhoneSetupStepId;
  title: string;
  icon: string;
  /** Deutsche Anleitung, ein Punkt pro Zeile – Schritt für Schritt am Handy. */
  instructions: string[];
  /** ID der Prüfen-Aktion, die der Renderer auslösen kann (z. B. 'check-connect'). */
  checkAction: string;
  /** Beschriftung des Prüfen-Knopfs. */
  checkLabel: string;
}

/** Zustand eines Geräts in der Ausgabe von `adb devices`. */
export type AdbDeviceState = 'device' | 'unauthorized' | 'offline' | 'unknown';

export interface AdbDeviceInfo {
  /** Seriennummer bzw. Adresse (z. B. „192.168.1.20:5555“ bei WLAN). */
  serial: string;
  state: AdbDeviceState;
  /** Roher Zustandstext aus der adb-Ausgabe (z. B. „no permissions“). */
  rawState: string;
  /** Modellname, falls `adb devices -l` ihn liefert. */
  model?: string;
  /** true, wenn das Gerät per WLAN (IP:Port) verbunden ist. */
  viaWifi: boolean;
}

/** Echte Prüfdaten, die die App (Main-Prozess) an die Logik liefert. */
export interface PhoneSetupProbe {
  /** Wurde adb überhaupt gefunden/ausgeführt? */
  adbFound: boolean;
  devices: AdbDeviceInfo[];
  /** Ergebnis des Uhr-App-Tests (nur gesetzt, wenn der Test wirklich lief). */
  clockTestOk?: boolean;
  /** Akkustand in Prozent, falls ausgelesen. */
  batteryLevel?: number | null;
}

export interface PhoneSetupState {
  /** Schritte, die per Probe als erledigt belegt sind. */
  completed: PhoneSetupStepId[];
  /** Letzte Probe (null = noch nie geprüft). */
  probe: PhoneSetupProbe | null;
}

export interface StepEvaluation {
  done: boolean;
  /** Ehrlicher deutscher Kurztext: was die Prüfung wirklich ergeben hat. */
  message: string;
  /** Nächster konkreter Handgriff für Alex. */
  nextHint: string;
}

export type PhoneConnectionState =
  | 'connected'
  | 'unauthorized'
  | 'offline'
  | 'not-connected'
  | 'unknown';

export interface PhoneCapability {
  id: string;
  label: string;
  icon: string;
  /** Nur true, wenn die Verbindung die Fähigkeit wirklich hergibt. */
  available: boolean;
  /** Ehrlicher deutscher Status-Text. */
  detail: string;
  /** Braucht diese Aktion eine Freigabe-Karte, bevor sie ausgeführt wird? */
  requiresApproval: boolean;
  /** Anrufe brauchen zusätzlich eine zweite Bestätigung. */
  doubleConfirm: boolean;
}

/**
 * Die vier Einrichtungs-Schritte in fester Reihenfolge.
 * Anleitungen sind für Android allgemein und für Redmi/Xiaomi (MIUI/HyperOS)
 * konkret benannt, weil dort die Menüs anders heißen.
 */
export function setupSteps(): PhoneSetupStep[] {
  return [
    {
      id: 'developer-options',
      title: 'Entwickleroptionen aktivieren',
      icon: '🛠️',
      instructions: [
        'Öffne auf dem Handy die Einstellungen.',
        'Tippe auf „Über das Telefon“ (Redmi/Xiaomi: „Mein Gerät“ → „Alle Spezifikationen“).',
        'Tippe 7-mal schnell hintereinander auf „Build-Nummer“ (Redmi: „MIUI-Version“ bzw. „HyperOS-Version“).',
        'Gib deine PIN ein, falls das Handy danach fragt.',
        'Es erscheint „Du bist jetzt Entwickler!“ – dann bist du hier fertig.',
      ],
      checkAction: 'check-developer-options',
      checkLabel: 'Prüfen',
    },
    {
      id: 'usb-debugging',
      title: 'USB-Debugging einschalten',
      icon: '🔌',
      instructions: [
        'Gehe zurück in die Einstellungen und öffne „System“ → „Entwickleroptionen“ (Redmi: „Weitere Einstellungen“ → „Entwickleroptionen“).',
        'Schalte „USB-Debugging“ ein und bestätige die Warnung mit „OK“.',
        'Redmi/Xiaomi: Schalte zusätzlich „USB-Debugging (Sicherheitseinstellungen)“ ein, sonst gehen Tippen und Wischen später nicht.',
        'Optional für WLAN statt Kabel: Schalte auch „Drahtloses Debugging“ ein.',
      ],
      checkAction: 'check-usb-debugging',
      checkLabel: 'Prüfen',
    },
    {
      id: 'connect',
      title: 'Handy mit dem Laptop verbinden',
      icon: '📱',
      instructions: [
        'Per Kabel: Handy mit USB-Kabel an den Laptop anschließen und auf dem Handy „Dateiübertragung“ wählen.',
        'Auf dem Handy erscheint „USB-Debugging zulassen?“ – tippe auf „Immer von diesem Computer zulassen“ und dann „Zulassen“.',
        'Per WLAN (ab Android 11): In den Entwickleroptionen „Drahtloses Debugging“ öffnen und „Gerät mit Kopplungscode koppeln“ wählen.',
        'Drücke danach hier auf „Prüfen“ – Jarvis schaut ehrlich nach, ob das Handy da ist.',
      ],
      checkAction: 'check-connect',
      checkLabel: 'Verbindung prüfen',
    },
    {
      id: 'test',
      title: 'Test: Uhr-App öffnen',
      icon: '🕐',
      instructions: [
        'Jarvis öffnet jetzt als Test die Uhr-App auf deinem Handy.',
        'Das passiert nur nach deiner Freigabe auf der Karte – nichts läuft ohne dein OK.',
        'Wenn sich die Uhr-App öffnet, ist die Einrichtung geschafft.',
      ],
      checkAction: 'check-test',
      checkLabel: 'Test starten',
    },
  ];
}

const KNOWN_STATES: Record<string, AdbDeviceState> = {
  device: 'device',
  unauthorized: 'unauthorized',
  offline: 'offline',
};

/**
 * Parst die echte Ausgabe von `adb devices` (auch `adb devices -l`).
 * Erwartetes Format pro Zeile: „<Seriennummer>\t<Zustand>“ plus bei `-l`
 * weitere Felder wie „model:Redmi_Note_13“. Kopfzeile („List of devices
 * attached“), Leerzeilen und Daemon-Meldungen („* daemon …“) werden
 * übersprungen. Unbekannte Zustände (z. B. „recovery“, „no permissions“)
 * bleiben ehrlich als 'unknown' mit Rohtext erhalten.
 */
export function parseAdbDevices(output: string): AdbDeviceInfo[] {
  const devices: AdbDeviceInfo[] = [];
  for (const rawLine of (output ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith('List of devices')) continue;
    if (line.startsWith('*')) continue; // Daemon-Meldungen
    const parts = line.split(/\s+/);
    const serial = parts[0] ?? '';
    if (!serial) continue;
    // Zustandsfeld: erstes Feld nach der Seriennummer, das kein key:value ist.
    let rawState = '';
    let model: string | undefined;
    for (const part of parts.slice(1)) {
      const kv = part.match(/^([a-z_]+):(.+)$/i);
      if (kv) {
        if (kv[1]!.toLowerCase() === 'model') model = kv[2]!.replace(/_/g, ' ');
        continue;
      }
      rawState = rawState ? `${rawState} ${part}` : part;
    }
    if (!rawState) continue; // Zeile ohne Zustand ist kein Geräte-Eintrag
    const state = KNOWN_STATES[rawState.toLowerCase()] ?? 'unknown';
    devices.push({
      serial,
      state,
      rawState,
      ...(model ? { model } : {}),
      viaWifi: /^\d{1,3}(\.\d{1,3}){3}:\d+$/.test(serial),
    });
  }
  return devices;
}

/** Leitet den Verbindungszustand ehrlich aus einer Probe ab. */
export function connectionStateFromProbe(
  probe: PhoneSetupProbe | null,
): PhoneConnectionState {
  if (!probe || !probe.adbFound) return 'unknown';
  if (probe.devices.some((d) => d.state === 'device')) return 'connected';
  if (probe.devices.some((d) => d.state === 'unauthorized')) return 'unauthorized';
  if (probe.devices.some((d) => d.state === 'offline')) return 'offline';
  if (probe.devices.length > 0) return 'unknown';
  return 'not-connected';
}

function firstDevice(probe: PhoneSetupProbe, state: AdbDeviceState): AdbDeviceInfo | undefined {
  return probe.devices.find((d) => d.state === state);
}

function deviceLabel(d: AdbDeviceInfo): string {
  return d.model ? `${d.model} (${d.serial})` : d.serial;
}

/**
 * Bewertet einen Einrichtungs-Schritt ehrlich aus einer echten Probe.
 * `done` ist nur true, wenn die Probe den Schritt wirklich belegt:
 * - Entwickleroptionen lassen sich ohne Verbindung nicht direkt sehen;
 *   sieht adb irgendein Gerät (auch „unauthorized“), müssen sie an sein.
 * - USB-Debugging/Verbindung sind erst mit Zustand „device“ erledigt.
 * - Der Test-Schritt braucht ein echtes Uhr-App-Testergebnis.
 */
export function evaluateStep(
  stepId: PhoneSetupStepId,
  probe: PhoneSetupProbe | null,
): StepEvaluation {
  if (!probe || !probe.adbFound) {
    return {
      done: false,
      message:
        'Prüfung noch nicht möglich: adb wurde auf dem Laptop nicht gefunden oder die Prüfung lief noch nicht.',
      nextHint:
        'Drücke auf „Prüfen“. Bleibt die Meldung, starte Jarvis neu – dann sucht er adb erneut.',
    };
  }

  const ready = firstDevice(probe, 'device');
  const unauthorized = firstDevice(probe, 'unauthorized');
  const offline = firstDevice(probe, 'offline');

  switch (stepId) {
    case 'developer-options': {
      if (probe.devices.length > 0) {
        const seen = probe.devices[0]!;
        return {
          done: true,
          message: `Erledigt: Der Laptop sieht dein Handy (${deviceLabel(seen)}) – die Entwickleroptionen sind also aktiv.`,
          nextHint: 'Weiter zum nächsten Schritt: USB-Debugging einschalten.',
        };
      }
      return {
        done: false,
        message:
          'Noch nicht prüfbar: Der Laptop sieht noch kein Handy. Ob die Entwickleroptionen an sind, kann ich erst sehen, wenn das Handy angeschlossen ist.',
        nextHint:
          'Mach die Schritte auf dem Handy (7-mal auf die Build-Nummer tippen), schließe das Handy an und prüfe dann erneut.',
      };
    }
    case 'usb-debugging': {
      if (ready) {
        return {
          done: true,
          message: `Erledigt: USB-Debugging läuft – ${deviceLabel(ready)} ist bereit verbunden.`,
          nextHint: 'Weiter: Verbindung steht, jetzt kommt der Uhr-App-Test.',
        };
      }
      if (unauthorized) {
        return {
          done: false,
          message: `Fast geschafft: Das Handy (${deviceLabel(unauthorized)}) ist da, wartet aber noch auf deine Erlaubnis („unauthorized“).`,
          nextHint:
            'Schau aufs Handy: Tippe bei „USB-Debugging zulassen?“ auf „Immer von diesem Computer zulassen“ und „Zulassen“, dann prüfe erneut.',
        };
      }
      if (offline) {
        return {
          done: false,
          message: `Das Handy (${deviceLabel(offline)}) wird gesehen, ist aber „offline“ – die Verbindung hängt.`,
          nextHint:
            'Kabel kurz abziehen und wieder einstecken (oder WLAN-Debugging neu koppeln), dann erneut prüfen.',
        };
      }
      return {
        done: false,
        message: 'Noch nicht erledigt: Der Laptop sieht kein Handy mit aktivem USB-Debugging.',
        nextHint:
          'Schalte in den Entwickleroptionen „USB-Debugging“ ein (Redmi: auch „USB-Debugging (Sicherheitseinstellungen)“) und schließe das Handy an.',
      };
    }
    case 'connect': {
      if (ready) {
        return {
          done: true,
          message: `Verbunden: ${deviceLabel(ready)} ist ${ready.viaWifi ? 'per WLAN' : 'per Kabel'} bereit.`,
          nextHint: 'Jetzt der letzte Schritt: der Uhr-App-Test.',
        };
      }
      if (unauthorized) {
        return {
          done: false,
          message: `Das Handy (${deviceLabel(unauthorized)}) ist angeschlossen, hat dem Laptop aber noch nicht erlaubt, es zu steuern.`,
          nextHint:
            'Auf dem Handy „USB-Debugging zulassen?“ mit „Zulassen“ bestätigen, dann erneut prüfen.',
        };
      }
      if (offline) {
        return {
          done: false,
          message: `Das Handy (${deviceLabel(offline)}) ist „offline“ – angeschlossen, aber nicht ansprechbar.`,
          nextHint:
            'Kabel abziehen und neu einstecken, am Handy „Dateiübertragung“ wählen, dann erneut prüfen. Bei WLAN: Kopplung neu starten.',
        };
      }
      return {
        done: false,
        message: 'Noch keine Verbindung: Der Laptop sieht kein Handy.',
        nextHint:
          'Handy per USB-Kabel anschließen (am Handy „Dateiübertragung“ wählen) oder Drahtloses Debugging koppeln, dann erneut prüfen.',
      };
    }
    case 'test': {
      if (probe.clockTestOk === true) {
        return {
          done: true,
          message: 'Test bestanden: Die Uhr-App hat sich auf deinem Handy geöffnet. Die Handy-Steuerung funktioniert.',
          nextHint: 'Einrichtung geschafft – du kannst jetzt Apps öffnen, tippen und wischen lassen.',
        };
      }
      if (probe.clockTestOk === false) {
        return {
          done: false,
          message: 'Der Test ist gelaufen, aber die Uhr-App hat sich nicht geöffnet.',
          nextHint:
            'Prüfe, ob das Handy entsperrt ist, und starte den Test erneut. Bleibt es dabei, Verbindung trennen und neu verbinden.',
        };
      }
      if (ready) {
        return {
          done: false,
          message: 'Das Handy ist verbunden, aber der Test lief noch nicht.',
          nextHint: 'Drücke auf „Test starten“ und gib die Freigabe – dann öffnet Jarvis die Uhr-App.',
        };
      }
      return {
        done: false,
        message: 'Der Test kann noch nicht laufen: Es ist kein Handy verbunden.',
        nextHint: 'Erst den Verbindungs-Schritt abschließen, dann den Test starten.',
      };
    }
  }
}

/**
 * Fortschritt der Einrichtung: Prozent, Zähler und nächster offener Schritt.
 * Zählt nur Schritte, die in `state.completed` als belegt markiert sind.
 */
export function setupProgress(state: PhoneSetupState): {
  percent: number;
  doneCount: number;
  total: number;
  nextStep: PhoneSetupStep | null;
  complete: boolean;
} {
  const steps = setupSteps();
  const doneSet = new Set(state.completed);
  const doneCount = steps.filter((s) => doneSet.has(s.id)).length;
  const total = steps.length;
  const nextStep = steps.find((s) => !doneSet.has(s.id)) ?? null;
  return {
    percent: total === 0 ? 100 : Math.round((doneCount / total) * 100),
    doneCount,
    total,
    nextStep,
    complete: nextStep === null,
  };
}

/**
 * Baut den neuen Einrichtungs-Zustand aus einer frischen Probe: Jeder
 * Schritt wird ehrlich neu bewertet (ein früher erledigter Schritt kann
 * auch wieder offen werden, z. B. wenn das Handy getrennt wird).
 */
export function stateFromProbe(probe: PhoneSetupProbe | null): PhoneSetupState {
  const completed = setupSteps()
    .filter((s) => evaluateStep(s.id, probe).done)
    .map((s) => s.id);
  return { completed, probe };
}

const CAPABILITY_DEFS: {
  id: string;
  label: string;
  icon: string;
  requiresApproval: boolean;
  doubleConfirm: boolean;
}[] = [
  { id: 'open-app', label: 'App öffnen', icon: '📲', requiresApproval: true, doubleConfirm: false },
  { id: 'tap', label: 'Tippen', icon: '👆', requiresApproval: true, doubleConfirm: false },
  { id: 'swipe', label: 'Wischen', icon: '↕️', requiresApproval: true, doubleConfirm: false },
  { id: 'call', label: 'Anruf', icon: '📞', requiresApproval: true, doubleConfirm: true },
  { id: 'screenshot', label: 'Screenshot', icon: '📸', requiresApproval: true, doubleConfirm: false },
  { id: 'back', label: 'Zurück', icon: '⬅️', requiresApproval: true, doubleConfirm: false },
  { id: 'home', label: 'Home', icon: '🏠', requiresApproval: true, doubleConfirm: false },
];

/**
 * Handy-Fähigkeiten mit ehrlichem Status je Verbindungszustand.
 * Nur bei 'connected' ist eine Fähigkeit verfügbar – und auch dann läuft
 * jede Aktion nur über eine Freigabe-Karte (Anrufe mit Doppelbestätigung).
 * Screenshots werden nicht gespeichert, nur kurz angesehen.
 */
export function phoneCapabilities(
  connection: PhoneConnectionState,
): PhoneCapability[] {
  return CAPABILITY_DEFS.map((def) => {
    let available = false;
    let detail: string;
    switch (connection) {
      case 'connected':
        available = true;
        detail = def.doubleConfirm
          ? 'Bereit – Anrufe nur nach doppelter Bestätigung von dir.'
          : def.id === 'screenshot'
            ? 'Bereit – nur nach deiner Freigabe, das Bild wird nicht gespeichert.'
            : 'Bereit – läuft nur nach deiner Freigabe auf der Karte.';
        break;
      case 'unauthorized':
        detail = 'Wartet auf deine Erlaubnis auf dem Handy („USB-Debugging zulassen?“).';
        break;
      case 'offline':
        detail = 'Handy ist offline – Verbindung neu herstellen.';
        break;
      case 'not-connected':
        detail = 'Nicht verfügbar – erst die Handy-Einrichtung abschließen.';
        break;
      default:
        detail = 'Verbindungszustand unbekannt – erst „Verbindung prüfen“ drücken.';
    }
    return {
      id: def.id,
      label: def.label,
      icon: def.icon,
      available,
      detail,
      requiresApproval: def.requiresApproval,
      doubleConfirm: def.doubleConfirm,
    };
  });
}

/**
 * Liest den Akkustand aus der Ausgabe von `adb shell dumpsys battery`
 * (Zeile „level: 85“). Gibt null zurück, wenn kein plausibler Wert
 * (0–100) gefunden wird – ehrlich statt geraten.
 */
export function parseBatteryLevel(dumpsysOutput: string): number | null {
  const match = (dumpsysOutput ?? '').match(/^\s*level:\s*(\d{1,3})\s*$/im);
  if (!match) return null;
  const level = Number(match[1]);
  if (!Number.isInteger(level) || level < 0 || level > 100) return null;
  return level;
}
