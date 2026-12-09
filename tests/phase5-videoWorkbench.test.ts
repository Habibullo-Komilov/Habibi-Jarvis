import { describe, expect, it } from 'vitest';
import {
  VideoWorkbench,
  STYLE_CARDS,
  getStyleCard,
  createCutPlan,
  createPlanFromStyle,
  buildFfmpegArgs,
  verifyResult,
  escapeDrawtext,
  REMOTION_TEMPLATES,
  createLernkarteScenes,
  createStickmanScenes,
  createAnatomieScenes,
  totalFrames,
  createPostDraft,
  approvePostDraft,
  formatPostText,
  normalizeHashtags,
  type VideoMetadata,
  type Segment,
} from '../src/shared/videoWorkbench';

const source: VideoMetadata = { durationSec: 30, width: 720, height: 1280, hasAudio: true, fps: 30 };

function seg(partial: Partial<Segment> = {}): Segment {
  return {
    id: 's1',
    startSec: 0,
    endSec: 10,
    speed: 1,
    overlays: [],
    zooms: [],
    transition: 'cut',
    ...partial,
  };
}

describe('VideoWorkbench Workflow', () => {
  it('Render ohne Freigabe ist unmöglich', () => {
    const wb = new VideoWorkbench();
    wb.probe(source);
    wb.plan([seg()]);
    expect(() => wb.render('in.mp4', 'out.mp4')).toThrow(/ohne Freigabe/);
  });

  it('Render vor probe/plan ist unmöglich', () => {
    const wb = new VideoWorkbench();
    expect(() => wb.render('in.mp4', 'out.mp4')).toThrow(/ohne Freigabe/);
    expect(() => wb.plan([seg()])).toThrow(/probe/);
  });

  it('vollständiger Ablauf probe → plan → freigabe → render → verify', () => {
    const wb = new VideoWorkbench();
    wb.probe(source);
    const plan = wb.plan([seg({ endSec: 12 })]);
    expect(plan.expectedDurationSec).toBe(12);
    wb.approve();
    const args = wb.render('in.mp4', 'out.mp4');
    expect(Array.isArray(args)).toBe(true);
    const result = wb.verify({ durationSec: 12.2, width: 1080, height: 1920, hasAudio: true });
    expect(result.ok).toBe(true);
    expect(wb.phase).toBe('verified');
  });

  it('abgelehnter Plan kann nicht gerendert werden', () => {
    const wb = new VideoWorkbench();
    wb.probe(source);
    wb.plan([seg()]);
    wb.reject('Text falsch');
    expect(wb.phase).toBe('rejected');
    expect(() => wb.render('in.mp4', 'out.mp4')).toThrow(/ohne Freigabe/);
  });

  it('probeFile nutzt den injizierten ProbeProvider', async () => {
    const wb = new VideoWorkbench({ probeProvider: { probe: async () => source } });
    const meta = await wb.probeFile('clip.mp4');
    expect(meta.durationSec).toBe(30);
    expect(wb.phase).toBe('probed');
  });
});

describe('Schnittplan', () => {
  it('berechnet die erwartete Dauer inkl. Tempo', () => {
    const plan = createCutPlan(source, [seg({ startSec: 0, endSec: 10, speed: 2 }), seg({ id: 's2', startSec: 10, endSec: 20, speed: 1 })]);
    expect(plan.expectedDurationSec).toBe(15);
  });

  it('lehnt Segmente hinter der Quelldauer ab', () => {
    expect(() => createCutPlan(source, [seg({ endSec: 31 })])).toThrow(/Quelldauer/);
  });

  it('lehnt leere Segmentliste ab', () => {
    expect(() => createCutPlan(source, [])).toThrow(/mindestens ein Segment/);
  });
});

