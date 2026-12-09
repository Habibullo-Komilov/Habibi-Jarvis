/**
 * API-Rotations-Router für Habibi Jarvis (Phase 5).
 *
 * Reine Logik ohne Electron-Importe: Keys kommen ausschließlich über das
 * `KeySource`-Interface (später der DPAPI-Tresor der App), HTTP läuft über
 * eine injizierbare `FetchFn`, die Zeit über eine injizierbare `Clock`.
 * Dadurch ist das Modul vollständig testbar.
 *
 * Ehrlichkeits-Regeln dieses Moduls:
 * - EIN Account pro Provider. Es gibt bewusst keine Multi-Key-Rotation
 *   (mehrere Keys desselben Anbieters zu rotieren verstößt gegen die
 *   Nutzungsbedingungen der meisten Free-Tiers und riskiert eine Sperre).
 * - Keys werden niemals geloggt und niemals in Fehlermeldungen ausgegeben.
 *   Jede Provider-Fehlermeldung wird durch `redactSecrets` bereinigt.
 * - Die Tageslimits sind Richtwerte der Free-Tiers (Stand der Recherche,
 *   Dezember 2026) und können sich ändern. Sie dienen nur dazu, einen
 *   Anbieter rechtzeitig zu überspringen, statt in ein 429 zu laufen.
 *   Das Quota-Ledger zählt Anfragen, keine Tokens – Token-Limits der
 *   Anbieter werden hier nicht abgebildet.
 */

// ---------------------------------------------------------------------------
// Grundtypen
// ---------------------------------------------------------------------------

export type ProviderId =
  | 'groq'
  | 'openrouter'
  | 'gemini'
  | 'cerebras'
  | 'mistral'
  | 'ollama';

export type TaskProfile = 'planung' | 'chat' | 'code' | 'offline';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** Quelle für API-Keys. In der App: DPAPI-Tresor. In Tests: Fake. */
export interface KeySource {
  /** Liefert den Key des einen Accounts pro Provider oder null. */
  getKey(providerId: ProviderId): Promise<string | null> | string | null;
}

export interface FetchInitLike {
  method: string;
  headers: Record<string, string>;
  body: string;
  signal?: AbortSignal;
}

export interface FetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
  text(): Promise<string>;
}

/** Minimaler Fetch-Vertrag, damit Tests ohne echtes Netzwerk laufen. */
export type FetchFn = (
  url: string,
  init: FetchInitLike,
) => Promise<FetchResponseLike>;

export interface Clock {
  now(): Date;
}

export const systemClock: Clock = { now: () => new Date() };

// ---------------------------------------------------------------------------
// Provider-Konfigurationen
// ---------------------------------------------------------------------------

export interface ProviderConfig {
  id: ProviderId;
  displayName: string;
  /** OpenAI-kompatible Basis-URL (ohne abschließenden Slash). */
  baseUrl: string;
  requiresKey: boolean;
  /**
   * Bekannte Key-Präfixe für die Auto-Erkennung. Mistral-Keys haben kein
   * eindeutiges Präfix – dort bleibt die Liste ehrlich leer.
   */
  keyPrefixes: string[];
  /**
   * Richtwert für das Free-Tier-Tageslimit in Anfragen.
   * null = kein festes Request-Limit bekannt (z. B. tokenbasiert oder lokal).
   */
  dailyLimit: number | null;
  dailyLimitNote: string;
  /** Niedriger = früher in der Standard-Kette. Ollama immer zuletzt. */
  priority: number;
  /** Modell pro Aufgaben-Profil; null = Profil wird nicht bedient. */
  models: Record<TaskProfile, string | null>;
  extraHeaders?: Record<string, string>;
}

