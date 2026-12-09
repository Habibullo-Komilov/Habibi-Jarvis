// Text Engine (Teil B): Text als Word-Datei, Text in ein Programm einfügen, markierten Text holen und bearbeiten lassen.
// Jede Aktion läuft nur nach Klick des Benutzers; vor jedem Tastendruck wird das Zielfenster geprüft.
import { BrowserWindow, clipboard, ClipboardItem, ipcMain, shell } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { buildXlsx, uniqueFile } from '../xlsx';
import { parseSheet, SHEET_PROMPT } from '../../shared/sheet';
import { FLYER_PROMPT, flyerHtml, parseFlyer } from '../../shared/flyer';
import type { Settings } from '../../shared/types';
import { brandApplies, logoDataUrl, type BrandKit } from '../../shared/brand';
import { applyShortened, parseShortened, reviewFlyer, reviewOutline, reviewSentence, SHORTEN_SYSTEM, shortenUserText } from '../../shared/designReview';
import { fallbackOutline, INTERVIEW_QUESTIONS, INTERVIEW_SYSTEM, interviewUserText } from '../../shared/interview';
import { editInstruction, isBlockedWindow, isWordDocumentWindow, matchWindow, type EditOp, type WinInfo } from '../../shared/textactions';
import { saveDocx } from '../docx';
import { saveOffice } from '../office';
import { pickUserImages } from '../officeGraphics';
import { clampSlides, sectionsFor, wishesPrompt, type OfficeWishes } from '../../shared/officeWishes';
import { chooseTemplate, cleanOutline, graphicForSection, NO_SOURCES, sourceCandidates, officeSystemPrompt, officeUserPrompt, parseOutline, type OfficeKind, type Outline } from '../../shared/office';
import type { WinHelper } from '../winhelper';
import type { AppLauncher } from '../apps';
import type { AiEngine } from './ai';
import { keepAliveFor } from './ai';
import { errMsg, type MainCtx } from './context';

