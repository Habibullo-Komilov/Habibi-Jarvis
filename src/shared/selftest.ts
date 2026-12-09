// Selbsttest beim Start und nach dem Aufwachen: nur die wirklich wichtigen Probleme, in einfachen Worten.

export interface SelfTestInput {
  aiMode: 'auto' | 'online' | 'offline';
  online: boolean;
  /** Schlüssel für Groq oder Gemini vorhanden */
  onlineKey: boolean;
  ollamaReachable: boolean;
  ollamaModelInstalled: boolean;
  whisperAvailable: boolean;
  geminiKey: boolean;
  wakeWanted: boolean;
  wakeAvailable: boolean;
  wakeRunning: boolean;
  /** Windows-Freigabe fürs Mikrofon: granted / denied / … */
  micAccess: string;
}

export function selfTestProblems(i: SelfTestInput): string[] {
  const out: string[] = [];
  const onlineOk = i.aiMode !== 'offline' && i.online && i.onlineKey;
  const offlineOk = i.aiMode !== 'online' && i.ollamaReachable && i.ollamaModelInstalled;
  if (!onlineOk && !offlineOk) {
    if (i.aiMode === 'offline') out.push('Das Offline-Gehirn (Ollama) ist nicht bereit.');
    else if (!i.online) out.push(i.aiMode === 'online' ? 'Kein Internet – im ONLINE-Modus kann ich nicht antworten.' : 'Kein Internet und das Offline-Gehirn (Ollama) ist nicht bereit.');
    else out.push('Kein Online-Schlüssel (Groq oder Gemini) – bitte in ⚙ Einstellungen eintragen.');
  }
  if (!i.whisperAvailable && !(i.geminiKey && i.online)) out.push('Spracherkennung nicht verfügbar – bitte tippen.');
  if (i.wakeWanted && i.wakeAvailable && !i.wakeRunning) out.push('„Hey Jarvis“ hört gerade nicht zu.');
  if (i.micAccess === 'denied' || i.micAccess === 'restricted') out.push('Das Mikrofon ist in Windows für Apps gesperrt.');
  return out;
}
