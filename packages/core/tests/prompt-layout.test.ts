import { buildPromptLayout, hashPromptPart } from '../src/modules/prompt-layout/index.js';
import { MessagesAdapter } from '../src/modules/handoff/protocols/messages.js';
import { ChatCompletionsAdapter } from '../src/modules/handoff/protocols/chatCompletions.js';
import { ResponsesAdapter } from '../src/modules/handoff/protocols/responses.js';
import { Pipeline } from '../src/pipeline.js';
import { SmartCache } from '../src/modules/smart-cache/index.js';
import { MemoryBackend } from '../src/modules/smart-cache/backends.js';
import { HandoffManager } from '../src/modules/handoff/index.js';
import type { ProviderClient, ProviderCompleteOptions } from '../src/modules/handoff/provider.js';
import type { ChatMessage, ModelSpec } from '../src/types.js';

const MODELS: ModelSpec[] = [
  {
    id: 'layered-model',
    tier: 'cheap',
    costPerMTokIn: 0,
    costPerMTokOut: 0,
    contextWindow: 32_000,
  },
];

describe('prompt layout (T1 cache-aware layering)', () => {
  const layers = [
    { id: 'mode-instruction', text: 'MODE INSTRUCTION' },
    { id: 'workspace-context', text: 'WORKSPACE CONTEXT' },
    { id: 'skills-index', text: 'SKILLS INDEX' },
    { id: 'runtime-identity', text: 'RUNTIME IDENTITY' },
  ];

  it('marks cacheable layers as explicit breakpoints and produces numbered system messages', () => {
    const layout = buildPromptLayout(layers);
    expect(layout.messages).toHaveLength(4);
    expect(layout.messages.every((m) => m.role === 'system')).toBe(true);
    expect(layout.messages.every((m) => m.cacheBreakpoint === true)).toBe(true);
    expect(layout.stablePrefixHash).toMatch(/^[0-9a-f]{16}$/);
    expect(layout.promptCacheKey.startsWith('mugil-')).toBe(true);
    expect(layout.promptCacheKey.length).toBeLessThanOrEqual(64);
  });

  it('keeps the stable prefix hash unchanged when only the volatile context changes', () => {
    const a = buildPromptLayout(layers);
    const b = buildPromptLayout(layers);
    expect(b.stablePrefixHash).toBe(a.stablePrefixHash);

    const changedStable = buildPromptLayout([
      ...layers.slice(0, 1),
      { id: 'workspace-context', text: 'WORKSPACE CONTEXT v2' },
      ...layers.slice(2),
    ]);
    expect(changedStable.stablePrefixHash).not.toBe(a.stablePrefixHash);

    const uncached = buildPromptLayout([
      ...layers,
      { id: 'volatile', text: 'todays date', cache: false },
    ]);
    expect(uncached.stablePrefixHash).toBe(a.stablePrefixHash);
    expect(uncached.fullHash).not.toBe(a.fullHash);
    expect(uncached.messages[4]!.cacheBreakpoint).toBe(false);
  });

  it('drops empty layers so conditional blocks never shift the prefix identity', () => {
    const withEmpty = buildPromptLayout([layers[0]!, { id: 'empty', text: '   ' }, layers[1]!]);
    const without = buildPromptLayout([layers[0]!, layers[1]!]);
    expect(withEmpty.stablePrefixHash).toBe(without.stablePrefixHash);
    expect(withEmpty.messages).toHaveLength(2);
  });

  it('derives different prompt cache keys for different stable prefixes', () => {
    const a = buildPromptLayout([layers[0]!]);
    const b = buildPromptLayout([{ id: 'mode-instruction', text: 'OTHER MODE' }]);
    expect(a.promptCacheKey).not.toBe(b.promptCacheKey);
    expect(hashPromptPart('same')).toBe(hashPromptPart('same'));
    expect(hashPromptPart('a')).not.toBe(hashPromptPart('b'));
  });

  describe('Anthropic Messages adapter cache breakpoints', () => {
    const adapter = new MessagesAdapter();
    const opts: ProviderCompleteOptions = { model: 'claude-test' };

    it('places cache_control on explicit layer breakpoints (capped at 3 system + tools)', () => {
      const layout = buildPromptLayout(layers);
      const body = adapter.buildRequestBody(
        [...layout.messages, { role: 'user', content: 'hello' }],
        {
          ...opts,
          tools: [{ name: 'read_file', description: 'read', parameters: { type: 'object' } }],
        },
      );
      const system = body.system as Array<Record<string, any>>;
      expect(system).toHaveLength(4);
      // Four cacheable layers + tools would exceed Anthropic's 4-breakpoint cap;
      // the earliest marker is dropped, the latest three cover the whole prefix.
      expect(system[0]!.cache_control).toBeUndefined();
      expect(system[1]!.cache_control).toEqual({ type: 'ephemeral' });
      expect(system[2]!.cache_control).toEqual({ type: 'ephemeral' });
      expect(system[3]!.cache_control).toEqual({ type: 'ephemeral' });
      const tools = body.tools as Array<Record<string, any>>;
      expect(tools[tools.length - 1]!.cache_control).toEqual({ type: 'ephemeral' });
    });

    it('marks all 3 runtime layers plus the last tool (exactly the 4-breakpoint budget)', () => {
      const runtimeLayers = [
        { id: 'mode-instruction', text: 'MODE INSTRUCTION' },
        { id: 'workspace-stable', text: 'WORKSPACE STABLE' },
        { id: 'runtime-identity', text: 'RUNTIME IDENTITY' },
      ];
      const layout = buildPromptLayout(runtimeLayers);
      const tools: NonNullable<ProviderCompleteOptions['tools']> = [
        { name: 'alpha', description: 'a', parameters: { type: 'object' } },
        { name: 'zeta', description: 'z', parameters: { type: 'object' } },
      ];
      const body = adapter.buildRequestBody(
        [...layout.messages, { role: 'user', content: 'hello' }],
        { ...opts, tools },
      );
      const system = body.system as Array<Record<string, any>>;
      expect(system).toHaveLength(3);
      expect(system.every((block) => block.cache_control?.type === 'ephemeral')).toBe(true);
      const bodyTools = body.tools as Array<Record<string, any>>;
      expect(bodyTools[0]!.cache_control).toBeUndefined();
      expect(bodyTools[1]!.cache_control).toEqual({ type: 'ephemeral' });

      // A change to the workspace-stable block leaves the earlier mode block
      // independently marked (unlike the old 5-layer layout).
      const changed = buildPromptLayout([
        runtimeLayers[0]!,
        { id: 'workspace-stable', text: 'WORKSPACE STABLE v2' },
        runtimeLayers[2]!,
      ]);
      const changedBody = adapter.buildRequestBody(
        [...changed.messages, { role: 'user', content: 'hello' }],
        { ...opts, tools },
      );
      const changedSystem = changedBody.system as Array<Record<string, any>>;
      expect(changedSystem[0]!.cache_control).toEqual({ type: 'ephemeral' });
      expect(changedSystem[0]!.text).toBe(system[0]!.text);
      expect(changedSystem[1]!.text).not.toBe(system[1]!.text);
    });

    it('honours cache:false layers without adding a marker', () => {
      const layout = buildPromptLayout([
        { id: 'stable', text: 'STABLE' },
        { id: 'volatile-system', text: 'VOLATILE', cache: false },
      ]);
      const body = adapter.buildRequestBody(
        [...layout.messages, { role: 'user', content: 'hello' }],
        opts,
      );
      const system = body.system as Array<Record<string, any>>;
      expect(system[0]!.cache_control).toEqual({ type: 'ephemeral' });
      expect(system[1]!.cache_control).toBeUndefined();
    });

    it('keeps legacy single-system caching for callers without layer flags', () => {
      const body = adapter.buildRequestBody(
        [
          { role: 'system', content: 'LEGACY SYSTEM' },
          { role: 'user', content: 'hello' },
        ],
        opts,
      );
      const system = body.system as Array<Record<string, any>>;
      expect(system).toHaveLength(1);
      expect(system[0]!.cache_control).toEqual({ type: 'ephemeral' });
    });
  });

  it('Chat Completions and Responses adapters forward prompt_cache_key when provided', () => {
    const messages: ChatMessage[] = [
      { role: 'system', content: 'S' },
      { role: 'user', content: 'hi' },
    ];
    const chat = new ChatCompletionsAdapter().buildRequestBody(messages, {
      model: 'gpt-test',
      promptCacheKey: 'mugil-abc123',
    });
    expect(chat.prompt_cache_key).toBe('mugil-abc123');
    const chatWithout = new ChatCompletionsAdapter().buildRequestBody(messages, {
      model: 'gpt-test',
    });
    expect(chatWithout.prompt_cache_key).toBeUndefined();

    const responses = new ResponsesAdapter().buildRequestBody(messages, {
      model: 'gpt-test',
      promptCacheKey: 'mugil-abc123',
    });
    expect(responses.prompt_cache_key).toBe('mugil-abc123');
    const responsesWithout = new ResponsesAdapter().buildRequestBody(messages, {
      model: 'gpt-test',
    });
    expect(responsesWithout.prompt_cache_key).toBeUndefined();
  });

  it('pipeline keeps the system prefix byte-identical across turns while volatile context changes', async () => {
    const calls: Array<{ messages: ChatMessage[]; options: ProviderCompleteOptions }> = [];
    const client = {
      mock: false,
      complete: jest.fn(async (messages: ChatMessage[], options: ProviderCompleteOptions) => {
        calls.push({ messages, options });
        return {
          provider: 'test-provider',
          model: 'layered-model',
          content: 'ok',
          usage: { promptTokens: 10, completionTokens: 2, totalTokens: 12 },
          finishReason: 'stop',
        };
      }),
    };
    const cache = new SmartCache({
      backend: new MemoryBackend(),
      ttlSeconds: 3600,
    });
    const handoff = new HandoffManager({
      client: client as unknown as ProviderClient,
      models: MODELS,
    });
    const pipeline = new Pipeline({ cache, handoff, tokenBudget: 10_000 });
    const systemLayers = layers.slice(0, 3);

    await pipeline.ask('First question', {
      noCache: true,
      noRefine: true,
      systemLayers,
      volatileContext: 'Today is Monday. Top-level: src/',
      workspaceDir: '/w',
    });
    await pipeline.ask('Second question', {
      noCache: true,
      noRefine: true,
      systemLayers,
      volatileContext: 'Today is Tuesday. Top-level: src/, newfile.md',
      workspaceDir: '/w',
    });

    expect(calls).toHaveLength(2);
    const sysA = calls[0]!.messages.filter((m) => m.role === 'system');
    const sysB = calls[1]!.messages.filter((m) => m.role === 'system');
    expect(sysA).toHaveLength(3);
    expect(sysB).toEqual(sysA);
    // The volatile block rides in the final user message, after the cached
    // system prefix (never inside a system block).
    expect(sysA.some((m) => m.content.includes('Monday'))).toBe(false);
    const rolesA = calls[0]!.messages.map((m) => m.role);
    expect(rolesA).toEqual(['system', 'system', 'system', 'user']);
    expect(calls[0]!.messages[3]!.content).toContain('runtime_context');
    expect(calls[0]!.messages[3]!.content).toContain('Monday');
    expect(calls[0]!.messages[3]!.content).toContain('First question');
    expect(sysB.some((m) => m.content.includes('Tuesday'))).toBe(false);
    // Session-stable cache key across turns.
    expect(calls[0]!.options.promptCacheKey).toBe(calls[1]!.options.promptCacheKey);
    expect(calls[0]!.options.promptCacheKey).toMatch(/^mugil-/);
  });

  it('pipeline still accepts legacy systemPrompt and derives a stable cache key', async () => {
    const options: ProviderCompleteOptions[] = [];
    const client = {
      mock: false,
      complete: jest.fn(async (_messages: ChatMessage[], opts: ProviderCompleteOptions) => {
        options.push(opts);
        return {
          provider: 'test-provider',
          model: 'layered-model',
          content: 'ok',
          usage: { promptTokens: 4, completionTokens: 1, totalTokens: 5 },
          finishReason: 'stop',
        };
      }),
    };
    const cache = new SmartCache({ backend: new MemoryBackend(), ttlSeconds: 3600 });
    const handoff = new HandoffManager({
      client: client as unknown as ProviderClient,
      models: MODELS,
    });
    const pipeline = new Pipeline({ cache, handoff, tokenBudget: 10_000 });
    await pipeline.ask('legacy one', { noCache: true, noRefine: true, systemPrompt: 'LEGACY' });
    await pipeline.ask('legacy two', { noCache: true, noRefine: true, systemPrompt: 'LEGACY' });
    expect(options).toHaveLength(2);
    expect(options[0]!.promptCacheKey).toMatch(/^mugil-/);
    expect(options[0]!.promptCacheKey).toBe(options[1]!.promptCacheKey);
  });
});
