// Prüft, ob wirklich Internet da ist – nicht nur, ob ein Netzwerkkabel/WLAN verbunden ist.
// Dazu wird der Google-KI-Server kurz angefragt (ohne Schlüssel, ohne Daten).
// Jede HTTP-Antwort (auch 404) heißt: Internet funktioniert.
import type { FetchFn } from './providers/types';

export const PROBE_URL = 'https://generativelanguage.googleapis.com/';

export function createConnectivity(fetchFn: FetchFn, quickCheck: () => boolean = () => true, ttlMs = 10_000) {
  let cached: { value: boolean; at: number } | null = null;
  let inflight: Promise<boolean> | null = null;

  async function probe(): Promise<boolean> {
    if (!quickCheck()) return false; // Windows meldet: kein Netzwerk
    try {
      await fetchFn(PROBE_URL, { method: 'HEAD', signal: AbortSignal.timeout(3000) });
      return true;
    } catch {
      return false;
    }
  }

  return {
    /** Ergebnis wird kurz zwischengespeichert, damit nicht jede Nachricht eine Extra-Anfrage kostet. */
    async isOnline(force = false): Promise<boolean> {
      if (!force && cached && Date.now() - cached.at < ttlMs) return cached.value;
      inflight ??= probe().then((v) => {
        cached = { value: v, at: Date.now() };
        inflight = null;
        return v;
      });
      return inflight;
    },
    /** Nach Start/Aufwachen: höchstens maxMs aufs Internet warten (WLAN braucht oft ein paar Sekunden). */
    async waitOnline(maxMs = 15_000, stepMs = 1500): Promise<boolean> {
      for (let t = 0; ; t += stepMs) {
        if (await this.isOnline(true)) return true;
        if (t + stepMs > maxMs) return false;
        await new Promise((r) => setTimeout(r, stepMs));
      }
    },
    /** Nach einem Netzwerkfehler sofort als offline merken */
    markOffline() {
      cached = { value: false, at: Date.now() };
    }
  };
}
