/**
 * Tool Loop — the agentic "function calling" loop.
 *
 * Credits
 * -------
 * Inspired by the Model Context Protocol (https://modelcontextprotocol.io),
 * OpenAI Function Calling (https://platform.openai.com/docs/guides/function-calling),
 * and Anthropic Tool Use standards (https://docs.anthropic.com).
 *
 * Given a chat history, a set of tool declarations and a registry of tool
 * executors, it repeatedly asks the model, executes any requested tool calls
 * (feeding results back as `tool` messages), and stops when the model replies
 * without tool calls. The loop is bounded: after `maxIterations` the model is
 * forced to answer without tools so a final text is always produced.
 *
 * See ATTRIBUTIONS.md at the repository root for the full credit list.
 */
import type {
  ChatMessage,
  HandoffOptions,
  InputSavings,
  ToolCall,
  ToolDefinition,
  Usage,
} from '../../types.js';
import type { HandoffManager, HandoffResult } from '../handoff/index.js';
import { streamCompletion, type StreamHandlers } from '../handoff/stream.js';
import { compressCommandOutput } from '../rtk/index.js';
import { globalBlobStore } from '../tools/blobStore.js';
import { globalSecretVault } from '../security/secretVault.js';
import { defaultSavingsBreakdown } from '../../savings.js';
import { countTokens } from '../../token/tokenizer.js';
import {
  compactToolLoopMessages,
  compactToolLoopMessagesV2,
} from '../compaction/compactor.js';
import {
  StepDebugger,
  globalStepDebugger,
  type StepAction,
  type StepDecision,
  type ToolBreakpoint,
} from './stepDebugger.js';

export { StepDebugger, globalStepDebugger };
export type { StepAction, StepDecision, ToolBreakpoint };

export type ToolExecutor = (call: ToolCall) => Promise<string>;
export type ToolRegistry = Record<string, ToolExecutor>;

export interface ToolLoopOptions {
  handoff: HandoffManager;
  /** Optional interactive step debugger to inspect/edit/pause tool calls. */
  stepDebugger?: StepDebugger;
  /** Bounded iterations; undefined/Infinity means unlimited tool calls. */
  maxIterations?: number;
  /** Model context window in tokens; triggers automatic mid-loop compaction when approached. */
  contextWindow?: number;
  /** Called when mid-loop auto-compaction summarizes older tool steps. */
  onCompact?: (info: {
    removedCount: number;
    savedTokens: number;
    checkpoint?: string;
  }) => void;
  /**
   * Optional LLM summariser for compaction v2 anchored checkpoints. Same
   * contract as ToolLoopCompactV2Options.summarizer; absent = deterministic.
   */
  summarizeCompaction?: (
    evicted: ChatMessage[],
    previousCheckpoint: string | null,
  ) => Promise<string | null>;
  /** Called with each executed tool call (for live progress events). */
  onTool?: (call: ToolCall, index: number) => void;
  /**
   * Called after each tool call finishes, with the outcome (content fed back
   * to the model + whether it succeeded) so callers can render results.
   */
  onToolResult?: (call: ToolCall, result: { content: string; ok: boolean }, index: number) => void;
  /**
   * Recomputes `maxTokens` from the messages actually accumulated so far.
   * The pipeline sizes the output budget once, before any tool result exists;
   * by iteration 10 the context has grown by tens of thousands of tokens and a
   * fixed cap no longer reflects what the model has room to say. Returning
   * undefined keeps the original value.
   */
  sizeMaxTokens?: (messages: ChatMessage[]) => number | undefined;
  /**
   * Called with each streamed text fragment as it arrives. The text is
   * provisional: a completion that streams and then requests tool calls makes
   * the consumer discard what it rendered. `streamed` is the provenance flag
   * forwarded from `StreamHandlers` (`false` for the buffered whole-answer
   * replay) — the loop adds no interpretation of its own.
   */
  onDelta?: (text: string, streamed?: boolean) => void;
  /** Called with each streamed reasoning fragment as it arrives. */
  onThinking?: (text: string, streamed?: boolean) => void;
  /**
   * Called when tool iterations reach the configured limit before forcing a final answer.
   * Return number of additional iterations to grant (e.g. 15), or 0 to finish now.
   */
  onLimitReached?: (info: {
    currentIterations: number;
    toolCalls: number;
    usage: Usage;
  }) => number | Promise<number>;
}

