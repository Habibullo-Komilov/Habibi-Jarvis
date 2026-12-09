/**
 * Echte-Funktionen-Status (Phase 7, v1.2.0) für Habibi Jarvis.
 * Ehrliche Bewertung: Eine Funktion gilt nur dann als „bereit“,
 * wenn ihre Probe es wirklich belegt. Fehlt eine Einrichtung,
 * steht im detail-Text kurz und ehrlich, was fehlt – es wird
 * kein Erfolg erfunden. Cloud-Funktionen ohne Internet sind
 * „offline“, nicht „bereit“. Reine Logik ohne Framework-Importe;
 * die App liefert die Proben, der Renderer zeigt die Checks und
 * kann über `testAction` echte Tests auslösen.
 */

export type FunctionState = 'ready' | 'needs-setup' | 'offline' | 'unknown';

export interface FunctionCheck {
  id: string;
  label: string;
  icon: string;
  state: FunctionState;
  /** Ehrlicher deutscher Kurztext: was läuft bzw. was fehlt. */
  detail: string;
  /** ID der Test-Aktion, die der Renderer auslösen kann (z. B. 'test-brain'). */
  testAction: string;
}

export interface FunctionProbes {
  /** Ollama (lokales Gehirn) antwortet wirklich. */
  ollamaReachable: boolean;
  /** Mindestens ein Cloud-API-Schlüssel ist hinterlegt. */
  cloudKeyPresent: boolean;
  /** Internetverbindung steht. */
  internet: boolean;
  cameraPermission: 'granted' | 'denied' | 'prompt' | 'unknown';
  /** Ein Android-Handy ist per ADB verbunden. */
  adbDeviceConnected: boolean;
  /** Anzahl der Abschnitte im Wissensbasis-Index (0 = leer). */
  knowledgeIndexChunks: number;
  /** Whisper-Modell für Offline-Spracheingabe liegt vor. */
  whisperModelPresent: boolean;
  gmailConnected: boolean;
  /** Outlook-App-Registrierung/Client-ID ist eingerichtet. */
  outlookConfigured: boolean;
  phoneBridgeRunning: boolean;
  ttsReady: boolean;
  sttReady: boolean;
}

function check(
  id: string,
  label: string,
  icon: string,
  state: FunctionState,
  detail: string,
  testAction: string,
): FunctionCheck {
  return { id, label, icon, state, detail, testAction };
}

/**
 * Bewertet alle Funktionen ehrlich aus den Proben.
 * Reihenfolge: Gehirn, Offline-Gehirn, Spracheingabe, Sprachausgabe,
 * Kamera & Handsteuerung, Handy-Steuerung, Wissensbasis, Gmail,
 * Outlook, Telefon-Brücke, Internet-Recherche.
 */
