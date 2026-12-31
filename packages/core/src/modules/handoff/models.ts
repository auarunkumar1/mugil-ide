import type { ModelSpec } from '../../types.js';
import { VERSION } from '../../branding.js';
import {
  OPENCODE_USER_AGENT,
  fetchOpenCodeProviderNames,
  opencodeBaseUrls,
  resolveOpenCodePlan,
} from './openCode.js';
import {
  modelSupportsThinking,
  modelSupportsTools,
  DEFAULT_OPENAI_MODELS,
  DEFAULT_ANTHROPIC_MODELS,
  type CompletionProvider,
} from '../../config.js';
import {
  inferModelDeveloper,
  localModelPricing,
  makeModelPricing,
  modelSupportsImagesByFamily,
  parseRate,
  providerDisplayName,
  withModelMetadata,
} from './modelMetadata.js';

const CATALOG_VERSION = 'builtin-2026-12';

/** Exact-id lookup only: never borrow a catalog price for a different model. */
export function catalogPricingFor(
  provider: string,
  modelId: string,
): ReturnType<typeof makeModelPricing> | undefined {
  const defaults =
    provider === 'openai'
      ? DEFAULT_OPENAI_MODELS
      : provider === 'anthropic'
        ? DEFAULT_ANTHROPIC_MODELS
        : [];
  const exact = defaults.find((m) => m.id === modelId);
  if (!exact) return undefined;
  return makeModelPricing({
    input: exact.costPerMTokIn,
    output: exact.costPerMTokOut,
    cacheRead: exact.costPerMTokCacheRead,
    cacheWrite: exact.costPerMTokCacheWrite,
    source: 'catalog',
    catalogVersion: CATALOG_VERSION,
    observedAt: new Date().toISOString(),
    note: 'Reviewed built-in catalog; verify with the provider before large runs.',
  });
}

function pricedModel(
  spec: Omit<ModelSpec, 'costPerMTokIn' | 'costPerMTokOut'> & {
    costPerMTokIn?: number;
    costPerMTokOut?: number;
  },
  provider: string,
  pricing: ReturnType<typeof makeModelPricing>,
  options: { isLocal?: boolean; providerLabel?: string } = {},
): ModelSpec {
  return withModelMetadata(
    {
      ...spec,
      costPerMTokIn: pricing.input ?? 0,
      costPerMTokOut: pricing.output ?? 0,
      ...(pricing.cacheRead !== undefined ? { costPerMTokCacheRead: pricing.cacheRead } : {}),
      ...(pricing.cacheWrite !== undefined ? { costPerMTokCacheWrite: pricing.cacheWrite } : {}),
      pricing,
    },
    provider,
    { ...options, providerLabel: options.providerLabel ?? providerDisplayName(provider) },
  );
}

export interface FetchModelsOptions {
  provider: CompletionProvider;
  apiKey?: string;
  baseUrl?: string;
  /** Cloudflare account id (its model catalog lives under /accounts/{id}). */
  accountId?: string;
  timeoutMs?: number;
  /** Cache duration in milliseconds (defaults to MUGIL_IDE_MODELS_CACHE_TTL or 60,000ms). */
  cacheTtlMs?: number;
  /** Bypass the in-memory list cache (manual refresh from the model picker). */
  refresh?: boolean;
}

/** In-memory cache of fetched models per provider+endpoint to avoid slow redundant network probes. */
const modelsCache = new Map<string, { models: ModelSpec[]; timestamp: number }>();
export const DEFAULT_MODELS_CACHE_TTL_MS = 60_000; // 1 minute

const subscriptionCache = new Map<string, { isGo: boolean; timestamp: number }>();
export const SUBSCRIPTION_CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function clearSubscriptionCache(): void {
  subscriptionCache.clear();
}

/**
 * Detects whether the user's OpenCode API key is subscribed to OpenCode Go.
 * Uses resolveOpenCodePlan against GET /inference/go/v1/usage.
 */
export async function detectOpenCodeSubscription(
  apiKey?: string,
  timeoutMs = 3000,
): Promise<boolean> {
  if (!apiKey) return false;
  try {
    const res = await resolveOpenCodePlan(apiKey, undefined, timeoutMs);
    return res.plan === 'go';
  } catch {
    return false;
  }
}

export interface DiscoveredImageModel {
  id: string;
  name: string;
  outputModalities?: string[];
  supportsImageGen?: boolean;
  isMoe?: boolean;
  source: 'catalog';
}

export interface ProviderImageCatalog {
  provider: string;
  /** Models explicitly advertised by the provider catalog as image-generation capable. */
  imageModels: DiscoveredImageModel[];
  /** All models returned by the provider endpoint (used when modality metadata is absent). */
  allModels: DiscoveredImageModel[];
  /** True if at least one live catalog endpoint responded successfully. */
  catalogChecked: boolean;
  /** Optional error/note if the provider catalog could not be queried. */
  catalogError?: string;
}

