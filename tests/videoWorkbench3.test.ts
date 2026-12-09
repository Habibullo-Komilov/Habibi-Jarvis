import { describe, expect, it } from 'vitest';
import { TARGET_LUFS, VIDEO_TEMPLATES, VideoJob, buildHyperFramesHtml, buildKaraokeSegments, doctorCheck, renderParams, totalDurationSec } from '../src/shared/videoWorkbench3';

const project = VIDEO_TEMPLATES[0]!.build('Was ist Hypoglykämie?', ['Blutzucker zu niedrig', 'Schwitzen und Zittern', 'Traubenzucker geben']);
const readyDoctor = doctorCheck({ nodeVersion: 'v22.3.0', chromePresent: true, ffmpegPresent: true });

describe('videoWorkbench3', () => {
  it('Vorlagen erzeugen Szenen mit Zeiten, 1080×1920-HTML', () => {
    expect(project.scenes.length).toBe(5);
    expect(totalDurationSec(project)).toBe(24);
    const html = buildHyperFramesHtml(project);
    expect(html).toContain('1080');
    expect(html).toContain('1920');
    expect(html).toContain('Hypoglykämie');
  });
  it('HTML escaped Text (kein Script-Einschleusen)', () => {
    const evil = VIDEO_TEMPLATES[1]!.build('<script>alert(1)</script>', ['x']);
    expect(buildHyperFramesHtml(evil)).not.toContain('<script>alert');
  });
  it('Karaoke-Segmente mit Wort-Highlight', () => {
    const segs = buildKaraokeSegments([
      { word: 'Der', startSec: 0, endSec: 0.3 }, { word: 'Blutzucker', startSec: 0.3, endSec: 0.9 }, { word: 'ist', startSec: 0.9, endSec: 1.1 },
    ]);
    expect(segs.length).toBe(1);
    expect(segs[0]!.activeWordAt(0.5)).toBe(1);
    expect(segs[0]!.activeWordAt(2)).toBe(-1);
  });
  it('Lautheit −14 LUFS als Render-Parameter', () => {
    expect(renderParams(project).targetLufs).toBe(TARGET_LUFS);
    expect(renderParams(project).loudnormFilter).toContain('I=-14');
  });
  it('Doctor: fehlendes Chrome → ehrlicher FFmpeg-Fallback', () => {
    const d = doctorCheck({ nodeVersion: 'v22.0.0', chromePresent: false, ffmpegPresent: true });
    expect(d.hyperframesReady).toBe(false);
    expect(d.ffmpegFallback).toBe(true);
    expect(d.message).toContain('Fallback');
    expect(doctorCheck({ nodeVersion: null, chromePresent: false, ffmpegPresent: false }).ffmpegFallback).toBe(false);
  });
  it('Kein Render ohne Freigabe', () => {
    const job = new VideoJob(project, readyDoctor);
    job.probe(null);
    job.createPlan();
    expect(job.render().ok).toBe(false);
    expect(job.approve(false).ok).toBe(false);
    expect(job.render().ok).toBe(false);
  });
  it('Ablauf probe→Plan→Freigabe→Render→Verify glücklich', () => {
    const job = new VideoJob(project, readyDoctor);
    expect(job.probe(null).ok).toBe(true);
    expect(job.createPlan().plan).toContain('LUFS');
    expect(job.approve(true).ok).toBe(true);
    const r = job.render();
    expect(r.ok).toBe(true);
    expect(r.html).toContain('Hypoglykämie');
    const v = job.verify({ durationSec: 24, width: 1080, height: 1920, hasAudio: true });
    expect(v.ok).toBe(true);
    expect(job.step).toBe('fertig');
  });
  it('Verify schlägt ehrlich fehl bei falscher Auflösung/fehlendem Ton', () => {
    const job = new VideoJob(project, readyDoctor);
    job.probe(null); job.createPlan(); job.approve(true); job.render();
    const v = job.verify({ durationSec: 24, width: 720, height: 1280, hasAudio: false });
    expect(v.ok).toBe(false);
    expect(v.message).toContain('NICHT in Ordnung');
  });
  it('Probe verwirft Quelle ohne Ton', () => {
    const job = new VideoJob(project, readyDoctor);
    expect(job.probe({ durationSec: 10, width: 1080, height: 1920, hasAudio: false }).ok).toBe(false);
  });
});
