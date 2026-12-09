// Systemcheck: ein Ergebnis pro Prüfpunkt – verständlich, ohne Geheimnisse (nur Art und letzte 4 Zeichen von Schlüsseln).
import { FREE_PROVIDER_IDS } from './freeProviders';
import { PROVIDER_LABELS, type ProviderId } from './types';
import { guessProvider, wrongKind } from './keyformat';

export type CheckStatus = 'ok' | 'warn' | 'error' | 'info';
export interface CheckItem {
  area: 'App' | 'KI' | 'Schlüssel' | 'Sprache' | 'Geräte' | 'Google' | 'System' | 'Leistung';
  label: string;
  status: CheckStatus;
  detail: string;
  /** Was der Benutzer tun kann */
  fix?: string;
}

const LABEL: Record<ProviderId, string> = { ...PROVIDER_LABELS, gemini: 'Gemini', openai: 'OpenAI-kompatibel', groq: 'Groq' };

/**
 * Schlüssel bewerten: passt die Art zum Feld? Gleicher Schlüssel in mehreren Feldern?
 * keys = entschlüsselte Schlüssel (verlassen diese Funktion nicht – Ergebnis enthält nur die letzten 4 Zeichen).
 */
export function checkKeys(keys: Partial<Record<ProviderId, string | null>>): CheckItem[] {
  const out: CheckItem[] = [];
  const seen = new Map<string, ProviderId>();
  // Kostenlose Zusatz-Anbieter nur prüfen, wenn ein Schlüssel eingetragen ist (sonst wäre die Liste sehr lang)
  const extra = FREE_PROVIDER_IDS.filter((p) => keys[p]?.trim());
  for (const p of ['gemini', 'groq', 'openai', ...extra] as ProviderId[]) {
    const k = keys[p]?.trim();
    if (!k) {
      out.push({
        area: 'Schlüssel',
        label: LABEL[p],
        status: p === 'openai' ? 'info' : 'warn',
        detail: 'nicht hinterlegt',
        fix: p === 'groq' ? 'Kostenlos auf console.groq.com → API Keys anlegen, dann ⚙ → API-Schlüssel → Groq → „📋 Aus Zwischenablage“.' : undefined
      });
      continue;
    }
    const tail = '…' + k.slice(-4);
    const kind = guessProvider(k);
    const twin = seen.get(k);
    seen.set(k, p);
    if (twin) {
      out.push({ area: 'Schlüssel', label: LABEL[p], status: 'error', detail: `${tail} – derselbe Schlüssel wie bei ${LABEL[twin]}`, fix: `Bei ${LABEL[p]} den richtigen Schlüssel eintragen oder „Löschen“.` });
    } else if (kind && wrongKind(p, kind)) {
      out.push({ area: 'Schlüssel', label: LABEL[p], status: 'error', detail: `${tail} – das ist ein ${LABEL[kind]}-Schlüssel`, fix: `Bei ${LABEL[p]} „Löschen“ und den passenden Schlüssel eintragen.` });
    } else if (p === 'groq' && kind !== 'groq') {
      out.push({ area: 'Schlüssel', label: LABEL[p], status: 'error', detail: `${tail} – kein Groq-Schlüssel (beginnt nicht mit gsk_)` });
    } else {
      out.push({ area: 'Schlüssel', label: LABEL[p], status: 'ok', detail: `${tail} – Art passt` });
    }
  }
  return out;
}

export const formatGB = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`;

export function checkResources(freeDisk: number | null, freeRam: number, totalRam: number): CheckItem[] {
  const out: CheckItem[] = [];
  if (freeDisk !== null)
    out.push({
      area: 'System',
      label: 'Speicherplatz C:',
      status: freeDisk < 3 * 1024 ** 3 ? 'error' : freeDisk < 8 * 1024 ** 3 ? 'warn' : 'ok',
      detail: `${formatGB(freeDisk)} frei`,
      fix: freeDisk < 8 * 1024 ** 3 ? 'Große, nicht benötigte Dateien (z. B. alte Downloads, Videos) aufräumen.' : undefined
    });
  out.push({
    area: 'System',
    label: 'Arbeitsspeicher',
    status: freeRam < 2 * 1024 ** 3 ? 'warn' : 'ok',
    detail: `${formatGB(freeRam)} von ${formatGB(totalRam)} frei`,
    fix: freeRam < 2 * 1024 ** 3 ? 'Offline-KI wird langsam. Nicht benötigte Programme (Steam, Discord, Browser-Tabs) schließen.' : undefined
  });
  return out;
}

const sec = (ms: number) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

/** Gemessene Zeiten bewerten (Phase 2): Start, erstes Antwortwort je Gehirn, Arbeitsspeicher von Jarvis */
export function checkPerformance(
  startupMs: number | null,
  answers: { brain: string; count: number; firstWordMs: number | null; totalMs: number | null }[],
  appMemMB: number
): CheckItem[] {
  const out: CheckItem[] = [];
  if (startupMs !== null)
    out.push({
      area: 'Leistung',
      label: 'Start',
      status: startupMs > 15_000 ? 'warn' : 'ok',
      detail: `${sec(startupMs)} bis das Fenster bereit war`,
      fix: startupMs > 15_000 ? 'Laptop ist ausgelastet – nicht benötigte Programme schließen.' : undefined
    });
  for (const a of answers) {
    if (!a.count || a.firstWordMs === null) continue;
    const offline = a.brain === 'ollama';
    const slow = a.firstWordMs > (offline ? 30_000 : 5_000);
    out.push({
      area: 'Leistung',
      label: `Antwortzeit ${a.brain === 'ollama' ? 'Ollama (offline)' : a.brain === 'groq' ? 'Groq' : a.brain === 'gemini' ? 'Gemini' : a.brain}`,
      status: slow ? 'warn' : 'ok',
      detail: `erstes Wort nach ${sec(a.firstWordMs)}${a.totalMs !== null ? `, fertig nach ${sec(a.totalMs)}` : ''} (Mittelwert aus ${a.count})`,
      fix: slow ? (offline ? 'Zu wenig freier Arbeitsspeicher – Programme schließen oder online arbeiten.' : 'Online-Dienst langsam oder überlastet.') : undefined
    });
  }
  if (!answers.some((a) => a.count))
    out.push({ area: 'Leistung', label: 'Antwortzeit', status: 'info', detail: 'noch keine Antwort seit dem Start gemessen' });
  if (appMemMB > 0)
    out.push({
      area: 'Leistung',
      label: 'Arbeitsspeicher Jarvis',
      status: appMemMB > 1500 ? 'warn' : 'ok',
      detail: `${appMemMB} MB (ohne Ollama)`,
      fix: appMemMB > 1500 ? 'Jarvis einmal neu starten (Infobereich → Beenden, dann wieder öffnen).' : undefined
    });
  return out;
}

/** Gesamturteil für die Überschrift */
export function summary(items: CheckItem[]) {
  const errors = items.filter((i) => i.status === 'error').length;
  const warns = items.filter((i) => i.status === 'warn').length;
  if (errors) return `${errors} Problem${errors > 1 ? 'e' : ''} gefunden${warns ? `, ${warns} Hinweis${warns > 1 ? 'e' : ''}` : ''}`;
  if (warns) return `Alles Wichtige läuft – ${warns} Hinweis${warns > 1 ? 'e' : ''}`;
  return 'Alles in Ordnung';
}
