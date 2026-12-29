/**
 * Automatic Model-Aware Context Compaction
 * ========================================
 * Keeps multi-turn conversations and long agentic ToolLoop runs within the
 * active model's physical `contextWindow` without enforcing arbitrary fixed
 * token, turn, or tool-call limits.
 */
import type { ChatMessage, ToolDefinition } from '../../types.js';
import {
  budgetConversationHistory,
  type ConversationTurn,
  type HistoryBudgetResult,
} from '../../history.js';
import { countTokens } from '../../token/tokenizer.js';
import { rtkStrategy } from '../rtk/index.js';
import {
  CHECKPOINT_MARKER,
  deriveCheckpointFromSteps,
  emptyCheckpoint,
  fillEmptySections,
  mergeCheckpoints,
  parseCheckpoint,
  renderCheckpoint,
  type BlobSink,
} from './checkpoint.js';

export const DEFAULT_COMPACTION_RATIO = 0.75;
export const DEFAULT_CONTEXT_RESERVE_TOKENS = 2048;

/**
 * Computes the token threshold at which auto-compaction triggers for a model
 * context window. Returns `Infinity` when `contextWindow` is non-finite.
 */
export function computeCompactionThreshold(
  contextWindow: number,
  reserveTokens = DEFAULT_CONTEXT_RESERVE_TOKENS,
): number {
  if (!Number.isFinite(contextWindow) || contextWindow <= 0) {
    return Number.POSITIVE_INFINITY;
  }
  const ratioTarget = Math.floor(contextWindow * DEFAULT_COMPACTION_RATIO);
  const reserveTarget = Math.max(1024, contextWindow - reserveTokens);
  return Math.max(1024, Math.min(ratioTarget, reserveTarget));
}

export interface AutoCompactHistoryOptions {
  /** Model's physical context window in tokens. */
  contextWindow: number;
  /** Optional token reserve for system prompt, tools, and response headroom. */
  reserveTokens?: number;
  /** Optional explicit user/budget cap; when finite and tighter, it is honored. */
  explicitBudget?: number;
  /** Compress older kept turns with Caveman/RTK. Default true. */
  compactOlderTurns?: boolean;
  /** Optional LLM summarizer for evicted turns (falls back to structured compaction). */
  summarize?: (evictedTurns: ConversationTurn[]) => Promise<string>;
}

/**
 * Automatically compacts multi-turn history when it approaches the active
 * model's context window (or an explicit finite budget). Uses an optional
 * background/LLM summarizer and falls back instantaneously to deterministic
 * structured compaction (`buildAutonomousCompaction`).
 */
export async function autoCompactHistory(
  turns: ConversationTurn[],
  options: AutoCompactHistoryOptions,
): Promise<HistoryBudgetResult> {
  const modelThreshold = computeCompactionThreshold(
    options.contextWindow,
    options.reserveTokens ?? DEFAULT_CONTEXT_RESERVE_TOKENS,
  );
  const effectiveBudget =
    options.explicitBudget !== undefined && Number.isFinite(options.explicitBudget)
      ? Math.min(modelThreshold, options.explicitBudget)
      : modelThreshold;

  const budgeted = budgetConversationHistory(turns, effectiveBudget, {
    compactOlderTurns: options.compactOlderTurns ?? true,
  });

  if (budgeted.evictedTurns.length > 0 && options.summarize) {
    try {
      const llmSummary = (await options.summarize(budgeted.evictedTurns)).trim();
      if (llmSummary.length > 0) {
        const formatted = `[Auto context compaction — ${budgeted.evictedTurns.length} earlier turns summarized]\n${llmSummary}`;
        const prevSummaryToks = budgeted.compactedSummary
          ? countTokens(budgeted.compactedSummary)
          : 0;
        const newSummaryToks = countTokens(formatted);
        budgeted.compactedSummary = formatted;
        budgeted.compressionSavings.keptTokens = Math.max(
          0,
          budgeted.compressionSavings.keptTokens - prevSummaryToks + newSummaryToks,
        );
      }
    } catch {
      // Keep deterministic buildAutonomousCompaction summary on failure.
    }
  }

  return budgeted;
}

