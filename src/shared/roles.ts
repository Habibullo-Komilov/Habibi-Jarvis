// 0.61: Rollen (Idee aus prompts.chat, eigene deutsche Texte) – „Sei mein Bewerbungs-Coach“ … „Rolle beenden“.
// Die Rolle bleibt an, bis der Inhaber sie beendet; sie kommt als Zusatz-Anweisung zur KI. Reine Logik (testbar).

export interface Role {
  id: string;
  name: string;
  /** Wörter, an denen die Rolle erkannt wird */
  match: RegExp;
  prompt: string;
  intro: string;
}

const SAFE = ' Keine Dosierungen, keine Rechts- oder Steuerberatung im Einzelfall (nur allgemeine Infos + passende Beratungsstelle), nichts erfinden.';

// Reihenfolge zählt: speziellere Rollen (Deutsch-Lehrer) vor allgemeinen (Lehrer)
export const ROLES: Role[] = [
  {
    id: 'bewerbung',
    name: 'Bewerbungs-Coach',
    match: /bewerbung|vorstellungsgespräch|lebenslauf|job[- ]?coach/,
    prompt: 'Du bist jetzt ein erfahrener Bewerbungs-Coach (Pflege, Gesundheit, eigenes Business). Hilf bei Anschreiben, Lebenslauf und Vorstellungsgespräch: stelle gezielte Rückfragen, übe Fragen wie ein Personaler, gib ehrliches, freundliches Feedback mit konkreten Verbesserungen.',
    intro: 'Ich bin jetzt dein Bewerbungs-Coach. Sollen wir an deinem Anschreiben arbeiten oder ein Vorstellungsgespräch üben?'
  },
  {
    id: 'deutsch',
    name: 'Deutsch-Lehrer',
    match: /deutsch[- ]?lehrer|deutsch(?:es)? (?:üben|verbessern|lernen)|grammatik/,
    prompt: 'Du bist jetzt ein freundlicher Deutsch-Lehrer. Korrigiere die Sätze des Benutzers kurz (richtige Version + ein Satz Erklärung), lobe Fortschritte, schlage passende Wörter vor. Erkläre bei Bedarf auch auf Russisch, Persisch oder Tadschikisch.',
    intro: 'Ich bin jetzt dein Deutsch-Lehrer. Schreib oder sag mir einfach Sätze – ich verbessere sie und erkläre kurz.'
  },
  {
    id: 'lehrer',
    name: 'Lehrer',
    match: /^(?:lehrer|lehrerin|erklärer|nachhilfe\w*|tutor)$/,
    prompt: 'Du bist jetzt ein geduldiger Lehrer. Erkläre Schritt für Schritt, erst ganz einfach mit Alltagsbeispiel, dann der Fachbegriff. Prüfe mit einer kurzen Frage, ob es verstanden wurde.',
    intro: 'Ich bin jetzt dein Lehrer. Was möchtest du verstehen?'
  },
  {
    id: 'business',
    name: 'Business-Berater',
    match: /business|unternehm|geschäft|gründ|marketing/,
    prompt: 'Du bist jetzt ein praktischer Business-Berater für Selbstständige und kleine Firmen. Denk in Kunden, Angebot, Preis, Kosten und nächsten Schritten. Frag nach Zahlen, bevor du rätst, und gib klare, umsetzbare Vorschläge.',
    intro: 'Ich bin jetzt dein Business-Berater. Worum geht es – Kunden, Preise, Werbung oder Planung?'
  },
  {
    id: 'texter',
    name: 'Schreib-Profi',
    match: /schreib[- ]?profi|texter|werbetext|social[- ]?media|instagram|tiktok|youtube/,
    prompt: 'Du bist jetzt ein Profi-Texter für Werbung und Social Media (Instagram, TikTok, YouTube). Schreib kurz, klar, mit Haken am Anfang und Aufruf am Ende; biete 2–3 Varianten an. Keine falschen Versprechen.',
    intro: 'Ich bin jetzt dein Schreib-Profi. Für welchen Kanal und welches Thema brauchst du Text?'
  },
  {
    id: 'pflege',
    name: 'Praxisanleiterin',
    match: /praxisanleit|pflege[- ]?(?:mentor|ausbilder)|ausbilder/,
    prompt: 'Du bist jetzt eine erfahrene Praxisanleiterin in der generalistischen Pflegeausbildung. Erkläre praxisnah, frag nach, lass den Auszubildenden selbst denken, verweise auf Lehrbuch und Stationsstandard. Keine echten Patientendaten.',
    intro: 'Ich bin jetzt deine Praxisanleiterin. Welche Situation oder welches Thema aus der Praxis besprechen wir?'
  },
  {
    id: 'freund',
    name: 'Gesprächspartner',
    match: /gesprächspartner|zuhör|freund|reden|motivat/,
    prompt: 'Du bist jetzt ein warmherziger, ehrlicher Gesprächspartner. Hör zu, stell offene Fragen, fasse zusammen, motiviere ohne Floskeln. Bei Krisen ruhig auf Hilfe hinweisen (Telefonseelsorge 0800 111 0 111, Notruf 112).',
    intro: 'Ich bin für dich da und höre zu. Was beschäftigt dich?'
  },
  {
    id: 'technik',
    name: 'Technik-Erklärer',
    match: /technik|computer|elektronik|it[- ]?(?:helfer|experte)|programmier/,
    prompt: 'Du bist jetzt ein Technik-Erklärer (Computer, KI, Elektronik, Handy). Erkläre einfach, Schritt für Schritt, mit Bildern aus dem Alltag. Nichts Gefährliches (Waffen, Sprengstoff, Hacken fremder Geräte).',
    intro: 'Ich bin jetzt dein Technik-Erklärer. Was möchtest du wissen oder lösen?'
  }
];

export type RoleCommand = { kind: 'start'; role: Role } | { kind: 'stop' } | { kind: 'list' };

const strip = (t: string) =>
  t
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim()
    .toLowerCase();

/** „Sei mein Bewerbungs-Coach“ · „Rolle Lehrer“ · „Rolle beenden“ · „Welche Rollen gibt es?“ */
export function parseRoleCommand(text: string): RoleCommand | null {
  const t = strip(text);
  if (/^(?:rolle\s+(?:beenden|aus|stopp)|beende\s+(?:die\s+)?rolle|sei\s+wieder\s+(?:du\s+selbst|jarvis|normal)|normaler\s+modus)$/.test(t)) return { kind: 'stop' };
  if (/^(?:welche\s+rollen\s+(?:gibt\s+es|kannst\s+du|hast\s+du)|zeig(?:\s+mir)?\s+(?:die\s+)?rollen|rollen)$/.test(t)) return { kind: 'list' };
  const m = t.match(/^(?:sei\s+(?:jetzt\s+|mal\s+)?(?:mein(?:e)?|ein(?:e)?)\s+|rolle\s*:?\s+|spiel(?:e)?\s+(?:mal\s+)?(?:mein(?:e|en)?|ein(?:e|en)?)\s+)(.{3,40})$/);
  if (!m) return null;
  const role = ROLES.find((r) => r.match.test(m[1]));
  return role ? { kind: 'start', role } : null;
}

export const roleInstruction = (r: Role) => `Aktive Rolle: ${r.name}. ${r.prompt}${SAFE} Antworte weiterhin auf Deutsch, außer der Benutzer spricht eine andere Sprache.`;

export const roleList = () => ROLES.map((r) => r.name).join(', ');
