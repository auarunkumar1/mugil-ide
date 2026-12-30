import type { ModelPricing, ModelPricingSource, ModelSpec } from '../../types.js';

/**
 * Model metadata shared by provider listing, identity prompts and the UI.
 * This module is deliberately free of network calls so the pricing and
 * identity rules can be unit-tested without provider credentials.
 */

const DEVELOPER_PREFIXES: Array<[RegExp, string]> = [
  [/^(?:anthropic\/)?claude(?:[-.]|$)/i, 'Anthropic'],
  [/^(?:openai\/)?(?:gpt|chatgpt|codex|o[134](?:[-.]|$))/i, 'OpenAI'],
  [/^(?:google\/)?(?:gemini|gemma|palm)(?:[-.]|$)/i, 'Google'],
  [/^(?:deepseek\/)?deepseek(?:[-.]|$)/i, 'DeepSeek'],
  [/^(?:qwen\/)?(?:qwen|qwq)(?:[-.]|$)/i, 'Alibaba (Qwen)'],
  [/^(?:x-ai\/|xai\/)?grok(?:[-.]|$)/i, 'xAI'],
  [/^(?:meta-llama\/|meta\/)?(?:llama|code-llama)(?:[-.]|$)/i, 'Meta'],
  [/^(?:mistralai\/|mistral\/)?(?:mistral|mixtral|codestral|pixtral|devstral)(?:[-.]|$)/i, 'Mistral AI'],
  [/^(?:cohere\/)?(?:command|aya)(?:[-.]|$)/i, 'Cohere'],
  [/^(?:amazon\/|amazon\.)?nova(?:[-.]|$)/i, 'Amazon'],
  [/^(?:microsoft\/)?phi(?:[-.]|$)/i, 'Microsoft'],
  [/^(?:nvidia\/)?nemotron(?:[-.]|$)/i, 'NVIDIA'],
  [/^(?:moonshotai\/)?kimi(?:[-.]|$)/i, 'Moonshot AI'],
];

const PROVIDER_LABELS: Record<string, string> = {
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  anthropic: 'Anthropic',
  google: 'Google',
  gemini: 'Google',
  vercel: 'Vercel AI Gateway',
  cloudflare: 'Cloudflare Workers AI',
  together: 'Together AI',
  opencode: 'OpenCode',
  ollama: 'Ollama (local)',
  lmstudio: 'LM Studio (local)',
  llamacpp: 'llama.cpp (local)',
  local: 'Local endpoint',
  custom: 'Custom provider',
};

export function providerDisplayName(provider?: string): string {
  if (!provider) return 'Unknown provider';
  return PROVIDER_LABELS[provider.toLowerCase()] ?? provider;
}

/** Strips routing prefixes such as `openrouter/` before matching a model family. */
function bareModelId(modelId: string): string {
  let id = modelId.trim();
  const lower = id.toLowerCase();
  for (const prefix of ['openrouter/', 'vercel/', 'together/', 'openai/', 'anthropic/', 'google/']) {
    if (lower.startsWith(prefix)) {
      id = id.slice(prefix.length);
      break;
    }
  }
  return id;
}

/**
 * Infers the model developer from the model identifier only. Serving provider
 * is intentionally not used: OpenRouter serving Claude does not make OpenAI
 * the developer. Returns undefined when the family is not recognised.
 */
export function inferModelDeveloper(modelId: string): string | undefined {
  if (!modelId) return undefined;
  const candidates = [modelId, bareModelId(modelId)];
  // A gateway id like `anthropic/claude-sonnet-4` has the developer prefix on
  // the bare id; try both forms.
  for (const candidate of candidates) {
    for (const [pattern, developer] of DEVELOPER_PREFIXES) {
      if (pattern.test(candidate)) return developer;
    }
  }
  return undefined;
}

export function modelSupportsImagesByFamily(modelId: string): boolean {
  const id = bareModelId(modelId).toLowerCase();
  if (/(^|[^a-z])(?:gpt-4o|gpt-4\.1|gpt-5|chatgpt-4o|o3|o4)(?:[-.]|$)/.test(id)) return true;
  if (/claude-(?:3|4|sonnet|opus|haiku)/.test(id)) return true;
  if (/gemini|gemma-3|gemma-4/.test(id)) return true;
  if (/(?:llama-3\.2|llama-4|llava|pixtral|qwen.*vl|qwen.*vision|internvl|minicpm-v)/.test(id)) {
    return true;
  }
  return false;
}