export interface ToolLoopCompactResult {
  messages: ChatMessage[];
  compacted: boolean;
  removedCount: number;
  savedTokens: number;
  /** Rendered checkpoint text for compaction v2 (undefined for the v1 digest). */
  checkpoint?: string;
}

function messageTokens(msg: ChatMessage): number {
  let total = countTokens(msg.content || '');
  if (msg.toolCalls && msg.toolCalls.length > 0) {
    for (const tc of msg.toolCalls) {
      total += countTokens(tc.name) + countTokens(tc.arguments) + 8;
    }
  }
  return total;
}

function summarizeLoopStep(step: ChatMessage[]): string {
  const lines: string[] = [];
  for (const m of step) {
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
      const calls = m.toolCalls
        .map((c) => `${c.name}(${c.arguments.replace(/\s+/g, ' ').slice(0, 90)})`)
        .join(', ');
      lines.push(`• Called: ${calls}`);
    } else if (m.role === 'tool') {
      const dense = rtkStrategy(m.content).text.replace(/\s+/g, ' ').slice(0, 180);
      lines.push(`  → Result: ${dense}`);
    } else if (m.content.trim().length > 0) {
      lines.push(`• ${m.role}: ${m.content.replace(/\s+/g, ' ').slice(0, 160)}`);
    }
  }
  return lines.join('\n');
}

/**
 * Compacts intermediate ToolLoop messages when accumulated tool call/result
 * chains approach `contextWindow`, preserving system messages, the initial
 * user prompt, and the newest complete tool-call steps.
 */
export function compactToolLoopMessages(
  messages: ChatMessage[],
  contextWindow: number,
  options?: { tools?: ToolDefinition[]; reserveTokens?: number },
): ToolLoopCompactResult {
  if (!Number.isFinite(contextWindow) || contextWindow <= 0) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  const toolsTokens = options?.tools ? countTokens(JSON.stringify(options.tools)) : 0;
  const threshold = computeCompactionThreshold(
    contextWindow,
    options?.reserveTokens ?? DEFAULT_CONTEXT_RESERVE_TOKENS,
  );
  const currentMessageTokens = messages.reduce((sum, m) => sum + messageTokens(m), 0);
  const totalBefore = currentMessageTokens + toolsTokens;

  if (totalBefore <= threshold) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  // Partition leading system messages + first user message anchor.
  const systems: ChatMessage[] = [];
  let idx = 0;
  while (idx < messages.length && messages[idx]!.role === 'system') {
    systems.push(messages[idx]!);
    idx += 1;
  }
  const firstUser: ChatMessage | undefined =
    idx < messages.length && messages[idx]!.role === 'user' ? messages[idx]! : undefined;
  if (firstUser) idx += 1;

  const rest = messages.slice(idx);
  if (rest.length <= 2) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  // Group remaining messages into atomic steps so assistant(toolCalls) + tool results stay paired.
  const steps: ChatMessage[][] = [];
  let cursor = 0;
  while (cursor < rest.length) {
    const cur = rest[cursor]!;
    if (cur.role === 'assistant' && cur.toolCalls && cur.toolCalls.length > 0) {
      const group: ChatMessage[] = [cur];
      cursor += 1;
      while (cursor < rest.length && rest[cursor]!.role === 'tool') {
        group.push(rest[cursor]!);
        cursor += 1;
      }
      steps.push(group);
    } else {
      steps.push([cur]);
      cursor += 1;
    }
  }

  if (steps.length <= 1) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  const fixedTokens =
    toolsTokens +
    systems.reduce((s, m) => s + messageTokens(m), 0) +
    (firstUser ? messageTokens(firstUser) : 0);
  const availableForSteps = Math.max(512, threshold - fixedTokens - 256);

  // Keep newest steps within availableForSteps (always keep at least the latest step).
  const keptSteps: ChatMessage[][] = [];
  let usedTokens = 0;
  let splitIndex = steps.length;
  for (let s = steps.length - 1; s >= 0; s -= 1) {
    const step = steps[s]!;
    const stepCost = step.reduce((sum, m) => sum + messageTokens(m), 0);
    if (keptSteps.length > 0 && usedTokens + stepCost > availableForSteps) {
      break;
    }
    keptSteps.unshift(step);
    usedTokens += stepCost;
    splitIndex = s;
  }

  const evictedSteps = steps.slice(0, splitIndex);
  if (evictedSteps.length === 0) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  const digestLines = evictedSteps.map(summarizeLoopStep).filter(Boolean);
  const summaryBlock = [
    `[Autonomous mid-loop context compaction — ${evictedSteps.length} earlier step(s) summarized]:`,
    ...digestLines,
  ].join('\n');

  const compactedMessages: ChatMessage[] = [...systems];
  if (firstUser) {
    // Strip any prior mid-loop compaction suffix if compacting multiple times in one loop.
    const marker = '\n\n[Autonomous mid-loop context compaction';
    const baseContent = firstUser.content.includes(marker)
      ? firstUser.content.slice(0, firstUser.content.indexOf(marker))
      : firstUser.content;
    compactedMessages.push({
      ...firstUser,
      content: `${baseContent}\n\n${summaryBlock}`,
    });
  } else {
    compactedMessages.push({ role: 'user', content: summaryBlock });
  }
  for (const step of keptSteps) {
    compactedMessages.push(...step);
  }

  const totalAfter =
    compactedMessages.reduce((sum, m) => sum + messageTokens(m), 0) + toolsTokens;
  const removedCount = evictedSteps.reduce((sum, s) => sum + s.length, 0);
  const savedTokens = Math.max(0, totalBefore - totalAfter);

  return {
    messages: compactedMessages,
    compacted: true,
    removedCount,
    savedTokens,
  };
}