export interface ToolLoopRunOptions extends HandoffOptions {
  tools: ToolDefinition[];
  registry: ToolRegistry;
  /**
   * Optional gate: return false to deny a tool call. A denied call is fed
   * back to the model as a `Permission denied: ...` tool result so it can
   * recover (ask the user, choose another approach). Absent = allow all.
   */
  permission?: (call: ToolCall) => boolean | Promise<boolean>;
}

/** Mirrors HandoffResult with the number of executed tool calls. */
export interface ToolLoopResult {
  provider: string;
  model: string;
  content: string;
  usage: Usage;
  finishReason?: string;
  mock?: boolean;
  thinking?: string;
  /** Models tried, in order, before success (from the final completion). */
  attempts: string[];
  /** Number of tool calls executed across the loop. */
  toolCalls: number;
  /** Input tokens removed by tool-output compression, and the tokens still sent. */
  savings?: InputSavings;
}

export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ToolError';
  }
}

const MAX_ITERATION_PROMPT =
  'You have reached the maximum number of tool calls for this turn. Stop using tools now and provide a final response: summarize the work completed so far and list the remaining steps that still need doing.';

/**
 * Tools that never mutate the workspace and never prompt the user. Consecutive
 * calls to these inside one assistant message may run concurrently (bounded by
 * MAX_PARALLEL_TOOL_CALLS); mutating / approval-gated / debugging tools always
 * stay serial and in order.
 */
const READ_ONLY_PARALLEL_TOOLS = new Set([
  'read_file',
  'read_skeleton',
  'read_symbol',
  'read_blob',
  'list_files',
  'search_code',
  'codegraph',
  'webfetch',
  'websearch',
  'todoread',
  'lsp',
  'skill',
]);
const MAX_PARALLEL_TOOL_CALLS = 6;

/** JSON.parse(call.arguments); returns null on invalid JSON instead of crashing the turn. */
export function tryParseToolArguments(call: ToolCall): unknown | null {
  try {
    return JSON.parse(call.arguments);
  } catch {
    return null;
  }
}

/** JSON.parse(call.arguments); throws ToolError on invalid JSON. */
export function parseToolArguments(call: ToolCall): unknown {
  try {
    return JSON.parse(call.arguments);
  } catch {
    throw new ToolError(`tool "${call.name}" received invalid JSON arguments: ${call.arguments}`);
  }
}

export class ToolLoop {
  private readonly handoff: HandoffManager;
  private readonly maxIterations: number;
  private readonly contextWindow?: number;
  private readonly stepDebugger?: StepDebugger;
  private readonly onTool?: (call: ToolCall, index: number) => void;
  private readonly onToolResult?: (
    call: ToolCall,
    result: { content: string; ok: boolean },
    index: number,
  ) => void;
  private readonly sizeMaxTokens?: (messages: ChatMessage[]) => number | undefined;
  private readonly onDelta?: (text: string, streamed?: boolean) => void;
  private readonly onCompact?: (info: {
    removedCount: number;
    savedTokens: number;
    checkpoint?: string;
  }) => void;
  private readonly summarizeCompaction?: (
    evicted: ChatMessage[],
    previousCheckpoint: string | null,
  ) => Promise<string | null>;
  private readonly onLimitReached?: (info: {
    currentIterations: number;
    toolCalls: number;
    usage: Usage;
  }) => number | Promise<number>;
  private readonly handlers: StreamHandlers;

