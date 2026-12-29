import { compactToolLoopMessagesV2 } from '../src/modules/compaction/compactor.js';
import {
  renderCheckpoint,
  parseCheckpoint,
  mergeCheckpoints,
  deriveCheckpointFromSteps,
  emptyCheckpoint,
  CHECKPOINT_MARKER,
} from '../src/modules/compaction/checkpoint.js';
import { ToolLoop } from '../src/modules/tool-loop/index.js';
import { HandoffManager } from '../src/modules/handoff/index.js';
import type { ProviderClient } from '../src/modules/handoff/provider.js';
import type { ChatMessage, CompletionResult, ModelSpec } from '../src/types.js';

function huge(label: string, lines = 220): string {
  return Array.from({ length: lines }, (_, i) => `${label}_${i}: payload_${i * 17}`).join('\n');
}

describe('compaction v2 checkpoint schema', () => {
  it('renders and parses a checkpoint round-trip', () => {
    const cp = {
      task: ['refactor the parser'],
      constraints: ['do not touch public API'],
      decisions: ['keep tokenizer synchronous'],
      files: [{ path: 'src/parser.ts', hash: 'deadbeef', note: 'edited' }],
      evidence: ['$ npm test → 12 passed · full output: blob:abc (read_blob restores it)'],
      nextSteps: ['run the smoke suite'],
    };
    const text = renderCheckpoint(cp, { compactedSteps: 4, hadPrevious: false });
    expect(text.startsWith(CHECKPOINT_MARKER)).toBe(true);
    expect(text).toContain('## Task & acceptance criteria');
    expect(text).toContain('## Files touched (manifest)');
    const parsed = parseCheckpoint(text);
    expect(parsed).not.toBeNull();
    expect(parsed!.task).toEqual(cp.task);
    expect(parsed!.files).toEqual(cp.files);
    expect(parsed!.evidence).toEqual(cp.evidence);
    expect(parsed!.nextSteps).toEqual(cp.nextSteps);
    expect(parseCheckpoint('not a checkpoint')).toBeNull();
  });

  it('merges append-only: old decisions survive, files merge by path', () => {
    const base = {
      ...emptyCheckpoint(),
      task: ['task one'],
      decisions: ['old decision'],
      files: [{ path: 'a.ts', hash: '11111111', note: 'edited' }],
      evidence: ['first evidence'],
    };
    const addition = {
      ...emptyCheckpoint(),
      task: ['task one', 'task two'],
      decisions: ['old decision', 'new decision'],
      files: [
        { path: 'a.ts', hash: '22222222', note: 'patched' },
        { path: 'b.ts', hash: '33333333', note: 'written' },
      ],
      evidence: ['second evidence'],
      nextSteps: ['next'],
    };
    const merged = mergeCheckpoints(base, addition);
    expect(merged.task).toEqual(['task one', 'task two']);
    expect(merged.decisions).toEqual(['old decision', 'new decision']);
    expect(merged.files).toEqual([
      { path: 'a.ts', hash: '22222222', note: 'patched' },
      { path: 'b.ts', hash: '33333333', note: 'written' },
    ]);
    expect(merged.evidence).toEqual(['first evidence', 'second evidence']);
    expect(merged.nextSteps).toEqual(['next']);
  });

  it('derives a manifest, evidence with blob handles and decisions deterministically', () => {
    const put = jest.fn(() => 'BLOB42');
    const evicted: ChatMessage[] = [
      { role: 'user', content: 'fix the failing test in c.ts' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          { id: 'c1', name: 'read_file', arguments: '{"path":"a.ts"}' },
          { id: 'c2', name: 'edit_file', arguments: '{"path":"a.ts","target":"x","replacement":"y"}' },
          { id: 'c3', name: 'run_command', arguments: '{"command":"npm test"}' },
        ],
      },
      { role: 'tool', toolCallId: 'c1', content: '1: export const x = 1;' },
      { role: 'tool', toolCallId: 'c2', content: '✓ Successfully edited a.ts' },
      { role: 'tool', toolCallId: 'c3', content: huge('test-output', 80) },
    ];
    const cp = deriveCheckpointFromSteps(null, evicted, {
      firstUser: 'fix the failing test in c.ts',
      blobStore: { put },
    });
    expect(cp.task).toEqual(['fix the failing test in c.ts']);
    expect(cp.files).toEqual([
      expect.objectContaining({ path: 'a.ts', note: 'edited' }),
    ]);
    expect(cp.files[0]!.hash).toMatch(/^[0-9a-f]{8}$/);
    expect(cp.evidence.join('\n')).toContain('$ npm test → test-output_0');
    expect(cp.evidence.join('\n')).toContain('blob:BLOB42');
    expect(put).toHaveBeenCalledTimes(1);
    expect(cp.decisions.join('\n')).toContain('read_file(a.ts) → 1: export const x = 1;');
  });
});

