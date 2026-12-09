/**
 * „Jarvis liest“ – OCR-Modul (Phase 6, Paket 4) für Habibi Jarvis.
 * Stufen: Windows.Media.Ocr (primär) → RapidOCR (Foto-Fallback) →
 * Tesseract (dritte Stufe). Ergebnis immer als Prüfkarte; Aktionen nur
 * nach Bestätigung. Ehrlich: „Text nicht lesbar“ statt Raten.
 * Keine Bildspeicherung – das Bild kommt als Referenz in die Stufe.
 */

export type OcrStageId = 'windows-ocr' | 'rapidocr' | 'tesseract';

export interface OcrStageResult {
  text: string;
  /** 0..1; null = Stufe liefert keine Konfidenz (ehrlich ausgewiesen). */
  confidence: number | null;
  language: string | null;
}

/** Injizierbare OCR-Stufe (in der App: WinRT-Helfer / RapidOCR-Prozess / Tesseract). */
export type OcrFn = (imageRef: string, language: string) => Promise<OcrStageResult | null>;

export interface OcrStage {
  id: OcrStageId;
  label: string;
  run: OcrFn;
}

export interface ReadCard {
  status: 'gelesen' | 'nicht-lesbar';
  text: string;
  confidence: number | null;
  language: string | null;
  stageUsed: OcrStageId | null;
  attempts: { stage: OcrStageId; outcome: string }[];
  /** Erkannte Medikamenten-Namen (nur Hinweis, kein medizinischer Rat). */
  medicationHits: string[];
  warnings: string[];
  message: string;
  /** Aktionen sind erst nach Bestätigung erlaubt. */
  confirmed: boolean;
}

export const MEDICATION_WARNING = 'Achtung: Das ist nur gelesener Text, kein medizinischer Rat. Im Zweifel Fachpersonal fragen (Apotheke/Arzt) – Dosierungen niemals nur nach OCR einnehmen.';

export const MIN_CONFIDENCE = 0.55;
export const MIN_TEXT_LENGTH = 3;

/** Prüft das de-DE-Sprachpaket (injizierbar) und gibt ehrliche Anleitung. */
export function languagePackCheck(availableLanguages: string[]): { ok: boolean; message: string } {
  const has = availableLanguages.some((l) => l.toLowerCase().startsWith('de'));
  if (has) return { ok: true, message: 'Deutsches Sprachpaket (de-DE) ist vorhanden – Windows-OCR kann Deutsch lesen.' };
  return { ok: false, message: 'Das deutsche Sprachpaket (de-DE) fehlt in Windows. So installierst du es: Windows-Einstellungen → Zeit und Sprache → Sprache und Region → Deutsch hinzufügen (mit Texterkennung). Bis dahin nutzt Jarvis RapidOCR als Fallback.' };
}

/** Findet Medikamenten-Namen im Text (Liste injizierbar, Groß/Klein egal). */
export function findMedications(text: string, medicationList: string[]): string[] {
  const lower = text.toLowerCase();
  return medicationList.filter((m) => m.trim() && lower.includes(m.trim().toLowerCase()));
}

/**
 * Führt die Stufen der Reihe nach aus, bis eine verwertbaren Text liefert.
 * Verwertbar = genug Text und (falls Konfidenz vorhanden) über Schwelle.
 */
export async function readText(imageRef: string, stages: OcrStage[], opts: { language?: string; medicationList?: string[] } = {}): Promise<ReadCard> {
  const language = opts.language ?? 'de-DE';
  const attempts: ReadCard['attempts'] = [];
  for (const stage of stages) {
    let result: OcrStageResult | null = null;
    try {
      result = await stage.run(imageRef, language);
    } catch {
      attempts.push({ stage: stage.id, outcome: 'Stufe ist fehlgeschlagen (Fehler im Helferprozess).' });
      continue;
    }
    if (!result || result.text.trim().length < MIN_TEXT_LENGTH) {
      attempts.push({ stage: stage.id, outcome: 'Kein verwertbarer Text gefunden.' });
      continue;
    }
    if (result.confidence !== null && result.confidence < MIN_CONFIDENCE) {
      attempts.push({ stage: stage.id, outcome: `Text zu unsicher gelesen (Konfidenz ${Math.round(result.confidence * 100)} %).` });
      continue;
    }
    attempts.push({ stage: stage.id, outcome: 'Text gelesen.' });
    const medicationHits = findMedications(result.text, opts.medicationList ?? []);
    const warnings = medicationHits.length ? [MEDICATION_WARNING] : [];
    return {
      status: 'gelesen',
      text: result.text.trim(),
      confidence: result.confidence,
      language: result.language ?? language,
      stageUsed: stage.id,
      attempts,
      medicationHits,
      warnings,
      message: `Text gelesen mit ${stage.label}${result.confidence !== null ? ` (Sicherheit ${Math.round(result.confidence * 100)} %)` : ' (diese Stufe meldet keine Sicherheit – bitte besonders prüfen)'}. Bitte auf der Prüfkarte kontrollieren, bevor ich etwas damit tue.${medicationHits.length ? ` Erkannte Medikamenten-Namen: ${medicationHits.join(', ')}.` : ''}`,
      confirmed: false,
    };
  }
  return { status: 'nicht-lesbar', text: '', confidence: null, language: null, stageUsed: null, attempts, medicationHits: [], warnings: [], message: 'Text nicht lesbar. Ich rate nicht. Bitte näher heran, mehr Licht oder eine schärfere Aufnahme versuchen.', confirmed: false };
}

export type ReadAction = 'vorlesen' | 'zusammenfassen' | 'lernkarte';

export type ReadActionResult =
  | { ok: true; action: ReadAction; payload: string }
  | { ok: false; message: string };

/** Aktionen auf gelesenen Text – nur nach Bestätigung der Prüfkarte. */
export function performReadAction(card: ReadCard, action: ReadAction, opts: { confirmed?: boolean; summarize?: (text: string) => string } = {}): ReadActionResult {
  if (card.status !== 'gelesen') return { ok: false, message: 'Kein gelesener Text vorhanden – Aktion nicht möglich.' };
  if (!card.confirmed && !opts.confirmed) return { ok: false, message: 'Bitte erst die Prüfkarte bestätigen (Text prüfen), dann führe ich die Aktion aus.' };
  switch (action) {
    case 'vorlesen':
      return { ok: true, action, payload: card.text };
    case 'zusammenfassen': {
      const summary = opts.summarize ? opts.summarize(card.text) : firstSentences(card.text, 2);
      return { ok: true, action, payload: `${summary}${card.medicationHits.length ? `\n\n${MEDICATION_WARNING}` : ''}` };
    }
    case 'lernkarte':
      return { ok: true, action, payload: JSON.stringify({ front: 'Was steht auf dem gelesenen Text?', back: card.text, source: 'OCR-Prüfkarte' }) };
  }
}

function firstSentences(text: string, n: number): string {
  return text.split(/(?<=[.!?])\s+/).slice(0, n).join(' ');
}

/** Markiert die Prüfkarte als bestätigt (nach des Nutzers Kontrolle). */
export function confirmCard(card: ReadCard): ReadCard {
  return { ...card, confirmed: true };
}
