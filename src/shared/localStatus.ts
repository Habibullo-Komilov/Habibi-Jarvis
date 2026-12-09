/**
 * „100% lokal“-Status (Phase 7, v1.2.0) für Habibi Jarvis.
 * Ehrliche Anzeige, ob Antworten wirklich lokal (Ollama auf diesem
 * PC) oder über die Cloud laufen – oder ob gerade gar kein Gehirn
 * verfügbar ist. Im Lokal-Modus (`localOnly`) bleibt die Cloud
 * gesperrt, auch wenn Ollama nicht läuft: Dann steht ehrlich
 * „Lokal nicht verfügbar“ statt stiller Cloud-Nutzung.
 * Reine Logik ohne Framework-Importe.
 */

export type BrainMode = 'local' | 'cloud' | 'offline-unavailable';

export interface LocalStatus {
  mode: BrainMode;
  /** Lokales Modell (z. B. 'qwen3:8b') oder Cloud-Anbieter-Name (z. B. 'Groq'). */
  modelLabel: string;
  /** Chip-Text für die Anzeige, z. B. „🟢 100% lokal · qwen3:8b“. */
  chipText: string;
  chipColor: 'green' | 'blue' | 'red';
  /** Ehrliche deutsche Notiz, was der Modus wirklich bedeutet. */
  honestNote: string;
}

/** Standard-Lokalmodell, wenn keines übergeben wurde. */
export const DEFAULT_LOCAL_MODEL = 'qwen3:8b';

/** Ist der Anbieter lokal (Ollama/lokal)? Leer/unbekannt zählt nicht als lokal. */
export function isLocalProvider(provider: string): boolean {
  const p = (provider ?? '').trim().toLowerCase();
  if (!p) return false;
  return p === 'ollama' || p === 'local' || p === 'lokal' || p === 'offline'
    || p.includes('ollama') || p.startsWith('local');
}

const PROVIDER_LABELS: Record<string, string> = {
  groq: 'Groq',
  openrouter: 'OpenRouter',
  gemini: 'Gemini',
  google: 'Gemini',
  openai: 'OpenAI',
  cerebras: 'Cerebras',
  mistral: 'Mistral',
  ollama: 'Ollama',
};

/** Anzeige-Name eines Anbieters (bekannte Namen schön, sonst erster Buchstabe groß). */
export function providerLabel(provider: string): string {
  const p = (provider ?? '').trim().toLowerCase();
  if (!p) return 'Cloud';
  return PROVIDER_LABELS[p] ?? (p.charAt(0).toUpperCase() + p.slice(1));
}

/**
 * Darf diese Anfrage an den Anbieter gehen? Im Lokal-Modus ist
 * jeder nicht-lokale Anbieter gesperrt – auch ein leerer/unbekannter
 * Anbieter (lieber sperren als versehentlich Cloud nutzen).
 */
export function shouldBlockCloud(localOnly: boolean, provider: string): boolean {
  return localOnly && !isLocalProvider(provider);
}

/**
 * Bewertet den aktuellen Gehirn-Modus ehrlich:
 * - localOnly + Ollama läuft → local (grün, „100% lokal“)
 * - localOnly + Ollama aus → offline-unavailable (rot, Cloud bleibt gesperrt)
 * - sonst entscheidet der letzte Anbieter: 'ollama' → local, sonst cloud;
 *   ohne Internet fällt eine Cloud-Antwort ehrlich auf Ollama zurück,
 *   wenn es läuft – sonst ist kein Gehirn verfügbar.
 */
export function evaluateLocalStatus(input: {
  ollamaReachable: boolean;
  localModel: string;
  lastProvider: string;
  localOnly: boolean;
  internet: boolean;
}): LocalStatus {
  const model = input.localModel?.trim() || DEFAULT_LOCAL_MODEL;

  const local = (note: string): LocalStatus => ({
    mode: 'local',
    modelLabel: model,
    chipText: `🟢 100% lokal · ${model}`,
    chipColor: 'green',
    honestNote: note,
  });
  const cloud = (label: string, note: string): LocalStatus => ({
    mode: 'cloud',
    modelLabel: label,
    chipText: `☁️ Cloud · ${label}`,
    chipColor: 'blue',
    honestNote: note,
  });
  const unavailable = (note: string): LocalStatus => ({
    mode: 'offline-unavailable',
    modelLabel: model,
    chipText: '🔴 Lokal nicht verfügbar',
    chipColor: 'red',
    honestNote: note,
  });

  if (input.localOnly) {
    return input.ollamaReachable
      ? local('100%-lokal ist an: Alles bleibt auf diesem PC – keine Cloud-Anfragen.')
      : unavailable('100%-lokal ist an, aber Ollama läuft nicht. Die Cloud bleibt gesperrt – bitte Ollama starten, dann geht es lokal weiter.');
  }

  const last = (input.lastProvider ?? '').trim();

  if (last && isLocalProvider(last)) {
    if (input.ollamaReachable) {
      return local('Letzte Antwort kam lokal von Ollama. Cloud ist erlaubt, wurde aber nicht genutzt.');
    }
    return input.internet
      ? cloud('Cloud', 'Ollama ist gerade nicht erreichbar – Jarvis weicht auf die Cloud aus, wenn ein Schlüssel hinterlegt ist.')
      : unavailable('Ollama läuft nicht und es gibt kein Internet – gerade ist kein Gehirn verfügbar.');
  }

  if (last) {
    const label = providerLabel(last);
    if (input.internet) {
      return cloud(label, `Letzte Antwort kam über die Cloud (${label}) – die Anfrage ging an den Anbieter. Für 100% lokal den Lokal-Modus einschalten.`);
    }
    return input.ollamaReachable
      ? local('Kein Internet – Jarvis nutzt das lokale Ollama statt der Cloud.')
      : unavailable('Kein Internet und Ollama läuft nicht – gerade ist kein Gehirn verfügbar.');
  }

  // Noch keine Antwort gegeben: Bereitschaft ehrlich anzeigen – „Lokal bereit“,
  // nicht „100% lokal“ (die nächste Antwort könnte über die Cloud kommen).
  if (input.ollamaReachable) {
    return {
      mode: 'local',
      modelLabel: model,
      chipText: `🟢 Lokal bereit · ${model}`,
      chipColor: 'green',
      honestNote: 'Noch keine Antwort gegeben – das lokale Ollama ist bereit. Für garantiert 100% lokal den Lokal-Modus einschalten (Chip anklicken).',
    };
  }
  return input.internet
    ? cloud('Cloud', 'Noch keine Antwort gegeben – Ollama läuft nicht, die Cloud wäre der nächste Weg.')
    : unavailable('Ollama läuft nicht und es gibt kein Internet – gerade ist kein Gehirn verfügbar.');
}