describe('compactToolLoopMessagesV2 (anchored mid-loop compaction)', () => {
  function bigConversation(): ChatMessage[] {
    return [
      { role: 'system', content: 'sys prompt' },
      { role: 'user', content: 'refactor everything safely' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c3', name: 'run_command', arguments: '{"command":"npm test"}' }],
      },
      { role: 'tool', toolCallId: 'c3', content: huge('testlog') },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c1', name: 'read_file', arguments: '{"path":"a.ts"}' }],
      },
      { role: 'tool', toolCallId: 'c1', content: huge('alpha') },
      {
        role: 'assistant',
        content: '',
        toolCalls: [
          { id: 'c2', name: 'edit_file', arguments: '{"path":"c.ts","target":"old","replacement":"new"}' },
        ],
      },
      { role: 'tool', toolCallId: 'c2', content: huge('edited', 200) },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c4', name: 'read_file', arguments: '{"path":"keep.txt"}' }],
      },
      { role: 'tool', toolCallId: 'c4', content: 'short keep result' },
    ];
  }

  it('creates one checkpoint message, preserves the task anchor and keeps the newest step paired', async () => {
    const msgs = bigConversation();
    const res = await compactToolLoopMessagesV2(msgs, 3600, { reserveTokens: 512 });
    expect(res.compacted).toBe(true);
    expect(res.removedCount).toBeGreaterThanOrEqual(2);
    expect(res.messages[0]!.role).toBe('system');
    const checkpoint = res.messages[1]!;
    expect(checkpoint.role).toBe('user');
    expect(checkpoint.content).toContain('[Context checkpoint v2');
    expect(checkpoint.content).toContain('## Task & acceptance criteria');
    expect(checkpoint.content).toContain('refactor everything safely');
    expect(checkpoint.content).toContain('c.ts');
    expect(checkpoint.content).toContain('$ npm test');
    expect(checkpoint.content).toContain('blob:');
    // Messages are never mutated: original input array stays untouched.
    expect(msgs[1]!.content).toBe('refactor everything safely');
    // Latest step remains intact and paired at the end.
    const last = res.messages[res.messages.length - 1]!;
    const prev = res.messages[res.messages.length - 2]!;
    if (last.role === 'tool') {
      expect(last.toolCallId).toBe('c4');
      expect(prev.role).toBe('assistant');
      expect(prev.toolCalls?.[0]!.id).toBe('c4');
    } else {
      expect(last.role).toBe('assistant');
      expect(last.toolCalls?.[0]!.id).toBe('c4');
    }
  });

  it('merges with a previous checkpoint on a second compaction instead of shrinking it', async () => {
    const first = await compactToolLoopMessagesV2(bigConversation(), 3600, { reserveTokens: 512 });
    expect(first.compacted).toBe(true);
    // Append another huge step so the checkpointed history compacts again.
    const more: ChatMessage[] = [
      ...first.messages,
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c5', name: 'write_file', arguments: '{"path":"d.ts","content":"export const d = 4;"}' }],
      },
      { role: 'tool', toolCallId: 'c5', content: '✓ wrote d.ts' },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c6', name: 'read_file', arguments: '{"path":"huge.txt"}' }],
      },
      { role: 'tool', toolCallId: 'c6', content: huge('omega', 300) },
      {
        role: 'assistant',
        content: '',
        toolCalls: [{ id: 'c7', name: 'read_file', arguments: '{"path":"keep.txt"}' }],
      },
      { role: 'tool', toolCallId: 'c7', content: 'short keep result' },
    ];
    const second = await compactToolLoopMessagesV2(more, 3600, { reserveTokens: 512 });
    expect(second.compacted).toBe(true);
    const checkpointMsgs = second.messages.filter(
      (m) => m.role === 'user' && m.content.includes(CHECKPOINT_MARKER),
    );
    expect(checkpointMsgs).toHaveLength(1);
    const content = checkpointMsgs[0]!.content;
    expect(content).toContain('merged with earlier checkpoint');
    // Earlier anchor + manifest survive the second compaction.
    expect(content).toContain('refactor everything safely');
    expect(content).toContain('c.ts');
    expect(content).toContain('d.ts');
    // No message from the first compaction's checkpoint is duplicated.
    expect(content.split('refactor everything safely').length - 1).toBe(1);
  });

  it('uses the summariser when provided but keeps deterministic facts (manifest, receipts)', async () => {
    const summarizer = jest.fn(async () => [
      '## Task & acceptance criteria',
      '- refactor everything safely',
      '## Constraints & preferences',
      '- keep tests green',
      '## Decisions & rationale',
      '- Model decision: route through the new helper',
      '## Files touched (manifest)',
      '- (none yet)',
      '## Verified evidence',
      '- (none yet)',
      '## Open questions / next steps',
      '- verify on windows',
    ].join('\n'));
    const res = await compactToolLoopMessagesV2(bigConversation(), 3600, {
      reserveTokens: 512,
      summarizer,
    });
    expect(summarizer).toHaveBeenCalledTimes(1);
    const content = res.messages[1]!.content;
    expect(content).toContain('Model decision: route through the new helper');
    expect(content).toContain('keep tests green');
    expect(content).toContain('verify on windows');
    // Deterministic manifest/evidence still present even though the model left them as "(none yet)".
    expect(content).toContain('c.ts');
    expect(content).toContain('$ npm test');
  });

  it('falls back to the deterministic checkpoint when the summariser fails', async () => {
    const res = await compactToolLoopMessagesV2(bigConversation(), 3600, {
      reserveTokens: 512,
      summarizer: async () => {
        throw new Error('provider down');
      },
    });
    expect(res.compacted).toBe(true);
    expect(res.messages[1]!.content).toContain('refactor everything safely');
    expect(res.messages[1]!.content).toContain('c.ts');
  });

  it('does nothing when under threshold or with a single step', async () => {
    const small: ChatMessage[] = [
      { role: 'system', content: 's' },
      { role: 'user', content: 'hi' },
      { role: 'assistant', content: 'hello' },
    ];
    const res = await compactToolLoopMessagesV2(small, 8000);
    expect(res.compacted).toBe(false);
    expect(res.messages).toBe(small);
  });
});

