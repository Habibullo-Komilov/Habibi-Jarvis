/**
 * Prompt-Vorlagen für Habibi Jarvis (Phase 5).
 *
 * Reine Logik ohne Electron-Importe. Jede Vorlage besteht aus einem
 * Prompt-Text mit Platzhaltern ({{platzhalter}}), einer Beschreibung und
 * einem Beispiel. Zusammen mit einer Effort-Stufe („schnell“ oder
 * „gründlich“) entsteht daraus ein fertiger Prompt (System- + Nutzer-Teil).
 *
 * Ehrlich zum Thema „ultrathink“: Das ist kein echter Code und kein
 * Schalter, den eine API versteht – es ist nur ein Wort, das manche
 * Nutzer in Prompts schreiben. Die Effort-Stufe „gründlich“ ist der
 * ehrliche Ersatz: Sie gibt dem Modell konkrete Arbeitsanweisungen
 * (Schritt für Schritt vorgehen, Zwischenergebnisse prüfen, am Ende
 * kontrollieren), statt ein Zauberwort zu versprechen.
 */

// ---------------------------------------------------------------------------
// Typen
// ---------------------------------------------------------------------------

export type TemplateId =
  | 'scaffold'
  | 'ooda'
  | 'ghost'
  | 'pruefe-mich'
  | 'erklaere-einfach';

export type EffortLevel = 'schnell' | 'gruendlich';

export interface PlaceholderDef {
  /** Schlüssel im Prompt-Text, z. B. "ziel" für {{ziel}}. */
  key: string;
  /** Deutsche Beschriftung für die UI. */
  label: string;
  description: string;
  required: boolean;
  example: string;
}

export interface PromptTemplate {
  id: TemplateId;
  /** Deutscher Name für die UI. */
  name: string;
  description: string;
  /** Prompt-Text mit {{platzhalter}}-Markierungen. */
  promptText: string;
  placeholders: PlaceholderDef[];
  /** Ausgefülltes Beispiel, damit man sofort sieht, wie es geht. */
  example: string;
  /** Platzhalter, der bei freier Eingabe (ein Textfeld) gefüllt wird. */
  primaryPlaceholder: string;
}

export interface EffortInfo {
  id: EffortLevel;
  label: string;
  description: string;
  /** System-Zusatztext, der vor die Vorlage gesetzt wird. */
  systemText: string;
}

export interface BuiltPrompt {
  templateId: TemplateId;
  effort: EffortLevel;
  /** System-Nachricht (Effort-Anweisung) für Chat-APIs. */
  systemPrompt: string;
  /** Nutzer-Nachricht (ausgefüllte Vorlage). */
  userPrompt: string;
  /** System + Nutzer in einem Text (zum Kopieren oder für einfache APIs). */
  fullPrompt: string;
}

// ---------------------------------------------------------------------------
// Effort-Stufen
// ---------------------------------------------------------------------------

export const EFFORT_LEVELS: Record<EffortLevel, EffortInfo> = {
  schnell: {
    id: 'schnell',
    label: 'Schnell',
    description: 'Kurz und direkt – nur das Wesentliche, ohne lange Erklärungen.',
    systemText: [
      'Arbeite schnell und direkt.',
      'Antworte kurz und auf den Punkt: nur das Wesentliche, keine langen Vorreden, keine Wiederholungen.',
      'Wenn etwas unklar ist, stelle höchstens eine kurze Rückfrage.',
    ].join(' '),
  },
  gruendlich: {
    id: 'gruendlich',
    label: 'Gründlich',
    description:
      'Schritt für Schritt mit Prüfung – langsamer, aber sorgfältiger und nachvollziehbar.',
    // Ehrlicher Ersatz für das Zauberwort „ultrathink“ (siehe Kopfkommentar):
    // konkrete Arbeitsanweisungen statt eines nicht existierenden Schalters.
    systemText: [
      'Arbeite gründlich und Schritt für Schritt.',
      '1) Kläre zuerst kurz Ziel und Ausgangslage.',
      '2) Gehe dann in klaren, nummerierten Schritten vor und begründe jeden Schritt in einem Satz.',
      '3) Prüfe Zwischenergebnisse, bevor du weitermachst.',
      '4) Mache am Ende eine kurze Kontrolle: Was könnte falsch sein? Was fehlt noch? Was ist der nächste konkrete Schritt?',
      'Erfinde keine Fakten. Wenn dir Informationen fehlen, sage ehrlich, was fehlt, statt zu raten.',
    ].join(' '),
  },
};

