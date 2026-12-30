import * as http from 'node:http';
import type { AddressInfo } from 'node:net';
import { fetchProviderModels } from '../src/modules/handoff/models.js';
import { loadConfig } from '../src/config.js';

describe('custom OpenAI-compatible provider', () => {
  const envKeys = ['AI_PROVIDER', 'CUSTOM_API_KEY', 'CUSTOM_BASE_URL', 'CUSTOM_MODEL', 'MUGIL_IDE_MODEL', 'CUSTOM_MODELS'];
  const saved: Record<string, string | undefined> = {};
  beforeEach(() => {
    for (const key of envKeys) {
      saved[key] = process.env[key];
      delete process.env[key];
    }
  });
  afterEach(() => {
    for (const key of envKeys) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  test('loadConfig resolves provider custom, Base URL, optional key and model ID', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      AI_PROVIDER: 'custom',
      CUSTOM_API_KEY: 'sk-custom-test',
      CUSTOM_BASE_URL: 'https://api.example.com/v1',
      CUSTOM_MODEL: 'deepseek-chat',
    } as NodeJS.ProcessEnv);
    expect(config.provider).toBe('custom');
    expect(config.customApiKey).toBe('sk-custom-test');
    expect(config.customBaseUrl).toBe('https://api.example.com/v1');
    expect(config.models[0]?.id).toBe('deepseek-chat');
  });

  test('legacy openai-custom env maps to the custom provider', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      AI_PROVIDER: 'openai-custom',
      OPENAI_API_KEY: 'sk-legacy',
      OPENAI_BASE_URL: 'https://legacy.example.com/v1',
      MUGIL_IDE_MODEL: 'legacy-model',
    } as NodeJS.ProcessEnv);
    expect(config.provider).toBe('custom');
    expect(config.customApiKey).toBe('sk-legacy');
    expect(config.customBaseUrl).toBe('https://legacy.example.com/v1');
    expect(config.models[0]?.id).toBe('legacy-model');
  });

  test('local endpoints need no key; model ID persists with MUGIL_IDE_MODEL', () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      AI_PROVIDER: 'custom',
      CUSTOM_BASE_URL: 'http://192.168.1.20:11434/v1',
      MUGIL_IDE_MODEL: 'qwen2.5-coder:7b',
    } as NodeJS.ProcessEnv);
    expect(config.provider).toBe('custom');
    expect(config.customApiKey).toBeUndefined();
    expect(config.customBaseUrl).toBe('http://192.168.1.20:11434/v1');
    expect(config.models.map((m) => m.id)).toContain('qwen2.5-coder:7b');
  });

  test('fetchProviderModels probes <baseUrl>/models for the custom provider', async () => {
    let seenAuth = '';
    const server = http.createServer((req, res) => {
      seenAuth = String(req.headers.authorization || '');
      if (req.url === '/v1/models') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            object: 'list',
            data: [
              { id: 'deepseek-chat', object: 'model' },
              { id: 'deepseek-reasoner', object: 'model' },
            ],
          }),
        );
        return;
      }
      res.writeHead(404);
      res.end('not found');
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    try {
      const models = await fetchProviderModels({
        provider: 'custom',
        apiKey: 'sk-custom-test',
        baseUrl: `http://127.0.0.1:${port}/v1`,
        refresh: true,
        cacheTtlMs: 0,
      });
      expect(seenAuth).toBe('Bearer sk-custom-test');
      expect(models.map((m) => m.id)).toEqual(['deepseek-chat', 'deepseek-reasoner']);
      expect(models[0]?.provider).toBe('custom');
      expect(models[0]?.providerLabel).toBe('Custom provider');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  test('custom provider without a Base URL returns no models', async () => {
    const models = await fetchProviderModels({ provider: 'custom', refresh: true, cacheTtlMs: 0 });
    expect(models).toEqual([]);
  });
});
