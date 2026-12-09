import { describe, expect, it } from 'vitest';
import {
  advanceIdea,
  honestNumbers,
  ideaFromTopic,
  nextContentStep,
  pipelineBoard,
  type ContentIdea,
} from '../src/shared/contentPipeline';

const base: ContentIdea = { id: 'i1', title: 'Jarvis liest Texte', pillar: 'zukunft', status: 'idee' };

describe('pipelineBoard', () => {
  it('gruppiert in 5 Spalten mit Zählern', () => {
    const board = pipelineBoard([
      base,
      { ...base, id: 'i2', status: 'idee' },
      { ...base, id: 'i3', status: 'gepostet' },
    ]);
    expect(board.columns).toHaveLength(5);
    expect(board.columns[0]!.count).toBe(2);
    expect(board.columns[4]!.count).toBe(1);
    expect(board.total).toBe(3);
  });

  it('leere Pipeline ergibt leere Spalten, keine Fehler', () => {
    const board = pipelineBoard([]);
    expect(board.total).toBe(0);
    expect(board.columns.every((c) => c.count === 0)).toBe(true);
  });
});

describe('advanceIdea – ehrliche Übergänge', () => {
  it('erlaubt Idee → Skript', () => {
    const r = advanceIdea(base, 'skript');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.idea.status).toBe('skript');
  });

  it('verbietet den Sprung Idee → Gepostet', () => {
    const r = advanceIdea(base, 'gepostet');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('Kein Sprung');
    expect(r.idea.status).toBe('idee');
  });

  it('verbietet den Sprung Idee → Video', () => {
    expect(advanceIdea(base, 'video').ok).toBe(false);
  });

  it('Skript → Video braucht ein geschriebenes Skript', () => {
    const noScript: ContentIdea = { ...base, status: 'skript' };
    expect(advanceIdea(noScript, 'video').ok).toBe(false);
    const withScript: ContentIdea = { ...base, status: 'skript', script: 'Hook: …' };
    expect(advanceIdea(withScript, 'video').ok).toBe(true);
  });

  it('Video → Geplant braucht ein Datum', () => {
    const video: ContentIdea = { ...base, status: 'video', script: 'x' };
    expect(advanceIdea(video, 'geplant').ok).toBe(false);
    expect(advanceIdea({ ...video, plannedAt: '2026-12-10' }, 'geplant').ok).toBe(true);
  });

  it('Geplant → Gepostet braucht einen echten Link', () => {
    const planned: ContentIdea = { ...base, status: 'geplant', plannedAt: '2026-12-10' };
    expect(advanceIdea(planned, 'gepostet').ok).toBe(false);
    const withLink = { ...planned, links: [{ platform: 'instagram', url: 'https://example.invalid/reel/1' }] };
    expect(advanceIdea(withLink, 'gepostet').ok).toBe(true);
  });

  it('Rückwärts ist als Korrektur erlaubt und dokumentiert', () => {
    const r = advanceIdea({ ...base, status: 'video', script: 'x' }, 'skript');
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.note).toContain('Korrektur');
  });

  it('gleicher Status ist ehrlich „nichts zu tun“', () => {
    expect(advanceIdea(base, 'idee').ok).toBe(false);
  });
});

describe('ideaFromTopic', () => {
  it('erzeugt einen Entwurf mit Hook, Skript-Gerüst und Status Idee', () => {
    const d = ideaFromTopic('Jarvis liest Texte vor', 'zukunft');
    expect(d.idea.status).toBe('idee');
    expect(d.idea.pillar).toBe('zukunft');
    expect(d.hookSuggestion.length).toBeGreaterThan(0);
    expect(d.idea.script).toContain('Hook:');
  });

  it('Hashtags sind maximal 5 und DE/EN gemischt', () => {
    const d = ideaFromTopic('Geduld im Leben', 'leben');
    expect(d.hashtags.length).toBeLessThanOrEqual(5);
    expect(d.hashtags.every((h) => h.startsWith('#'))).toBe(true);
    expect(d.hashtags).toContain('#LifeLessons');
  });

  it('Pflege-Säule bekommt Pflege-Hashtags', () => {
    const d = ideaFromTopic('Hypoglykämie erkennen', 'helfen');
    expect(d.hashtags).toContain('#Pflege');
    expect(d.hashtags.length).toBeLessThanOrEqual(5);
  });

  it('leeres Thema wird abgelehnt', () => {
    expect(() => ideaFromTopic('  ', 'leben')).toThrow();
  });
});

describe('honestNumbers', () => {
  it('ohne Metriken steht ehrlich „keine Daten“ statt 0', () => {
    const n = honestNumbers([base, { ...base, id: 'i2', status: 'gepostet' }]);
    expect(n.views.total).toBeNull();
    expect(n.views.label).toBe('keine Daten');
    expect(n.likes.label).toBe('keine Daten');
  });

  it('summiert nur vorhandene Metriken und zählt fehlende ehrlich', () => {
    const n = honestNumbers([
      { ...base, status: 'gepostet', metrics: { views: 100, likes: 10 } },
      { ...base, id: 'i2', status: 'gepostet', metrics: { views: 50 } },
      { ...base, id: 'i3', status: 'idee' },
    ]);
    expect(n.views.total).toBe(150);
    expect(n.views.countedIdeas).toBe(2);
    expect(n.views.missingIdeas).toBe(1);
    expect(n.likes.total).toBe(10);
    expect(n.comments.label).toBe('keine Daten');
  });

  it('zählt gepostete Videos und Links ehrlich', () => {
    const n = honestNumbers([
      { ...base, status: 'gepostet', links: [{ platform: 'tiktok', url: 'https://example.invalid/v/1' }] },
      { ...base, id: 'i2', status: 'gepostet' },
    ]);
    expect(n.postedCount).toBe(2);
    expect(n.postedWithLinks).toBe(1);
  });

  it('eine echte eingetragene 0 bleibt 0 (kein „keine Daten“)', () => {
    const n = honestNumbers([{ ...base, status: 'gepostet', metrics: { views: 0 } }]);
    expect(n.views.total).toBe(0);
    expect(n.views.label).toBe('0');
  });
});

describe('nextContentStep', () => {
  it('leere Pipeline: erste Idee anlegen', () => {
    expect(nextContentStep([])).toContain('erste Video-Idee');
  });

  it('geplantes Video kommt zuerst', () => {
    const s = nextContentStep([
      base,
      { ...base, id: 'i2', title: 'Fertiges Video', status: 'geplant', plannedAt: '2026-12-10' },
    ]);
    expect(s).toContain('Fertiges Video');
    expect(s).toContain('Poste');
  });

  it('fertiges Video ohne Datum: Datum wählen', () => {
    const s = nextContentStep([{ ...base, status: 'video', script: 'x' }]);
    expect(s).toContain('Datum');
  });

  it('Idee: ausarbeiten', () => {
    expect(nextContentStep([base])).toContain('Jarvis liest Texte');
  });

  it('gepostet ohne Zahlen: echte Zahlen eintragen', () => {
    const s = nextContentStep([
      { ...base, status: 'gepostet', links: [{ platform: 'instagram', url: 'https://example.invalid/r/1' }] },
    ]);
    expect(s).toContain('echten Zahlen');
  });
});