export const PROVIDERS: ProviderConfig[] = [
  {
    id: 'groq',
    displayName: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    requiresKey: true,
    keyPrefixes: ['gsk_'],
    dailyLimit: 1000,
    dailyLimitNote:
      'Richtwert: Free-Tier je nach Modell ca. 1.000–14.400 Anfragen/Tag; konservativ 1.000 angesetzt.',
    priority: 1,
    models: {
      planung: 'llama-3.3-70b-versatile',
      chat: 'llama-3.1-8b-instant',
      code: 'llama-3.3-70b-versatile',
      offline: null,
    },
  },
  {
    id: 'openrouter',
    displayName: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    requiresKey: true,
    keyPrefixes: ['sk-or-'],
    dailyLimit: 50,
    dailyLimitNote:
      'Richtwert: :free-Modelle ohne Guthaben ca. 50 Anfragen/Tag, mit mind. 10 $ Guthaben ca. 1.000/Tag.',
    priority: 2,
    models: {
      planung: 'nvidia/nemotron-3-ultra:free',
      chat: 'meta-llama/llama-3.3-70b-instruct:free',
      code: 'deepseek/deepseek-chat-v3-0324:free',
      offline: null,
    },
    extraHeaders: {
      'HTTP-Referer': 'https://habibi-jarvis.local',
      'X-Title': 'Habibi Jarvis',
    },
  },
  {
    id: 'gemini',
    displayName: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    requiresKey: true,
    keyPrefixes: ['AIza'],
    dailyLimit: 1500,
    dailyLimitNote:
      'Richtwert: Free-Tier je nach Flash-Modell ca. 250–1.500 Anfragen/Tag; aktuellen Wert in der AI-Studio-Konsole prüfen.',
    priority: 3,
    models: {
      planung: 'gemini-2.5-flash',
      chat: 'gemini-2.0-flash',
      code: 'gemini-2.5-flash',
      offline: null,
    },
  },
  {
    id: 'cerebras',
    displayName: 'Cerebras',
    baseUrl: 'https://api.cerebras.ai/v1',
    requiresKey: true,
    keyPrefixes: ['csk-'],
    dailyLimit: 14400,
    dailyLimitNote:
      'Richtwert: Free-Tier ist v. a. tokenbegrenzt (ca. 1 Mio. Tokens/Tag); Request-Zahl hier großzügig angesetzt.',
    priority: 4,
    models: {
      planung: 'llama-3.3-70b',
      chat: 'llama3.1-8b',
      code: 'llama-3.3-70b',
      offline: null,
    },
  },
  {
    id: 'mistral',
    displayName: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    requiresKey: true,
    keyPrefixes: [],
    dailyLimit: null,
    dailyLimitNote:
      'Kein festes Request-Tageslimit bekannt (Free-Tier ist tokenbasiert). Optional eigenes Limit über dailyLimitOverrides setzen.',
    priority: 5,
    models: {
      planung: 'mistral-small-latest',
      chat: 'mistral-small-latest',
      code: 'codestral-latest',
      offline: null,
    },
  },
  {
    id: 'ollama',
    displayName: 'Ollama (lokal)',
    baseUrl: 'http://localhost:11434/v1',
    requiresKey: false,
    keyPrefixes: [],
    dailyLimit: null,
    dailyLimitNote: 'Lokal auf dem eigenen Rechner – kein Tageslimit, kein Key.',
    priority: 99,
    models: {
      planung: 'llama3.1:8b',
      chat: 'llama3.1:8b',
      code: 'llama3.1:8b',
      offline: 'llama3.1:8b',
    },
  },
];

export function getProviderConfig(
  id: ProviderId,
  providers: ProviderConfig[] = PROVIDERS,
): ProviderConfig {
  const found = providers.find((p) => p.id === id);
  if (!found) throw new Error(`Unbekannter Anbieter: ${id}`);
  return found;
}

/**
 * Erkennt den Anbieter an einem Key-Präfix (für die Auto-Erkennung beim
 * Einfügen eines Keys). Gibt null zurück, wenn kein Präfix eindeutig passt
 * (z. B. Mistral-Keys ohne Präfix) – dann muss der Nutzer den Anbieter
 * selbst wählen. Der Key selbst wird nirgends gespeichert oder ausgegeben.
 */
export function detectProviderByKey(
  key: string,
  providers: ProviderConfig[] = PROVIDERS,
): ProviderId | null {
  const trimmed = key.trim();
  if (!trimmed) return null;
  for (const provider of providers) {
    for (const prefix of provider.keyPrefixes) {
      if (trimmed.startsWith(prefix)) return provider.id;
    }
  }
  return null;
}

