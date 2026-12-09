// 0.84: Prüfungs-Lernplan – study-plan.json im Benutzerordner (nur auf diesem Laptop) + tägliche Erinnerung über die normalen Erinnerungen.
import fs from 'node:fs';
import path from 'node:path';
import { ipcMain } from 'electron';
import type { MainCtx } from './context';
import { cleanStats, PFK_TOPICS, weakTopics } from '../../shared/learn';
import { cleanStudyPlan, makeStudyPlan, markStudyDone, replanStudy, ymd, type StudyPlan } from '../../shared/studyPlan';
import { normTopic } from '../../shared/learn';

export const STUDY_REMINDER_TEXT = 'Lernzeit! Sag „Was lerne ich heute?“ – ich zeige dir das Thema von heute und starte das Quiz.';

interface StudyDeps {
  dir: () => string;
  /** tägliche Erinnerung anlegen → id */
  addDaily: (text: string, due: number) => string;
  removeReminder: (id: string) => void;
}

/** nächster Zeitpunkt HH:MM (heute, falls noch nicht vorbei, sonst morgen) */
export function nextAt(time: string, now = new Date()): number {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m, 0, 0);
  if (d.getTime() <= now.getTime() + 60_000) d.setDate(d.getDate() + 1);
  return d.getTime();
}

export function registerStudyIpc(ctx: MainCtx, deps: StudyDeps) {
  const { wrap, log } = ctx;
  const file = () => path.join(deps.dir(), 'study-plan.json');
  const load = (): StudyPlan | null => {
    try {
      return fs.existsSync(file()) ? cleanStudyPlan(JSON.parse(fs.readFileSync(file(), 'utf8'))) : null;
    } catch {
      return null;
    }
  };
  const save = (p: StudyPlan) => {
    fs.mkdirSync(deps.dir(), { recursive: true });
    const tmp = `${file()}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(p), 'utf8');
    fs.renameSync(tmp, file());
  };
  const dropReminder = (p: StudyPlan): StudyPlan => {
    if (p.reminderId) {
      try {
        deps.removeReminder(p.reminderId);
      } catch {
        /* schon weg */
      }
    }
    const { reminderId: _r, ...rest } = p;
    return rest;
  };
  const learnTopics = (): string[] => {
    try {
      const f = path.join(deps.dir(), 'learn.json');
      const s = cleanStats(fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {});
      return weakTopics(s).map((w) => w.topic);
    } catch {
      return [];
    }
  };

  /** Plan laden; verpasste Tage neu verteilen; nach der Prüfung die Erinnerung beenden */
  ipcMain.handle('study:get', () =>
    wrap(() => {
      let p = load();
      if (!p) return { plan: null, moved: 0 };
      const today = ymd(new Date());
      if (p.exam < today && p.reminderId) {
        p = dropReminder(p);
        save(p);
        log('Lernplan: Prüfung vorbei – tägliche Erinnerung beendet');
        return { plan: p, moved: 0 };
      }
      const r = replanStudy(p, today);
      if (r.moved) {
        save(r.plan);
        log(`Lernplan: ${r.moved} verpasste Tage neu verteilt`);
      }
      return { plan: r.plan, moved: r.moved };
    })
  );

  /** neuen Plan anlegen (ersetzt den alten samt Erinnerung) */
  ipcMain.handle('study:create', (_e, raw: unknown, remindRaw: unknown) =>
    wrap(() => {
      const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
      const today = ymd(new Date());
      const exam = typeof r.exam === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.exam) ? r.exam : '';
      if (!exam || exam <= today) throw new Error('Das Prüfungsdatum muss nach heute liegen.');
      if (exam > ymd(new Date(Date.now() + 366 * 86400000))) throw new Error('Bitte ein Datum innerhalb des nächsten Jahres.');
      let topics = Array.isArray(r.topics) ? [...new Set(r.topics.filter((x): x is string => typeof x === 'string').map((x) => normTopic(x)).filter((x) => x.length >= 2))].slice(0, 20) : [];
      // keine Themen genannt → schwache Themen aus dem Lernstand zuerst, dann typische Ausbildungsthemen
      if (!topics.length) topics = [...new Set([...learnTopics(), ...PFK_TOPICS])].slice(0, 10);
      const time = typeof r.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.time) ? r.time : '18:00';
      const title = typeof r.title === 'string' && r.title.trim() ? r.title.replace(/[\u0000-\u001F]/g, '').trim().slice(0, 40) : 'Prüfung';
      const old = load();
      if (old) dropReminder(old);
      let plan = makeStudyPlan({ title, exam, topics, time }, today, remindRaw !== false);
      if (plan.remind) plan = { ...plan, reminderId: deps.addDaily(STUDY_REMINDER_TEXT, nextAt(time)) };
      save(plan);
      log(`Lernplan angelegt: ${plan.days.length} Tage, ${topics.length} Themen${plan.remind ? `, Erinnerung ${time}` : ''}`);
      return plan;
    })
  );

  ipcMain.handle('study:done', (_e, dayRaw: unknown) =>
    wrap(() => {
      const p = load();
      if (!p) throw new Error('Es gibt noch keinen Lernplan.');
      const day = typeof dayRaw === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dayRaw) ? dayRaw : ymd(new Date());
      if (!p.days.some((d) => d.date === day)) throw new Error('Für diesen Tag steht nichts im Lernplan.');
      const next = markStudyDone(p, day);
      save(next);
      log('Lernplan: Tag erledigt');
      return next;
    })
  );

  ipcMain.handle('study:remind', (_e, on: unknown) =>
    wrap(() => {
      let p = load();
      if (!p) throw new Error('Es gibt noch keinen Lernplan.');
      p = dropReminder(p);
      p = { ...p, remind: on === true };
      if (p.remind && p.exam > ymd(new Date())) p = { ...p, reminderId: deps.addDaily(STUDY_REMINDER_TEXT, nextAt(p.time)) };
      save(p);
      return p;
    })
  );

  /** Löschen nur nach zwei Klicks in der Oberfläche (Jarvis' eigene Datei + Erinnerung) */
  ipcMain.handle('study:delete', () =>
    wrap(() => {
      const p = load();
      if (p) dropReminder(p);
      if (fs.existsSync(file())) fs.unlinkSync(file());
      log('Lernplan gelöscht');
      return true;
    })
  );
}
