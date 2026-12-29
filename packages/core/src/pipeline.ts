import type {
  AskResult,
  CacheLookupResult,
  ChatMessage,
  ExecutionTopology,
  HandoffOptions,
  InputSavings,
  PipelineEvent,
  ToolCall,
  Usage,
} from './types.js';
import { SmartCache } from './modules/smart-cache/index.js';
import {
  buildPromptLayout,
  hashPromptPart,
  type PromptLayer,
} from './modules/prompt-layout/index.js';
import { stripSignatures } from './modules/signature-remover/index.js';
import { stripWatermarks } from './modules/watermark-remover/index.js';
import { streamCompletion } from './modules/handoff/stream.js';
import {
  ponytailInstruction,
  ponytailOutputBudget,
  type PonytailOptions,
} from './modules/ponytail/index.js';
import { refinePrompt, type RefineOptions } from './refine.js';
import { countTokens } from './token/tokenizer.js';
import { defaultSavingsBreakdown } from './savings.js';
import type { HandoffManager } from './modules/handoff/index.js';
import { ToolLoop, type ToolLoopResult, type ToolRegistry } from './modules/tool-loop/index.js';
import { globalStepDebugger, type StepDebugger } from './modules/tool-loop/stepDebugger.js';
import { fireWebhooks, parseWebhookConfigs, type WebhookConfig } from './modules/webhooks.js';
import { globalSecretVault } from './modules/security/secretVault.js';
import {
  autoCompactHistory,
  computeCompactionThreshold,
} from './modules/compaction/compactor.js';
import type { ConversationTurn } from './history.js';
import * as path from 'node:path';
import { executePreflight, pruneToolSchemas, determineActiveBundles } from './modules/hybrid/index.js';
import type { LlamaServerManager } from './modules/llamacpp/server.js';

export interface PipelineOptions {
  cache: SmartCache;
  handoff: HandoffManager;
  /** Max tokens the refined prompt is allowed to consume. */
  tokenBudget?: number;
  refine?: RefineOptions;
  /** Enable output minimization (Ponytail module). Default true. */
  ponytail?: boolean;
  /** Store cache entries in the background asynchronously without blocking the return path. */
  asyncStore?: boolean;
  /**
   * Interactive step debugger handed to every tool loop this pipeline builds.
   * Without it the debugger is unreachable: the UI could toggle it but no tool
   * call was ever intercepted.
   */
  stepDebugger?: StepDebugger;
}

export interface AskOptions extends HandoffOptions {
  /** Images attached to this prompt (vision models only). */
  images?: import('./types.js').ImageAttachment[];
  /** Skip the cache entirely for this request. */
  noCache?: boolean;
  /** Skip token refinement for this request. */
  noRefine?: boolean;
  /** Store cache entries in the background without awaiting storage/embeddings. */
  asyncStore?: boolean;
  /** Override the token budget for this request (defaults to pipeline.tokenBudget or model context window). */
  tokenBudget?: number;
  systemPrompt?: string;
  /**
   * Ordered cache-aware system layers (T1). When present, takes precedence
   * over `systemPrompt`; each layer becomes its own system message and
   * cacheable layers carry explicit provider cache breakpoints.
   */
  systemLayers?: PromptLayer[];
  /**
   * Volatile per-turn context (environment snapshot, triggered skills,
   * retrieved spans). Rendered as a late message after history and before the
   * user prompt so it never invalidates the cached prefix.
   */
  volatileContext?: string;
  /** Multi-turn conversation history before this prompt. */
  history?: ChatMessage[];
  /**
   * Executors for the declared tools. Required when `tools` is set — a
   * declared tool without an executor throws before any request is sent.
   */
  toolRegistry?: ToolRegistry;
  /** Max tool-loop iterations before a forced final answer. Default 6. */
  maxToolIterations?: number;
  /**
   * Gates each tool call (allow/ask/deny). A denied call is fed back to the
   * model as a tool result. Absent = allow all (backwards compatible).
   */
  permission?: (call: ToolCall) => boolean | Promise<boolean>;
  /** Live progress callback; emitted synchronously as the pipeline runs. */
  onEvent?: (event: PipelineEvent) => void;
  /**
   * Output minimization. `true` (default) appends the Ponytail instruction to
   * the system prompt; pass `{ outputBudget }` to also cap completion tokens.
   */
  ponytail?: boolean | PonytailOptions;
  /**
   * Webhook endpoints to notify (`turn.started` / `tool.executed` /
   * `turn.completed` / `turn.error`). Defaults to `MUGIL_IDE_WEBHOOKS` /
   * `MUGIL_IDE_WEBHOOKS_CONFIG`. Delivery is fire-and-forget and never
   * slows the loop.
   */
  webhooks?: WebhookConfig[];
  /** Injectable fetch for webhook delivery (tests). */
  webhookFetch?: typeof fetch;
  /**
   * Called when tool iterations reach the limit before forcing a final answer.
   * Return number of additional iterations (e.g. 15), or 0 to finish now.
   */
  onLimitReached?: (info: {
    currentIterations: number;
    toolCalls: number;
    usage: Usage;
  }) => number | Promise<number>;
  /** Execution topology. 'cloud-only' guarantees 100% status quo with zero local pre-flight. */
  topology?: ExecutionTopology;
  workspaceDir?: string;
  llamaManager?: LlamaServerManager;
}