/** Entfernt Secrets (und Bearer-Token) aus einem Text, bevor er angezeigt wird. */
export function redactSecrets(text: string, secrets: string[]): string {
  let out = text;
  for (const secret of secrets) {
    if (secret) out = out.split(secret).join('[KEY ENTFERNT]');
  }
  out = out.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, 'Bearer [KEY ENTFERNT]');
  out = out.replace(/gsk_[A-Za-z0-9]+/g, '[KEY ENTFERNT]');
  out = out.replace(/sk-or-[A-Za-z0-9\-]+/g, '[KEY ENTFERNT]');
  out = out.replace(/AIza[A-Za-z0-9_\-]+/g, '[KEY ENTFERNT]');
  out = out.replace(/csk-[A-Za-z0-9]+/g, '[KEY ENTFERNT]');
  return out;
}

// ---------------------------------------------------------------------------
// Aufgaben-Profile
// ---------------------------------------------------------------------------

export interface TaskProfileInfo {
  id: TaskProfile;
  label: string;
  description: string;
  /** Anbieter-Reihenfolge; Ollama steht immer am Ende. */
  providerOrder: ProviderId[];
}

export const TASK_PROFILES: Record<TaskProfile, TaskProfileInfo> = {
  planung: {
    id: 'planung',
    label: 'Planung',
    description:
      'Größere Denk- und Planungsaufgaben. Bevorzugt OpenRouter mit nvidia/nemotron-3-ultra:free.',
    providerOrder: ['openrouter', 'gemini', 'groq', 'cerebras', 'mistral', 'ollama'],
  },
  chat: {
    id: 'chat',
    label: 'Chat',
    description: 'Schnelle, kurze Antworten im Gespräch.',
    providerOrder: ['groq', 'cerebras', 'gemini', 'openrouter', 'mistral', 'ollama'],
  },
  code: {
    id: 'code',
    label: 'Code',
    description: 'Programmieren, Skripte und technische Hilfe.',
    providerOrder: ['openrouter', 'groq', 'mistral', 'gemini', 'cerebras', 'ollama'],
  },
  offline: {
    id: 'offline',
    label: 'Offline',
    description: 'Nur lokal über Ollama – keine Daten verlassen den Rechner.',
    providerOrder: ['ollama'],
  },
};

/**
 * Baut die Anbieter-Kette für ein Profil. Garantie: Ollama ist – falls
 * enthalten – immer der letzte Eintrag; im Offline-Profil ist Ollama der
 * einzige Eintrag.
 */
export function providerChainForProfile(
  profile: TaskProfile,
  providers: ProviderConfig[] = PROVIDERS,
): ProviderConfig[] {
  if (profile === 'offline') {
    return providers.filter((p) => p.id === 'ollama');
  }
  const order = TASK_PROFILES[profile].providerOrder;
  const byId = new Map(providers.map((p) => [p.id, p]));
  const chain: ProviderConfig[] = [];
  for (const id of order) {
    const cfg = byId.get(id);
    if (cfg && cfg.id !== 'ollama') chain.push(cfg);
  }
  // Anbieter, die nicht in der Profil-Liste stehen, nach Priorität anhängen.
  const rest = providers
    .filter((p) => p.id !== 'ollama' && !chain.some((c) => c.id === p.id))
    .sort((a, b) => a.priority - b.priority);
  chain.push(...rest);
  const ollama = byId.get('ollama');
  if (ollama) chain.push(ollama);
  return chain;
}

// ---------------------------------------------------------------------------
// Quota-Ledger
// ---------------------------------------------------------------------------

/** Datum als Key: Tage -> Anbieter -> Anzahl Anfragen. */
export interface QuotaLedgerData {
  days: Record<string, Partial<Record<ProviderId, number>>>;
}

export interface QuotaStore {
  load(): Promise<QuotaLedgerData | null> | QuotaLedgerData | null;
  save(data: QuotaLedgerData): Promise<void> | void;
}

/** Einfacher Speicher für Tests und als Fallback ohne Persistenz. */
export class MemoryQuotaStore implements QuotaStore {
  private data: QuotaLedgerData | null = null;

  load(): QuotaLedgerData | null {
    return this.data ? structuredClone(this.data) : null;
  }

  save(data: QuotaLedgerData): void {
    this.data = structuredClone(data);
  }
}

