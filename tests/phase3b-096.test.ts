// 0.96 (Phase 3B): Tests für Video-Werkbank, UIA-Protokoll, Web-Modul, Kosmos-Handsteuerung.
import { describe, expect, it } from 'vitest';
import {
  agentReelArgs,
  assFromWords,
  assTime,
  emphasisWindows,
  escapeDrawtext,
  keepRanges,
  loopCutEnd,
  musicVolumeFactor,
  parseReelCommand,
  parseSilenceDetect,
  punchInGraph,
  reelArgs,
  reelOutputName,
  signGraph,
  signLayout,
  silenceCutGraph,
  srtFromSegments,
  srtTime
} from '../src/shared/videoReel';
import { parseClickByName, parseUiaResponse, uiaRequestLine, uiaResultText } from '../src/shared/uiaProtocol';
import { formCardText, parseWebModuleCommand, researchAnswer, summarizeText, validWebUrl } from '../src/shared/webModule';
import { applyCosmosView, COSMOS_VIEW_DEFAULT, gripDistance, pinchDragDelta, twoHandZoomFactor } from '../src/shared/cosmosHand';

describe('Reel-Befehl', () => {
  it('erkennt „Mache ein Reel aus …“ mit Dateihinweis', () => {
    expect(parseReelCommand('Mache ein Reel aus Urlaub.mp4')).toEqual({ template: 'einfach', fileHint: 'Urlaub.mp4' });
    expect(parseReelCommand('Erstelle ein Agenten-Reel')).toEqual({ template: 'agenten-reel', fileHint: null });
    expect(parseReelCommand('Mache ein Sprech-Video aus mein-video')).toEqual({ template: 'sprech-video', fileHint: 'mein-video' });
  });
  it('postet nie automatisch', () => {
    expect(parseReelCommand('Poste das Reel auf Instagram')).toBeNull();
    expect(parseReelCommand('Wie ist das Wetter?')).toBeNull();
  });
});

describe('SRT aus Segmenten', () => {
  it('erzeugt gültiges SRT und sortiert', () => {
    const srt = srtFromSegments([
      { start: 2.5, end: 4, text: 'Zweiter Satz' },
      { start: 0, end: 2, text: 'Erster Satz' },
      { start: 5, end: 5, text: 'kaputt' },
      { start: 6, end: 7, text: '  ' }
    ]);
    expect(srt).toContain('00:00:00,000 --> 00:00:02,000');
    expect(srt.indexOf('Erster')).toBeLessThan(srt.indexOf('Zweiter'));
    expect(srt).not.toContain('kaputt');
  });
  it('srtTime/assTime formatieren korrekt', () => {
    expect(srtTime(83.45)).toBe('00:01:23,450');
    expect(assTime(83.45)).toBe('0:01:23.45');
  });
});

describe('ASS Wort-Untertitel', () => {
  it('erzeugt Karaoke-Gruppen mit \\k-Dauern', () => {
    const ass = assFromWords([
      { start: 0, end: 0.4, word: 'Hallo' },
      { start: 0.4, end: 0.9, word: 'Welt' },
      { start: 1, end: 1.3, word: 'heute' }
    ]);
    expect(ass).toContain('[Events]');
    expect(ass).toContain('{\\k40}Hallo');
    expect(ass).toContain('PlayResX: 1080');
    expect(ass).toContain('PlayResY: 1920');
  });
  it('entfernt ASS-Sonderzeichen aus Wörtern', () => {
    const ass = assFromWords([{ start: 0, end: 0.5, word: 'a{b}c' }]);
    expect(ass).toContain('abc');
    expect(ass).not.toContain('{b}');
  });
});

describe('Pausen schneiden', () => {
  it('parst silencedetect und berechnet behaltene Stücke', () => {
    const err = 'silence_start: 2.0\nsilence_end: 4.0 | silence_duration: 2\nsilence_start: 8.0\nsilence_end: 9.5';
    const sil = parseSilenceDetect(err);
    expect(sil).toHaveLength(2);
    const keep = keepRanges(sil, 12);
    expect(keep[0].start).toBe(0);
    expect(keep[keep.length - 1].end).toBe(12);
    expect(keep.length).toBe(3);
  });
  it('baut trim+concat-Graph', () => {
    const g = silenceCutGraph([
      { start: 0, end: 2 },
      { start: 4, end: 8 }
    ]);
    expect(g.filter).toContain('concat=n=2:v=1:a=0');
    expect(g.videoLabel).toBe('[vc]');
  });
  it('ein Stück = kein Schnitt nötig', () => {
    expect(silenceCutGraph([{ start: 0, end: 5 }]).filter).toBe('');
  });
});