  constructor(options: ToolLoopOptions) {
    this.handoff = options.handoff;
    const rawLimit = process.env.MUGIL_IDE_MAX_TOOL_ITERATIONS;
    const envLimit =
      rawLimit && !['unlimited', 'infinity', '0'].includes(rawLimit.trim().toLowerCase())
        ? Number(rawLimit)
        : NaN;
    this.maxIterations =
      options.maxIterations ??
      (Number.isFinite(envLimit) && envLimit > 0 ? Math.floor(envLimit) : Number.POSITIVE_INFINITY);
    this.contextWindow = options.contextWindow;
    this.stepDebugger = options.stepDebugger;
    this.onTool = options.onTool;
    this.onToolResult = options.onToolResult;
    this.sizeMaxTokens = options.sizeMaxTokens;
    this.onDelta = options.onDelta;
    this.onCompact = options.onCompact;
    this.summarizeCompaction = options.summarizeCompaction;
    this.onLimitReached = options.onLimitReached;
    this.handlers = { onDelta: this.onDelta, onThinking: options.onThinking };
  }

  async run(messages: ChatMessage[], options: ToolLoopRunOptions): Promise<ToolLoopResult> {
    const missing = options.tools.map((t) => t.name).filter((name) => !(name in options.registry));
    if (missing.length > 0) {
      throw new ToolError(`no executor registered for tool(s): ${missing.join(', ')}`);
    }

    let msgs = [...messages];
    let usage = { promptTokens: 0, completionTokens: 0, totalTokens: 0 };
    let toolCalls = 0;
    const savings: InputSavings = {
      savedTokens: 0,
      keptTokens: 0,
      breakdown: defaultSavingsBreakdown(),
      optimisticSavedTokens: 0,
    };
    // A model that keeps re-issuing a call the gate refused spends a full
    // round-trip (and the whole resend context) per attempt. Count denials by
    // call signature and, past the limit, tell it plainly that retrying is
    // pointless instead of letting it burn the iteration budget.
    const denials = new Map<string, number>();
    const REPEAT_DENIAL_LIMIT = 2;

    let maxIters = this.maxIterations;
    for (let i = 0; i < maxIters; i += 1) {
      if (options.signal?.aborted) throw options.signal.reason ?? new Error('aborted');
      if (this.contextWindow && Number.isFinite(this.contextWindow)) {
        const compacted =
          process.env.MUGIL_IDE_COMPACTION_V2 === '0'
            ? compactToolLoopMessages(msgs, this.contextWindow, { tools: options.tools })
            : await compactToolLoopMessagesV2(msgs, this.contextWindow, {
                tools: options.tools,
                summarizer: this.summarizeCompaction,
              });
        if (compacted.compacted) {
          msgs = compacted.messages;
          savings.savedTokens += compacted.savedTokens;
          if (savings.breakdown) {
            savings.breakdown.caveman += compacted.savedTokens;
          }
          savings.optimisticSavedTokens =
            (savings.optimisticSavedTokens ?? savings.savedTokens) + compacted.savedTokens;
          this.onCompact?.({
            removedCount: compacted.removedCount,
            savedTokens: compacted.savedTokens,
            checkpoint: compacted.checkpoint,
          });
        }
      }
      const completion = await streamCompletion(
        this.handoff,
        msgs,
        this.sized(msgs, options),
        this.handlers,
      );
      usage = this.sum(usage, completion.usage);
      if (!completion.toolCalls || completion.toolCalls.length === 0) {
        return this.finish(completion, msgs, options, usage, toolCalls, savings);
      }

      // Check if we hit the iteration ceiling on this step and can ask user to extend
      if (i === maxIters - 1 && this.onLimitReached) {
        try {
          const extension = await this.onLimitReached({
            currentIterations: i + 1,
            toolCalls: toolCalls + completion.toolCalls.length,
            usage,
          });
          if (typeof extension === 'number' && extension > 0) {
            maxIters += Math.floor(extension);
          }
        } catch {
          // If extension prompt fails or is dismissed, proceed to normal completion
        }
      }

      // Preserve reasoning content and toolCalls for reasoning continuity across iterations
      msgs.push({
        role: 'assistant',
        content: '',
        toolCalls: completion.toolCalls,
        reasoning: completion.thinking,
        reasoningDetails: completion.reasoningDetails,
      });

      // Run contiguous runs of read-only calls concurrently (T5): fewer
      // round-trips for multi-tool turns. Mutating, approval-gated and
      // step-debugged calls stay strictly serial, and results are always
      // appended in the model's original call order.
      const canParallelize =
        process.env.MUGIL_IDE_PARALLEL_TOOLS !== '0' &&
        !(this.stepDebugger && this.stepDebugger.isEnabled());
      let callCursor = 0;
      while (callCursor < completion.toolCalls.length) {
        const firstCall = completion.toolCalls[callCursor]!;
        const batch: ToolCall[] = [firstCall];
        if (canParallelize && READ_ONLY_PARALLEL_TOOLS.has(firstCall.name)) {
          let next = callCursor + 1;
          while (
            next < completion.toolCalls.length &&
            batch.length < MAX_PARALLEL_TOOL_CALLS &&
            READ_ONLY_PARALLEL_TOOLS.has(completion.toolCalls[next]!.name)
          ) {
            batch.push(completion.toolCalls[next]!);
            next += 1;
          }
        }
        callCursor += batch.length;

        // Reserve call indices / notify in call order before starting the batch.
        const batchStartIndex = toolCalls;
        for (const callInBatch of batch) {
          toolCalls += 1;
          this.onTool?.(callInBatch, toolCalls);
        }
        const outcomes =
          batch.length === 1
            ? [await this.execute(batch[0]!, options.registry, options.permission)]
            : await Promise.all(
                batch.map((c) => this.execute(c, options.registry, options.permission)),
              );

        for (let b = 0; b < batch.length; b += 1) {
          const call = batch[b]!;
          const outcome = outcomes[b]!;
          savings.savedTokens += outcome.savedTokens;
          savings.keptTokens += outcome.keptTokens;
          if (savings.breakdown) {
            savings.breakdown.yagni += outcome.yagniSaved;
            savings.breakdown.mcp += outcome.mcpSaved;
          }
          savings.optimisticSavedTokens = savings.savedTokens + (savings.breakdown?.yagni ?? 0);
          this.onToolResult?.(call, outcome, batchStartIndex + b + 1);
          const signature = `${call.name}:${call.arguments}`;
          const times = (denials.get(signature) ?? 0) + (outcome.ok ? 0 : 1);
          denials.set(signature, times);
          if (
            !outcome.ok &&
            times > REPEAT_DENIAL_LIMIT &&
            outcome.content.startsWith('Permission denied')
          ) {
            // Same call, same refusal — escalate the instruction in the tool result
            // instead of pushing an invalid duplicate assistant turn.
            msgs.push({
              role: 'tool',
              toolCallId: call.id,
              content:
                `Permission denied again for "${call.name}" (${times} attempts). The permission policy will not change during this turn. ` +
                'Do not retry this call. Either choose tools the policy allows, or finish your turn and tell the user exactly which call needs their approval.',
            });
            continue;
          }
          msgs.push({
            role: 'tool',
            toolCallId: call.id,
            content: outcome.content,
          });
        }
      }
    }

    // Bounded: force a final answer without tools so we never return empty.
    const forcedMessages = [...msgs, { role: 'user' as const, content: MAX_ITERATION_PROMPT }];
    const final = await streamCompletion(
      this.handoff,
      forcedMessages,
      { ...this.sized(forcedMessages, options), tools: undefined },
      this.handlers,
    );
    usage = this.sum(usage, final.usage);
    return this.finish(final, forcedMessages, options, usage, toolCalls, savings);
  }