export function evaluateFunctions(p: FunctionProbes): FunctionCheck[] {
  const checks: FunctionCheck[] = [];

  // 1) Gehirn (Cloud/Ollama) – bereit, sobald irgendein Weg wirklich geht.
  if (p.ollamaReachable && p.cloudKeyPresent && p.internet) {
    checks.push(check('brain', 'Gehirn (Cloud/Ollama)', '🧠', 'ready',
      'Cloud und lokales Ollama erreichbar', 'test-brain'));
  } else if (p.ollamaReachable) {
    checks.push(check('brain', 'Gehirn (Cloud/Ollama)', '🧠', 'ready',
      'Lokales Ollama erreichbar (qwen3:8b)', 'test-brain'));
  } else if (p.cloudKeyPresent && p.internet) {
    checks.push(check('brain', 'Gehirn (Cloud/Ollama)', '🧠', 'ready',
      'Cloud-Gehirn erreichbar, Ollama läuft nicht', 'test-brain'));
  } else if (p.cloudKeyPresent && !p.internet) {
    checks.push(check('brain', 'Gehirn (Cloud/Ollama)', '🧠', 'offline',
      'Kein Internet – Cloud-Gehirn nicht erreichbar, Ollama läuft nicht', 'test-brain'));
  } else {
    checks.push(check('brain', 'Gehirn (Cloud/Ollama)', '🧠', 'needs-setup',
      'Kein Gehirn erreichbar: Ollama starten oder Cloud-Schlüssel eintragen', 'test-brain'));
  }

  // 2) Offline-Gehirn – nur das lokale Ollama zählt, kein Cloud-Ersatz.
  checks.push(p.ollamaReachable
    ? check('offline-brain', 'Offline-Gehirn (qwen3:8b)', '💻', 'ready',
      'Ollama antwortet lokal – funktioniert auch ohne Internet', 'test-offline-brain')
    : check('offline-brain', 'Offline-Gehirn (qwen3:8b)', '💻', 'needs-setup',
      'Ollama nicht erreichbar – Ollama starten und qwen3:8b laden', 'test-offline-brain'));

  // 3) Spracheingabe (STT) – bereit nur, wenn STT wirklich bereit meldet.
  if (p.sttReady) {
    checks.push(check('stt', 'Spracheingabe (STT)', '🎙️', 'ready',
      'Spracheingabe bereit', 'test-stt'));
  } else if (p.whisperModelPresent) {
    checks.push(check('stt', 'Spracheingabe (STT)', '🎙️', 'needs-setup',
      'Whisper-Modell vorhanden, Spracheingabe noch nicht bereit – Mikrofon prüfen', 'test-stt'));
  } else {
    checks.push(check('stt', 'Spracheingabe (STT)', '🎙️', 'needs-setup',
      'Whisper-Modell fehlt – Offline-Spracheingabe einrichten', 'test-stt'));
  }

  // 4) Sprachausgabe (TTS).
  checks.push(p.ttsReady
    ? check('tts', 'Sprachausgabe (TTS)', '🔊', 'ready',
      'Stimme bereit', 'test-tts')
    : check('tts', 'Sprachausgabe (TTS)', '🔊', 'needs-setup',
      'Sprachausgabe nicht bereit – Stimme (Piper) einrichten', 'test-tts'));

  // 5) Kamera & Handsteuerung – Erlaubnis entscheidet ehrlich.
  switch (p.cameraPermission) {
    case 'granted':
      checks.push(check('camera', 'Kamera & Handsteuerung', '📷', 'ready',
        'Kamera-Erlaubnis erteilt – Handsteuerung kann starten', 'test-camera'));
      break;
    case 'denied':
      checks.push(check('camera', 'Kamera & Handsteuerung', '📷', 'needs-setup',
        'Kamera-Zugriff verweigert – in den Windows-Einstellungen erlauben', 'test-camera'));
      break;
    case 'prompt':
      checks.push(check('camera', 'Kamera & Handsteuerung', '📷', 'needs-setup',
        'Kamera-Erlaubnis noch nicht erteilt – beim Start erlauben', 'test-camera'));
      break;
    default:
      checks.push(check('camera', 'Kamera & Handsteuerung', '📷', 'unknown',
        'Kamera-Erlaubnis konnte nicht geprüft werden', 'test-camera'));
  }

  // 6) Handy-Steuerung (ADB) – ohne verbundenen ADB-Gerät nicht bereit.
  checks.push(p.adbDeviceConnected
    ? check('phone', 'Handy-Steuerung (ADB)', '📱', 'ready',
      'Handy per ADB verbunden', 'test-phone')
    : check('phone', 'Handy-Steuerung (ADB)', '📱', 'needs-setup',
      'Handy-Einrichtung fehlt: Entwickleroptionen + USB-Debugging', 'test-phone'));

  // 7) Wissensbasis – leerer Index ist nicht bereit.
  const chunks = Math.max(0, Math.floor(p.knowledgeIndexChunks) || 0);
  checks.push(chunks > 0
    ? check('knowledge', 'Wissensbasis', '📚', 'ready',
      `Index mit ${chunks} Abschnitten bereit`, 'test-knowledge')
    : check('knowledge', 'Wissensbasis', '📚', 'needs-setup',
      'Wissensbasis leer – PDFs/Bücher einlesen, damit der Index aufgebaut wird', 'test-knowledge'));

  // 8) E-Mail Gmail – Cloud-Funktion: ohne Internet ehrlich offline.
  if (p.gmailConnected && p.internet) {
    checks.push(check('gmail', 'E-Mail Gmail', '✉️', 'ready',
      'Gmail verbunden', 'test-gmail'));
  } else if (p.gmailConnected) {
    checks.push(check('gmail', 'E-Mail Gmail', '✉️', 'offline',
      'Gmail verbunden, aber gerade kein Internet', 'test-gmail'));
  } else {
    checks.push(check('gmail', 'E-Mail Gmail', '✉️', 'needs-setup',
      'Gmail nicht verbunden – Google-Konto verbinden', 'test-gmail'));
  }

  // 9) E-Mail Outlook – braucht App-Registrierung/Client-ID + Anmeldung.
  if (p.outlookConfigured && p.internet) {
    checks.push(check('outlook', 'E-Mail Outlook', '📧', 'ready',
      'Outlook eingerichtet', 'test-outlook'));
  } else if (p.outlookConfigured) {
    checks.push(check('outlook', 'E-Mail Outlook', '📧', 'offline',
      'Outlook eingerichtet, aber gerade kein Internet', 'test-outlook'));
  } else {
    checks.push(check('outlook', 'E-Mail Outlook', '📧', 'needs-setup',
      'Outlook nicht eingerichtet – Microsoft-App-Registrierung/Client-ID und Anmeldung fehlen', 'test-outlook'));
  }

  // 10) Telefon-Brücke.
  checks.push(p.phoneBridgeRunning
    ? check('phone-bridge', 'Telefon-Brücke', '📞', 'ready',
      'Telefon-Brücke läuft', 'test-phone-bridge')
    : check('phone-bridge', 'Telefon-Brücke', '📞', 'needs-setup',
      'Telefon-Brücke läuft nicht – Brücke starten und Handy verbinden', 'test-phone-bridge'));

  // 11) Internet-Recherche – ohne Internet ehrlich offline.
  checks.push(p.internet
    ? check('research', 'Internet-Recherche', '🌐', 'ready',
      'Internet steht – Web-Recherche mit Quellen möglich', 'test-research')
    : check('research', 'Internet-Recherche', '🌐', 'offline',
      'Kein Internet – Web-Recherche zurzeit nicht möglich', 'test-research'));

  return checks;
}

/** Deutsche Anzeige-Bezeichnung eines Funktions-Zustands. */
export function functionStateLabel(state: FunctionState): string {
  return {
    ready: 'bereit',
    'needs-setup': 'Einrichtung fehlt',
    offline: 'offline',
    unknown: 'unbekannt',
  }[state];
}

/**
 * Zählt die Zustände ehrlich zusammen. `unknown` zählt weder als
 * bereit noch als Einrichtung/offline – es bleibt in `total`.
 * Headline z. B. „9 von 11 Funktionen bereit“.
 */
export function summarizeFunctions(checks: FunctionCheck[]): {
  ready: number;
  needsSetup: number;
  offline: number;
  total: number;
  headline: string;
} {
  const ready = checks.filter((c) => c.state === 'ready').length;
  const needsSetup = checks.filter((c) => c.state === 'needs-setup').length;
  const offline = checks.filter((c) => c.state === 'offline').length;
  const total = checks.length;
  const headline = total === 0
    ? 'Keine Funktionen geprüft'
    : `${ready} von ${total} Funktionen bereit`;
  return { ready, needsSetup, offline, total, headline };
}
