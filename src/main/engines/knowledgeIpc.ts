// 0.99: Wissensbasis (Examen) – IPC: Quellen einlesen/löschen, Fragen mit Quellen beantworten, Quiz „Prüfe mich“, Lernkarten.
// Verdrahtung in main.ts: registerKnowledgeIpc(ctx, { ask: textEngine.ask, documentsDir: () => path.join(app.getPath('documents'), 'Jarvis-Wissen') })
import { dialog, ipcMain } from 'electron';
import { buildQuiz, cardsFromChunks, gradeAnswer, type QuizItem, type QuizQuestion } from '../../shared/knowledge';
import { allChunks, importFile, listSources, removeSource, saveCards, search } from '../knowledge';
import { errMsg, type MainCtx } from './context';

export interface KnowledgeDeps {
  /** KI-Anfrage ohne Verlauf (TextEngine.ask) */
  ask: (system: string, user: string, temperature?: number) => Promise<string>;
  /** Ordner Dokumente\Jarvis-Wissen */
  documentsDir: () => string;
}

const ANSWER_SYSTEM =
  'Du beantwortest eine Lernfrage NUR aus den mitgegebenen Quellenstücken. Antworte auf Deutsch, kurz und richtig. ' +
  'Wenn die Antwort nicht in den Quellen steht, sage ehrlich: „Dazu steht nichts in deinem Wissen.“ ' +
  'Schreibe ans Ende jeder Aussage die Quelle in der Form „(Quelle: Datei, Seite n)“ bzw. „(Quelle: Datei, Abschnitt …)“. Erfinde nichts.';

export function registerKnowledgeIpc(ctx: MainCtx, deps: KnowledgeDeps) {
  const { wrap, log } = ctx;
  const dir = () => deps.documentsDir();
  const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');
  /** laufendes Quiz (Lösungen bleiben im Hauptprozess) */
  let quiz: QuizItem[] = [];

  ipcMain.handle('knowledge:list', () => wrap(() => listSources(dir())));

  ipcMain.handle('knowledge:import', () =>
    wrap(async () => {
      const win = ctx.window();
      const r = win
        ? await dialog.showOpenDialog(win, { title: 'Wissen einlesen (PDF, TXT, MD)', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Wissen', extensions: ['pdf', 'txt', 'md'] }] })
        : await dialog.showOpenDialog({ title: 'Wissen einlesen (PDF, TXT, MD)', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Wissen', extensions: ['pdf', 'txt', 'md'] }] });
      if (r.canceled || !r.filePaths.length) return listSources(dir());
      for (const f of r.filePaths) {
        const src = await importFile(dir(), f);
        log(`Wissen eingelesen: ${src.name} (${src.chunks} Stücke)`);
      }
      return listSources(dir());
    })
  );

  ipcMain.handle('knowledge:remove', (_e, name: unknown) =>
    wrap(() => {
      const n = str(name, 200).trim();
      if (!n) throw new Error('Welche Quelle soll weg?');
      log(`Wissen entfernt: ${n}`);
      return removeSource(dir(), n);
    })
  );

  /** Frage → Top-Treffer → Antwort mit Quellenangaben (ohne KI: ehrlich + beste Treffer als Text) */
  ipcMain.handle('knowledge:ask', (_e, question: unknown) =>
    wrap(async () => {
      const q = str(question, 500).trim();
      if (!q) throw new Error('Stell mir eine Frage zu deinem Wissen.');
      const hits = search(dir(), q, 4);
      if (!hits.length) return 'Dazu steht nichts in deinem Wissen. Lies ein PDF oder einen Text ein (Knopf „Quelle einlesen“), dann kann ich daraus antworten.';
      const blocks = hits.map((h) => `[${h.source}]\n${h.chunk.text}`).join('\n\n');
      try {
        const answer = await deps.ask(ANSWER_SYSTEM, `Frage: ${q}\n\nQuellenstücke:\n${blocks}`, 0.2);
        const srcs = [...new Set(hits.map((h) => h.source))];
        return `${answer.trim()}\n\n${srcs.join('\n')}`;
      } catch (e) {
        log('Wissens-Antwort ohne KI:', errMsg(e));
        return `Dafür brauche ich ein Online-Gehirn mit Schlüssel oder die Offline-KI auf dem Laptop. Hier sind die besten Treffer aus deinem Wissen:\n\n${hits.map((h) => `${h.chunk.text}\n${h.source}`).join('\n\n')}`;
      }
    })
  );

  ipcMain.handle('knowledge:quizStart', (_e, count: unknown) =>
    wrap((): QuizQuestion[] => {
      const n = typeof count === 'number' && Number.isFinite(count) ? Math.min(20, Math.max(1, Math.round(count))) : 5;
      quiz = buildQuiz(allChunks(dir()), n, Date.now() % 100000);
      if (!quiz.length) throw new Error('In deinem Wissen finde ich noch keine Quiz-Fragen. Lies mehr Text ein.');
      return quiz.map(({ answer: _a, explanation: _e, ...pub }) => pub);
    })
  );

  ipcMain.handle('knowledge:quizAnswer', (_e, questionId: unknown, answer: unknown) =>
    wrap(() => {
      const item = quiz.find((x) => x.id === str(questionId, 40));
      if (!item) throw new Error('Dieses Quiz läuft nicht mehr. Starte „Prüfe mich“ neu.');
      return gradeAnswer(item, str(answer, 500));
    })
  );

  ipcMain.handle('knowledge:cards', () =>
    wrap(() => {
      const cards = cardsFromChunks(allChunks(dir()));
      saveCards(dir(), cards);
      log(`Lernkarten aus Wissen erzeugt: ${cards.length}`);
      return cards;
    })
  );
}