  /** Re-sizes the output budget against the context accumulated so far. */
  private sized(messages: ChatMessage[], options: ToolLoopRunOptions): ToolLoopRunOptions {
    if (!this.sizeMaxTokens) return options;
    const maxTokens = this.sizeMaxTokens(messages);
    return maxTokens === undefined ? options : { ...options, maxTokens };
  }

  /**
   * Ensures the loop never returns a blank "success". An empty final completion
   * (e.g. a reasoning-only reply from DeepSeek-R1, or a thinking-only Anthropic
   * response) is retried once without tools; if the retry is still empty we
   * surface the reasoning text when present and otherwise throw, so a caller
   * sees a clear error instead of "tokens consumed, no response".
   */
  private async finish(
    completion: HandoffResult,
    messages: ChatMessage[],
    options: ToolLoopRunOptions,
    usage: Usage,
    toolCalls: number,
    savings: InputSavings,
  ): Promise<ToolLoopResult> {
    const rawContent = completion.content.trim();
    const isToolEcho =
      toolCalls > 0 &&
      (rawContent.startsWith('<tool_response') ||
        rawContent.startsWith('</tool_response') ||
        (rawContent.startsWith('<') &&
          (rawContent.includes('tool_') ||
            (rawContent.length < 120 &&
              messages.some(
                (m) =>
                  m.role === 'tool' &&
                  m.content.trim().length > 0 &&
                  (rawContent === `<${m.content.trim()}` || rawContent.includes(m.content.trim())),
              )))) ||
        messages.some(
          (m) =>
            m.role === 'tool' &&
            m.content.trim().length > 0 &&
            (rawContent === `<${m.content.trim()}` ||
              ((m.content.trim().startsWith('✓') ||
                m.content.trim().toLowerCase().includes('task list')) &&
                rawContent === m.content.trim())),
        ));

    if (rawContent.length > 0 && !isToolEcho) {
      return { ...completion, usage, toolCalls, savings };
    }
    const retryPrompt = isToolEcho
      ? 'The tool operations completed. Based on the tool results above, provide your complete and direct answer to the user\'s original request now without calling any tools or echoing tool response tags.'
      : 'Your previous response was empty. Provide your final answer now without calling any tools.';
    // Append to the last message when it is a user message so providers that
    // forbid consecutive same-role messages (Anthropic) still accept the retry.
    const retryMessages = [...messages];
    const last = retryMessages[retryMessages.length - 1];
    if (last && last.role === 'user') {
      retryMessages[retryMessages.length - 1] = {
        ...last,
        content: `${last.content}\n\n${retryPrompt}`,
      };
    } else {
      retryMessages.push({ role: 'user', content: retryPrompt });
    }
    const retry = await streamCompletion(
      this.handoff,
      retryMessages,
      { ...this.sized(retryMessages, options), tools: undefined },
      this.handlers,
    );
    usage = this.sum(usage, retry.usage);
    if (retry.content.trim().length > 0) {
      return { ...retry, usage, toolCalls, savings };
    }
    if (retry.thinking && retry.thinking.trim().length > 0) {
      return { ...retry, content: retry.thinking, usage, toolCalls, savings };
    }
    // Rather than throwing a fatal ToolError that crashes the conversation turn,
    // return a clean status message with the actions performed so the turn stays valid.
    return {
      ...retry,
      content: `The model completed ${toolCalls} tool operation(s) but produced no further text.`,
      usage,
      toolCalls,
      savings,
    };
  }

