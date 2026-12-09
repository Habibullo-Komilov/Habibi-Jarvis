// 0.96 (Phase 3B): Protokoll zum FlaUI-UIA-Helfer (C#-Programm, tools\uia-helper).
// Eine JSON-Zeile je Befehl auf stdin, eine JSON-Zeile Antwort auf stdout.
// Status: done = ausgeführt und zurückgelesen · unverified = gesendet, aber nicht bestätigt · failed = nicht ausgeführt.
// Reine Logik (testbar); die Ausführung macht der Hauptprozess (uiaHelper.ts) mit Freigabe-Karte + Sperrliste.

export type UiaCommandKind = 'find' | 'click' | 'setValue' | 'readText' | 'listWindows';

export interface UiaRequest {
  id: string;
  cmd: UiaCommandKind;
  name?: string;
  window?: string;
  value?: string;
}

export type UiaStatus = 'done' | 'unverified' | 'failed';

export interface UiaResponse {
  id: string;
  status: UiaStatus;
  detail: string;
  found?: string;
  windows?: string[];
  text?: string;
}

export function uiaRequestLine(req: UiaRequest): string {
  const clean: UiaRequest = { id: req.id, cmd: req.cmd };
  if (req.name) clean.name = req.name.slice(0, 120);
  if (req.window) clean.window = req.window.slice(0, 200);
  if (req.value !== undefined) clean.value = req.value.slice(0, 500);
  return JSON.stringify(clean);
}

/** Eine Antwort-Zeile des Helfers lesen – ungültig = null (nie raten) */
export function parseUiaResponse(line: string): UiaResponse | null {
  try {
    const j = JSON.parse(line.trim()) as Record<string, unknown>;
    if (typeof j?.id !== 'string') return null;
    if (j.status !== 'done' && j.status !== 'unverified' && j.status !== 'failed') return null;
    return {
      id: j.id,
      status: j.status,
      detail: String(j.detail ?? ''),
      ...(typeof j.found === 'string' ? { found: j.found } : {}),
      ...(Array.isArray(j.windows) ? { windows: j.windows.map(String).slice(0, 60) } : {}),
      ...(typeof j.text === 'string' ? { text: j.text.slice(0, 2000) } : {})
    };
  } catch {
    return null;
  }
}

/** „Klicke auf Speichern“ · „Drück auf OK“ · „Klick auf den Knopf Abbrechen“ → Zielname (ohne App-Angabe) */
export function parseClickByName(text: string): string | null {
  const t = text.trim().replace(/^(?:hey\s+)?(?:jarvis|jarwis)[,.!:]?\s*/i, '').replace(/[.!?]+$/, '');
  const m = t.match(/^(?:bitte\s+)?(?:klick(?:e|en)?|drück(?:e|en)?|tippe?)\s+(?:bitte\s+)?auf\s+(?:den\s+knopf\s+|die\s+schaltfläche\s+|den\s+button\s+)?(.+)$/i);
  if (!m) return null;
  const name = m[1].trim().replace(/^["„]|["“]$/g, '');
  if (!name || name.length > 60) return null;
  // Fragen und Erklärungen sind keine Klick-Befehle
  if (/^(wie|was|warum|wo)\b/i.test(name)) return null;
  return name;
}

/** Ehrlicher deutscher Satz zum Ergebnis – „ausgeführt“ nur bei done */
export function uiaResultText(resp: UiaResponse, target: string): string {
  if (resp.status === 'done') return `Ausgeführt: Ich habe auf „${resp.found || target}“ geklickt und das Ergebnis geprüft.`;
  if (resp.status === 'unverified') return `Nicht sicher ausgeführt: Der Klick auf „${target}“ wurde gesendet, aber ich konnte das Ergebnis nicht bestätigen. Bitte schau kurz nach.`;
  return `Nicht ausgeführt: „${target}“ konnte nicht geklickt werden${resp.detail ? ` (${resp.detail})` : ''}.`;
}
