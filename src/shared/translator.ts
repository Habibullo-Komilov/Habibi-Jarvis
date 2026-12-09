/**
 * Übersetzer offline (Phase 6, Paket 8) für Habibi Jarvis.
 * Bergamot-WASM-Pakete DE↔EN und DE↔RU; Tadschikisch ehrlich über das
 * LLM. Ergebnis immer als Prüfkarte – nichts wird automatisch gesendet.
 */

export type LangCode = 'de' | 'en' | 'ru' | 'tg' | 'unbekannt';

export interface LanguageDetection {
  language: LangCode;
  confidence: number;
  message: string;
}

const DE_WORDS = ['der', 'die', 'das', 'und', 'ist', 'ich', 'nicht', 'mit', 'für', 'auf', 'ein', 'eine', 'im', 'zu', 'den', 'von', 'sich', 'auch', 'werden', 'bei'];
const EN_WORDS = ['the', 'and', 'is', 'you', 'that', 'with', 'for', 'this', 'have', 'from', 'are', 'not', 'but', 'what', 'your', 'can', 'all', 'when'];
const RU_WORDS = ['и', 'в', 'не', 'на', 'я', 'что', 'это', 'с', 'а', 'как', 'он', 'она', 'мы', 'вы', 'для', 'по', 'из', 'у', 'за', 'от'];

/** Einfache Sprach-Heuristik: Schriftzeichen + Wortlisten (ehrlich mit Sicherheit). */
export function detectLanguage(text: string): LanguageDetection {
  const clean = text.trim();
  if (!clean) return { language: 'unbekannt', confidence: 0, message: 'Kein Text – Sprache kann nicht erkannt werden.' };
  const letters = clean.replace(/[^\p{L}]/gu, '');
  const cyrillic = (letters.match(/[\u0400-\u04FF]/g) ?? []).length;
  const cyrillicRatio = letters.length ? cyrillic / letters.length : 0;
  if (cyrillicRatio > 0.5) {
    // Tadschikisch nutzt kyrillische Sonderzeichen (ӣ, ӯ, ҳ, ҷ, ғ, қ).
    if (/[ӣӯҳҷғқӢӮҲҶҒҚ]/.test(clean)) return { language: 'tg', confidence: 0.8, message: 'Tadschikisch erkannt (kyrillische Sonderzeichen). Übersetzung läuft über das LLM.' };
    return { language: 'ru', confidence: Math.min(0.95, 0.6 + cyrillicRatio * 0.35), message: 'Russisch erkannt (kyrillische Schrift).' };
  }
  const words = clean.toLowerCase().replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const score = (list: string[]) => words.filter((w) => list.includes(w)).length;
  const deScore = score(DE_WORDS) + (/[äöüß]/i.test(clean) ? 2 : 0);
  const enScore = score(EN_WORDS);
  const ruScore = score(RU_WORDS);
  const best = Math.max(deScore, enScore, ruScore);
  if (best === 0) return { language: 'unbekannt', confidence: 0.2, message: 'Sprache nicht sicher erkannt – bitte Sprache selbst wählen. Ich rate nicht.' };
  const language: LangCode = best === deScore ? 'de' : best === enScore ? 'en' : 'ru';
  const confidence = Math.min(0.95, 0.45 + (best / Math.max(1, words.length)) * 0.8);
  const label = { de: 'Deutsch', en: 'Englisch', ru: 'Russisch' }[language as 'de' | 'en' | 'ru'];
  return { language, confidence, message: `${label} erkannt (Sicherheit ${Math.round(confidence * 100)} %).` };
}

// ---------------------------------------------------------------------------
// Bergamot-Paket-Registry
// ---------------------------------------------------------------------------

export interface BergamotPackage {
  from: LangCode;
  to: LangCode;
  sizeMb: number;
  label: string;
}

export const BERGAMOT_PACKAGES: BergamotPackage[] = [
  { from: 'de', to: 'en', sizeMb: 32, label: 'Deutsch → Englisch' },
  { from: 'en', to: 'de', sizeMb: 32, label: 'Englisch → Deutsch' },
  { from: 'de', to: 'ru', sizeMb: 38, label: 'Deutsch → Russisch' },
  { from: 'ru', to: 'de', sizeMb: 38, label: 'Russisch → Deutsch' },
  { from: 'en', to: 'ru', sizeMb: 36, label: 'Englisch → Russisch' },
  { from: 'ru', to: 'en', sizeMb: 36, label: 'Russisch → Englisch' },
];

export function findPackage(from: LangCode, to: LangCode): BergamotPackage | null {
  return BERGAMOT_PACKAGES.find((p) => p.from === from && p.to === to) ?? null;
}

