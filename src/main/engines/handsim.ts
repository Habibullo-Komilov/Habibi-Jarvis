// NUR für den automatischen Test (JARVIS_SMOKE=1 + JARVIS_HAND_SIM=1): spielt künstliche Handdaten ab.
// Kette: HandController (echte Gesten-Logik) → echte IPC aus dem Handfenster → Hauptprozess → Windows-Helfer → echter Mauszeiger.
// Keine Kamera. Geklickt wird nur auf das Handsteuerungsfenster selbst (zum Schluss auf „Aus“).
import { screen, type BrowserWindow } from 'electron';
import { CoreGestures, HandController, type HandAction, type Pt } from '../../shared/handlogic';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Künstliche Hand: Zeigefingerspitze bei (x, y); r = 1 offen, r = 0,2 Daumen am Zeigefinger (Pinch) */
function hand(x: number, y: number, r = 1): Pt[] {
  const lm: Pt[] = Array.from({ length: 21 }, () => ({ x, y: y + 0.1 }));
  lm[0] = { x, y: y + 0.3 };
  lm[9] = { x, y: y + 0.1 };
  lm[8] = { x, y };
  lm[4] = { x: x + r * 0.2, y };
  return lm;
}

export async function runHandSim(win: BrowserWindow, log: (...a: unknown[]) => void) {
  const say = (m: string) => {
    console.log('SIM ' + m);
    log('Handtest: ' + m);
  };
  const start = screen.getCursorScreenPoint();
  const d = screen.getPrimaryDisplay();
  const m = 0.15; // Rand bei Geschwindigkeit 1
  // Bildschirmpunkt (DIP) → Bildpunkt der künstlichen Hand (gespiegelt)
  const toImg = (px: number, py: number) => {
    const sx = (px - d.bounds.x) / (d.bounds.width - 1);
    const sy = (py - d.bounds.y) / (d.bounds.height - 1);
    return { x: 1 - (m + sx * (1 - 2 * m)), y: m + sy * (1 - 2 * m) };
  };
  const ctrl = new HandController({ speed: 1, mirror: true, autoOffMs: 60_000 });
  let t = 0;
  const counts: Record<string, number> = {};
  let lastMove: { x: number; y: number } | null = null;
  const frame = async (lm: Pt[] | null, gesture = 'Pointing_Up') => {
    t += 33;
    const acts: HandAction[] = ctrl.update({ t, landmarks: lm, gesture });
    for (const a of acts) {
      counts[a.type] = (counts[a.type] ?? 0) + 1;
      if (a.type === 'move') lastMove = a;
    }
    if (acts.length && !win.isDestroyed()) await win.webContents.executeJavaScript(`window.jarvis.handActions(${JSON.stringify(acts)})`);
    await sleep(33);
    return acts;
  };
  const hold = async (px: number, py: number, n: number, r = 1, g = 'Pointing_Up') => {
    const p = toImg(px, py);
    for (let i = 0; i < n; i++) await frame(hand(p.x, p.y, r), g);
  };
  const near = (a: { x: number; y: number }, b: { x: number; y: number }, tol = 3) => Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol;
  const results: string[] = [];
  const check = (name: string, ok: boolean, info = '') => {
    results.push(`${ok ? 'OK' : 'FEHLER'} ${name}${info ? ' – ' + info : ''}`);
    say(`${ok ? 'OK' : 'FEHLER'} ${name}${info ? ' – ' + info : ''}`);
  };

  try {
    await sleep(800);
    // 1) Zeiger folgt dem Finger
    for (const [fx, fy] of [[0.3, 0.4], [0.6, 0.6], [0.45, 0.3]]) {
      const target = { x: Math.round(d.bounds.x + fx * (d.bounds.width - 1)), y: Math.round(d.bounds.y + fy * (d.bounds.height - 1)) };
      await hold(target.x, target.y, 30);
      await sleep(250);
      const c = screen.getCursorScreenPoint();
      const lm = lastMove as { x: number; y: number } | null;
      const sent = lm ? { x: Math.round(d.bounds.x + lm.x * (d.bounds.width - 1)), y: Math.round(d.bounds.y + lm.y * (d.bounds.height - 1)) } : null;
      check(`Zeiger nach (${target.x}, ${target.y})`, near(c, target), `Mauszeiger steht bei (${c.x}, ${c.y}), zuletzt gesendet (${sent?.x}, ${sent?.y})`);
    }

    // 2) Pause: offene Hand 1 s still → Pause; danach bewegt sich der Zeiger NICHT
    const b0 = win.getBounds();
    const parkX = b0.x - 200;
    const parkY = b0.y + 200;
    await hold(parkX, parkY, 15);
    await hold(parkX, parkY, 40, 1, 'Open_Palm');
    const beforePause = screen.getCursorScreenPoint();
    const n0 = counts.move ?? 0;
    await hold(parkX - 300, parkY + 150, 20);
    const afterPause = screen.getCursorScreenPoint();
    check('Pause hält den Zeiger an', ctrl.isPaused && (counts.move ?? 0) === n0 && near(beforePause, afterPause, 1), `Pause=${ctrl.isPaused}`);
    await hold(parkX - 300, parkY + 150, 40, 1, 'Open_Palm');
    check('Pause wieder aus', !ctrl.isPaused);

    // 3) Scrollen über dem Handfenster (✌ Hand nach oben)
    const sc0 = counts.scroll ?? 0;
    const title = { x: b0.x + 110, y: b0.y + 18 };
    await hold(title.x, title.y, 20);
    for (let i = 0; i < 12; i++) await hold(title.x, title.y - i * 6, 1, 1, 'Victory');
    await hold(title.x, title.y, 10);
    check('Scrollen sendet Mausrad', (counts.scroll ?? 0) > sc0, `${(counts.scroll ?? 0) - sc0} Mausrad-Schritte`);

    // 4) Ziehen: Titel des Handfensters greifen und 150 Pixel nach links ziehen → Fenster wandert mit
    await hold(title.x, title.y, 20);
    say(`Fenster ${JSON.stringify(win.getBounds())} Inhalt ${JSON.stringify(win.getContentBounds())} Titelpunkt ${JSON.stringify(title)} Zeiger ${JSON.stringify(screen.getCursorScreenPoint())}`);
    await hold(title.x, title.y, 14, 0.2); // Pinch halten (> 350 ms)
    for (let i = 1; i <= 20; i++) await hold(title.x - i * 8, title.y, 1, 0.2);
    await hold(title.x - 160, title.y, 10, 0.2);
    await hold(title.x - 160, title.y, 5, 1); // loslassen
    await sleep(300);
    if (win.isDestroyed()) throw new Error('Handfenster wurde beim Ziehen geschlossen');
    const b1 = win.getBounds();
    check('Ziehen verschiebt das Handfenster', (counts.down ?? 0) >= 1 && (counts.up ?? 0) >= 1 && b0.x - b1.x > 60, `Fenster von x=${b0.x} nach x=${b1.x}`);

    // 5) Klick: kurzer Pinch auf den Knopf „Aus“ → Handsteuerung schaltet sich aus
    const r = (await win.webContents.executeJavaScript(
      `(() => { const b = document.querySelector('.hand-head button').getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`
    )) as { x: number; y: number };
    const wb = win.getContentBounds();
    const btn = { x: Math.round(wb.x + r.x), y: Math.round(wb.y + r.y) };
    await hold(btn.x, btn.y, 30);
    await sleep(600); // Klicksperre nach dem Ziehen abwarten
    await hold(btn.x, btn.y, 10, 0.2); // ~330 ms Pinch = Klick
    await hold(btn.x, btn.y, 4, 1);
    await sleep(1200);
    check('Klick auf „Aus“ schaltet die Handsteuerung aus', win.isDestroyed(), `Klicks gesendet: ${counts.click ?? 0}`);
  } catch (e) {
    check('Ablauf', false, (e as Error).message);
  } finally {
    // Mauszeiger dorthin zurück, wo er vorher war
    try {
      const p = screen.dipToScreenPoint(start);
      const { execFile } = await import('node:child_process');
      execFile('powershell', ['-NoProfile', '-Command', `Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${p.x},${p.y})`]);
    } catch {
      /* egal */
    }
    say(`FERTIG ${results.filter((x) => x.startsWith('OK')).length}/${results.length} · Aktionen ${JSON.stringify(counts)}`);
  }
}

