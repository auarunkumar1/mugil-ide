import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { invalidateCodeGraphCache } from '@mugil-ide/core';
import { AgentRepl } from '../src/terminal/agentRepl.js';

interface CapturedCall {
  systemPrompt: string;
  systemLayers?: Array<{ id: string; text: string; cache?: boolean }>;
  volatileContext?: string;
}

function makeFakeEngine(captured: CapturedCall[]) {
  const config: Record<string, any> = {
    provider: 'openrouter',
    openRouterApiKey: 'test-key',
    openRouterBaseUrl: 'https://openrouter.ai/api/v1',
    models: [
      { id: 'coder-model', costPerMTokIn: 1, costPerMTokOut: 2 },
      { id: 'critic-model', costPerMTokIn: 3, costPerMTokOut: 6 },
    ],
  };
  return {
    config,
    handoff: {
      route: () => ({ contextWindow: 128000 }),
      requiresLocalProviderForSecrets: () => false,
      getSecretPolicy: () => 'redact',
      setSecretPolicy: () => undefined,
    },
    pipeline: {
      ask: async (_prompt: string, opts: any) => {
        captured.push({
          systemPrompt: String(opts.systemPrompt || ''),
          systemLayers: opts.systemLayers,
          volatileContext: opts.volatileContext,
        });
        return {
          response: 'ok',
          model: opts.preferredModel,
          usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
          finishReason: 'stop',
          cache: { hit: false },
          savings: {
            savedTokens: 0,
            keptTokens: 0,
            breakdown: { caveman: 0, yagni: 0, cache: 0, mcp: 0, toolPruning: 0, hybridRecon: 0 },
          },
        };
      },
    },
    reconfigure(patch: Record<string, any>) {
      Object.assign(config, patch);
    },
  } as any;
}

async function withTempWorkspace<T>(fn: (root: string) => Promise<T>): Promise<T> {
  const original = process.cwd();
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-prompt-'));
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-prompt-cache-'));
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'src', 'app.ts'),
    'export function app() {\n  return 1;\n}\n',
    'utf-8',
  );
  const prevModel = process.env.MUGIL_IDE_MODEL;
  const prevCache = process.env.MUGIL_IDE_CACHE_DIR;
  process.env.MUGIL_IDE_MODEL = 'coder-model';
  process.env.MUGIL_IDE_CACHE_DIR = cacheDir;
  process.chdir(root);
  try {
    return await fn(root);
  } finally {
    process.chdir(original);
    if (prevModel === undefined) delete process.env.MUGIL_IDE_MODEL;
    else process.env.MUGIL_IDE_MODEL = prevModel;
    if (prevCache === undefined) delete process.env.MUGIL_IDE_CACHE_DIR;
    else process.env.MUGIL_IDE_CACHE_DIR = prevCache;
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
}

describe('agent prompt layers and session-pinned repo map', () => {
  it('emits three cacheable layers and moves repo-map refreshes to volatile Layer 4', async () => {
    await withTempWorkspace(async (root) => {
      const captured: CapturedCall[] = [];
      const output: string[] = [];
      const repl = new AgentRepl(
        makeFakeEngine(captured),
        { write: (d) => output.push(d) },
        'coder-model',
        {},
      );

      await repl.handleInput('First question');
      const first = captured[0]!;
      expect(first.systemLayers).toHaveLength(3);
      expect(first.systemLayers!.map((layer) => layer.id)).toEqual([
        'mode-instruction',
        'workspace-stable',
        'runtime-identity',
      ]);
      expect(first.systemLayers!.every((layer) => layer.cache === true)).toBe(true);
      const stableLayer = first.systemLayers![1]!.text;
      expect(stableLayer).toContain('Repo map');
      expect(stableLayer).toContain('src/app.ts');
      expect(first.volatileContext || '').not.toContain('Repo map refreshed');

      // A later turn with no edits keeps the cached prefix byte-identical.
      await repl.handleInput('Second question');
      expect(captured[1]!.systemLayers).toEqual(first.systemLayers);

      // Agent edit invalidates the code graph; the next turn rebuilds the
      // map only for a Layer 4 note and keeps Layer 1 pinned.
      fs.appendFileSync(
        path.join(root, 'src', 'app.ts'),
        'export function helper() {\n  return 2;\n}\n',
        'utf-8',
      );
      invalidateCodeGraphCache();
      await repl.handleInput('Third question');
      expect(captured[2]!.systemLayers).toEqual(first.systemLayers);
      expect(captured[2]!.volatileContext || '').toContain('Repo map refreshed');
      expect(captured[2]!.volatileContext || '').toContain('src/app.ts');

      // /reindex repins the layer on the next turn and clears the refresh note.
      await repl.handleInput('/reindex');
      expect(output.join('')).toContain('Repo map will be rebuilt and repinned');
      await repl.handleInput('Fourth question');
      const repinnedStable = captured[3]!.systemLayers![1]!.text;
      expect(repinnedStable).toContain('helper');
      expect(captured[3]!.volatileContext || '').not.toContain('Repo map refreshed');
    });
  });
});