/** Lokaler Datumsschlüssel (Ortszeit), z. B. "2026-12-08". */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Nächste Mitternacht in Ortszeit (Zeitpunkt des Quota-Resets). */
export function nextLocalMidnight(date: Date): Date {
  const next = new Date(date);
  next.setHours(24, 0, 0, 0);
  return next;
}

export interface QuotaStatusEntry {
  provider: ProviderId;
  displayName: string;
  usedToday: number;
  /** null = kein festes Tageslimit bekannt. */
  dailyLimit: number | null;
  remaining: number | null;
  exhausted: boolean;
  /** ISO-Zeitpunkt der nächsten Mitternacht (Ortszeit). */
  resetsAt: string;
  note: string;
}

const KEEP_DAYS = 7;

export class QuotaLedger {
  private data: QuotaLedgerData = { days: {} };
  private loaded = false;

  constructor(
    private readonly store: QuotaStore = new MemoryQuotaStore(),
    private readonly clock: Clock = systemClock,
  ) {}

  async init(): Promise<void> {
    if (this.loaded) return;
    const loaded = await this.store.load();
    if (loaded && typeof loaded === 'object' && loaded.days) {
      this.data = loaded;
    }
    this.loaded = true;
    this.prune();
  }

  /** Anzahl der heute (Ortszeit) gezählten Anfragen eines Anbieters. */
  async countToday(provider: ProviderId): Promise<number> {
    await this.init();
    const key = localDateKey(this.clock.now());
    return this.data.days[key]?.[provider] ?? 0;
  }

  /** Zählt eine abgeschickte Anfrage und speichert den Stand. */
  async record(provider: ProviderId): Promise<number> {
    await this.init();
    const key = localDateKey(this.clock.now());
    const day = (this.data.days[key] ??= {});
    day[provider] = (day[provider] ?? 0) + 1;
    this.prune();
    await this.store.save(structuredClone(this.data));
    return day[provider];
  }

  async isExhausted(
    provider: ProviderId,
    dailyLimit: number | null,
  ): Promise<boolean> {
    if (dailyLimit === null) return false;
    return (await this.countToday(provider)) >= dailyLimit;
  }

  async status(
    providers: ProviderConfig[] = PROVIDERS,
    dailyLimitOverrides: Partial<Record<ProviderId, number | null>> = {},
  ): Promise<QuotaStatusEntry[]> {
    await this.init();
    const now = this.clock.now();
    const resetsAt = nextLocalMidnight(now).toISOString();
    const entries: QuotaStatusEntry[] = [];
    for (const provider of providers) {
      const limit =
        provider.id in dailyLimitOverrides
          ? (dailyLimitOverrides[provider.id] ?? null)
          : provider.dailyLimit;
      const used = await this.countToday(provider.id);
      entries.push({
        provider: provider.id,
        displayName: provider.displayName,
        usedToday: used,
        dailyLimit: limit,
        remaining: limit === null ? null : Math.max(0, limit - used),
        exhausted: limit !== null && used >= limit,
        resetsAt,
        note: provider.dailyLimitNote,
      });
    }
    return entries;
  }

  /** Rohdaten (für Tests und die Persistenz-Anbindung in der App). */
  async snapshot(): Promise<QuotaLedgerData> {
    await this.init();
    return structuredClone(this.data);
  }

  private prune(): void {
    const keys = Object.keys(this.data.days).sort();
    while (keys.length > KEEP_DAYS) {
      const oldest = keys.shift();
      if (oldest) delete this.data.days[oldest];
    }
  }
}

