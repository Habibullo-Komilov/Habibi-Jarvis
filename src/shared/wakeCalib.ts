// 0.85 (FAHRPLAN q3, statt „auf die eigene Stimme anlernen“): „Hey Jarvis“ einmessen.
// Messung 06.12. mit 6 Piper-Stimmen: Die Merkmale des Aktivierungswort-Modells unterscheiden Sprecher NICHT zuverlässig
// (fremde Stimmen teils ähnlicher als dieselbe) → kein Stimm-Fingerabdruck. Stattdessen: Raumgeräusch + 3× „Hey Jarvis“ messen
// und die Empfindlichkeit so setzen, dass deine Stimme sicher auslöst und der Raum nicht. Reine Logik (testbar).

export interface CalibResult {
  ok: boolean;
  /** Schwelle 0,25 … 0,75 (wie wakeThreshold) */
  threshold: number;
  /** Einstellung wakeSensitivity 0 … 1 */
  sensitivity: number;
  text: string;
  warn?: string;
}

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)} %`);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** Schwelle → Einstellung (Umkehrung von wakeThreshold: 0,75 − 0,5 · Empfindlichkeit) */
export const sensitivityFor = (threshold: number) => Math.round(clamp((0.75 - threshold) / 0.5, 0, 1) * 100) / 100;

export function computeCalibration(noise: number | null, own: (number | null)[]): CalibResult {
  const heard = own.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  const room = typeof noise === 'number' && Number.isFinite(noise) ? noise : 0;
  if (heard.length < 2 || Math.min(...heard) < 0.15) {
    return {
      ok: false,
      threshold: 0.5,
      sensitivity: 0.5,
      text: `Ich habe dein „Hey Jarvis“ kaum erkannt (${own.map(pct).join(', ')}). Sprich es englisch aus – „Hey DSCHAA-wis“ – etwas lauter oder näher am Laptop, und versuch es noch einmal.`
    };
  }
  const ownMin = Math.min(...heard);
  const lower = Math.max(0.25, room + 0.15);
  const upper = Math.min(0.75, ownMin - 0.05);
  let threshold: number;
  let warn: string | undefined;
  if (lower <= upper) threshold = clamp(ownMin * 0.6, lower, upper);
  else {
    // Raum fast so „laut“ wie deine Stimme → in die Mitte, mit Hinweis
    threshold = (room + ownMin) / 2;
    warn = 'Im Raum klang etwas fast wie „Hey Jarvis“ (Fernseher oder Musik?). Jarvis kann deshalb manchmal von selbst aufwachen.';
  }
  threshold = Math.round(clamp(threshold, 0.25, 0.75) * 100) / 100;
  const sensitivity = sensitivityFor(threshold);
  return {
    ok: true,
    threshold,
    sensitivity,
    text: `Deine Stimme: ${heard.map(pct).join(', ')} · Raum: ${pct(room)}. Empfohlen: Empfindlichkeit ${Math.round(sensitivity * 100)} %.`,
    ...(warn ? { warn } : {})
  };
}

/** „Hey Jarvis einmessen“ · „Aktivierungswort kalibrieren“ · „einmessen“ */
export function isWakeCalibCommand(text: string): boolean {
  const t = text
    .replace(/^(?:(?:hey|hallo|ok)\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[?!.]+$/, '')
    .replace(/\s+/g, ' ')
    .trim();
  return /^(?:(?:hey jarvis|aktivierungswort|weckwort|wake-?word)\s+)?(?:einmessen|kalibrieren|neu einmessen)$|^(?:stell|mess)e? (?:hey jarvis|das aktivierungswort) (?:auf meine stimme )?(?:ein|neu ein)$/i.test(t);
}
