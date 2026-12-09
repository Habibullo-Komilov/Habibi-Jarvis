// Übersetzt technische API-Fehler in verständliche deutsche Meldungen.
import { redact } from '../../shared/redact';

export class ProviderError extends Error {
  constructor(message: string, public status?: number, public detail?: string) {
    super(message);
    this.name = 'ProviderError';
  }
}

export function friendlyHttpError(providerLabel: string, status: number, body: string): ProviderError {
  let detail = '';
  try {
    const j = JSON.parse(body);
    detail = j?.error?.message ?? j?.message ?? j?.error ?? '';
    if (typeof detail !== 'string') detail = JSON.stringify(detail);
  } catch {
    detail = body.slice(0, 300);
  }
  // Anbieter schreiben manchmal Teile des Schlüssels in ihre Fehlermeldung → schon hier entfernen
  detail = redact(detail);
  let msg: string;
  switch (true) {
    case status === 400 && /api key|API_KEY/i.test(detail):
      msg = `${providerLabel}: Der API-Schlüssel ist ungültig. Bitte in den Einstellungen prüfen.`;
      break;
    case status === 400:
      msg = `${providerLabel}: Die Anfrage wurde abgelehnt (ungültige Parameter).`;
      break;
    case status === 401:
      msg = `${providerLabel}: Der API-Schlüssel ist ungültig oder abgelaufen.`;
      break;
    case status === 403:
      msg = `${providerLabel}: Zugriff verweigert. Der Schlüssel hat keine Berechtigung für dieses Modell oder die API ist nicht aktiviert.`;
      break;
    case status === 404:
      msg = `${providerLabel}: Das Modell wurde nicht gefunden. Bitte in den Einstellungen ein anderes Modell wählen („Modelle laden“).`;
      break;
    case status === 429:
      msg = `${providerLabel}: Zu viele Anfragen oder Kontingent aufgebraucht. Bitte kurz warten oder das Kontingent prüfen.`;
      break;
    case status >= 500:
      msg = `${providerLabel}: Der Server ist gerade überlastet oder gestört (${status}). Bitte gleich noch einmal versuchen.`;
      break;
    default:
      msg = `${providerLabel}: Unerwarteter Fehler (HTTP ${status}).`;
  }
  return new ProviderError(msg, status, detail);
}

/**
 * Die Gemini Interactions API meldet Fehler im Stream als Text-Code (z. B. "not_found", "gateway_timeout").
 * Abbildung auf HTTP-Status, damit Meldungen und der automatische Wechsel zu Ollama gleich bleiben.
 */
export function statusFromErrorCode(code: string): number {
  const c = code.toLowerCase().replace(/^.*[/#]/, '');
  const map: Record<string, number> = {
    invalid_argument: 400,
    failed_precondition: 400,
    unauthenticated: 401,
    permission_denied: 403,
    not_found: 404,
    resource_exhausted: 429,
    rate_limit_exceeded: 429,
    internal: 500,
    unavailable: 503,
    gateway_timeout: 504,
    deadline_exceeded: 504
  };
  return map[c] ?? 500;
}

export function friendlyNetworkError(providerLabel: string, err: unknown): ProviderError {
  if (err instanceof ProviderError) return err;
  const e = err as { name?: string; message?: string; cause?: { code?: string } };
  if (e?.name === 'AbortError') return new ProviderError('Abgebrochen.', 0, 'abort');
  const code = e?.cause?.code ?? '';
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ETIMEDOUT/.test(code) || /fetch failed/i.test(e?.message ?? '')) {
    return new ProviderError(
      `${providerLabel}: Keine Verbindung zum Server. Bitte Internetverbindung (bzw. bei Ollama, ob es läuft) prüfen.`,
      0,
      code || e?.message
    );
  }
  return new ProviderError(`${providerLabel}: ${e?.message ?? String(err)}`);
}
