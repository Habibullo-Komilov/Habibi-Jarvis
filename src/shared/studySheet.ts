/**
 * Lernblatt-Generator (Phase 8, v1.3.0) für Habibi Jarvis.
 * Macht aus Alexs eigenen Fakten (mit Quellen) ein strukturiertes
 * Lernblatt: Definition, Wichtig, Merke, Prüfung – plus Diagramm-
 * Daten, Eselsbrücken-Gerüst und Quellenliste. Reine Datenlogik
 * (testbar) – das hübsche HTML malt der Renderer. Ehrlich: Ohne
 * Fakten entsteht ein leeres Blatt mit Hinweis statt erfundener
 * Inhalte. Das Blatt ersetzt keine Ausbildung – immer in der
 * eigenen Quelle nachprüfen.
 */

export type StudySheetStyle = 'glas-tafel' | 'pastell' | 'concept-map' | 'feynman' | 'minimal';

export interface StudyFact {
  text: string;
  source: string;
}

export interface StudySection {
  heading: string;
  bullets: string[];
  color: string;
}

export interface StudyDiagram {
  kind: 'flow' | 'cycle' | 'compare' | 'none';
  items: string[];
}

export interface StudySheet {
  topic: string;
  style: StudySheetStyle;
  sections: StudySection[];
  diagram: StudyDiagram;
  mnemonics: string[];
  summary: string;
  sources: string[];
}

export interface TenTerm {
  term: string;
  short: string;
  source: string;
}

export interface TenTermsSheet {
  /** Genau die Begriffe für das Bild (höchstens 10). */
  terms: TenTerm[];
  /** true, wenn wirklich 10 Begriffe vorhanden sind. */
  complete: boolean;
  /** Wie viele Begriffe noch fehlen (0, wenn komplett). */
  missing: number;
  /** Ehrlicher Hinweis auf Deutsch. */
  note: string;
  sources: string[];
}

export interface FlashcardSuggestion {
  front: string;
  back: string;
  topic: string;
}

/** Farben je Stil und Abschnitt (Definition, Wichtig, Merke, Prüfung). */
const STYLE_COLORS: Record<StudySheetStyle, [string, string, string, string]> = {
  'glas-tafel': ['#7dd3fc', '#a5b4fc', '#fda4af', '#6ee7b7'],
  pastell: ['#bae6fd', '#ddd6fe', '#fecdd3', '#bbf7d0'],
  'concept-map': ['#38bdf8', '#818cf8', '#fb7185', '#34d399'],
  feynman: ['#fde68a', '#fcd34d', '#fca5a5', '#86efac'],
  minimal: ['#e5e7eb', '#e5e7eb', '#e5e7eb', '#e5e7eb'],
};

export const STUDY_SHEET_NOTE: string =
  'Lernblatt aus deinen eigenen Fakten – es ersetzt keine Ausbildung. Prüfe jeden Punkt in deiner Quelle nach.';

const FEYNMAN_NOTE: string =
  'Feynman-Stil: vereinfachte, kurze Sätze zum Verstehen. Die genaue Fach-Formulierung steht in deiner Quelle – lerne sie dort nach.';

function cleanFacts(facts: StudyFact[]): StudyFact[] {
  const seen = new Set<string>();
  const out: StudyFact[] = [];
  for (const f of facts ?? []) {
    const text = (f.text ?? '').trim().replace(/\s+/g, ' ');
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ text, source: (f.source ?? '').trim() });
  }
  return out;
}

function uniqueSources(facts: StudyFact[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const f of facts) {
    if (!f.source) continue;
    const key = f.source.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(f.source);
  }
  return out;
}

/** Kurzes Etikett aus einem Fakt (erste Wörter) für Diagramme und Fragen. */
function shortLabel(text: string, words = 5): string {
  const parts = text.replace(/[.!?;:]+$/, '').split(/\s+/);
  const label = parts.slice(0, words).join(' ');
  return parts.length > words ? `${label} …` : label;
}

