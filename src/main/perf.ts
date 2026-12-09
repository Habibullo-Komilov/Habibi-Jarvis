// Leistungsmessung: Startzeit, Zeit bis zum ersten Antwortwort, Gesamtdauer – nur Zahlen, keine Inhalte.
// Ergebnisse stehen im Protokoll und im Systemcheck („Leistung“).

export interface AnswerTiming {
  brain: string;
  firstWordMs: number | null;
  totalMs: number;
  ok: boolean;
  at: number;
}

const median = (xs: number[]) => {
  if (!xs.length) return null;
  const a = [...xs].sort((x, y) => x - y);
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
};

export const secs = (ms: number | null) => (ms === null ? '–' : `${(ms / 1000).toFixed(1).replace('.', ',')} s`);

export class PerfMeter {
  startupMs: number | null = null;
  private answers: AnswerTiming[] = [];
  constructor(private clock = () => Date.now(), private keep = 30) {}

  /** Eine Antwort messen: start() → firstWord() → finish() */
  startAnswer() {
    const t0 = this.clock();
    let first: number | null = null;
    let brain = '?';
    let done = false;
    return {
      route: (b: string) => {
        brain = b;
      },
      firstWord: () => {
        if (first === null) first = this.clock() - t0;
      },
      finish: (ok: boolean): AnswerTiming | null => {
        if (done) return null;
        done = true;
        const t: AnswerTiming = { brain, firstWordMs: first, totalMs: this.clock() - t0, ok, at: this.clock() };
        this.answers.push(t);
        if (this.answers.length > this.keep) this.answers.shift();
        return t;
      }
    };
  }

  list() {
    return [...this.answers];
  }

  /** Mittelwerte (Median) je Gehirn – nur erfolgreiche Antworten */
  byBrain() {
    const out: { brain: string; count: number; firstWordMs: number | null; totalMs: number | null }[] = [];
    for (const brain of [...new Set(this.answers.map((a) => a.brain))]) {
      const ok = this.answers.filter((a) => a.brain === brain && a.ok);
      out.push({
        brain,
        count: ok.length,
        firstWordMs: median(ok.map((a) => a.firstWordMs).filter((x): x is number => x !== null)),
        totalMs: median(ok.map((a) => a.totalMs))
      });
    }
    return out;
  }
}
