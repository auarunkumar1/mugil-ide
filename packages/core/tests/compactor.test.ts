import {
  autoCompactHistory,
  compactToolLoopMessages,
  computeCompactionThreshold,
} from '../src/modules/compaction/compactor.js';
import type { ChatMessage } from '../src/types.js';
import { ToolLoop } from '../src/modules/tool-loop/index.js';
import { HandoffManager } from '../src/modules/handoff/index.js';
import type { ProviderClient } from '../src/modules/handoff/provider.js';

describe('Model-Aware Auto Context Compaction', () => {
  it('computes thresholds scaled to the model contextWindow', () => {
    expect(computeCompactionThreshold(8000, 1024)).toBe(6000);
    expect(computeCompactionThreshold(200_000, 2048)).toBe(150_000);
    expect(computeCompactionThreshold(Number.POSITIVE_INFINITY)).toBe(Number.POSITIVE_INFINITY);
  });

  it('keeps all turns verbatim when under threshold, and compacts older turns when over', async () => {
    const smallTurns = [
      { prompt: 'hi', response: 'hello' },
      { prompt: 'status', response: 'all good' },
    ];
    const untouched = await autoCompactHistory(smallTurns, { contextWindow: 128_000 });
    expect(untouched.droppedCount).toBe(0);
    expect(untouched.turns).toHaveLength(2);

    const largeTurns = Array.from({ length: 8 }, (_, i) => ({
      prompt: `task-${i} ` + 'code '.repeat(250),
      response: `done-${i} ` + 'output '.repeat(250),
    }));
    const compacted = await autoCompactHistory(largeTurns, {
      contextWindow: 4000,
      summarize: async (evicted) => `LLM digest of ${evicted.length} turns`,
    });
    expect(compacted.droppedCount).toBeGreaterThan(0);
    expect(compacted.compactedSummary).toContain('LLM digest of');
    expect(compacted.turns[compacted.turns.length - 1]!.prompt).toContain('task-7');
  });

  it('falls back to deterministic structured compaction if LLM summarizer throws', async () => {
    const turns = Array.from({ length: 6 }, (_, i) => ({
      prompt: `step-${i} ` + 'alpha '.repeat(200),
      response: `res-${i} ` + 'beta '.repeat(200),
    }));
    const compacted = await autoCompactHistory(turns, {
      contextWindow: 3000,
      summarize: async () => {
        throw new Error('offline');
      },
    });
    expect(compacted.droppedCount).toBeGreaterThan(0);
    expect(compacted.compactedSummary).toContain('Autonomous context compaction');
  });

  it('compacts intermediate ToolLoop steps while keeping system, initial user, and newest step paired', () => {
    const hugeText1 = Array.from({ length: 260 }, (_, i) => `alpha_entry_${i}: detail_${i * 13}`).join('\n');
    const hugeText2 = Array.from({ length: 260 }, (_, i) => `beta_entry_${i}: detail_${i * 17}`).join('\n');
    const msgs: ChatMessage[] = [
      { role: 'system', content: 'sys prompt' },
      { role: 'user', content: 'refactor everything' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c1', name: 'read_file', arguments: '{"path":"a.ts"}' }],
      },
      { role: 'tool', toolCallId: 'c1', content: hugeText1 },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c2', name: 'read_file', arguments: '{"path":"b.ts"}' }],
      },
      { role: 'tool', toolCallId: 'c2', content: hugeText2 },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c3', name: 'edit_file', arguments: '{"path":"c.ts"}' }],
      },
      { role: 'tool', toolCallId: 'c3', content: 'ok edited c.ts' },
    ];

    const res = compactToolLoopMessages(msgs, 4000, { reserveTokens: 512 });
    expect(res.compacted).toBe(true);
    expect(res.removedCount).toBeGreaterThanOrEqual(2);
    expect(res.messages[0]!.role).toBe('system');
    expect(res.messages[1]!.role).toBe('user');
    expect(res.messages[1]!.content).toContain('refactor everything');
    expect(res.messages[1]!.content).toContain('Autonomous mid-loop context compaction');
    // Latest tool step remains intact and paired.
    const last = res.messages[res.messages.length - 1]!;
    expect(last.role).toBe('tool');
    expect(last.toolCallId).toBe('c3');
  });

  it('runs ToolLoop indefinitely without artificial iteration cap and triggers mid-loop compaction', async () => {
    let callCount = 0;
    const compactEvents: number[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async () => {
        callCount += 1;
        // Exceed the old default 20-iteration cap (25 iterations).
        if (callCount <= 25) {
          return {
            provider: 'openai',
            model: 'gpt-4o',
            content: '',
            toolCalls: [{ id: `t${callCount}`, name: 'ping', arguments: '{}' }],
            usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
          };
        }
        return {
          provider: 'openai',
          model: 'gpt-4o',
          content: 'finished 25 tool iterations',
          usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
        };
      },
    };

    const loop = new ToolLoop({
      handoff: new HandoffManager({ client, models: [] }),
      contextWindow: 3000,
      onCompact: (info) => compactEvents.push(info.removedCount),
    });

    let iter = 0;
    const result = await loop.run([{ role: 'user', content: 'run 25 steps' }], {
      tools: [{ name: 'ping', description: 'ping', parameters: { type: 'object', properties: {} } }],
      registry: {
        ping: async () => {
          iter += 1;
          return Array.from(
            { length: 80 },
            (_, j) => `step_${iter}_row_${j}: metric_${iter * 100 + j}`,
          ).join('\n');
        },
      },
    });

    expect(result.toolCalls).toBe(25);
    expect(result.content).toBe('finished 25 tool iterations');
    expect(compactEvents.length).toBeGreaterThan(0);
  });
});
