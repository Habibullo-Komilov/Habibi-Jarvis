// 0.53: Lernen PFK – KI erstellt Quiz, Karteikarten, Fallbeispiele; bewertet Antworten. Lernstand in learn.json (nur auf diesem PC).
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import {
  anonymize,
  CARDS_PROMPT,
  CASE_GRADE_PROMPT,
  CASE_PROMPT,
  cleanStats,
  normTopic,
  parseCards,
  parseCase,
  parseFeedback,
  parseQuiz,
  PFK_TOPICS,
  PLAN_CASE_PROMPT,
  PLAN_GRADE_PROMPT,
  PLAN_STEPS,
  QUIZ_PROMPT,
  type LearnStats
} from '../../shared/learn';
import { articlesFor, groundedUserText, groundingText, sourceLine } from '../../shared/learnSources';
import type { WikiHit } from '../../shared/offlineWiki';

type Ask = (system: string, user: string, temperature?: number) => Promise<string>;

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '');

/** 0.77: Lexikon für Lernmaterial mit Quelle (optional) */
type WikiLookup = (term: string) => WikiHit | null;

/** 0.88: Lernstoff aus den eigenen Büchern (Vorrang vor dem Lexikon) */
type BookGround = { groundFor: (topic: string) => { text: string; source: string; privateOnly: boolean } | null; askLocal: Ask };

