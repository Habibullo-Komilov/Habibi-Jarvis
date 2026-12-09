// Kostenlose, OpenAI-kompatible KI-Anbieter (Text) – zusätzlich zu Gemini, Groq, OpenAI und Ollama.
// Quelle: Liste „awesome-freellm-apis“ (github.com/open-free-llm-api, Stand 27.11.2026). Adressen, Modelle und
// Grenzen stammen aus dieser Liste und sind NICHT von uns geprüft – „Verbindung testen“ zeigt, ob es klappt.
// Ohne Schlüssel bleibt jeder Anbieter aus: es wird nichts verschickt.

export type FreeRegion = 'eu' | 'us' | 'cn' | 'other';

export interface FreeProvider {
  id: string;
  label: string;
  /** OpenAI-kompatible Basis-Adresse (…/chat/completions wird angehängt) */
  baseUrl: string;
  /** Seite, auf der man den Schlüssel anlegt */
  keyUrl: string;
  /** Vorschlag; „Modelle laden“ fragt die echte Liste beim Anbieter ab */
  defaultModel: string;
  region: FreeRegion;
  /** bekannte Firma (true) oder kleiner/unbekannter Anbieter (false) */
  known: boolean;
  /** kurze Hinweise: Anmeldung, Grenzen, Besonderheiten */
  note: string;
}

export const FREE_PROVIDERS = [
  {
    id: 'mistral',
    label: 'Mistral AI',
    baseUrl: 'https://api.mistral.ai/v1',
    keyUrl: 'https://console.mistral.ai/api-keys',
    defaultModel: 'mistral-small-latest',
    region: 'eu',
    known: true,
    note: 'Firma aus Frankreich (EU), gutes Deutsch. Ohne Kreditkarte; ca. 1 Anfrage/Sekunde.'
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    keyUrl: 'https://openrouter.ai/workspaces/default/keys',
    defaultModel: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    region: 'us',
    known: true,
    note: 'Viele Gratis-Modelle über einen Schlüssel – nur Modelle mit „:free“ am Ende sind kostenlos.'
  },
  {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    baseUrl: 'https://integrate.api.nvidia.com/v1',
    keyUrl: 'https://build.nvidia.com/settings/api-keys',
    defaultModel: 'z-ai/glm-5.3-flash',
    region: 'us',
    known: true,
    note: 'Sehr viele Modelle; Anmeldung mit Handy-Bestätigung. Bis ca. 40 Anfragen/Minute.'
  },
  {
    id: 'xai',
    label: 'xAI Grok',
    baseUrl: 'https://api.x.ai/v1',
    keyUrl: 'https://console.x.ai/',
    defaultModel: 'grok-2-mini',
    region: 'us',
    known: true,
    note: 'Laut Liste monatliches Gratis-Guthaben; Registrierung nötig.'
  },
  {
    id: 'ollamacloud',
    label: 'Ollama Cloud',
    baseUrl: 'https://ollama.com/v1',
    keyUrl: 'https://ollama.com/settings/keys',
    defaultModel: 'minimax-m3',
    region: 'us',
    known: true,
    note: 'Große Modelle in der Cloud von Ollama; Grenzen pro Sitzung/Woche.'
  },
  {
    id: 'ovh',
    label: 'OVHcloud AI Endpoints',
    baseUrl: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1',
    keyUrl: 'https://www.ovhcloud.com/en/public-cloud/ai-endpoints/catalog/',
    defaultModel: 'qwen3.8-27b',
    region: 'eu',
    known: true,
    note: 'Firma aus Frankreich (EU). Ohne Schlüssel nur ca. 2 Anfragen/Minute.'
  },
  {
    id: 'llm7',
    label: 'LLM7.io',
    baseUrl: 'https://api.llm7.io/v1',
    keyUrl: 'https://token.llm7.io/',
    defaultModel: 'glm-5.3-flash',
    region: 'other',
    known: false,
    note: 'Kleiner Anbieter. Ca. 60 Anfragen/Minute.'
  },
  {
    id: 'kilo',
    label: 'Kilo Code',
    baseUrl: 'https://api.kilo.ai/api/gateway',
    keyUrl: 'https://app.kilo.ai/profile',
    defaultModel: 'recursive/flint-v1.0:free',
    region: 'other',
    known: false,
    note: 'Kleiner Anbieter. Ca. 200 Anfragen/Stunde.'
  },
  {
    id: 'opencodezen',
    label: 'OpenCode Zen',
    baseUrl: 'https://opencode.ai/zen/v1',
    keyUrl: 'https://opencode.ai/auth',
    defaultModel: 'deepseek-v4.1-flash',
    region: 'other',
    known: false,
    note: 'Kleiner Anbieter; Registrierung nötig.'
  },
  {
    id: 'chutes',
    label: 'Chutes.ai',
    baseUrl: 'https://api.chutes.ai/v1',
    keyUrl: 'https://chutes.ai/',
    defaultModel: 'deepseek-ai/DeepSeek-R1',
    region: 'other',
    known: false,
    note: 'Kleiner, gemeinschaftlich betriebener Anbieter.'
  },
  {
    id: 'glhf',
    label: 'Glhf.chat',
    baseUrl: 'https://glhf.chat/api/openai/v1',
    keyUrl: 'https://glhf.chat/',
    defaultModel: 'meta-llama/Meta-Llama-3.1-70B-Instruct',
    region: 'other',
    known: false,
    note: 'Kleiner Anbieter.'
  },
  {
    id: 'aion',
    label: 'Aion Labs',
    baseUrl: 'https://api.aionlabs.ai/v1',
    keyUrl: 'https://www.aionlabs.ai/app/api-keys/',
    defaultModel: 'aion-labs/aion-3.0-mini',
    region: 'other',
    known: false,
    note: 'Kleiner Anbieter. Ca. 15 Anfragen/Minute, 20.000 Wortteile/Tag.'
  },
  {
    id: 'agnes',
    label: 'Agnes AI',
    baseUrl: 'https://apihub.agnes-ai.com/v1',
    keyUrl: 'https://platform.agnes-ai.com/settings/apiKeys',
    defaultModel: 'agnes-3.0-flash',
    region: 'other',
    known: false,
    note: 'Kleiner Anbieter. Ca. 30 Anfragen/Minute.'
  },
  {
    id: 'gonka',
    label: 'Gonka Broker',
    baseUrl: 'https://proxy.gonkabroker.com/v1',
    keyUrl: 'https://app.gonkabroker.com/signup',
    defaultModel: 'zai-org/GLM-5.3-Flash',
    region: 'other',
    known: false,
    note: 'Kleiner Vermittler (Proxy). Ca. 1 Mio. Wortteile/Monat.'
  },
  {
    id: 'modelscope',
    label: 'ModelScope',
    baseUrl: 'https://api-inference.modelscope.cn/v1',
    keyUrl: 'https://modelscope.cn/my/myaccesstoken',
    defaultModel: 'deepseek-ai/DeepSeek-V4.1-Flash',
    region: 'cn',
    known: true,
    note: 'Gehört zu Alibaba; Server in China. Registrierung nötig.'
  },
  {
    id: 'zai',
    label: 'Z AI (Zhipu)',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    keyUrl: 'https://open.bigmodel.cn/usercenter/apikeys',
    defaultModel: 'glm-4.5-air',
    region: 'cn',
    known: true,
    note: 'Server in China. Nur 1 Anfrage gleichzeitig.'
  },
  {
    id: 'siliconflow',
    label: 'SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    keyUrl: 'https://cloud.siliconflow.cn/account/ak',
    defaultModel: 'XingChenAGI/Xing4.0-29B',
    region: 'cn',
    known: false,
    note: 'Server in China.'
  }
] as const satisfies readonly FreeProvider[];