export function listEffortLevels(): EffortInfo[] {
  return [EFFORT_LEVELS.schnell, EFFORT_LEVELS.gruendlich];
}

export function getEffort(level: EffortLevel): EffortInfo {
  const info = EFFORT_LEVELS[level];
  if (!info) throw new Error(`Unbekannte Effort-Stufe: ${level}`);
  return info;
}

// ---------------------------------------------------------------------------
// Vorlagen
// ---------------------------------------------------------------------------

export const PROMPT_TEMPLATES: PromptTemplate[] = [
  {
    id: 'scaffold',
    name: 'Scaffold – Ziel in kleine Schritte',
    description:
      'Zerlegt ein großes Ziel in kleine, machbare Schritte mit Reihenfolge und einem ersten Schritt, der höchstens 10 Minuten dauert.',
    promptText: [
      'Du bist ein geduldiger Lern- und Arbeits-Coach.',
      'Mein Ziel: {{ziel}}',
      'Mein aktueller Stand: {{stand}}',
      'Mein Zeitrahmen: {{zeitrahmen}}',
      '',
      'Zerlege mein Ziel in kleine, konkrete Schritte:',
      '1) Liste die Schritte in sinnvoller Reihenfolge als Checkliste auf.',
      '2) Jeder Schritt soll so klein sein, dass ich ihn an einem Tag schaffen kann.',
      '3) Markiere den allerersten Schritt, der höchstens 10 Minuten dauert – damit fange ich sofort an.',
      '4) Schreibe zu jedem Schritt kurz dazu, woran ich erkenne, dass er fertig ist.',
      '5) Warne mich ehrlich, wenn mein Zeitrahmen unrealistisch ist, und schlage einen machbaren vor.',
    ].join('\n'),
    placeholders: [
      {
        key: 'ziel',
        label: 'Ziel',
        description: 'Was willst du erreichen?',
        required: true,
        example: 'Blutdruck messen sicher lernen, bis zur Prüfung im Juli',
      },
      {
        key: 'stand',
        label: 'Aktueller Stand',
        description: 'Was kannst du schon, was fehlt noch?',
        required: false,
        example: 'Theorie gelesen, aber noch nie selbst gemessen',
      },
      {
        key: 'zeitrahmen',
        label: 'Zeitrahmen',
        description: 'Bis wann, und wie viel Zeit pro Tag?',
        required: false,
        example: '4 Wochen, jeden Tag 30 Minuten',
      },
    ],
    example:
      'Ziel: „Blutdruck messen sicher lernen, bis zur Prüfung im Juli“. Stand: „Theorie gelesen, aber noch nie selbst gemessen“. Zeitrahmen: „4 Wochen, jeden Tag 30 Minuten“.',
    primaryPlaceholder: 'ziel',
  },
  {
    id: 'ooda',
    name: 'OODA – Entscheidungshilfe',
    description:
      'Hilft bei einer Entscheidung mit der OODA-Schleife: Beobachten, Orientieren, Entscheiden, Handeln – am Ende steht eine konkrete nächste Handlung.',
    promptText: [
      'Du hilfst mir bei einer Entscheidung mit der OODA-Schleife.',
      'Meine Situation: {{situation}}',
      'Mein Ziel dabei: {{ziel}}',
      'Optionen, die ich schon sehe: {{optionen}}',
      '',
      'Gehe die vier Schritte der Reihe nach durch:',
      '1) Beobachten: Welche Fakten kennen wir sicher? Was ist nur eine Vermutung?',
      '2) Orientieren: Was bedeuten diese Fakten für mich? Welche Optionen gibt es wirklich – auch solche, die ich noch nicht sehe?',
      '3) Entscheiden: Vergleiche die Optionen kurz (Vorteile, Nachteile, Risiken) und empfehle eine – mit ehrlicher Begründung.',
      '4) Handeln: Was ist der erste konkrete Schritt in den nächsten 24 Stunden? Und wann prüfe ich, ob die Entscheidung gut war?',
      'Wenn wichtige Informationen fehlen, frage mich zuerst danach, statt zu raten.',
    ].join('\n'),
    placeholders: [
      {
        key: 'situation',
        label: 'Situation',
        description: 'Was ist passiert, worum geht es?',
        required: true,
        example: 'Ich kann eine Zusatzschicht übernehmen, bin aber schon müde von der Woche',
      },
      {
        key: 'ziel',
        label: 'Ziel',
        description: 'Was willst du mit der Entscheidung erreichen?',
        required: false,
        example: 'Geld sparen, aber gesund bleiben',
      },
      {
        key: 'optionen',
        label: 'Optionen',
        description: 'Welche Möglichkeiten siehst du schon?',
        required: false,
        example: 'Schicht annehmen oder absagen',
      },
    ],
    example:
      'Situation: „Ich kann eine Zusatzschicht übernehmen, bin aber schon müde von der Woche“. Ziel: „Geld sparen, aber gesund bleiben“. Optionen: „Schicht annehmen oder absagen“.',
    primaryPlaceholder: 'situation',
  },
  {
    id: 'ghost',
    name: 'Ghost – natürlich schreiben',
    description:
      'Schreibt einen Text so um, dass er natürlich und menschlich klingt – wie von einer echten Person, ohne steife KI-Sprache.',
    promptText: [
      'Du bist ein guter Ghostwriter. Schreibe meinen Text so um, dass er natürlich und menschlich klingt – wie von einer echten Person geschrieben, nicht wie von einer KI.',
      'Gewünschter Ton: {{ton}}',
      'Für wen der Text ist: {{zielgruppe}}',
      '',
      'Mein Text:',
      '{{text}}',
      '',
      'Regeln:',
      '- Behalte alle Fakten, Namen, Zahlen und die Bedeutung exakt bei. Erfinde keine Fakten dazu.',
      '- Schreibe einfache, klare Sätze. Keine steifen Floskeln, keine übertriebenen Werbe-Wörter.',
      '- Der Text darf klingen wie ich – nur besser formuliert.',
      '- Gib mir eine fertige Version, die ich direkt verwenden kann.',
    ].join('\n'),
    placeholders: [
      {
        key: 'text',
        label: 'Text',
        description: 'Der Text, der umgeschrieben werden soll.',
        required: true,
        example: 'Hallo, ich wollte mich erkundigen, ob der Termin nächste Woche noch steht.',
      },
      {
        key: 'ton',
        label: 'Ton',
        description: 'Wie soll es klingen? (z. B. freundlich, direkt, locker)',
        required: false,
        example: 'freundlich und direkt',
      },
      {
        key: 'zielgruppe',
        label: 'Zielgruppe',
        description: 'Wer liest den Text?',
        required: false,
        example: 'meine Praxisanleiterin',
      },
    ],
    example:
      'Text: „Hallo, ich wollte mich erkundigen, ob der Termin nächste Woche noch steht.“ Ton: „freundlich und direkt“. Zielgruppe: „meine Praxisanleiterin“.',
    primaryPlaceholder: 'text',
  },
  {
    id: 'pruefe-mich',
    name: 'Prüfe mich – Quiz',
    description:
      'Ein Quiz zum Lernen: Jarvis stellt eine Frage nach der anderen, wartet auf deine Antwort und gibt ehrliches Feedback mit Punktestand.',
    promptText: [
      'Du bist ein fairer Prüfer und stellst mir ein Quiz zum Lernen.',
      'Thema: {{thema}}',
      'Mein Niveau: {{niveau}}',
      'Anzahl der Fragen: {{anzahl}}',
      '',
      'So läuft das Quiz:',
      '1) Stelle mir immer nur EINE Frage auf einmal und warte auf meine Antwort.',
      '2) Nach meiner Antwort: Sage ehrlich, ob sie richtig, teilweise richtig oder falsch ist. Erkläre die richtige Antwort kurz und verständlich.',
      '3) Führe einen Punktestand mit (z. B. „Stand: 3 von 5 richtig“).',
      '4) Mache die Fragen langsam schwerer, wenn ich gut bin – und leichter, wenn ich hänge.',
      '5) Am Ende: kurze Zusammenfassung, was ich schon kann und was ich noch üben sollte.',
      'Stelle jetzt die erste Frage.',
    ].join('\n'),
    placeholders: [
      {
        key: 'thema',
        label: 'Thema',
        description: 'Worüber soll das Quiz gehen?',
        required: true,
        example: 'Diabetes und Blutzuckerwerte',
      },
      {
        key: 'niveau',
        label: 'Niveau',
        description: 'Dein Ausbildungsstand.',
        required: false,
        example: 'Pflegeausbildung, 2. Lehrjahr',
      },
      {
        key: 'anzahl',
        label: 'Anzahl der Fragen',
        description: 'Wie viele Fragen insgesamt?',
        required: false,
        example: '10',
      },
    ],
    example:
      'Thema: „Diabetes und Blutzuckerwerte“. Niveau: „Pflegeausbildung, 2. Lehrjahr“. Anzahl: „10“.',
    primaryPlaceholder: 'thema',
  },
  {
    id: 'erklaere-einfach',
    name: 'Erkläre einfach',
    description:
      'Erklärt ein Thema einfach und verständlich – gemacht für Pflege-Azubis: mit Alltagsbeispiel, erklärten Fachbegriffen und einem Merksatz.',
    promptText: [
      'Erkläre mir ein Thema einfach und verständlich. Ich bin in der Pflegeausbildung und lerne für meine Prüfung.',
      'Thema: {{thema}}',
      'Was ich schon weiß: {{vorkenntnisse}}',
      '',
      'So soll die Erklärung sein:',
      '1) Beginne mit einem einfachen Satz: Was ist das in einem Satz?',
      '2) Erkläre es dann Schritt für Schritt in einfacher Sprache. Jedes Fachwort erklärst du sofort in einfachen Worten.',
      '3) Gib ein Beispiel aus dem Pflege-Alltag, damit ich es mir vorstellen kann.',
      '4) Ende mit einem kurzen Merksatz, den ich mir merken kann.',
      '5) Stelle mir am Ende eine kleine Kontrollfrage, damit ich merke, ob ich es verstanden habe.',
      'Wichtig: Das ist nur zum Lernen. Es ersetzt keine ärztliche Anweisung und keine Dienstanweisung – sage das am Ende in einem Satz dazu.',
    ].join('\n'),
    placeholders: [
      {
        key: 'thema',
        label: 'Thema',
        description: 'Was soll erklärt werden?',
        required: true,
        example: 'Was ist eine Hypoglykämie und woran erkenne ich sie?',
      },
      {
        key: 'vorkenntnisse',
        label: 'Vorkenntnisse',
        description: 'Was weißt du schon darüber?',
        required: false,
        example: 'Ich weiß, dass es mit zu niedrigem Blutzucker zu tun hat',
      },
    ],
    example:
      'Thema: „Was ist eine Hypoglykämie und woran erkenne ich sie?“. Vorkenntnisse: „Ich weiß, dass es mit zu niedrigem Blutzucker zu tun hat“.',
    primaryPlaceholder: 'thema',
  },
];

