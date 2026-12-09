// 1.1.1 (Phase 6, korrigiert): Agenten-Team, Offline-Gehirn-Status, RAG-Wissensbasis, OCR,
// Recherche, Übersetzer, Video-Werkbank 3.0, Programmierer 2.0. Kontinuierliche Kamera-/
// Bildschirm-Sessions sind auf des Nutzers Wunsch NICHT enthalten – die bestehenden
// Kamera-Funktionen (an/aus, „Was siehst du?“) bleiben unverändert. Sicherheitsregeln:
// Freigabekarten für PC-/Programmierer-Schritte, keine Bildspeicherung (OCR-Tempdatei wird
// sofort gelöscht), Schlüssel nur aus dem DPAPI-Tresor, ehrliche Status statt Fake.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { app, ipcMain, shell, type BrowserWindow } from 'electron';
import type { MainCtx } from './context';
import { errMsg } from './context';
import { routerAsk } from './phase5Ipc';
import { ffmpegExe } from './videoIpc';
import { pdfPages, allChunks, listSources } from '../knowledge';
import { WhisperStt } from '../whisper';
import { readJsonFile, writeJsonAtomic, writeFileAtomic } from '../safeWrite';
import { searchGuides } from '../../shared/firstAidGuides';
import {
  TaskBoard, agentCards, approveStep, cancelTask, getAgent, planTask, rejectStep, runBoard, summarizeTask,
  type Step, type StepResult, type Task
} from '../../shared/agentTeam';
import { FileIndex, answerFromFiles, type FileSystemFn } from '../../shared/fileResearch';
import { MODEL_PROFILES, checkOllama, checkRam, chooseStt } from '../../shared/offlineBrain';
import {
  EMBEDDING_MODEL, answerFromKnowledge, checkQuizAnswer, chunkDocument, embedChunks, makeFlashcard,
  makeGapQuestion, makeMcQuestion, searchKnowledge, type QuizQuestion, type StoredChunk
} from '../../shared/ragKnowledge';
import { languagePackCheck, readText, type OcrStage } from '../../shared/ocrRead';
import { runResearch, type ResearchSource, type SourceFetchers } from '../../shared/researchModule';
import { BERGAMOT_PACKAGES, translateText, type LangCode } from '../../shared/translator';
import { VIDEO_TEMPLATES, buildHyperFramesHtml, doctorCheck, type VideoProject } from '../../shared/videoWorkbench3';
import { MCP_SERVERS, PROJECT_TEMPLATES, SUPERPOWERS_SKILLS, chooseEngine, evaluateScreenshotDiff, openCodeConfig } from '../../shared/programmer2';
import type {
  OfflineStatusView, OcrReadResult, Programmer2StatusView, RagAskResult, RagStatusView,
  ResearchReportView, TeamBoardView, TranslateResultView, Video3StatusView, WbRenderResult
} from '../../shared/types';

export interface Phase6Deps {
  ask: (system: string, user: string, temperature?: number) => Promise<string>;
  documentsDir: () => string;
  helper: {
    foreground(): Promise<{ hwnd: number; title: string; proc: string; pid: number }>;
    windows(): Promise<{ hwnd: number; title: string; proc: string; pid: number }[]>;
    mouse(op: 'move' | 'down' | 'up' | 'click' | 'scroll', x: number, y: number, dy?: number, block?: string): Promise<{ ok: boolean; blocked?: string }>;
    keys(hwnd: number, combo: 'c' | 'v'): Promise<{ ok: boolean; error?: string }>;
    focus(hwnd: number): Promise<boolean>;
    gestureKey(key: 'enter' | 'back', block?: string): Promise<{ ok: boolean; blocked?: string; title?: string }>;
  };
  window: () => BrowserWindow | null;
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9äöüß]+/gi, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'projekt';

function run(exe: string, args: string[], timeoutMs = 30_000): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    // Windows: npm-Werkzeuge (npx/opencode/npm) sind .cmd-Dateien und brauchen eine Shell,
    // sonst findet execFile sie nicht. Nur für diese festen, kontrollierten Aufrufe.
    const useShell = process.platform === 'win32' && ['npx', 'opencode', 'npm'].includes(exe);
    execFile(exe, args, { windowsHide: true, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024, shell: useShell }, (err, stdout, stderr) => {
      const code = err ? ((err as NodeJS.ErrnoException).code === 'ENOENT' ? 127 : typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0;
      resolve({ code, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
    });
  });
}

