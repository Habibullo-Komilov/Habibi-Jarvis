// Schlüssel-Filter: entfernt API-Schlüssel und Anmelde-Daten aus allem, was ins Protokoll geschrieben wird.
// Grund (25.11.2026): Fehlermeldungen von KI-Anbietern enthielten Teile eines Schlüssels („AQ.Ab8…4chA“).
// Lieber einmal zu viel unkenntlich machen als einmal zu wenig – aber normale Wörter bleiben erhalten.

export const REDACTED = '[SCHLÜSSEL ENTFERNT]';

const PATTERNS: RegExp[] = [
  // Text nach „API key provided:“ (OpenAI & Co. zeigen dort Teile des Schlüssels)
  /(api[ _-]?key provided:?\s*)[^\s.,;"']+(\.[^\s,;"']+)*/gi,
  // Google API-Schlüssel (AIza…, 39 Zeichen) und neue Gemini-Schlüssel (AQ.…)
  /\bAIza[0-9A-Za-z_-]{20,}/g,
  /\bAQ\.[0-9A-Za-z_*.-]{6,}/g,
  // Groq
  /\bgsk_[0-9A-Za-z*]{8,}/g,
  // Anthropic / OpenAI (sk-ant-…, sk-proj-…, sk-…)
  /\bsk-(?:ant-|proj-)?[0-9A-Za-z_*-]{12,}/g,
  // Google-Anmeldung: Zugriffs-/Erneuerungs-Token, Client-Geheimnis
  /\bya29\.[0-9A-Za-z_.-]{10,}/g,
  /\b1\/\/[0-9A-Za-z_-]{20,}/g,
  /\bGOCSPX-[0-9A-Za-z_-]{10,}/g,
  // „Bearer …“ und „x-api-key: …“
  /(\bBearer\s+)[0-9A-Za-z._~+/=-]{12,}/gi,
  /(x-(?:goog-)?api-key["']?\s*[:=]\s*["']?)[^\s"',;]{8,}/gi,
  // Schlüssel in Web-Adressen: ?key=…, &access_token=…, &client_secret=…, &refresh_token=…
  /([?&](?:key|api_key|access_token|refresh_token|client_secret|code)=)[^&\s"']+/gi
];

/** Ersetzt alle erkannten Schlüssel durch [SCHLÜSSEL ENTFERNT]. */
export function redact(text: string): string {
  if (!text) return text;
  let out = String(text);
  for (const re of PATTERNS) {
    out = out.replace(re, (m: string, keep?: unknown) => (typeof keep === 'string' && m.startsWith(keep) ? keep + REDACTED : REDACTED));
  }
  return out;
}