function extractOutputModalities(raw: Record<string, unknown>): string[] | undefined {
  const arch = raw.architecture as Record<string, unknown> | undefined;
  const candidate = Array.isArray(raw.output_modalities)
    ? raw.output_modalities
    : Array.isArray(arch?.output_modalities)
      ? arch.output_modalities
      : undefined;
  if (!candidate) return undefined;
  const cleaned = candidate.filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
  return cleaned.length > 0 ? cleaned.map((v) => v.toLowerCase().trim()) : undefined;
}

/**
 * Checks only explicit catalog metadata reported by the provider API.
 * Returns `true` when the catalog advertises image generation, or `undefined`
 * when the provider does not expose modality metadata (so the UI prompts the
 * user to confirm capability rather than relying on a hardcoded model list).
 */
function detectImageGenFromCatalog(raw: Record<string, unknown>): boolean | undefined {
  const outMods = extractOutputModalities(raw);
  if (outMods) return outMods.includes('image');
  const rawType = typeof raw.type === 'string' ? raw.type.toLowerCase() : '';
  if (rawType === 'image' || rawType === 'image_generation' || rawType === 'image-generation') {
    return true;
  }
  const caps = raw.capabilities as Record<string, unknown> | undefined;
  const imgGenCap = caps?.image_generation as Record<string, unknown> | undefined;
  if (typeof imgGenCap?.supported === 'boolean') return imgGenCap.supported;
  if (typeof caps?.image_generation === 'boolean') return caps.image_generation;
  const task = raw.task as Record<string, unknown> | undefined;
  const taskName = typeof task?.name === 'string' ? task.name : '';
  if (/text[-_ ]to[-_ ]image|image[-_ ]gen/i.test(taskName)) return true;
  return undefined;
}