// ---------------------------------------------------------------------------
// Compaction v2 (T2): anchored, mergeable, recoverable checkpoints
// ---------------------------------------------------------------------------

export interface ToolLoopCompactV2Options {
  tools?: ToolDefinition[];
  reserveTokens?: number;
  /**
   * Optional LLM summariser. Receives the evicted messages and the previous
   * checkpoint text (if any); returns checkpoint markdown (same schema) or
   * null/empty. On throw or empty output the deterministic checkpoint is kept.
   */
  summarizer?: (
    evicted: ChatMessage[],
    previousCheckpoint: string | null,
  ) => Promise<string | null>;
  blobStore?: BlobSink;
  /** Token headroom reserved for the rendered checkpoint (default 700). */
  checkpointReserveTokens?: number;
}

/**
 * Anchored mid-loop compaction. Unlike v1 (which injects a truncated step
 * digest into the first user message), v2:
 *  - writes a structured checkpoint message (`[Context checkpoint v2`) with a
 *    task anchor, decisions, file manifest and evidence;
 *  - merges with any previous checkpoint instead of re-summarising it;
 *  - never edits earlier messages (kept steps stay byte-identical, which keeps
 *    the provider's cached prefix valid from the checkpoint forward);
 *  - keeps every evicted step's tool output recoverable via `blob:<id>`.
 */
