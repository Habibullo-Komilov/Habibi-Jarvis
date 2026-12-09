import { describe, expect, it } from 'vitest';
import {
  buildKnowledgeNet,
  neighborsOf,
  netSummary,
  topicDetail,
  type KnowledgeEntry,
} from '../src/shared/knowledgeNet';

const ENTRIES: KnowledgeEntry[] = [
  { topic: 'Vitalzeichen', sourceFile: 'lehrbuch-kapitel-3.pdf', terms: ['Puls', 'Blutdruck', 'Atmung'], cardIds: ['k1', 'k2'] },
  { topic: 'Herzinsuffizienz', sourceFile: 'lehrbuch-kapitel-7.pdf', terms: ['Puls', 'Blutdruck', 'Ödem'], cardIds: ['k3'] },
  { topic: 'Hygiene', sourceFile: 'lehrbuch-kapitel-3.pdf', terms: ['Desinfektion', 'Hände'] },
  { topic: 'Ernährung', sourceFile: 'notizen.txt', terms: ['Vitamine', 'Eiweiß'] },
];

describe('buildKnowledgeNet', () => {
  it('erstellt einen Knoten je Thema', () => {
    const net = buildKnowledgeNet(ENTRIES);
    expect(net.nodes.map((n) => n.topic)).toEqual(['Ernährung', 'Herzinsuffizienz', 'Hygiene', 'Vitalzeichen']);
  });

  it('verbindet Themen mit mindestens zwei gemeinsamen Begriffen', () => {
    const net = buildKnowledgeNet(ENTRIES);
    const edge = net.edges.find(
      (e) => (e.a === 'Herzinsuffizienz' && e.b === 'Vitalzeichen') || (e.a === 'Vitalzeichen' && e.b === 'Herzinsuffizienz'),
    );
    expect(edge).toBeDefined();
    expect(edge?.weight).toBe(2);
    expect(edge?.reasons.join(' ')).toContain('Puls');
  });

  it('verbindet Themen mit gleicher Quelle auch ohne gemeinsame Begriffe', () => {
    const net = buildKnowledgeNet(ENTRIES);
    const edge = net.edges.find((e) => [e.a, e.b].includes('Hygiene') && [e.a, e.b].includes('Vitalzeichen'));
    expect(edge).toBeDefined();
    expect(edge?.reasons.join(' ')).toContain('lehrbuch-kapitel-3.pdf');
    expect(edge?.weight).toBe(2);
  });

  it('erstellt keine Kante bei nur einem gemeinsamen Begriff und verschiedener Quelle', () => {
    const net = buildKnowledgeNet([
      { topic: 'A', sourceFile: 'a.pdf', terms: ['Puls', 'X'] },
      { topic: 'B', sourceFile: 'b.pdf', terms: ['Puls', 'Y'] },
    ]);
    expect(net.edges).toEqual([]);
  });

  it('fasst doppelte Themen zusammen (Quellen und Begriffe vereint)', () => {
    const net = buildKnowledgeNet([
      { topic: 'Vitalzeichen', sourceFile: 'a.pdf', terms: ['Puls'], cardIds: ['k1'] },
      { topic: 'vitalzeichen', sourceFile: 'b.pdf', terms: ['Atmung'], cardIds: ['k2'] },
    ]);
    expect(net.nodes).toHaveLength(1);
    expect(net.nodes[0].sources).toEqual(['a.pdf', 'b.pdf']);
    expect(net.nodes[0].terms).toEqual(['Puls', 'Atmung']);
    expect(net.nodes[0].cardIds).toEqual(['k1', 'k2']);
  });

  it('leere Eingabe ergibt ein leeres Netz', () => {
    const net = buildKnowledgeNet([]);
    expect(net.nodes).toEqual([]);
    expect(net.edges).toEqual([]);
  });

  it('zählt den Grad (Verbindungen) je Knoten', () => {
    const net = buildKnowledgeNet(ENTRIES);
    const vital = net.nodes.find((n) => n.topic === 'Vitalzeichen');
    expect(vital?.degree).toBe(2);
    const ernaehrung = net.nodes.find((n) => n.topic === 'Ernährung');
    expect(ernaehrung?.degree).toBe(0);
  });
});

describe('neighborsOf', () => {
  it('liefert Nachbarn mit Gewicht und Gründen, stärkste zuerst', () => {
    const net = buildKnowledgeNet(ENTRIES);
    const neighbors = neighborsOf(net, 'Vitalzeichen');
    expect(neighbors.map((n) => n.topic).sort()).toEqual(['Herzinsuffizienz', 'Hygiene']);
    expect(neighbors[0].weight).toBeGreaterThanOrEqual(neighbors[1].weight);
  });

  it('unbekanntes Thema hat keine Nachbarn', () => {
    const net = buildKnowledgeNet(ENTRIES);
    expect(neighborsOf(net, 'GibtEsNicht')).toEqual([]);
  });
});

describe('netSummary', () => {
  it('beschreibt das Netz auf Deutsch mit Zahlen', () => {
    const text = netSummary(buildKnowledgeNet(ENTRIES));
    expect(text).toContain('4 Themen');
    expect(text).toContain('Vitalzeichen');
    expect(text).toContain('Ernährung');
  });

  it('meldet ein leeres Netz ehrlich', () => {
    expect(netSummary(buildKnowledgeNet([]))).toContain('leer');
  });
});

describe('topicDetail', () => {
  it('liefert Quellen, Begriffe und Karten eines Themas', () => {
    const net = buildKnowledgeNet(ENTRIES);
    const detail = topicDetail(net, ENTRIES, 'Vitalzeichen');
    expect(detail?.sources).toEqual(['lehrbuch-kapitel-3.pdf']);
    expect(detail?.cardIds).toEqual(['k1', 'k2']);
    expect(detail?.terms).toContain('Blutdruck');
    expect(detail?.neighbors.length).toBe(2);
  });

  it('unbekanntes Thema ergibt null statt erfundener Daten', () => {
    const net = buildKnowledgeNet(ENTRIES);
    expect(topicDetail(net, ENTRIES, 'Unbekannt')).toBeNull();
  });
});