describe('Stil-Karten', () => {
  it('enthält die drei Vorlagen', () => {
    expect(STYLE_CARDS.map((c) => c.id)).toEqual(['sherzodbew-ruhig', 'hook-schnell', 'erklaer-video']);
  });

  it('sherzodbew-ruhig erzeugt weiße Pillen und langsame Zooms', () => {
    const plan = createPlanFromStyle(getStyleCard('sherzodbew-ruhig'), source, [
      { id: 'sz1', startSec: 0, endSec: 5, text: 'Hallo Leben' },
    ]);
    expect(plan.segments[0].overlays[0].style).toBe('pill-white');
    expect(plan.segments[0].zooms[0].toScale).toBe(1.15);
    expect(plan.styleId).toBe('sherzodbew-ruhig');
  });

  it('hook-schnell macht aus der ersten Szene einen Hook und teilt lange Szenen', () => {
    const plan = createPlanFromStyle(getStyleCard('hook-schnell'), source, [
      { id: 'sz1', startSec: 0, endSec: 6, text: 'Stopp! Das musst du wissen' },
    ]);
    expect(plan.segments.length).toBeGreaterThan(1);
    expect(plan.segments[0].overlays[0].style).toBe('hook');
    expect(plan.segments[0].overlays[0].position).toBe('center');
    expect(plan.segments[0].speed).toBe(1.15);
  });

  it('erklaer-video nutzt große Untertitel ohne Zoom', () => {
    const plan = createPlanFromStyle(getStyleCard('erklaer-video'), source, [
      { id: 'sz1', startSec: 0, endSec: 4, text: 'So funktioniert das Herz' },
    ]);
    expect(plan.segments[0].zooms).toHaveLength(0);
    expect(plan.segments[0].overlays[0].style).toBe('subtitle-large');
    expect(plan.segments[0].overlays[0].fontSize).toBe(64);
  });

  it('Stil-Karte erzeugt über die Workbench einen Plan', () => {
    const wb = new VideoWorkbench();
    wb.probe(source);
    const plan = wb.planFromStyle('sherzodbew-ruhig', [{ id: 'a', startSec: 0, endSec: 3, text: 'Text' }]);
    expect(plan.segments).toHaveLength(1);
    expect(wb.phase).toBe('planned');
  });
});

describe('FFmpeg-Argumente', () => {
  it('erzeugt ein Array ohne Shell-String und mit 1080×1920', () => {
    const plan = createCutPlan(source, [seg({ overlays: [{ text: 'Hallo: Welt', startSec: 0, endSec: 3, position: 'bottom', style: 'pill-white' }] })]);
    const args = buildFfmpegArgs(plan, 'eingabe.mp4', 'ausgabe.mp4');
    expect(args[0]).toBe('-y');
    expect(args).toContain('eingabe.mp4');
    expect(args[args.length - 1]).toBe('ausgabe.mp4');
    expect(args).toContain('1080x1920');
    const filter = args[args.indexOf('-filter_complex') + 1];
    expect(filter).toContain('scale=1080:1920');
    expect(filter).toContain('Hallo\\: Welt');
    expect(filter).toContain('concat=n=1');
  });

  it('escapeDrawtext escaped Sonderzeichen', () => {
    expect(escapeDrawtext("a:b'c%d")).toBe("a\\:b\\'c\\%d");
  });

  it('ohne Tonspur wird kein Audio gemappt', () => {
    const silent: VideoMetadata = { ...source, hasAudio: false };
    const plan = createCutPlan(silent, [seg()]);
    const args = buildFfmpegArgs(plan, 'in.mp4', 'out.mp4');
    expect(args).not.toContain('[aout]');
  });
});

describe('Verify', () => {
  it('erkennt falsche Dauer', () => {
    const plan = createCutPlan(source, [seg({ endSec: 10 })]);
    const result = verifyResult(plan, { durationSec: 20, width: 1080, height: 1920, hasAudio: true });
    expect(result.ok).toBe(false);
    expect(result.checks.durationOk).toBe(false);
    expect(result.errors.join(' ')).toMatch(/Dauer/);
  });

  it('erkennt falsche Auflösung und fehlenden Ton', () => {
    const plan = createCutPlan(source, [seg({ endSec: 10 })]);
    const result = verifyResult(plan, { durationSec: 10, width: 720, height: 1280, hasAudio: false });
    expect(result.checks.resolutionOk).toBe(false);
    expect(result.checks.audioOk).toBe(false);
    expect(result.ok).toBe(false);
  });

  it('akzeptiert Dauer innerhalb der Toleranz', () => {
    const plan = createCutPlan(source, [seg({ endSec: 10 })]);
    expect(verifyResult(plan, { durationSec: 10.9, width: 1080, height: 1920, hasAudio: true }).ok).toBe(true);
    expect(verifyResult(plan, { durationSec: 11.5, width: 1080, height: 1920, hasAudio: true }).ok).toBe(false);
  });
});