  private async execute(
    call: ToolCall,
    registry: ToolRegistry,
    permission?: (call: ToolCall) => boolean | Promise<boolean>,
  ): Promise<{
    content: string;
    ok: boolean;
    savedTokens: number;
    keptTokens: number;
    yagniSaved: number;
    mcpSaved: number;
  }> {
    const none = { savedTokens: 0, keptTokens: 0, yagniSaved: 0, mcpSaved: 0 };
    let activeCall = call;

    if (this.stepDebugger && this.stepDebugger.isEnabled()) {
      const decision = await this.stepDebugger.intercept(activeCall);
      if (decision.action === 'abort') {
        throw new Error(`Tool execution aborted by developer in Step Debugger: ${activeCall.name}`);
      }
      if (decision.action === 'skip') {
        return {
          content:
            decision.skipOutput ?? `[Skipped by developer in Step Debugger: ${activeCall.name}]`,
          ok: true,
          ...none,
        };
      }
      if (decision.action === 'edit' && decision.modifiedArguments !== undefined) {
        activeCall = { ...activeCall, arguments: decision.modifiedArguments };
      }
    }

    const executor = registry[activeCall.name];
    if (!executor) {
      return { content: `Error: unknown tool "${activeCall.name}"`, ok: false, ...none };
    }
    if (permission) {
      let allowed = true;
      try {
        allowed = await permission(activeCall);
      } catch {
        allowed = false;
      }
      if (!allowed) {
        return {
          content:
            'Permission denied: the user did not approve the "' +
            `${activeCall.name}" tool call. Explain what you wanted to do and ask for approval, or find another approach that does not need this tool.`,
          ok: false,
          ...none,
        };
      }
    }
    try {
      const raw = await executor(activeCall);
      let content = typeof raw === 'string' ? raw : String(raw ?? '');
      let savedTokens = 0;
      let yagniSaved = 0;
      let mcpSaved = 0;

      // Detect read_skeleton avoided tokens
      const skelMatch = content.match(/\/\* \[read_skeleton: saved ~(\d+) tokens/);
      if (skelMatch) {
        yagniSaved = Number(skelMatch[1]) || 0;
      }

      if (content.length > 400) {
        const before = countTokens(content);
        content = compressCommandOutput(content, { maxLineLength: 400 }).text;
        const rtkSaved = Math.max(0, before - countTokens(content));
        savedTokens += rtkSaved;
        mcpSaved += rtkSaved;
      }
      const envMaxChars =
        process.env.MUGIL_IDE_MAX_TOOL_OUTPUT_CHARS ?? process.env.MUGIL_IDE_MAX_TOOL_CHARS;
      const parsedMaxChars = envMaxChars ? Number(envMaxChars) : NaN;
      if (Number.isFinite(parsedMaxChars) && parsedMaxChars > 0) {
        const maxToolOutputChars = Math.floor(parsedMaxChars);
        if (content.length > maxToolOutputChars) {
          const beforeTrunc = countTokens(content);
          const blobId = globalBlobStore.put(content);
          content =
            content.slice(0, maxToolOutputChars) +
            `\n\n… [output truncated: ${content.length - maxToolOutputChars} characters omitted to conserve context | Cached as ${blobId} (use read_blob tool to retrieve specific chunks)]`;
          const truncSaved = Math.max(0, beforeTrunc - countTokens(content));
          savedTokens += truncSaved;
          mcpSaved += truncSaved;
        }
      }
      // Tool output is the most likely way a secret reaches the model (a `cat
      // .env`, an auth header in a stack trace). Tokenize it here so the value
      // stays in the local vault and only the placeholder crosses the wire.
      content = globalSecretVault.tokenize(content).text;
      return {
        content,
        ok: true,
        savedTokens,
        keptTokens: countTokens(content),
        yagniSaved,
        mcpSaved,
      };
    } catch (err) {
      return {
        content: globalSecretVault.tokenize(
          `Error: ${err instanceof Error ? err.message : String(err)}`,
        ).text,
        ok: false,
        ...none,
      };
    }
  }

  private sum(a: Usage, b: Usage): Usage {
    const cachedTokens = (a.cachedTokens ?? 0) + (b.cachedTokens ?? 0);
    return {
      promptTokens: a.promptTokens + b.promptTokens,
      completionTokens: a.completionTokens + b.completionTokens,
      totalTokens: a.totalTokens + b.totalTokens,
      ...(cachedTokens > 0 ? { cachedTokens } : {}),
    };
  }
}
