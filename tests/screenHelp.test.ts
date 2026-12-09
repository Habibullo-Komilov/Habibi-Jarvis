import { describe, expect, it } from 'vitest';
import { cursorInImage, drawMarker, parseScreenCommand, SCREEN_DEFAULT_Q, screenSystemPrompt } from '../src/shared/screenHelp';

describe('Bildschirm-Hilfe: Befehle', () => {
  it('erkennt Bitten mit und ohne Frage', () => {
    expect(parseScreenCommand('Jarvis, schau auf meinen Bildschirm: warum geht das nicht?')).toEqual({ question: 'warum geht das nicht?' });
    expect(parseScreenCommand('Schau dir mal meinen Bildschirm an')).toEqual({ question: SCREEN_DEFAULT_Q });
    expect(parseScreenCommand('Guck mal auf den Bildschirm, wo ist hier der Speichern-Knopf?')).toEqual({ question: 'wo ist hier der Speichern-Knopf?' });
    expect(parseScreenCommand('Was siehst du auf meinem Bildschirm?')).toEqual({ question: SCREEN_DEFAULT_Q });
    expect(parseScreenCommand('Bildschirm-Hilfe')).toEqual({ question: SCREEN_DEFAULT_Q });
    expect(parseScreenCommand('Hilf mir mit diesem Programm. Ich finde den Export nicht')).toEqual({ question: 'Ich finde den Export nicht' });
  });
  it('verwechselt nichts', () => {
    for (const s of ['Was siehst du?', 'Mach den Bildschirm heller', 'Bildschirm aus', 'Schau auf den Kalender']) expect(parseScreenCommand(s), s).toBeNull();
  });
  it('Anweisung: nur erklären, keine Geheimnisse vorlesen', () => {
    const p = screenSystemPrompt('Alex');
    expect(p).toMatch(/roter? Kreis/);
    expect(p).toMatch(/Passwörter/);
    expect(p).toMatch(/nie, du hättest etwas angeklickt/);
  });
});

describe('Bildschirm-Hilfe: Mauszeiger markieren', () => {
  it('rechnet die Mausposition ins verkleinerte Foto um', () => {
    expect(cursorInImage({ x: 960, y: 540 }, { x: 0, y: 0, width: 1920, height: 1080 }, { width: 1600, height: 900 })).toEqual({ x: 800, y: 450 });
    expect(cursorInImage({ x: 2500, y: 10 }, { x: 0, y: 0, width: 1920, height: 1080 }, { width: 1600, height: 900 })).toBeNull();
    expect(cursorInImage({ x: 2000, y: 100 }, { x: 1920, y: 0, width: 1920, height: 1080 }, { width: 960, height: 540 })).toEqual({ x: 40, y: 50 });
  });
  it('malt einen roten Ring (und bleibt im Bild)', () => {
    const w = 100;
    const h = 100;
    const img = new Uint8Array(w * h * 4);
    drawMarker(img, w, h, 50, 50, 10);
    const px = (x: number, y: number) => [...img.slice((y * w + x) * 4, (y * w + x) * 4 + 4)];
    expect(px(61, 50)).toEqual([40, 40, 255, 255]); // auf dem Ring
    expect(px(50, 50)).toEqual([0, 0, 0, 0]); // Mitte frei
    drawMarker(img, w, h, 0, 0, 10); // Rand: kein Absturz
    drawMarker(img, w, h, 99, 99, 10);
  });
});
