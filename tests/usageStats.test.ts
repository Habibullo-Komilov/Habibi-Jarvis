import { describe, expect, it } from 'vitest';
import {
  emptyStats,
  longUnused,
  recordUse,
  togglePanelHidden,
  usagePrivacyNote,
  usageRanking,
  usageSummary,
  visiblePanels,
} from '../src/shared/usageStats';

const NOW = new Date('2026-12-09T12:00:00Z');

describe('emptyStats', () => {
  it('liefert leere Statistik ohne Zähler und ohne versteckte Panels', () => {
    const s = emptyStats();
    expect(s.counters).toEqual({});
    expect(s.hiddenPanels).toEqual([]);
  });
});

describe('recordUse', () => {
  it('zählt +1 und speichert nur Zähler und Zeitpunkt', () => {
    const s1 = recordUse(emptyStats(), 'wissen', NOW);
    expect(s1.counters.wissen.count).toBe(1);
    expect(s1.counters.wissen.lastUsedAt).toBe(NOW.toISOString());
    const s2 = recordUse(s1, 'wissen', new Date('2026-12-09T13:00:00Z'));
    expect(s2.counters.wissen.count).toBe(2);
    expect(s2.counters.wissen.lastUsedAt).toBe('2026-12-09T13:00:00.000Z');
  });

  it('lässt das Original unverändert (immutabel)', () => {
    const s = emptyStats();
    recordUse(s, 'team', NOW);
    expect(s.counters).toEqual({});
  });

  it('speichert keine Inhalte: Zähler hat nur ID, Anzahl, Zeit', () => {
    const s = recordUse(emptyStats(), 'video', NOW);
    expect(Object.keys(s.counters.video).sort()).toEqual(['count', 'functionId', 'lastUsedAt']);
  });

  it('leere Funktions-ID wird ehrlich ignoriert', () => {
    const s = recordUse(emptyStats(), '  ', NOW);
    expect(s.counters).toEqual({});
  });
});

describe('usageRanking', () => {
  it('sortiert absteigend nach Anzahl mit deutschem Label', () => {
    let s = emptyStats();
    s = recordUse(s, 'video', NOW);
    s = recordUse(s, 'wissen', NOW);
    s = recordUse(s, 'wissen', NOW);
    s = recordUse(s, 'wissen', NOW);
    s = recordUse(s, 'team', NOW);
    s = recordUse(s, 'team', NOW);
    const ranking = usageRanking(s);
    expect(ranking.map((r) => r.functionId)).toEqual(['wissen', 'team', 'video']);
    expect(ranking[0].label).toBe('Wissensbasis & Examen');
    expect(ranking[0].count).toBe(3);
  });

  it('bei Gleichstand gewinnt die jüngere Nutzung', () => {
    let s = emptyStats();
    s = recordUse(s, 'kosmos', new Date('2026-12-08T10:00:00Z'));
    s = recordUse(s, 'ocr', new Date('2026-12-09T10:00:00Z'));
    expect(usageRanking(s)[0].functionId).toBe('ocr');
  });

  it('übergebene Label-Map hat Vorrang, unbekannte IDs fallen auf die ID zurück', () => {
    let s = recordUse(emptyStats(), 'wissen', NOW);
    s = recordUse(s, 'unbekannt-x', NOW);
    const ranking = usageRanking(s, { wissen: 'Mein Wissen' });
    expect(ranking.find((r) => r.functionId === 'wissen')?.label).toBe('Mein Wissen');
    expect(ranking.find((r) => r.functionId === 'unbekannt-x')?.label).toBe('unbekannt-x');
  });

  it('leere Statistik → leere Rangliste', () => {
    expect(usageRanking(emptyStats())).toEqual([]);
  });
});