export function registerLearnIpc(ctx: MainCtx, askAny: Ask, dir: () => string, wikiLookup?: WikiLookup, books?: BookGround) {
  const { wrap, log } = ctx;
  const file = () => path.join(dir(), 'learn.json');

  const load = (): LearnStats => {
    try {
      return fs.existsSync(file()) ? cleanStats(JSON.parse(fs.readFileSync(file(), 'utf8'))) : cleanStats({});
    } catch {
      return cleanStats({});
    }
  };

  ipcMain.handle('learn:get', () => wrap(() => load()));
  ipcMain.handle('learn:save', (_e, raw: unknown) =>
    wrap(() => {
      const s = cleanStats(raw);
      fs.mkdirSync(dir(), { recursive: true });
      const tmp = `${file()}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(s), 'utf8');
      fs.renameSync(tmp, file());
      return true;
    })
  );

  /** Neues Lernmaterial von der KI. Bei schlechtem Format einmal neu fragen. */
  ipcMain.handle('learn:make', (_e, kind: unknown, topicRaw: unknown) =>
    wrap(async () => {
      const t0 = Date.now();
      const topic = normTopic(anonymize(str(topicRaw, 60)).text);
      const twice = async <T>(fn: () => Promise<T | null>): Promise<T> => {
        for (let i = 0; i < 2; i++) {
          const r = await fn();
          if (r) return r;
          log(`Lernen: KI-Antwort unbrauchbar (${String(kind)}), Versuch ${i + 1}`);
        }
        throw new Error('Die KI hat kein brauchbares Lernmaterial geliefert. Versuch es bitte noch einmal.');
      };
      let out: unknown;
      // 0.77: Quiz/Karteikarten zu einem Thema → Grundlage aus der Offline-Medizin-Wikipedia (mit Quelle), falls vorhanden
      let grounded = '';
      let source: string | undefined;
      let ask: Ask = askAny;
      // 0.88: steht das Thema in den eigenen Büchern → Lernstoff von dort (Buch-Inhalte nur offline, außer der Inhaber erlaubt online)
      if ((kind === 'quiz' || kind === 'cards' || kind === 'exam') && topic && books) {
        const g = books.groundFor(topic);
        if (g) {
          grounded = groundedUserText(topic, g.text, 'den eigenen Büchern');
          source = g.source;
          if (g.privateOnly) ask = books.askLocal;
          log(`Lernen: Grundlage aus den eigenen Büchern${g.privateOnly ? ' (offline)' : ''}`);
        }
      }
      if (!grounded && (kind === 'quiz' || kind === 'cards') && topic && wikiLookup) {
        const hits: WikiHit[] = [];
        for (const a of articlesFor(topic)) {
          try {
            const h = wikiLookup(a);
            if (h && !hits.some((x) => x.title === h.title)) hits.push(h);
          } catch {
            /* Lexikon nicht lesbar – dann ohne Grundlage */
          }
        }
        if (hits.length) {
          // knapp halten: die kleine Offline-KI hat nur ein kleines Kontextfenster
          grounded = groundedUserText(topic, groundingText(hits, 2200));
          source = sourceLine(hits[0].source, hits.map((h) => h.title));
          log(`Lernen: Grundlage aus dem Lexikon (${hits.length} Artikel)`);
        }
      }
      if (kind === 'quiz' || kind === 'exam') {
        const exam = kind === 'exam';
        const pool = exam && !topic ? [...PFK_TOPICS].sort(() => Math.random() - 0.5).slice(0, 4) : undefined;
        const n = exam ? 10 : 5;
        const quiz = await twice(async () => {
          const q = parseQuiz(await ask(QUIZ_PROMPT(n, pool), pool ? `Prüfungsfragen gemischt aus: ${pool.join(', ')}` : grounded || `Thema: ${topic || 'Grundlagen der Pflege'}`, 0.5), topic || 'Grundlagen der Pflege');
          return q.length >= Math.ceil(n / 2) ? q.slice(0, n) : null;
        });
        out = { quiz, topic: topic || (pool ? 'Gemischt' : 'Grundlagen der Pflege'), ...(source && !pool ? { source } : {}) };
      } else if (kind === 'cards') {
        const cards = await twice(async () => {
          const raw = await ask(CARDS_PROMPT(8), grounded || `Thema: ${topic || 'Grundlagen der Pflege'}`, 0.4);
          const c = parseCards(raw);
          if (c.length < 3) log(`Lernen: Karteikarten-Antwort ohne Format (Anfang: ${raw.replace(/\s+/g, ' ').slice(0, 160)})`);
          return c.length >= 3 ? c : null;
        });
        out = { cards, topic: topic || 'Grundlagen der Pflege', ...(source ? { source } : {}) };
      } else if (kind === 'case' || kind === 'plan') {
        const fall = await twice(async () => {
          const c = parseCase(await ask(kind === 'case' ? CASE_PROMPT : PLAN_CASE_PROMPT, `Thema/Schwerpunkt: ${topic || 'frei wählbar, typisch für Altenpflege oder Krankenhaus'}`, 0.7));
          return c && (kind === 'plan' || c.questions.length >= 2) ? c : null;
        });
        out = { fall, topic: topic || 'Fallbeispiel' };
      } else throw new Error('Unbekannte Lernart.');
      log(`Lernen: ${String(kind)} erstellt in ${Date.now() - t0} ms`);
      return out;
    })
  );

  /** Antworten bewerten (Fallbeispiel oder Pflegeplanung). Namen werden vorher anonymisiert. */
  ipcMain.handle('learn:grade', (_e, kind: unknown, story: unknown, questions: unknown, answers: unknown) =>
    wrap(async () => {
      if (kind !== 'case' && kind !== 'plan') throw new Error('Unbekannte Lernart.');
      const qs = Array.isArray(questions) ? questions.map((q) => str(q, 300)) : [];
      const as = Array.isArray(answers) ? answers.map((a) => anonymize(str(a, 2000)).text) : [];
      const labels = kind === 'plan' ? PLAN_STEPS.map((s) => s.title) : qs;
      const body =
        `FALL: ${str(story, 1500)}\n\n` +
        labels.map((l, i) => `${kind === 'plan' ? `SCHRITT ${i + 1}` : `FRAGE ${i + 1}`} (${l}):\nANTWORT: ${as[i]?.trim() || '(keine Antwort)'}`).join('\n\n');
      const fb = parseFeedback(await askAny(kind === 'plan' ? PLAN_GRADE_PROMPT : CASE_GRADE_PROMPT, body, 0.2));
      if (!fb.items.length && !fb.tip) throw new Error('Die KI hat keine Bewertung geliefert. Versuch es bitte noch einmal.');
      log(`Lernen: ${kind} bewertet (${fb.got} von ${fb.of})`);
      return fb;
    })
  );
}
