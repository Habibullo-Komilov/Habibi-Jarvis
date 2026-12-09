import { describe, expect, it } from 'vitest';
import { MCP_SERVERS, WebsiteWorkflow, chooseEngine, evaluateLighthouse, evaluateScreenshotDiff, openCodeConfig } from '../src/shared/programmer2';

describe('programmer2', () => {
  it('Engine-Wahl mit ehrlichem Fallback', async () => {
    const avail = async (e: string) => e === 'openhands';
    const c = await chooseEngine('opencode', avail);
    expect(c.engine).toBe('openhands');
    expect(c.message).toContain('nicht installiert');
    const none = await chooseEngine('opencode', async () => false);
    expect(none.engine).toBeNull();
  });
  it('OpenCode-Konfig: lokales qwen3:8b + Superpowers', () => {
    const cfg = openCodeConfig();
    expect(cfg.model).toBe('qwen3:8b');
    expect(cfg.skills).toContain('test-driven-development');
    expect(cfg.privacyNote).toContain('verlassen den Laptop nicht');
  });
  it('MCP-Registry: Context7 mit Free-Limit-Hinweis', () => {
    expect(MCP_SERVERS.find((m) => m.id === 'context7')!.limitNote).toContain('Free-Limit');
    expect(MCP_SERVERS.find((m) => m.id === 'playwright')!.localOnly).toBe(true);
  });
  it('Screenshot-Diff-Schwelle', () => {
    expect(evaluateScreenshotDiff(0.03).passed).toBe(true);
    expect(evaluateScreenshotDiff(0.2).passed).toBe(false);
  });
  it('Lighthouse-Wertung ehrlich', () => {
    expect(evaluateLighthouse({ performance: 90, accessibility: 95, bestPractices: 90, seo: 90 }).ok).toBe(true);
    expect(evaluateLighthouse({ performance: 40, accessibility: 95, bestPractices: 90, seo: 90 }).message).toContain('Performance 40');
  });
  it('Workflow: keine Ausführung ohne Freigabe', () => {
    const wf = new WebsiteWorkflow('Test', 'opencode');
    wf.setReference('https://beispiel.de');
    expect(wf.createDesignMd(['#fff'], ['Arial']).ok).toBe(false);
    wf.approveRun(true);
    expect(wf.createDesignMd(['#fff'], ['Arial']).ok).toBe(true);
  });
  it('Workflow Ende-zu-Ende: Deploy nur mit separater Freigabe', async () => {
    const wf = new WebsiteWorkflow('Kunden-Seite', 'opencode');
    wf.approveRun(true);
    wf.setReference('Referenz-Seite');
    wf.createDesignMd(['#123'], ['Inter']);
    wf.buildPage('Startseite');
    const diff = await wf.compareScreenshot('http://localhost:3000', 'ref', async () => 'shot', async () => 0.02);
    expect(diff.ok).toBe(true);
    wf.checkLighthouse({ performance: 88, accessibility: 92, bestPractices: 90, seo: 95 });
    expect(wf.deploy().ok).toBe(false);
    expect(wf.approveDeploy(true).ok).toBe(true);
    expect(wf.deploy().ok).toBe(true);
    expect(wf.step).toBe('fertig');
  });
  it('Deploy-Ablehnung → Seite bleibt lokal', async () => {
    const wf = new WebsiteWorkflow('X', 'openhands');
    wf.approveRun(true);
    wf.setReference('r');
    wf.createDesignMd([], []);
    wf.buildPage('Start');
    await wf.compareScreenshot('u', 'ref', async () => 's', async () => 0.01);
    wf.checkLighthouse({ performance: 90, accessibility: 90, bestPractices: 90, seo: 90 });
    expect(wf.approveDeploy(false).message).toContain('bleibt lokal');
    expect(wf.deploy().ok).toBe(false);
  });
  it('Zu große Screenshot-Abweichung → zurück zum Bauen', async () => {
    const wf = new WebsiteWorkflow('Y', 'opencode');
    wf.approveRun(true);
    wf.setReference('r');
    wf.createDesignMd([], []);
    wf.buildPage('Start');
    const diff = await wf.compareScreenshot('u', 'ref', async () => 's', async () => 0.5);
    expect(diff.ok).toBe(false);
    expect(wf.step).toBe('seiten-bauen');
  });
});