/** Ehrliche, kurze Status-Zeile auf Deutsch (für die UI). */
export function formatQuotaStatus(entry: QuotaStatusEntry): string {
  const reset = new Date(entry.resetsAt);
  const resetText = `${localDateKey(reset)} 00:00 Uhr (Ortszeit)`;
  if (entry.dailyLimit === null) {
    return `${entry.displayName}: ${entry.usedToday} Anfragen heute, kein festes Tageslimit bekannt. Zähler startet um Mitternacht Ortszeit neu (${resetText}).`;
  }
  const state = entry.exhausted
    ? 'Tageslimit erreicht – Anbieter wird übersprungen'
    : `${entry.remaining} übrig`;
  return `${entry.displayName}: ${entry.usedToday}/${entry.dailyLimit} Anfragen heute (${state}). Reset um Mitternacht Ortszeit (${resetText}).`;
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

export type AttemptOutcome =
  | 'success'
  | 'http-429'
  | 'http-5xx'
  | 'http-auth'
  | 'http-4xx'
  | 'timeout'
  | 'network'
  | 'bad-response'
  | 'skipped-no-key'
  | 'skipped-invalid-key'
  | 'skipped-quota'
  | 'skipped-no-model';

export interface AttemptRecord {
  provider: ProviderId;
  displayName: string;
  model: string | null;
  outcome: AttemptOutcome;
  statusCode?: number;
  /** Bereinigte, ehrliche Kurzmeldung – enthält niemals einen Key. */
  message: string;
}

export interface ChatRequest {
  profile: TaskProfile;
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  modelOverrides?: Partial<Record<ProviderId, string>>;
}

export type RouterResult =
  | {
      ok: true;
      provider: ProviderId;
      displayName: string;
      model: string;
      content: string;
      attempts: AttemptRecord[];
    }
  | {
      ok: false;
      /** Ehrliche Gesamtmeldung auf Deutsch, ohne Keys. */
      error: string;
      attempts: AttemptRecord[];
    };

export interface ProviderStatus {
  provider: ProviderId;
  displayName: string;
  requiresKey: boolean;
  /** Nur ob ein Key vorhanden ist – niemals der Key selbst. */
  hasKey: boolean;
  keyMarkedInvalid: boolean;
  quota: QuotaStatusEntry;
}

export interface ApiRouterOptions {
  keySource: KeySource;
  fetchFn: FetchFn;
  quotaStore?: QuotaStore;
  clock?: Clock;
  providers?: ProviderConfig[];
  dailyLimitOverrides?: Partial<Record<ProviderId, number | null>>;
  /** Zeitlimit pro Anbieter-Versuch in ms (Standard 60 s). */
  timeoutMs?: number;
}

const DEFAULT_TIMEOUT_MS = 60_000;

export class ApiRouter {
  private readonly keySource: KeySource;
  private readonly fetchFn: FetchFn;
  private readonly clock: Clock;
  private readonly providers: ProviderConfig[];
  private readonly dailyLimitOverrides: Partial<
    Record<ProviderId, number | null>
  >;
  private readonly timeoutMs: number;
  readonly ledger: QuotaLedger;

  /** Anbieter, deren Key mit 401/403 abgelehnt wurde (nur im Speicher). */
  private readonly invalidKeys = new Set<ProviderId>();

  constructor(options: ApiRouterOptions) {
    this.keySource = options.keySource;
    this.fetchFn = options.fetchFn;
    this.clock = options.clock ?? systemClock;
    this.providers = options.providers ?? PROVIDERS;
    this.dailyLimitOverrides = options.dailyLimitOverrides ?? {};
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.ledger = new QuotaLedger(
      options.quotaStore ?? new MemoryQuotaStore(),
      this.clock,
    );
  }

  isKeyMarkedInvalid(provider: ProviderId): boolean {
    return this.invalidKeys.has(provider);
  }

  /** Nach dem Eintragen eines neuen Keys aufrufen. */
  resetInvalidKey(provider: ProviderId): void {
    this.invalidKeys.delete(provider);
  }

  private limitFor(provider: ProviderConfig): number | null {
    return provider.id in this.dailyLimitOverrides
      ? (this.dailyLimitOverrides[provider.id] ?? null)
      : provider.dailyLimit;
  }

  async getStatus(): Promise<ProviderStatus[]> {
    const quota = await this.ledger.status(
      this.providers,
      this.dailyLimitOverrides,
    );
    const status: ProviderStatus[] = [];
    for (const provider of this.providers) {
      let hasKey = !provider.requiresKey;
      if (provider.requiresKey) {
        const key = await this.keySource.getKey(provider.id);
        hasKey = typeof key === 'string' && key.trim().length > 0;
      }
      const quotaEntry = quota.find((q) => q.provider === provider.id);
      status.push({
        provider: provider.id,
        displayName: provider.displayName,
        requiresKey: provider.requiresKey,
        hasKey,
        keyMarkedInvalid: this.invalidKeys.has(provider.id),
        quota: quotaEntry as QuotaStatusEntry,
      });
    }
    return status;
  }

  async chat(request: ChatRequest): Promise<RouterResult> {
    if (!request.messages || request.messages.length === 0) {
      return {
        ok: false,
        error: 'Keine Nachricht angegeben – die Anfrage wurde nicht abgeschickt.',
        attempts: [],
      };
    }

    const chain = providerChainForProfile(request.profile, this.providers);
    const attempts: AttemptRecord[] = [];

    for (const provider of chain) {
      const model =
        request.modelOverrides?.[provider.id] ??
        provider.models[request.profile];
      if (!model) {
        attempts.push({
          provider: provider.id,
          displayName: provider.displayName,
          model: null,
          outcome: 'skipped-no-model',
          message: `${provider.displayName} bedient das Profil „${request.profile}“ nicht.`,
        });
        continue;
      }

      let key: string | null = null;
      if (provider.requiresKey) {
        if (this.invalidKeys.has(provider.id)) {
          attempts.push({
            provider: provider.id,
            displayName: provider.displayName,
            model,
            outcome: 'skipped-invalid-key',
            message: `${provider.displayName}: Key wurde zuvor abgelehnt (401/403) und wird übersprungen, bis ein neuer Key eingetragen wird.`,
          });
          continue;
        }
        key = await this.keySource.getKey(provider.id);
        if (!key || !key.trim()) {
          attempts.push({
            provider: provider.id,
            displayName: provider.displayName,
            model,
            outcome: 'skipped-no-key',
            message: `${provider.displayName}: Kein API-Key hinterlegt.`,
          });
          continue;
        }
      }

      const limit = this.limitFor(provider);
      if (await this.ledger.isExhausted(provider.id, limit)) {
        attempts.push({
          provider: provider.id,
          displayName: provider.displayName,
          model,
          outcome: 'skipped-quota',
          message: `${provider.displayName}: Tageslimit erreicht (${limit} Anfragen). Reset um Mitternacht Ortszeit.`,
        });
        continue;
      }

      const attempt = await this.callProvider(provider, model, key, request);
      attempts.push(attempt.record);

      if (attempt.content !== null) {
        return {
          ok: true,
          provider: provider.id,
          displayName: provider.displayName,
          model,
          content: attempt.content,
          attempts,
        };
      }
      // sonst: Fallback zum nächsten Anbieter in der Kette
    }

    return { ok: false, error: buildFailureMessage(attempts), attempts };
  }

  private async callProvider(
    provider: ProviderConfig,
    model: string,
    key: string | null,
    request: ChatRequest,
  ): Promise<{ record: AttemptRecord; content: string | null }> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(provider.extraHeaders ?? {}),
    };
    if (provider.requiresKey && key) {
      headers['Authorization'] = `Bearer ${key}`;
    }
    const body = JSON.stringify({
      model,
      messages: request.messages,
      ...(request.temperature !== undefined
        ? { temperature: request.temperature }
        : {}),
      ...(request.maxTokens !== undefined
        ? { max_tokens: request.maxTokens }
        : {}),
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: FetchResponseLike;
    try {
      response = await withTimeout(
        this.fetchFn(`${provider.baseUrl}/chat/completions`, {
          method: 'POST',
          headers,
          body,
          signal: controller.signal,
        }),
        this.timeoutMs,
      );
    } catch (err) {
      clearTimeout(timer);
      // Die Anfrage wurde abgeschickt – sie zählt ehrlich im Ledger mit.
      await this.ledger.record(provider.id);
      const isTimeout =
        err instanceof TimeoutError ||
        (err instanceof Error && err.name === 'AbortError');
      return {
        record: {
          provider: provider.id,
          displayName: provider.displayName,
          model,
          outcome: isTimeout ? 'timeout' : 'network',
          message: isTimeout
            ? `${provider.displayName}: Zeitüberschreitung nach ${Math.round(this.timeoutMs / 1000)} s.`
            : `${provider.displayName}: Nicht erreichbar (${safeErrorText(err, key)}).`,
        },
        content: null,
      };
    }
    clearTimeout(timer);
    await this.ledger.record(provider.id);

    if (response.ok) {
      let data: unknown = null;
      try {
        data = await response.json();
      } catch {
        data = null;
      }
      const content = extractContent(data);
      if (content !== null) {
        return {
          record: {
            provider: provider.id,
            displayName: provider.displayName,
            model,
            outcome: 'success',
            statusCode: response.status,
            message: `${provider.displayName} hat geantwortet.`,
          },
          content,
        };
      }
      return {
        record: {
          provider: provider.id,
          displayName: provider.displayName,
          model,
          outcome: 'bad-response',
          statusCode: response.status,
          message: `${provider.displayName}: Antwort ohne verwertbaren Text erhalten.`,
        },
        content: null,
      };
    }

    const providerMessage = await readProviderError(response, key);
    const status = response.status;

    if (status === 401 || status === 403) {
      this.invalidKeys.add(provider.id);
      return {
        record: {
          provider: provider.id,
          displayName: provider.displayName,
          model,
          outcome: 'http-auth',
          statusCode: status,
          message: `${provider.displayName}: Key abgelehnt (${status}). Der Anbieter wird übersprungen, bis ein neuer Key eingetragen wird.${providerMessage}`,
        },
        content: null,
      };
    }
    if (status === 429) {
      return {
        record: {
          provider: provider.id,
          displayName: provider.displayName,
          model,
          outcome: 'http-429',
          statusCode: status,
          message: `${provider.displayName}: Rate-Limit erreicht (429) – nächster Anbieter wird versucht.${providerMessage}`,
        },
        content: null,
      };
    }
    if (status >= 500) {
      return {
        record: {
          provider: provider.id,
          displayName: provider.displayName,
          model,
          outcome: 'http-5xx',
          statusCode: status,
          message: `${provider.displayName}: Serverfehler (${status}) – nächster Anbieter wird versucht.${providerMessage}`,
        },
        content: null,
      };
    }
    return {
      record: {
        provider: provider.id,
        displayName: provider.displayName,
        model,
        outcome: 'http-4xx',
        statusCode: status,
        message: `${provider.displayName}: Anfrage abgelehnt (${status}) – nächster Anbieter wird versucht.${providerMessage}`,
      },
      content: null,
    };
  }
}

// ---------------------------------------------------------------------------
// Hilfsfunktionen
// ---------------------------------------------------------------------------

class TimeoutError extends Error {
  constructor() {
    super('timeout');
    this.name = 'TimeoutError';
  }
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new TimeoutError()), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

function extractContent(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const choices = (data as { choices?: unknown }).choices;
  if (!Array.isArray(choices) || choices.length === 0) return null;
  const message = (choices[0] as { message?: { content?: unknown } })?.message;
  const content = message?.content;
  return typeof content === 'string' && content.length > 0 ? content : null;
}

async function readProviderError(
  response: FetchResponseLike,
  key: string | null,
): Promise<string> {
  let detail = '';
  try {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text) as {
        error?: { message?: unknown } | string;
        message?: unknown;
      };
      const raw =
        typeof parsed.error === 'string'
          ? parsed.error
          : typeof parsed.error?.message === 'string'
            ? parsed.error.message
            : typeof parsed.message === 'string'
              ? parsed.message
              : '';
      detail = raw;
    } catch {
      detail = text;
    }
  } catch {
    detail = '';
  }
  detail = redactSecrets(detail.trim(), key ? [key] : []).slice(0, 200);
  return detail ? ` Anbieter-Meldung: ${detail}` : '';
}

function safeErrorText(err: unknown, key: string | null): string {
  const raw = err instanceof Error ? err.message : String(err);
  return redactSecrets(raw, key ? [key] : []).slice(0, 160);
}

function buildFailureMessage(attempts: AttemptRecord[]): string {
  if (attempts.length === 0) {
    return 'Kein Anbieter verfügbar. Bitte mindestens einen API-Key hinterlegen oder Ollama lokal starten.';
  }
  const lines = attempts.map((a) => `• ${a.message}`);
  const ollamaFailed = attempts.some(
    (a) => a.provider === 'ollama' && a.outcome === 'network',
  );
  const hint = ollamaFailed
    ? ' Tipp: Ollama scheint lokal nicht zu laufen – bitte Ollama starten oder einen Cloud-Anbieter mit Key nutzen.'
    : '';
  return `Alle Anbieter sind fehlgeschlagen oder wurden übersprungen:\n${lines.join('\n')}${hint}`;
}