describe('Reel-Filtergraph', () => {
  it('9:16 mit unscharfem Hintergrund + Untertitel + H.264/AAC', () => {
    const plan = reelArgs('C:\\Videos\\a.mp4', 'C:\\Out\\a-reel.mp4', { subtitleFile: 'C:\\Temp\\u.ass' });
    expect(plan.filterGraph).toContain('boxblur');
    expect(plan.filterGraph).toContain('1080:1920');
    expect(plan.filterGraph).toContain('subtitles=');
    expect(plan.args).toContain('libx264');
    expect(plan.args).toContain('aac');
    expect(plan.args).toContain('-n'); // nie überschreiben
  });
  it('Punch-in-Fenster erzeugen Zoom-Ausdruck', () => {
    const p = punchInGraph([{ start: 1, end: 2, zoom: 1.3 }]);
    expect(p.filter).toContain('between(t,1.00,2.00)');
    expect(punchInGraph([]).filter).toBe('');
  });
  it('Betonungen aus langen Wörtern', () => {
    const w = emphasisWindows(
      [
        { start: 1, end: 1.8, word: 'wichtig' },
        { start: 3, end: 3.1, word: 'kurz' }
      ],
      [],
      10
    );
    expect(w).toHaveLength(1);
    expect(w[0].zoom).toBe(1.25);
  });
});

describe('Text-Schild', () => {
  it('Layout: 55 % Breite, 12–18 % Höhe, Versalien, max 3 Zeilen', () => {
    const l = signLayout('Mein Jarvis arbeitet für mich', 1080, 1920);
    expect(l.boxW).toBe(594);
    expect(l.boxH).toBeGreaterThanOrEqual(Math.round(1920 * 0.12));
    expect(l.boxH).toBeLessThanOrEqual(Math.round(1920 * 0.18));
    expect(l.lines.join(' ')).toBe('MEIN JARVIS ARBEITET FÜR MICH');
    expect(l.lines.length).toBeLessThanOrEqual(3);
    expect(l.boxX).toBe(Math.round((1080 - 594) / 2));
  });
  it('langer Text bleibt lesbar (Schrift schrumpft)', () => {
    const l = signLayout('Dieser sehr lange Schildtext muss trotzdem gut lesbar bleiben', 1080, 1920);
    expect(l.fontSize).toBeGreaterThanOrEqual(28);
    expect(l.lines.length).toBeLessThanOrEqual(3);
  });
  it('drawtext wird sicher maskiert', () => {
    expect(escapeDrawtext("a:b'c%")).toBe("a\\:b\\'c\\%");
    const g = signGraph('Hallo Welt', 'C:\\Windows\\Fonts\\ariblk.ttf');
    expect(g.filter).toContain('drawbox=');
    expect(g.filter).toContain('drawtext=');
    expect(g.filter).toContain('HALLO');
    expect(g.filter).toContain('WELT');
  });
});

describe('Agenten-Reel + Loop-Schnitt', () => {
  it('Loop-Ende: harter Schnitt ohne Fade', () => {
    expect(loopCutEnd(3, 5)).toEqual({ total: 8, clip2End: 5 });
    expect(loopCutEnd(3, 5, 4.2)).toEqual({ total: 7.2, clip2End: 4.2 });
    expect(loopCutEnd(3, 5, 99).clip2End).toBe(5);
  });
  it('Agenten-Reel: zwei Clips, Schild, Musik mit afade, 1080×1920', () => {
    const plan = agentReelArgs('a.mp4', 'b.mp4', 'out.mp4', {
      signText: 'Jarvis hilft mir',
      fontFile: 'C:\\Windows\\Fonts\\ariblk.ttf',
      clip1Dur: 3,
      clip2Dur: 5,
      musicFile: 'musik.mp3',
      musicVolume: musicVolumeFactor(25)
    });
    expect(plan.filterGraph).toContain('concat=n=2');
    expect(plan.filterGraph).toContain('drawbox=');
    expect(plan.filterGraph).toContain('afade=t=out');
    expect(plan.filterGraph).toContain('volume=0.25');
    expect(plan.duration).toBe(8);
    expect(plan.args.filter((a) => a === '-i')).toHaveLength(3);
  });
  it('ohne Musik kein dritter Eingang', () => {
    const plan = agentReelArgs('a.mp4', 'b.mp4', 'out.mp4', { signText: 'Test', fontFile: 'f.ttf', clip1Dur: 2, clip2Dur: 2 });
    expect(plan.args.filter((a) => a === '-i')).toHaveLength(2);
    expect(plan.filterGraph).not.toContain('afade');
  });
  it('Ausgabename überschreibt nie', () => {
    expect(reelOutputName('Urlaub.mp4', 'einfach', () => false)).toBe('Urlaub-reel.mp4');
    expect(reelOutputName('Urlaub.mp4', 'agenten-reel', (n) => n === 'Urlaub-agenten-reel.mp4')).toBe('Urlaub-agenten-reel-2.mp4');
  });
});