export interface TextDeps {
  helper: WinHelper;
  apps: AppLauncher;
  ai: AiEngine;
  documentsDir: () => string;
  /** Prozess-IDs von Jarvis selbst (eigene Fenster nie als Ziel) */
  ownPids: () => number[];
  showJarvis: () => void;
  window: () => BrowserWindow | null;
  /** 0.83: „Mein Business-Design“ – null, wenn aus */
  brandKit: () => BrandKit | null;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shortTitle = (t: string) => (t.length > 50 ? t.slice(0, 47) + '…' : t);

/** Zwischenablage sichern und später zurückspielen (alle Formate: Text, HTML, Bild …) */
async function saveClipboard(log: (...a: unknown[]) => void) {
  const saved: ClipboardItem[] = [];
  try {
    for (const item of await clipboard.read()) {
      // Inhalte sofort lesen – später wäre die Zwischenablage schon überschrieben
      const parts: Record<string, Blob> = {};
      for (const type of item.types) {
        try {
          const v = await item.getType(type);
          if (v instanceof Blob) parts[type] = v;
        } catch {
          /* Format nicht lesbar – überspringen */
        }
      }
      if (Object.keys(parts).length) saved.push(new ClipboardItem(parts));
    }
  } catch (e) {
    log('Zwischenablage konnte nicht gesichert werden:', errMsg(e));
  }
  return async () => {
    try {
      if (saved.length) await clipboard.write(saved);
      else clipboard.clear();
    } catch (e) {
      log('Zwischenablage konnte nicht zurückgespielt werden:', errMsg(e));
    }
  };
}

export function createTextEngine(ctx: MainCtx, deps: TextDeps) {
  const { log } = ctx;
  /** Das zuletzt benutzte fremde Fenster (bevor Jarvis nach vorne kam) */
  let lastOther: WinInfo | null = null;
  let poll: ReturnType<typeof setInterval> | null = null;

  async function remember() {
    try {
      const w = await deps.helper.foreground();
      if (w && w.hwnd && !deps.ownPids().includes(Number((w as any).pid)) && w.title) lastOther = { hwnd: Number(w.hwnd), title: w.title, proc: w.proc };
    } catch {
      /* Helfer nicht bereit – nächstes Mal */
    }
  }
  /** Solange Jarvis nicht vorne ist: alle 1,5 s merken, welches Fenster vorne ist */
  function watchFocus(win: BrowserWindow) {
    const startPoll = () => {
      if (poll) return;
      void remember();
      poll = setInterval(() => void remember(), 1500);
    };
    const stopPoll = () => {
      if (poll) clearInterval(poll);
      poll = null;
    };
    win.on('blur', startPoll);
    win.on('focus', stopPoll);
    win.on('closed', stopPoll);
    if (!win.isFocused()) startPoll();
  }

  /** Ziel bestimmen: benanntes Programm (offenes Fenster oder neu starten) oder das zuletzt benutzte Fenster */
  async function resolveTarget(app: string | null): Promise<WinInfo | { docx: true }> {
    if (!app) {
      if (!lastOther) throw new Error('Ich weiß nicht, in welches Fenster. Klick kurz in das Programm, komm zurück zu Jarvis und sag es noch einmal – oder nenne das Programm („in Word“).');
      return lastOther;
    }
    const wins = (await deps.helper.windows()).filter((w) => !deps.ownPids().includes(Number((w as any).pid)));
    const isWord = /^(microsoft\s+)?word$/i.test(app.trim());
    if (isWord) {
      const doc = wins.find(isWordDocumentWindow);
      return doc ?? { docx: true }; // kein offenes Dokument → neues Word-Dokument mit dem Text
    }
    const found = matchWindow(app, wins);
    if (found) return found;
    // Programm noch nicht offen → starten (Teil A) und bis 10 s auf das Fenster warten
    const opened = await deps.apps.handle(`öffne ${app}`);
    if (!opened || !opened.startsWith('Ich öffne')) throw new Error(opened ?? `Ich kenne das Programm „${app}“ nicht.`);
    for (let i = 0; i < 20; i++) {
      await sleep(500);
      const w = matchWindow(app, await deps.helper.windows());
      if (w) {
        await sleep(600); // Programm fertig laden lassen
        return w;
      }
    }
    throw new Error(`${app} ist gestartet, aber ich finde sein Fenster nicht. Bitte noch einmal versuchen.`);
  }

  /** Text als .docx speichern und in Word öffnen */
  async function toDocx(text: string) {
    // 0.83: Business-Design (Kopfzeile mit Logo, Fußzeile, Schrift), wenn es für den Inhalt gilt
    const kit = deps.brandKit();
    const useKit = kit && brandApplies(kit.brand, chooseTemplate(text.slice(0, 2000))) ? kit : null;
    const file = saveDocx(deps.documentsDir(), text, new Date(), useKit);
    log('Word-Datei erstellt:', file.split(/[\\/]/).pop(), `(${text.length} Zeichen${useKit ? ', Business-Design' : ''})`);
    const err = await shell.openPath(file);
    if (err) return `Die Datei ist gespeichert (${file}), aber Word ließ sich nicht öffnen: ${err}`;
    return `Ich habe ein Word-Dokument${useKit ? ' in deinem Business-Design' : ''} erstellt und geöffnet: Dokumente\\Jarvis\\${file.split(/[\\/]/).pop()}`;
  }

  /** Text in ein Fenster einfügen (Strg+V) – mit Prüfung, Zwischenablage kommt danach zurück */
  async function pasteInto(target: WinInfo, text: string) {
    if (isBlockedWindow(target.title)) {
      log('Einfügen abgelehnt (geschütztes Fenster)');
      throw new Error(`In „${shortTitle(target.title)}“ schreibe ich aus Sicherheitsgründen nicht (Anmeldung, Passwort oder Bank).`);
    }
    const restore = await saveClipboard(log);
    await clipboard.writeText(text);
    try {
      const r = await deps.helper.keys(target.hwnd, 'v');
      if (!r.ok) throw new Error(`Ich konnte „${shortTitle(target.title)}“ nicht nach vorne holen – nichts eingefügt. (${r.error ?? ''})`);
      await sleep(500); // Programm liest die Zwischenablage
      log(`Text eingefügt in ${target.proc || 'Programm'} (${text.length} Zeichen)`);
      return `Eingefügt in „${shortTitle(target.title)}“. Bitte kurz prüfen, ob alles richtig steht.`;
    } finally {
      await restore();
    }
  }

  async function insert(app: string | null, hwnd: number | null, text: string) {
    if (!text.trim()) throw new Error('Es gibt keinen Text zum Einfügen.');
    if (text.length > 50_000) throw new Error('Der Text ist zu lang (max. 50 000 Zeichen).');
    let target: WinInfo | { docx: true };
    if (hwnd) {
      const wins = await deps.helper.windows();
      const w = wins.find((x) => Number(x.hwnd) === hwnd);
      if (!w) throw new Error('Das Fenster von vorhin ist nicht mehr offen. Bitte markiere den Text noch einmal.');
      target = { hwnd, title: w.title, proc: w.proc };
    } else target = await resolveTarget(app);
    if ('docx' in target) return toDocx(text);
    return pasteInto(target, text);
  }

  /** Markierten Text im zuletzt benutzten Fenster holen (Strg+C) – Zwischenablage kommt danach zurück */
  async function grabSelection(): Promise<{ text: string; title: string; hwnd: number }> {
    const target = lastOther;
    if (!target) throw new Error('Ich weiß nicht, wo der Text markiert ist. Markiere ihn, wechsle dann zu Jarvis und sag es noch einmal.');
    if (isBlockedWindow(target.title)) throw new Error(`Aus „${shortTitle(target.title)}“ lese ich aus Sicherheitsgründen nichts (Anmeldung, Passwort oder Bank).`);
    const restore = await saveClipboard(log);
    const marker = `jarvis-leer-${Date.now()}`;
    await clipboard.writeText(marker);
    try {
      const r = await deps.helper.keys(target.hwnd, 'c');
      if (!r.ok) throw new Error(`Ich konnte „${shortTitle(target.title)}“ nicht nach vorne holen. (${r.error ?? ''})`);
      let text = '';
      for (let i = 0; i < 8; i++) {
        await sleep(150);
        text = await clipboard.readText();
        if (text !== marker) break;
      }
      if (!text || text === marker) throw new Error(`In „${shortTitle(target.title)}“ ist kein Text markiert.`);
      log(`Markierten Text geholt aus ${target.proc || 'Programm'} (${text.length} Zeichen)`);
      return { text, title: target.title, hwnd: target.hwnd };
    } finally {
      await restore();
      deps.showJarvis();
    }
  }

  /** Text von der KI bearbeiten lassen (online, sonst offline) */
  async function rewrite(text: string, op: EditOp, lang?: string) {
    return ask(editInstruction(op, lang), text.slice(0, 12_000));
  }

  /** Eine KI-Anfrage ohne Gesprächsverlauf (online zuerst, sonst Ollama) */
  async function ask(system: string, user: string, temperature = 0.3) {
    const s: Settings = ctx.store.getSettings();
    const messages = [{ role: 'user' as const, content: user }];
    const st = await deps.ai.aiStatus();
    if (st.active && st.active !== 'ollama') {
      try {
        const p = st.onlineProvider;
        return (
          await ctx.registry[p].chat({ apiKey: await deps.ai.keyFor(p, s), model: s.models[p], baseUrl: s.openaiBaseUrl, thinkingLevel: s.geminiThinking, system, messages })
        ).trim();
      } catch (e) {
        log('Text bearbeiten online fehlgeschlagen – versuche offline:', errMsg(e));
      }
    }
    if (!st.ollama.reachable) throw new Error(`${st.message ? st.message + ' ' : ''}Dafür brauche ich ein Online-Gehirn mit Schlüssel oder die Offline-KI auf dem Laptop. Trag einen Schlüssel in den Einstellungen ein oder starte Ollama.`);
    return (
      await ctx.ollama.chat({ baseUrl: s.ollamaUrl, model: s.ollamaModel, numCtx: s.ollamaNumCtx, keepAliveMin: keepAliveFor(s), system, messages, temperature })
    ).trim();
  }

  /** 0.84: Für private Texte (Betrugs-Check): zuerst die Offline-KI auf dem Laptop, nur ohne sie online */
  async function askPrivate(system: string, user: string, temperature = 0.2): Promise<{ text: string; where: 'offline' | 'online' }> {
    const s: Settings = ctx.store.getSettings();
    const messages = [{ role: 'user' as const, content: user }];
    const st = await deps.ai.aiStatus();
    if (st.ollama.reachable) {
      try {
        const text = await ctx.ollama.chat({ baseUrl: s.ollamaUrl, model: s.ollamaModel, numCtx: s.ollamaNumCtx, keepAliveMin: keepAliveFor(s), system, messages, temperature });
        return { text: text.trim(), where: 'offline' };
      } catch (e) {
        log('Offline-KI fehlgeschlagen – versuche online:', errMsg(e));
      }
    }
    if (st.active && st.active !== 'ollama') {
      const p = st.onlineProvider;
      const text = await ctx.registry[p].chat({ apiKey: await deps.ai.keyFor(p, s), model: s.models[p], baseUrl: s.openaiBaseUrl, thinkingLevel: s.geminiThinking, system, messages });
      return { text: text.trim(), where: 'online' };
    }
    throw new Error(st.message ?? 'Kein KI-Gehirn erreichbar.');
  }

  /** 0.36: Präsentation/Ausarbeitung: KI schreibt die Gliederung, Jarvis baut die Datei und öffnet sie */
  /** Ist der Link erreichbar? (kurze Anfrage, 6 s Zeitgrenze, nur https) */
  async function linkReachable(url: string): Promise<boolean> {
    if (!/^https:\/\//.test(url)) return false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    try {
      let r = await fetch(url, { method: 'HEAD', redirect: 'follow', signal: ctrl.signal });
      if (r.status === 405 || r.status === 403) r = await fetch(url, { method: 'GET', redirect: 'follow', signal: ctrl.signal });
      return r.status < 400;
    } catch {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  /** 0.38: zuerst nur die Gliederung (der Inhaber bestätigt sie, dann wird gebaut) */
  async function outlineOffice(kind: 'pptx' | 'docx', topic: string, wishes?: OfficeWishes) {
    const t0 = Date.now();
    // 0.47: Folienzahl, Zielgruppe, Schwerpunkt, Pflicht-Folien aus dem Befehl bzw. aus Änderungen
    const n = sectionsFor(wishes);
    const sys =
      (kind === 'pptx' ? officeSystemPrompt(kind).replace('Genau 7 Abschnitte', `Genau ${n} Abschnitte`).replace('zusammen also 8 Folien', `zusammen also ${n + 1} Folien`) : officeSystemPrompt(kind)) +
      wishesPrompt(wishes);
    const answer = await ask(sys, officeUserPrompt(kind, topic), 0.5);
    const outline = parseOutline(answer, topic, kind === 'pptx' ? n : 20);
    if (!outline.sections.length) throw new Error('Die KI hat keinen brauchbaren Inhalt geliefert.');
    // 0.38.1: Quellen nur mit erreichbarem Link – sonst „Quellen bitte ergänzen“
    const src = outline.sections.find((s) => /^(quellen|literatur)/i.test(s.title));
    if (src) {
      const ok: string[] = [];
      for (const c of sourceCandidates(src.bullets)) if (await linkReachable(c.url)) ok.push(`${c.name} – ${c.url}`);
      log(`Quellen: ${ok.length} von ${src.bullets.length} mit erreichbarem Link`);
      src.bullets = ok.length ? ok : [NO_SOURCES];
      src.lists = src.bullets.map(() => true);
    }
    // 0.83: Business-Design für dieses Thema? (steht dann in der Vorschau)
    outline.brand = brandApplies(deps.brandKit()?.brand, outline.template);
    // 0.87: zweite Prüfung (Idee „Design Lead“): doppelte/leere Punkte – zu lange Stichpunkte kürzt die KI
    const rv = reviewOutline(outline, kind);
    let checked = rv.outline;
    const notes = [...rv.notes];
    if (rv.long.length) {
      const items = rv.long.map(([si, bi]) => checked.sections[si].bullets[bi]);
      try {
        const short = parseShortened(await ask(SHORTEN_SYSTEM, shortenUserText(items), 0.2), items.length);
        if (short) {
          checked = applyShortened(checked, rv.long, short);
          notes.push(`${items.length === 1 ? 'ein zu langer Stichpunkt' : `${items.length} zu lange Stichpunkte`} gekürzt`);
        } else notes.push(`${items.length === 1 ? 'ein Stichpunkt ist' : `${items.length} Stichpunkte sind`} noch lang`);
      } catch {
        notes.push(`${items.length === 1 ? 'ein Stichpunkt ist' : `${items.length} Stichpunkte sind`} noch lang`);
      }
    }
    checked.review = notes;
    log(`Gliederung erstellt: ${checked.sections.length} Abschnitte in ${Date.now() - t0} ms${checked.brand ? ' (Business-Design)' : ''} · zweite Prüfung: ${notes.length ? notes.join('; ') : 'ok'}`);
    return checked;
  }

  /** 0.87: Projekt-Interview → Projektplan als Word-Datei (Business-Vorlage, mit Business-Design, wenn eingeschaltet) */
  async function makeInterviewDoc(topic: string, answers: string[]) {
    let outline;
    try {
      const ai = await ask(INTERVIEW_SYSTEM, interviewUserText(topic, answers), 0.3);
      outline = parseOutline(ai, `Projektplan ${topic}`, 20);
      if (outline.sections.length < 3) throw new Error('zu wenig');
    } catch {
      outline = fallbackOutline(topic, answers);
      log('Projekt-Interview: KI nicht verfügbar – Plan aus den Antworten gebaut');
    }
    outline.template = 'business';
    outline.brand = brandApplies(deps.brandKit()?.brand, 'business');
    return buildOffice('docx', outline);
  }

  /** 0.99: Office-Dateien kommen in den Unterordner Jarvis-Dokumente, eigene Bilder liegen in Dokumente\Jarvis-Bilder */
  const officeDir = () => path.join(deps.documentsDir(), 'Jarvis-Dokumente');
  const bilderDir = () => path.join(path.dirname(deps.documentsDir()), 'Jarvis-Bilder');

  /** 0.52: Excel-Tabelle nach Bedarf → Jarvis-Dokumente\<Titel>.xlsx, dann öffnen */
  async function makeSheet(topic: string) {
    const t0 = Date.now();
    const answer = await ask(SHEET_PROMPT, `Tabelle für: ${topic}`, 0.3);
    const sheet = parseSheet(answer, topic);
    if (!sheet) throw new Error('Die KI hat keine brauchbare Tabelle geliefert. Sag es bitte noch einmal etwas genauer.');
    const file = uniqueFile(officeDir(), sheet.title, 'xlsx');
    const kit = deps.brandKit();
    const brand = kit && brandApplies(kit.brand, chooseTemplate(`${topic} ${sheet.title}`)) ? kit.brand : null;
    fs.writeFileSync(file, buildXlsx(sheet, new Date(), brand), { flag: 'wx' });
    log(`Excel erstellt: ${sheet.header.length} Spalten, ${sheet.rows.length} Zeilen in ${Date.now() - t0} ms${brand ? ' (Business-Design)' : ''}`);
    if (process.env.JARVIS_SMOKE !== '1') {
      const err = await shell.openPath(file);
      if (err) log('Öffnen fehlgeschlagen:', err);
    }
    return { file, title: sheet.title, rows: sheet.rows.length, cols: sheet.header.length, brand: !!brand };
  }

  /** 0.52: Profi-Flyer → A4-PDF + PNG in Dokumente\Jarvis, PDF öffnen. Unsichtbares Fenster ohne Skripte, ohne Internet. */
  async function makeFlyer(topic: string) {
    const t0 = Date.now();
    const answer = await ask(FLYER_PROMPT, `Flyer zum Thema: ${topic}`, 0.6);
    const raw = parseFlyer(answer, topic);
    if (!raw) throw new Error('Die KI hat keinen brauchbaren Flyer-Text geliefert. Sag es bitte noch einmal etwas genauer.');
    // 0.87: zweite Prüfung – erfundene Termine, Orte und Kontaktdaten werden zu Platzhaltern
    const rvf = reviewFlyer(raw, topic);
    const flyer = rvf.flyer;
    // Fenster 600 × 848 (A4-Verhältnis, passt auf jeden Bildschirm); PDF wird unabhängig davon in voller A4-Größe gedruckt
    const w = new BrowserWindow({ show: false, width: 600, height: 848, useContentSize: true, webPreferences: { javascript: false, sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'jarvis-flyer' } });
    // eigene, getrennte Sitzung: Internet-Sperre gilt NUR für das Flyer-Fenster
    w.webContents.session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*'] }, (_d, cb) => cb({ cancel: true }));
    try {
      const kit = deps.brandKit();
      const useBrand = !!kit && brandApplies(kit.brand, flyer.style);
      await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(flyerHtml(flyer, useBrand && kit ? { brand: kit.brand, logo: logoDataUrl(kit.logo) } : null)));
      const pdf = await w.webContents.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
      // Bild: Seite (794 px breit) auf das Fenster verkleinern, dann ganze Seite aufnehmen
      w.webContents.setZoomFactor(600 / 794);
      await new Promise((r) => setTimeout(r, 250));
      const img = await w.webContents.capturePage();
      const pdfFile = uniqueFile(deps.documentsDir(), `Flyer - ${flyer.title}`, 'pdf');
      fs.writeFileSync(pdfFile, pdf, { flag: 'wx' });
      const pngFile = pdfFile.replace(/\.pdf$/, '.png');
      if (!fs.existsSync(pngFile)) fs.writeFileSync(pngFile, img.toPNG(), { flag: 'wx' });
      log(`Flyer erstellt (${useBrand ? 'Business-Design' : flyer.style}, ${flyer.points.length} Punkte) in ${Date.now() - t0} ms`);
      if (process.env.JARVIS_SMOKE !== '1') {
        const err = await shell.openPath(pdfFile);
        if (err) log('Öffnen fehlgeschlagen:', err);
      }
      if (rvf.notes.length) log(`Flyer – zweite Prüfung: ${rvf.notes.join('; ')}`);
      return { file: pdfFile, image: pngFile, title: flyer.title, brand: useBrand, review: reviewSentence(rvf.notes) };
    } finally {
      w.destroy();
    }
  }

  /** Bestätigte Gliederung → Datei in Jarvis-Dokumente, dann öffnen */
  async function buildOffice(kind: OfficeKind, outline: Outline) {
    const t0 = Date.now();
    // 0.83: Business-Design nur, wenn es beim Planen galt UND noch eingeschaltet ist
    const kit = outline.brand ? deps.brandKit() : null;
    // 0.99: Grafik je Abschnitt + eigene Bilder aus Dokumente\Jarvis-Bilder
    for (const s of outline.sections) if (!s.graphic) s.graphic = graphicForSection(`${s.title} ${s.imageFile ?? ''}`, s.bullets);
    const keywords = outline.sections.flatMap((s) => [s.imageFile ?? '', ...s.title.split(/\s+/)]).filter(Boolean);
    const userImages = pickUserImages(bilderDir(), keywords);
    const file = saveOffice(officeDir(), kind, outline, new Date(), kit, { userImages });
    log(`${kind === 'pptx' ? 'Präsentation' : kind === 'xlsx' ? 'Excel-Tabelle' : 'Ausarbeitung'} erstellt: ${outline.sections.length} Abschnitte in ${Date.now() - t0} ms${kit ? ` (Business-Design${kit.logo ? ' mit Logo' : ''})` : ''}${userImages.length ? `, ${userImages.length} eigene Bilder` : ''}`);
    if (process.env.JARVIS_SMOKE !== '1') {
      const err = await shell.openPath(file);
      if (err) log('Öffnen fehlgeschlagen:', err);
    }
    return { file, title: outline.title, parts: outline.sections.length, brand: !!kit };
  }

  async function createOffice(kind: OfficeKind, topic: string) {
    // 0.99: Excel läuft direkt über die Tabellen-Engine (keine Gliederung)
    if (kind === 'xlsx') return makeSheet(topic);
    return buildOffice(kind, await outlineOffice(kind, topic));
  }

  return { watchFocus, insert, toDocx, grabSelection, rewrite, createOffice, outlineOffice, buildOffice, makeSheet, makeFlyer, makeInterviewDoc, ask, askPrivate, lastOther: () => lastOther };
}
export type TextEngine = ReturnType<typeof createTextEngine>;

export function registerTextIpc(ctx: MainCtx, text: TextEngine) {
  const { wrap } = ctx;
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  ipcMain.handle('office:outline', (_e, kind: unknown, topic: unknown, wishes: unknown) =>
    wrap(async () => {
      if (kind === 'xlsx') throw new Error('Excel-Tabellen baue ich direkt ohne Gliederung – nimm „Erstelle eine Excel-Tabelle über …“.');
      if (kind !== 'pptx' && kind !== 'docx') throw new Error('Unbekannte Art.');
      // 0.47: Wünsche streng prüfen
      const w = (wishes && typeof wishes === 'object' ? wishes : {}) as Record<string, unknown>;
      const clean: OfficeWishes = {};
      if (typeof w.slides === 'number' && Number.isFinite(w.slides)) clean.slides = clampSlides(w.slides);
      if (typeof w.audience === 'string' && w.audience.trim()) clean.audience = str(w.audience, 60).trim();
      if (typeof w.focus === 'string' && w.focus.trim()) clean.focus = str(w.focus, 80).trim();
      if (Array.isArray(w.extra)) clean.extra = w.extra.filter((x): x is string => typeof x === 'string').map((x) => str(x, 80).trim()).filter(Boolean).slice(0, 5);
      return text.outlineOffice(kind, str(topic, 120).trim() || 'Ohne Titel', clean);
    })
  );
  ipcMain.handle('office:build', (_e, kind: unknown, outline: unknown) =>
    wrap(async () => {
      if (kind !== 'pptx' && kind !== 'docx' && kind !== 'xlsx') throw new Error('Unbekannte Art.');
      const o = cleanOutline(outline);
      if (!o) throw new Error('Ungültige Gliederung.');
      return text.buildOffice(kind, o);
    })
  );
  // 0.52: Excel und Flyer
  // 0.87: Projekt-Interview → Word-Datei
  ipcMain.handle('interview:build', (_e, topic: unknown, answers: unknown) =>
    wrap(async () => {
      const t = str(topic, 80).trim() || 'mein Projekt';
      const a = Array.isArray(answers) ? answers.slice(0, INTERVIEW_QUESTIONS.length).map((x) => str(x, 1500)) : [];
      return text.makeInterviewDoc(t, a);
    })
  );
  ipcMain.handle('office:make', (_e, kind: unknown, topic: unknown) =>
    wrap(async () => {
      const t = str(topic, 120).trim() || 'Ohne Titel';
      if (kind === 'xlsx') return text.makeSheet(t);
      if (kind === 'flyer') return text.makeFlyer(t);
      throw new Error('Unbekannte Art.');
    })
  );
  ipcMain.handle('office:create', (_e, kind: unknown, topic: unknown) =>
    wrap(async () => {
      if (kind !== 'pptx' && kind !== 'docx' && kind !== 'xlsx') throw new Error('Unbekannte Art.');
      return text.createOffice(kind, str(topic, 120).trim() || 'Ohne Titel');
    })
  );
  ipcMain.handle('text:docx', (_e, t: unknown) =>
    wrap(async () => {
      const s = str(t, 50_000);
      if (!s.trim()) throw new Error('Kein Text.');
      return text.toDocx(s);
    })
  );
  ipcMain.handle('text:insert', (_e, target: unknown, t: unknown) =>
    wrap(async () => {
      const tg = (target ?? {}) as { app?: unknown; hwnd?: unknown };
      const app = typeof tg.app === 'string' && tg.app.trim() ? tg.app.trim().slice(0, 60) : null;
      const hwnd = Number.isSafeInteger(tg.hwnd) && (tg.hwnd as number) > 0 ? (tg.hwnd as number) : null;
      return text.insert(app, hwnd, str(t, 50_000));
    })
  );
  ipcMain.handle('text:editSelection', (_e, op: unknown, lang: unknown) =>
    wrap(async () => {
      const ops: EditOp[] = ['verbessern', 'korrigieren', 'kürzen', 'höflicher', 'formeller', 'einfacher', 'übersetzen'];
      if (!ops.includes(op as EditOp)) throw new Error('Unbekannte Bearbeitung.');
      const sel = await text.grabSelection();
      const nachher = await text.rewrite(sel.text, op as EditOp, typeof lang === 'string' ? lang.slice(0, 20) : undefined);
      if (!nachher) throw new Error('Die KI hat keinen Text geliefert.');
      return { vorher: sel.text, nachher, title: sel.title, hwnd: sel.hwnd };
    })
  );
}
