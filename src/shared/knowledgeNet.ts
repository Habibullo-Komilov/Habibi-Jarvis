/**
 * Wissens-Netz (Phase 8, v1.3.0) für Habibi Jarvis.
 * Zeigt, welche Lern-Themen zusammenhängen: Zwei Themen bekommen eine
 * Verbindung, wenn sie aus derselben Quelle stammen oder mindestens
 * zwei Begriffe teilen. Reine Logik (testbar) – die SVG-Karte malt
 * der Renderer. Ehrlich: Das Netz zeigt nur Zusammenhänge aus
 * Alexs eigenen Einträgen (Themen, Quellen, Begriffe). Es erfindet
 * keine Verbindungen und ersetzt keine Ausbildung.
 */

/** Ein Eintrag: ein Thema mit seiner Quelle und seinen Begriffen. */
export interface KnowledgeEntry {
  topic: string;
  sourceFile: string;
  terms: string[];
  cardIds?: string[];
}

export interface KnowledgeNode {
  topic: string;
  /** Alle Quellen-Dateien dieses Themas (ohne Doppelungen). */
  sources: string[];
  /** Alle Begriffe dieses Themas (ohne Doppelungen). */
  terms: string[];
  /** Lernkarten-IDs zu diesem Thema. */
  cardIds: string[];
  /** Anzahl der Verbindungen zu anderen Themen. */
  degree: number;
}

export interface KnowledgeEdge {
  /** Thema A (alphabetisch erstes der beiden). */
  a: string;
  /** Thema B. */
  b: string;
  /** Stärke der Verbindung: gemeinsame Begriffe + 2 je gemeinsamer Quelle. */
  weight: number;
  /** Gründe auf Deutsch, z. B. „Gleiche Quelle: …“. */
  reasons: string[];
}

export interface KnowledgeNet {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
}

export interface NeighborInfo {
  topic: string;
  weight: number;
  reasons: string[];
}

export interface TopicDetail {
  topic: string;
  sources: string[];
  terms: string[];
  cardIds: string[];
  neighbors: NeighborInfo[];
}

/** Themen-Schlüssel: Kleinschreibung ohne überflüssige Leerzeichen. */
function topicKey(topic: string): string {
  return topic.trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Begriff-Schlüssel für Vergleiche (Anzeige bleibt wie eingegeben). */
function termKey(term: string): string {
  return term.trim().replace(/\s+/g, ' ').toLowerCase();
}

function uniqueKeepOrder(values: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const v of values) {
    const trimmed = v.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
  }
  return out;
}

interface MergedTopic {
  topic: string;
  sources: string[];
  terms: string[];
  cardIds: string[];
}

/** Fasst Einträge mit gleichem Thema zusammen (Quellen/Begriffe/Karten vereint). */
function mergeEntries(entries: KnowledgeEntry[]): MergedTopic[] {
  const byKey = new Map<string, MergedTopic>();
  for (const e of entries) {
    const key = topicKey(e.topic ?? '');
    if (!key) continue;
    const existing = byKey.get(key);
    if (existing) {
      existing.sources = uniqueKeepOrder([...existing.sources, e.sourceFile ?? '']);
      existing.terms = uniqueKeepOrder([...existing.terms, ...(e.terms ?? [])]);
      existing.cardIds = uniqueKeepOrder([...existing.cardIds, ...(e.cardIds ?? [])]);
    } else {
      byKey.set(key, {
        topic: e.topic.trim().replace(/\s+/g, ' '),
        sources: uniqueKeepOrder([e.sourceFile ?? '']),
        terms: uniqueKeepOrder(e.terms ?? []),
        cardIds: uniqueKeepOrder(e.cardIds ?? []),
      });
    }
  }
  return [...byKey.values()].sort((x, y) => x.topic.localeCompare(y.topic, 'de'));
}

/**
 * Baut das Wissens-Netz: Knoten je Thema, Kanten zwischen Themen mit
 * gemeinsamer Quelle oder mindestens zwei gemeinsamen Begriffen.
 * Das Gewicht wächst mit der Zahl der Gemeinsamkeiten.
 */