describe('UIA-Protokoll', () => {
  it('Anfrage/Zeile und Antwort parsen', () => {
    expect(JSON.parse(uiaRequestLine({ id: '1', cmd: 'click', name: 'Speichern' }))).toEqual({ id: '1', cmd: 'click', name: 'Speichern' });
    expect(parseUiaResponse('{"id":"1","status":"done","detail":"ok","found":"Speichern"}')?.status).toBe('done');
    expect(parseUiaResponse('kein json')).toBeNull();
    expect(parseUiaResponse('{"id":"1","status":"vielleicht"}')).toBeNull();
  });
  it('„Klicke auf …“ erkennen', () => {
    expect(parseClickByName('Klicke auf Speichern')).toBe('Speichern');
    expect(parseClickByName('Jarvis, klick auf den Knopf Abbrechen')).toBe('Abbrechen');
    expect(parseClickByName('Wie klicke ich auf Speichern?')).toBeNull();
    expect(parseClickByName('Öffne Word')).toBeNull();
  });
  it('ehrliche Ergebnistexte', () => {
    expect(uiaResultText({ id: '1', status: 'done', detail: '' }, 'OK')).toContain('Ausgeführt');
    expect(uiaResultText({ id: '1', status: 'unverified', detail: '' }, 'OK')).toContain('Nicht sicher ausgeführt');
    expect(uiaResultText({ id: '1', status: 'failed', detail: 'nicht gefunden' }, 'OK')).toContain('Nicht ausgeführt');
  });
});

describe('Web-Modul', () => {
  it('URLs prüfen (keine lokalen Adressen, keine Zugangsdaten)', () => {
    expect(validWebUrl('example.org')).toBe('https://example.org/');
    expect(validWebUrl('http://localhost/admin')).toBeNull();
    expect(validWebUrl('https://user:pass@example.org')).toBeNull();
    expect(validWebUrl('keine url')).toBeNull();
  });
  it('Befehle erkennen', () => {
    expect(parseWebModuleCommand('Lies die Webseite example.org und fasse zusammen')).toEqual({ kind: 'read', url: 'https://example.org/' });
    expect(parseWebModuleCommand('Recherchiere Pflegeausbildung Beispielstadt')).toEqual({ kind: 'research', topic: 'Pflegeausbildung Beispielstadt' });
    const f = parseWebModuleCommand('Fülle das Formular auf example.org aus: Name=Alex, Ort=Beispielstadt');
    expect(f?.kind).toBe('prepareForm');
    if (f?.kind === 'prepareForm') expect(f.fields.Name).toBe('Alex');
  });
  it('Zusammenfassung mit Mock-Seiteninhalt + Quelle', () => {
    const page = { url: 'https://example.org/', title: 'Beispiel', text: 'Cookie\nDies ist ein längerer Beispielsatz über Pflege und Gesundheit in Beispielstadt. Noch ein Satz mit wichtigen Informationen für die Ausbildung. Kurzer Satz.' };
    const s = summarizeText(page, 2);
    expect(s.summary).toContain('Beispielsatz');
    expect(s.source).toBe('https://example.org/');
    expect(researchAnswer('Pflege', [page])).toContain('Quelle: https://example.org/');
    expect(researchAnswer('X', [])).toContain('Nicht ausgeführt');
  });
  it('Formular-Karte nennt alle Werte und Freigabe', () => {
    const txt = formCardText('https://example.org/', { Name: 'Alex' });
    expect(txt).toContain('Name: Alex');
    expect(txt).toContain('freigibst');
  });
});

describe('Kosmos-Handsteuerung', () => {
  it('Pinch-Ziehen dreht, Zittern wird ignoriert', () => {
    expect(pinchDragDelta(0.001, 0.001)).toEqual({ dYaw: 0, dTilt: 0 });
    expect(pinchDragDelta(0.1, 0).dYaw).toBeGreaterThan(0);
  });
  it('Zwei-Hand-Abstand zoomt mit Totzone', () => {
    expect(twoHandZoomFactor(0.41, 0.4)).toBe(1);
    expect(twoHandZoomFactor(0.6, 0.4)).toBeGreaterThan(1.4);
    expect(gripDistance({ x: 0, y: 0 }, { x: 0.3, y: 0.4 })).toBeCloseTo(0.5);
  });
  it('Ansicht bleibt in Grenzen', () => {
    let v = COSMOS_VIEW_DEFAULT;
    for (let i = 0; i < 20; i++) v = applyCosmosView(v, { zoomFactor: 1.7, dragDy: 1 });
    expect(v.zoom).toBeLessThanOrEqual(2.5);
    expect(v.tilt).toBeLessThanOrEqual(0.9);
    expect(Math.abs(v.yaw)).toBeLessThanOrEqual(Math.PI);
  });
});