export type FreeProviderId = (typeof FREE_PROVIDERS)[number]['id'];
export const FREE_PROVIDER_IDS = FREE_PROVIDERS.map((p) => p.id) as FreeProviderId[];

export function freeProvider(id: string): FreeProvider | undefined {
  return (FREE_PROVIDERS as readonly FreeProvider[]).find((p) => p.id === id);
}

/**
 * Reihenfolge in der Ausweichkette (nur Anbieter MIT Schlüssel):
 * EU-Firmen zuerst, dann andere bekannte Firmen, dann kleine Anbieter, Server in China zuletzt.
 */
export function fallbackOrder(withKey: string[]): FreeProviderId[] {
  const rank = (p: FreeProvider) => (p.region === 'cn' ? 3 : !p.known ? 2 : p.region === 'eu' ? 0 : 1);
  return (FREE_PROVIDERS as readonly FreeProvider[])
    .filter((p) => withKey.includes(p.id))
    .map((p, i) => ({ p, i }))
    .sort((a, b) => rank(a.p) - rank(b.p) || a.i - b.i)
    .map(({ p }) => p.id as FreeProviderId);
}

/** Datenschutz-Hinweis je Herkunft – steht in den Einstellungen bei jedem Anbieter */
export function privacyNote(p: FreeProvider): string {
  const base = 'Bei Gratis-Angeboten können Eingaben gespeichert oder zum Training genutzt werden – Bedingungen des Anbieters prüfen.';
  if (p.region === 'cn') return `⚠ Server in China. ${base} Für Persönliches nicht empfohlen.`;
  if (!p.known) return `⚠ Kleiner bzw. wenig bekannter Anbieter. ${base}`;
  if (p.region === 'eu') return `Sitz in der EU. ${base}`;
  return base;
}