export async function compactToolLoopMessagesV2(
  messages: ChatMessage[],
  contextWindow: number,
  options: ToolLoopCompactV2Options = {},
): Promise<ToolLoopCompactResult> {
  if (!Number.isFinite(contextWindow) || contextWindow <= 0) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }
  const toolsTokens = options.tools ? countTokens(JSON.stringify(options.tools)) : 0;
  const threshold = computeCompactionThreshold(
    contextWindow,
    options.reserveTokens ?? DEFAULT_CONTEXT_RESERVE_TOKENS,
  );
  const currentMessageTokens = messages.reduce((sum, m) => sum + messageTokens(m), 0);
  const totalBefore = currentMessageTokens + toolsTokens;
  if (totalBefore <= threshold) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  const systems: ChatMessage[] = [];
  let idx = 0;
  while (idx < messages.length && messages[idx]!.role === 'system') {
    systems.push(messages[idx]!);
    idx += 1;
  }

  // A previous checkpoint is the first non-system message; otherwise the first
  // non-system user message is the original task anchor.
  let previousCheckpointText: string | null = null;
  let firstUser: ChatMessage | undefined;
  if (
    idx < messages.length &&
    messages[idx]!.role === 'user' &&
    messages[idx]!.content.includes(CHECKPOINT_MARKER)
  ) {
    previousCheckpointText = messages[idx]!.content;
    idx += 1;
  } else if (idx < messages.length && messages[idx]!.role === 'user') {
    firstUser = messages[idx];
    idx += 1;
  }

  const rest = messages.slice(idx);
  if (rest.length === 0) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  // Group into atomic steps (assistant tool call + its tool results stay paired).
  const steps: ChatMessage[][] = [];
  let cursor = 0;
  while (cursor < rest.length) {
    const cur = rest[cursor]!;
    if (cur.role === 'assistant' && cur.toolCalls && cur.toolCalls.length > 0) {
      const group: ChatMessage[] = [cur];
      cursor += 1;
      while (cursor < rest.length && rest[cursor]!.role === 'tool') {
        group.push(rest[cursor]!);
        cursor += 1;
      }
      steps.push(group);
    } else {
      steps.push([cur]);
      cursor += 1;
    }
  }
  // Need at least two steps so evicting some leaves recent context intact.
  if (steps.length <= 1) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  const checkpointReserve = Math.max(256, options.checkpointReserveTokens ?? 700);
  const fixedTokens =
    toolsTokens +
    systems.reduce((sum, m) => sum + messageTokens(m), 0) +
    (firstUser ? messageTokens(firstUser) : 0) +
    (previousCheckpointText ? countTokens(previousCheckpointText) : 0);
  const availableForSteps = Math.max(512, threshold - fixedTokens - 256 - checkpointReserve);

  const keptSteps: ChatMessage[][] = [];
  let usedTokens = 0;
  let splitIndex = steps.length;
  for (let s = steps.length - 1; s >= 0; s -= 1) {
    const step = steps[s]!;
    const stepCost = step.reduce((sum, m) => sum + messageTokens(m), 0);
    if (keptSteps.length > 0 && usedTokens + stepCost > availableForSteps) break;
    keptSteps.unshift(step);
    usedTokens += stepCost;
    splitIndex = s;
  }
  const evictedSteps = steps.slice(0, splitIndex);
  if (evictedSteps.length === 0) {
    return { messages, compacted: false, removedCount: 0, savedTokens: 0 };
  }

  const evictedMessages = evictedSteps.flat();
  const deterministic = deriveCheckpointFromSteps(previousCheckpointText, evictedMessages, {
    firstUser: firstUser?.content,
    blobStore: options.blobStore,
  });

  let checkpoint = deterministic;
  if (options.summarizer) {
    try {
      const modelText = await options.summarizer(evictedMessages, previousCheckpointText);
      if (modelText && modelText.trim().length > 0) {
        const parsed = parseCheckpoint(modelText);
        if (parsed) {
          checkpoint = mergeCheckpoints(fillEmptySections(parsed, deterministic), deterministic);
        } else {
          const prose = modelText.replace(/\s+/g, ' ').trim().slice(0, 600);
          checkpoint = mergeCheckpoints(deterministic, {
            ...emptyCheckpoint(),
            decisions: [`Summary: ${prose}`],
          });
        }
      }
    } catch {
      checkpoint = deterministic;
    }
  }

  const checkpointText = renderCheckpoint(checkpoint, {
    compactedSteps: evictedSteps.length,
    hadPrevious: Boolean(previousCheckpointText),
  });
  const compactedMessages: ChatMessage[] = [
    ...systems,
    { role: 'user', content: checkpointText },
    ...keptSteps.flat(),
  ];

  const totalAfter =
    compactedMessages.reduce((sum, m) => sum + messageTokens(m), 0) + toolsTokens;
  const removedCount = evictedSteps.reduce((sum, step) => sum + step.length, 0);
  const savedTokens = Math.max(0, totalBefore - totalAfter);
  return {
    messages: compactedMessages,
    compacted: true,
    removedCount,
    savedTokens,
    checkpoint: checkpointText,
  };
}