/** Detects MoE architecture hints solely from live catalog metadata/identifier. */
function detectMoeFromCatalog(raw: Record<string, unknown>): boolean | undefined {
  const arch = raw.architecture as Record<string, unknown> | undefined;
  const hay = [
    typeof raw.id === 'string' ? raw.id : '',
    typeof raw.name === 'string' ? raw.name : '',
    typeof raw.description === 'string' ? raw.description : '',
    typeof arch?.modality === 'string' ? arch.modality : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (/\bmoe\b|mixture[-_ ]of[-_ ](?:experts|transformers)|\b\d+b[-_ ]?a\d+b\b/i.test(hay)) {
    return true;
  }
  return undefined;
}

export function clearModelsCache(): void {
  modelsCache.clear();
}

/**
 * Fetches the available models directly from the provider endpoint.
 * Works with OpenRouter, OpenAI, Anthropic, Ollama, LM Studio, and generic local OpenAI endpoints.
 */
export async function fetchProviderModels(options: FetchModelsOptions): Promise<ModelSpec[]> {
  const { provider, apiKey, baseUrl, timeoutMs = 4000 } = options;
  const envTtl =
    typeof process !== 'undefined' && process.env?.MUGIL_IDE_MODELS_CACHE_TTL
      ? Number(process.env.MUGIL_IDE_MODELS_CACHE_TTL)
      : undefined;
  const effectiveTtl =
    options.cacheTtlMs ??
    (envTtl !== undefined && !isNaN(envTtl) ? envTtl : DEFAULT_MODELS_CACHE_TTL_MS);
  const cacheKey = `${provider}:${baseUrl || 'default'}:${options.accountId || ''}:${apiKey ? 'auth' : 'noauth'}`;
  const cached = modelsCache.get(cacheKey);
  if (!options.refresh && cached && Date.now() - cached.timestamp < effectiveTtl) {
    return cached.models;
  }

  try {
    if (provider === 'openrouter') {
      const url = `${baseUrl || 'https://openrouter.ai/api/v1'}/models`;
      const res = await fetch(url, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            id: string;
            name?: string;
            context_length?: number;
            pricing?: {
              prompt?: string;
              completion?: string;
              input_cache_read?: string;
              input_cache_write?: string;
            };
            top_provider?: {
              max_completion_tokens?: number;
              is_moderated?: boolean;
            };
            supported_parameters?: string[];
            architecture?: { input_modalities?: string[]; output_modalities?: string[]; modality?: string };
            description?: string;
          }>;
        };
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          const observedAt = new Date().toISOString();
          const list: ModelSpec[] = json.data.map((m) => {
            // OpenRouter prices are USD per token in decimal strings. Missing
            // price fields mean unknown, not free; no cache rate is invented.
            const costIn = parseRate(m.pricing?.prompt, 1_000_000);
            const costOut = parseRate(m.pricing?.completion, 1_000_000);
            const cacheIn = parseRate(m.pricing?.input_cache_read, 1_000_000);
            const cacheWrite = parseRate(m.pricing?.input_cache_write, 1_000_000);
            const hasPrice = costIn !== undefined || costOut !== undefined;
            const pricing = makeModelPricing({
              input: costIn,
              output: costOut,
              cacheRead: cacheIn,
              cacheWrite,
              source: hasPrice ? 'provider_api' : 'unknown',
              observedAt: hasPrice ? observedAt : undefined,
              note: hasPrice ? undefined : 'OpenRouter did not return pricing for this model.',
            });
            const outRate = costOut ?? 0;
            const tier: ModelSpec['tier'] =
              outRate > 5 ? 'smart' : outRate > 0.5 ? 'standard' : 'cheap';
            const hasReasoning =
              Array.isArray(m.supported_parameters) &&
              (m.supported_parameters.includes('reasoning') ||
                m.supported_parameters.includes('include_reasoning'));
            const modalities = m.architecture?.input_modalities;
            const rawMeta = m as unknown as Record<string, unknown>;
            const outputModalities = extractOutputModalities(rawMeta);
            return pricedModel(
              {
                id: m.id,
                name: m.name,
                tier,
                contextWindow: m.context_length || 128000,
                maxOutputTokens: m.top_provider?.max_completion_tokens,
                supportsThinking: hasReasoning || modelSupportsThinking(m.id),
                supportsTools: Array.isArray(m.supported_parameters)
                  ? m.supported_parameters.includes('tools')
                  : modelSupportsTools(m.id),
                supportsImages: Array.isArray(modalities)
                  ? modalities.includes('image')
                  : modelSupportsImagesByFamily(m.id),
                outputModalities,
                supportsImageGen: detectImageGenFromCatalog(rawMeta),
                isMoe: detectMoeFromCatalog(rawMeta),
                developer: inferModelDeveloper(m.id),
              },
              'openrouter',
              pricing,
              { providerLabel: 'OpenRouter' },
            );
          });
          modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
          return list;
        }
      }
    }

    if (provider === 'opencode') {
      const isExplicitGo = /\/inference\/go$/.test((baseUrl || '').replace(/\/+$/, ''));
      const isExplicitZen =
        Boolean(baseUrl) &&
        !isExplicitGo &&
        (baseUrl!.includes('/zen') || (baseUrl!.includes('/inference') && !baseUrl!.includes('/go')));
      let isGo = isExplicitGo;
      if (!isExplicitGo && !isExplicitZen && apiKey) {
        isGo = await detectOpenCodeSubscription(apiKey, Math.min(timeoutMs, 2500));
      }
      const url = isGo
        ? 'https://opencode.ai/inference/go/v1/models'
        : opencodeBaseUrls(baseUrl).models;
      const isConsoleOrGo = isGo || /\/inference(\/go)?$/.test((baseUrl || '').replace(/\/+$/, ''));
      const [res, providerNames] = await Promise.all([
        fetch(url, {
          headers: {
            'User-Agent': isConsoleOrGo ? `mugil-ide/${VERSION}` : OPENCODE_USER_AGENT,
            ...(apiKey ? { Authorization: `Bearer ${apiKey}` } : {}),
          },
          signal: AbortSignal.timeout(timeoutMs),
        }),
        // The inference list says which models exist; the Console models list
        // says what the workspace's provider is actually called. If that call
        // is unavailable, labels fall back to the plan name below.
        fetchOpenCodeProviderNames(apiKey, timeoutMs, isGo ? 'go' : 'zen'),
      ]);
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            id: string;
            name?: string;
            type?: string;
            api?:
              | string
              | {
                  messages?: boolean | string;
                  responses?: boolean | string;
                  chat_completions?: boolean | string;
                };
            context_length?: number;
            limit?: { context?: number; output?: number };
            cost?: {
              text?: {
                input?: { price?: number; cache?: { read?: number; write?: number } };
                output?: { price?: number };
              };
            };
            capabilities?: {
              tools?: { supported?: boolean };
              reasoning?: { supported?: boolean; max_budget?: number };
            };
            go?: unknown;
          }>;
        };
        if (json.data && json.data.length > 0) {
          const fallbackProviderLabel = isGo ? 'OpenCode Go' : 'OpenCode Zen';
          const defaultApiProviderName = (isGo ? providerNames.go : providerNames.zen) || '';
          const list: ModelSpec[] = json.data
            .filter((m) => {
              if (m.type && m.type !== 'chat') return false;
              return true;
            })
            .map((m) => {
              const ctx = m.limit?.context || m.context_length || 128000;
              const maxOutput = m.limit?.output;
              const costIn = parseRate(m.cost?.text?.input?.price);
              const costOut = parseRate(m.cost?.text?.output?.price);
              const cacheIn = parseRate(m.cost?.text?.input?.cache?.read);
              const cacheWrite = parseRate(m.cost?.text?.input?.cache?.write);
              const hasPrice = costIn !== undefined || costOut !== undefined;
              const pricing = makeModelPricing({
                input: costIn,
                output: costOut,
                cacheRead: cacheIn,
                cacheWrite,
                source: hasPrice ? 'provider_api' : 'unknown',
                observedAt: hasPrice ? new Date().toISOString() : undefined,
                note: hasPrice ? undefined : 'OpenCode did not return pricing for this model.',
              });
              const outRate = costOut ?? 0;
              const tier: ModelSpec['tier'] = hasPrice
                ? outRate > 5
                  ? 'smart'
                  : outRate > 0.5
                    ? 'standard'
                    : 'cheap'
                : 'standard';

              let protocol: ModelSpec['protocol'] = undefined;
              if (typeof m.api === 'string') {
                if (m.api.includes('response')) protocol = 'responses';
                else if (m.api.includes('message')) protocol = 'messages';
                else if (m.api.includes('chat')) protocol = 'chat';
              } else if (m.api && typeof m.api === 'object') {
                if (m.api.responses) protocol = 'responses';
                else if (m.api.messages) protocol = 'messages';
                else if (m.api.chat_completions) protocol = 'chat';
              }
              if (!protocol) {
                if (/^(gpt|codex)/.test(m.id)) {
                  protocol = 'responses';
                } else if (/^claude/.test(m.id)) {
                  protocol = 'messages';
                } else {
                  protocol = 'chat';
                }
              }

              const rawMeta = m as unknown as Record<string, unknown>;
              return pricedModel(
                {
                  id: m.id,
                  name: m.name,
                  tier,
                  contextWindow: ctx,
                  maxOutputTokens: maxOutput,
                  protocol,
                  supportsThinking:
                    m.capabilities?.reasoning?.supported !== undefined
                      ? m.capabilities.reasoning.supported
                      : modelSupportsThinking(m.id),
                  supportsTools:
                    m.capabilities?.tools?.supported !== undefined
                      ? m.capabilities.tools.supported
                      : modelSupportsTools(m.id),
                  outputModalities: extractOutputModalities(rawMeta),
                  supportsImageGen: detectImageGenFromCatalog(rawMeta),
                  isMoe: detectMoeFromCatalog(rawMeta),
                  developer: inferModelDeveloper(m.id),
                  isGo,
                },
                'opencode',
                pricing,
                {
                  providerLabel:
                    providerNames.byModel[m.id] || defaultApiProviderName || fallbackProviderLabel,
                },
              );
            });
          if (isGo) {
            const GO_ORDER: Record<string, number> = {
              'deepseek-v4.1-flash': 100,
              'claude-haiku-5-5': 95,
              'beam-free': 90,
              'hy4-flash-free': 85,
              'qwen4-max': 80,
              'deepseek-v4-pro': 75,
              'grok-4.7': 70,
              'gemini-4-argon': 65,
              'longcat-2.5-free': 60,
              'iceman-contributor-free': 55,
            };
            list.sort((a, b) => (GO_ORDER[b.id] || 0) - (GO_ORDER[a.id] || 0));
          }
          modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
          return list;
        }
      }
    }

    if (provider === 'ollama') {
      const ep = baseUrl || 'http://localhost:11434/v1';
      const endpointsToTry = [
        ep,
        ep.includes('localhost')
          ? ep.replace('localhost', '127.0.0.1')
          : ep.replace('127.0.0.1', 'localhost'),
      ];

      for (const currentEp of endpointsToTry) {
        // 1. Try standard OpenAI /v1/models endpoint
        try {
          const res = await fetch(`${currentEp.replace(/\/+$/, '')}/models`, {
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (res.ok) {
            const json = (await res.json()) as { data?: Array<{ id: string }> };
            if (json.data && Array.isArray(json.data) && json.data.length > 0) {
              const list: ModelSpec[] = json.data.map((m) =>
                pricedModel(
                  {
                    id: m.id,
                    tier: 'standard',
                    contextWindow: 128000,
                    supportsThinking: modelSupportsThinking(m.id),
                    supportsTools: modelSupportsTools(m.id),
                    developer: inferModelDeveloper(m.id),
                  },
                  'ollama',
                  localModelPricing(),
                  { isLocal: true, providerLabel: 'Ollama (Local)' },
                ),
              );
              modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
              return list;
            }
          }
        } catch {
          // try native tags
        }

        // 2. Try native Ollama /api/tags endpoint
        try {
          const origin = currentEp.replace(/\/v1\/?$/, '').replace(/\/+$/, '');
          const nativeRes = await fetch(`${origin}/api/tags`, {
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (nativeRes.ok) {
            const json = (await nativeRes.json()) as {
              models?: Array<{ name?: string; model?: string; id?: string }>;
            };
            if (json.models && Array.isArray(json.models) && json.models.length > 0) {
              const list: ModelSpec[] = json.models
                .map((m) => m.name || m.model || m.id)
                .filter((name): name is string => Boolean(name && typeof name === 'string'))
                .map((name) =>
                  pricedModel(
                    {
                      id: name,
                      tier: 'standard',
                      contextWindow: 128000,
                      supportsThinking: modelSupportsThinking(name),
                      supportsTools: modelSupportsTools(name),
                      developer: inferModelDeveloper(name),
                    },
                    'ollama',
                    localModelPricing(),
                    { isLocal: true, providerLabel: 'Ollama (Local)' },
                  ),
                );
              if (list.length > 0) {
                modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
                return list;
              }
            }
          }
        } catch {
          // continue loop
        }
      }
    }

    if (
      provider === 'lmstudio' ||
      provider === 'local' ||
      provider === 'openai' ||
      provider === 'llamacpp' ||
      provider === 'custom'
    ) {
      if (provider === 'custom' && !baseUrl) return [];
      const ep =
        provider === 'lmstudio'
          ? baseUrl || 'http://localhost:1234/v1'
          : provider === 'llamacpp'
            ? baseUrl || 'http://127.0.0.1:8080/v1'
            : provider === 'local'
              ? baseUrl || 'http://localhost:8000/v1'
              : provider === 'custom'
                ? String(baseUrl).replace(/\/+$/, '')
                : baseUrl || 'https://api.openai.com/v1';

      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const res = await fetch(`${ep}/models`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: Array<Record<string, unknown> & { id: string }> };
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          const isLocalProvider =
            ['lmstudio', 'local', 'llamacpp'].includes(provider) ||
            (provider === 'custom' && /^(https?:\/\/)?(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0)(:|\/|$)/i.test(ep));
          const list: ModelSpec[] = json.data.map((m) => {
            const pricing = isLocalProvider
              ? localModelPricing()
              : provider === 'custom'
                ? makeModelPricing({
                    source: 'unknown',
                    note: 'Custom provider /models does not include pricing.',
                  })
                : (catalogPricingFor(provider, m.id) ??
                  makeModelPricing({
                    source: 'unknown',
                    note: `${providerDisplayName(provider)} /models does not include pricing and this model has no reviewed catalog entry.`,
                  }));
            return pricedModel(
              {
                id: m.id,
                tier:
                  m.id.includes('mini') || m.id.includes('small')
                    ? 'cheap'
                    : m.id.includes('o1') || m.id.includes('o3') || m.id.includes('r1')
                      ? 'smart'
                      : 'standard',
                contextWindow: 128000,
                supportsThinking: modelSupportsThinking(m.id),
                supportsTools: modelSupportsTools(m.id),
                supportsImages: modelSupportsImagesByFamily(m.id),
                outputModalities: extractOutputModalities(m),
                supportsImageGen: detectImageGenFromCatalog(m),
                isMoe: detectMoeFromCatalog(m),
                developer: inferModelDeveloper(m.id),
              },
              provider,
              pricing,
              { isLocal: isLocalProvider },
            );
          });
          modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
          return list;
        }
      }
    }

    if (provider === 'anthropic') {
      const ep = baseUrl || 'https://api.anthropic.com';
      if (apiKey) {
        const res = await fetch(`${ep}/v1/models`, {
          headers: {
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (res.ok) {
          const json = (await res.json()) as {
            data?: Array<{ id: string; display_name?: string }>;
          };
          if (json.data && Array.isArray(json.data) && json.data.length > 0) {
            const list: ModelSpec[] = json.data.map((m) => {
              const pricing =
                catalogPricingFor('anthropic', m.id) ??
                makeModelPricing({
                  source: 'unknown',
                  note: 'Anthropic /v1/models does not include pricing; no reviewed catalog entry matches this exact id.',
                });
              return pricedModel(
                {
                  id: m.id,
                  name: m.display_name,
                  tier: m.id.includes('haiku') ? 'cheap' : 'smart',
                  contextWindow: 200000,
                  supportsThinking: modelSupportsThinking(m.id),
                  supportsTools: modelSupportsTools(m.id),
                  supportsImages: true,
                  developer: 'Anthropic',
                },
                'anthropic',
                pricing,
                { providerLabel: 'Anthropic' },
              );
            });
            modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
            return list;
          }
        }
      }
    }

    // Vercel AI Gateway — OpenAI-compatible /v1/models. Model ids are
    // namespaced (`creator/model`) and the catalog carries real pricing and
    // context windows, so prefer those over the substring heuristics.
    if (provider === 'vercel') {
      const ep = baseUrl || 'https://ai-gateway.vercel.sh/v1';
      if (apiKey) {
        try {
          const res = await fetch(`${ep}/models`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              data?: Array<
                Record<string, unknown> & {
                  id: string;
                  context_window?: number;
                  supported_parameters?: string[];
                  pricing?: { input?: string; output?: string };
                }
              >;
            };
            if (json.data && Array.isArray(json.data) && json.data.length > 0) {
              // The catalog prices per token in decimal strings — convert to per-MTok.
              const list: ModelSpec[] = json.data.map((m) => {
                const id = m.id.toLowerCase();
                const input = parseRate(m.pricing?.input, 1_000_000);
                const output = parseRate(m.pricing?.output, 1_000_000);
                const hasPrice = input !== undefined || output !== undefined;
                return pricedModel(
                  {
                    id: m.id,
                    tier:
                      id.includes('mini') ||
                      id.includes('small') ||
                      id.includes('flash') ||
                      id.includes('haiku')
                        ? 'cheap'
                        : id.includes('r1') || id.includes('thinking')
                          ? 'smart'
                          : 'standard',
                    contextWindow: m.context_window ?? 128000,
                    supportsThinking:
                      modelSupportsThinking(m.id) ||
                      (m.supported_parameters ?? []).includes('reasoning'),
                    supportsTools: modelSupportsTools(m.id),
                    supportsImages: modelSupportsImagesByFamily(m.id),
                    outputModalities: extractOutputModalities(m),
                    supportsImageGen: detectImageGenFromCatalog(m),
                    isMoe: detectMoeFromCatalog(m),
                    developer: inferModelDeveloper(m.id),
                  },
                  'vercel',
                  makeModelPricing({
                    input,
                    output,
                    source: hasPrice ? 'provider_api' : 'unknown',
                    observedAt: hasPrice ? new Date().toISOString() : undefined,
                    note: hasPrice ? undefined : 'Vercel AI Gateway did not return pricing for this model.',
                  }),
                  { providerLabel: 'Vercel AI Gateway' },
                );
              });
              modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
              return list;
            }
          }
        } catch {
          // fall through to curated list
        }
      }
    }

    // Cloudflare Workers AI — OpenAI-compatible /ai/v1/models
    if (provider === 'cloudflare') {
      const ep = baseUrl || 'https://api.cloudflare.com/client/v4';
      const accountId = options.accountId ?? options.baseUrl?.match(/accounts\/([^/]+)/)?.[1];
      if (apiKey && accountId) {
        try {
          const res = await fetch(`${ep}/accounts/${accountId}/ai/models/search`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              result?: Array<Record<string, unknown> & { id: string; name?: string }>;
            };
            if (json.result && Array.isArray(json.result) && json.result.length > 0) {
              const list: ModelSpec[] = json.result.map((m) =>
                pricedModel(
                  {
                    id: m.id,
                    name: m.name,
                    tier: 'standard',
                    contextWindow: 128000,
                    supportsThinking: modelSupportsThinking(m.id),
                    supportsTools: modelSupportsTools(m.id),
                    outputModalities: extractOutputModalities(m),
                    supportsImageGen: detectImageGenFromCatalog(m),
                    isMoe: detectMoeFromCatalog(m),
                    developer: inferModelDeveloper(m.id),
                  },
                  'cloudflare',
                  makeModelPricing({
                    source: 'unknown',
                    note: 'Cloudflare Workers AI /models/search does not include pricing.',
                  }),
                  { providerLabel: 'Cloudflare Workers AI' },
                ),
              );
              modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
              return list;
            }
          }
        } catch {
          // fall through to curated list
        }
      }
    }

    // Together AI — OpenAI-compatible /v1/models
    if (provider === 'together') {
      const ep = baseUrl || 'https://api.together.xyz/v1';
      if (apiKey) {
        try {
          const res = await fetch(`${ep}/models`, {
            headers: { Authorization: `Bearer ${apiKey}` },
            signal: AbortSignal.timeout(timeoutMs),
          });
          if (res.ok) {
            const json = (await res.json()) as {
              data?: Array<Record<string, unknown> & { id: string; display_name?: string }>;
            };
            if (json.data && Array.isArray(json.data) && json.data.length > 0) {
              const list: ModelSpec[] = json.data.map((m) =>
                pricedModel(
                  {
                    id: m.id,
                    name: m.display_name,
                    tier:
                      m.id.includes('turbo') || m.id.includes('small')
                        ? 'cheap'
                        : m.id.includes('r1') || m.id.includes('qwq')
                          ? 'smart'
                          : 'standard',
                    contextWindow: 128000,
                    supportsThinking: modelSupportsThinking(m.id),
                    supportsTools: modelSupportsTools(m.id),
                    outputModalities: extractOutputModalities(m),
                    supportsImageGen: detectImageGenFromCatalog(m),
                    isMoe: detectMoeFromCatalog(m),
                    developer: inferModelDeveloper(m.id),
                  },
                  'together',
                  makeModelPricing({
                    source: 'unknown',
                    note: 'Together AI /models does not include pricing.',
                  }),
                  { providerLabel: 'Together AI' },
                ),
              );
              modelsCache.set(cacheKey, { models: list, timestamp: Date.now() });
              return list;
            }
          }
        } catch {
          // fall through to curated list
        }
      }
    }
  } catch {
    // Network probe failed or timed out — return empty list
  }

  return [];
}

export interface FetchImageModelsOptions {
  provider: string;
  apiKey?: string;
  baseUrl?: string;
  accountId?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Dynamically inspects a provider's live API model catalog for image-generation
 * capability without relying on any hardcoded list of model IDs.
 */
export async function fetchImageModelsFromProvider(
  options: FetchImageModelsOptions,
): Promise<ProviderImageCatalog> {
  const provider = options.provider.trim().toLowerCase();
  const timeoutMs = options.timeoutMs ?? 4500;
  const fetchImpl = options.fetchFn ?? globalThis.fetch;

  if (provider === 'mock') {
    const mockModel: DiscoveredImageModel = {
      id: 'mock-svg',
      name: 'Vector SVG Generator',
      outputModalities: ['image'],
      supportsImageGen: true,
      source: 'catalog',
    };
    return {
      provider,
      imageModels: [mockModel],
      allModels: [mockModel],
      catalogChecked: true,
    };
  }

  const imageMap = new Map<string, DiscoveredImageModel>();
  const allMap = new Map<string, DiscoveredImageModel>();
  let catalogChecked = false;
  let lastError = '';

  const record = (raw: Record<string, unknown>, forceImageCapable = false) => {
    const id = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!id) return;
    const name =
      (typeof raw.name === 'string' && raw.name.trim()) ||
      (typeof raw.display_name === 'string' && raw.display_name.trim()) ||
      id;
    const outputModalities = extractOutputModalities(raw);
    const supportsImageGen = forceImageCapable ? true : detectImageGenFromCatalog(raw);
    const isMoe = detectMoeFromCatalog(raw);
    const entry: DiscoveredImageModel = {
      id,
      name,
      ...(outputModalities ? { outputModalities } : {}),
      ...(supportsImageGen !== undefined ? { supportsImageGen } : {}),
      ...(isMoe ? { isMoe } : {}),
      source: 'catalog',
    };
    const existing = allMap.get(id);
    if (!existing || (entry.supportsImageGen && !existing.supportsImageGen)) {
      allMap.set(id, entry);
    }
    if (entry.supportsImageGen === true) {
      const imgExisting = imageMap.get(id);
      if (!imgExisting || (entry.isMoe && !imgExisting.isMoe)) {
        imageMap.set(id, entry);
      }
    }
  };

  try {
    if (provider === 'pollinations') {
      const url = options.baseUrl || 'https://image.pollinations.ai/models';
      const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) {
        catalogChecked = true;
        const json = await res.json();
        const items = Array.isArray(json)
          ? json
          : Array.isArray((json as Record<string, unknown>)?.data)
            ? ((json as Record<string, unknown>).data as unknown[])
            : [];
        for (const item of items) {
          if (typeof item === 'string' && item.trim()) {
            record({ id: item.trim(), name: item.trim() }, true);
          } else if (item && typeof item === 'object') {
            record(item as Record<string, unknown>, true);
          }
        }
      } else {
        lastError = `HTTP ${res.status} ${res.statusText}`.trim();
      }
    } else if (provider === 'openrouter') {
      if (!options.apiKey) {
        return {
          provider,
          imageModels: [],
          allModels: [],
          catalogChecked: false,
          catalogError: 'OPENROUTER_API_KEY is not set',
        };
      }
      const base = (options.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/+$/, '');
      const headers = { Authorization: `Bearer ${options.apiKey}` };
      const [imgRes, modelsRes] = await Promise.allSettled([
        fetchImpl(`${base}/images/models`, { headers, signal: AbortSignal.timeout(timeoutMs) }),
        fetchImpl(`${base}/models`, { headers, signal: AbortSignal.timeout(timeoutMs) }),
      ]);
      if (imgRes.status === 'fulfilled' && imgRes.value.ok) {
        catalogChecked = true;
        const json = (await imgRes.value.json()) as { data?: Array<Record<string, unknown>> };
        if (Array.isArray(json.data)) {
          for (const m of json.data) record(m, true);
        }
      } else if (imgRes.status === 'fulfilled' && !imgRes.value.ok) {
        lastError = `images/models HTTP ${imgRes.value.status}`;
      }
      if (modelsRes.status === 'fulfilled' && modelsRes.value.ok) {
        catalogChecked = true;
        const json = (await modelsRes.value.json()) as { data?: Array<Record<string, unknown>> };
        if (Array.isArray(json.data)) {
          for (const m of json.data) record(m, false);
        }
      } else if (modelsRes.status === 'fulfilled' && !modelsRes.value.ok && !catalogChecked) {
        lastError = `models HTTP ${modelsRes.value.status}`;
      }
    } else if (provider === 'openai' || provider === 'together' || provider === 'vercel' || provider === 'custom') {
      if (provider !== 'custom' && !options.apiKey) {
        return {
          provider,
          imageModels: [],
          allModels: [],
          catalogChecked: false,
          catalogError: `${provider.toUpperCase()} API key is not set`,
        };
      }
      if (provider === 'custom' && !options.baseUrl) {
        return {
          provider,
          imageModels: [],
          allModels: [],
          catalogChecked: false,
          catalogError: 'CUSTOM_BASE_URL is not set',
        };
      }
      const defaultBase =
        provider === 'openai'
          ? 'https://api.openai.com/v1'
          : provider === 'together'
            ? 'https://api.together.xyz/v1'
            : 'https://ai-gateway.vercel.sh/v1';
      const base = (options.baseUrl || defaultBase).replace(/\/+$/, '');
      const headers: Record<string, string> = {};
      if (options.apiKey) headers.Authorization = `Bearer ${options.apiKey}`;
      const res = await fetchImpl(`${base}/models`, {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        catalogChecked = true;
        const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
        const items = Array.isArray(json)
          ? (json as Array<Record<string, unknown>>)
          : Array.isArray(json?.data)
            ? json.data
            : [];
        for (const m of items) {
          if (m && typeof m === 'object') record(m, false);
        }
      } else {
        lastError = `HTTP ${res.status} ${res.statusText}`.trim();
      }
    } else if (provider === 'opencode') {
      if (!options.apiKey) {
        return {
          provider,
          imageModels: [],
          allModels: [],
          catalogChecked: false,
          catalogError: 'OPENCODE_API_KEY is not set',
        };
      }
      const isExplicitGo = /\/inference\/go$/.test((options.baseUrl || '').replace(/\/+$/, ''));
      const isExplicitZen =
        Boolean(options.baseUrl) &&
        !isExplicitGo &&
        (options.baseUrl!.includes('/zen') ||
          (options.baseUrl!.includes('/inference') && !options.baseUrl!.includes('/go')));
      let isGo = isExplicitGo;
      if (!isExplicitGo && !isExplicitZen && !options.fetchFn) {
        isGo = await detectOpenCodeSubscription(options.apiKey, Math.min(timeoutMs, 2000));
      }
      const url = isGo
        ? 'https://opencode.ai/inference/go/v1/models'
        : opencodeBaseUrls(options.baseUrl).models;
      const isConsoleOrGo =
        isGo || /\/inference(\/go)?$/.test((options.baseUrl || '').replace(/\/+$/, ''));
      const res = await fetchImpl(url, {
        headers: {
          'User-Agent': isConsoleOrGo ? `mugil-ide/${VERSION}` : OPENCODE_USER_AGENT,
          Authorization: `Bearer ${options.apiKey}`,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        catalogChecked = true;
        const json = (await res.json()) as { data?: Array<Record<string, unknown>> };
        if (Array.isArray(json.data)) {
          for (const m of json.data) record(m, false);
        }
      } else {
        lastError = `HTTP ${res.status} ${res.statusText}`.trim();
      }
    } else if (provider === 'cloudflare') {
      const accountId =
        options.accountId ?? options.baseUrl?.match(/accounts\/([^/]+)/)?.[1];
      if (!options.apiKey || !accountId) {
        return {
          provider,
          imageModels: [],
          allModels: [],
          catalogChecked: false,
          catalogError: 'CLOUDFLARE_API_KEY or CLOUDFLARE_ACCOUNT_ID is not set',
        };
      }
      const ep = (options.baseUrl || 'https://api.cloudflare.com/client/v4').replace(/\/+$/, '');
      const res = await fetchImpl(`${ep}/accounts/${accountId}/ai/models/search`, {
        headers: { Authorization: `Bearer ${options.apiKey}` },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) {
        catalogChecked = true;
        const json = (await res.json()) as { result?: Array<Record<string, unknown>> };
        if (Array.isArray(json.result)) {
          for (const m of json.result) record(m, false);
        }
      } else {
        lastError = `HTTP ${res.status} ${res.statusText}`.trim();
      }
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message : String(err);
  }

  return {
    provider,
    imageModels: Array.from(imageMap.values()),
    allModels: Array.from(allMap.values()),
    catalogChecked,
    ...(lastError && !catalogChecked ? { catalogError: lastError } : {}),
  };
}
