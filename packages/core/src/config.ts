import * as os from 'node:os';
import * as path from 'node:path';
import type { ModelSpec } from './types.js';
import { readUserEnv, loadUserEnvIntoProcess } from './env.js';

/** Checks whether a model ID supports extended thinking/reasoning. */
export function modelSupportsThinking(id: string): boolean {
  const lower = id.toLowerCase();
  return (
    lower.includes('3.7-sonnet') ||
    lower.includes('3-7-sonnet') ||
    lower.includes('deepseek-r1') ||
    lower.includes('deepseek/r1') ||
    lower.includes('o1') ||
    lower.includes('o3') ||
    lower.includes('thinking') ||
    lower.includes('reasoning') ||
    lower.includes('qwq') ||
    lower.includes('gemini-2.5') ||
    lower.includes('flash-thinking') ||
    lower.includes('r1-distill')
  );
}

/** Resolves the default thinking effort level ('off' | 'low' | 'medium' | 'high'). */
export function getThinkingLevel(
  env: NodeJS.ProcessEnv = process.env,
): 'off' | 'low' | 'medium' | 'high' {
  const custom = (env.MUGIL_IDE_THINKING_LEVEL || '').toLowerCase().trim();
  if (custom === 'off' || custom === 'low' || custom === 'medium' || custom === 'high') {
    return custom;
  }
  return 'medium';
}

/**
 * Whether a model can call tools. Conservative default true — every current
 * provider's models support function calling; per-model catalog data (e.g.
 * OpenRouter `supported_parameters`) refines this when available.
 */
export function modelSupportsTools(_id: string): boolean {
  return true;
}

/** Default OpenRouter model ladder used when OPENROUTER_MODELS is not set. */
export const DEFAULT_OPENROUTER_MODELS: ModelSpec[] = [
  {
    id: 'openrouter/auto',
    tier: 'cheap',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
  },
  {
    id: 'anthropic/claude-3.7-sonnet',
    tier: 'smart',
    costPerMTokIn: 3,
    costPerMTokOut: 15,
    contextWindow: 200000,
    supportsThinking: true,
  },
  {
    id: 'anthropic/claude-3.7-sonnet:thinking',
    tier: 'smart',
    costPerMTokIn: 3,
    costPerMTokOut: 15,
    contextWindow: 200000,
    supportsThinking: true,
  },
  {
    id: 'anthropic/claude-3.5-sonnet',
    tier: 'smart',
    costPerMTokIn: 3,
    costPerMTokOut: 15,
    contextWindow: 200000,
  },
  {
    id: 'deepseek/deepseek-r1',
    tier: 'smart',
    costPerMTokIn: 0.55,
    costPerMTokOut: 2.19,
    contextWindow: 160000,
    supportsThinking: true,
  },
  {
    id: 'deepseek/deepseek-chat',
    tier: 'cheap',
    costPerMTokIn: 0.14,
    costPerMTokOut: 0.28,
    contextWindow: 64000,
  },
  {
    id: 'openai/gpt-4o',
    tier: 'standard',
    costPerMTokIn: 2.5,
    costPerMTokOut: 10,
    contextWindow: 128000,
  },
  {
    id: 'openai/gpt-4o-mini',
    tier: 'cheap',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    contextWindow: 128000,
  },
  {
    id: 'openai/o3-mini',
    tier: 'smart',
    costPerMTokIn: 1.1,
    costPerMTokOut: 4.4,
    contextWindow: 200000,
    supportsThinking: true,
  },
  {
    id: 'google/gemini-2.0-flash-001',
    tier: 'cheap',
    costPerMTokIn: 0.1,
    costPerMTokOut: 0.4,
    contextWindow: 1000000,
  },
  {
    id: 'google/gemini-2.5-pro-preview',
    tier: 'smart',
    costPerMTokIn: 1.25,
    costPerMTokOut: 5,
    contextWindow: 2000000,
    supportsThinking: true,
  },
  {
    id: 'meta-llama/llama-3.3-70b-instruct',
    tier: 'standard',
    costPerMTokIn: 0.12,
    costPerMTokOut: 0.3,
    contextWindow: 128000,
  },
  {
    id: 'qwen/qwq-32b',
    tier: 'smart',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    contextWindow: 128000,
    supportsThinking: true,
  },
  {
    id: 'mistralai/mistral-large-2411',
    tier: 'smart',
    costPerMTokIn: 2,
    costPerMTokOut: 6,
    contextWindow: 128000,
  },
  {
    id: 'mistralai/mistral-small',
    tier: 'cheap',
    costPerMTokIn: 0.2,
    costPerMTokOut: 0.6,
    contextWindow: 32000,
  },
];

