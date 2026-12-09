// 0.70: Gesprächs-Gedächtnis – hält eine Zusammenfassung der älteren Nachrichten (Datei im Benutzerordner).
// Erneuert wird im Hintergrund und NUR online (die Antwort wartet nie darauf).
import fs from 'node:fs';
import { cleanSummary, fingerprint, planSummary, SUMMARY_SYSTEM, summaryNote, summaryUserText, type ConvoMsg, type SummaryState } from '../shared/convoSummary';

export interface ConvoMemoryDeps {
  file: string;
  /** Online-KI fragen; null = gerade nicht online (dann wird nichts gesendet) */
  summarize: (system: string, user: string) => Promise<string | null>;
  log: (...a: unknown[]) => void;
}

export class ConvoMemory {
  private state: SummaryState | null = null;
  private busy: Promise<void> | null = null;

  constructor(private deps: ConvoMemoryDeps) {
    try {
      const j = JSON.parse(fs.readFileSync(deps.file, 'utf8'));
      if (j && typeof j.summary === 'string' && typeof j.sig === 'string' && Number.isInteger(j.covered)) this.state = j;
    } catch {
      /* noch keine Zusammenfassung */
    }
  }

  private save(s: SummaryState | null) {
    this.state = s;
    try {
      if (s) fs.writeFileSync(this.deps.file, JSON.stringify(s), 'utf8');
      else fs.rmSync(this.deps.file, { force: true });
    } catch (e) {
      this.deps.log('Gesprächs-Gedächtnis nicht gespeichert:', (e as Error).message);
    }
  }

  /** Hintergrund-Text für diese Anfrage (sofort, aus dem Speicher) – stößt bei Bedarf eine Erneuerung an */
  noteFor(older: ConvoMsg[]): string {
    const plan = planSummary(this.state, older);
    if (plan.kind === 'none') return '';
    if (plan.kind === 'reset') {
      this.save(null);
      // gleich neu anfangen, falls schon genug Ältere da sind
      const again = planSummary(null, older);
      if (again.kind === 'update') this.refresh(again.base, again.add, again.covered, older);
      return '';
    }
    if (plan.kind === 'update') this.refresh(plan.base, plan.add, plan.covered, older);
    return this.state ? summaryNote(this.state.summary) : '';
  }

  /** Für Tests: wartet, bis eine laufende Erneuerung fertig ist */
  idle(): Promise<void> {
    return this.busy ?? Promise.resolve();
  }

  clear() {
    this.save(null);
  }

  private refresh(base: string, add: ConvoMsg[], covered: number, older: ConvoMsg[]) {
    if (this.busy) return;
    const sig = fingerprint(older.slice(0, covered));
    this.busy = (async () => {
      try {
        const raw = await this.deps.summarize(SUMMARY_SYSTEM, summaryUserText(base, add));
        if (raw === null) return; // offline → später
        const summary = cleanSummary(raw);
        if (!summary) return;
        this.save({ covered, sig, summary });
        this.deps.log(`Gesprächs-Gedächtnis: ${covered} ältere Nachrichten zusammengefasst (${summary.length} Zeichen)`);
      } catch (e) {
        this.deps.log('Gesprächs-Gedächtnis: Zusammenfassen fehlgeschlagen:', (e as Error).message);
      } finally {
        this.busy = null;
      }
    })();
  }
}
