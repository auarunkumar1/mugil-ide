import {
  buildRuntimeIdentityPrompt,
  inferModelDeveloper,
  localModelPricing,
  makeModelPricing,
  parseRate,
  withModelMetadata,
} from '../src/modules/handoff/modelMetadata.js';
import { clearModelsCache, fetchProviderModels } from '../src/modules/handoff/models.js';
import { parseOpenCodeProviderNames } from '../src/modules/handoff/openCode.js';

describe('model metadata, pricing provenance and runtime identity', () => {
  afterEach(() => {
    clearModelsCache();
    jest.restoreAllMocks();
  });

  it('distinguishes the model developer from the serving gateway', () => {
    expect(inferModelDeveloper('anthropic/claude-sonnet-4')).toBe('Anthropic');
    expect(inferModelDeveloper('openrouter/anthropic/claude-3.7-sonnet')).toBe('Anthropic');
    expect(inferModelDeveloper('openai/gpt-4o')).toBe('OpenAI');
    expect(inferModelDeveloper('google/gemini-2.5-pro')).toBe('Google');
    expect(inferModelDeveloper('deepseek/deepseek-r1')).toBe('DeepSeek');
    expect(inferModelDeveloper('some-unknown-lab/model-x')).toBeUndefined();
  });

  it('never invents a price: missing cloud rates are unknown, local rates are zero', () => {
    const unknown = withModelMetadata(
      { id: 'mystery-1', tier: 'standard', costPerMTokIn: 0, costPerMTokOut: 0, contextWindow: 1000 },
      'openai',
    );
    expect(unknown.pricing?.source).toBe('unknown');
    expect(unknown.pricing?.input).toBeUndefined();
    expect(unknown.pricing?.output).toBeUndefined();

    const local = withModelMetadata(
      { id: 'llama3', tier: 'standard', costPerMTokIn: 0, costPerMTokOut: 0, contextWindow: 1000 },
      'ollama',
      { isLocal: true },
    );
    expect(local.pricing?.source).toBe('local');
    expect(local.pricing?.input).toBe(0);
    expect(local.pricing?.output).toBe(0);
  });

  it('parses decimal string rates without confusing missing or negative values with zero', () => {
    expect(parseRate('0.0000025', 1_000_000)).toBeCloseTo(2.5);
    expect(parseRate('0', 1_000_000)).toBe(0);
    expect(parseRate('', 1_000_000)).toBeUndefined();
    expect(parseRate('not-a-number', 1_000_000)).toBeUndefined();
    expect(parseRate('-1', 1_000_000)).toBeUndefined();
  });

  it('builds a truthful identity prompt including role and model developer', () => {
    const prompt = buildRuntimeIdentityPrompt({
      modelId: 'anthropic/claude-sonnet-4',
      provider: 'openrouter',
      role: 'critic',
    });
    expect(prompt).toContain('Mugil IDE');
    expect(prompt).toContain('Model developer: Anthropic');
    expect(prompt).toContain('Serving provider: OpenRouter');
    expect(prompt).toContain('Critic (planner/reviewer; read-only)');
    expect(prompt).not.toContain('NOT developed by Anthropic');
  });

  it('tells unknown models to say the developer cannot be verified', () => {
    const prompt = buildRuntimeIdentityPrompt({ modelId: 'mystery-1', provider: 'local' });
    expect(prompt).toContain('Model developer: not verified');
    expect(prompt).toContain('cannot verify who developed the underlying model');
    expect(prompt).toContain('Never claim to be made by Mugil IDE');
  });

  it('normalizes OpenRouter pricing and never fabricates cache rates or zero for missing prices', async () => {
    jest.spyOn(globalThis, 'fetch' as never).mockResolvedValue({
      ok: true,
      json: async () => ({
        data: [
          {
            id: 'anthropic/claude-sonnet-4',
            name: 'Claude Sonnet 4',
            context_length: 200000,
            pricing: { prompt: '0.000003', completion: '0.000015' },
            architecture: { input_modalities: ['text', 'image'] },
            supported_parameters: ['tools'],
          },
          {
            id: 'unknown/mystery',
            name: 'Mystery',
            context_length: 8000,
            pricing: {},
            supported_parameters: [],
          },
        ],
      }),
    } as never);

    const models = await fetchProviderModels({ provider: 'openrouter', cacheTtlMs: 0 });
    const claude = models.find((m) => m.id === 'anthropic/claude-sonnet-4')!;
    expect(claude.costPerMTokIn).toBeCloseTo(3);
    expect(claude.costPerMTokOut).toBeCloseTo(15);
    expect(claude.costPerMTokCacheRead).toBeUndefined();
    expect(claude.pricing).toMatchObject({
      source: 'provider_api',
      currency: 'USD',
      unit: 'per_million_tokens',
      input: 3,
      output: 15,
    });
    expect(claude.pricing?.observedAt).toBeTruthy();
    expect(claude.developer).toBe('Anthropic');
    expect(claude.provider).toBe('openrouter');
    expect(claude.supportsImages).toBe(true);

    const mystery = models.find((m) => m.id === 'unknown/mystery')!;
    expect(mystery.pricing?.source).toBe('unknown');
    expect(mystery.pricing?.input).toBeUndefined();
    expect(mystery.costPerMTokIn).toBe(0);
  });

  it('reads the OpenCode provider name from the Console models API instead of hardcoding it', async () => {
    const parsed = parseOpenCodeProviderNames(
      {
        'opencode-go': {
          id: 'opencode-go',
          name: 'Acme Inc. / OpenCode Go',
          models: { 'glm-5.3-flash': {}, 'deepseek-v4.1-flash': {} },
        },
        opencode: { id: 'opencode', name: 'Acme Inc. / OpenCode', models: { 'glm-5.3-flash': {} } },
      },
      'go',
    );
    expect(parsed.go).toBe('Acme Inc. / OpenCode Go');
    expect(parsed.zen).toBe('Acme Inc. / OpenCode');
    expect(parsed.byModel['glm-5.3-flash']).toBe('Acme Inc. / OpenCode Go');

    jest.spyOn(globalThis, 'fetch' as never).mockImplementation((async (url: string) => {
      if (String(url).includes('/console/api/v1/models')) {
        return {
          ok: true,
          json: async () => ({
            'opencode-go': {
              id: 'opencode-go',
              name: 'Acme Inc. / OpenCode Go',
              models: { 'glm-5.3-flash': {} },
            },
          }),
        };
      }
      return {
        ok: true,
        json: async () => ({
          data: [
            {
              id: 'glm-5.3-flash',
              name: 'GLM-5.3-Flash',
              type: 'chat',
              limit: { context: 200000, output: 8192 },
              cost: { text: { input: { price: 0.6 }, output: { price: 2.2 } } },
              capabilities: { tools: { supported: true } },
            },
          ],
        }),
      };
    }) as never);

    const models = await fetchProviderModels({
      provider: 'opencode',
      apiKey: 'test-key',
      baseUrl: 'https://opencode.ai/inference/go',
      cacheTtlMs: 0,
    });
    expect(models).toHaveLength(1);
    expect(models[0]!.providerLabel).toBe('Acme Inc. / OpenCode Go');
  });

  it('marks explicit zero provider prices as known free, not unknown', () => {
    const pricing = makeModelPricing({ input: 0, output: 0, source: 'provider_api' });
    expect(pricing.input).toBe(0);
    expect(pricing.source).toBe('provider_api');
    expect(localModelPricing().input).toBe(0);
  });
});