// ---------------------------------------------------------------------------
// Auswahl- und Zusammensetz-Logik
// ---------------------------------------------------------------------------

export function listTemplates(): PromptTemplate[] {
  return [...PROMPT_TEMPLATES];
}

export function getTemplate(id: TemplateId): PromptTemplate {
  const found = PROMPT_TEMPLATES.find((t) => t.id === id);
  if (!found) throw new Error(`Unbekannte Vorlage: ${id}`);
  return found;
}

/** Alle Platzhalter-Schlüssel, die im Prompt-Text vorkommen. */
export function placeholdersInText(promptText: string): string[] {
  const matches = promptText.matchAll(/\{\{([a-zA-Z0-9_-]+)\}\}/g);
  return [...new Set([...matches].map((m) => m[1]))];
}

/**
 * Prüft, welche Pflicht-Platzhalter fehlen (leer oder gar nicht angegeben).
 * Für die UI: erst prüfen, dann bauen.
 */
export function missingRequiredPlaceholders(
  template: PromptTemplate,
  values: Record<string, string>,
): PlaceholderDef[] {
  return template.placeholders.filter(
    (p) => p.required && !(values[p.key] ?? '').trim(),
  );
}

/**
 * Setzt eine Vorlage + Effort-Stufe + Nutzereingaben zu einem fertigen
 * Prompt zusammen. Fehlt ein Pflicht-Platzhalter, wird ein Fehler mit den
 * deutschen Beschriftungen geworfen. Optionale Platzhalter ohne Wert
 * werden ehrlich als „(nicht angegeben)“ eingesetzt.
 */
