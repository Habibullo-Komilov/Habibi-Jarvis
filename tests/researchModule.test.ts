import { describe, expect, it } from 'vitest';
import { RateLimitError, buildReport, checkBlocklist, filterLast30Days, makeCooperationDraft, runResearch, unlockSend, type ResearchSource } from '../src/shared/researchModule';

const src = (title: string, daysAgo: number | null): ResearchSource => ({
  type: 'web', title, url: `https://beispiel.de/${title}`, text: `${title} ist ein wichtiges Thema. Mehr dazu hier.`,
  publishedAt: daysAgo === null ? null : new Date(Date.now() - daysAgo * 86400000).toISOString(),
});

describe('researchModule', () => {
  it('Blocklist: OSINT, Instagram, Kalt-E-Mail gesperrt', () => {
    expect(checkBlocklist('Adresse von Max Mustermann finden').blocked).toBe(true);
    expect(checkBlocklist('Instagram Accounts auslesen').blocked).toBe(true);
    expect(checkBlocklist('Kalt-E-Mail an Firmen senden').blocked).toBe(true);
    expect(checkBlocklist('Pflege-Trends 2026').blocked).toBe(false);
  });
  it('30-Tage-Filter trennt alt/aktuell/undatiert', () => {
    const r = filterLast30Days([src('neu', 2), src('alt', 90), src('ohne', null)], new Date());
    expect(r.recent.length).toBe(1);
    expect(r.old.length).toBe(1);
    expect(r.undated.length).toBe(1);
  });
  it('Bericht: Aussage ohne Quelle = „Lead, keine Tatsache“', () => {
    const s = src('Quelle1', 1);
    const report = buildReport('Thema', [{ text: 'Belegte Aussage.', source: s }, { text: 'Unbelegte Behauptung.', source: null }], [s]);
    expect(report.claims[0]!.label).toBe('Tatsache (mit Quelle)');
    expect(report.claims[1]!.label).toBe('Lead, keine Tatsache');
    expect(report.markdown).toContain('Lead, keine Tatsache');
    expect(report.sendLocked).toBe(true);
  });
  it('Recherche-Ablauf mit Quellen + Blocklist-Abbruch', async () => {
    const ok = await runResearch('Jarvis Content Ideen', { web: async () => [src('A', 1), src('B', 3)] });
    expect(ok.ok).toBe(true);
    expect(ok.report!.sources.length).toBe(2);
    const blocked = await runResearch('Instagram Follower analysieren', { web: async () => [] });
    expect(blocked.ok).toBe(false);
    expect(blocked.message).toContain('AGB');
  });
  it('Rate-Limit wird ehrlich gemeldet, nicht umgangen', async () => {
    const r = await runResearch('Thema', { github: async () => { throw new RateLimitError(60); }, web: async () => [src('A', 1)] });
    expect(r.rateLimited).toBe(true);
    expect(r.message).toContain('60 s');
    expect(r.report!.sources.length).toBe(1);
  });
  it('Kooperation: Entwurf mit sendLocked, Entsperren nur mit Freigabe + bekanntem Kontakt', () => {
    const draft = makeCooperationDraft('Firma Beispiel', [src('A', 1)]);
    expect(draft.sendLocked).toBe(true);
    expect(unlockSend(draft, { userApproved: false, knownContact: true }).ok).toBe(false);
    expect(unlockSend(draft, { userApproved: true, knownContact: false }).ok).toBe(false);
    const unlocked = unlockSend(draft, { userApproved: true, knownContact: true });
    expect(unlocked.ok).toBe(true);
    expect(unlocked.draft.sendLocked).toBe(false);
  });
});
