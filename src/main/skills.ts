// F1a (0.33.0): Fähigkeiten-Register im Hauptprozess – führt NUR registrierte Fähigkeiten aus,
// prüft Eingaben und Sicherheitsstufe, kann abgebrochen werden (Esc/„Stopp“) und schreibt ein Aktionsprotokoll.
import fs from 'node:fs';
import path from 'node:path';
import {
  checkSpec,
  displayText,
  gate,
  safeInfo,
  safeMessage,
  validateInput,
  type ActionLogEntry,
  type SkillConfirmation,
  type SkillOrigin,
  type SkillSpec,
  type SkillStatus
} from '../shared/skills';

export interface SkillOutcome {
  ok: boolean;
  /** was Jarvis sagt/anzeigt */
  say: string;
  /** unkritische Angaben fürs Protokoll (Programmname, Anzahl Treffer …) */
  info?: Record<string, string | number | boolean>;
}

export interface Skill extends SkillSpec {
  /**
   * Satzmuster ohne KI: Passt der Satz zu dieser Fähigkeit? → Eingaben, sonst null.
   * (Erst ab F1b plant zusätzlich die KI.)
   */
  match?: (satz: string) => Record<string, unknown> | null;
  /** Ausführen. null = „doch nicht zuständig“ (dann wird die nächste Fähigkeit gefragt). */
  run: (input: Record<string, unknown>) => Promise<SkillOutcome | null>;
}

export interface SkillResult {
  status: SkillStatus;
  /** Text für die Oberfläche – Fehler/Ablehnungen sind mit ⚠ markiert */
  text: string;
  skill?: string;
}

/** Aktionsprotokoll: eine Zeile JSON je Aktion, wird nur angehängt (nie gelöscht). Keine Inhalte, keine Schlüssel. */
export class ActionLog {
  constructor(private file: string) {}
  append(e: ActionLogEntry) {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.appendFileSync(this.file, JSON.stringify(e) + '\n', 'utf8');
    } catch {
      /* Protokoll darf nie eine Aktion verhindern */
    }
  }
  recent(n = 100): ActionLogEntry[] {
    try {
      return fs
        .readFileSync(this.file, 'utf8')
        .split(/\r?\n/)
        .filter(Boolean)
        .slice(-n)
        .map((l) => JSON.parse(l) as ActionLogEntry);
    } catch {
      return [];
    }
  }
}

export class SkillRegistry {
  private skills: Skill[] = [];
  /** wird bei Esc/„Stopp“ erhöht → laufende Aktionen gelten als abgebrochen */
  private generation = 0;

  constructor(
    private actionLog: ActionLog,
    private log: (...a: unknown[]) => void = () => undefined,
    private clock: () => number = () => Date.now()
  ) {}

  register(skill: Skill) {
    const err = checkSpec(skill);
    if (err) throw new Error(err);
    if (this.skills.some((s) => s.id === skill.id)) throw new Error(`Fähigkeit „${skill.id}“ gibt es schon.`);
    this.skills.push(skill);
  }

  list(): SkillSpec[] {
    return this.skills.map(({ id, titel, beschreibung, stufe, offline, eingaben, beispiele }) => ({ id, titel, beschreibung, stufe, offline, eingaben, beispiele }));
  }

  get(id: string) {
    return this.skills.find((s) => s.id === id);
  }

  /** Esc / „Stopp“: laufende Aktionen abbrechen (ihr Ergebnis wird verworfen und nicht als Erfolg gemeldet) */
  cancelAll() {
    this.generation++;
    this.log('Aktion: Abbruch angefordert (Esc/Stopp)');
  }

  /**
   * Satzmuster (wie bisher, ohne KI): Fähigkeiten in der Reihenfolge der Registrierung fragen.
   * null = keine Fähigkeit zuständig → dann antwortet die KI.
   */
  async trySentence(satz: string): Promise<SkillResult | null> {
    for (const s of this.skills) {
      if (!s.match) continue;
      const input = s.match(satz);
      if (!input) continue;
      const r = await this.run(s.id, input, 'satzmuster', 'keine');
      if (r.status !== 'nicht_zutreffend') return r;
    }
    return null;
  }

  /** Eine Fähigkeit ausführen – mit Prüfung, Sicherheits-Tor, Abbruch und Protokoll. */
  async run(id: string, rawInput: unknown, origin: SkillOrigin, confirmation: SkillConfirmation): Promise<SkillResult> {
    const t0 = this.clock();
    const skill = this.get(id);
    const write = (status: SkillStatus, say: string, info?: Record<string, unknown>) => {
      // „doch nicht zuständig“ ist keine Aktion → nicht protokollieren
      if (status !== 'nicht_zutreffend') this.actionLog.append({
        zeit: new Date(this.clock()).toISOString(),
        faehigkeit: skill ? id : `unbekannt:${String(id).slice(0, 40)}`,
        stufe: skill?.stufe ?? '-',
        herkunft: origin,
        bestaetigung: confirmation,
        status,
        dauer_ms: Math.max(0, this.clock() - t0),
        info: safeInfo(info),
        meldung: safeMessage(say, status)
      });
      if (status !== 'nicht_zutreffend') this.log(`Aktion: ${skill ? id : 'unbekannt'} → ${status}`);
      return { status, text: displayText(status, say), skill: skill ? id : undefined };
    };
    // 1) Nur registrierte Fähigkeiten
    if (!skill) return write('abgelehnt', 'Das kann ich nicht – dafür habe ich keine Fähigkeit. Ich führe nur bekannte, sichere Aktionen aus.');
    // 2) Eingaben streng prüfen
    const v = validateInput(skill, rawInput);
    if (!v.ok) return write('abgelehnt', `Das habe ich nicht ausgeführt: ${v.error}`);
    // 3) Sicherheits-Tor
    const g = gate(skill.stufe, origin, confirmation);
    if (!g.allowed) return write(g.status, g.reason);
    // 4) Ausführen (abbrechbar)
    const gen = this.generation;
    let out: SkillOutcome | null;
    try {
      out = await skill.run(v.value);
    } catch (e) {
      if (gen !== this.generation) return write('abgebrochen', 'Abgebrochen.');
      return write('fehler', `${skill.titel} hat nicht geklappt: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (out === null) return write('nicht_zutreffend', '');
    if (gen !== this.generation) return write('abgebrochen', 'Abgebrochen – das Ergebnis habe ich verworfen.', out.info);
    return write(out.ok ? 'ausgefuehrt' : 'fehler', out.say, out.info);
  }
}