/** Default OpenAI ladder used when OPENAI_MODELS is not set. */
export const DEFAULT_OPENAI_MODELS: ModelSpec[] = [
  {
    id: 'gpt-4o-mini',
    tier: 'cheap',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    costPerMTokCacheRead: 0.075,
    contextWindow: 128000,
  },
  {
    id: 'gpt-4o',
    tier: 'standard',
    costPerMTokIn: 2.5,
    costPerMTokOut: 10,
    costPerMTokCacheRead: 1.25,
    contextWindow: 128000,
  },
  {
    id: 'o3-mini',
    tier: 'smart',
    costPerMTokIn: 1.1,
    costPerMTokOut: 4.4,
    costPerMTokCacheRead: 0.55,
    contextWindow: 200000,
    supportsThinking: true,
  },
  {
    id: 'o1',
    tier: 'smart',
    costPerMTokIn: 15,
    costPerMTokOut: 60,
    costPerMTokCacheRead: 7.5,
    contextWindow: 200000,
    supportsThinking: true,
  },
];

/** Default Anthropic ladder used when ANTHROPIC_MODELS is not set. */
export const DEFAULT_ANTHROPIC_MODELS: ModelSpec[] = [
  {
    id: 'claude-3-5-haiku',
    tier: 'cheap',
    costPerMTokIn: 0.8,
    costPerMTokOut: 4,
    costPerMTokCacheRead: 0.08,
    contextWindow: 200000,
  },
  {
    id: 'claude-3-5-sonnet',
    tier: 'standard',
    costPerMTokIn: 3,
    costPerMTokOut: 15,
    costPerMTokCacheRead: 0.3,
    contextWindow: 200000,
  },
  {
    id: 'claude-3-7-sonnet',
    tier: 'smart',
    costPerMTokIn: 3,
    costPerMTokOut: 15,
    costPerMTokCacheRead: 0.3,
    contextWindow: 200000,
    supportsThinking: true,
  },
];

/** Default Ollama ladder used when OLLAMA_MODELS is not set. */
export const DEFAULT_OLLAMA_MODELS: ModelSpec[] = [
  { id: 'llama3.2', tier: 'cheap', costPerMTokIn: 0, costPerMTokOut: 0, contextWindow: 128000 },
  {
    id: 'deepseek-r1:8b',
    tier: 'smart',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
    supportsThinking: true,
  },
  {
    id: 'deepseek-r1',
    tier: 'smart',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
    supportsThinking: true,
  },
  {
    id: 'qwen2.5-coder',
    tier: 'smart',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
  },
  { id: 'mistral', tier: 'standard', costPerMTokIn: 0, costPerMTokOut: 0, contextWindow: 32000 },
];

/** Default LM Studio ladder. */
export const DEFAULT_LMSTUDIO_MODELS: ModelSpec[] = [
  {
    id: 'local-model',
    tier: 'standard',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
  },
  {
    id: 'deepseek-r1',
    tier: 'smart',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
    supportsThinking: true,
  },
];

/** Default llama.cpp ladder. */
export const DEFAULT_LLAMACPP_MODELS: ModelSpec[] = [
  {
    id: 'mugil',
    tier: 'standard',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 8192,
    supportsTools: true,
  },
];

/** Default Local OpenAI endpoint ladder. */
export const DEFAULT_LOCAL_MODELS: ModelSpec[] = [
  {
    id: 'local-model',
    tier: 'standard',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
  },
  {
    id: 'deepseek-r1',
    tier: 'smart',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
    supportsThinking: true,
  },
];

/**
 * Default Vercel AI Gateway ladder. Gateway model ids are namespaced
 * (`creator/model`); bare ids like `gpt-4o-mini` do not exist there.
 */