describe('Remotion-Vorlagen (Daten)', () => {
  it('stellt drei Vorlagen mit 1080×1920 bereit', () => {
    expect(REMOTION_TEMPLATES.lernkarte.id).toBe('lernkarte-animation');
    expect(REMOTION_TEMPLATES.stickman.id).toBe('stickman-reflexion');
    expect(REMOTION_TEMPLATES.anatomie.id).toBe('anatomie-beschriftung');
    expect(REMOTION_TEMPLATES.lernkarte.width).toBe(1080);
  });

  it('Lernkarte erzeugt Frage-, Denkpause- und Antwort-Szenen', () => {
    const scenes = createLernkarteScenes({ frage: 'Was pumpt das Herz?', antwort: 'Blut', erklaerung: 'Es pumpt Blut durch den Körper.' });
    expect(scenes.map((s) => s.kind)).toEqual(['frage', 'denkpause', 'antwort', 'erklaerung']);
    expect(totalFrames(scenes)).toBe(390);
  });

  it('Stickman erzeugt eine Szene pro Textzeile plus Schluss', () => {
    const scenes = createStickmanScenes({ text: 'Zeile eins\nZeile zwei', schlussSatz: 'Bleib geduldig.' });
    expect(scenes.map((s) => s.kind)).toEqual(['einstieg', 'reflexion', 'reflexion', 'schluss']);
  });

  it('Anatomie erzeugt Modell-, Beschriftungs- und Zusammenfassungs-Szenen', () => {
    const scenes = createAnatomieScenes({
      modellName: 'Herz',
      beschriftungen: [
        { name: 'Aorta', erklaerung: 'Größte Arterie' },
        { name: 'Mitralklappe', erklaerung: 'Segelklappe links' },
      ],
    });
    expect(scenes).toHaveLength(4);
    expect(scenes[1].props.name).toBe('Aorta');
  });

  it('lehnt leere Inhalte ab', () => {
    expect(() => createLernkarteScenes({ frage: '', antwort: 'x' })).toThrow(/Frage/);
    expect(() => createAnatomieScenes({ modellName: 'Herz', beschriftungen: [] })).toThrow(/Beschriftung/);
  });
});

describe('WoopSocial-Post-Entwurf', () => {
  it('KI-Kennzeichnung ist Pflicht', () => {
    expect(() => createPostDraft({ caption: 'Hallo', aiDisclosure: false })).toThrow(/KI-Kennzeichnung/);
  });

  it('maximal 5 Hashtags, normalisiert und dedupliziert', () => {
    expect(normalizeHashtags(['#Jarvis', 'jarvis', ' Pflege '])).toEqual(['#Jarvis', '#Pflege']);
    expect(() =>
      createPostDraft({ caption: 'x', aiDisclosure: true, hashtags: ['a', 'b', 'c', 'd', 'e', 'f'] }),
    ).toThrow(/Maximal 5/);
  });

  it('Entwurf → Freigabe → formatierter Text mit KI-Hinweis', () => {
    const draft = createPostDraft({ caption: 'Mein Jarvis lernt dazu', hashtags: ['jarvis', 'pflege'], aiDisclosure: true });
    expect(draft.status).toBe('entwurf');
    const approved = approvePostDraft(draft);
    expect(approved.status).toBe('freigegeben');
    expect(() => approvePostDraft(approved)).toThrow(/Entwurf/);
    const text = formatPostText(approved);
    expect(text).toContain('#jarvis #pflege');
    expect(text).toContain('KI-Unterstützung');
  });
});