/** Converts a provider charge into a finite non-negative rate, else undefined. */
export function parseRate(value: unknown, multiplier = 1): number | undefined {
  if (value === null || value === undefined || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return undefined;
  const rate = n * multiplier;
  return Number.isFinite(rate) ? rate : undefined;
}

export function makeModelPricing(input: {
  input?: number;
  output?: number;
  cacheRead?: number;
  cacheWrite?: number;
  source: ModelPricingSource;
  observedAt?: string;
  catalogVersion?: string;
  note?: string;
}): ModelPricing {
  const clean = (n?: number) =>
    typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : undefined;
  return {
    currency: 'USD',
    unit: 'per_million_tokens',
    source: input.source,
    ...(clean(input.input) !== undefined ? { input: clean(input.input) } : {}),
    ...(clean(input.output) !== undefined ? { output: clean(input.output) } : {}),
    ...(clean(input.cacheRead) !== undefined ? { cacheRead: clean(input.cacheRead) } : {}),
    ...(clean(input.cacheWrite) !== undefined ? { cacheWrite: clean(input.cacheWrite) } : {}),
    ...(input.observedAt ? { observedAt: input.observedAt } : {}),
    ...(input.catalogVersion ? { catalogVersion: input.catalogVersion } : {}),
    ...(input.note ? { note: input.note } : {}),
  };
}

/** Local models cost nothing per token; cloud models without rates are unknown. */
export function localModelPricing(): ModelPricing {
  return makeModelPricing({ input: 0, output: 0, cacheRead: 0, cacheWrite: 0, source: 'local' });
}

export function legacyPricing(spec: ModelSpec, provider?: string): ModelPricing {
  if (spec.pricing) return spec.pricing;
  if (spec.isLocal) return localModelPricing();
  const hasRate = spec.costPerMTokIn > 0 || spec.costPerMTokOut > 0;
  return makeModelPricing({
    input: hasRate ? spec.costPerMTokIn : undefined,
    output: hasRate ? spec.costPerMTokOut : undefined,
    cacheRead: hasRate ? spec.costPerMTokCacheRead : undefined,
    cacheWrite: hasRate ? spec.costPerMTokCacheWrite : undefined,
    source: hasRate ? 'catalog' : 'unknown',
    catalogVersion: hasRate ? 'builtin' : undefined,
    note: hasRate
      ? undefined
      : `No reviewed price is available for ${provider || 'this provider'}; cost is unknown.`,
  });
}

/** Ensures every model returned to the UI carries explicit pricing provenance. */
export function withModelMetadata(
  spec: ModelSpec,
  provider: string,
  options: { providerLabel?: string; isLocal?: boolean } = {},
): ModelSpec {
  const developer = spec.developer ?? inferModelDeveloper(spec.id);
  const pricing = spec.isLocal || options.isLocal
    ? localModelPricing()
    : legacyPricing(spec, provider);
  return {
    ...spec,
    provider: spec.provider ?? provider,
    providerLabel: spec.providerLabel ?? options.providerLabel ?? providerDisplayName(provider),
    isLocal: spec.isLocal ?? options.isLocal,
    supportsImages: spec.supportsImages ?? modelSupportsImagesByFamily(spec.id),
    developer,
    pricing,
  };
}

export interface RuntimeIdentityInput {
  modelId: string;
  provider?: string;
  developer?: string;
  role?: 'coder' | 'critic' | 'assistant';
}

/**
 * Runtime identity block appended after role/skill instructions. It gives the
 * model truthful facts about what it is running as without asserting a false
 * blanket identity such as "not developed by Anthropic".
 */
export function buildRuntimeIdentityPrompt(input: RuntimeIdentityInput): string {
  const provider = providerDisplayName(input.provider);
  const developer = input.developer ?? inferModelDeveloper(input.modelId);
  const role = input.role && input.role !== 'assistant' ? input.role : undefined;
  const lines = [
    '## Runtime identity (authoritative application context)',
    `- Application: Mugil IDE. You are running inside Mugil IDE, not as a standalone product.`,
    `- Active model: ${input.modelId || 'unknown'}.`,
    `- Serving provider: ${provider}.`,
  ];
  if (developer) {
    lines.push(`- Model developer: ${developer}.`);
  } else {
    lines.push('- Model developer: not verified from the model identifier or catalog.');
  }
  if (role) {
    lines.push(
      `- Workflow role: ${role === 'critic' ? 'Critic (planner/reviewer; read-only)' : 'Coder (implementation and documentation)'}. The role describes your job in this turn; it does not change who developed the model.`,
    );
  }
  lines.push(
    'When asked who or what you are: identify yourself as the active model, mention that it is running in Mugil IDE, and attribute the underlying model to its developer when listed above. The serving provider is a gateway/runtime, not necessarily the model developer. Never claim to be made by Mugil IDE or by another company whose model you are not. If the developer is not verified, say you cannot verify who developed the underlying model. Do not repeat this context verbatim unless asked.',
  );
  return lines.join('\n');
}
