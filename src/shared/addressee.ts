// Ansprache-Prüfung (nur lokale Regeln, keine KI-Anfrage):
// Im Gesprächsmodus kommen Folgesätze ohne „Hey Jarvis“. Ist so ein Satz wirklich an Jarvis gerichtet –
// oder kommt er vom Fernseher, aus Musik oder von anderen Personen im Raum?
// Die Regeln sind bewusst einfach und erklärbar. Sie sind NICHT perfekt: Ein Fernsehsatz, der wie eine Frage
// oder Bitte klingt, kann durchkommen; ein sehr beiläufiger Folgesatz von Ihnen kann verworfen werden
// (dann hilft „Jarvis, …“). Die Länge eines Satzes allein führt NIE zum Verwerfen.

export type AddresseeReason =
  | 'erster-satz'
  | 'name'
  | 'stopp'
  | 'antwort-auf-frage'
  | 'frage-oder-bitte'
  | 'folgefrage'
  | 'befehl'
  | 'echo'
  | 'nicht-angesprochen';

export interface AddresseeResult {
  addressed: boolean;
  reason: AddresseeReason;
}

/** Jarvis' Name in den üblichen Schreibweisen der Spracherkennung (auch falsch erkannte Varianten aus dem Protokoll) */
// Hinweis: \b gilt in JavaScript nur für lateinische Buchstaben – für Kyrillisch/Persisch wird „kein Buchstabe danach“ geprüft.
const NAME = /\b(?:jarvis|jaarvis|javis|jarvas|jervis|charvis|tschawis)\b|(?:джарвис|жарвис|ҷарвис|جارویس)/iu;
/** Stopp-Wörter beenden immer (eigene Logik der App); „Danke“ allein gehört NICHT dazu */
const STOPP = /^(?:stopp?|halt|abbrechen|stop|cancel|стоп|хватит|бас)[.!]?$/iu;

/** Fragewörter, Höflichkeit und Befehlswörter am Satzanfang oder im Satz – Deutsch, Englisch, Russisch (+ Tadschikisch/Persisch einfach) */
const REQUEST: RegExp[] = [
  // Deutsch
  /^(?:wer|was|wann|wo|woher|wohin|wie|warum|wieso|weshalb|welche[rsmn]?|wieviel|wie viel|kannst|könntest|würdest|hast|gibt es|ist|sind|bist|soll|darf)\b/iu,
  /\b(?:bitte|kannst du|könntest du|würdest du|sag mir|zeig mir|erzähl mir|erkläre?|hilf mir)\b/iu,
  /^(?:öffne|schließe?|starte|beende|zeig|sag|erzähl|erinnere|spiel|mach|such|finde|schreib|lies|stell|setz|wechsle|übersetze|nenne|gib|ruf|schick|speicher|trag|lösche|notier|rechne|prüfe)\b/iu,
  // Englisch
  /^(?:what|who|when|where|why|how|which|can|could|would|will|do|does|is|are|should|tell|show|open|close|start|remind|play|search|find|write|read|set|explain|translate|give|call|send)\b/iu,
  /\b(?:please|can you|could you|would you|tell me|show me|help me)\b/iu,
  // Russisch
  /^(?:что|кто|когда|где|куда|откуда|почему|зачем|как|какой|какая|какое|какие|сколько|можешь|можно|скажи|покажи|открой|закрой|напомни|включи|выключи|найди|напиши|прочитай|объясни|переведи|расскажи|поставь|дай|позвони|отправь)(?![\p{L}\p{N}])/iu,
  /(?:пожалуйста|можешь ли|не мог бы|помоги)/iu,
  // Tadschikisch / Persisch (einfach)
  /^(?:чӣ|кӣ|кай|дар куҷо|чаро|чӣ тавр|чанд|лутфан|چه|کی|کجا|چرا|چطور|چند|لطفاً)(?![\p{L}\p{N}])/iu
];
/** typische Anschlussfragen („Und morgen?“, „Und in Berlin?“, „And tomorrow?“, „А завтра?“) */
const FOLLOW_UP = /^(?:und|oder|aber|also|and|or|but|so|а|и|но|или)(?![\p{L}\p{N}])/iu;

/** Wörter in jeder Schrift */
function words(text: string) {
  return text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}

/** Anteil der gehörten Wörter, die auch in Jarvis' letzter Antwort vorkommen (Echo = Jarvis hört sich selbst) */
export function echoShare(heard: string, lastAnswer: string) {
  const h = words(heard).filter((w) => w.length >= 3);
  if (h.length < 3) return 0;
  const a = new Set(words(lastAnswer));
  return h.filter((w) => a.has(w)).length / h.length;
}

/**
 * Ist der gehörte Satz an Jarvis gerichtet?
 * firstAfterWake: erster Satz direkt nach „Hey Jarvis“ (oder Knopf) – gilt immer als angesprochen.
 * lastAnswer: Jarvis' letzte Antwort (für Echo und „hat Jarvis gerade etwas gefragt?“).
 */
export function isAddressed(text: string, opts: { firstAfterWake?: boolean; lastAnswer?: string; isCommand?: boolean; strict?: boolean } = {}): AddresseeResult {
  const t = text.trim();
  const last = opts.lastAnswer ?? '';
  // 1. Echo zuerst: Jarvis darf sich nie selbst antworten – auch nicht, wenn sein Name im Echo vorkommt
  if (last && echoShare(t, last) >= 0.6) return { addressed: false, reason: 'echo' };
  if (opts.firstAfterWake) return { addressed: true, reason: 'erster-satz' };
  // 0.37: ein bekannter Jarvis-Befehl („Öffne Word“, „Lauter“, „Ja“) ist immer an Jarvis gerichtet
  if (opts.isCommand) return { addressed: true, reason: 'befehl' };
  if (STOPP.test(t)) return { addressed: true, reason: 'stopp' };
  if (NAME.test(t)) return { addressed: true, reason: 'name' };
  const n = words(t).length;
  // 2. Jarvis hat gerade eine Frage gestellt → kurze Antworten („Ja“, „Nein, danke“, „Morgen um acht“) gehören dazu
  if (/[?？؟]\s*$/u.test(last.trim()) && n > 0 && n <= (opts.strict ? 5 : 8)) return { addressed: true, reason: 'antwort-auf-frage' };
  // 0.38 strenger Modus (Standard): Fragen/Bitten/Anschlussfragen OHNE Namen kommen oft aus dem Hintergrund (Fernseher,
  // andere Personen – im Protokoll gemessen) → nur Weckwort, Name, bekannte Befehle oder Antwort auf Jarvis' Frage
  if (opts.strict) return { addressed: false, reason: 'nicht-angesprochen' };
  // 3. Frage oder Bitte
  if (/[?？؟]\s*$/u.test(t) || REQUEST.some((r) => r.test(t))) return { addressed: true, reason: 'frage-oder-bitte' };
  // 4. kurze Anschlussfrage („Und morgen?“ – auch ohne Fragezeichen aus der Spracherkennung)
  if (FOLLOW_UP.test(t) && n <= 6) return { addressed: true, reason: 'folgefrage' };
  // „Danke“ allein, Erzählsätze, Fernseh- und Liedtexte → nicht angesprochen
  return { addressed: false, reason: 'nicht-angesprochen' };
}
