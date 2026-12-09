// Passt der Schlüssel zum Anbieter? Verhindert z. B., dass der Gemini-Schlüssel im Groq-Feld landet.
import { PROVIDER_LABELS, type ProviderId } from './types';

const LABEL: Record<ProviderId, string> = { ...PROVIDER_LABELS, gemini: 'Gemini', openai: 'OpenAI', groq: 'Groq' };

/** Typischer Anfang des Schlüssels – erkennt auch, zu welchem Anbieter ein Schlüssel eigentlich gehört */
export function guessProvider(key: string): ProviderId | null {
  const k = key.trim();
  if (/^gsk_[A-Za-z0-9]{20,}$/.test(k)) return 'groq';
  if (/^(AIza[\w-]{30,}|AQ\.[\w.-]{20,})$/.test(k)) return 'gemini';
  // 0.99: OpenRouter zuerst – „sk-or-…“ würde sonst als OpenAI durchgehen
  if (/^sk-or-[\w-]{16,}$/.test(k)) return 'openrouter';
  if (/^xai-[\w-]{20,}$/.test(k)) return 'xai';
  if (/^nvapi-[\w-]{20,}$/.test(k)) return 'nvidia';
  if (/^sk-[\w-]{20,}$/.test(k)) return 'openai';
  return null;
}

/**
 * 0.99: Schlüssel automatisch erkennen (für „Schlüssel einfügen“ in den Einstellungen).
 * ambiguous=true heißt: Das Format („sk-…“) nutzen mehrere Anbieter – der Nutzer muss bestätigen.
 * provider=null heißt: kein bekanntes Format (kann trotzdem ein gültiger Schlüssel sein).
 */
export function detectKeyProvider(key: string): { provider: ProviderId | null; ambiguous: boolean } {
  const k = key.trim();
  if (!k) return { provider: null, ambiguous: false };
  const g = guessProvider(k);
  if (!g) return { provider: null, ambiguous: false };
  // „sk-…“ ohne „or-“: OpenAI oder ein anderer Anbieter mit demselben Anfang
  if (g === 'openai') return { provider: 'openai', ambiguous: true };
  return { provider: g, ambiguous: false };
}

/**
 * Gehört der Schlüssel erkennbar zu einem ANDEREN Anbieter?
 * Viele kostenlose Anbieter (OpenRouter, SiliconFlow …) nutzen wie OpenAI „sk-…“ – das ist dort kein Fehler.
 * Bei ihnen zählen nur eindeutige Fremd-Schlüssel (Gemini „AIza…“, Groq „gsk_…“, OpenRouter „sk-or-…“).
 */
export function wrongKind(provider: ProviderId, guessed: ProviderId | null): boolean {
  if (!guessed || guessed === provider) return false;
  if (provider !== 'gemini' && provider !== 'openai' && provider !== 'groq') return guessed !== 'openai';
  return true;
}

/** null = passt; sonst verständliche Fehlermeldung */
export function keyProblem(provider: ProviderId, key: string): string | null {
  const k = key.trim();
  if (!k) return 'Die Zwischenablage bzw. das Feld ist leer. Bitte den Schlüssel zuerst auf der Anbieter-Seite kopieren.';
  if (/\s/.test(k)) return 'Der Schlüssel enthält Leerzeichen oder Zeilenumbrüche – bitte nur den Schlüssel selbst kopieren.';
  if (k.length > 300) return 'Das ist viel zu lang für einen Schlüssel – wahrscheinlich ist etwas anderes in der Zwischenablage.';
  const g = guessProvider(k);
  if (g && wrongKind(provider, g)) return `Das ist ein ${LABEL[g]}-Schlüssel, kein ${LABEL[provider]}-Schlüssel. Bitte beim richtigen Anbieter eintragen.`;
  if (provider === 'groq' && g !== 'groq') return 'Das sieht nicht wie ein Groq-Schlüssel aus – der beginnt mit „gsk_“. Bitte auf console.groq.com → API Keys kopieren.';
  if (provider === 'gemini' && g !== 'gemini' && k.length < 30) return 'Das sieht nicht wie ein Gemini-Schlüssel aus (zu kurz).';
  // 0.99: OpenRouter-Schlüssel beginnen immer mit „sk-or-“ – ein plain „sk-“ gehört woanders hin
  if (provider === 'openrouter' && /^sk-/.test(k) && g !== 'openrouter')
    return 'Das sieht nicht wie ein OpenRouter-Schlüssel aus – der beginnt mit „sk-or-“. Bitte auf openrouter.ai → Keys kopieren.';
  return null;
}
