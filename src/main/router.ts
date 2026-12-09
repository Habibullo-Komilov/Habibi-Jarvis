// Entscheidet, welches Gehirn antwortet: Online (Gemini …) oder Offline (Ollama).
// Reine Funktionen ohne Electron – deshalb vollständig automatisch testbar.
import { PROVIDER_LABELS, type AiMode, type BrainId, type OllamaStatus, type ProviderId } from '../shared/types';
export type { BrainId };

export interface RouteInput {
  mode: AiMode;
  online: boolean;
  onlineProvider: ProviderId;
  /** Ist ein Schlüssel für das Online-Gehirn vorhanden (oder nicht nötig)? */
  onlineKey: boolean;
  ollama: OllamaStatus;
}

export interface Route {
  /** null = kein Gehirn verfügbar → message erklärt, warum */
  brain: BrainId | null;
  /** Hinweis für den Benutzer, z. B. bei automatischem Wechsel */
  message?: string;
}

const OLLAMA_START = 'Bitte Ollama starten (Startmenü → „Ollama“).';

function ollamaProblem(o: OllamaStatus): string | null {
  if (!o.reachable) return `Das Offline-Gehirn (Ollama) ist nicht erreichbar. ${OLLAMA_START}`;
  if (!o.installed) return `Das Offline-Modell „${o.model}“ ist nicht installiert. Mit Internet einmalig ausführen: ollama pull ${o.model}`;
  return null;
}

export function decideRoute(i: RouteInput): Route {
  const onlineName = PROVIDER_LABELS[i.onlineProvider];
  const local = ollamaProblem(i.ollama);

  if (i.mode === 'offline') {
    return local ? { brain: null, message: local } : { brain: 'ollama' };
  }

  if (i.mode === 'online') {
    if (!i.onlineKey) return { brain: null, message: `Für ${onlineName} ist noch kein API-Schlüssel hinterlegt (⚙ Einstellungen → API-Schlüssel).` };
    if (!i.online) return { brain: null, message: 'Keine Internetverbindung. Schalte auf AUTO oder OFFLINE, um mit dem lokalen Gehirn weiterzuarbeiten.' };
    return { brain: i.onlineProvider };
  }

  // AUTO
  if (i.online && i.onlineKey) return { brain: i.onlineProvider };
  const why = !i.online ? 'Keine Internetverbindung' : `Kein ${onlineName}-Schlüssel`;
  if (local) {
    return {
      brain: null,
      message: !i.online
        ? `Keine Internetverbindung – und ${local.charAt(0).toLowerCase()}${local.slice(1)}`
        : `Für ${onlineName} fehlt der API-Schlüssel, und ${local.charAt(0).toLowerCase()}${local.slice(1)}`
    };
  }
  return { brain: 'ollama', message: `${why} – ich arbeite offline mit dem lokalen Gehirn weiter.` };
}

/**
 * Darf nach einem Fehler des Online-Gehirns automatisch auf Ollama gewechselt werden?
 * Nur im AUTO-Modus, nur bei Netzwerk-/Serverproblemen, nicht bei Abbruch durch den Benutzer
 * und nicht, wenn schon ein Teil der Antwort angezeigt wurde.
 */
export function shouldFallback(mode: AiMode, err: { status?: number; detail?: string } | undefined, chunksSent: boolean) {
  if (mode !== 'auto' || chunksSent || !err) return false;
  if (err.detail === 'abort') return false;
  const s = err.status ?? -1;
  return s === 0 || s === 429 || s >= 500;
}

export interface FallbackInput {
  mode: AiMode;
  /** das Gehirn, das gerade gescheitert ist */
  failed: BrainId;
  /** alle schon versuchten Gehirne (inkl. failed) */
  tried?: BrainId[];
  err: { status?: number; detail?: string } | undefined;
  chunksSent: boolean;
  /** Gemini-Schlüssel vorhanden (Gemini ist das Standard-Gehirn) */
  geminiReady?: boolean;
  /** Ausweichen auf Groq eingeschaltet und Groq-Schlüssel vorhanden */
  groqReady: boolean;
  /** Kostenlose Zusatz-Anbieter mit Schlüssel, in Ausweich-Reihenfolge (nur wenn Ausweichen eingeschaltet) */
  extraReady?: ProviderId[];
  /** Ist das Internet laut letzter Prüfung da? */
  online: boolean;
}

/** Schlüssel ungültig/abgelaufen/ohne Berechtigung */
export const isAuthError = (err?: { status?: number }) => err?.status === 401 || err?.status === 403;

/**
 * Ausweichkette: gewähltes Online-Gehirn → Gemini → Groq → kostenlose Zusatz-Anbieter mit Schlüssel → Ollama.
 * - Ausgewichen wird bei Kontingent-/Serverproblemen (429, 5xx), Netzfehler bei bestehendem Internet
 *   und bei **ungültigem Schlüssel** (dann sagt Jarvis, welcher Schlüssel kaputt ist).
 * - Gemini/Groq in AUTO und ONLINE (beide sind online), Ollama nur in AUTO.
 * - Nie bei Abbruch durch den Benutzer, falschem Modell (404) oder wenn schon Text angezeigt wurde.
 */