export function buildKnowledgeNet(entries: KnowledgeEntry[]): KnowledgeNet {
  const topics = mergeEntries(entries ?? []);
  const edges: KnowledgeEdge[] = [];
  const degree = new Map<string, number>(topics.map((t) => [t.topic, 0]));

  for (let i = 0; i < topics.length; i++) {
    for (let j = i + 1; j < topics.length; j++) {
      const left = topics[i];
      const right = topics[j];
      const rightSources = new Set(right.sources.map((s) => s.toLowerCase()));
      const sharedSources = left.sources.filter((s) => rightSources.has(s.toLowerCase()));
      const rightTerms = new Map(right.terms.map((t) => [termKey(t), t]));
      const sharedTerms = left.terms.filter((t) => rightTerms.has(termKey(t)));

      if (sharedSources.length === 0 && sharedTerms.length < 2) continue;

      const reasons: string[] = [];
      for (const s of sharedSources) reasons.push(`Gleiche Quelle: ${s}`);
      if (sharedTerms.length > 0) reasons.push(`Gemeinsame Begriffe: ${sharedTerms.join(', ')}`);
      const weight = sharedTerms.length + sharedSources.length * 2;
      edges.push({ a: left.topic, b: right.topic, weight, reasons });
      degree.set(left.topic, (degree.get(left.topic) ?? 0) + 1);
      degree.set(right.topic, (degree.get(right.topic) ?? 0) + 1);
    }
  }

  edges.sort((x, y) => y.weight - x.weight || x.a.localeCompare(y.a, 'de') || x.b.localeCompare(y.b, 'de'));
  const nodes: KnowledgeNode[] = topics.map((t) => ({
    topic: t.topic,
    sources: t.sources,
    terms: t.terms,
    cardIds: t.cardIds,
    degree: degree.get(t.topic) ?? 0,
  }));
  return { nodes, edges };
}

/** Nachbar-Themen eines Themas, stärkste Verbindung zuerst. */
export function neighborsOf(net: KnowledgeNet, topic: string): NeighborInfo[] {
  const key = topicKey(topic);
  const node = net.nodes.find((n) => topicKey(n.topic) === key);
  if (!node) return [];
  const out: NeighborInfo[] = [];
  for (const e of net.edges) {
    if (e.a === node.topic) out.push({ topic: e.b, weight: e.weight, reasons: e.reasons });
    else if (e.b === node.topic) out.push({ topic: e.a, weight: e.weight, reasons: e.reasons });
  }
  return out.sort((x, y) => y.weight - x.weight || x.topic.localeCompare(y.topic, 'de'));
}

/** Kurze deutsche Zusammenfassung des Netzes (ehrlich auch bei leerem Netz). */
export function netSummary(net: KnowledgeNet): string {
  if (net.nodes.length === 0) {
    return 'Dein Wissens-Netz ist noch leer. Lege Themen mit Quellen und Begriffen an, dann zeigt Jarvis dir die Zusammenhänge.';
  }
  const parts: string[] = [
    `Dein Wissens-Netz hat ${net.nodes.length} ${net.nodes.length === 1 ? 'Thema' : 'Themen'} und ${net.edges.length} ${net.edges.length === 1 ? 'Verbindung' : 'Verbindungen'}.`,
  ];
  const connected = [...net.nodes].sort((x, y) => y.degree - x.degree || x.topic.localeCompare(y.topic, 'de'));
  const top = connected[0];
  if (top && top.degree > 0) {
    parts.push(`Am stärksten vernetzt ist „${top.topic}“ mit ${top.degree} ${top.degree === 1 ? 'Verbindung' : 'Verbindungen'}.`);
  }
  const isolated = net.nodes.filter((n) => n.degree === 0).map((n) => n.topic);
  if (isolated.length > 0 && net.nodes.length > 1) {
    parts.push(
      `Noch ohne Verbindung: ${isolated.join(', ')}. Ergänze gemeinsame Begriffe oder Quellen, damit das Netz wächst.`,
    );
  }
  const cardCount = net.nodes.reduce((sum, n) => sum + n.cardIds.length, 0);
  if (cardCount > 0) {
    parts.push(`Insgesamt ${cardCount} ${cardCount === 1 ? 'Lernkarte ist' : 'Lernkarten sind'} den Themen zugeordnet.`);
  }
  return parts.join(' ');
}

/**
 * Details zu einem Thema: Quellen, Begriffe, Lernkarten und Nachbarn.
 * Unbekanntes Thema → null (ehrlich, nichts erfunden).
 */
export function topicDetail(net: KnowledgeNet, entries: KnowledgeEntry[], topic: string): TopicDetail | null {
  const key = topicKey(topic);
  const merged = mergeEntries(entries ?? []).find((t) => topicKey(t.topic) === key);
  const node = net.nodes.find((n) => topicKey(n.topic) === key);
  if (!merged && !node) return null;
  const name = node?.topic ?? merged?.topic ?? topic.trim();
  return {
    topic: name,
    sources: node?.sources ?? merged?.sources ?? [],
    terms: node?.terms ?? merged?.terms ?? [],
    cardIds: node?.cardIds ?? merged?.cardIds ?? [],
    neighbors: neighborsOf(net, name),
  };
}