export const DEFAULT_VERCEL_MODELS: ModelSpec[] = [
  {
    id: 'openai/gpt-4o-mini',
    tier: 'cheap',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    contextWindow: 128000,
  },
  {
    id: 'anthropic/claude-haiku-4.5',
    tier: 'cheap',
    costPerMTokIn: 1,
    costPerMTokOut: 5,
    contextWindow: 200000,
    supportsThinking: true,
  },
  {
    id: 'openai/gpt-4o',
    tier: 'standard',
    costPerMTokIn: 2.5,
    costPerMTokOut: 10,
    contextWindow: 128000,
  },
  {
    id: 'anthropic/claude-sonnet-4.5',
    tier: 'smart',
    costPerMTokIn: 3,
    costPerMTokOut: 15,
    contextWindow: 1000000,
    supportsThinking: true,
  },
  {
    id: 'deepseek/deepseek-r1',
    tier: 'smart',
    costPerMTokIn: 1.35,
    costPerMTokOut: 5.4,
    contextWindow: 128000,
    supportsThinking: true,
  },
];

/** Default Cloudflare Workers AI ladder. */
export const DEFAULT_CLOUDFLARE_MODELS: ModelSpec[] = [
  {
    id: '@cf/meta/llama-3.3-70b-instruct',
    tier: 'standard',
    costPerMTokIn: 0.12,
    costPerMTokOut: 0.3,
    contextWindow: 128000,
  },
  {
    id: '@cf/meta/llama-3.1-8b-instruct',
    tier: 'cheap',
    costPerMTokIn: 0.05,
    costPerMTokOut: 0.15,
    contextWindow: 128000,
  },
  {
    id: '@cf/meta/llama-3.2-3b-instruct',
    tier: 'cheap',
    costPerMTokIn: 0.02,
    costPerMTokOut: 0.08,
    contextWindow: 128000,
  },
  {
    id: '@cf/qwen/qwq-32b',
    tier: 'smart',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    contextWindow: 128000,
    supportsThinking: true,
  },
  {
    id: '@cf/deepseek/deepseek-r1-distill-qwen-32b',
    tier: 'smart',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    contextWindow: 128000,
    supportsThinking: true,
  },
];

/** Default Together AI ladder. */
export const DEFAULT_TOGETHER_MODELS: ModelSpec[] = [
  {
    id: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
    tier: 'standard',
    costPerMTokIn: 0.12,
    costPerMTokOut: 0.3,
    contextWindow: 128000,
  },
  {
    id: 'meta-llama/Llama-3.1-8B-Instruct-Turbo',
    tier: 'cheap',
    costPerMTokIn: 0.05,
    costPerMTokOut: 0.15,
    contextWindow: 128000,
  },
  {
    id: 'deepseek-ai/DeepSeek-R1',
    tier: 'smart',
    costPerMTokIn: 0.55,
    costPerMTokOut: 2.19,
    contextWindow: 160000,
    supportsThinking: true,
  },
  {
    id: 'Qwen/Qwen3-30B-A3B-Turbo',
    tier: 'smart',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    contextWindow: 128000,
    supportsThinking: true,
  },
  {
    id: 'mistralai/Mistral-Small-24B-Instruct-2501',
    tier: 'cheap',
    costPerMTokIn: 0.1,
    costPerMTokOut: 0.3,
    contextWindow: 32000,
  },
];