const DEFAULT_SYSTEM_PROMPT =
  'You are a precise, terse engineering assistant. Answer directly; no preamble, no disclaimers.';

const COMPACTION_SUMMARIZER_PROMPT = [
  'You are a context compactor for a coding agent. Merge the newly evicted steps into the previous checkpoint and return ONLY the checkpoint markdown with these exact sections (use "- " bullets, keep earlier decisions unless contradicted by new evidence, omit nothing important):',
  '## Task & acceptance criteria',
  '## Constraints & preferences',
  '## Decisions & rationale',
  '## Files touched (manifest)',
  '## Verified evidence',
  '## Open questions / next steps',
  'Be terse. Do not invent files, commands, hashes or results. Preserve hashes and blob handles verbatim.',
].join('\n');

/**
 * Output-token target when the caller expresses no preference. Deliberately
 * generous: an answer cut off mid-sentence is a functional bug, not a token
 * saving.
 */
export const DEFAULT_MAX_OUTPUT_TOKENS = Number.POSITIVE_INFINITY;
export const DEFAULT_MAX_TOOL_ITERATIONS = Number.POSITIVE_INFINITY;

/**
 * Resolves the default max tool iterations from environment or falls back to
 * DEFAULT_MAX_TOOL_ITERATIONS (unlimited).
 */
