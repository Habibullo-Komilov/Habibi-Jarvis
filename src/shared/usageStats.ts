/**
 * Werkzeug-Nutzungs-Übersicht (Phase 8, v1.3.0) für Habibi Jarvis.
 *
 * Zählt nur lokal, wie oft Alex welche Jarvis-Funktion öffnet –
 * ausschließlich Zähler + Zeitpunkt, niemals Inhalte (keine Texte,
 * keine Fragen, keine Dateien). Keine Cloud, kein Versand. So sieht
 * er ehrlich, was er wirklich nutzt und was lange ungenutzt bleibt,
 * und kann ungenutzte Panels ausblenden (Ausblenden löscht nichts).
 * Reine Logik ohne Framework-Importe.
 */

// ---------------------------------------------------------------------------
// Typen
// ---------------------------------------------------------------------------

export interface UsageCounter {
  functionId: string;
  count: number;
  /** ISO-Zeitpunkt der letzten Nutzung (nur Zeit, kein Inhalt). */
  lastUsedAt?: string;
}

export interface UsageStats {
  counters: Record<string, UsageCounter>;
  /** Ausgeblendete Panel-IDs – nur Anzeige, löscht keine Zähler. */
  hiddenPanels: string[];
}

export interface RankingEntry {
  functionId: string;
  label: string;
  count: number;
  lastUsedAt?: string;
}

export interface LongUnusedEntry {
  functionId: string;
  label: string;
  count: number;
  lastUsedAt?: string;
  /** Tage seit letzter Nutzung; null = noch nie genutzt. */
  daysSinceUse: number | null;
  /** Ehrlicher deutscher Text, z. B. „noch nie genutzt". */
  text: string;
}

// ---------------------------------------------------------------------------
// Bekannte Jarvis-Funktionen (Standard-Beschriftungen)
// ---------------------------------------------------------------------------

export const DEFAULT_FUNCTION_LABELS: Record<string, string> = {
  team: 'Agenten-Team',
  wissen: 'Wissensbasis & Examen',
  video: 'Video-Werkbank',
  handy: 'Handy-Steuerung',
  gebetszeiten: 'Gebetszeiten',
  kosmos: 'Kosmos',
  ocr: 'Jarvis liest (OCR)',
  uebersetzer: 'Übersetzer',
  recherche: 'Recherche',
  notfall: 'Notfall-Hilfe',
  programmierer: 'Programmierer',
};

export type LabelMap = Record<string, string>;

function labelFor(functionId: string, labels: LabelMap): string {
  return labels[functionId] ?? DEFAULT_FUNCTION_LABELS[functionId] ?? functionId;
}

