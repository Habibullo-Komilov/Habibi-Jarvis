// 0.88 „Meine Bücher“: PDF-Seiten mit Windows-eigenen Bausteinen lesen (Windows.Data.Pdf + Windows-Texterkennung, Deutsch) – kein Download,
// kein Fremdprogramm. Gespeichert nur auf diesem Laptop (%APPDATA%\Habibi Jarvis\buecher). Die Original-Datei wird nie verändert.
// Antworten: Standard Offline-KI; Online-KI nur, wenn der Inhaber es im Fenster einschaltet (dann gehen nur die gefundenen Stellen hinaus).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { dialog, ipcMain } from 'electron';
import type { MainCtx } from './context';
import { errMsg } from './context';
import { keepAliveFor } from './ai';
import {
  BOOK_COMPARE,
  BOOK_SYSTEM,
  bookGrounding,
  bookUserText,
  buildIndex,
  cleanLibrary,
  cleanPageText,
  compareTerms,
  pagePassages,
  parseBookAnswer,
  searchIndex,
  searchQuery,
  sourcesLine,
  spokenBookAnswer,
  titleFromFile,
  type BookHit,
  type BookIndex,
  type BookLibrary,
  type BookMeta,
  type BookPage,
  type Passage
} from '../../shared/books';

const SCRIPT = String.raw`
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [Text.Encoding]::UTF8
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$m = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
$gen = $m | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation${'`'}1' } | Select-Object -First 1
$act = $m | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
function Wait-Op($op, $t) { $task = $gen.MakeGenericMethod($t).Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }
function Wait-Act($a) { $task = $act.Invoke($null, @($a)); $task.Wait(-1) | Out-Null }
$null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime]
$null = [Windows.Globalization.Language,Windows.Globalization,ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument,Windows.Data.Pdf,ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine,Windows.Foundation,ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics,ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
try {
  $file = Wait-Op ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:JARVIS_BOOK_PATH)) ([Windows.Storage.StorageFile])
  $doc = Wait-Op ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
} catch { '{"error":"open"}'; exit }
if ($doc.IsPasswordProtected) { '{"error":"password"}'; exit }
if ($env:JARVIS_BOOK_MODE -eq 'render') {
  $i = [int]$env:JARVIS_BOOK_PAGE - 1
  if ($i -lt 0 -or $i -ge $doc.PageCount) { '{"error":"page"}'; exit }
  $page = $doc.GetPage($i)
  $st = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
  $o = New-Object Windows.Data.Pdf.PdfPageRenderOptions
  $o.DestinationWidth = 1100
  Wait-Act ($page.RenderToStreamAsync($st, $o))
  $ns = [System.IO.WindowsRuntimeStreamExtensions]::AsStreamForRead($st.GetInputStreamAt(0))
  $ms = New-Object IO.MemoryStream
  $ns.CopyTo($ms)
  '{"png":"' + [Convert]::ToBase64String($ms.ToArray()) + '"}'
  exit
}
$eng = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage((New-Object Windows.Globalization.Language 'de-DE'))
if (-not $eng) { '{"error":"ocr"}'; exit }
$max = [int][Windows.Media.Ocr.OcrEngine]::MaxImageDimension
$from = [int]$env:JARVIS_BOOK_FROM
if ($from -lt 1) { $from = 1 }
'{"pages":' + $doc.PageCount + '}'
for ($i = $from - 1; $i -lt $doc.PageCount; $i++) {
  try {
    $page = $doc.GetPage($i)
    $w = [double]$page.Size.Width; $h = [double]$page.Size.Height
    $tw = [Math]::Min(2400, [Math]::Max(1200, [int]($w * 200 / 96)))
    if ($w -gt 0 -and ($tw * $h / $w) -gt $max) { $tw = [int]($max * $w / $h) }
    $st = New-Object Windows.Storage.Streams.InMemoryRandomAccessStream
    $o = New-Object Windows.Data.Pdf.PdfPageRenderOptions
    $o.DestinationWidth = [uint32]$tw
    Wait-Act ($page.RenderToStreamAsync($st, $o))
    $dec = Wait-Op ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($st)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bmp = Wait-Op ($dec.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $r = Wait-Op ($eng.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $text = (@($r.Lines) | ForEach-Object { $_.Text }) -join "${'`'}n"
    @{ n = $i + 1; text = $text } | ConvertTo-Json -Compress
    $bmp.Dispose(); $st.Dispose(); $page.Dispose()
  } catch { @{ n = $i + 1; text = ''; fail = $true } | ConvertTo-Json -Compress }
}
'{"done":true}'
`;
const ENCODED = Buffer.from(SCRIPT, 'utf16le').toString('base64');
const PS_ARGS = ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', ENCODED];

const ERR: Record<string, string> = {
  open: 'Windows konnte die PDF-Datei nicht öffnen.',
  password: 'Die PDF-Datei ist mit einem Passwort geschützt – die kann ich nicht lesen.',
  ocr: 'Die deutsche Texterkennung von Windows fehlt.',
  page: 'Diese Seite gibt es im Buch nicht.'
};

type Ask = (system: string, user: string, temperature?: number) => Promise<string>;

export interface BooksApi {
  /** Lerngrundlage für Quiz/Karteikarten (null = nichts Passendes in den Büchern) */
  groundFor(topic: string): { text: string; source: string; privateOnly: boolean } | null;
  /** gibt es mindestens ein (teilweise) gelesenes Buch? */
  hasBooks(): boolean;
  /** nur Offline-KI (für Buch-Inhalte, wenn „online“ aus ist) – wirft, wenn sie nicht erreichbar ist */
  askLocal: Ask;
}

export function registerBooksIpc(ctx: MainCtx, deps: { dir: () => string; ask: Ask }): BooksApi {
  const { wrap, log } = ctx;
  const base = () => path.join(deps.dir(), 'buecher');
  const libFile = () => path.join(base(), 'library.json');
  const pagesFile = (id: string) => path.join(base(), `${id}.json`);
  const writeAtomic = (file: string, data: string) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, data, 'utf8');
    fs.renameSync(tmp, file);
  };

  let lib: BookLibrary | null = null;
  const loadLib = (): BookLibrary => {
    if (lib) return lib;
    try {
      lib = cleanLibrary(fs.existsSync(libFile()) ? JSON.parse(fs.readFileSync(libFile(), 'utf8')) : {});
    } catch {
      lib = cleanLibrary({});
    }
    return lib;
  };
  const saveLib = () => writeAtomic(libFile(), JSON.stringify(loadLib()));
  const pagesCache = new Map<string, BookPage[]>();
  const loadPages = (id: string): BookPage[] => {
    const c = pagesCache.get(id);
    if (c) return c;
    let pages: BookPage[] = [];
    try {
      const j = JSON.parse(fs.readFileSync(pagesFile(id), 'utf8'));
      if (Array.isArray(j.pages)) pages = j.pages.filter((p: BookPage) => p && Number.isInteger(p.n) && typeof p.text === 'string');
    } catch {
      /* noch nichts gelesen */
    }
    pagesCache.set(id, pages);
    return pages;
  };
  const savePages = (id: string) => writeAtomic(pagesFile(id), JSON.stringify({ pages: loadPages(id) }));

  let index: BookIndex | null = null;
  const getIndex = (): BookIndex => {
    if (index) return index;
    const t0 = Date.now();
    const passages: Passage[] = [];
    for (const b of loadLib().books) for (const p of loadPages(b.id)) for (const text of pagePassages(p.text)) passages.push({ bookId: b.id, title: b.title, page: p.n, text });
    index = buildIndex(passages);
    log(`Bücher: Suchverzeichnis mit ${passages.length} Abschnitten in ${Date.now() - t0} ms`);
    return index;
  };

  const send = (b: BookMeta, error?: string) => ctx.window()?.webContents.send('books:progress', { id: b.id, title: b.title, done: b.done, pages: b.pages, status: b.status, error });

  // ---------- Einlesen (immer nur ein Buch gleichzeitig) ----------
  let running: { id: string; kill: () => void; cancelled: boolean } | null = null;
  function startRead(b: BookMeta) {
    if (running) throw new Error('Ich lese gerade schon ein Buch. Bitte warte, bis es fertig ist.');
    const from = b.done + 1;
    const child = spawn('powershell.exe', PS_ARGS, {
      windowsHide: true,
      env: { ...process.env, JARVIS_BOOK_PATH: b.file, JARVIS_BOOK_MODE: 'read', JARVIS_BOOK_FROM: String(from) }
    });
    const job = { id: b.id, kill: () => child.kill(), cancelled: false };
    running = job;
    b.status = 'reading';
    saveLib();
    send(b);
    const t0 = Date.now();
    const startDone = b.done;
    let buf = '';
    let error = '';
    let finished = false;
    let sinceSave = 0;
    const pages = loadPages(b.id);
    const onLine = (line: string) => {
      let j: Record<string, unknown>;
      try {
        j = JSON.parse(line);
      } catch {
        return;
      }
      if (typeof j.error === 'string') error = ERR[j.error] ?? 'Das Buch ließ sich nicht lesen.';
      else if (typeof j.pages === 'number') {
        b.pages = j.pages;
        saveLib();
      } else if (typeof j.n === 'number') {
        const text = cleanPageText(String(j.text ?? ''));
        const i = pages.findIndex((p) => p.n === j.n);
        if (i >= 0) pages.splice(i, 1);
        if (text.length >= 15) pages.push({ n: j.n, text });
        else b.empty = (b.empty ?? 0) + 1;
        b.done = j.n;
        index = null;
        if (++sinceSave >= 20) {
          sinceSave = 0;
          savePages(b.id);
          saveLib();
        }
        send(b);
      } else if (j.done === true) finished = true;
    };
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d: string) => {
      buf += d;
      let k: number;
      while ((k = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, k).trim();
        buf = buf.slice(k + 1);
        if (line) onLine(line);
      }
    });
    child.on('error', (e) => {
      error = `PowerShell ließ sich nicht starten (${errMsg(e)}).`;
    });
    child.on('close', () => {
      if (buf.trim()) onLine(buf.trim());
      running = null;
      pages.sort((a, z) => a.n - z.n);
      b.status = finished && !error ? 'ready' : 'paused';
      savePages(b.id);
      saveLib();
      index = null;
      const secs = Math.round((Date.now() - t0) / 1000);
      const read = b.done - startDone;
      log(`Bücher: „${b.title}“ ${b.status === 'ready' ? 'fertig' : job.cancelled ? 'angehalten' : 'unterbrochen'} – ${read} Seiten in ${secs} s (${read ? Math.round((secs * 1000) / read) : 0} ms/Seite), ${b.empty ?? 0} ohne Text${error ? ` · ${error}` : ''}`);
      send(b, error || undefined);
    });
  }

  ipcMain.handle('books:list', () => wrap(() => ({ ...loadLib(), reading: running?.id ?? null })));

  /** Buch auswählen (Windows-Dialog) und einlesen. Im Testmodus kommt der Pfad aus JARVIS_SMOKE_BOOK. */
  ipcMain.handle('books:add', () =>
    wrap(async () => {
      let file = process.env.JARVIS_SMOKE === '1' ? process.env.JARVIS_SMOKE_BOOK : undefined;
      if (!file) {
        const win = ctx.window();
        const opts = { title: 'Buch auswählen (PDF)', filters: [{ name: 'PDF-Bücher', extensions: ['pdf'] }], properties: ['openFile' as const] };
        const r = win ? await dialog.showOpenDialog(win, opts) : await dialog.showOpenDialog(opts);
        if (r.canceled || !r.filePaths[0]) return null;
        file = r.filePaths[0];
      }
      if (!/\.pdf$/i.test(file) || !fs.existsSync(file)) throw new Error('Bitte eine PDF-Datei auswählen.');
      const l = loadLib();
      const same = l.books.find((b) => b.file.toLowerCase() === file!.toLowerCase());
      if (same) throw new Error(`„${same.title}“ ist schon in deinen Büchern.`);
      if (l.books.length >= 50) throw new Error('Es sind schon 50 Bücher gespeichert – bitte erst eins entfernen.');
      const b: BookMeta = { id: crypto.randomBytes(8).toString('hex'), title: titleFromFile(file), file, pages: 0, done: 0, addedAt: Date.now(), status: 'paused' };
      l.books.push(b);
      pagesCache.set(b.id, []);
      saveLib();
      log(`Bücher: neues Buch „${b.title}“ (${Math.round(fs.statSync(file).size / 1048576)} MB) – lese ein`);
      startRead(b);
      return b;
    })
  );

  ipcMain.handle('books:resume', (_e, id: unknown) =>
    wrap(() => {
      const b = loadLib().books.find((x) => x.id === id);
      if (!b) throw new Error('Dieses Buch gibt es nicht mehr.');
      if (!fs.existsSync(b.file)) throw new Error('Die PDF-Datei ist nicht mehr da, wo sie war. Bitte das Buch entfernen und neu hinzufügen.');
      startRead(b);
      return b;
    })
  );

  ipcMain.handle('books:cancel', () =>
    wrap(() => {
      if (running) {
        running.cancelled = true;
        running.kill();
      }
      return true;
    })
  );

  /** Entfernen nur nach zwei Klicks in der Oberfläche: löscht Jarvis' eigenes Verzeichnis zum Buch – nie die PDF-Datei */
  ipcMain.handle('books:remove', (_e, id: unknown) =>
    wrap(() => {
      const l = loadLib();
      const b = l.books.find((x) => x.id === id);
      if (!b) return false;
      if (running?.id === b.id) {
        running.cancelled = true;
        running.kill();
      }
      l.books = l.books.filter((x) => x.id !== b.id);
      pagesCache.delete(b.id);
      try {
        fs.unlinkSync(pagesFile(b.id));
      } catch {
        /* schon weg */
      }
      saveLib();
      index = null;
      log(`Bücher: „${b.title}“ entfernt (PDF-Datei bleibt)`);
      return true;
    })
  );

  ipcMain.handle('books:online', (_e, on: unknown) =>
    wrap(() => {
      loadLib().online = on === true;
      saveLib();
      return loadLib().online;
    })
  );

  ipcMain.handle('books:search', (_e, q: unknown) =>
    wrap((): BookHit[] => (typeof q === 'string' && q.trim() ? searchIndex(getIndex(), searchQuery(q).slice(0, 200) || q.slice(0, 200), 8) : []))
  );

  /** Antwort nur ganz offline (Ollama) – kein heimlicher Wechsel zur Online-KI */
  async function askOffline(system: string, user: string): Promise<string | null> {
    const s = ctx.store.getSettings();
    try {
      return (await ctx.ollama.chat({ baseUrl: s.ollamaUrl, model: s.ollamaModel, numCtx: s.ollamaNumCtx, keepAliveMin: keepAliveFor(s), system, messages: [{ role: 'user', content: user }], temperature: 0.2 })).trim();
    } catch (e) {
      log('Bücher: Offline-KI nicht erreichbar –', errMsg(e));
      return null;
    }
  }

  ipcMain.handle('books:ask', (_e, qRaw: unknown) =>
    wrap(async () => {
      const question = typeof qRaw === 'string' ? qRaw.replace(/[\u0000-\u001F]/g, ' ').trim().slice(0, 400) : '';
      if (!question) throw new Error('Was möchtest du wissen?');
      const t0 = Date.now();
      const idx = getIndex();
      const pair = compareTerms(question);
      let hits: BookHit[];
      if (pair) {
        const a = searchIndex(idx, pair[0], 3);
        const b = searchIndex(idx, pair[1], 3).filter((h) => !a.some((x) => x.bookId === h.bookId && x.page === h.page));
        hits = [...a, ...b];
      } else hits = searchIndex(idx, searchQuery(question) || question, 5);
      const sources = (list: BookHit[]) => list.map((h, i) => ({ n: i + 1, bookId: h.bookId, title: h.title, page: h.page, snippet: h.snippet }));
      if (!hits.length) {
        log(`Bücher: Frage ohne Treffer (${Date.now() - t0} ms)`);
        return { found: false, answer: '', spoken: '', line: '', sources: [], where: null as 'offline' | 'online' | null };
      }
      const online = loadLib().online;
      const user = bookUserText(question, hits);
      const system = BOOK_SYSTEM + (pair ? BOOK_COMPARE : '');
      const raw = online ? await deps.ask(system, user, 0.2).catch(() => null) : await askOffline(system, user);
      if (raw === null) {
        // keine KI erreichbar → wenigstens die Fundstellen zeigen
        return { found: true, answer: '', spoken: 'Die KI ist gerade nicht erreichbar. Ich habe dir die passenden Stellen aus deinen Büchern ins Fenster gelegt.', line: sourcesLine(hits), sources: sources(hits), where: null };
      }
      const a = parseBookAnswer(raw, hits.length);
      log(`Bücher: Antwort ${a.notFound ? 'ohne Treffer in den Auszügen' : `mit ${a.cited.length} Fundstellen`} (${online ? 'online' : 'offline'}) in ${Date.now() - t0} ms`);
      if (a.notFound) return { found: false, answer: '', spoken: '', line: sourcesLine(hits), sources: sources(hits), where: online ? 'online' : 'offline' };
      const used = a.cited.length ? hits.filter((_h, i) => a.cited.includes(i + 1)) : hits;
      return { found: true, answer: a.text, spoken: spokenBookAnswer(a.text), line: sourcesLine(used), sources: sources(hits), where: online ? ('online' as const) : ('offline' as const) };
    })
  );

  /** Seite als Bild (nur zum Ansehen im Fenster) */
  ipcMain.handle('books:page', (_e, id: unknown, pageRaw: unknown) =>
    wrap(
      () =>
        new Promise<string>((resolve, reject) => {
          const b = loadLib().books.find((x) => x.id === id);
          const page = Math.floor(Number(pageRaw));
          if (!b) return reject(new Error('Dieses Buch gibt es nicht mehr.'));
          if (!fs.existsSync(b.file)) return reject(new Error('Die PDF-Datei ist nicht mehr da, wo sie war.'));
          if (!(page >= 1 && page <= Math.max(b.pages, 1))) return reject(new Error(ERR.page));
          const child = spawn('powershell.exe', PS_ARGS, { windowsHide: true, env: { ...process.env, JARVIS_BOOK_PATH: b.file, JARVIS_BOOK_MODE: 'render', JARVIS_BOOK_PAGE: String(page) } });
          let out = '';
          const timer = setTimeout(() => child.kill(), 30_000);
          child.stdout.setEncoding('utf8');
          child.stdout.on('data', (d: string) => (out += d));
          child.on('close', () => {
            clearTimeout(timer);
            try {
              const j = JSON.parse(out.trim().split(/\r?\n/).pop() || '{}');
              if (typeof j.png === 'string' && j.png.length > 100) return resolve(`data:image/png;base64,${j.png}`);
              reject(new Error(ERR[j.error] ?? 'Die Seite ließ sich nicht anzeigen.'));
            } catch {
              reject(new Error('Die Seite ließ sich nicht anzeigen.'));
            }
          });
        })
    )
  );

  return {
    askLocal: async (system, user) => {
      const r = await askOffline(system, user);
      if (r === null) throw new Error('Die Offline-KI ist gerade nicht erreichbar. Für Lernstoff aus deinen Büchern nutze ich nur sie – oder schalte im Fenster „Meine Bücher“ die Online-KI ein.');
      return r;
    },
    hasBooks: () => loadLib().books.some((b) => b.done > 0),
    groundFor(topic: string) {
      if (!loadLib().books.some((b) => b.done > 0)) return null;
      const hits = searchIndex(getIndex(), topic, 4);
      if (!hits.length) return null;
      return { ...bookGrounding(hits), privateOnly: !loadLib().online };
    }
  };
}
