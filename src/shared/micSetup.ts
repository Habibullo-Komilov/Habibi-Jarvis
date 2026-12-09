// 0.37: Assistent „Mikrofon einrichten“ – reine Logik (Sätze, Vergleich, beste Einstellung wählen).
export const MIC_SENTENCES = [
  'Jarvis, öffne Word.',
  'Erstelle eine Präsentation über Dekubitus.',
  'Wie wird das Wetter morgen in Beispielstadt?',
  'Setz Milch und Brot auf die Einkaufsliste.',
  'Sprich bitte etwas langsamer.',
  'Erinnere mich morgen um neun Uhr an den Arzttermin.',
  'Fahr den Computer herunter.',
  'Mein Name ist Alex.'
];

export interface MicConfig {
  /** '' = Windows-Standard */
  deviceId: string;
  label: string;
  noiseSuppression: boolean;
  voiceIsolation: boolean;
}

const NUM: Record<string, string> = { eins: '1', zwei: '2', drei: '3', vier: '4', fünf: '5', sechs: '6', sieben: '7', acht: '8', neun: '9', zehn: '10' };
export function normForCompare(s: string): string {
  return s
    .toLowerCase()
    .replace(/\b(eins|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn)\b/g, (w) => NUM[w])
    .replace(/(\d{1,2})[.:]00/g, '$1')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

/** Ähnlichkeit 0…1 (buchstabenweise, ohne Satzzeichen/Groß-Klein) */
export function similarity(a: string, b: string): number {
  const A = [...normForCompare(a)];
  const B = [...normForCompare(b)];
  if (!A.length && !B.length) return 1;
  const prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= B.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (A[i - 1] === B[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return 1 - prev[B.length] / Math.max(A.length, B.length);
}

/** Ähnlichkeit, auch wenn Hintergrund-Sätze mit erkannt wurden: bester einzelner Satz oder das Ganze */
export function bestSimilarity(expected: string, heard: string): number {
  const parts = heard.split(/(?<=[.!?…])\s+/).filter(Boolean);
  return Math.max(similarity(expected, heard), ...parts.map((p) => similarity(expected, p)), 0);
}

/** „verstanden“ = fast gleich (Kleinigkeiten wie ein Buchstabe sind egal) */
export const UNDERSTOOD = 0.8;

export interface MicTrial {
  config: number;
  expected: string;
  heard: string;
  score: number;
  peak: number;
}

/** Beste Einstellung: meiste verstandene Sätze, bei Gleichstand höhere mittlere Ähnlichkeit */
export function pickBest(trials: MicTrial[], configs: number): { best: number; perConfig: { ok: number; n: number; avg: number }[] } {
  const perConfig = Array.from({ length: configs }, (_, c) => {
    const t = trials.filter((x) => x.config === c);
    return { ok: t.filter((x) => x.score >= UNDERSTOOD).length, n: t.length, avg: t.length ? t.reduce((s, x) => s + x.score, 0) / t.length : 0 };
  });
  let best = 0;
  perConfig.forEach((p, i) => {
    const b = perConfig[best];
    const rate = (x: { ok: number; n: number }) => (x.n ? x.ok / x.n : -1);
    if (rate(p) > rate(b) || (rate(p) === rate(b) && p.avg > b.avg)) best = i;
  });
  return { best, perConfig };
}

/** „Jarvis, richte das Mikrofon ein“ */
export function isMicSetupCommand(text: string): boolean {
  return /^(?:hey\s+)?(?:jarvis[,.!]?\s*)?(?:richte?\s+(?:das|mein)\s+mikro(?:fon)?\s+ein|mikro(?:fon)?\s+einrichten|mikro(?:fon)?\s+(?:testen|prüfen|kalibrieren))[.!]?$/i.test(text.trim());
}
