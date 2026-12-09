// 0.77: Lernmodus mit Quelle – Quiz und Karteikarten auf Grundlage der Offline-Medizin-Wikipedia (Kiwix).
// Dosierungen werden aus der Grundlage entfernt; jede Lerneinheit trägt den festen Hinweis LEARN_HINT. Reine Logik (testbar).
import { hasDosing } from './learn';
import type { WikiHit } from './offlineWiki';

export const LEARN_HINT = 'Lernwissen. Im Dienst gilt die ärztliche Anordnung und euer Standard.';

/** Neue Lernthemen aus dem Auftrag (Abschnitt 3) */
export const MED_TOPICS = ['Applikationsarten', 'Nebenwirkungen', 'Asthma bronchiale', 'COPD', 'Arterielle Hypertonie'];

/** Thema → passende Lexikon-Artikel (fehlende werden einfach übersprungen) */
const TOPIC_ARTICLES: Record<string, string[]> = {
  applikationsarten: ['Sublingual', 'Subkutane Injektion', 'Intramuskuläre Injektion', 'Intravenös', 'Zäpfchen', 'Inhalator', 'Transdermales Pflaster'],
  applikationsart: ['Sublingual', 'Subkutane Injektion', 'Intramuskuläre Injektion', 'Intravenös', 'Zäpfchen', 'Inhalator', 'Transdermales Pflaster'],
  nebenwirkungen: ['Nebenwirkung'],
  asthma: ['Asthma bronchiale'],
  copd: ['Chronisch obstruktive Lungenerkrankung'],
  bluthochdruck: ['Arterielle Hypertonie'],
  hypertonie: ['Arterielle Hypertonie']
};

export function articlesFor(topic: string): string[] {
  const k = topic.trim().toLowerCase();
  return TOPIC_ARTICLES[k] ?? (k ? [topic.trim()] : []);
}

const SKIP = /^(geschichte|etymologie|forschung|literatur|weblinks|einzelnachweise|siehe auch|handelsnamen|rechtliches|kosten|wirtschaftliche bedeutung|gesellschaft und kultur|herstellung|chemie|synthese|pharmakokinetik|stereochemie|dosierung)/i;

/**
 * Lerngrundlage aus Lexikon-Treffern: pro Artikel die ersten passenden Abschnitte, ohne Zeilen mit Dosierungen,
 * gleichmäßig auf `max` Zeichen verteilt.
 */
export function groundingText(hits: Pick<WikiHit, 'title' | 'sections'>[], max = 4000): string {
  if (!hits.length) return '';
  const per = Math.floor(max / hits.length);
  return hits
    .map((h) => {
      const body = h.sections
        .filter((s) => !SKIP.test(s.heading))
        .map((s) => (s.heading ? `${s.heading}: ` : '') + s.text.split('\n').filter((l) => !hasDosing(l)).join(' '))
        .join('\n')
        .slice(0, per);
      return `### ${h.title}\n${body}`;
    })
    .join('\n\n');
}

/** Zusatz zum KI-Auftrag: nur diese Grundlage verwenden */
export function groundedUserText(topic: string, text: string, from = 'dem Lexikon'): string {
  return (
    `Thema: ${topic}\n\nGrundlage (aus ${from} – nur dieses Wissen verwenden, nichts dazuerfinden, keine Dosierungen nennen):\n${text}` +
    // kleine Modelle folgen der letzten Anweisung am besten → Format am Ende wiederholen
    '\n\nWICHTIG: Halte dich genau an das verlangte Antwortformat (z. B. „VORNE: …“ und „HINTEN: …“ bzw. „FRAGE:“, „A:“ … „RICHTIG:“).'
  );
}

/** „Quelle: Wikipedia Medizin (Okt. 2026) – Asthma bronchiale“ */
export function sourceLine(source: string, titles: string[]): string {
  const t = [...new Set(titles)];
  return `Quelle: ${source} – ${t.slice(0, 6).join(', ')}${t.length > 6 ? ' …' : ''}`;
}