export function registerPhase6Ipc(ctx: MainCtx, deps: Phase6Deps) {
  const { wrap, log } = ctx;
  const userData = () => app.getPath('userData');
  const projectsDir = () => path.join(app.getPath('documents'), 'Jarvis-Projekte');

  async function routerText(profile: 'planung' | 'chat' | 'code' | 'offline', system: string, user: string): Promise<string> {
    const r = await routerAsk(profile, [
      { role: 'system', content: system },
      { role: 'user', content: user }
    ]);
    if (!r.ok) throw new Error(r.error);
    return r.content;
  }

  // -------------------------------------------------------------------------
  // Datei-Recherche (erlaubte Ordner, PDF-Seiten über unpdf)
  // -------------------------------------------------------------------------
  const allowedFolders = () => {
    const docs = app.getPath('documents');
    return [docs, path.join(docs, 'Jarvis-Wissen'), projectsDir(), app.getPath('desktop')];
  };
  const fsImpl: FileSystemFn = {
    async listFiles(dir: string) {
      const out: { path: string; size?: number }[] = [];
      const walk = (d: string, depth: number) => {
        if (depth > 4 || out.length >= 2000) return;
        let entries: fs.Dirent[] = [];
        try {
          entries = fs.readdirSync(d, { withFileTypes: true });
        } catch {
          return;
        }
        for (const e of entries) {
          if (out.length >= 2000) return;
          if (e.name.startsWith('.') || e.name === 'node_modules') continue;
          const full = path.join(d, e.name);
          if (e.isDirectory()) walk(full, depth + 1);
          else if (e.isFile()) {
            let size: number | undefined;
            try {
              size = fs.statSync(full).size;
            } catch {
              size = undefined;
            }
            out.push({ path: full, size });
          }
        }
      };
      walk(dir.replace(/\//g, '\\'), 0);
      return out;
    },
    async readTextFile(p: string, maxBytes: number) {
      const buf = fs.readFileSync(p.replace(/\//g, '\\'));
      return buf.subarray(0, maxBytes).toString('utf8');
    }
  };
  const fileIndex = () =>
    new FileIndex({
      fs: fsImpl,
      erlaubteOrdner: allowedFolders(),
      pdfTextFn: async (p: string) => {
        const pages = await pdfPages(p.replace(/\//g, '\\'));
        return pages.map((text, i) => ({ seite: i + 1, text }));
      }
    });

  async function fileAnswer(question: string) {
    const idx = fileIndex();
    const hits = await idx.search(question);
    return answerFromFiles(question, hits, {
      answerFn: async (messages) => {
        const sys = messages.find((m) => m.role === 'system')?.content ?? '';
        const user = messages.filter((m) => m.role !== 'system').map((m) => m.content).join('\n\n');
        return routerText('planung', sys, user);
      }
    });
  }

  // -------------------------------------------------------------------------
  // Recherche-Fetcher (eigene Wege; Agent Reach ehrlich als offen markiert)
  // -------------------------------------------------------------------------
  const fetchers: SourceFetchers = {
    async github(query: string) {
      const r = await fetch(`https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=updated&order=desc&per_page=5`, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'HabibiJarvis' }, signal: AbortSignal.timeout(15_000) });
      if (r.status === 403 || r.status === 429) throw new Error('rate');
      if (!r.ok) throw new Error('github');
      const j = (await r.json()) as { items?: Record<string, unknown>[] };
      return (j.items ?? []).map((it) => ({ type: 'github' as const, title: String(it.full_name ?? ''), url: String(it.html_url ?? ''), publishedAt: typeof it.pushed_at === 'string' ? it.pushed_at : null, text: String(it.description ?? '') }));
    },
    async rss(query: string) {
      const r = await fetch(`https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=de&gl=DE&ceid=DE:de`, { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error('rss');
      const xml = await r.text();
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 6);
      const pick = (b: string, tag: string) => (b.match(new RegExp(`<${tag}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${tag}>`))?.[1] ?? '').trim();
      return items.map((m) => {
        const b = m[1];
        const d = pick(b, 'pubDate');
        const dt = d ? new Date(d) : null;
        return { type: 'rss' as const, title: pick(b, 'title'), url: pick(b, 'link'), publishedAt: dt && !Number.isNaN(dt.getTime()) ? dt.toISOString() : null, text: pick(b, 'description').replace(/<[^>]+>/g, ' ') };
      }).filter((s) => s.title && s.url);
    },
    async web(query: string) {
      const r = await fetch(`https://de.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&srlimit=4`, { headers: { 'User-Agent': 'HabibiJarvis' }, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error('web');
      const j = (await r.json()) as { query?: { search?: { title: string; snippet: string; timestamp?: string }[] } };
      return (j.query?.search ?? []).map((s) => ({ type: 'web' as const, title: s.title, url: `https://de.wikipedia.org/wiki/${encodeURIComponent(s.title.replace(/ /g, '_'))}`, publishedAt: s.timestamp ?? null, text: s.snippet.replace(/<[^>]+>/g, '') }));
    }
  };

  async function researchInternal(query: string, onlyLast30Days: boolean): Promise<ResearchReportView> {
    const r = await runResearch(query, fetchers, { onlyLast30Days });
    const rep = r.report;
    return {
      ok: r.ok,
      message: r.message,
      topic: query,
      claims: (rep?.claims ?? []).map((c) => ({ text: c.text, sourceTitle: c.source?.title ?? 'ohne Quelle', sourceUrl: c.source?.url ?? '', sourceType: c.source?.type ?? '', publishedAt: c.source?.publishedAt ?? null })),
      sources: (rep?.sources ?? []).map((s) => ({ type: s.type, title: s.title, url: s.url, publishedAt: s.publishedAt })),
      agentReach: 'Agent Reach (pip) ist auf diesem Laptop nicht installiert (Store-Python ohne pip-Zugriff) – Recherche läuft über eigene Wege (GitHub-API, Google-News-RSS, Wikipedia). YouTube-Recherche ist ehrlich offen.'
    };
  }

  ipcMain.handle('research:run', (_e, query: unknown, only30: unknown) =>
    wrap(async () => {
      const q = str(query, 300).trim();
      if (!q) throw new Error('Bitte ein Recherche-Thema angeben.');
      log(`Recherche: ${q.slice(0, 80)}`);
      return researchInternal(q, only30 === true);
    })
  );

  // -------------------------------------------------------------------------
  // RAG-Wissensbasis (sqlite-vec wenn ladbar, sonst ehrlicher Datei-Index)
  // -------------------------------------------------------------------------
  const ragJsonFile = () => path.join(userData(), 'rag-index.json');
  let ragChunks: StoredChunk[] | null = null;
  let ragEngine = 'nicht aufgebaut';
  let embedder: ((text: string) => Promise<number[]>) | null = null;
  let embedderError = '';
  let ragQuizState: { q: QuizQuestion; sourceLabel: string }[] = [];

  async function getEmbedder(): Promise<(text: string) => Promise<number[]>> {
    if (embedder) return embedder;
    try {
      const tf = (await import('@huggingface/transformers')) as unknown as {
        pipeline: (task: string, model: string, opts?: Record<string, unknown>) => Promise<(text: string, opts?: Record<string, unknown>) => Promise<{ data: ArrayLike<number> }>>;
        env: { cacheDir?: string };
      };
      tf.env.cacheDir = path.join(userData(), 'rag-cache');
      const pipe = await tf.pipeline('feature-extraction', 'Xenova/multilingual-e5-small', { dtype: 'q8' });
      embedder = async (text: string) => {
        const out = await pipe(text, { pooling: 'mean', normalize: true });
        return Array.from(out.data as ArrayLike<number>);
      };
      return embedder;
    } catch (e) {
      embedderError = errMsg(e).slice(0, 240);
      throw new Error(`Embedding-Modell (multilingual-e5-small) nicht verfügbar: ${embedderError}`);
    }
  }

  async function loadRag(): Promise<StoredChunk[]> {
    if (ragChunks) return ragChunks;
    try {
      const data = readJsonFile<{ engine?: string; chunks?: StoredChunk[] }>(ragJsonFile());
      if (data && Array.isArray(data.chunks)) {
        ragChunks = data.chunks;
        ragEngine = data.engine ?? 'Datei-Index (JSON)';
        return ragChunks;
      }
    } catch {
      /* kein Index */
    }
    ragChunks = [];
    return ragChunks;
  }

  async function ragStatus(): Promise<RagStatusView> {
    const chunks = await loadRag();
    const sources = new Set(chunks.map((c) => c.fileName)).size;
    return {
      ready: chunks.length > 0,
      engine: ragEngine,
      message: chunks.length
        ? `Vektor-Index bereit: ${chunks.length} Stücke aus ${sources} Quellen (${ragEngine}).`
        : 'Noch kein Vektor-Index. „Index aufbauen“ liest deine Wissensbasis (inkl. 36 Pflege-Karten) ein und erstellt Embeddings – beim ersten Mal lädt das Modell (ca. 120 MB).',
      chunks: chunks.length,
      sources,
      embeddingModel: EMBEDDING_MODEL
    };
  }

  ipcMain.handle('rag:status', () => wrap(() => ragStatus()));

  ipcMain.handle('rag:rebuild', () =>
    wrap(async () => {
      const dir = deps.documentsDir();
      const bySource = new Map<string, Map<number, string[]>>();
      for (const c of allChunks(dir)) {
        const page = c.page ?? 1;
        if (!bySource.has(c.source)) bySource.set(c.source, new Map());
        const pages = bySource.get(c.source)!;
        if (!pages.has(page)) pages.set(page, []);
        pages.get(page)!.push(c.text);
      }
      const docs = [...bySource.entries()].map(([fileName, pages]) => ({
        fileName,
        pages: [...pages.entries()].sort((a, b) => a[0] - b[0]).map(([page, texts]) => ({ page, text: texts.join('\n') }))
      }));
      const chunks = docs.flatMap((d) => chunkDocument(d));
      if (!chunks.length) throw new Error('Keine Wissens-Chunks gefunden. Lies zuerst eine Quelle ein.');
      const embed = await getEmbedder();
      const stored = await embedChunks(chunks, embed);
      // sqlite-vec versuchen; bei Fehlschlag ehrlich JSON-Datei-Index
      let engine = 'Datei-Index (JSON, Kosinus-Suche)';
      try {
        const vec = (await import('@photostructure/sqlite-vec')) as unknown as { getLoadablePath: () => string };
        const { DatabaseSync } = (await import('node:sqlite')) as unknown as { DatabaseSync: new (p: string, o?: { allowExtension?: boolean }) => { enableLoadExtension: (b: boolean) => void; loadExtension: (p: string) => void; exec: (s: string) => void; prepare: (s: string) => { run: (...a: unknown[]) => void }; close: () => void } };
        const db = new DatabaseSync(path.join(userData(), 'rag.sqlite'), { allowExtension: true });
        db.enableLoadExtension(true);
        db.loadExtension(vec.getLoadablePath()); // @photostructure/sqlite-vec ersetzt app.asar selbst durch app.asar.unpacked
        db.exec('CREATE VIRTUAL TABLE IF NOT EXISTS rag_vec USING vec0(embedding float[384])');
        db.exec('CREATE TABLE IF NOT EXISTS rag_chunks(id TEXT PRIMARY KEY, fileName TEXT, page INTEGER, text TEXT, idx INTEGER)');
        db.exec('DELETE FROM rag_chunks');
        db.exec('DELETE FROM rag_vec');
        const insC = db.prepare('INSERT INTO rag_chunks(id,fileName,page,text,idx) VALUES (?,?,?,?,?)');
        const insV = db.prepare('INSERT INTO rag_vec(rowid, embedding) VALUES (?, ?)');
        stored.forEach((c, i) => {
          insC.run(c.id, c.fileName, c.page, c.text, c.index);
          insV.run(BigInt(i + 1), JSON.stringify(c.embedding)); // vec0 verlangt BigInt-Rowids (node:sqlite)
        });
        db.close();
        engine = 'sqlite-vec (Vektor-Datenbank)';
      } catch (e) {
        log('sqlite-vec nicht ladbar, Datei-Index:', errMsg(e).slice(0, 160));
      }
      writeJsonAtomic(ragJsonFile(), { engine, chunks: stored, builtAt: new Date().toISOString() });
      ragChunks = stored;
      ragEngine = engine;
      log(`RAG-Index aufgebaut: ${stored.length} Chunks, Engine ${engine}`);
      return ragStatus();
    })
  );

  async function ragAskInternal(question: string): Promise<RagAskResult> {
    const chunks = await loadRag();
    if (!chunks.length) {
      // ehrlicher Rückfall: Wortsuche der bisherigen Wissensbasis
      const { search } = await import('../knowledge');
      const hits = search(deps.documentsDir(), question, 4);
      if (!hits.length) return { found: false, answer: 'Dazu steht nichts in deinem Wissen. Baue den Vektor-Index auf oder lies eine Quelle ein.', sources: [], via: 'Wortsuche (RAG-Index fehlt noch)' };
      return {
        found: true,
        answer: hits.map((h) => `${h.chunk.text}\n(${h.source})`).join('\n\n'),
        sources: [...new Set(hits.map((h) => h.chunk.source))].map((f) => ({ fileName: f, page: 1, label: f })),
        via: 'Wortsuche (RAG-Index fehlt noch – „Index aufbauen“ für Vektor-Suche)'
      };
    }
    const embed = await getEmbedder();
    const hits = await searchKnowledge(question, chunks, embed, { topK: 4 });
    const ans = await answerFromKnowledge(question, hits, async (prompt) => routerText('chat', 'Du antwortest nur aus den gegebenen Quellen, auf Deutsch, ohne Erfindungen.', prompt));
    return { found: ans.found, answer: ans.answer, sources: ans.sources, via: `Vektor-Suche (${ragEngine})` };
  }

  ipcMain.handle('rag:ask', (_e, q: unknown) =>
    wrap(async () => {
      const question = str(q, 500).trim();
      if (!question) throw new Error('Stell mir eine Frage zu deinem Wissen.');
      return ragAskInternal(question);
    })
  );

  ipcMain.handle('rag:quiz', (_e, count: unknown) =>
    wrap(async () => {
      const n = typeof count === 'number' && Number.isFinite(count) ? Math.min(10, Math.max(1, Math.round(count))) : 5;
      const chunks = await loadRag();
      const pool = chunks.length ? chunks : allChunks(deps.documentsDir()).map((c, i) => ({ id: c.id, fileName: c.source, page: c.page ?? 1, text: c.text, index: i, embedding: [] }));
      if (!pool.length) throw new Error('In deinem Wissen finde ich noch keine Quiz-Fragen. Lies mehr Text ein.');
      const shuffled = [...pool].sort(() => Math.random() - 0.5);
      ragQuizState = [];
      for (const c of shuffled) {
        if (ragQuizState.length >= n) break;
        let q: QuizQuestion | null = null;
        if (ragQuizState.length % 2 === 1) {
          try {
            q = await makeMcQuestion(c, async (prompt) => routerText('chat', 'Du erstellst eine Multiple-Choice-Frage nur aus dem gegebenen Text. Antworte nur mit JSON.', prompt));
          } catch {
            q = null;
          }
        }
        if (!q) q = makeGapQuestion(c);
        if (q) ragQuizState.push({ q, sourceLabel: `${c.fileName}, S. ${c.page}` });
      }
      if (!ragQuizState.length) throw new Error('Aus deinem Wissen konnte ich keine Fragen bauen. Lies mehr Text ein.');
      return ragQuizState.map(({ q, sourceLabel }) => ({
        question: q.question,
        kind: q.kind,
        ...(q.kind === 'mc' ? { options: q.options } : {}),
        sourceLabel
      }));
    })
  );

  ipcMain.handle('rag:quizCheck', (_e, index: unknown, answer: unknown) =>
    wrap(() => {
      const i = typeof index === 'number' ? index : -1;
      const item = ragQuizState[i];
      if (!item) throw new Error('Dieses Quiz läuft nicht mehr. Starte „Prüfe mich“ neu.');
      const given = item.q.kind === 'mc' ? Number(answer) : str(answer, 200);
      return checkQuizAnswer(item.q, given);
    })
  );

  ipcMain.handle('rag:cards', () =>
    wrap(async () => {
      const chunks = await loadRag();
      const pool = chunks.length ? chunks : allChunks(deps.documentsDir()).map((c, i) => ({ id: c.id, fileName: c.source, page: c.page ?? 1, text: c.text, index: i, embedding: [] }));
      return pool.slice(0, 60).map((c) => {
        const card = makeFlashcard(c);
        return { front: card.front, back: card.back, sourceLabel: card.source.label };
      });
    })
  );

  // -------------------------------------------------------------------------
  // Offline-Status
  // -------------------------------------------------------------------------
  ipcMain.handle('offline:status', () =>
    wrap(async (): Promise<OfflineStatusView> => {
      const s = ctx.store.getSettings();
      const fetchFn = async (url: string, init: { method: string; headers: Record<string, string> }) => {
        const r = await fetch(url, { method: init.method, headers: init.headers, signal: AbortSignal.timeout(3000) });
        return { ok: r.ok, status: r.status, json: () => r.json() };
      };
      const st = await checkOllama(fetchFn as never, (s.ollamaUrl || 'http://localhost:11434').replace(/\/+$/, ''));
      const installed = await ctx.ollama.installed(s.ollamaUrl).catch(() => [] as { name: string; size: number }[]);
      const memFreeGb = os.freemem() / 1024 ** 3;
      let diskFreeGb = 0;
      try {
        const sf = fs.statfsSync('C:\\');
        diskFreeGb = (sf.bavail * sf.bsize) / 1024 ** 3;
      } catch {
        diskFreeGb = 0;
      }
      const whisper = new WhisperStt(undefined, log).status();
      const groqKey = !!(await ctx.secrets.get('groq').catch(() => ''));
      const choice = chooseStt(whisper.available, groqKey, s.sttPreferLocal !== false);
      return {
        ollamaReachable: st.reachable,
        ollamaMessage: st.message,
        models: MODEL_PROFILES.map((p) => {
          const found = installed.find((m) => m.name === p.model);
          return { role: p.role, model: p.model, label: p.label, installed: !!found, sizeGb: found ? Math.round((found.size / 1024 ** 3) * 100) / 100 : null, ramMessage: checkRam(p, memFreeGb).message };
        }),
        installedModels: installed.map((m) => m.name),
        whisper,
        sttSource: choice.source,
        sttMessage: choice.message,
        memFreeGb: Math.round(memFreeGb * 10) / 10,
        diskFreeGb: Math.round(diskFreeGb * 10) / 10
      };
    })
  );

  // -------------------------------------------------------------------------
  // OCR: Windows.Media.Ocr (WinRT) + RapidOCR-Fallback (ehrlich geprüft)
  // -------------------------------------------------------------------------
  const MEDS = ['Paracetamol', 'Ibuprofen', 'Metformin', 'Insulin', 'Aspirin', 'Omeprazol', 'Pantoprazol', 'Metoprolol', 'Ramipril', 'Amlodipin', 'Simvastatin', 'Levothyroxin', 'Diclofenac', 'Novaminsulfon', 'Bisoprolol'];

  function winrtOcrScript(): string {
    return [
      "$ErrorActionPreference='Stop'",
      '$b64 = [Console]::In.ReadToEnd()',
      '$bytes = [Convert]::FromBase64String($b64)',
      'Add-Type -AssemblyName System.Runtime.WindowsRuntime',
      '$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq "AsTask" -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq "IAsyncOperation`1" })[0]',
      'function Await($op, $type) { $m = $asTaskGeneric.MakeGenericMethod($type); $t = $m.Invoke($null, @($op)); $t.Wait(-1) | Out-Null; $t.Result }',
      '[Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null',
      '[Windows.Graphics.Imaging.BitmapDecoder, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null',
      '[Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null',
      '[Windows.Storage.Streams.DataWriter, Windows.Foundation, ContentType = WindowsRuntime] | Out-Null',
      '$langs = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object { $_.LanguageTag }',
      'Write-Output ("LANGS:" + ($langs -join ","))',
      '$lang = [Windows.Globalization.Language]::new("de-DE")',
      '$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)',
      'if (-not $engine) { $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages() }',
      'if (-not $engine) { Write-Output "NOENGINE"; exit 0 }',
      '$stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()',
      '$writer = [Windows.Storage.Streams.DataWriter]::new($stream.GetOutputStreamAt(0))',
      '$writer.WriteBytes($bytes)',
      'Await ($writer.StoreAsync()) ([System.UInt32]) | Out-Null',
      '$stream.Seek(0)',
      '$decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])',
      '$bitmap = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])',
      '$result = Await ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])',
      'Write-Output ("TEXT:" + $result.Text)'
    ].join('\n');
  }

  async function rapidOcrAvailable(): Promise<boolean> {
    const r = await run('python', ['-c', 'import rapidocr_onnxruntime; print("ok")'], 20_000);
    return r.code === 0 && /ok/.test(r.stdout);
  }

  ipcMain.handle('ocr:read', (_e, jpeg: unknown) =>
    wrap(async (): Promise<OcrReadResult> => {
      const b64 = str(jpeg, 12_000_000);
      if (b64.length < 100) throw new Error('Ungültiges Bild.');
      let winrtLanguages: string[] = [];
      const stages: OcrStage[] = [
        {
          id: 'windows-ocr',
          label: 'Windows-OCR (Windows.Media.Ocr)',
          run: async (imageRef: string) => {
            const scriptFile = path.join(userData(), 'ocr-winrt.ps1');
            writeFileAtomic(scriptFile, winrtOcrScript());
            const r = await new Promise<{ code: number; stdout: string; stderr: string }>((resolve) => {
              const p = execFile('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', scriptFile], { windowsHide: true, timeout: 60_000, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
                resolve({ code: err ? 1 : 0, stdout: String(stdout ?? ''), stderr: String(stderr ?? '') });
              });
              p.stdin?.end(imageRef);
            });
            const langsLine = r.stdout.split(/\r?\n/).find((l) => l.startsWith('LANGS:'));
            if (langsLine) winrtLanguages = langsLine.slice(6).split(',').map((x) => x.trim()).filter(Boolean);
            const textLine = r.stdout.split(/\r?\n/).find((l) => l.startsWith('TEXT:'));
            if (r.code !== 0 || !textLine) return null;
            const text = textLine.slice(5).trim();
            if (!text) return null;
            return { text, confidence: null, language: winrtLanguages.find((l) => l.toLowerCase().startsWith('de')) ?? winrtLanguages[0] ?? null };
          }
        },
        {
          id: 'rapidocr',
          label: 'RapidOCR (Fallback)',
          run: async (imageRef: string) => {
            if (!(await rapidOcrAvailable())) return null;
            const tmp = path.join(userData(), `ocr-tmp-${Date.now()}.jpg`);
            try {
              fs.writeFileSync(tmp, Buffer.from(imageRef, 'base64'));
              const script = 'import sys,json;from rapidocr_onnxruntime import RapidOCR;e=RapidOCR();r,_=e(sys.argv[1]);print(json.dumps([x[1] for x in (r or [])]))';
              const r = await run('python', ['-c', script, tmp], 120_000);
              if (r.code !== 0) return null;
              const lines = JSON.parse(r.stdout.trim().split(/\r?\n/).pop() ?? '[]') as string[];
              const text = lines.join(' ').trim();
              return text ? { text, confidence: null, language: 'de-DE' } : null;
            } finally {
              try {
                fs.unlinkSync(tmp);
              } catch {
                /* Tempdatei schon weg */
              }
            }
          }
        }
      ];
      const card = await readText(b64, stages, { language: 'de-DE', medicationList: MEDS });
      const pack = languagePackCheck(winrtLanguages);
      const rapid = await rapidOcrAvailable().catch(() => false);
      return {
        status: card.status,
        text: card.text,
        confidence: card.confidence,
        language: card.language,
        stageUsed: card.stageUsed,
        medicationHits: card.medicationHits,
        warnings: [...card.warnings, ...(pack.ok ? [] : [pack.message]), ...(rapid ? [] : ['RapidOCR ist nicht installiert (pip auf diesem Laptop nicht verfügbar) – Fallback-Stufe ehrlich offen.'])],
        message: card.message,
        attempts: card.attempts,
        winrtLanguages,
        rapidOcrAvailable: rapid
      };
    })
  );

  // -------------------------------------------------------------------------
  // Übersetzer: Bergamot-Status + ehrlicher LLM-Fallback (Prüfkarte)
  // -------------------------------------------------------------------------
  ipcMain.handle('translate:text', (_e, text: unknown, to: unknown, from: unknown) =>
    wrap(async (): Promise<TranslateResultView> => {
      const t = str(text, 4000).trim();
      if (!t) throw new Error('Bitte Text zum Übersetzen eingeben.');
      const toLang = (['de', 'en', 'ru', 'tg'].includes(String(to)) ? String(to) : 'de') as LangCode;
      const fromLang = ['de', 'en', 'ru', 'tg'].includes(String(from)) ? (String(from) as LangCode) : undefined;
      const bergamotDir = path.join(userData(), 'bergamot');
      const installed = BERGAMOT_PACKAGES.filter((p) => fs.existsSync(path.join(bergamotDir, `${p.from}-${p.to}`))).map((p) => `${p.from}-${p.to}`);
      const llm = async (txt: string, f: LangCode, tt: LangCode) =>
        routerText('chat', 'Du übersetzt exakt und gibst NUR die Übersetzung aus, ohne Kommentar.', `Übersetze von ${f} nach ${tt}:\n\n${txt}`);
      let card = await translateText(t, toLang, { from: fromLang, installedPackages: installed, llm });
      if (card.status === 'paket-fehlt') {
        // Ehrlicher Fallback: Bergamot-WASM-Pakete sind hier nicht installiert →
        // LLM-Weg mit klarer Kennzeichnung statt Fake-Offline.
        try {
          const translated = (await llm(t, card.from, card.to)).trim();
          if (translated) {
            card = { ...card, status: 'uebersetzt', translated, via: 'llm', message: `Übersetzt über das LLM (Online/Offline-Gehirn). Das Bergamot-Offline-Paket „${card.from}→${card.to}“ ist noch nicht installiert – sobald es da ist, geht es auch ohne Internet. Prüfkarte: nichts wird automatisch gesendet.` };
          }
        } catch {
          /* bleibt paket-fehlt mit ehrlicher Meldung */
        }
      }
      return {
        status: card.status,
        original: card.original,
        translated: card.translated,
        from: card.from,
        to: card.to,
        via: card.via,
        message: card.message,
        bergamotPackages: BERGAMOT_PACKAGES.map((p) => ({ id: `${p.from}-${p.to}`, label: p.label, sizeMb: p.sizeMb, installed: installed.includes(`${p.from}-${p.to}`) }))
      };
    })
  );

  // -------------------------------------------------------------------------
  // Video-Werkbank 3.0
  // -------------------------------------------------------------------------
  async function hyperframesReady(): Promise<boolean> {
    const r = await run('npx', ['--no-install', 'hyperframes', '--version'], 20_000).catch(() => ({ code: 127, stdout: '', stderr: '' }));
    return r.code === 0;
  }

  function resolveFfmpeg(): string {
    const bundled = ffmpegExe();
    return fs.existsSync(bundled) ? bundled : 'ffmpeg';
  }

  async function video3Status(): Promise<Video3StatusView> {
    const chrome = fs.existsSync('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe') || fs.existsSync('C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe');
    const ff = resolveFfmpeg();
    const ffOk = ff !== 'ffmpeg' || (await run('ffmpeg', ['-version'], 10_000)).code === 0;
    const doc = doctorCheck({ nodeVersion: process.version, chromePresent: chrome, ffmpegPresent: ffOk });
    const hf = doc.hyperframesReady ? await hyperframesReady() : false;
    return {
      hyperframesReady: hf,
      ffmpegFallback: !hf && doc.ffmpegFallback,
      message: hf
        ? 'HyperFrames ist bereit (Node, Browser, FFmpeg und HyperFrames-CLI gefunden). Vorlagen rendern als HTML-Animation.'
        : `${doc.message} HyperFrames-CLI ist hier nicht installiert – die Vorlagen rendern ehrlich über FFmpeg (Werkbank 3.0, FFmpeg-Weg).`,
      missing: hf ? [] : [...doc.missing, ...(doc.hyperframesReady ? ['HyperFrames-CLI'] : [])],
      templates: VIDEO_TEMPLATES.map((t) => ({ id: t.id, label: t.label, description: t.description }))
    };
  }

  ipcMain.handle('video3:status', () => wrap(() => video3Status()));

  ipcMain.handle('video3:render', (e, templateId: unknown, scenesRaw: unknown) =>
    wrap(async (): Promise<WbRenderResult> => {
      const ff = resolveFfmpeg();
      if (ff === 'ffmpeg' && (await run('ffmpeg', ['-version'], 10_000)).code !== 0) throw new Error('FFmpeg fehlt – Video-Rendering ist nicht möglich (winget install Gyan.FFmpeg).');
      const tpl = VIDEO_TEMPLATES.find((t) => t.id === String(templateId)) ?? VIDEO_TEMPLATES[0];
      const scenesIn = Array.isArray(scenesRaw) ? scenesRaw.slice(0, 12) : [];
      const points = scenesIn
        .map((s) => {
          const o = (s && typeof s === 'object' ? s : {}) as { text?: unknown };
          return str(o.text, 300).trim();
        })
        .filter(Boolean);
      if (!points.length) throw new Error('Bitte mindestens eine Szene mit Text angeben.');
      const topic = points[0].slice(0, 80);
      const project: VideoProject = tpl.build(topic, points.slice(1).length ? points.slice(1) : points);
      const scenes = project.scenes;
      const dir = path.join(projectsDir(), 'Video-Werkbank-3');
      fs.mkdirSync(dir, { recursive: true });
      const stamp = `video3-${Date.now()}`;
      // HyperFrames rendert einen Projektordner mit index.html (keine Einzeldatei)
      const projDir = path.join(dir, stamp);
      fs.mkdirSync(projDir, { recursive: true });
      const htmlPath = path.join(projDir, 'index.html');
      writeFileAtomic(htmlPath, buildHyperFramesHtml(project));
      const outPath = path.join(dir, `${stamp}.mp4`);
      const t0 = Date.now();
      let viaHyperframes = false;
      if (await hyperframesReady()) {
        const r = await run('npx', ['--no-install', 'hyperframes', 'render', projDir, '-o', outPath], 300_000);
        viaHyperframes = r.code === 0 && fs.existsSync(outPath);
        if (!viaHyperframes) log('HyperFrames-Render fehlgeschlagen, FFmpeg-Fallback:', r.stderr.slice(0, 200));
      }
      if (!viaHyperframes) {
        // FFmpeg-Weg: je Szene eine Farbkarte mit Text, dann zusammenfügen
        const font = 'C\\:/Windows/Fonts/arial.ttf';
        const parts: string[] = [];
        for (let i = 0; i < scenes.length; i++) {
          const part = path.join(dir, `${stamp}-teil${i + 1}.mp4`);
          const textFile = path.join(dir, `${stamp}-text${i + 1}.txt`);
          const sceneText = [scenes[i].headline, scenes[i].body].filter(Boolean).join('\n');
          const wrapped = sceneText.replace(/(.{1,28})(\s|$)/g, '$1\n').trim();
          writeFileAtomic(textFile, wrapped);
          const bg = scenes[i].background.replace('#', '0x');
          const fg = scenes[i].textColor.replace('#', '0x');
          const r = await run(ff, ['-y', '-f', 'lavfi', '-i', `color=c=${bg}:s=1080x1920:d=${scenes[i].durationSec}:r=30`, '-vf', `drawtext=fontfile='${font}':textfile='${textFile.replace(/\\/g, '/')}':fontcolor=${fg}:fontsize=54:x=(w-text_w)/2:y=(h-text_h)/2:line_spacing=14`, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-t', String(scenes[i].durationSec), part], 180_000);
          if (r.code !== 0) throw new Error(`Render fehlgeschlagen (Szene ${i + 1}): ${r.stderr.slice(-300)}`);
          parts.push(part);
          e.sender.send('wb:progress', Math.round(((i + 1) / scenes.length) * 80));
        }
        const listFile = path.join(dir, `${stamp}-liste.txt`);
        writeFileAtomic(listFile, parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
        const r = await run(ff, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', outPath], 180_000);
        if (r.code !== 0) throw new Error(`Zusammenfügen fehlgeschlagen: ${r.stderr.slice(-300)}`);
        for (const p of parts) try { fs.unlinkSync(p); } catch { /* Teil bleibt liegen */ }
      }
      const stat = fs.statSync(outPath);
      const probe = await run(ff, ['-hide_banner', '-nostdin', '-i', outPath], 20_000);
      const ok = /1080x1920/.test(probe.stderr) && stat.size > 10_000;
      return {
        outputName: path.basename(outPath),
        size: stat.size,
        seconds: Math.round((Date.now() - t0) / 100) / 10,
        verifyOk: ok,
        verifyMessage: ok
          ? `Geprüft: 1080×1920, ${scenes.length} Szenen, ${(stat.size / 1024 / 1024).toFixed(1)} MB. Gerendert über ${viaHyperframes ? 'HyperFrames' : 'FFmpeg (ehrlicher Fallback – HyperFrames-CLI fehlt)'}. HTML-Vorlage liegt daneben.`
          : 'Prüfung nicht eindeutig – bitte das Video kurz ansehen.'
      };
    })
  );

  // -------------------------------------------------------------------------
  // Programmierer 2.0
  // -------------------------------------------------------------------------
  async function opencodeVersion(): Promise<string | null> {
    const r = await run('opencode', ['--version'], 20_000).catch(() => ({ code: 127, stdout: '', stderr: '' }));
    return r.code === 0 ? (r.stdout.trim().split(/\r?\n/)[0] ?? 'installiert') : null;
  }

  async function programmer2Status(): Promise<Programmer2StatusView> {
    const v = await opencodeVersion();
    const choice = await chooseEngine('opencode', async (id) => (id === 'opencode' ? !!v : true));
    const cfgDir = path.join(projectsDir(), '.opencode');
    return {
      opencodeAvailable: !!v,
      opencodeMessage: v
        ? `OpenCode ist installiert (${v}). Lokales Modell: ${openCodeConfig().model} über Ollama – Code verlässt den Laptop nicht.`
        : 'OpenCode ist noch nicht installiert. „Einrichten“ versucht die Installation über npm (offizielles Paket opencode-ai); bis dahin bleibt OpenHands die Programmier-Engine.',
      engineChoice: `${choice.engine} – ${choice.message}`,
      skills: [...SUPERPOWERS_SKILLS],
      mcpServers: MCP_SERVERS.map((m) => ({ id: m.id, label: m.label, purpose: m.purpose, limitNote: m.limitNote })),
      templates: PROJECT_TEMPLATES.map((t) => ({ id: t.id, label: t.label, description: t.description })),
      configPath: path.join(cfgDir, 'opencode.json')
    };
  }

  ipcMain.handle('programmer2:status', () => wrap(() => programmer2Status()));

  ipcMain.handle('programmer2:setup', () =>
    wrap(async () => {
      const cfgDir = path.join(projectsDir(), '.opencode');
      fs.mkdirSync(cfgDir, { recursive: true });
      const cfg = openCodeConfig(ctx.store.getSettings().ollamaModel || 'qwen3:8b');
      const mcp: Record<string, { command: string[] }> = {};
      for (const m of MCP_SERVERS) mcp[m.id] = { command: m.command.split(' ') };
      writeJsonAtomic(path.join(cfgDir, 'opencode.json'), {
        $schema: 'https://opencode.ai/config.json',
        model: `ollama/${cfg.model}`,
        provider: { ollama: { npm: '@ai-sdk/openai-compatible', name: 'Ollama (lokal)', options: { baseURL: cfg.baseUrl }, models: { [cfg.model]: { name: cfg.model } } } },
        mcp: Object.fromEntries(MCP_SERVERS.map((m) => [m.id, { type: 'local', command: m.command.split(' '), enabled: true }]))
      });
      const skillsDir = path.join(cfgDir, 'skills');
      fs.mkdirSync(skillsDir, { recursive: true });
      for (const sk of SUPERPOWERS_SKILLS) {
        writeFileAtomic(path.join(skillsDir, `${sk}.md`), `# Skill: ${sk}\n\nSuperpowers-Arbeitsweise für den Programmierer-Agenten.\n\n- ${sk === 'brainstorming' ? 'Erst Ziel und Alternativen klären, dann bauen.' : sk === 'writing-plans' ? 'Vor dem Code einen kurzen Plan mit Schritten schreiben.' : sk === 'test-driven-development' ? 'Erst Test schreiben, dann Code, dann grün machen.' : sk === 'systematic-debugging' ? 'Fehler reproduzieren, Ursache finden, dann fixen – nicht raten.' : sk === 'code-review' ? 'Eigenen Code kritisch prüfen (Sicherheit, Fehlerfälle).' : 'Vor „fertig“: Tests laufen lassen und Ergebnis ehrlich prüfen.'}\n`);
      }
      if (!(await opencodeVersion())) {
        log('OpenCode-Installation über npm startet (opencode-ai) …');
        const r = await run('npm', ['install', '-g', 'opencode-ai'], 600_000);
        log(`OpenCode-Installation beendet: Code ${r.code} ${r.stderr.slice(-200)}`);
      }
      return programmer2Status();
    })
  );

  ipcMain.handle('programmer2:websiteCheck', (_e, urlRaw: unknown) =>
    wrap(async () => {
      const url = str(urlRaw, 500).trim();
      if (!/^(https?:\/\/|file:\/\/)/i.test(url)) throw new Error('Bitte eine Web-Adresse (http/https) oder eine lokale Datei (file://) angeben.');
      const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
      if (!fs.existsSync(edge)) throw new Error('Microsoft Edge wurde nicht gefunden – Screenshot-Vergleich geht gerade nicht.');
      const dir = path.join(projectsDir(), 'Website-Checks');
      fs.mkdirSync(dir, { recursive: true });
      const shot = path.join(dir, `check-${Date.now()}.png`);
      const r = await run(edge, ['--headless=new', '--disable-gpu', `--screenshot=${shot}`, '--window-size=1280,800', url], 90_000);
      if (!fs.existsSync(shot)) throw new Error(`Screenshot fehlgeschlagen: ${r.stderr.slice(-200)}`);
      const prev = fs.readdirSync(dir).filter((f) => f.startsWith('check-') && f.endsWith('.png') && path.join(dir, f) !== shot).sort().pop();
      let message = `Screenshot erstellt: ${path.basename(shot)}.`;
      if (prev) {
        const a = fs.readFileSync(path.join(dir, prev));
        const b = fs.readFileSync(shot);
        const n = Math.min(a.length, b.length);
        let diff = Math.abs(a.length - b.length);
        for (let i = 0; i < n; i += 97) if (a[i] !== b[i]) diff++;
        const ratio = Math.min(1, diff / Math.max(1, n / 97));
        const ev = evaluateScreenshotDiff(ratio);
        message += ` Vergleich mit ${prev}: ${ev.message} (grober Byte-Vergleich, ehrlich als Schätzung).`;
      } else {
        message += ' Das ist der erste Screenshot – beim nächsten Check vergleiche ich mit diesem.';
      }
      return { ok: true, message, screenshotPath: shot };
    })
  );

  // -------------------------------------------------------------------------
  // Agenten-Team (A)
  // -------------------------------------------------------------------------
  const board = new TaskBoard();
  const teamLog: { zeit: string; message: string }[] = [];

  function boardView(): TeamBoardView {
    return {
      cards: agentCards(board),
      tasks: board.listTasks().map((t) => ({
        id: t.id,
        titel: t.titel,
        ziel: t.ziel,
        status: t.status,
        erstelltAm: t.erstelltAm,
        ...(t.ergebnis ? { ergebnis: t.ergebnis } : {}),
        schritte: t.schritte.map((s) => {
          const a = getAgent(s.agentId);
          return {
            id: s.id,
            agentId: s.agentId,
            agentName: a.name,
            emoji: a.emoji,
            beschreibung: s.beschreibung,
            status: s.status,
            ...(s.ergebnis?.text ? { ergebnisText: s.ergebnis.text } : {}),
            quellen: s.ergebnis?.sources ?? [],
            ...(s.fehler ? { fehler: s.fehler } : {})
          };
        })
      })),
      log: teamLog.slice(-30)
    };
  }

  function pushProgress(message: string) {
    teamLog.push({ zeit: new Date().toISOString(), message });
    const w = deps.window();
    if (w && !w.isDestroyed()) w.webContents.send('team:progress', boardView());
  }

  async function stepRunner(step: Step, task: Task, context: { previousResults: Record<string, StepResult>; signal: AbortSignal }): Promise<StepResult> {
    const prev = Object.values(context.previousResults).map((r) => r.text).join('\n\n').slice(0, 6000);
    const goal = task.ziel;
    const desc = step.beschreibung;
    switch (step.agentId) {
      case 'recherche': {
        const files = await fileAnswer(goal);
        if (files.gefunden) {
          return { text: files.text, sources: files.quellen.map((q) => ({ label: `${path.basename(q.datei)}, ${q.stelle}`, ref: q.datei })), verified: true };
        }
        const rep = await researchInternal(goal, false);
        if (rep.ok && rep.sources.length) {
          const text = await routerText('planung', 'Du fasst Recherche-Ergebnisse ehrlich auf Deutsch zusammen und nennst Quellen. Erfinde nichts.', `Ziel: ${goal}\n\nQuellen-Treffer:\n${rep.claims.map((c) => `- ${c.text} (${c.sourceTitle}, ${c.sourceUrl})`).join('\n')}`);
          return { text, sources: rep.sources.map((s) => ({ label: s.title, ref: s.url })), verified: true };
        }
        return { text: `${files.text}\n\nWeb-Recherche: ${rep.message}`, sources: [], verified: false };
      }
      case 'lernen': {
        const ans = await ragAskInternal(goal);
        if (ans.found) return { text: ans.answer, sources: ans.sources.map((s) => ({ label: s.label })), verified: true };
        const text = await routerText('chat', 'Du hilfst beim Lernen für die Pflegeausbildung (Examen Juli 2027). Antworte ehrlich auf Deutsch und sage dazu, dass es nicht aus den eigenen Unterlagen stammt.', `${desc}\n\nZiel: ${goal}\n${prev ? `\nBisherige Ergebnisse:\n${prev}` : ''}`);
        return { text: `${text}\n\n(Hinweis: nicht aus deinen Unterlagen – dazu steht dort nichts.)`, sources: [], verified: true };
      }
      case 'video': {
        const status = await video3Status();
        const tpl = VIDEO_TEMPLATES[0];
        const project: VideoProject = tpl.build(goal.slice(0, 80), [desc.slice(0, 240)]);
        const dir = path.join(projectsDir(), 'Video-Werkbank-3');
        fs.mkdirSync(dir, { recursive: true });
        const htmlPath = path.join(dir, `team-${Date.now()}.html`);
        writeFileAtomic(htmlPath, buildHyperFramesHtml(project));
        return {
          text: `Video-Vorlage „${tpl.label}“ vorbereitet: ${htmlPath}. Werkbank-Status: ${status.message} Das Rendern startest du in der Video-Werkbank (Freigabe-Karte dort) – ich behaupte kein fertiges Video.`,
          sources: [{ label: 'Video-Vorlage (HTML)', ref: htmlPath }],
          verified: fs.existsSync(htmlPath)
        };
      }
      case 'pc': {
        // Nur nach Freigabekarte (needsApproval). Sichere Aktionen: Ordner öffnen, PC-Status, Datei finden+Ordner öffnen.
        const lower = `${desc} ${goal}`.toLowerCase();
        if (/ordner|datei|öffne|oeffne/.test(lower)) {
          const idx = fileIndex();
          const hits = await idx.search(goal);
          const first = hits[0];
          if (first) {
            const folder = path.dirname(first.datei.replace(/\//g, '\\'));
            await shell.openPath(folder);
            return { text: `Ordner geöffnet: ${folder} (Datei: ${path.basename(first.datei)}, ${first.stelle}).`, sources: [{ label: path.basename(first.datei), ref: first.datei }], verified: true };
          }
          const docs = app.getPath('documents');
          await shell.openPath(docs);
          return { text: `Keine passende Datei gefunden – ich habe deinen Dokumente-Ordner geöffnet: ${docs}.`, sources: [], verified: true };
        }
        let diskFree = 0;
        try {
          const sf = fs.statfsSync('C:\\');
          diskFree = (sf.bavail * sf.bsize) / 1024 ** 3;
        } catch {
          diskFree = 0;
        }
        return {
          text: `PC-Status: ${(os.freemem() / 1024 ** 3).toFixed(1)} GB RAM frei von ${(os.totalmem() / 1024 ** 3).toFixed(1)} GB, ${diskFree.toFixed(1)} GB Speicher frei auf C:. Für andere PC-Aktionen sag mir konkret, was ich tun soll (z. B. „Öffne den Ordner mit meiner Rechnung“).`,
          sources: [],
          verified: true
        };
      }
      case 'programmieren': {
        const name = slug(goal);
        const dir = path.join(projectsDir(), `team-${name}`);
        fs.mkdirSync(dir, { recursive: true });
        const tpl = PROJECT_TEMPLATES[0];
        const plan = await routerText('code', 'Du bist der Programmierer-Agent. Erstelle einen kurzen, ehrlichen Bauplan (max. 8 Punkte) auf Deutsch. Kein Code-Claim ohne Datei.', `Ziel: ${goal}\nSchritt: ${desc}\n${prev ? `Bisherige Ergebnisse:\n${prev}` : ''}`);
        writeFileAtomic(path.join(dir, 'README.md'), `# ${goal}\n\n## Bauplan (Programmierer-Agent)\n\n${plan}\n\n## Vorlage\n${tpl.label}: ${tpl.description}\n`);
        for (const f of tpl.starterFiles) {
          const p = path.join(dir, f);
          if (!fs.existsSync(p)) writeFileAtomic(p, f.endsWith('.html') ? `<!doctype html><html lang="de"><head><meta charset="utf-8"><title>${goal}</title></head><body><h1>${goal}</h1><p>Startseite – wird im Programmierer-Modul ausgebaut.</p></body></html>\n` : f.endsWith('.css') ? 'body{font-family:system-ui,sans-serif;margin:2rem}\n' : `# ${f}\n\nWird im Programmierer-Modul ausgebaut.\n`);
        }
        const st = await programmer2Status();
        return {
          text: `Projekt angelegt: ${dir} (README mit Bauplan + Startdateien). ${st.opencodeMessage} Weiter geht es im ⌨ Programmierer-Panel – dort läuft der Bau mit Freigabe-Karten.`,
          sources: [{ label: 'Projektordner', ref: dir }],
          verified: fs.existsSync(path.join(dir, 'README.md'))
        };
      }
      case 'notfall': {
        const guides = searchGuides(goal);
        const g = guides[0];
        const text = g
          ? `Bei Lebensgefahr: sofort 112 anrufen!\n\n${g.title}: ${g.steps.map((s) => s.text).join(' ')}`
          : 'Bei Lebensgefahr: sofort 112 anrufen! Beschreibe mir kurz die Lage (z. B. „Herzinfarkt“, „starke Blutung“), dann führe ich dich Schritt für Schritt.';
        return { text, sources: g ? [{ label: `Notfall-Anleitung: ${g.title}` }] : [], verified: true };
      }
      case 'schreiben':
      default: {
        const agent = getAgent(step.agentId);
        const text = await routerText(agent.taskProfile, 'Du bist ein Agent von Habibi Jarvis. Arbeite ehrlich auf Deutsch, erfinde keine Fakten und behaupte keine Aktionen, die nicht passiert sind.', `Aufgabe: ${desc}\nZiel: ${goal}\n${prev ? `\nErgebnisse der vorherigen Schritte:\n${prev}` : ''}`);
        return { text, sources: [], verified: !!text.trim() };
      }
    }
  }

  async function runTeam() {
    await runBoard(board, {
      stepRunner,
      maxParallel: 2,
      onProgress: (ev) => pushProgress(ev.message)
    });
    pushProgress('Team-Lauf beendet.');
  }

  ipcMain.handle('team:board', () => wrap(() => boardView()));

  ipcMain.handle('team:plan', (_e, goalRaw: unknown) =>
    wrap(async () => {
      const goal = str(goalRaw, 1000).trim();
      if (!goal) throw new Error('Bitte eine Aufgabe eingeben (z. B. „Aufgabe: Fasse meine Notizen zu Diabetes zusammen“).');
      const task = await planTask(goal, {
        planFn: async (g) => routerText('planung', 'Du bist der Chef-Planer. Antworte nur mit JSON wie vorgegeben.', `Ziel: ${g}\n\nAgenten: recherche, lernen, video, pc, schreiben, programmieren, notfall.\nJSON: {"schritte":[{"agentId":"recherche","beschreibung":"...","dependsOnIndex":[]}]}`)
      });
      board.addTask(task);
      pushProgress(`Neue Aufgabe geplant: ${task.titel} (${task.schritte.length} Schritte)`);
      return boardView();
    })
  );

  ipcMain.handle('team:run', () =>
    wrap(async () => {
      void runTeam().catch((e) => pushProgress(`Team-Fehler: ${errMsg(e)}`));
      return boardView();
    })
  );

  ipcMain.handle('team:approve', (_e, taskId: unknown, stepId: unknown) =>
    wrap(async () => {
      if (!approveStep(board, str(taskId, 80), str(stepId, 80))) throw new Error('Dieser Schritt wartet nicht (mehr) auf Freigabe.');
      pushProgress('Schritt freigegeben – Team arbeitet weiter.');
      void runTeam().catch((e) => pushProgress(`Team-Fehler: ${errMsg(e)}`));
      return boardView();
    })
  );

  ipcMain.handle('team:reject', (_e, taskId: unknown, stepId: unknown) =>
    wrap(() => {
      if (!rejectStep(board, str(taskId, 80), str(stepId, 80))) throw new Error('Dieser Schritt wartet nicht (mehr) auf Freigabe.');
      pushProgress('Schritt abgelehnt – er wird nicht ausgeführt.');
      return boardView();
    })
  );

  ipcMain.handle('team:cancel', (_e, taskId: unknown) =>
    wrap(() => {
      if (!cancelTask(board, str(taskId, 80))) throw new Error('Diese Aufgabe kann nicht (mehr) abgebrochen werden.');
      pushProgress('Aufgabe abgebrochen.');
      return boardView();
    })
  );

  log('Phase 6 (1.1.3) registriert: Team, Offline-Status, RAG, OCR, Recherche, Übersetzer, Video 3.0, Programmierer 2.0');
}
