// 0.99 (Phase 4, Punkt 9): Deutsche Bahn – DB-API v6 (https://v6.db.transport.rest, kostenlos, kein Schlüssel).
// Ehrliche Fehler: Ist die API nicht erreichbar, sagt Jarvis das klar statt zu raten.
import { diffJourney, findSameJourney, mapApiJourney, mapDbfDeparture, type BahnJourney, type BahnWatchStatus } from '../shared/bahn';

const API = 'https://v6.db.transport.rest';
export const BAHN_OFFLINE_TEXT = 'Die Bahn-Daten sind gerade nicht erreichbar. Bitte versuch es in ein paar Minuten noch einmal.';

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

async function apiJson(fetchFn: FetchFn, path: string, timeoutMs = 9000): Promise<any> {
  const res = await fetchFn(API + path, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(BAHN_OFFLINE_TEXT);
  return res.json();
}

export interface BahnStation {
  id: string;
  name: string;
}

/** Station zu einem Namen finden (erster passender Halt) */
export async function bahnLocation(fetchFn: FetchFn, query: string): Promise<BahnStation> {
  const q = query.trim();
  if (q.length < 2) throw new Error('Bitte einen Stationsnamen eingeben.');
  let data: any;
  try {
    data = await apiJson(fetchFn, `/locations?query=${encodeURIComponent(q)}&results=5&stops=true&addresses=false&poi=false`);
  } catch {
    throw new Error(BAHN_OFFLINE_TEXT);
  }
  const list: any[] = Array.isArray(data) ? data : [];
  const stop = list.find((x) => x?.id && (x.type === 'stop' || x.type === 'station')) ?? list.find((x) => x?.id);
  if (!stop) throw new Error(`Die Station „${q}“ habe ich nicht gefunden. Bitte prüfe den Namen.`);
  return { id: String(stop.id), name: String(stop.name ?? q) };
}

/** Rückfall: Direktverbindungen über DBF (dbf.finalrewind.org), wenn die v6-API nicht erreichbar ist */
async function bahnJourneysDbf(fetchFn: FetchFn, from: string, to: string, whenIso = ''): Promise<BahnJourney[]> {
  const res = await fetchFn(`https://dbf.finalrewind.org/${encodeURIComponent(from)}.json?version=3`, {
    signal: AbortSignal.timeout(9000),
    headers: { Accept: 'application/json' }
  });
  if (!res.ok) throw new Error(BAHN_OFFLINE_TEXT);
  const data: any = await res.json();
  const deps: any[] = Array.isArray(data?.departures) ? data.departures : [];
  const when = whenIso && !Number.isNaN(Date.parse(whenIso)) ? new Date(whenIso) : new Date();
  const out: BahnJourney[] = [];
  for (const dep of deps) {
    const j = mapDbfDeparture(dep, from, to, when);
    if (!j) continue;
    // Abfahrt schon lange vorbei (heute) → nächsten Tag annehmen
    if (Date.parse(j.departure) < when.getTime() - 30 * 60_000) {
      const next = new Date(j.departure);
      next.setDate(next.getDate() + 1);
      j.departure = next.toISOString();
      j.id = `${j.departure}|${j.trains.join('-')}|${j.to}`;
    }
    if (Date.parse(j.departure) >= when.getTime() - 5 * 60_000) out.push(j);
  }
  return out.sort((a, b) => a.departure.localeCompare(b.departure)).slice(0, 5);
}

/** Verbindungen suchen (from/to = Namen oder IDs mit fromId/toId). Erst v6-API, sonst DBF-Rückfall. */
export async function bahnJourneys(
  fetchFn: FetchFn,
  from: string,
  to: string,
  whenIso = '',
  ids?: { fromId?: string; toId?: string }
): Promise<BahnJourney[]> {
  try {
    const fromSt = ids?.fromId ? { id: ids.fromId, name: from } : await bahnLocation(fetchFn, from);
    const toSt = ids?.toId ? { id: ids.toId, name: to } : await bahnLocation(fetchFn, to);
    const when = whenIso && !Number.isNaN(Date.parse(whenIso)) ? `&departure=${encodeURIComponent(new Date(whenIso).toISOString())}` : '';
    const data: any = await apiJson(fetchFn, `/journeys?from=${encodeURIComponent(fromSt.id)}&to=${encodeURIComponent(toSt.id)}${when}&results=5&language=de&transfers=3`);
    const raw: any[] = Array.isArray(data?.journeys) ? data.journeys : [];
    return raw.map((j) => mapApiJourney(j, fromSt.name, toSt.name)).filter((j): j is BahnJourney => !!j);
  } catch (e) {
    // Stationsname nicht gefunden ist ein ehrlicher Fehler – kein Rückfall nötig
    if (e instanceof Error && /nicht gefunden|Stationsnamen/.test(e.message)) throw e;
    return bahnJourneysDbf(fetchFn, from, to, whenIso);
  }
}

/**
 * Überwachung einer Fahrt: prüft alle 5 Minuten (nur solange die App läuft) und meldet Änderungen.
 * onAlert bekommt den deutschen Meldungstext + die neue Lage.
 */
export class BahnWatcher {
  private timer: NodeJS.Timeout | null = null;
  private current: BahnJourney | null = null;
  private lastChecked: string | undefined;
  private message: string | undefined;

  constructor(
    private fetchFn: FetchFn,
    private onAlert: (text: string, journey: BahnJourney) => void,
    private log: (...a: unknown[]) => void = () => undefined,
    private intervalMs = 5 * 60_000
  ) {}

  watch(journey: BahnJourney): string {
    this.stop();
    this.current = journey;
    this.lastChecked = new Date().toISOString();
    this.message = `Ich überwache deinen Zug von ${journey.from} nach ${journey.to}. Bei Verspätung, Ausfall oder Gleiswechsel melde ich mich.`;
    this.timer = setInterval(() => void this.check(), this.intervalMs);
    this.timer.unref?.();
    this.log('Bahn-Überwachung gestartet:', journey.from, '→', journey.to);
    return this.message;
  }

  stop(): string {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    const was = !!this.current;
    this.current = null;
    this.message = was ? 'Überwachung beendet.' : 'Es wird gerade keine Fahrt überwacht.';
    return this.message;
  }

  status(): BahnWatchStatus | null {
    if (!this.current) return null;
    return { watching: true, journey: this.current, lastChecked: this.lastChecked, message: this.message };
  }

  /** Eine Prüfung (auch für Tests direkt aufrufbar) */
  async check(): Promise<void> {
    const ref = this.current;
    if (!ref) return;
    try {
      const list = await bahnJourneys(this.fetchFn, ref.from, ref.to, ref.departure, { fromId: ref.fromId, toId: ref.toId });
      this.lastChecked = new Date().toISOString();
      const next = findSameJourney(list, ref);
      if (!next) {
        this.message = 'Die überwachte Fahrt wurde in den aktuellen Daten nicht gefunden – ich prüfe weiter.';
        return;
      }
      const msg = diffJourney(ref, next);
      this.current = next;
      if (msg) {
        this.message = msg;
        this.log('Bahn-Änderung:', msg);
        this.onAlert(msg, next);
      } else {
        this.message = 'Keine Änderung – dein Zug fährt wie geplant.';
      }
      // Fahrt vorbei (Ankunft + 30 Min) → Überwachung ehrlich beenden
      if (Date.parse(next.arrival) + 30 * 60_000 < Date.now()) {
        this.stop();
        this.message = 'Deine Fahrt ist vorbei – Überwachung beendet.';
      }
    } catch (e) {
      this.message = BAHN_OFFLINE_TEXT;
      this.log('Bahn-Prüfung fehlgeschlagen:', e instanceof Error ? e.message : String(e));
    }
  }
}