describe('longUnused', () => {
  it('nie genutzte Funktionen stehen ehrlich als „noch nie genutzt" in der Liste', () => {
    const unused = longUnused(emptyStats(), NOW);
    expect(unused.length).toBeGreaterThan(0);
    expect(unused.every((u) => u.text === 'noch nie genutzt')).toBe(true);
    expect(unused.every((u) => u.daysSinceUse === null)).toBe(true);
  });

  it('kürzlich genutzte Funktionen tauchen nicht auf', () => {
    const s = recordUse(emptyStats(), 'wissen', new Date('2026-12-08T12:00:00Z'));
    const unused = longUnused(s, NOW, 14);
    expect(unused.find((u) => u.functionId === 'wissen')).toBeUndefined();
  });

  it('Zeitgrenze: genau 14 Tage alt zählt als lange ungenutzt, 13 Tage nicht', () => {
    const at14 = recordUse(emptyStats(), 'wissen', new Date('2026-11-25T12:00:00Z'));
    expect(longUnused(at14, NOW, 14).find((u) => u.functionId === 'wissen')?.daysSinceUse).toBe(14);
    const at13 = recordUse(emptyStats(), 'wissen', new Date('2026-11-26T12:00:00Z'));
    expect(longUnused(at13, NOW, 14).find((u) => u.functionId === 'wissen')).toBeUndefined();
  });

  it('nie genutzte stehen vor lange ungenutzten', () => {
    const s = recordUse(emptyStats(), 'wissen', new Date('2026-11-01T12:00:00Z'));
    const unused = longUnused(s, NOW, 14);
    const wissenIdx = unused.findIndex((u) => u.functionId === 'wissen');
    expect(wissenIdx).toBeGreaterThan(0);
    expect(unused[0].text).toBe('noch nie genutzt');
    expect(unused[wissenIdx].text).toContain('Tagen nicht genutzt');
  });

  it('eigene Funktionsliste kann übergeben werden', () => {
    const unused = longUnused(emptyStats(), NOW, 14, {}, ['team', 'video']);
    expect(unused.map((u) => u.functionId).sort()).toEqual(['team', 'video']);
  });
});

describe('togglePanelHidden / visiblePanels', () => {
  it('Ausblenden löscht keine Zähler', () => {
    let s = recordUse(emptyStats(), 'kosmos', NOW);
    s = recordUse(s, 'kosmos', NOW);
    const hidden = togglePanelHidden(s, 'kosmos');
    expect(hidden.hiddenPanels).toContain('kosmos');
    expect(hidden.counters.kosmos.count).toBe(2);
    expect(usageRanking(hidden)[0].count).toBe(2);
  });

  it('zweites Umschalten blendet wieder ein', () => {
    const s = togglePanelHidden(togglePanelHidden(emptyStats(), 'video'), 'video');
    expect(s.hiddenPanels).toEqual([]);
  });

  it('visiblePanels filtert ausgeblendete Panels heraus', () => {
    const s = togglePanelHidden(emptyStats(), 'kosmos');
    expect(visiblePanels(s, ['team', 'kosmos', 'video'])).toEqual(['team', 'video']);
    expect(visiblePanels(emptyStats(), [])).toEqual([]);
  });
});

describe('usageSummary / usagePrivacyNote', () => {
  it('leere Statistik wird ehrlich benannt', () => {
    expect(usageSummary(emptyStats(), NOW)).toContain('Noch keine Nutzung gezählt');
  });

  it('nennt die meistgenutzte Funktion mit Anzahl', () => {
    let s = emptyStats();
    s = recordUse(s, 'wissen', NOW);
    s = recordUse(s, 'wissen', NOW);
    s = recordUse(s, 'team', NOW);
    const text = usageSummary(s, NOW);
    expect(text).toContain('Am meisten genutzt: Wissensbasis & Examen (2×)');
    expect(text).toContain('Insgesamt 3 Nutzungen');
  });

  it('Datenschutz-Hinweis: nur lokal, keine Inhalte, keine Cloud', () => {
    const note = usagePrivacyNote();
    expect(note).toContain('Nur lokal gezählt, keine Inhalte, keine Cloud');
  });
});
