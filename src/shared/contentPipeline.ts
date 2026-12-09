/**
 * Content-Pipeline (Phase 8, v1.3.0) für Habibi Jarvis.
 * Alex postet täglich faceless Jarvis-Videos in drei Säulen
 * (Leben verstehen / Menschen helfen / Zukunft bauen). Diese Pipeline
 * hält Ideen ehrlich fest: Status-Schritte ohne Sprünge, Zahlen nur
 * aus echten eingetragenen Metriken („keine Daten“ statt erfundener 0),
 * Hashtags maximal 5 im DE/EN-Mix. Reine Logik, keine Framework-Importe.
 */

export type Pillar = 'leben' | 'helfen' | 'zukunft';

export type IdeaStatus = 'idee' | 'skript' | 'video' | 'geplant' | 'gepostet';

export interface ContentIdea {
  id: string;
  title: string;
  pillar: Pillar;
  status: IdeaStatus;
  hook?: string;
  script?: string;
  plannedAt?: string;
  links?: { platform: string; url: string }[];
  metrics?: { views?: number; likes?: number; comments?: number };
}

export const PILLAR_LABELS: Record<Pillar, string> = {
  leben: 'Leben verstehen',
  helfen: 'Menschen helfen',
  zukunft: 'Zukunft bauen',
};

export const STATUS_ORDER: IdeaStatus[] = ['idee', 'skript', 'video', 'geplant', 'gepostet'];

export const STATUS_LABELS: Record<IdeaStatus, string> = {
  idee: 'Idee',
  skript: 'Skript',
  video: 'Video',
  geplant: 'Geplant',
  gepostet: 'Gepostet',
};

// ---------------------------------------------------------------------------
// Pipeline-Board: Spalten je Status + Zähler
// ---------------------------------------------------------------------------

export interface PipelineColumn {
  status: IdeaStatus;
  label: string;
  ideas: ContentIdea[];
  count: number;
}

export interface PipelineBoard {
  columns: PipelineColumn[];
  total: number;
}

/** Gruppiert Ideen in Status-Spalten (feste Reihenfolge, mit Zählern). */
export function pipelineBoard(ideas: ContentIdea[]): PipelineBoard {
  const list = ideas ?? [];
  const columns = STATUS_ORDER.map((status) => {
    const inColumn = list.filter((i) => i.status === status);
    return { status, label: STATUS_LABELS[status], ideas: inColumn, count: inColumn.length };
  });
  return { columns, total: list.length };
}

// ---------------------------------------------------------------------------
// Status weiterbewegen: ehrliche Übergangs-Regeln, keine Sprünge
// ---------------------------------------------------------------------------

export type AdvanceResult =
  | { ok: true; idea: ContentIdea; note: string }
  | { ok: false; idea: ContentIdea; reason: string };

function hasText(v: string | undefined): boolean {
  return !!v && v.trim().length > 0;
}

/**
 * Bewegt eine Idee im Status weiter – ehrlich und ohne Sprünge:
 * - Vorwärts geht es nur Schritt für Schritt (Idee → Skript → Video →
 *   Geplant → Gepostet). Ein Sprung von Idee zu Gepostet ist verboten.
 * - Skript → Video braucht ein geschriebenes Skript.
 * - Video → Geplant braucht ein Datum (plannedAt).
 * - Geplant → Gepostet braucht mindestens einen echten Link als Beweis.
 * - Rückwärts ist als Korrektur erlaubt und wird dokumentiert.
 * Bei Ablehnung bleibt die Idee unverändert und der Grund steht im Ergebnis.
 */