/** Default OpenCode Go / Zen ladder. */
export const DEFAULT_OPENCODE_MODELS: ModelSpec[] = [
  {
    id: 'claude-haiku-5-5',
    name: 'Claude Haiku 5.5',
    tier: 'cheap',
    costPerMTokIn: 0.1,
    costPerMTokOut: 0.5,
    contextWindow: 1000000,
    supportsThinking: true,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
  {
    id: 'beam-free',
    name: 'Beam Free (OpenCode Go)',
    tier: 'cheap',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 1048576,
    supportsThinking: true,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
  {
    id: 'hy4-flash-free',
    name: 'HY4 Flash Free (OpenCode Go)',
    tier: 'cheap',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 1048576,
    supportsThinking: false,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
  {
    id: 'deepseek-v4.1-flash',
    name: 'DeepSeek V4.1 Flash',
    tier: 'cheap',
    costPerMTokIn: 0.15,
    costPerMTokOut: 0.6,
    contextWindow: 1000000,
    supportsThinking: true,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
  {
    id: 'qwen4-max',
    name: 'Qwen 4 Max',
    tier: 'smart',
    costPerMTokIn: 1.5,
    costPerMTokOut: 4.5,
    contextWindow: 1000000,
    supportsThinking: true,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
  {
    id: 'deepseek-v4-pro',
    name: 'DeepSeek V4 Pro',
    tier: 'standard',
    costPerMTokIn: 0.66,
    costPerMTokOut: 1.98,
    contextWindow: 1000000,
    supportsThinking: true,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
  {
    id: 'grok-4.7',
    name: 'Grok 4.7',
    tier: 'smart',
    costPerMTokIn: 2,
    costPerMTokOut: 6,
    contextWindow: 1000000,
    supportsThinking: true,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
  {
    id: 'gemini-4-argon',
    name: 'Gemini 4 Argon',
    tier: 'smart',
    costPerMTokIn: 2,
    costPerMTokOut: 10,
    contextWindow: 1000000,
    supportsThinking: true,
    supportsTools: true,
    provider: 'opencode',
    providerLabel: 'OpenCode Go',
  },
];

/** Fetches available models from provider API with fallback to static catalog. */
export async function fetchRemoteModels(
  provider: CompletionProvider,
  apiKey?: string,
  baseUrl?: string,
): Promise<ModelSpec[]> {
  try {
    if (provider === 'openrouter') {
      const url = `${baseUrl || 'https://openrouter.ai/api/v1'}/models`;
      const res = await fetch(url, {
        headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) {
        const json = (await res.json()) as {
          data?: Array<{
            id: string;
            name?: string;
            context_length?: number;
            pricing?: { prompt?: string; completion?: string; input_cache_read?: string };
          }>;
        };
        if (json.data && Array.isArray(json.data) && json.data.length > 0) {
          const list: ModelSpec[] = json.data.map((m) => {
            const costIn = m.pricing?.prompt ? Number(m.pricing.prompt) * 1_000_000 : 0;
            const costOut = m.pricing?.completion ? Number(m.pricing.completion) * 1_000_000 : 0;
            const cacheIn = m.pricing?.input_cache_read
              ? Number(m.pricing.input_cache_read) * 1_000_000
              : undefined;
            const tier: ModelSpec['tier'] =
              costOut > 5 ? 'smart' : costOut > 0.5 ? 'standard' : 'cheap';
            const costPerMTokCacheRead =
              cacheIn !== undefined && !isNaN(cacheIn) ? cacheIn : costIn > 0 ? costIn * 0.1 : 0;
            return {
              id: m.id,
              tier,
              costPerMTokIn: isNaN(costIn) ? 0 : costIn,
              costPerMTokOut: isNaN(costOut) ? 0 : costOut,
              costPerMTokCacheRead,
              contextWindow: m.context_length || 128000,
              supportsThinking: modelSupportsThinking(m.id),
            };
          });
          return list;
        }
      }
    }
  } catch {
    // offline or timeout -> return curated list
  }
  if (provider === 'openai') return DEFAULT_OPENAI_MODELS;
  if (provider === 'anthropic') return DEFAULT_ANTHROPIC_MODELS;
  return DEFAULT_OPENROUTER_MODELS;
}

export function isLocalUrl(url?: string): boolean {
  if (!url) return false;
  const lower = url.toLowerCase();
  return (
    lower.includes('localhost') ||
    lower.includes('127.0.0.1') ||
    lower.includes('0.0.0.0') ||
    lower.includes('::1')
  );
}

export type CompletionProvider =
  | 'openrouter'
  | 'openai'
  | 'anthropic'
  | 'ollama'
  | 'lmstudio'
  | 'local'
  | 'vercel'
  | 'cloudflare'
  | 'together'
  | 'opencode'
  | 'llamacpp'
  | 'custom';

export interface AppConfig {
  /** The provider the engine talks to (OpenRouter primary; else OpenAI/Anthropic/Ollama/LM Studio/Local/Vercel/Cloudflare/Together/llama.cpp/custom). */
  provider: CompletionProvider;
  /** OpenAI-compatible custom provider (any Base URL). */
  customApiKey?: string;
  customBaseUrl: string;
  openRouterApiKey?: string;
  openRouterBaseUrl: string;
  openaiApiKey?: string;
  openaiBaseUrl: string;
  anthropicApiKey?: string;
  anthropicBaseUrl: string;
  ollamaBaseUrl: string;
  lmstudioBaseUrl: string;
  localBaseUrl: string;
  llamacppBaseUrl: string;
  llamacppModelPath?: string;
  llamacppCtx?: number;
  llamacppGpuLayers?: number;
  vercelApiKey?: string;
  vercelBaseUrl: string;
  cloudflareApiKey?: string;
  cloudflareAccountId?: string;
  /** When set, requests go through the AI Gateway (/v1/{account}/{gateway}/openai). */
  cloudflareGatewayId?: string;
  cloudflareBaseUrl: string;
  togetherApiKey?: string;
  togetherBaseUrl: string;
  opencodeApiKey?: string;
  opencodeBaseUrl: string;
  redisUrl?: string;
  redisClusterUrls?: string[];
  cacheDir?: string;
  nodeEnv: string;
  aiDebug: boolean;
  tokenBudget: number;
  cacheTtlSeconds: number;
  models: ModelSpec[];
  /** Feature flag for Provider Core v2 architecture (v0.6.0). Defaults to true. */
  providerV2: boolean;
  /** Secret handling policy: 'local-only' (default) or 'redact'. */
  secretPolicy: 'local-only' | 'redact';
  /** Sensitivity boundary: 'secrets' (default) or 'secrets+pii'. */
  sensitivePolicy: 'secrets' | 'secrets+pii';
  /** Local endpoint classification policy: 'loopback' (default) or 'private-lan'. */
  localEndpointsPolicy: 'loopback' | 'private-lan';
  embedding: {
    apiKey?: string;
    model?: string;
    baseUrl?: string;
  };
}

function parseBool(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') return fallback;
  return value.toLowerCase() === 'true' || value === '1';
}

function parseList(value: string | undefined): string[] {
  if (!value) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseModels(value: string | undefined, fallback: ModelSpec[]): ModelSpec[] {
  if (!value) return fallback;
  const ids = value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (ids.length === 0) return fallback;
  const tiers: ModelSpec['tier'][] = ['cheap', 'standard', 'smart'];
  return ids.map((id, i) => ({
    id,
    tier: tiers[i] ?? 'standard',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 128000,
    supportsThinking: modelSupportsThinking(id),
  }));
}

/**
 * Loads configuration from the environment with sensible defaults.
 *
 * Resolution order per variable: defaults < user env file
 * (`~/.config/mugil-ide/.env`, see env.ts) < process.env. The user env file
 * is only consulted outside tests (NODE_ENV=test stays hermetic).
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  if (env.NODE_ENV !== 'test') {
    loadUserEnvIntoProcess(env);
  }
  const userFile = env.NODE_ENV === 'test' ? {} : readUserEnv(env);
  const cleanEnv: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(env)) {
    if (v !== undefined && v !== '') {
      cleanEnv[k] = v;
    }
  }
  const merged: NodeJS.ProcessEnv = { ...userFile, ...cleanEnv };

  // Prompt-trimming budget only — generation budget is sized separately by the
  // pipeline (see DEFAULT_MAX_OUTPUT_TOKENS). 128k keeps a big-codebase turn
  // (system + skills + tools + 64k of history) under the trim threshold, so
  // ordinary sessions never lose prompt content to truncation.
  const parsedBudget = Number(merged.TOKEN_BUDGET);
  const tokenBudget = Number.isFinite(parsedBudget) && parsedBudget > 0 ? parsedBudget : 128000;
  const parsedTtl = Number(merged.CACHE_TTL);
  const cacheTtl = Number.isFinite(parsedTtl) && parsedTtl > 0 ? parsedTtl : 3600;
  // When neither Redis nor a cache dir is configured, persist to the user's
  // home directory so the cache survives across CLI invocations (except in
  // tests, which should stay hermetic).
  const defaultCacheDir =
    merged.NODE_ENV === 'test' ? undefined : path.join(os.homedir(), '.cache', 'mugil-ide');

  const openRouterApiKey = merged.OPENROUTER_API_KEY || undefined;
  const openaiApiKey = merged.OPENAI_API_KEY || undefined;
  const anthropicApiKey = merged.ANTHROPIC_API_KEY || undefined;
  // Vercel's own docs expose AI_GATEWAY_API_KEY; accept it as an alias so
  // copying their snippet does not silently drop into mock mode.
  const vercelApiKey = merged.VERCEL_API_KEY || merged.AI_GATEWAY_API_KEY || undefined;
  const cloudflareApiKey = merged.CLOUDFLARE_API_KEY || undefined;
  const cloudflareAccountId = merged.CLOUDFLARE_ACCOUNT_ID || undefined;
  const cloudflareGatewayId = merged.CLOUDFLARE_GATEWAY_ID || undefined;
  const togetherApiKey = merged.TOGETHER_API_KEY || undefined;
  const opencodeApiKey = merged.OPENCODE_API_KEY || undefined;
  // Custom OpenAI-compatible provider. Legacy "openai-custom" picks fall back
  // to the OPENAI_* variables it used to store.
  const legacyCustom = (merged.AI_PROVIDER ?? '').toLowerCase() === 'openai-custom';
  const customApiKey = merged.CUSTOM_API_KEY || (legacyCustom ? merged.OPENAI_API_KEY : '') || undefined;
  const customBaseUrl =
    merged.CUSTOM_BASE_URL || (legacyCustom ? merged.OPENAI_BASE_URL : '') || '';

  // Provider resolution: OpenRouter is primary; AI_PROVIDER overrides.
  const requested = (merged.AI_PROVIDER ?? '').toLowerCase();
  const provider: CompletionProvider =
    requested === 'custom' || requested === 'openai-custom'
      ? 'custom'
      : requested === 'llamacpp'
      ? 'llamacpp'
      : requested === 'ollama'
        ? 'ollama'
        : requested === 'lmstudio'
          ? 'lmstudio'
        : requested === 'local'
          ? 'local'
          : requested === 'openai'
            ? 'openai'
            : requested === 'anthropic'
              ? 'anthropic'
              : requested === 'vercel'
                ? 'vercel'
                : requested === 'cloudflare'
                  ? 'cloudflare'
                  : requested === 'together'
                    ? 'together'
                    : requested === 'opencode'
                      ? 'opencode'
                      : openRouterApiKey
                        ? 'openrouter'
                        : openaiApiKey
                          ? 'openai'
                          : anthropicApiKey
                            ? 'anthropic'
                            : vercelApiKey
                              ? 'vercel'
                              : cloudflareApiKey
                                ? 'cloudflare'
                                : togetherApiKey
                                  ? 'together'
                                  : opencodeApiKey
                                    ? 'opencode'
                                    : 'openrouter';

  const rawModels =
    provider === 'custom'
      ? parseModels(merged.CUSTOM_MODELS || merged.CUSTOM_MODEL, [])
      : provider === 'llamacpp'
      ? parseModels(merged.LLAMACPP_MODELS, DEFAULT_LLAMACPP_MODELS)
      : provider === 'openai'
      ? parseModels(merged.OPENAI_MODELS, DEFAULT_OPENAI_MODELS)
      : provider === 'anthropic'
        ? parseModels(merged.ANTHROPIC_MODELS, DEFAULT_ANTHROPIC_MODELS)
        : provider === 'ollama'
          ? parseModels(merged.OLLAMA_MODELS, DEFAULT_OLLAMA_MODELS)
          : provider === 'lmstudio'
            ? parseModels(merged.LMSTUDIO_MODELS, DEFAULT_LMSTUDIO_MODELS)
            : provider === 'local'
              ? parseModels(merged.LOCAL_MODELS, DEFAULT_LOCAL_MODELS)
              : provider === 'vercel'
                ? parseModels(merged.VERCEL_MODELS, DEFAULT_VERCEL_MODELS)
                : provider === 'cloudflare'
                  ? parseModels(merged.CLOUDFLARE_MODELS, DEFAULT_CLOUDFLARE_MODELS)
                  : provider === 'together'
                    ? parseModels(merged.TOGETHER_MODELS, DEFAULT_TOGETHER_MODELS)
                    : provider === 'opencode'
                      ? parseModels(merged.OPENCODE_MODELS, DEFAULT_OPENCODE_MODELS)
                      : parseModels(merged.OPENROUTER_MODELS, DEFAULT_OPENROUTER_MODELS);

  let models = rawModels;
  const preferredModelId = merged.MUGIL_IDE_MODEL || merged.AI_MODEL;
  if (preferredModelId) {
    const existingIndex = models.findIndex((m) => m.id === preferredModelId);
    if (existingIndex > 0) {
      const preferred = models[existingIndex]!;
      models = [preferred, ...models.slice(0, existingIndex), ...models.slice(existingIndex + 1)];
    } else if (existingIndex === -1) {
      models = [
        {
          id: preferredModelId,
          tier: 'standard',
          costPerMTokIn: 0,
          costPerMTokOut: 0,
          contextWindow: 128000,
          supportsThinking: modelSupportsThinking(preferredModelId),
          supportsTools: modelSupportsTools(preferredModelId),
        },
        ...models,
      ];
    }
  }

  return {
    provider,
    customApiKey,
    customBaseUrl,
    openRouterApiKey,
    openRouterBaseUrl: merged.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1',
    openaiApiKey,
    openaiBaseUrl: merged.OPENAI_BASE_URL || 'https://api.openai.com/v1',
    anthropicApiKey,
    anthropicBaseUrl: merged.ANTHROPIC_BASE_URL || 'https://api.anthropic.com',
    ollamaBaseUrl: merged.OLLAMA_BASE_URL || 'http://localhost:11434/v1',
    lmstudioBaseUrl: merged.LMSTUDIO_BASE_URL || 'http://localhost:1234/v1',
    localBaseUrl: merged.LOCAL_BASE_URL || 'http://localhost:8000/v1',
    llamacppBaseUrl: merged.LLAMACPP_BASE_URL || 'http://127.0.0.1:8080/v1',
    llamacppModelPath: merged.LLAMACPP_MODEL_PATH || undefined,
    llamacppCtx: merged.LLAMACPP_CTX ? parseInt(merged.LLAMACPP_CTX, 10) : 8192,
    llamacppGpuLayers: merged.LLAMACPP_GPU_LAYERS !== undefined ? parseInt(merged.LLAMACPP_GPU_LAYERS, 10) : undefined,
    vercelApiKey,
    vercelBaseUrl: merged.VERCEL_BASE_URL || 'https://ai-gateway.vercel.sh/v1',
    cloudflareApiKey,
    cloudflareAccountId,
    cloudflareGatewayId,
    cloudflareBaseUrl: merged.CLOUDFLARE_BASE_URL || 'https://api.cloudflare.com/client/v4',
    togetherApiKey,
    togetherBaseUrl: merged.TOGETHER_BASE_URL || 'https://api.together.xyz/v1',
    opencodeApiKey,
    opencodeBaseUrl: merged.OPENCODE_BASE_URL || '',
    redisUrl: merged.REDIS_URL || undefined,
    redisClusterUrls: parseList(merged.REDIS_CLUSTER_URLS),
    cacheDir: merged.MUGIL_IDE_CACHE_DIR || defaultCacheDir,
    nodeEnv: merged.NODE_ENV || 'development',
    aiDebug: parseBool(merged.AI_DEBUG, false),
    tokenBudget: Number.isFinite(tokenBudget) && tokenBudget > 0 ? tokenBudget : 128000,
    cacheTtlSeconds: Number.isFinite(cacheTtl) && cacheTtl > 0 ? cacheTtl : 3600,
    models,
    providerV2: parseBool(merged.MUGIL_IDE_PROVIDER_V2, true),
    secretPolicy: (merged.MUGIL_IDE_SECRET_POLICY || '').toLowerCase() === 'redact' ? 'redact' : 'local-only',
    sensitivePolicy: (merged.MUGIL_IDE_SENSITIVE_POLICY || '').toLowerCase() === 'secrets+pii' ? 'secrets+pii' : 'secrets',
    localEndpointsPolicy: (merged.MUGIL_IDE_LOCAL_ENDPOINTS || '').toLowerCase() === 'private-lan' ? 'private-lan' : 'loopback',
    embedding: {
      apiKey: openaiApiKey,
      model: merged.OPENAI_EMBEDDING_MODEL || 'text-embedding-3-small',
      baseUrl: merged.OPENAI_EMBEDDING_BASE_URL || 'https://api.openai.com/v1',
    },
  };
}
