/**
 * Pflege-Agenten-Karte (Phase 7, v1.2.0) für Habibi Jarvis.
 * Ideen-Karten, wie KI-Agenten einen Pflegedienst im Alltag entlasten
 * könnten – als Planungs- und Lernmodul mit Beispielen. Wichtig: Hier
 * gibt es KEINE echten Patientendaten und keine echte Anbindung. Die
 * Karten zeigen nur Abläufe und Nutzen, damit Alex lernen und planen
 * kann. In Deutschland gelten strenge Datenschutzregeln (DSGVO) und die
 * Schweigepflicht – ein Mensch prüft und entscheidet immer selbst.
 */

export interface CareAgentCard {
  id: string;
  icon: string;
  title: string;
  /** Was der Agent in einem Satz tut. */
  task: string;
  /** 3–4 kurze Schritte in einfachen Worten. */
  workflow: string[];
  /** Worin der Nutzen für das Team liegt. */
  benefit: string;
  /** Datenschutz-Hinweis – steht auf jeder Karte. */
  caution: string;
}

/** Datenschutz-Hinweis, der auf jeder Karte steht. */
const CARE_CAUTION =
  'Nur Planung – keine echten Patientendaten verwenden. In Deutschland gelten strenge Datenschutzregeln (DSGVO) und die Schweigepflicht. Ein Mensch prüft und entscheidet immer selbst.';

/** Ehrlicher Gesamt-Hinweis für das Panel (steht über allen Karten). */
export const CARE_PRIVACY_NOTE: string =
  'Wichtiger Hinweis: Diese Karten sind nur Ideen zur Planung und zum Lernen – sie arbeiten mit Beispielen, nicht mit echten Patientendaten. ' +
  'In Deutschland gelten strenge Datenschutzregeln (DSGVO) und die Schweigepflicht. Echte Daten von Patienten gehören niemals in Jarvis oder in ein KI-Tool ohne ausdrückliche Erlaubnis und sichere, geprüfte Systeme. ' +
  'Jarvis bereitet nur vor – ein Mensch prüft und entscheidet immer selbst.';

/** Die 6 Pflege-Agenten-Karten für einen Pflegedienst. */
export const CARE_AGENT_CARDS: CareAgentCard[] = [
  {
    id: 'telefon-termine',
    icon: '📞',
    title: 'Telefon & Termine',
    task: 'Hilft, Anrufe und Termine zu ordnen, damit nichts verloren geht.',
    workflow: [
      'Anruf kommt rein – der Agent notiert kurz: Wer ruft an, worum geht es?',
      'Der Agent schlägt einen passenden Termin vor.',
      'Ein Mensch bestätigt den Termin.',
      'Der Termin landet in der Übersicht für das Team.',
    ],
    benefit: 'Weniger Zettelchaos, kein Anruf geht unter.',
    caution: CARE_CAUTION,
  },
  {
    id: 'erinnerungen',
    icon: '🔁',
    title: 'Erinnerungen',
    task: 'Erinnert das Team an wiederkehrende Aufgaben, zum Beispiel Rezept- oder Kontroll-Erinnerungen allgemein.',
    workflow: [
      'Das Team trägt ein: Was soll wann erinnert werden?',
      'Der Agent meldet sich rechtzeitig vorher.',
      'Ein Mensch erledigt die Aufgabe und hakt sie ab.',
    ],
    benefit: 'Nichts wird vergessen – auch an stressigen Tagen.',
    caution: CARE_CAUTION,
  },
  {
    id: 'ausfall-luecken',
    icon: '🧩',
    title: 'Ausfall-Lücken füllen',
    task: 'Hilft dem Team, wenn sich jemand krankmeldet: Wer kann einspringen?',
    workflow: [
      'Eine Krankmeldung kommt rein – eine Lücke entsteht im Plan.',
      'Der Agent zeigt, wer im Team grundsätzlich frei hat (ohne Patientendaten).',
      'Die Leitung fragt die Person und entscheidet selbst.',
      'Der Plan wird angepasst und alle sehen die Änderung.',
    ],
    benefit: 'Schneller Ersatz statt langem Herumtelefonieren.',
    caution: CARE_CAUTION,
  },
  {
    id: 'dokumentation',
    icon: '📝',
    title: 'Dokumentations-Hilfe',
    task: 'Macht aus kurzen Stichpunkten einen sauberen Text-Entwurf.',
    workflow: [
      'Die Pflegekraft spricht oder tippt kurze Stichpunkte.',
      'Der Agent formuliert daraus einen Entwurf.',
      'Ein Mensch liest den Entwurf, korrigiert und gibt ihn frei.',
    ],
    benefit: 'Weniger Schreibzeit, mehr Zeit für die Menschen.',
    caution: CARE_CAUTION,
  },
  {
    id: 'bewertungen',
    icon: '⭐',
    title: 'Bewertungen & Rückmeldungen',
    task: 'Sammelt Rückmeldungen und zeigt, was gut läuft und was besser werden kann.',
    workflow: [
      'Rückmeldungen kommen rein (zum Beispiel Lob oder Kritik).',
      'Der Agent sortiert sie nach Themen.',
      'Das Team sieht eine kurze Übersicht und entscheidet, was es ändert.',
    ],
    benefit: 'Das Team lernt aus Rückmeldungen und wird Schritt für Schritt besser.',
    caution: CARE_CAUTION,
  },
  {
    id: 'dienstplan',
    icon: '🗓️',
    title: 'Dienstplan-Überblick',
    task: 'Zeigt den Dienstplan übersichtlich: Wer arbeitet wann?',
    workflow: [
      'Der Agent sammelt die Dienste der Woche.',
      'Er zeigt Lücken und Überschneidungen auf einen Blick.',
      'Die Leitung prüft den Plan und gibt ihn frei.',
    ],
    benefit: 'Alle sehen schnell, wie die Woche aussieht – ohne langes Suchen.',
    caution: CARE_CAUTION,
  },
];

/** Sucht eine Karte über ihre ID (undefined, wenn es sie nicht gibt). */
export function careCardById(id: string): CareAgentCard | undefined {
  return CARE_AGENT_CARDS.find((card) => card.id === id);
}
