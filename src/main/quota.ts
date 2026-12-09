// Tageskontingente merken (z. B. Gemini: 20 Anfragen/Tag beim Hauptmodell).
// Ist ein Modell für heute aufgebraucht, wird es bis zum Zurücksetzen übersprungen – keine verschwendeten Sekunden pro Frage.
// Google setzt das kostenlose Kontingent um Mitternacht US-Pazifikzeit zurück (in Deutschland ca. 9:00 Uhr).

/** Ist die Fehlermeldung ein aufgebrauchtes TAGES-Kontingent (nicht nur kurz überlastet)? */
export function isDailyQuotaError(text: string) {
  return /per ?day|perday|requests? per day|daily (limit|quota)|RESOURCE_EXHAUSTED.*day/i.test(text);
}

/** Nächste Mitternacht in US-Pazifikzeit (Sommer-/Winterzeit-fest) als Zeitpunkt */
export function nextPacificMidnight(now = Date.now()): number {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  });
  const parts = Object.fromEntries(fmt.formatToParts(new Date(now)).map((p) => [p.type, p.value]));
  const msIntoDay = ((+parts.hour * 60 + +parts.minute) * 60 + +parts.second) * 1000 + (now % 1000);
  return now - msIntoDay + 24 * 3600_000;
}

export class QuotaMemory {
  private until = new Map<string, number>();
  constructor(private clock = () => Date.now()) {}

  /** Modell als „für heute aufgebraucht“ merken */
  markExhausted(model: string) {
    this.until.set(model, nextPacificMidnight(this.clock()));
  }

  isExhausted(model: string) {
    const t = this.until.get(model);
    if (t === undefined) return false;
    if (this.clock() >= t) {
      this.until.delete(model);
      return false;
    }
    return true;
  }

  /** „Automatisch reparieren“: alle Sperren aufheben, damit jedes Modell wieder versucht wird */
  clear() {
    this.until.clear();
  }

  /** Für den Systemcheck: welche Modelle bis wann gesperrt sind */
  list(): { model: string; until: number }[] {
    return [...this.until.entries()].filter(([m]) => this.isExhausted(m)).map(([model, until]) => ({ model, until }));
  }
}
