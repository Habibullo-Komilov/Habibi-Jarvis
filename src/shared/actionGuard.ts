// 0.93: Ehrlichkeits-Wächter für Aktionen – die KI darf „erledigt/geöffnet/gesendet“ nur behaupten, wenn
// Jarvis die Aktion wirklich ausgeführt hat (Karte/Werkzeug). Sonst wird eine Richtigstellung angehängt.
// Reine Logik (testbar). Ergänzt honestyGuard (gespeichert) und mailActionGuard (Mails löschen).

const CLAIM =
  /\b(erledigt|gemacht|geöffnet|geoeffnet|gestartet|gesendet|geschickt|gespeichert|eingetragen|erstellt|angelegt|heruntergeladen|installiert|aktualisiert|geändert|geaendert|eingestellt|aktiviert|deaktiviert|eingeschaltet|ausgeschaltet|gebucht|bestellt|gekauft|bezahlt|angerufen|abgespielt|abgesendet)\b/i;

// Formulierungen, die eine abgeschlossene Aktion behaupten („Ich habe … geöffnet“, „… wurde gesendet“, „Erledigt!“)
const CLAIM_PATTERNS: RegExp[] = [
  /\bich habe\b[^.!?]{0,80}\b(geöffnet|geoeffnet|gestartet|gesendet|geschickt|gespeichert|eingetragen|erstellt|angelegt|heruntergeladen|installiert|aktualisiert|geändert|geaendert|eingestellt|aktiviert|deaktiviert|eingeschaltet|ausgeschaltet|gebucht|bestellt|gekauft|bezahlt|angerufen|abgespielt|erledigt|gemacht)\b/i,
  /\bwurde[n]?\b[^.!?]{0,60}\b(geöffnet|geoeffnet|gesendet|geschickt|gespeichert|eingetragen|erstellt|angelegt|heruntergeladen|installiert|aktualisiert|geändert|geaendert|eingestellt|aktiviert|deaktiviert|eingeschaltet|ausgeschaltet|gebucht|bestellt|gekauft|bezahlt|erledigt)\b/i,
  /^\s*(erledigt|gemacht|fertig)\b[.!]/i,
  /\bist (?:jetzt )?(geöffnet|geoeffnet|gestartet|gesendet|gespeichert|eingetragen|erstellt|installiert|aktualisiert|eingestellt|aktiviert|eingeschaltet|ausgeschaltet)\b/i
];

// Ehrliche Sätze, die KEINE Behauptung sind (Angebot, Zukunft, Bedingung, Verneinung)
const NOT_A_CLAIM =
  /\b(wenn du|falls du|sobald du|kann ich|könnte ich|koennte ich|würde ich|wuerde ich|ich kann|sag „?ja|klick|soll ich|möchtest du|moechtest du|nicht (?:geöffnet|gesendet|gespeichert|erstellt|installiert|erledigt)|nichts (?:geändert|geaendert|gesendet|gespeichert)|noch nicht|wird (?:geöffnet|gesendet|gespeichert|erstellt))\b/i;

export const ACTION_CORRECTION =
  '⚠ Richtigstellung: Das war nur eine Formulierung – ich habe gerade nichts ausgeführt, geöffnet oder gesendet. ' +
  'Wenn ich etwas tun soll, sag es mir als Befehl (zum Beispiel „Öffne Word“), dann zeige ich dir eine Karte oder führe es nachweislich aus.';

/**
 * Prüft eine KI-Antwort auf unbelegte Aktions-Behauptungen.
 * `executed` = true, wenn in dieser Runde wirklich ein Werkzeug/Karte lief (dann ist die Behauptung ok).
 */
export function actionClaimGuard(reply: string, executed = false): string {
  if (executed) return reply;
  const text = reply ?? '';
  if (/```\s*jarvis-aktion/i.test(text)) return reply; // Karte vorhanden → die Karte steuert die Ausführung
  if (text.includes('⚠')) return reply; // ein anderer Wächter hat schon richtiggestellt
  if (!CLAIM.test(text)) return reply;
  const sentences = text.split(/(?<=[.!?])\s+/);
  const bad = sentences.some((s) => CLAIM_PATTERNS.some((p) => p.test(s)) && !NOT_A_CLAIM.test(s));
  if (!bad) return reply;
  if (text.includes('Richtigstellung')) return reply;
  return text.trimEnd() + '\n\n' + ACTION_CORRECTION;
}