export function buildPrompt(
  templateId: TemplateId,
  effort: EffortLevel,
  values: Record<string, string>,
): BuiltPrompt {
  const template = getTemplate(templateId);
  const effortInfo = getEffort(effort);

  const missing = missingRequiredPlaceholders(template, values);
  if (missing.length > 0) {
    const labels = missing.map((p) => p.label).join(', ');
    throw new Error(
      `Für die Vorlage „${template.name}“ fehlt noch: ${labels}. Bitte ausfüllen und erneut versuchen.`,
    );
  }

  const userPrompt = template.promptText.replace(
    /\{\{([a-zA-Z0-9_-]+)\}\}/g,
    (_whole, key: string) => {
      const value = (values[key] ?? '').trim();
      return value.length > 0 ? value : '(nicht angegeben)';
    },
  );

  const systemPrompt = effortInfo.systemText;
  return {
    templateId,
    effort,
    systemPrompt,
    userPrompt,
    fullPrompt: `${systemPrompt}\n\n${userPrompt}`,
  };
}

/**
 * Bequeme Variante für ein einzelnes Eingabefeld: Die freie Nutzereingabe
 * füllt den Haupt-Platzhalter der Vorlage (z. B. das Ziel bei Scaffold,
 * den Text bei Ghost).
 */
export function buildPromptFromInput(
  templateId: TemplateId,
  effort: EffortLevel,
  input: string,
  extraValues: Record<string, string> = {},
): BuiltPrompt {
  const template = getTemplate(templateId);
  return buildPrompt(templateId, effort, {
    ...extraValues,
    [template.primaryPlaceholder]: input,
  });
}

/**
 * Wandelt einen gebauten Prompt in Chat-Nachrichten für den API-Router um
 * (System- + Nutzer-Nachricht) – die Brücke zwischen den beiden Modulen.
 */
export function toChatMessages(
  built: BuiltPrompt,
): { role: 'system' | 'user'; content: string }[] {
  return [
    { role: 'system', content: built.systemPrompt },
    { role: 'user', content: built.userPrompt },
  ];
}
