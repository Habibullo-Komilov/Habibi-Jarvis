// 0.89.1: Lernen und Bücher auch auf dem Handy (Handy-Seite über Tailscale). Das Handy sieht nur Text – deshalb läuft das Quiz dort
// als Chat (Frage → A–D → Rückmeldung → nächste Frage) und Buch-Antworten kommen ganz, mit nummerierten Fundstellen. Reine Logik (testbar).
import type { FlashCard, QuizItem } from './learn';
import type { BookAnswer } from './types';

const L = ['A', 'B', 'C', 'D'];

export interface PhoneQuiz {
  items: QuizItem[];
  idx: number;
  score: number;
  topic: string;
  exam: boolean;
  source?: string;
}

export function phoneQuestion(q: PhoneQuiz): string {
  const item = q.items[q.idx];
  return (
    `Frage ${q.idx + 1}/${q.items.length}${q.exam ? ' (Probeprüfung)' : ''} – ${item.topic || q.topic}\n${item.q}\n` +
    item.options.map((o, i) => `${L[i]}) ${o}`).join('\n') +
    '\n\nAntworte mit A, B, C oder D („Stopp“ beendet das Quiz).'
  );
}

/** Antwort auswerten → Text fürs Handy + neuer Stand (null = Quiz zu Ende) */
export function phoneAnswer(q: PhoneQuiz, chosen: number, hint: string): { text: string; next: PhoneQuiz | null } {
  const item = q.items[q.idx];
  const right = chosen === item.correct;
  const score = q.score + (right ? 1 : 0);
  const head = right ? '✅ Richtig!' : `❌ Leider nicht. Richtig ist ${L[item.correct]}) ${item.options[item.correct].replace(/[.!?]+$/, '')}.`;
  const why = item.why ? `\n${item.why}` : '';
  const next: PhoneQuiz = { ...q, idx: q.idx + 1, score };
  if (next.idx >= q.items.length) return { text: `${head}${why}\n\n${phoneQuizEnd(next, hint)}`, next: null };
  return { text: `${head}${why}\n\n${phoneQuestion(next)}`, next };
}

export function phoneQuizEnd(q: PhoneQuiz, hint: string): string {
  const of = q.idx;
  const pct = of ? Math.round((q.score / of) * 100) : 0;
  const praise = !of ? '' : pct >= 80 ? ' Sehr gut!' : pct >= 50 ? ' Gut – die falschen Fragen lohnt es sich zu wiederholen.' : ' Das Thema lohnt sich noch einmal.';
  return `Fertig: ${q.score} von ${of} richtig.${praise}${q.source ? `\n${q.source}` : ''}\n${hint}`;
}

export const isQuizStop = (text: string) =>
  /^(?:(?:hey\s+)?jarvis[,.!]?\s*)?(?:stopp?|abbrechen|beenden|quiz (?:beenden|stoppen|abbrechen)|aufhören|ende|genug)[.!]?$/i.test(text.trim());

export function phoneCards(cards: FlashCard[], topic: string, source?: string, hint = ''): string {
  return `Karteikarten – ${topic}\n\n` + cards.map((c, i) => `${i + 1}. ${c.front}\n   → ${c.back}`).join('\n\n') + (source ? `\n\n${source}` : '') + (hint ? `\n${hint}` : '');
}

// ---------- 0.89.2: ehrlich und lesbar auf dem Handy ----------
/** Zusatz für die KI, wenn die Nachricht vom Handy kommt (06.12.: Online-KI behauptete „Foto aufgenommen und gespeichert“ – war erfunden) */
export const PHONE_NOTE =
  'Diese Nachricht kommt vom HANDY des Benutzers (Handy-Seite über Tailscale) – er ist NICHT am Laptop. ' +
  'Von hier aus kannst du KEINE Fotos machen, keine Kamera, keinen Bildschirm und keine Programme oder Dateien am Laptop öffnen. ' +
  'Behaupte nie, etwas aufgenommen, gespeichert, geöffnet, gesendet oder gelöscht zu haben. Bittet er um so etwas, sag in einem Satz ehrlich, dass das vom Handy aus nicht geht. ' +
  'Schreib reinen Text ohne Markdown (keine Sternchen, keine Rauten).';

/** Markdown entfernen – die Handy-Seite zeigt nur reinen Text */
export function phonePlain(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/(^|\s)\*(\S[^*\n]*?)\*(?=\s|[.,!?]|$)/g, '$1$2')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/`([^`\n]+)`/g, '$1')
    .replace(/^\s*[-*]\s+/gm, '• ');
}

/**
 * Ehrlichkeits-Wächter: Die Chat-KI selbst kann nie ein Foto/eine Aufnahme machen (das tun nur echte Befehle, nie die KI-Antwort).
 * Behauptet sie es trotzdem („Foto aufgenommen und gespeichert“), wird ein ehrlicher Hinweis angehängt. Doppelte Hinweise werden vermieden.
 */
export function photoClaimGuard(text: string, phone = false): string {
  if (text.includes('Hinweis von Jarvis:')) return text;
  if (/\b(?:Foto|Bild|Bildschirmfoto|Screenshot|Aufnahme|Video)\w*\b[^.!?\n]{0,60}\b(?:aufgenommen|gemacht|gespeichert|geschossen)\b|\b(?:habe|hab)\b[^.!?\n]{0,40}\b(?:Foto|Bild|Screenshot)\w*\b[^.!?\n]{0,30}\b(?:aufgenommen|gemacht|gespeichert)\b/i.test(text))
    return `${text}\n\n⚠️ Hinweis von Jarvis: ${phone ? 'Vom Handy aus kann ich keine Fotos oder Aufnahmen machen' : 'Im Gespräch kann ich keine Fotos oder Aufnahmen machen'} – es wurde nichts aufgenommen oder gespeichert.`;
  return text;
}
export const phoneHonesty = (text: string) => photoClaimGuard(text, true);

/** Buch-Antwort fürs Handy: ganze Antwort + nummerierte Fundstellen */
export function phoneBookAnswer(a: BookAnswer): string {
  const src = a.sources.length ? `\n\nFundstellen:\n${a.sources.map((s) => `[${s.n}] „${s.title}“, Seite ${s.page}`).join('\n')}` : '';
  if (!a.found) return `Dazu steht in deinen Büchern nichts Passendes.${src ? `${src.replace('Fundstellen:', 'Am nächsten dran:')}` : ''}`;
  if (!a.answer) return `${a.spoken}${src}`;
  return `${a.answer}${src}${a.where === 'offline' ? '\n(offline beantwortet)' : ''}`;
}
