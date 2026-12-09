// 0.93: Gehörtes vor dem Senden zeigen – der Inhaber sieht den erkannten Text und kann ihn ändern,
// neu sprechen oder abbrechen. Unsicher Gehörtes wird NIE automatisch gesendet.
// Reine Logik (testbar); die Karte selbst steht in App.tsx.

export interface ReviewPlan {
  /** Karte zeigen? */
  show: boolean;
  /** Nach so vielen Millisekunden automatisch senden (0 = nie automatisch) */
  autoSendMs: number;
}

export function reviewPlan(opts: { confirmTranscript: boolean; conversation: boolean; doubt: boolean; isCommand: boolean }): ReviewPlan {
  if (!opts.confirmTranscript) return { show: false, autoSendMs: 0 };
  // Unsicher verstanden → immer warten, bis der Inhaber entscheidet
  if (opts.doubt) return { show: true, autoSendMs: 0 };
  // Im Gespräch: kurz zeigen, dann von selbst senden (damit das Gespräch flüssig bleibt)
  if (opts.conversation) return { show: true, autoSendMs: opts.isCommand ? 3000 : 4000 };
  // Mikrofon-Knopf/Taste: warten auf „Senden“ (Klick, Enter oder gesprochenes „Senden“)
  return { show: true, autoSendMs: 0 };
}

export type ReviewVoice = 'send' | 'again' | 'cancel' | null;

/** Gesprochene Steuerwörter, während die Prüf-Karte offen ist */
export function parseReviewVoice(text: string): ReviewVoice {
  const t = text
    .trim()
    .toLowerCase()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .replace(/[.!?]+$/, '')
    .trim();
  if (/^(senden|send|abschicken|schick ab|schicke ab|ja|ok|okay|richtig|stimmt|so senden)$/.test(t)) return 'send';
  if (/^(neu sprechen|noch ?mal|nochmal|wiederholen|neu|falsch|anders sagen|noch einmal)$/.test(t)) return 'again';
  if (/^(abbrechen|abbrechen bitte|nein|stopp|stop|verwerfen|doch nicht|lieber nicht)$/.test(t)) return 'cancel';
  return null;
}
