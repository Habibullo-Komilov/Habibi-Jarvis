import { describe, expect, it } from 'vitest';
import { confirmCard, findMedications, languagePackCheck, performReadAction, readText, type OcrStage } from '../src/shared/ocrRead';

const stages = (win: string | null, rapid: string | null): OcrStage[] => [
  { id: 'windows-ocr', label: 'Windows-OCR', run: async () => (win ? { text: win, confidence: 0.9, language: 'de-DE' } : null) },
  { id: 'rapidocr', label: 'RapidOCR', run: async () => (rapid ? { text: rapid, confidence: 0.8, language: 'de' } : null) },
  { id: 'tesseract', label: 'Tesseract', run: async () => null },
];

describe('ocrRead', () => {
  it('Windows-OCR liest → Prüfkarte, nicht bestätigt', async () => {
    const card = await readText('bild1', stages('Paracetamol 500 mg Tabletten', null), { medicationList: ['Paracetamol'] });
    expect(card.status).toBe('gelesen');
    expect(card.stageUsed).toBe('windows-ocr');
    expect(card.confirmed).toBe(false);
    expect(card.medicationHits).toContain('Paracetamol');
    expect(card.warnings[0]).toContain('kein medizinischer Rat');
  });
  it('Fallback auf RapidOCR, wenn Windows nichts liefert', async () => {
    const card = await readText('bild2', stages(null, 'Arbeitsblatt Pflege'));
    expect(card.stageUsed).toBe('rapidocr');
  });
  it('Nichts lesbar → ehrlich „Text nicht lesbar“ statt Raten', async () => {
    const card = await readText('bild3', stages(null, null));
    expect(card.status).toBe('nicht-lesbar');
    expect(card.message).toContain('nicht lesbar');
    expect(card.text).toBe('');
  });
  it('Zu niedrige Konfidenz wird verworfen', async () => {
    const low: OcrStage[] = [{ id: 'windows-ocr', label: 'W', run: async () => ({ text: 'Unsicherer Text hier', confidence: 0.3, language: 'de-DE' }) }];
    const card = await readText('bild4', low);
    expect(card.status).toBe('nicht-lesbar');
    expect(card.attempts[0]!.outcome).toContain('unsicher');
  });
  it('Aktionen nur nach Bestätigung', async () => {
    const card = await readText('bild1', stages('Ein wichtiger Text. Zweiter Satz hier.', null));
    expect(performReadAction(card, 'vorlesen').ok).toBe(false);
    const confirmed = confirmCard(card);
    const r = performReadAction(confirmed, 'vorlesen');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.payload).toContain('wichtiger Text');
    const lern = performReadAction(confirmed, 'lernkarte');
    expect(lern.ok).toBe(true);
  });
  it('Medikamenten-Erkennung case-insensitiv', () => {
    expect(findMedications('ibuprofen 400', ['Ibuprofen'])).toEqual(['Ibuprofen']);
  });
  it('Sprachpaket-Check mit Anleitung', () => {
    expect(languagePackCheck(['de-DE']).ok).toBe(true);
    const missing = languagePackCheck(['en-US']);
    expect(missing.ok).toBe(false);
    expect(missing.message).toContain('Einstellungen');
  });
});
