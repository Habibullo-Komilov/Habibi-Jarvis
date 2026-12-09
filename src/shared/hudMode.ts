// Teil 6: Modi des Jarvis-Desktops – die Farbe zeigt die Lage (SOLL-VORLAGE.md, verbindlich).
// Reine Logik (gut testbar). Jarvis ersetzt keinen Notruf: bei echtem Notfall selbst 112 wählen.

export type HudMode = 'normal' | 'focus' | 'warn' | 'alarm';
/** vom Inhaber per Sprache gewählt (null = automatisch nach Lage) */
export type ManualMode = 'focus' | 'alarm' | null;

export const MODE_LABEL: Record<HudMode, string> = { normal: 'NORMAL', focus: 'FOKUS', warn: 'WARNUNG', alarm: 'NOTFALL' };

export interface ModeInput {
  battery: { level: number; charging: boolean } | null;
  diskFree: number | null;
  /** Prozessor seit über 1 Minute über 90 % */
  cpuHighLong: boolean;
  online: boolean;
  /** mindestens ein KI-Gehirn verfügbar */
  aiAvailable: boolean;
  manual: ManualMode;
}

const GB = 1024 ** 3;

/** Modus + kurzer Grund (ein Satz, wird bei Wechsel einmal gesagt) */
export function decideMode(i: ModeInput): { mode: HudMode; reason: string } {
  const bat = i.battery && !i.battery.charging ? i.battery.level : null;
  // 0.95 (Phase 3A): NOTFALL (alarm) gibt es NUR noch, wenn der Inhaber ihn selbst auslöst
  // (NOTFALL-Knopf oder „Notfall“). System-Warnungen (wenig Speicher, fast leerer Akku) sind
  // „warn“ – dringend, aber kein Notfall. So bleibt Rot für echte Notfälle glaubwürdig.
  if (i.manual === 'alarm') return { mode: 'alarm', reason: 'Notfall-Modus an. Bei einem echten Notfall ruf selbst die 112 an.' };
  if (bat !== null && bat < 0.05) return { mode: 'warn', reason: `Achtung: Akku bei nur noch ${Math.round(bat * 100)} Prozent. Bitte jetzt sofort das Ladegerät anschließen, sonst geht der Laptop gleich aus.` };
  if (i.diskFree !== null && i.diskFree < 5 * GB) return { mode: 'warn', reason: `Auf C sind nur noch ${Math.max(0, Math.round(i.diskFree / GB))} Gigabyte frei. Ich kann beim Aufräumen helfen.` };
  if (bat !== null && bat < 0.15) return { mode: 'warn', reason: `Akku bei ${Math.round(bat * 100)} Prozent. Soll ich den Energiesparmodus öffnen?` };
  if (i.diskFree !== null && i.diskFree < 20 * GB) return { mode: 'warn', reason: 'Auf C wird der Platz knapp. Ich kann den Papierkorb leeren, wenn du willst.' };
  if (i.cpuHighLong) return { mode: 'warn', reason: 'Der Prozessor ist seit einer Minute voll ausgelastet.' };
  if (!i.online) return { mode: 'warn', reason: 'Das Internet ist weg. Ich arbeite offline weiter.' };
  if (!i.aiAvailable) return { mode: 'warn', reason: 'Gerade ist kein KI-Gehirn erreichbar. Unter Status kann ich das reparieren.' };
  if (i.manual === 'focus') return { mode: 'focus', reason: 'Fokus an. Ich bin leise, bis du mich brauchst.' };
  return { mode: 'normal', reason: '' };
}

/** „Jarvis, Notfall“ · „Fokus“/„Lernmodus“ · „alles gut“/„normaler Modus“ → Wahl, sonst undefined */
export function parseModeCommand(text: string): ManualMode | undefined {
  const low = text.toLowerCase().trim();
  // 0.38.3: auch verhörte Weckwörter („Jarwis“, „Javis“) – „Notfall“ muss sicher ankommen
  const wake = /^(hey\s+|hallo\s+|ok(ay)?\s+)?(jarvis|jarwis|javis|jervis|dschavis)[,!.:]?\s*/;
  const hadWake = wake.test(low);
  const t = low
    .replace(wake, '')
    .replace(/[.!?]+$/, '')
    .replace(/[,!.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > 40) return undefined;
  // Varianten aus echten Aufnahmen und naheliegende Verhörer; Füllwörter davor/danach erlaubt.
  // Lieber einmal zu oft rot (mit „Alles gut“ sofort zurück) als einen echten Notfall verpassen.
  if (/^(das ist )?(ein )?(not ?fall|not-fall|notfal|notfahl|notfälle?|notruf|notfall-?modus|notfallmodus|alarm|hilfe notfall)( bitte| jetzt| sofort| an| modus| hilfe)*$/.test(t)) return 'alarm';
  // „JARVIS neutral.“ (zweimal gemessen 28.11. statt „Jarvis, Notfall“) – nur direkt nach dem Weckwort
  if (hadWake && /^neutral$/.test(t)) return 'alarm';
  if (/^(fokus|fokusmodus|fokus-modus|lernmodus|lern-modus|konzentration)( an)?$/.test(t)) return 'focus';
  if (/^(alles gut|alles okay|alles ok|entwarnung|normaler modus|normal-?modus|modus normal|fokus aus|notfall aus)$/.test(t)) return null;
  return undefined;
}

/** Tage und Wochen bis Jahresende (Statuszeile wie im Soll-Bild) */
export function yearLeft(now: Date): { days: number; weeks: number } {
  const end = new Date(now.getFullYear(), 11, 31);
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((end.getTime() - start.getTime()) / 86_400_000);
  return { days, weeks: Math.ceil(days / 7) };
}
