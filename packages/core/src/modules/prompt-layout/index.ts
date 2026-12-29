/**
 * Cache-aware prompt layout (token-efficiency T1).
 *
 * Provider prompt caches are prefix hashes: anything that changes early in the
 * request costs a re-read of everything after it. This module turns an ordered
 * list of semantic layers into system messages that carry explicit cache
 * breakpoints, and computes stable hashes so callers/tests can prove that the
 * cached prefix did not change between turns.
 *
 * Layer order is change frequency, cheapest first:
 *   0  immutable per (model, mode)  — mode instruction
 *   1  workspace-stable             — AGENTS.md / conventions / skills index / repo map
 *   0  runtime identity (kept last) — model/provider/developer/role facts
 *   2  session anchors              — task brief / acceptance criteria / decisions
 *   3  (handled by pipeline)        — rolling history
 *   4  volatile context             — env snapshot / triggered skills / retrieved spans / repo-map refresh notes
 *
 * The agent runtime emits three cacheable system layers (mode-instruction,
 * workspace-stable bundle, runtime-identity) so Anthropic's 4-breakpoint budget
 * (3 system blocks + last tool) covers every layer without dropping a marker.
 * Volatile content must never be placed in a cacheable layer; the pipeline puts
 * it in a late message so the cached prefix stays byte-identical across turns.
 */
import { createHash } from 'node:crypto';
import type { ChatMessage } from '../../types.js';

export interface PromptLayer {
  /** Short stable identifier (e.g. 'mode', 'identity', 'workspace-context'). */
  id: string;
  text: string;
  /**
   * Marks a provider cache breakpoint after this layer. Defaults to true;
   * set false for text that changes between turns but must still travel in the
   * system role.
   */
  cache?: boolean;
}

export interface PromptLayoutLayerInfo {
  id: string;
  hash: string;
  chars: number;
  cache: boolean;
}

export interface PromptLayout {
  /** System messages, in layer order; `cacheBreakpoint` carries explicit provider hints. */
  messages: ChatMessage[];
  layers: PromptLayoutLayerInfo[];
  /** Hash of every cacheable layer (ids + text) — the byte-stable provider prefix. */
  stablePrefixHash: string;
  /** Hash of all layers, cacheable or not. */
  fullHash: string;
  /** OpenAI-style prompt cache affinity key derived from the stable prefix. */
  promptCacheKey: string;
}

/** Short, deterministic SHA-256 hex digest used for prefix identity. */
export function hashPromptPart(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

/**
 * Builds system messages for the given layers. Layers whose text is empty are
 * dropped (so callers can conditionally include blocks without changing the
 * cached prefix when the block is absent).
 */
export function buildPromptLayout(
  layers: PromptLayer[],
  options: { promptCacheKey?: string; cacheKeySeed?: string } = {},
): PromptLayout {
  const kept = layers.filter((layer) => layer.text.trim().length > 0);
  const messages: ChatMessage[] = [];
  const infos: PromptLayoutLayerInfo[] = [];
  const stableParts: string[] = [];
  const fullParts: string[] = [];

  for (const layer of kept) {
    const cache = layer.cache !== false;
    const hash = hashPromptPart(layer.text);
    infos.push({ id: layer.id, hash, chars: layer.text.length, cache });
    fullParts.push(`${layer.id}:${hash}`);
    if (cache) stableParts.push(`${layer.id}:${hash}`);
    messages.push({
      role: 'system',
      content: layer.text,
      cacheBreakpoint: cache,
    });
  }

  const fullHash = hashPromptPart(fullParts.join('|'));
  const stablePrefixHash = hashPromptPart(stableParts.join('|'));
  const promptCacheKey =
    options.promptCacheKey ??
    `mugil-${hashPromptPart(`${options.cacheKeySeed ?? ''}|${stablePrefixHash}`).slice(0, 40)}`;

  return { messages, layers: infos, stablePrefixHash, fullHash, promptCacheKey };
}
