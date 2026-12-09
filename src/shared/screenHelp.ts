// 0.59: Bildschirm-Hilfe auf Befehl (wie eine IT-Abteilung) – EIN Bildschirmfoto, nur wenn der Inhaber es sagt.
// Nichts wird mitgeschnitten oder gespeichert; Jarvis erklärt nur (klickt nicht selbst). Reine Logik (testbar).

const strip = (t: string) =>
  t
    .trim()
    .replace(/^(?:hey\s+)?(?:jarvis|jarwis|javis)[,.!:]?\s*/i, '')
    .trim();

export const SCREEN_DEFAULT_Q = 'Was ist auf meinem Bildschirm zu sehen, und wobei kann ich dir helfen?';

/**
 * „Schau auf meinen Bildschirm: warum geht das nicht?“ · „Was siehst du auf meinem Bildschirm?“ · „Bildschirm-Hilfe“
 * · „Hilf mir mit diesem Programm“ → Frage (oder Standardfrage); sonst null
 */
export function parseScreenCommand(text: string): { question: string } | null {
  const t = strip(text);
  const low = t.toLowerCase().replace(/[.!?]+$/, '');
  if (/^bildschirm[- ]?hilfe$|^(?:was )?(?:siehst du|ist) (?:auf|an) meinem bildschirm$|^was siehst du auf (?:meinem|dem) bildschirm$/.test(low)) return { question: SCREEN_DEFAULT_Q };
  const m = t.match(/^(?:(?:bitte\s+)?(?:schau|guck|sieh|kuck)(?:\s+(?:mal|dir))*\s+(?:auf\s+)?(?:meinen|den|meine|die)\s+(?:bildschirm|monitor|display)(?:\s+an)?|(?:hilf|helfe)\s+mir\s+(?:mal\s+)?(?:mit|bei)\s+(?:diesem|dem|meinem)\s+(?:programm|fenster|problem|bildschirm)(?:\s+hier)?)\s*[,:;.–-]?\s*(.*)$/i);
  if (!m) return null;
  const q = (m[1] ?? '').replace(/[.]+$/, '').trim();
  return { question: q.length >= 3 ? q : SCREEN_DEFAULT_Q };
}

export function screenSystemPrompt(userName: string): string {
  return (
    `Du bist HABIBI JARVIS, eine geduldige IT-Hilfe. Du siehst ein Bildschirmfoto vom Laptop von ${userName}. ` +
    'Der rote Kreis markiert den Mauszeiger – dorthin zeigt der Benutzer gerade. ' +
    'Antworte auf Deutsch, einfach und freundlich: erst in ein, zwei Sätzen, was du siehst bzw. was das Problem ist, dann – falls nötig – höchstens 6 nummerierte Schritte, ' +
    'und beschreibe genau, wo er klicken muss (z. B. „oben rechts das Zahnrad“, „der blaue Knopf Speichern unten“). ' +
    'Lies keine Passwörter, PINs, TANs, Kontonummern oder privaten Nachrichten vor. Sichtbare Dateinamen und Ordnernamen darfst du nennen (z. B. „Ich sehe die Datei Mietvertrag.pdf“). Behaupte nie, du hättest etwas angeklickt oder geändert oder eine Datei geöffnet – du siehst nur das Bild; Öffnen geht nur über die Freigabe-Karte. ' +
    'Bei Online-Banking oder Zahlungen: nur allgemein erklären, keine Beträge oder Daten wiederholen.'
  );
}

/** Ring + Fadenkreuz in ein BGRA-Bild malen (Mauszeiger-Markierung). x/y in Bildpunkten. */
export function drawMarker(bgra: Uint8Array, width: number, height: number, x: number, y: number, radius = 22): void {
  const put = (px: number, py: number) => {
    if (px < 0 || py < 0 || px >= width || py >= height) return;
    const i = (py * width + px) * 4;
    bgra[i] = 40; // B
    bgra[i + 1] = 40; // G
    bgra[i + 2] = 255; // R
    bgra[i + 3] = 255;
  };
  const cx = Math.round(x);
  const cy = Math.round(y);
  for (let dy = -radius - 3; dy <= radius + 3; dy++)
    for (let dx = -radius - 3; dx <= radius + 3; dx++) {
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d >= radius && d <= radius + 3) put(cx + dx, cy + dy);
    }
  for (let k = -radius - 10; k <= radius + 10; k++) {
    if (Math.abs(k) < 6) continue;
    put(cx + k, cy);
    put(cx, cy + k);
  }
}