export function nextBrain(i: FallbackInput): BrainId | null {
  if (!i.err || i.chunksSent || i.err.detail === 'abort' || i.mode === 'offline') return null;
  const s = i.err.status ?? -1;
  const transient = s === 0 || s === 429 || s >= 500;
  if (!transient && !isAuthError(i.err)) return null;
  const tried = new Set<BrainId>([...(i.tried ?? []), i.failed]);
  const netDown = s === 0 && !i.online;
  if (!netDown && i.geminiReady && !tried.has('gemini')) return 'gemini';
  if (!netDown && i.groqReady && !tried.has('groq')) return 'groq';
  if (!netDown) for (const p of i.extraReady ?? []) if (!tried.has(p)) return p;
  if (i.mode === 'auto' && !tried.has('ollama')) return 'ollama';
  return null;
}

/**
 * Kürzt den Verlauf so, dass er in das Kontextfenster des lokalen Modells passt.
 * Faustregel: ~3 Zeichen pro Token; 1024 Tokens bleiben für die Antwort frei.
 * Die neuesten Nachrichten haben Vorrang.
 */
/**
 * P2: Groq meldet „zu viele Anfragen“ (429). Grenze pro Minute → kurz warten und nochmal versuchen (statt Offline-KI, 60+ s).
 * Tagesgrenze oder lange Wartezeit → null (dann wie bisher ausweichen).
 */
export function groqRetryMs(message: string, maxMs = 8_000): number | null {
  if (/per day|daily|\b(TPD|RPD)\b|tokens per day|requests per day/i.test(message)) return null;
  const m = message.match(/try again in\s+(?:(\d+)m)?\s*([\d.]+)\s*(ms|s)\b/i);
  let ms = 3_000;
  if (m) ms = Number(m[1] ?? 0) * 60_000 + Number(m[2]) * (m[3].toLowerCase() === 'ms' ? 1 : 1000) + 300;
  return ms > maxMs ? null : Math.max(500, Math.round(ms));
}

export function fitToContext<T extends { content: string }>(msgs: T[], numCtx: number, systemChars = 0): T[] {
  let budget = Math.max(512, (numCtx - 1024) * 3) - systemChars;
  const out: T[] = [];
  for (let i = msgs.length - 1; i >= 0; i--) {
    const len = msgs[i].content.length;
    if (len > budget && out.length > 0) break;
    out.unshift(msgs[i]);
    budget -= len;
  }
  return out;
}

export interface MemoryCheck {
  /** Andere Modelle, die vorher entladen werden sollen */
  unload: string[];
  /** Warnung, wenn der freie Arbeitsspeicher knapp ist */
  warning?: string;
}

const GB = 1024 ** 3;
const gbDe = (b: number) => (b / GB).toFixed(1).replace('.', ',');

/**
 * Stufe 4: Lohnt sich das automatische Ausweichen auf die Offline-KI? Nein, wenn das Modell noch nicht geladen ist
 * und weit weniger als die Hälfte des Speichers frei ist (gemessen: 0,3 GB frei → nach 60 s kein Wort;
 * 1,7 GB frei → Antwort nach 16–40 s). Gibt den Grund zurück oder null (= Offline-KI ist in Ordnung).
 * Im Modus OFFLINE (vom Benutzer gewählt) wird das nicht verwendet – dort gilt nur die Zeitgrenze.
 */
export function offlineTooSlow(o: { loaded?: boolean; sizeBytes?: number }, memFree: number): string | null {
  if (o.loaded || !o.sizeBytes) return null;
  const need = o.sizeBytes + 0.5 * GB;
  if (memFree >= need * 0.35) return null;
  return `nur ${gbDe(memFree)} GB Arbeitsspeicher frei sind (das Offline-Modell braucht etwa ${gbDe(need)} GB)`;
}

/**
 * Verhindert, dass mehrere große Modelle gleichzeitig im RAM liegen,
 * und warnt, wenn das gewählte Modell nicht mehr gut in den freien Speicher passt.
 */
export function planMemory(o: OllamaStatus, memFree: number, same: (a: string, b: string) => boolean): MemoryCheck {
  const unload = o.loadedModels.filter((m) => !same(m, o.model));
  if (o.loaded || !o.sizeBytes) return { unload };
  // Modell + ~0,5 GB für Kontext und Laufzeit; entladene Modelle geben ihren Speicher frei (grob geschätzt nicht mitgerechnet)
  const need = o.sizeBytes + 0.5 * GB;
  if (memFree >= need) return { unload };
  return {
    unload,
    warning:
      `Wenig freier Arbeitsspeicher (${gbDe(memFree)} GB frei, das Offline-Modell braucht etwa ${gbDe(need)} GB). ` +
      'Windows lagert dann aus – die erste Antwort kann deutlich länger dauern. Tipp: nicht benötigte Programme schließen.'
  };
}
