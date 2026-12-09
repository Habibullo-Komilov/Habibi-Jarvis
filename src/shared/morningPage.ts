/**
 * Morgen-Seite (Phase 7, v1.2.0) für Habibi Jarvis.
 * Baut aus Alexs eigenen Daten (Termine, Aufgaben, Lernziel,
 * Gebetszeit, Wetter) eine kurze Morgen-Übersicht: Begrüßung, Zeilen
 * für die Anzeige und einen zusammenhängenden Vorlese-Text. Ehrlich
 * bei leeren Daten – es werden keine Termine oder Aufgaben erfunden.
 */

export interface MorningInput {
  /** Datum als Text, z. B. „Mittwoch, 9. Dezember 2026“. */
  dateLabel: string;
  appointments: { time: string; title: string }[];
  tasks: { title: string; done: boolean }[];
  learningGoal?: string;
  nextPrayer?: { name: string; time: string };
  weather?: string;
  name?: string;
}

export interface MorningPage {
  greeting: string;
  /** Zeilen für die Anzeige (mit Symbolen, kurz und klar). */
  lines: string[];
  /** Zusammenhängender Vorlese-Text: ganze Sätze, ohne Emojis/Listenzeichen. */
  speakText: string;
}

const MAX_OPEN_TASKS_SHOWN = 5;
const MAX_TASKS_SPOKEN = 3;

/** Entfernt Emojis und Listenzeichen, damit der Vorlese-Text sauber klingt. */
function cleanForSpeech(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
    .replace(/[•·…]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Stellt sicher, dass ein Satz mit einem Punkt endet. */
function asSentence(text: string): string {
  const trimmed = text.trim().replace(/[.!?]+$/, '');
  return trimmed ? `${trimmed}.` : '';
}

/**
 * Baut die Morgen-Seite. Begrüßung auf Deutsch mit Name (Default
 * „Alex“). Die Zeilen zeigen Termine (oder ehrlich „Heute keine
 * Termine eingetragen.“), offene Aufgaben (max. 5, erledigte werden
 * gezählt), das Lernziel, die nächste Gebetszeit und das Wetter.
 * Der Vorlese-Text erzählt alles in ganzen Sätzen – ohne Emojis.
 */
export function buildMorningPage(input: MorningInput): MorningPage {
  const name = input.name?.trim() ? input.name.trim() : 'Alex';
  const dateLabel = input.dateLabel?.trim() ?? '';
  const appointments = input.appointments ?? [];
  const tasks = input.tasks ?? [];
  const openTasks = tasks.filter((t) => !t.done);
  const doneCount = tasks.length - openTasks.length;
  const learningGoal = input.learningGoal?.trim() ? input.learningGoal.trim() : undefined;
  const weather = input.weather?.trim() ? input.weather.trim() : undefined;

  const greeting = dateLabel ? `Guten Morgen, ${name}! Heute ist ${dateLabel}.` : `Guten Morgen, ${name}!`;

  // --- Anzeige-Zeilen -------------------------------------------------------
  const lines: string[] = [];

  if (appointments.length === 0) {
    lines.push('📅 Heute keine Termine eingetragen.');
  } else {
    lines.push(`📅 Deine Termine heute (${appointments.length}):`);
    for (const a of appointments) lines.push(`   ${a.time} Uhr – ${a.title}`);
  }

  if (tasks.length === 0) {
    lines.push('✅ Keine Aufgaben eingetragen.');
  } else if (openTasks.length === 0) {
    lines.push(`✅ Alle ${tasks.length} Aufgaben erledigt. Stark!`);
  } else {
    lines.push(`✅ Offene Aufgaben (${openTasks.length}):`);
    for (const t of openTasks.slice(0, MAX_OPEN_TASKS_SHOWN)) lines.push(`   • ${t.title}`);
    const rest = openTasks.length - MAX_OPEN_TASKS_SHOWN;
    if (rest > 0) lines.push(`   … und ${rest} weitere.`);
    if (doneCount > 0) lines.push(`   Bereits erledigt: ${doneCount}.`);
  }

  lines.push(
    learningGoal
      ? `🎯 Lernziel heute: ${learningGoal}`
      : '🎯 Kein Lernziel eingetragen – setze dir ein kleines Ziel für heute.',
  );

  if (input.nextPrayer) {
    lines.push(`🕌 Nächste Gebetszeit: ${input.nextPrayer.name} um ${input.nextPrayer.time} Uhr.`);
  }
  if (weather) {
    lines.push(`🌤️ Wetter: ${weather}`);
  }

  // --- Vorlese-Text (ganze Sätze, ohne Emojis/Listenzeichen) -----------------
  const sentences: string[] = [`Guten Morgen, ${name}.`];
  if (dateLabel) sentences.push(asSentence(`Heute ist ${dateLabel}`));

  if (appointments.length === 0) {
    sentences.push('Heute hast du keine Termine eingetragen.');
  } else {
    sentences.push(
      appointments.length === 1
        ? 'Du hast heute einen Termin.'
        : `Du hast heute ${appointments.length} Termine.`,
    );
    for (const a of appointments) sentences.push(asSentence(`Um ${a.time} Uhr: ${a.title}`));
  }

  if (tasks.length === 0) {
    sentences.push('Es sind keine Aufgaben eingetragen.');
  } else if (openTasks.length === 0) {
    sentences.push(`Alle deine ${tasks.length} Aufgaben sind schon erledigt. Stark!`);
  } else {
    sentences.push(
      openTasks.length === 1
        ? 'Du hast noch eine offene Aufgabe.'
        : `Du hast noch ${openTasks.length} offene Aufgaben.`,
    );
    const spoken = openTasks.slice(0, MAX_TASKS_SPOKEN).map((t) => t.title.trim());
    sentences.push(asSentence(`Deine nächsten Aufgaben sind: ${spoken.join(', ')}`));
    if (doneCount > 0) {
      sentences.push(doneCount === 1 ? 'Eine Aufgabe ist schon erledigt.' : `${doneCount} Aufgaben sind schon erledigt.`);
    }
  }

  sentences.push(
    learningGoal
      ? asSentence(`Dein Lernziel heute ist: ${learningGoal}`)
      : 'Du hast noch kein Lernziel für heute eingetragen.',
  );

  if (input.nextPrayer) {
    sentences.push(asSentence(`Die nächste Gebetszeit ist ${input.nextPrayer.name} um ${input.nextPrayer.time} Uhr`));
  }
  if (weather) {
    sentences.push(asSentence(`Das Wetter: ${weather}`));
  }
  sentences.push('Ich wünsche dir einen guten und gesegneten Tag.');

  const speakText = cleanForSpeech(sentences.filter(Boolean).join(' '));

  return { greeting, lines, speakText };
}