/** 0.86 – NUR Test (JARVIS_HAND_SIM=core): Kern-Gesten mit künstlichen Händen – echte Logik, echte IPC aus dem Handfenster, Kern im Hauptfenster.
 *  Keine Kamera, keine Maus. Ablauf: offene Hand → Explosion · Faust → zusammen · greifen + ziehen → drehen · zweimal greifen → Ansicht wechseln
 *  (und zurück) · zum Schluss offene Hand halten (für das Bild). */
export async function runCoreSim(win: BrowserWindow, log: (...a: unknown[]) => void) {
  const say = (m: string) => {
    console.log('CORESIM ' + m);
    log('Kern-Test: ' + m);
  };
  // Hand: Handgelenk (0) unten, Mittelfinger-Ansatz (9) darüber – Abstand = Handgröße; Daumen (4) neben dem Zeigefinger (8)
  const palm = (x: number, y: number, size: number, pinch = false): Pt[] => {
    const lm: Pt[] = Array.from({ length: 21 }, () => ({ x, y }));
    lm[0] = { x, y: y + size };
    lm[5] = { x: x - size * 0.3, y };
    lm[9] = { x, y };
    lm[13] = { x: x + size * 0.2, y };
    lm[17] = { x: x + size * 0.4, y: y + size * 0.1 };
    lm[8] = { x: x - size * 0.3, y: y - size * 0.6 };
    lm[4] = pinch ? { x: x - size * 0.3 + size * 0.05, y: y - size * 0.6 } : { x: x - size * 0.9, y: y - size * 0.1 };
    return lm;
  };
  const core = new CoreGestures(true);
  let t = 0;
  const counts: Record<string, number> = {};
  const frame = async (lm: Pt[] | null, gesture = 'None') => {
    t += 33;
    const acts: HandAction[] = core.update({ t, landmarks: lm, gesture });
    for (const a of acts) if (a.type === 'core') for (const k of ['explode', 'grab', 'dx', 'cycle'] as const) if (a[k] !== undefined) counts[k] = (counts[k] ?? 0) + 1;
    if (acts.length && !win.isDestroyed()) await win.webContents.executeJavaScript(`window.jarvis.handActions(${JSON.stringify(acts)})`);
    await sleep(33);
  };
  const run = async (n: number, f: () => Pt[] | null, g = 'None') => {
    for (let i = 0; i < n; i++) await frame(f(), g);
  };
  try {
    await sleep(800);
    await run(20, () => palm(0.5, 0.5, 0.26), 'Open_Palm');
    say(`offene Hand → Explosion ${core.explode}`);
    await sleep(1200);
    await run(15, () => palm(0.5, 0.5, 0.26), 'Closed_Fist');
    say(`Faust → zusammen ${core.explode}`);
    // greifen und nach links ziehen (gespiegelt → Kern dreht nach rechts)
    for (let i = 0; i < 25; i++) await frame(palm(0.4 + i * 0.008, 0.5, 0.2, true));
    await run(5, () => palm(0.6, 0.5, 0.2, false));
    say(`greifen + drehen: ${counts.dx ?? 0} Drehschritte`);
    // zweimal kurz greifen → Ansicht wechseln, dann wieder zurück
    for (const _ of [1, 2]) {
      await run(3, () => palm(0.5, 0.5, 0.2, true));
      await run(3, () => palm(0.5, 0.5, 0.2, false));
      await run(3, () => palm(0.5, 0.5, 0.2, true));
      await run(25, () => palm(0.5, 0.5, 0.2, false));
      await sleep(1500);
    }
    say(`zweimal greifen: ${counts.cycle ?? 0} Wechsel`);
    say(`Zählung ${JSON.stringify(counts)}`);
    // zum Schluss: offene Hand halten (für das Bild)
    await run(900, () => palm(0.5, 0.5, 0.3), 'Open_Palm');
  } catch (e) {
    say('Fehler ' + (e as Error).message);
  }
}