function toDate(now: Date | string): Date {
  const d = now instanceof Date ? now : new Date(now);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

// ---------------------------------------------------------------------------
// Zählen (nur Zähler + Zeit, keine Inhalte)
// ---------------------------------------------------------------------------

/** Leere Statistik: keine Zähler, nichts ausgeblendet. */
export function emptyStats(): UsageStats {
  return { counters: {}, hiddenPanels: [] };
}

/**
 * Zählt eine Nutzung (+1) und merkt sich nur den Zeitpunkt.
 * Es werden bewusst keine Inhalte übergeben oder gespeichert –
 * die Funktion kennt nur die Funktions-ID. Liefert eine neue
 * Statistik, das Original bleibt unverändert.
 */
export function recordUse(stats: UsageStats, functionId: string, now: Date | string): UsageStats {
  const id = (functionId ?? '').trim();
  if (!id) return { counters: { ...stats.counters }, hiddenPanels: [...stats.hiddenPanels] };
  const prev = stats.counters[id];
  const counter: UsageCounter = {
    functionId: id,
    count: (prev?.count ?? 0) + 1,
    lastUsedAt: toDate(now).toISOString(),
  };
  return {
    counters: { ...stats.counters, [id]: counter },
    hiddenPanels: [...stats.hiddenPanels],
  };
}

/**
 * Rangliste der genutzten Funktionen, absteigend nach Anzahl.
 * Bei Gleichstand entscheidet die jüngere Nutzung, dann das Label.
 * Funktionen ohne Nutzung (Zähler 0) tauchen ehrlich nicht auf.
 */
export function usageRanking(stats: UsageStats, labels: LabelMap = {}): RankingEntry[] {
  return Object.values(stats.counters)
    .filter((c) => c.count > 0)
    .map((c) => ({
      functionId: c.functionId,
      label: labelFor(c.functionId, labels),
      count: c.count,
      lastUsedAt: c.lastUsedAt,
    }))
    .sort((a, b) => {
      if (b.count !== a.count) return b.count - a.count;
      const at = a.lastUsedAt ? Date.parse(a.lastUsedAt) : 0;
      const bt = b.lastUsedAt ? Date.parse(b.lastUsedAt) : 0;
      if (bt !== at) return bt - at;
      return a.label.localeCompare(b.label, 'de');
    });
}

/**
 * Funktionen ohne Nutzung seit mindestens `days` Tagen (Standard 14).
 * Nie genutzte Funktionen stehen ehrlich als „noch nie genutzt" oben.
 * Die betrachtete Funktionsliste: alle bekannten Labels plus alle
 * gezählten IDs (oder eine übergebene Liste).
 */
export function longUnused(
  stats: UsageStats,
  now: Date | string,
  days = 14,
  labels: LabelMap = {},
  allFunctionIds?: string[],
): LongUnusedEntry[] {
  const nowMs = toDate(now).getTime();
  const thresholdMs = Math.max(0, days) * 24 * 60 * 60 * 1000;
  const ids = new Set<string>(
    allFunctionIds ?? [...Object.keys(DEFAULT_FUNCTION_LABELS), ...Object.keys(stats.counters)],
  );

  const entries: LongUnusedEntry[] = [];
  for (const id of ids) {
    const counter = stats.counters[id];
    const label = labelFor(id, labels);
    if (!counter || counter.count === 0 || !counter.lastUsedAt) {
      entries.push({
        functionId: id,
        label,
        count: counter?.count ?? 0,
        lastUsedAt: counter?.lastUsedAt,
        daysSinceUse: null,
        text: 'noch nie genutzt',
      });
      continue;
    }
    const elapsed = nowMs - Date.parse(counter.lastUsedAt);
    if (elapsed >= thresholdMs) {
      const daysSinceUse = Math.floor(elapsed / (24 * 60 * 60 * 1000));
      entries.push({
        functionId: id,
        label,
        count: counter.count,
        lastUsedAt: counter.lastUsedAt,
        daysSinceUse,
        text: `seit ${daysSinceUse} Tagen nicht genutzt`,
      });
    }
  }

  // Nie genutzte zuerst, danach die am längsten ungenutzten.
  return entries.sort((a, b) => {
    if (a.daysSinceUse === null && b.daysSinceUse !== null) return -1;
    if (a.daysSinceUse !== null && b.daysSinceUse === null) return 1;
    if (a.daysSinceUse !== null && b.daysSinceUse !== null && a.daysSinceUse !== b.daysSinceUse) {
      return b.daysSinceUse - a.daysSinceUse;
    }
    return a.label.localeCompare(b.label, 'de');
  });
}

// ---------------------------------------------------------------------------
// Panels ausblenden (nur Anzeige – löscht nichts)
// ---------------------------------------------------------------------------

/**
 * Blendet ein Panel aus oder wieder ein (Umschalter).
 * Die Nutzungs-Zähler bleiben vollständig erhalten.
 */
export function togglePanelHidden(stats: UsageStats, panelId: string): UsageStats {
  const id = (panelId ?? '').trim();
  if (!id) return { counters: { ...stats.counters }, hiddenPanels: [...stats.hiddenPanels] };
  const hiddenPanels = stats.hiddenPanels.includes(id)
    ? stats.hiddenPanels.filter((p) => p !== id)
    : [...stats.hiddenPanels, id];
  return { counters: { ...stats.counters }, hiddenPanels };
}

/** Die sichtbaren Panels: alle minus die ausgeblendeten. */
export function visiblePanels(stats: UsageStats, allPanels: string[]): string[] {
  const hidden = new Set(stats.hiddenPanels);
  return (allPanels ?? []).filter((p) => !hidden.has(p));
}

// ---------------------------------------------------------------------------
// Ehrliche Texte
// ---------------------------------------------------------------------------

/** Datenschutz-Hinweis für die Anzeige. */
export function usagePrivacyNote(): string {
  return 'Nur lokal gezählt, keine Inhalte, keine Cloud: Jarvis merkt sich nur, wie oft du eine Funktion öffnest und wann zuletzt – niemals, was du gefragt oder geschrieben hast. Nichts wird versendet.';
}

/**
 * Deutscher Zusammenfassungs-Text, z. B.
 * „Am meisten genutzt: Wissensbasis & Examen (12×)".
 * Leere Statistik wird ehrlich als solche benannt.
 */
export function usageSummary(stats: UsageStats, now: Date | string, labels: LabelMap = {}): string {
  const ranking = usageRanking(stats, labels);
  if (ranking.length === 0) {
    return 'Noch keine Nutzung gezählt. Sobald du Funktionen öffnest, steht hier ehrlich, was du am meisten nutzt.';
  }
  const top = ranking[0];
  const totalUses = ranking.reduce((sum, r) => sum + r.count, 0);
  const parts = [`Am meisten genutzt: ${top.label} (${top.count}×).`];
  if (ranking.length > 1) {
    const rest = ranking.slice(1, 4).map((r) => `${r.label} (${r.count}×)`).join(', ');
    parts.push(`Danach: ${rest}.`);
  }
  parts.push(`Insgesamt ${totalUses} Nutzungen bei ${ranking.length} Funktion${ranking.length === 1 ? '' : 'en'} gezählt.`);
  const unused = longUnused(stats, now, 14, labels);
  if (unused.length > 0) {
    parts.push(`${unused.length} Funktion${unused.length === 1 ? ' ist' : 'en sind'} seit über 14 Tagen ungenutzt oder noch nie genutzt – du kannst sie unten ausblenden, wenn sie dich stören.`);
  }
  return parts.join(' ');
}