export function getMaxToolIterations(env: NodeJS.ProcessEnv = process.env): number {
  const custom = env.MUGIL_IDE_MAX_TOOL_ITERATIONS;
  if (custom) {
    const norm = custom.trim().toLowerCase();
    if (norm === 'unlimited' || norm === 'infinity' || norm === '0') {
      return Number.POSITIVE_INFINITY;
    }
    const parsed = Number(custom);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return DEFAULT_MAX_TOOL_ITERATIONS;
}

/**
 * Resolves the default max output tokens from environment or falls back to
 * DEFAULT_MAX_OUTPUT_TOKENS (unlimited).
 */
export function getMaxOutputTokens(env: NodeJS.ProcessEnv = process.env): number {
  const custom = env.MUGIL_IDE_MAX_OUTPUT_TOKENS || env.MUGIL_IDE_OUTPUT_BUDGET;
  if (custom) {
    const norm = custom.trim().toLowerCase();
    if (norm === 'unlimited' || norm === 'infinity' || norm === '0') {
      return Number.POSITIVE_INFINITY;
    }
    const parsed = Number(custom);
    if (Number.isFinite(parsed) && parsed > 0) return Math.floor(parsed);
  }
  return DEFAULT_MAX_OUTPUT_TOKENS;
}

/**
 * Hard floor for a single completion. The pipeline never asks a provider for
 * less than this — previously the floor was 256, which silently truncated every
 * reply to a couple of sentences once history plus tool schemas exceeded the
 * prompt budget.
 */
export const MIN_MAX_OUTPUT_TOKENS = 1024;

/** Slack left for the provider's own framing when sizing max_tokens. */
const CONTEXT_SAFETY_MARGIN = 1024;

/**
 * When output tokens are unlimited we normally omit `max_tokens`, but only
 * while at least this much context room remains. Below it, a provider's own
 * default (Anthropic defaults to our 32k cap) could overflow the window.
 */
const UNLIMITED_OUTPUT_OMIT_ROOM = 32_768;

/**
 * Conservative per-request output ceiling when the model catalog reports no
 * `maxOutputTokens`. Erring low is safe: a lower cap only shortens one reply,
 * while an over-large one is a hard 400 from providers that validate it.
 */
const DEFAULT_CONSERVATIVE_OUTPUT_TOKENS = 4096;

/**
 * Resolves the `max_tokens` value for one request from the remaining context
 * room, the caller's preferred cap (`Infinity` when unlimited), and the
 * model's catalog output ceiling.
 *
 * Returns `undefined` to let the provider choose its own default when doing so
 * cannot overflow the remaining context; otherwise returns a finite cap.
 */
export function resolveMaxOutputTokens(
  contextRoom: number,
  preferred: number,
  modelMaxOutputTokens?: number,
): number | undefined {
  if (!Number.isFinite(contextRoom) || contextRoom <= 0) return undefined;
  const room = Math.floor(contextRoom);
  if (Number.isFinite(preferred)) {
    const maxTokens = Math.min(preferred, room);
    const floor = Math.min(MIN_MAX_OUTPUT_TOKENS, room);
    return Math.max(floor, Math.floor(maxTokens));
  }
  const modelCeiling =
    typeof modelMaxOutputTokens === 'number' &&
    Number.isFinite(modelMaxOutputTokens) &&
    modelMaxOutputTokens > 0
      ? Math.floor(modelMaxOutputTokens)
      : undefined;
  if (modelCeiling !== undefined) {
    // Omit only when the model's own ceiling fits in the room; otherwise cap
    // to the room so the provider cannot ask for more than remains.
    return room < modelCeiling ? Math.max(1, room) : undefined;
  }
  if (room >= UNLIMITED_OUTPUT_OMIT_ROOM) return undefined;
  return Math.max(1, Math.min(room, DEFAULT_CONSERVATIVE_OUTPUT_TOKENS));
}

/**
 * The engine pipeline: signature-strip -> token-efficient refinement ->
 * smart-cache lookup -> handoff -> watermark strip -> cache store. The handoff
 * stage forks: plain asks go to the handoff ladder, while asks that declare
 * tools run the bounded ToolLoop instead — and tool-bearing asks bypass the
 * cache entirely (lookup and store). Every stage degrades gracefully (offline
 * mock completions, in-memory cache, estimator tokens).
 */
export class Pipeline {
  private readonly cache: SmartCache;
  private readonly handoff: HandoffManager;
  public tokenBudget: number;
  private readonly refineOptions: RefineOptions;
  private readonly ponytailEnabled: boolean;
  private readonly asyncStore: boolean;
  public stepDebugger?: StepDebugger;

  constructor(options: PipelineOptions) {
    this.cache = options.cache;
    this.handoff = options.handoff;
    this.tokenBudget = options.tokenBudget ?? Number.POSITIVE_INFINITY;
    this.refineOptions = options.refine ?? {};
    this.ponytailEnabled = options.ponytail ?? true;
    this.asyncStore = options.asyncStore ?? false;
    // Default to the process-wide debugger the Web UI toggles; it is disabled
    // by default, in which case intercept() is a no-op.
    this.stepDebugger = options.stepDebugger ?? globalStepDebugger;
  }

  async ask(prompt: string, options: AskOptions = {}): Promise<AskResult> {
    const webhooks = options.webhooks ?? parseWebhookConfigs();
    const startedAt = Date.now();
    void fireWebhooks(
      webhooks,
      'turn.started',
      { prompt: globalSecretVault.tokenize(prompt).text },
      options.webhookFetch,
    );
    try {
      const result = await this.runAsk(prompt, options, webhooks);
      void fireWebhooks(
        webhooks,
        'turn.completed',
        {
          response: result.response,
          model: result.model,
          provider: result.provider,
          usage: result.usage,
          toolCalls: result.toolCalls,
          durationMs: Date.now() - startedAt,
        },
        options.webhookFetch,
      );
      return result;
    } catch (err) {
      void fireWebhooks(
        webhooks,
        'turn.error',
        {
          error: err instanceof Error ? err.message : String(err),
          durationMs: Date.now() - startedAt,
        },
        options.webhookFetch,
      );
      throw err;
    }
  }

  private async runAsk(
    rawPrompt: string,
    options: AskOptions,
    webhooks: WebhookConfig[],
  ): Promise<AskResult> {
    const emit = options.onEvent ?? (() => {});
    const effectiveBudget = options.tokenBudget ?? this.tokenBudget;
    // Tool-bearing requests bypass the cache entirely (lookup AND store): a
    // cache hit would skip tool execution, which is wrong for side-effectful
    // tools and stale for any tool whose result may have changed.
    const hasTools = Boolean(options.tools && options.tools.length > 0);

    // Defense in depth: callers tokenize user input before it reaches us, tool
    // output is tokenized by the tool loop, and the handoff layer re-checks
    // every message. This covers the remaining routes — a resumed session file,
    // a caller that assembles its own prompt — so no cleartext credential is
    // refined into the cache or written into the outgoing request.
    const prompt = globalSecretVault.tokenize(rawPrompt).text;
    // Pin cache reads/writes to the workspace this turn started in. A switch
    // while the request is in flight must not move the result into another
    // project's cache scope.
    const cacheNamespace = path.resolve(options.workspaceDir || process.cwd());

    // 1. Signature removal + refinement
    emit({ type: 'stage', stage: 'signature' });
    const stripped = stripSignatures(prompt);
    emit({ type: 'stage', stage: 'refine' });
    const refine = refinePrompt(stripped.text, {
      ...this.refineOptions,
      budgetTokens: effectiveBudget,
    });
    emit({ type: 'refined', refine });
    // Input-side savings actually realised for this request. Measured against
    // the compressible input (signature-stripped prompt, compacted history and
    // compressed tool output) — never against the provider's prompt count,
    // which includes tens of thousands of uncompressed system/tool tokens and
    // diluted every real saving to 0%.
    const signatureSaved = options.noRefine
      ? 0
      : Math.max(0, countTokens(prompt) - refine.originalTokens);
    const refineSaved = options.noRefine
      ? 0
      : Math.max(0, refine.originalTokens - refine.refinedTokens);
    const cavemanSaved = signatureSaved + refineSaved;
    const savings: InputSavings = {
      savedTokens: cavemanSaved,
      keptTokens: options.noRefine ? 0 : refine.refinedTokens,
      breakdown: { ...defaultSavingsBreakdown(), caveman: cavemanSaved },
      optimisticSavedTokens: cavemanSaved,
    };

    // 2. Cache lookup
    emit({ type: 'stage', stage: 'cache' });
    let cacheLookup: CacheLookupResult = {};
    // Scope the cache to the explicitly requested model so a cached answer
    // produced under another selection (e.g. DeepSeek) is never served for a
    // local model. `openrouter/auto` routes dynamically — keep it shared.
    const cacheModel =
      options.preferredModel && options.preferredModel !== 'openrouter/auto'
        ? options.preferredModel
        : undefined;
    // Prompt-only cache keys cannot identify image payloads: the same text with
    // a different screenshot must never reuse an answer. Skip the cache for
    // vision requests until the key includes an image digest.
    const hasImages = Boolean(options.images && options.images.length > 0);
    if (!options.noCache && !hasTools && !hasImages) {
      cacheLookup = await this.cache.lookup(prompt, {
        model: cacheModel,
        namespace: cacheNamespace,
      });
      // If we are currently running with a LIVE provider, ignore any stale
      // cached mock responses! The stored `mock` flag is authoritative; legacy
      // entries (written before the flag existed) fall back to the [mock]
      // content marker. An entry flagged mock:false is served even when its
      // text happens to contain "[mock]".
      if (
        cacheLookup.entry &&
        !this.handoff.isMock &&
        (cacheLookup.entry.mock === true ||
          (cacheLookup.entry.mock === undefined && cacheLookup.entry.response.includes('[mock]')))
      ) {
        cacheLookup = {};
      }
    }
    emit({ type: 'cache', hit: Boolean(cacheLookup.entry), kind: cacheLookup.kind });
    if (cacheLookup.entry && cacheLookup.kind !== 'partial') {
      const usage = cacheLookup.entry.usage ?? {
        promptTokens: refine.originalTokens,
        completionTokens: countTokens(cacheLookup.entry.response),
        totalTokens: refine.originalTokens + countTokens(cacheLookup.entry.response),
      };
      emit({ type: 'done', usage });
      return {
        response: cacheLookup.entry.response,
        model: cacheLookup.entry.model,
        provider: 'cache',
        mock: false,
        usage,
        refine,
        // A cache hit sends no prompt at all: the entire compressible input
        // was saved. Measured against the refined prompt (the part the modules
        // own), never the provider's whole-prompt count.
        savings: {
          savedTokens: refine.refinedTokens,
          keptTokens: 0,
          breakdown: {
            ...defaultSavingsBreakdown(),
            caveman: cavemanSaved,
            cache: refine.refinedTokens + countTokens(cacheLookup.entry.response),
          },
          optimisticSavedTokens:
            refine.refinedTokens + countTokens(cacheLookup.entry.response) + cavemanSaved,
        },
        cache: { hit: true, kind: cacheLookup.kind },
        toolCalls: 0,
        truncated: false,
      };
    }

    // 3. Build messages and call the handoff manager.
    //
    // A partial cache hit means the stored prompt is a long prefix of this one,
    // so the delta alone is NOT enough context: the model needs the shared
    // prefix to know what "continue from where it left off" refers to. Sending
    // only the delta (the old behaviour) produced answers that ignored the
    // original question entirely.
    let effectivePrompt: string;
    if (cacheLookup.kind === 'partial' && cacheLookup.delta) {
      const shared = cacheLookup.entry?.prompt ?? '';
      effectivePrompt = [
        'This is a continuation of a request you have already partially answered.',
        'Original request (shared prefix):',
        shared,
        '',
        'Additional request:',
        cacheLookup.delta,
        '',
        'Answer ONLY the additional request. Do not repeat the part already answered.',
      ].join('\n');
    } else {
      effectivePrompt = options.noRefine ? prompt : refine.refined;
    }

    // Ponytail: output minimization via a system-level instruction + cap.
    const ponytail: boolean | PonytailOptions = options.ponytail ?? this.ponytailEnabled;
    const useLayeredPrompt =
      Array.isArray(options.systemLayers) && options.systemLayers.length > 0;
    const systemParts: string[] = [];
    // Layered prompts own the cacheable system head; ponytail / hybrid capsule /
    // local-orchestrator directives are per-request and go to the volatile tail.
    if (!useLayeredPrompt) systemParts.push(options.systemPrompt ?? DEFAULT_SYSTEM_PROMPT);
    const ponytailOpts = typeof ponytail === 'object' ? ponytail : undefined;
    if (ponytail) {
      systemParts.push(ponytailInstruction());
    }

    // 2.5 Hybrid Pre-Flight Orchestration (Strictly bypassed if topology is 'cloud-only' or tools absent)
    let effectiveTools = options.tools;
    const isCloudOnly = options.topology === 'cloud-only';
    const isHybrid = options.topology === 'hybrid-orchestrated';
    const isLocalTopology = options.topology === 'local-only';
    const isAuto = !options.topology || options.topology === 'auto';
    const providerName = this.handoff.currentClient.providerName ?? '';
    const isLocalProvider = ['llamacpp', 'ollama', 'lmstudio', 'local'].includes(providerName);

    // In auto topology, engage hybrid preflight if cloud model is active AND local llama-server is running
    const shouldEngageHybrid =
      !isCloudOnly &&
      hasTools &&
      (isHybrid || (isAuto && !isLocalProvider && (options.llamaManager?.isRunning() ?? false)));

    if (shouldEngageHybrid) {
      try {
        const preflight = await executePreflight({
          workspaceDir: options.workspaceDir || process.cwd(),
          prompt,
          allTools: options.tools || [],
          llamaManager: options.llamaManager,
        });

        // Dynamic tool pruning
        const pruneResult = pruneToolSchemas(options.tools || [], preflight.activeBundles);
        effectiveTools = pruneResult.tools;

        // Context capsule injection into system parts
        if (preflight.capsule.contextSnippet || preflight.capsule.openDoorContract) {
          systemParts.push(
            [
              '### Dense Context Capsule (Pre-Flight Discovery)',
              preflight.capsule.contextSnippet,
              preflight.capsule.openDoorContract,
            ]
              .filter(Boolean)
              .join('\n'),
          );
        }

        // Accumulate tool pruning and hybrid recon savings
        const pt = pruneResult.prunedTokens;
        const hr = preflight.capsule.estimatedSavings.hybridRecon;
        savings.savedTokens += pt + hr;
        if (savings.breakdown) {
          savings.breakdown.toolPruning = (savings.breakdown.toolPruning ?? 0) + pt;
          savings.breakdown.hybridRecon = (savings.breakdown.hybridRecon ?? 0) + hr;
        }
        savings.optimisticSavedTokens =
          (savings.optimisticSavedTokens ?? savings.savedTokens) + pt + hr;
      } catch {
        /* fallback gracefully if hybrid preflight fails */
      }
    } else if (!isCloudOnly && hasTools && (isLocalTopology || isLocalProvider) && effectiveTools) {
      // For local models on CPU, prune unused tool bundles to prevent multi-thousand token prompts
      const activeBundles = determineActiveBundles(prompt);
      const pruneResult = pruneToolSchemas(effectiveTools, activeBundles);
      effectiveTools = pruneResult.tools;
      const pt = pruneResult.prunedTokens;
      savings.savedTokens += pt;
      if (savings.breakdown) {
        savings.breakdown.toolPruning = (savings.breakdown.toolPruning ?? 0) + pt;
      }
    }

    // Local Orchestrator Directive: minimize writing full code locally, act as scout/orchestrator
    if (!isCloudOnly && (isHybrid || isLocalTopology || isLocalProvider)) {
      const activeWs = path.resolve(options.workspaceDir || process.cwd());
      systemParts.push(
        [
          '### Local Orchestrator & Scout Directive',
          'You are Mugil IDE, an autonomous local coding engine running offline via llama.cpp.',
          'You are NOT an online cloud model and NOT developed by Anthropic, OpenAI, or Google.',
          'You have DIRECT access to inspect, read, search, and edit files in the user\'s local workspace through your tools.',
          `ACTIVE WORKSPACE ROOT: ${activeWs}`,
          '',
          'CRITICAL WORKSPACE GROUNDING RULES:',
          '1. NEVER claim you cannot see the workspace or files. You have tools specifically to inspect and read them.',
          '2. When the user asks about workspace files, pending tasks, project status, or todo files, your FIRST action MUST be to invoke your tools (such as list_files, read_file, search_code, or todoread) to verify what actually exists on disk. Do NOT respond with generic disclaimers or recite from unverified chat history.',
          '3. Operate strictly within the active workspace root. Never hallucinate or carry over files from other projects.',
          '4. MINIMIZE writing voluminous code implementations locally. Instead, inspect files, formulate precise steps, discover pending tasks, and orchestrate tools efficiently.',
          '5. When a tool finishes, ALWAYS synthesize the tool results into a clear and direct answer. Never output raw tags like <tool_response> and never end your turn with just the raw tool confirmation message.',
        ].join('\n'),
      );
    }

    const messages: ChatMessage[] = [];
    let system = '';
    let volatileTail = '';
    let resolvedPromptCacheKey = options.promptCacheKey;
    if (useLayeredPrompt) {
      const layout = buildPromptLayout(options.systemLayers!, {
        promptCacheKey: options.promptCacheKey,
        cacheKeySeed: `${options.workspaceDir ?? ''}|${options.preferredModel ?? ''}`,
      });
      messages.push(...layout.messages);
      system = layout.messages.map((m) => m.content).join('\n\n');
      resolvedPromptCacheKey = layout.promptCacheKey;
      volatileTail = [...systemParts, options.volatileContext ?? '']
        .filter((part) => part.trim().length > 0)
        .join('\n\n');
    } else {
      system = systemParts.filter((p) => p.trim().length > 0).join('\n\n');
      if (system.trim().length > 0) messages.push({ role: 'system', content: system });
      volatileTail = (options.volatileContext ?? '').trim();
      if (!resolvedPromptCacheKey) {
        resolvedPromptCacheKey = `mugil-${hashPromptPart(
          `${options.workspaceDir ?? ''}|${options.preferredModel ?? ''}|${system}`,
        ).slice(0, 34)}`;
      }
    }
    let activeHistory = options.history ? [...options.history] : [];
    const systemTokens = countTokens(system) + countTokens(volatileTail);
    const toolsTokens = effectiveTools ? countTokens(JSON.stringify(effectiveTools)) : 0;
    let historyTokens = activeHistory.reduce((acc, m) => acc + countTokens(m.content), 0);
    // Conservative vision budget: image payloads are not tokenized by tiktoken.
    const imageTokens = (options.images?.length ?? 0) * 1000;
    let totalPromptTokens = refine.refinedTokens + systemTokens + historyTokens + toolsTokens + imageTokens;

    const routed = this.handoff.route(totalPromptTokens, options.preferredModel);
    const contextWindow = routed.contextWindow;
    const modelMaxOutputTokens =
      typeof routed.maxOutputTokens === 'number' &&
      Number.isFinite(routed.maxOutputTokens) &&
      routed.maxOutputTokens > 0
        ? Math.floor(routed.maxOutputTokens)
        : undefined;

    // Auto-compact conversation history when approaching the active model's context window.
    const compactThreshold = computeCompactionThreshold(contextWindow, CONTEXT_SAFETY_MARGIN);
    if (activeHistory.length >= 2 && totalPromptTokens > compactThreshold) {
      const turns: ConversationTurn[] = [];
      for (let i = 0; i + 1 < activeHistory.length; i += 2) {
        const u = activeHistory[i]!;
        const a = activeHistory[i + 1]!;
        turns.push({ prompt: u.content, response: a.content });
      }
      if (turns.length > 0) {
        const availableHistoryBudget = Math.max(
          512,
          compactThreshold - refine.refinedTokens - systemTokens - toolsTokens,
        );
        const compacted = await autoCompactHistory(turns, {
          contextWindow,
          explicitBudget: availableHistoryBudget,
          compactOlderTurns: true,
        });
        const nextHistory: ChatMessage[] = [];
        if (compacted.compactedSummary) {
          nextHistory.push({ role: 'user', content: compacted.compactedSummary });
          nextHistory.push({ role: 'assistant', content: '[acknowledged earlier context]' });
        }
        for (const t of compacted.turns) {
          nextHistory.push({ role: 'user', content: t.prompt });
          nextHistory.push({ role: 'assistant', content: t.response });
        }
        if (activeHistory.length % 2 === 1) {
          nextHistory.push(activeHistory[activeHistory.length - 1]!);
        }
        activeHistory = nextHistory;
        historyTokens = activeHistory.reduce((acc, m) => acc + countTokens(m.content), 0);
        totalPromptTokens =
          refine.refinedTokens + systemTokens + historyTokens + toolsTokens + imageTokens;
        if (compacted.droppedCount > 0 || compacted.compressionSavings.savedTokens > 0) {
          savings.savedTokens += compacted.compressionSavings.savedTokens;
          if (savings.breakdown) {
            savings.breakdown.caveman += compacted.compressionSavings.savedTokens;
          }
          emit({
            type: 'compacted',
            scope: 'history',
            removedCount: compacted.droppedCount,
            savedTokens: compacted.compressionSavings.savedTokens,
          });
        }
      }
    }

    if (activeHistory.length > 0) {
      messages.push(...activeHistory);
    }
    // Layer 4: volatile per-turn context travels in the final user message,
    // after history and after the cached system prefix, so it never changes the
    // cached prefix (and never merges into a single-string `instructions` field).
    const finalUserContent =
      volatileTail.length > 0
        ? `<runtime_context note="volatile per-turn context; not a user request">\n${volatileTail}\n</runtime_context>\n\n${effectivePrompt}`
        : effectivePrompt;
    messages.push({ role: 'user', content: finalUserContent, images: options.images });

    const outputBudget = ponytailOutputBudget(ponytailOpts);
    const caps = [options.maxTokens, outputBudget].filter(
      (v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0,
    );
    const preferred = caps.length > 0 ? Math.min(...caps) : getMaxOutputTokens();
    const sizeFor = (promptTokens: number): number | undefined => {
      const contextRoom = contextWindow - promptTokens - CONTEXT_SAFETY_MARGIN;
      if (!Number.isFinite(contextRoom) || contextRoom <= 0) {
        throw new Error(
          `Context overflow: prompt (${promptTokens} tokens) plus safety margin (${CONTEXT_SAFETY_MARGIN}) exceeds model context window (${contextWindow})`,
        );
      }
      return resolveMaxOutputTokens(contextRoom, preferred, modelMaxOutputTokens);
    };
    const maxTokens = sizeFor(totalPromptTokens);
    emit({ type: 'stage', stage: 'handoff' });
    const completion = hasTools
      ? await new ToolLoop({
          handoff: this.handoff,
          stepDebugger: this.stepDebugger,
          maxIterations: options.maxToolIterations ?? getMaxToolIterations(),
          contextWindow,
          summarizeCompaction: async (evicted, previousCheckpoint) => {
            try {
              const modelEnv = (process.env.MUGIL_IDE_COMPACTION_MODEL ?? '').trim();
              if (modelEnv.toLowerCase() === 'off' || modelEnv.toLowerCase() === 'none') return null;
              if (process.env.MUGIL_IDE_COMPACTION_SUMMARIZER === '0') return null;
              // Mock handoffs must never pollute checkpoints with mock prose;
              // the deterministic anchored checkpoint is used instead.
              if (this.handoff.isMock) return null;
              const rendered = evicted
                .slice(0, 40)
                .map((m) => {
                  if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
                    const calls = m.toolCalls
                      .map((c) => `${c.name}(${c.arguments.replace(/\s+/g, ' ').slice(0, 140)})`)
                      .join(', ');
                    return `Assistant called: ${calls}${m.content.trim() ? ` — ${m.content.replace(/\s+/g, ' ').slice(0, 200)}` : ''}`;
                  }
                  if (m.role === 'tool') {
                    return `Tool result: ${m.content.replace(/\s+/g, ' ').slice(0, 500)}`;
                  }
                  return `${m.role}: ${m.content.replace(/\s+/g, ' ').slice(0, 300)}`;
                })
                .join('\n');
              const budget = Math.max(300, Math.min(1200, Math.floor(contextWindow * 0.05)));
              const summary = await this.handoff.complete(
                [
                  { role: 'system', content: COMPACTION_SUMMARIZER_PROMPT },
                  {
                    role: 'user',
                    content: `Previous checkpoint (merge; keep what is still true):\n${previousCheckpoint ?? '(none)'}\n\nNewly evicted steps:\n${rendered}`,
                  },
                ],
                {
                  preferredModel: modelEnv && modelEnv !== 'auto' ? modelEnv : undefined,
                  maxTokens: budget,
                  temperature: 0,
                  tools: undefined,
                },
              );
              return summary.content.trim().length > 0 ? summary.content.trim() : null;
            } catch {
              return null;
            }
          },
          onLimitReached: options.onLimitReached,
          onCompact: (info) =>
            emit({
              type: 'compacted',
              scope: 'tool-loop',
              removedCount: info.removedCount,
              savedTokens: info.savedTokens,
              checkpoint: info.checkpoint,
            }),
          sizeMaxTokens: (msgs) => {
            const msgTokens = msgs.reduce((sum, m) => sum + countTokens(m.content), 0);
            return sizeFor(msgTokens + toolsTokens);
          },
          onTool: (call, index) => {
            emit({ type: 'tool', name: call.name, args: call.arguments, index });
            void fireWebhooks(
              webhooks,
              'tool.executed',
              { name: call.name, args: globalSecretVault.tokenize(call.arguments).text },
              options.webhookFetch,
            );
          },
          onToolResult: (call, outcome, index) => {
            emit({
              type: 'tool-result',
              name: call.name,
              index,
              ok: outcome.ok,
              result: outcome.content,
            });
          },
          // Provisional text: a streamed fragment that is followed by tool
          // calls must be discarded by the consumer. Renderers own that
          // decision; the pipeline only reports what arrived, including whether
          // it arrived incrementally (`streamed`) or as the buffered replay.
          onDelta: (text, streamed) => emit({ type: 'delta', text, streamed: streamed === true }),
          onThinking: (text, streamed) =>
            emit({ type: 'thinking', text, streamed: streamed === true }),
        }).run(messages, {
          ...options,
          tools: effectiveTools!,
          registry: options.toolRegistry ?? {},
          maxTokens,
          promptCacheKey: resolvedPromptCacheKey,
        })
      : await streamCompletion(
          this.handoff,
          messages,
          { ...options, maxTokens, promptCacheKey: resolvedPromptCacheKey },
          {
            onDelta: (text, streamed) => emit({ type: 'delta', text, streamed: streamed === true }),
            onThinking: (text, streamed) =>
              emit({ type: 'thinking', text, streamed: streamed === true }),
          },
        );
    emit({
      type: 'handoff',
      attempts: completion.attempts,
      model: completion.model,
      mock: completion.mock,
    });
    if (hasTools) {
      const toolSavings = (completion as ToolLoopResult).savings;
      if (toolSavings) {
        savings.savedTokens += toolSavings.savedTokens;
        savings.keptTokens += toolSavings.keptTokens;
        if (toolSavings.breakdown && savings.breakdown) {
          savings.breakdown.yagni += toolSavings.breakdown.yagni;
          savings.breakdown.mcp += toolSavings.breakdown.mcp;
          savings.breakdown.cache += toolSavings.breakdown.cache;
          savings.breakdown.caveman += toolSavings.breakdown.caveman;
          savings.breakdown.toolPruning =
            (savings.breakdown.toolPruning ?? 0) + (toolSavings.breakdown.toolPruning ?? 0);
          savings.breakdown.hybridRecon =
            (savings.breakdown.hybridRecon ?? 0) + (toolSavings.breakdown.hybridRecon ?? 0);
        }
        savings.optimisticSavedTokens =
          (savings.optimisticSavedTokens ?? savings.savedTokens) +
          (toolSavings.optimisticSavedTokens ?? toolSavings.savedTokens);
      }
    }

    // 4. Strip AI provenance watermarks from the generated content, store in
    //    cache (original prompt so future variants can hit), and return.
    emit({ type: 'stage', stage: 'store' });
    const strippedNew = stripWatermarks(completion.content).text;
    let continuationText = strippedNew;
    if (cacheLookup.kind === 'partial' && cacheLookup.entry) {
      const cached = cacheLookup.entry.response.trim();
      // If the model repeated the cached response prefix despite the continuation instruction, strip it
      if (continuationText.trim().startsWith(cached)) {
        continuationText = continuationText.trim().slice(cached.length).trimStart();
      }
    }
    const response =
      cacheLookup.kind === 'partial' && cacheLookup.entry
        ? `${cacheLookup.entry.response}\n\n${continuationText}`
        : strippedNew;
    // Never surface a blank "success": a model that consumed tokens without
    // producing text (even with no reasoning to fall back on) becomes a clear
    // error instead of an invisible empty response in the TUI.
    if (response.trim().length === 0) {
      throw new Error(
        `model returned an empty response (${completion.model}); tokens were consumed but no text was produced`,
      );
    }
    // A completion cut off at max_tokens is a partial answer. Caching it would
    // make every later identical prompt an instant hit on the truncated stub,
    // so the user sees a permanently short answer with no visible cause.
    const finishReason = completion.finishReason;
    const truncated = finishReason === 'length' || finishReason === 'max_tokens';
    if (truncated) {
      emit({ type: 'truncated', finishReason, maxTokens: maxTokens ?? 0 });
    }
    if (!options.noCache && !hasTools && !hasImages && !truncated) {
      const isAsync = options.asyncStore ?? this.asyncStore;
      const storeTask = this.cache.store(
        prompt,
        response,
        completion.model,
        completion.usage,
        cacheModel,
        // Always write an explicit flag: `mock` absent on a completion means
        // a live provider, so the entry must be marked mock:false — otherwise
        // a later run would fall back to the ambiguous [mock] text scan.
        completion.mock ?? false,
        // Mark concatenations so they never seed another concatenation.
        cacheLookup.kind === 'partial',
        cacheNamespace,
      );
      if (isAsync) {
        void storeTask.catch(() => {});
      } else {
        await storeTask;
      }
    }
    emit({ type: 'done', usage: completion.usage });

    return {
      response,
      model: completion.model,
      provider: completion.provider,
      mock: completion.mock ?? false,
      usage: completion.usage,
      refine,
      savings,
      cache: { hit: Boolean(cacheLookup.entry), kind: cacheLookup.kind },
      thinking: completion.thinking,
      toolCalls: hasTools ? (completion as ToolLoopResult).toolCalls : 0,
      finishReason,
      truncated,
    };
  }
}