/**
 * Feynman-Vereinfachung: lange Sätze an Kommas in kurze Sätze teilen.
 * Der Inhalt bleibt der Fakt selbst – nur die Satzlänge ändert sich.
 */
function simplifyForFeynman(text: string): string {
  const sentences = text.split(/(?<=[.!?])\s+/).filter(Boolean);
  const short: string[] = [];
  for (const s of sentences) {
    const clean = s.trim().replace(/[.!?]+$/, '');
    if (!clean) continue;
    const wordCount = clean.split(/\s+/).length;
    if (wordCount <= 12) {
      short.push(`${clean}.`);
    } else {
      const chunks = clean.split(/,\s+/).filter(Boolean);
      for (const chunk of chunks) {
        const c = chunk.trim();
        if (c) short.push(`${c.charAt(0).toUpperCase()}${c.slice(1)}.`);
      }
    }
  }
  return short.length > 0 ? short.join(' ') : text;
}

/**
 * Baut ein Lernblatt aus Fakten mit Quellen.
 * Aufbau: „Definition“ (erster Fakt), „Wichtig“ (alle weiteren Fakten),
 * „Merke“ (die kürzesten Fakten zum Einprägen), „Prüfung“ (Übungsfragen,
 * die nur auf die Fakten verweisen – keine neuen Inhalte).
 * Ohne Fakten: ehrlich leeres Blatt mit Hinweis, nichts erfunden.
 */
export function buildStudySheet(topic: string, facts: StudyFact[], style: StudySheetStyle): StudySheet {
  const cleanTopic = topic?.trim() ? topic.trim() : 'Ohne Thema';
  const colors = STYLE_COLORS[style] ?? STYLE_COLORS.minimal;
  const clean = cleanFacts(facts);
  const sources = uniqueSources(clean);
  const render = (text: string): string => (style === 'feynman' ? simplifyForFeynman(text) : text);

  if (clean.length === 0) {
    return {
      topic: cleanTopic,
      style,
      sections: [
        {
          heading: 'Noch keine Fakten',
          bullets: [
            `Zu „${cleanTopic}“ liegen noch keine Fakten mit Quelle vor.`,
            'Jarvis erfindet hier nichts. Füge Fakten aus deinem Lehrbuch oder deinen Unterlagen hinzu, dann entsteht dein Lernblatt.',
          ],
          color: colors[0],
        },
      ],
      diagram: { kind: 'none', items: [] },
      mnemonics: [],
      summary: `Leeres Lernblatt zu „${cleanTopic}“: Noch keine Fakten vorhanden. ${STUDY_SHEET_NOTE}`,
      sources: [],
    };
  }

  const definition = clean[0];
  const rest = clean.slice(1);
  const shortest = [...clean].sort((a, b) => a.text.length - b.text.length).slice(0, 3);

  const sections: StudySection[] = [
    { heading: 'Definition', bullets: [render(definition.text)], color: colors[0] },
    {
      heading: 'Wichtig',
      bullets: rest.length > 0 ? rest.map((f) => render(f.text)) : ['Nur ein Fakt vorhanden – ergänze weitere Fakten aus deiner Quelle.'],
      color: colors[1],
    },
    {
      heading: 'Merke',
      bullets: shortest.map((f) => `Merke: ${render(f.text)}`),
      color: colors[2],
    },
    {
      heading: 'Prüfung',
      bullets: clean.slice(0, 3).map((f) => `Übungsfrage: Erkläre in eigenen Worten: „${shortLabel(f.text, 7)}“ – die Antwort steht oben im Blatt.`),
      color: colors[3],
    },
  ];

  const isCycle = /kreislauf|zyklus|kreis/i.test(cleanTopic);
  const diagram: StudyDiagram =
    clean.length >= 3
      ? { kind: isCycle ? 'cycle' : 'flow', items: clean.slice(0, 5).map((f) => shortLabel(f.text, 4)) }
      : { kind: 'none', items: [] };

  const letters = clean.slice(0, 5).map((f) => f.text.charAt(0).toUpperCase()).join('-');
  const mnemonics: string[] = [
    `Eselsbrücken-Gerüst aus den Anfangsbuchstaben: ${letters}. Erfinde dazu deinen eigenen Merksatz – selbst erfundene Sätze bleiben am besten im Kopf.`,
  ];

  const summaryParts = [
    `Lernblatt zu „${cleanTopic}“: ${clean.length} ${clean.length === 1 ? 'Fakt' : 'Fakten'} aus ${sources.length} ${sources.length === 1 ? 'Quelle' : 'Quellen'}.`,
  ];
  if (style === 'feynman') summaryParts.push(FEYNMAN_NOTE);
  summaryParts.push(STUDY_SHEET_NOTE);

  return { topic: cleanTopic, style, sections, diagram, mnemonics, summary: summaryParts.join(' '), sources };
}

