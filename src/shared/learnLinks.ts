// 0.79 (Lernmodus D): Lernseiten nur von offiziellen, seriösen Stellen – jede Adresse am 05.12.2026 einzeln abgerufen
// (Status 200, passender Seitentitel). Jarvis öffnet NUR genau diese Adressen (siehe isAllowedOpenUrl). Reine Logik (testbar).

export interface LearnLink {
  /** Themen-Stichwörter (klein geschrieben), bei denen der Link erscheint */
  keys: string[];
  title: string;
  source: string;
  url: string;
  /** Hat die Seite Videos/Animationen? (nur wenn beim Prüfen gesehen) */
  video?: boolean;
}

export const LINKS_CHECKED = '05.12.2026';

const BMG = 'gesund.bund.de (Bundesgesundheitsministerium)';
const IQWIG = 'gesundheitsinformation.de (IQWiG)';

export const LEARN_LINKS: LearnLink[] = [
  { keys: ['asthma', 'asthma bronchiale'], title: 'Asthma', source: BMG, url: 'https://gesund.bund.de/asthma' },
  { keys: ['asthma', 'asthma bronchiale'], title: 'Asthma', source: IQWIG, url: 'https://www.gesundheitsinformation.de/asthma.html' },
  { keys: ['copd'], title: 'COPD', source: BMG, url: 'https://gesund.bund.de/chronisch-obstruktive-lungenerkrankung-copd' },
  { keys: ['bluthochdruck', 'hypertonie', 'arterielle hypertonie'], title: 'Bluthochdruck', source: BMG, url: 'https://gesund.bund.de/bluthochdruck' },
  { keys: ['bluthochdruck', 'hypertonie', 'arterielle hypertonie'], title: 'Bluthochdruck (Hypertonie)', source: IQWIG, url: 'https://www.gesundheitsinformation.de/bluthochdruck-hypertonie.html' },
  { keys: ['diabetes', 'diabetes mellitus'], title: 'Diabetes Typ 2', source: BMG, url: 'https://gesund.bund.de/diabetes-typ-2' },
  { keys: ['diabetes', 'diabetes mellitus'], title: 'Diabetes Typ 2', source: IQWIG, url: 'https://www.gesundheitsinformation.de/diabetes-typ-2.html' },
  { keys: ['herzinsuffizienz', 'herzschwäche'], title: 'Herzschwäche', source: BMG, url: 'https://gesund.bund.de/herzschwaeche' },
  { keys: ['herzinsuffizienz', 'herzschwäche'], title: 'Herzschwäche', source: IQWIG, url: 'https://www.gesundheitsinformation.de/herzschwaeche.html' },
  { keys: ['schlaganfall'], title: 'Schlaganfall', source: BMG, url: 'https://gesund.bund.de/schlaganfall' },
  { keys: ['schlaganfall'], title: 'Schlaganfall', source: IQWIG, url: 'https://www.gesundheitsinformation.de/schlaganfall.html' },
  { keys: ['demenz', 'alzheimer'], title: 'Alzheimer-Demenz', source: BMG, url: 'https://gesund.bund.de/alzheimer-demenz' },
  { keys: ['demenz', 'alzheimer'], title: 'Alzheimer-Demenz', source: IQWIG, url: 'https://www.gesundheitsinformation.de/alzheimer-demenz.html' },
  { keys: ['dekubitus', 'dekubitusprophylaxe', 'wundversorgung'], title: 'Druckgeschwür (Dekubitus)', source: BMG, url: 'https://gesund.bund.de/druckgeschwuer-dekubitus' },
  { keys: ['herzinfarkt'], title: 'Herzinfarkt', source: BMG, url: 'https://gesund.bund.de/herzinfarkt' },
  { keys: ['erste hilfe', 'wiederbelebung', 'notfall'], title: 'Wiederbelebung: Prüfen – Rufen – Drücken', source: 'einlebenretten.de (Fachgesellschaften der Anästhesie, BDA/DGAI)', url: 'https://www.einlebenretten.de/' },
  { keys: ['erste hilfe', 'notfall'], title: 'Erste Hilfe – Tipps und Maßnahmen', source: 'Deutsches Rotes Kreuz', url: 'https://www.drk.de/hilfe-in-deutschland/erste-hilfe/' },
  { keys: ['erste hilfe', 'notfall'], title: 'Stabile Seitenlage – Anleitung', source: 'Deutsches Rotes Kreuz', url: 'https://www.drk.de/hilfe-in-deutschland/erste-hilfe/stabile-seitenlage/' },
  { keys: ['hygiene', 'händedesinfektion'], title: 'Aktion Saubere Hände', source: 'Aktion Saubere Hände (bundesweite Kampagne)', url: 'https://www.aktion-sauberehaende.de/' }
];

/** Links passend zum Lernthema (z. B. „Asthma bronchiale“ → beide Asthma-Seiten) */
export function linksFor(topic: string): LearnLink[] {
  const t = topic.trim().toLowerCase();
  if (!t) return [];
  return LEARN_LINKS.filter((l) => l.keys.some((k) => t === k || t.includes(k) || (k.includes(t) && t.length >= 4)));
}

const ALLOWED = new Set(LEARN_LINKS.map((l) => l.url));
/** Nur genau diese geprüften Adressen dürfen geöffnet werden */
export const isLearnLinkUrl = (url: string) => ALLOWED.has(url);