/** Mausposition (Bildschirm-Koordinaten) → Bildpunkte im verkleinerten Foto; null, wenn außerhalb */
export function cursorInImage(
  cursor: { x: number; y: number },
  bounds: { x: number; y: number; width: number; height: number },
  img: { width: number; height: number }
): { x: number; y: number } | null {
  const rx = (cursor.x - bounds.x) / bounds.width;
  const ry = (cursor.y - bounds.y) / bounds.height;
  if (rx < 0 || ry < 0 || rx > 1 || ry > 1) return null;
  return { x: rx * img.width, y: ry * img.height };
}

// ---------- 0.95 (Phase 3A): Sperrliste + Einstellungs-Gate + „Öffne die Datei, die du siehst“ ----------

/**
 * Sperrliste fürs Bildschirm-Sehen: Fenstertitel, die nach Bank, Passwort, Anmeldung,
 * PIN/TAN oder Bezahlen aussehen. Bei Treffer wird KEIN Screenshot gemacht (ehrlich verweigert).
 * Erweitert uiWindowBlocked (uiControl.ts) um PIN/TAN/Sicherheitsbegriffe.
 */
const SCREEN_BLOCKED_TITLE =
  /(bank|sparkasse|volksbank|raiffeisen|postbank|commerzbank|deutsche bank|ing[- ]?diba|paypal|klarna|checkout|kasse|zahlung|bezahl|überweisung|ueberweisung|kontoauszug|online[- ]?banking|anmelden|anmeldung|login|log in|sign in|passwort|password|kennwort|pin\b|tan\b|push[- ]?tan|photo[- ]?tan|chip[- ]?tan|2fa|authenticator|sicherheitscode|verifizierungscode|windows-sicherheit|benutzerkontensteuerung|credential|schlüsselbund|passkey)/i;

export function screenTitleBlocked(title: string): boolean {
  return typeof title === 'string' && SCREEN_BLOCKED_TITLE.test(title);
}

export const SCREEN_BLOCKED_TEXT =
  'Nicht ausgeführt: Dieses Fenster sehe ich mir nicht an, weil es nach Bank, Passwort oder Anmeldung aussieht. Es wurde kein Bildschirmfoto gemacht.';

export const SCREEN_OFF_TEXT =
  'Nicht ausgeführt: Das Bildschirm-Sehen ist in den Einstellungen ausgeschaltet (Einstellungen → Allgemein → Bildschirm-Sehen). Es wurde kein Bildschirmfoto gemacht.';

/** Darf ein Screenshot gemacht werden? Einstellung an UND Fenstertitel nicht gesperrt. */
export function screenSeeDecision(opts: { enabled: boolean; title: string }): { ok: boolean; reason: string } {
  if (!opts.enabled) return { ok: false, reason: SCREEN_OFF_TEXT };
  if (screenTitleBlocked(opts.title)) return { ok: false, reason: SCREEN_BLOCKED_TEXT };
  return { ok: true, reason: '' };
}

/**
 * „Öffne die Datei Mietvertrag.pdf, die du siehst“ · „Öffne die Datei, die du siehst: Rechnung“
 * → Dateiname/Suchbegriff. Geöffnet wird danach NUR über Datei-Suche + Freigabe-Karte (App.tsx),
 * nie direkt. Sonst null.
 */
export function parseOpenSeenFile(text: string): { query: string } | null {
  const t = strip(text).replace(/[.!?]+$/, '').trim();
  if (!t || t.length > 200) return null;
  const m =
    /^(?:öffne|oeffne|mach(?:e)? auf)\s+(?:die\s+|den\s+|das\s+|meine\s+|meinen\s+)?(?:datei\s+)?(.+?)\s*,?\s*die du (?:siehst|gesehen hast|auf dem bildschirm siehst)$/i.exec(t) ||
    /^(?:öffne|oeffne|mach(?:e)? auf)\s+(?:die\s+)?datei\s*,?\s*die du (?:siehst|gesehen hast)\s*[:,-]?\s*(.+)$/i.exec(t) ||
    /^(?:öffne|oeffne)\s+(?:die\s+)?datei\s+auf (?:meinem|dem) bildschirm\s*[:,-]?\s*(.+)$/i.exec(t);
  if (!m) return null;
  const q = m[1].trim().replace(/^[„"']|[“"']$/g, '').trim();
  if (q.length < 2 || q.length > 120) return null;
  if (/^(es|das|die|der|sie|datei|dateien)$/i.test(q)) return null;
  return { query: q };
}