export function advanceIdea(idea: ContentIdea, to: IdeaStatus): AdvanceResult {
  const fromIdx = STATUS_ORDER.indexOf(idea.status);
  const toIdx = STATUS_ORDER.indexOf(to);
  if (toIdx === fromIdx) {
    return { ok: false, idea, reason: `„${idea.title}“ ist schon im Status „${STATUS_LABELS[to]}“ – nichts zu tun.` };
  }
  if (toIdx < fromIdx) {
    return {
      ok: true,
      idea: { ...idea, status: to },
      note: `Zurückgesetzt von „${STATUS_LABELS[idea.status]}“ auf „${STATUS_LABELS[to]}“ (Korrektur, dokumentiert).`,
    };
  }
  if (toIdx > fromIdx + 1) {
    return {
      ok: false,
      idea,
      reason: `Kein Sprung von „${STATUS_LABELS[idea.status]}“ zu „${STATUS_LABELS[to]}“ – erst „${STATUS_LABELS[STATUS_ORDER[fromIdx + 1]!]}“ erledigen.`,
    };
  }
  // Genau ein Schritt vorwärts – Voraussetzungen ehrlich prüfen.
  if (to === 'video' && !hasText(idea.script)) {
    return { ok: false, idea, reason: 'Erst das Skript schreiben – ohne Skript gibt es kein Video.' };
  }
  if (to === 'geplant' && !hasText(idea.plannedAt)) {
    return { ok: false, idea, reason: 'Erst ein Datum eintragen (geplant für …) – „geplant“ ohne Datum ist kein Plan.' };
  }
  if (to === 'gepostet' && !(idea.links && idea.links.some((l) => hasText(l.url)))) {
    return { ok: false, idea, reason: 'Erst den echten Link zum Post eintragen – ohne Link kein Beweis, dass es gepostet ist.' };
  }
  return {
    ok: true,
    idea: { ...idea, status: to },
    note: `„${idea.title}“ ist jetzt: ${STATUS_LABELS[to]}.`,
  };
}

// ---------------------------------------------------------------------------
// Idee aus Thema: Entwurf mit Hook- und Hashtag-Vorschlag (max. 5)
// ---------------------------------------------------------------------------

export interface IdeaDraft {
  idea: ContentIdea;
  hashtags: string[];
  hookSuggestion: string;
  note: string;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

function topicHashtag(topic: string): string {
  const words = topic
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1));
  return words.length ? `#${words.join('')}` : '#Jarvis';
}

const PILLAR_HASHTAGS: Record<Pillar, string[]> = {
  leben: ['#LebenVerstehen', '#LifeLessons', '#Gedanken', '#Mindset'],
  helfen: ['#MenschenHelfen', '#Pflege', '#NursingLife', '#Pflegeausbildung'],
  zukunft: ['#HabibiJarvis', '#KI', '#AI', '#ZukunftBauen'],
};

const PILLAR_HOOKS: Record<Pillar, (topic: string) => string> = {
  leben: (t) => `Hast du dich schon einmal gefragt, was ${t} für dein Leben bedeutet?`,
  helfen: (t) => `3 Dinge über ${t}, die in der Pflege wirklich helfen.`,
  zukunft: (t) => `Mein Jarvis kann jetzt ${t} – schau dir das an.`,
};

/**
 * Macht aus einem Thema einen ehrlichen Ideen-Entwurf: Hook-Vorschlag,
 * Skript-Gerüst zum Ausfüllen und Hashtag-Vorschlag (maximal 5,
 * DE/EN-Mix). Status ist „idee“ – gepostet wird nichts automatisch.
 */
export function ideaFromTopic(topic: string, pillar: Pillar): IdeaDraft {
  const t = (topic ?? '').trim();
  if (!t) throw new Error('Bitte ein Thema angeben, z. B. „Jarvis liest Texte vor“.');
  const title = t.charAt(0).toUpperCase() + t.slice(1);
  const hookSuggestion = PILLAR_HOOKS[pillar](t);
  const hashtags = [...PILLAR_HASHTAGS[pillar], topicHashtag(t)].slice(0, 5);
  const script = [
    `Hook: ${hookSuggestion}`,
    `Punkt 1: Was ist ${t}? (in einfachen Worten erklären)`,
    'Punkt 2: Zeigen, wie es funktioniert (faceless, keine Personen).',
    'Punkt 3: Warum hilft das im Alltag?',
    'Ende: Merke dir das – und schreib in die Kommentare, was Jarvis als Nächstes lernen soll.',
  ].join('\n');
  return {
    idea: {
      id: `idee-${slugify(t) || 'ohne-titel'}`,
      title,
      pillar,
      status: 'idee',
      hook: hookSuggestion,
      script,
    },
    hashtags,
    hookSuggestion,
    note: 'Entwurf – Hook und Skript bitte prüfen und anpassen. Gepostet wird erst nach deiner Freigabe, mit KI-Kennzeichnung.',
  };
}

// ---------------------------------------------------------------------------
// Ehrliche Zahlen: Summen nur aus vorhandenen Metriken
// ---------------------------------------------------------------------------

