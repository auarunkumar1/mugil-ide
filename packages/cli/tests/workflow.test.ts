import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { AgentRepl, type DualWorkflowState } from '../src/terminal/agentRepl.js';

interface FakeCall {
  prompt: string;
  model: string;
  systemPrompt: string;
}

function makeFakeEngine(responses: string[], calls: FakeCall[]) {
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
      ask: async (prompt: string, opts: any) => {
        calls.push({
          prompt,
          model: opts.preferredModel,
          systemPrompt: String(opts.systemPrompt || ''),
        });
        const response = responses.shift();
        if (response === undefined) throw new Error('No fake response queued');
        return {
          response,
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

async function withWorkspace<T>(fn: () => Promise<T>): Promise<T> {
  const original = process.cwd();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-wf-'));
  const prevEnv = process.env.MUGIL_IDE_MODEL;
  process.env.MUGIL_IDE_MODEL = 'coder-model';
  process.chdir(tmp);
  try {
    return await fn();
  } finally {
    process.chdir(original);
    if (prevEnv === undefined) delete process.env.MUGIL_IDE_MODEL;
    else process.env.MUGIL_IDE_MODEL = prevEnv;
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

describe('Coder + Critic workflow orchestration', () => {
  it('runs plan → coder → critic, pauses at the cycle limit, and only continues on request', async () => {
    await withWorkspace(async () => {
      const calls: FakeCall[] = [];
      const responses = [
        'PLAN: edit the files',
        'CODER 1',
        'ISSUE 1\nREVIEW_VERDICT: CHANGES_REQUIRED',
        'CODER 2',
        'ISSUE 2\nREVIEW_VERDICT: CHANGES_REQUIRED',
        'CODER 3',
        'ISSUE 3\nREVIEW_VERDICT: CHANGES_REQUIRED',
        'CODER 4',
        'All fixed.\nREVIEW_VERDICT: PASS',
      ];
      const engine = makeFakeEngine(responses, calls);
      const states: DualWorkflowState[] = [];
      const output: string[] = [];
      const repl = new AgentRepl(
        engine,
        {
          write: (d) => output.push(d),
          onWorkflowState: (s) => states.push(s),
        },
        'coder-model',
        {},
      );
      repl.setWorkflowConfig({
        enabled: true,
        coderModel: 'coder-model',
        coderProvider: 'openrouter',
        criticModel: 'critic-model',
        criticProvider: 'openrouter',
        criticDuties: 'both',
        maxCycles: 3,
      });

      await repl.handleInput('Build the feature');
      if (calls.length !== 7) throw new Error(output.join(''));

      expect(calls.map((c) => c.model)).toEqual([
        'critic-model',
        'coder-model',
        'critic-model',
        'coder-model',
        'critic-model',
        'coder-model',
        'critic-model',
      ]);
      expect(calls[0]!.prompt).toContain('Critic planning');
      expect(calls[0]!.prompt).toContain('Build the feature');
      expect(calls[1]!.prompt).toContain('PLAN: edit the files');
      expect(calls[2]!.prompt).toContain('Critic review, cycle 1 of 3');
      expect(calls.every((c) => c.prompt.includes('Build the feature'))).toBe(true);

      // Identity context names the actual role/model/developer on every role turn.
      expect(calls[0]!.systemPrompt).toContain('Active model: critic-model');
      expect(calls[0]!.systemPrompt).toContain('Critic (planner/reviewer; read-only)');
      expect(calls[1]!.systemPrompt).toContain('Active model: coder-model');
      expect(calls[1]!.systemPrompt).toContain('Coder (implementation and documentation)');

      let state = repl.getWorkflowState();
      expect(state.status).toBe('awaiting_decision');
      expect(state.cycle).toBe(3);
      expect(state.verdict).toBe('changes_required');
      expect(state.unresolved).toContain('ISSUE 3');
      expect(state.unresolved).not.toContain('REVIEW_VERDICT');
      expect(repl.getActiveModel()).toBe('coder-model');
      expect(repl.getMode()).toBe('act');

      // No model call occurs while paused.
      await new Promise((resolve) => setTimeout(resolve, 10));
      expect(calls).toHaveLength(7);

      const continued = await repl.continueDualWorkflow();
      expect(continued).toBe(true);
      expect(calls).toHaveLength(9);
      expect(calls[7]!.prompt).toContain('Coder revision, cycle 4');
      expect(calls[8]!.prompt).toContain('Critic review, cycle 4 of 4');
      state = repl.getWorkflowState();
      expect(state.status).toBe('completed');
      expect(state.verdict).toBe('pass');
      expect(repl.getActiveModel()).toBe('coder-model');
      expect(repl.getMode()).toBe('act');
      expect(repl.getWorkflowConfig().maxCycles).toBe(4);
    });
  });

  it('accepting at the limit finishes without another model call and preserves objections', async () => {
    await withWorkspace(async () => {
      const calls: FakeCall[] = [];
      const engine = makeFakeEngine(
        [
          'PLAN',
          'CODER 1',
          'Blocking issue: missing docs\nREVIEW_VERDICT: CHANGES_REQUIRED',
        ],
        calls,
      );
      const repl = new AgentRepl(engine, { write: () => undefined }, 'coder-model', {});
      repl.setWorkflowConfig({
        enabled: true,
        coderModel: 'coder-model',
        coderProvider: 'openrouter',
        criticModel: 'critic-model',
        criticProvider: 'openrouter',
        criticDuties: 'both',
        maxCycles: 1,
      });
      await repl.handleInput('Add docs');
      expect(repl.getWorkflowState().status).toBe('awaiting_decision');
      expect(calls).toHaveLength(3);

      expect(repl.acceptDualWorkflow()).toBe(true);
      const state = repl.getWorkflowState();
      expect(state.status).toBe('completed');
      expect(state.message).toContain('Accepted by you');
      expect(state.unresolved).toContain('missing docs');
      expect(calls).toHaveLength(3);
      expect(await repl.continueDualWorkflow()).toBe(false);
    });
  });

  it('restores a paused decision after reload without another model call', async () => {
    await withWorkspace(async () => {
      const calls: FakeCall[] = [];
      const first = makeFakeEngine(
        [
          'PLAN',
          'CODER 1',
          'Blocking: add the missing test\nREVIEW_VERDICT: CHANGES_REQUIRED',
        ],
        calls,
      );
      const repl1 = new AgentRepl(first, { write: () => undefined }, 'coder-model', {});
      repl1.setWorkflowConfig({
        enabled: true,
        coderModel: 'coder-model',
        criticModel: 'critic-model',
        criticDuties: 'both',
        maxCycles: 1,
      });
      await repl1.handleInput('Fix the bug');
      expect(repl1.getWorkflowState().status).toBe('awaiting_decision');
      expect(calls).toHaveLength(3);

      // A fresh REPL in the same workspace is what a browser reload creates.
      const second = makeFakeEngine(['CODER 2', 'Fixed.\nREVIEW_VERDICT: PASS'], calls);
      const repl2 = new AgentRepl(second, { write: () => undefined }, 'coder-model', {});
      const restored = repl2.getWorkflowState();
      expect(restored.status).toBe('awaiting_decision');
      expect(restored.cycle).toBe(1);
      expect(restored.unresolved).toContain('missing test');
      expect(calls).toHaveLength(3);

      // Re-sending the browser's saved config must not discard the pause.
      repl2.setWorkflowConfig({
        enabled: true,
        coderModel: 'coder-model',
        criticModel: 'critic-model',
        criticDuties: 'both',
        maxCycles: 1,
      });
      expect(repl2.getWorkflowState().status).toBe('awaiting_decision');

      expect(await repl2.continueDualWorkflow()).toBe(true);
      expect(calls).toHaveLength(5);
      expect(repl2.getWorkflowState().status).toBe('completed');
    });
  });

  it('fails before any model call when the selected provider has no API key (no silent mock output)', async () => {
    await withWorkspace(async () => {
      const calls: FakeCall[] = [];
      const engine = makeFakeEngine(['should never be consumed'], calls);
      engine.config.openRouterApiKey = '';
      const prevEnv = process.env.OPENROUTER_API_KEY;
      process.env.OPENROUTER_API_KEY = '';
      try {
        const repl = new AgentRepl(engine, { write: () => undefined }, 'coder-model', {});
        repl.setWorkflowConfig({
          enabled: true,
          coderModel: 'coder-model',
          coderProvider: 'openrouter',
          criticModel: 'critic-model',
          criticProvider: 'openrouter',
          criticDuties: 'both',
          maxCycles: 3,
        });
        await repl.handleInput('Do something');
        const state = repl.getWorkflowState();
        expect(calls).toHaveLength(0);
        expect(state.status).toBe('failed');
        expect(state.message).toContain('no API key is configured');
        expect(state.message).toContain('OpenRouter');
        expect(state.message).not.toContain('[mock]');
        expect(await repl.continueDualWorkflow()).toBe(false);
      } finally {
        if (prevEnv === undefined) delete process.env.OPENROUTER_API_KEY;
        else process.env.OPENROUTER_API_KEY = prevEnv;
      }
    });
  });

  it('an unclear verdict pauses immediately instead of burning cycles', async () => {
    await withWorkspace(async () => {
      const calls: FakeCall[] = [];
      const engine = makeFakeEngine(['PLAN', 'CODER 1', 'Looks fine to me!'], calls);
      const repl = new AgentRepl(engine, { write: () => undefined }, 'coder-model', {});
      repl.setWorkflowConfig({
        enabled: true,
        coderModel: 'coder-model',
        criticModel: 'critic-model',
        criticDuties: 'both',
        maxCycles: 4,
      });
      await repl.handleInput('Do work');
      const state = repl.getWorkflowState();
      expect(state.status).toBe('awaiting_decision');
      expect(state.verdict).toBe('unclear');
      expect(calls).toHaveLength(3);
    });
  });
});