// ---------------------------------------------------------------------------
// Übersetzungs-Ablauf (Prüfkarte, kein Auto-Versand)
// ---------------------------------------------------------------------------

/** Injizierbar: in der App Bergamot-WASM bzw. LLM für Tadschikisch. */
export type TranslateFn = (text: string, from: LangCode, to: LangCode) => Promise<string>;

export interface TranslationCard {
  status: 'uebersetzt' | 'paket-fehlt' | 'nicht-moeglich';
  original: string;
  translated: string;
  from: LangCode;
  to: LangCode;
  via: 'bergamot' | 'llm' | null;
  packageSizeMb: number | null;
  /** Prüfkarte: nichts wird automatisch gesendet. */
  sendLocked: true;
  message: string;
}

export async function translateText(text: string, to: LangCode, opts: { from?: LangCode; installedPackages?: string[]; bergamot?: TranslateFn; llm?: TranslateFn }): Promise<TranslationCard> {
  const detection = opts.from ? { language: opts.from } : detectLanguage(text);
  const from = detection.language;
  const base = { original: text, translated: '', from, to, sendLocked: true as const };
  if (!text.trim()) return { ...base, status: 'nicht-moeglich', via: null, packageSizeMb: null, message: 'Kein Text zum Übersetzen.' };
  if (from === 'unbekannt') return { ...base, status: 'nicht-moeglich', via: null, packageSizeMb: null, message: 'Ausgangssprache nicht sicher erkannt – bitte Sprache wählen. Ich rate nicht.' };
  if (from === to) return { ...base, status: 'uebersetzt', translated: text, via: null, packageSizeMb: null, message: 'Der Text ist schon in der Zielsprache – keine Übersetzung nötig.' };

  const usesLlm = from === 'tg' || to === 'tg';
  if (usesLlm) {
    if (!opts.llm) return { ...base, status: 'nicht-moeglich', via: null, packageSizeMb: null, message: 'Für Tadschikisch gibt es kein geprüftes Offline-Paket. Der LLM-Weg ist gerade nicht verfügbar – Übersetzung nicht möglich.' };
    try {
      const translated = (await opts.llm(text, from, to)).trim();
      if (!translated) return { ...base, status: 'nicht-moeglich', via: 'llm', packageSizeMb: null, message: 'Das LLM hat keine Übersetzung geliefert. Bitte erneut versuchen.' };
      return { ...base, status: 'uebersetzt', translated, via: 'llm', packageSizeMb: null, message: 'Übersetzt über das LLM (Tadschikisch hat kein Offline-Paket). Bitte prüfen – gesendet wird nichts automatisch.' };
    } catch {
      return { ...base, status: 'nicht-moeglich', via: 'llm', packageSizeMb: null, message: 'LLM-Übersetzung fehlgeschlagen. Bitte erneut versuchen.' };
    }
  }

  const pkg = findPackage(from, to);
  if (!pkg) return { ...base, status: 'nicht-moeglich', via: null, packageSizeMb: null, message: `Für ${from} → ${to} gibt es kein Bergamot-Paket. Möglicher Umweg: über Deutsch oder Englisch übersetzen.` };
  const installed = opts.installedPackages ?? [];
  const pkgId = `${pkg.from}-${pkg.to}`;
  if (!installed.includes(pkgId)) {
    return { ...base, status: 'paket-fehlt', via: 'bergamot', packageSizeMb: pkg.sizeMb, message: `Das Offline-Paket „${pkg.label}“ fehlt noch (ca. ${pkg.sizeMb} MB). Download nur mit deiner Freigabe – danach geht Übersetzen auch ohne Internet.` };
  }
  if (!opts.bergamot) return { ...base, status: 'nicht-moeglich', via: 'bergamot', packageSizeMb: pkg.sizeMb, message: 'Bergamot ist in dieser Umgebung nicht verdrahtet (WASM fehlt). Übersetzung nicht möglich.' };
  try {
    const translated = (await opts.bergamot(text, from, to)).trim();
    if (!translated) return { ...base, status: 'nicht-moeglich', via: 'bergamot', packageSizeMb: pkg.sizeMb, message: 'Die Übersetzung kam leer zurück. Bitte erneut versuchen.' };
    return { ...base, status: 'uebersetzt', translated, via: 'bergamot', packageSizeMb: pkg.sizeMb, message: 'Offline übersetzt (Bergamot). Prüfkarte: Bitte kontrollieren – gesendet wird nichts automatisch.' };
  } catch {
    return { ...base, status: 'nicht-moeglich', via: 'bergamot', packageSizeMb: pkg.sizeMb, message: 'Offline-Übersetzung fehlgeschlagen. Bitte erneut versuchen.' };
  }
}