describe('ToolLoop parallel read-only execution (T5)', () => {
  const MODELS: ModelSpec[] = [
    { id: 'gpt-test', tier: 'standard', costPerMTokIn: 0, costPerMTokOut: 0, contextWindow: 64_000 },
  ];

  it('runs contiguous read-only calls concurrently and keeps mutating calls serial in order', async () => {
    const events: string[] = [];
    let activeReads = 0;
    let maxActiveReads = 0;
    const read = (id: string) => async () => {
      activeReads += 1;
      maxActiveReads = Math.max(maxActiveReads, activeReads);
      events.push(`start-${id}`);
      await new Promise((r) => setTimeout(r, 25));
      events.push(`end-${id}`);
      activeReads -= 1;
      return `result-${id}`;
    };
    const edit = async () => {
      events.push('start-edit');
      await new Promise((r) => setTimeout(r, 5));
      events.push('end-edit');
      return 'edited';
    };
    // Per-call dispatch needs distinct ids; wrap executors directly.
    const seen: ChatMessage[][] = [];
    let turn = 0;
    const client: ProviderClient = {
      mock: false,
      complete: async (messages: ChatMessage[]): Promise<CompletionResult> => {
        seen.push(messages.map((m) => ({ ...m })));
        turn += 1;
        if (turn === 1) {
          return {
            provider: 'test',
            model: 'gpt-test',
            content: '',
            toolCalls: [
              { id: 'r1', name: 'read_file', arguments: '{"path":"a"}' },
              { id: 'r2', name: 'list_files', arguments: '{}' },
              { id: 'e1', name: 'edit_file', arguments: '{"path":"c"}' },
              { id: 'r3', name: 'read_file', arguments: '{"path":"d"}' },
            ],
            usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
          };
        }
        return {
          provider: 'test',
          model: 'gpt-test',
          content: 'finished',
          usage: { promptTokens: 5, completionTokens: 5, totalTokens: 10 },
        };
      },
    };
    const loop = new ToolLoop({ handoff: new HandoffManager({ client, models: MODELS }) });
    const executors: Record<
      string,
      (call: { id: string; name: string; arguments: string }) => Promise<string>
    > = {
      read_file: async (call) => read(call.id)(),
      list_files: async () => read('r2')(),
      edit_file: async () => edit(),
    };
    const result = await loop.run([{ role: 'user', content: 'go' }], {
      tools: [
        { name: 'read_file', description: 'r', parameters: { type: 'object' } },
        { name: 'list_files', description: 'l', parameters: { type: 'object' } },
        { name: 'edit_file', description: 'e', parameters: { type: 'object' } },
      ],
      registry: executors,
    });
    expect(result.content).toBe('finished');
    expect(result.toolCalls).toBe(4);

    // r1 and r2 overlapped (concurrent), never more than the read-only batch.
    expect(maxActiveReads).toBeGreaterThanOrEqual(2);
    const startEdit = events.indexOf('start-edit');
    expect(startEdit).toBeGreaterThan(events.indexOf('end-r1'));
    expect(startEdit).toBeGreaterThan(events.indexOf('end-r2'));
    expect(events.indexOf('start-r3')).toBeGreaterThan(events.indexOf('end-edit'));
    expect(events.indexOf('start-r3')).toBeLessThan(events.indexOf('end-r3'));

    // Results are appended in the model's original call order.
    const toolMsgs = seen[1]!.filter((m) => m.role === 'tool');
    expect(toolMsgs.map((m) => m.toolCallId)).toEqual(['r1', 'r2', 'e1', 'r3']);
    expect(toolMsgs.map((m) => m.content)).toEqual([
      'result-r1',
      'result-r2',
      'edited',
      'result-r3',
    ]);
  });

  it('runs every tool serially when MUGIL_IDE_PARALLEL_TOOLS=0', async () => {
    const previous = process.env.MUGIL_IDE_PARALLEL_TOOLS;
    process.env.MUGIL_IDE_PARALLEL_TOOLS = '0';
    try {
      let active = 0;
      let maxActive = 0;
      const seen: ChatMessage[][] = [];
      let turn = 0;
      const client: ProviderClient = {
        mock: false,
        complete: async (messages: ChatMessage[]): Promise<CompletionResult> => {
          seen.push(messages.map((m) => ({ ...m })));
          turn += 1;
          if (turn === 1) {
            return {
              provider: 'test',
              model: 'gpt-test',
              content: '',
              toolCalls: [
                { id: 'a', name: 'read_file', arguments: '{}' },
                { id: 'b', name: 'read_file', arguments: '{}' },
              ],
              usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
            };
          }
          return {
            provider: 'test',
            model: 'gpt-test',
            content: 'ok',
            usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
          };
        },
      };
      const loop = new ToolLoop({ handoff: new HandoffManager({ client, models: MODELS }) });
      await loop.run([{ role: 'user', content: 'go' }], {
        tools: [{ name: 'read_file', description: 'r', parameters: { type: 'object' } }],
        registry: {
          read_file: async () => {
            active += 1;
            maxActive = Math.max(maxActive, active);
            await new Promise((r) => setTimeout(r, 10));
            active -= 1;
            return 'x';
          },
        },
      });
      expect(maxActive).toBe(1);
      expect(seen[1]!.filter((m) => m.role === 'tool')).toHaveLength(2);
    } finally {
      if (previous === undefined) delete process.env.MUGIL_IDE_PARALLEL_TOOLS;
      else process.env.MUGIL_IDE_PARALLEL_TOOLS = previous;
    }
  });
});