/**
 * „10 Begriffe“-Bild: genau 10 Begriffe mit Kurzerklärung und Quelle.
 * Weniger als 10 → ehrlicher Hinweis, wie viele fehlen. Mehr als 10 →
 * die ersten 10 (ohne Doppelungen) plus Hinweis auf den Rest.
 */
export function tenTermsSheet(terms: TenTerm[]): TenTermsSheet {
  const seen = new Set<string>();
  const clean: TenTerm[] = [];
  for (const t of terms ?? []) {
    const term = (t.term ?? '').trim();
    if (!term) continue;
    const key = term.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({
      term,
      short: (t.short ?? '').trim() || 'Kurzerklärung fehlt – bitte aus deiner Quelle ergänzen.',
      source: (t.source ?? '').trim(),
    });
  }
  const picked = clean.slice(0, 10);
  const missing = Math.max(0, 10 - picked.length);
  const sources = uniqueSources(picked.map((t) => ({ text: t.term, source: t.source })));
  let note: string;
  if (missing > 0) {
    note = `Nur ${picked.length} von 10 Begriffen vorhanden – ergänze noch ${missing} ${missing === 1 ? 'Begriff' : 'Begriffe'} aus deiner Quelle. Jarvis erfindet keine Begriffe dazu.`;
  } else if (clean.length > 10) {
    note = `10 Begriffe ausgewählt (${clean.length - 10} weitere vorhanden, hier nicht gezeigt). Quellen stehen am Bild – prüfe jeden Begriff dort nach.`;
  } else {
    note = 'Alle 10 Begriffe vorhanden. Quellen stehen am Bild – prüfe jeden Begriff dort nach. Ersetzt keine Ausbildung.';
  }
  return { terms: picked, complete: missing === 0, missing, note, sources };
}

/**
 * Macht aus einem Lernblatt Lernkarten-Vorschläge: eine Karte zur
 * Definition, je eine zu den „Wichtig“-Punkten und den „Merke“-Sätzen.
 * Leeres Blatt → ehrlich keine Karten.
 */
export function studySheetToFlashcards(sheet: StudySheet): FlashcardSuggestion[] {
  const cards: FlashcardSuggestion[] = [];
  const byHeading = (heading: string): StudySection | undefined => sheet.sections.find((s) => s.heading === heading);

  const definition = byHeading('Definition');
  if (definition && definition.bullets.length > 0) {
    cards.push({ front: `Was ist ${sheet.topic}?`, back: definition.bullets.join(' '), topic: sheet.topic });
  }
  const important = byHeading('Wichtig');
  if (important) {
    for (const bullet of important.bullets) {
      if (bullet.startsWith('Nur ein Fakt vorhanden')) continue;
      cards.push({ front: `Erkläre zu ${sheet.topic}: ${shortLabel(bullet, 6)}`, back: bullet, topic: sheet.topic });
    }
  }
  const remember = byHeading('Merke');
  if (remember) {
    for (const bullet of remember.bullets) {
      const back = bullet.replace(/^Merke:\s*/, '');
      cards.push({ front: `Merke dir zu ${sheet.topic}: Worum geht es bei „${shortLabel(back, 5)}“?`, back, topic: sheet.topic });
    }
  }
  return cards.slice(0, 12);
}
