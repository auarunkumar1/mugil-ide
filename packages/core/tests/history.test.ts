import {
  budgetConversationHistory,
  renderConversationForSummary,
  getHistoryBudget,
  DEFAULT_HISTORY_BUDGET,
  getMaxHistoryTurns,
  DEFAULT_MAX_HISTORY_TURNS,
  type ConversationTurn,
} from '../src/history.js';

function turn(prompt: string, response: string): ConversationTurn {
  return { prompt, response };
}

describe('budgetConversationHistory', () => {
  it('keeps all turns when they fit the budget, in order', () => {
    const turns = [turn('a', '1'), turn('b', '2'), turn('c', '3')];
    const result = budgetConversationHistory(turns, 10_000);
    expect(result.turns.map((t) => t.prompt)).toEqual(['a', 'b', 'c']);
    expect(result.droppedCount).toBe(0);
  });

  it('keeps the newest turns that fit and drops the oldest', () => {
    // Each turn is ~35 tokens; a 40-token budget fits only the newest.
    const turns = Array.from({ length: 5 }, (_, i) =>
      turn(`prompt-${i} ${'x'.repeat(60)}`, `response-${i} ${'y'.repeat(60)}`),
    );
    const result = budgetConversationHistory(turns, 40);
    expect(result.turns.length).toBeGreaterThan(0);
    expect(result.turns.length).toBeLessThan(5);
    // Oldest kept turn is the newest-overflow boundary — order preserved.
    const prompts = result.turns.map((t) => t.prompt);
    expect(prompts).toEqual([...prompts].sort());
    // The newest turn is always present.
    expect(prompts[prompts.length - 1]).toBe(turns[4]!.prompt);
    expect(result.droppedCount).toBe(5 - result.turns.length);
  });

  it('never drops the newest turn even when it alone exceeds the budget', () => {
    const turns = [turn('tiny', 'x'), turn('huge', 'y'.repeat(10_000))];
    const result = budgetConversationHistory(turns, 100);
    expect(result.turns.map((t) => t.prompt)).toEqual(['huge']);
    expect(result.droppedCount).toBe(1);
  });

  it('returns empty for no turns', () => {
    const result = budgetConversationHistory([], 1000);
    expect(result.turns).toEqual([]);
    expect(result.droppedCount).toBe(0);
    expect(result.tokens).toBe(0);
  });

  it('supports getHistoryBudget with unlimited default, custom env, and MUGIL_IDE_TOKEN_LIMIT', () => {
    expect(DEFAULT_HISTORY_BUDGET).toBe(Number.POSITIVE_INFINITY);
    expect(getHistoryBudget({})).toBe(Number.POSITIVE_INFINITY);
    expect(getHistoryBudget({ MUGIL_IDE_HISTORY_BUDGET: '32000' })).toBe(32_000);
    expect(getHistoryBudget({ MUGIL_IDE_TOKEN_LIMIT: '64000' })).toBe(64_000);
    expect(getHistoryBudget({ MUGIL_IDE_TOKEN_LIMIT: 'unlimited' })).toBe(Number.POSITIVE_INFINITY);
  });

  it('supports getMaxHistoryTurns with unlimited default and custom env', () => {
    expect(DEFAULT_MAX_HISTORY_TURNS).toBe(Number.POSITIVE_INFINITY);
    expect(getMaxHistoryTurns({})).toBe(Number.POSITIVE_INFINITY);
    expect(getMaxHistoryTurns({ MUGIL_IDE_MAX_TURNS: '100' })).toBe(100);
    expect(getMaxHistoryTurns({ MUGIL_IDE_MAX_TURNS: '0' })).toBe(Number.POSITIVE_INFINITY);
  });

  it('generates autonomous compacted summary when turns are evicted', () => {
    const turns = [
      turn('create server.js with express', 'created server.js and configured port 3000'),
      turn('add test for server.js', 'added test suite with jest'),
      turn('refactor route handlers', 'refactored endpoints into routes.ts'),
    ];
    const result = budgetConversationHistory(turns, 20);
    expect(result.droppedCount).toBeGreaterThan(0);
    expect(result.evictedTurns.length).toBe(result.droppedCount);
    expect(result.compactedSummary).toBeDefined();
    expect(result.compactedSummary).toContain('Autonomous context compaction');
    expect(result.compactedSummary).toContain('create server.js');
  });
  it('reports compaction as input savings when older turns shrink', () => {
    const verbose = 'In order to add the feature, please could you kindly update the parser?';
    const turns = [turn(verbose, verbose), turn(verbose, verbose), turn('newest turn', 'ok')];
    const result = budgetConversationHistory(turns, 10_000, { compactOlderTurns: true });
    expect(result.compressionSavings.savedTokens).toBeGreaterThan(0);
    expect(result.compressionSavings.keptTokens).toBeGreaterThan(0);
  });
  it('reports no saved tokens when nothing was evicted or compacted', () => {
    const result = budgetConversationHistory([turn('a turn', 'a response')], 10_000);
    expect(result.compressionSavings.savedTokens).toBe(0);
    // Everything stayed in context, so the whole history is the denominator.
    expect(result.compressionSavings.keptTokens).toBe(result.tokens);
  });
});

describe('renderConversationForSummary', () => {
  it('renders turns as User/Assistant blocks', () => {
    const text = renderConversationForSummary([turn('fix the bug', 'fixed it')], 10_000);
    expect(text).toContain('User: fix the bug');
    expect(text).toContain('Assistant: fixed it');
  });

  it('caps the rendered length', () => {
    const turns = Array.from({ length: 100 }, (_, i) => turn(`prompt ${i}`, `response ${i}`));
    const text = renderConversationForSummary(turns, 500);
    expect(text.length).toBeLessThan(2000);
    expect(text).toContain('earlier turns omitted');
  });
});