export interface MetricSummary {
  /** Summe – oder null, wenn es gar keine Daten gibt (nie erfundene 0). */
  total: number | null;
  /** Anzeige: Zahl als Text oder ehrlich „keine Daten“. */
  label: string;
  countedIdeas: number;
  missingIdeas: number;
}

export interface HonestNumbers {
  views: MetricSummary;
  likes: MetricSummary;
  comments: MetricSummary;
  postedCount: number;
  postedWithLinks: number;
  totalIdeas: number;
  note: string;
}

function summarizeMetric(ideas: ContentIdea[], key: 'views' | 'likes' | 'comments'): MetricSummary {
  let total = 0;
  let counted = 0;
  for (const idea of ideas) {
    const v = idea.metrics?.[key];
    if (typeof v === 'number' && Number.isFinite(v)) {
      total += v;
      counted += 1;
    }
  }
  if (counted === 0) {
    return { total: null, label: 'keine Daten', countedIdeas: 0, missingIdeas: ideas.length };
  }
  return { total, label: String(total), countedIdeas: counted, missingIdeas: ideas.length - counted };
}

/**
 * Summiert nur Metriken, die wirklich eingetragen sind. Fehlt ein Wert,
 * zählt er nicht als 0 mit – er wird als fehlend gezählt, und ohne
 * jegliche Daten steht ehrlich „keine Daten“ da.
 */
export function honestNumbers(ideas: ContentIdea[]): HonestNumbers {
  const list = ideas ?? [];
  const posted = list.filter((i) => i.status === 'gepostet');
  return {
    views: summarizeMetric(list, 'views'),
    likes: summarizeMetric(list, 'likes'),
    comments: summarizeMetric(list, 'comments'),
    postedCount: posted.length,
    postedWithLinks: posted.filter((i) => i.links?.some((l) => hasText(l.url))).length,
    totalIdeas: list.length,
    note: 'Alle Zahlen kommen nur aus eingetragenen Metriken. Fehlende Werte werden nicht als 0 erfunden.',
  };
}

// ---------------------------------------------------------------------------
// Nächster sinnvoller Schritt (deutscher Satz)
// ---------------------------------------------------------------------------

/**
 * Nennt den nächsten sinnvollen Schritt: Das am weitesten fortgeschrittene
 * offene Video zuerst (geplant → Video → Skript → Idee), danach fehlende
 * Zahlen bei geposteten Videos. Ehrlich: Es wird nichts versprochen,
 * nur der nächste konkrete Handgriff genannt.
 */
export function nextContentStep(ideas: ContentIdea[]): string {
  const list = ideas ?? [];
  if (!list.length) return 'Lege deine erste Video-Idee an – ein Thema reicht, Jarvis macht den Entwurf.';

  const planned = list.find((i) => i.status === 'geplant');
  if (planned) {
    return `Poste das geplante Video „${planned.title}“${planned.plannedAt ? ` (geplant: ${planned.plannedAt})` : ''} und trage danach den Link ein.`;
  }
  const video = list.find((i) => i.status === 'video');
  if (video) return `Das Video „${video.title}“ ist fertig – wähle jetzt ein Datum und setze es auf „Geplant“.`;

  const script = list.find((i) => i.status === 'skript');
  if (script) {
    return hasText(script.script)
      ? `Das Skript für „${script.title}“ steht – erstelle den Video-Plan und gib ihn zur Freigabe.`
      : `Schreibe das Skript für „${script.title}“ zu Ende, dann kann das Video entstehen.`;
  }
  const idea = list.find((i) => i.status === 'idee');
  if (idea) return `Arbeite die Idee „${idea.title}“ aus: Hook prüfen, Skript schreiben, dann weiter zu „Skript“.`;

  const postedNoMetrics = list.find(
    (i) => i.status === 'gepostet' && i.metrics?.views === undefined && i.metrics?.likes === undefined && i.metrics?.comments === undefined,
  );
  if (postedNoMetrics) {
    return `Trage die echten Zahlen (Aufrufe, Likes, Kommentare) für „${postedNoMetrics.title}“ ein – ohne Daten keine ehrliche Auswertung.`;
  }
  return 'Alles ist gepostet und ausgewertet – Zeit für eine neue Idee in einer der drei Säulen.';
}
