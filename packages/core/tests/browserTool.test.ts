import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  BrowserSessionManager,
  validateBrowserUrl,
  type BrowserDriver,
  type BrowserFrame,
  type BrowserState,
  type CdpTransport,
} from '../src/modules/tools/browserTool.js';
import { createWorkspaceTools } from '../src/modules/tools/workspaceTools.js';
import { defaultPolicyForMode, resolveToolPermission } from '../src/modules/tools/permissions.js';
import { determineActiveBundles, pruneToolSchemas } from '../src/modules/hybrid/toolPruner.js';
import { WORKSPACE_TOOL_DEFINITIONS } from '../src/modules/tools/workspaceTools.js';

function createMockCdp(): {
  cdp: CdpTransport;
  sent: Array<{ method: string; params: Record<string, unknown> }>;
  emit: (method: string, params: Record<string, unknown>) => void;
} {
  const sent: Array<{ method: string; params: Record<string, unknown> }> = [];
  const handlers = new Map<string, Array<(p: Record<string, unknown>) => void>>();
  let evalCall = 0;

  const cdp: CdpTransport = {
    onEvent(method, handler) {
      const list = handlers.get(method) ?? [];
      list.push(handler);
      handlers.set(method, list);
    },
    close() {},
    async send(method, params = {}) {
      sent.push({ method, params });
      if (method === 'Page.captureScreenshot') {
        return { data: Buffer.from('fake-png-bytes').toString('base64') };
      }
      if (method === 'Runtime.evaluate') {
        const expr = String(params.expression ?? '');
        if (expr === 'document.readyState') return { result: { value: 'complete' } };
        if (expr.includes('location.href, title: document.title')) {
          return { result: { value: { url: 'http://localhost:3000/', title: 'Test App' } } };
        }
        if (expr.includes('interactiveCount')) {
          return {
            result: {
              value: {
                url: 'http://localhost:3000/',
                title: 'Test App',
                viewport: { width: 1280, height: 720 },
                textPreview: 'Counter 0',
                interactiveCount: 2,
                interactive: [
                  { index: 0, tag: 'button', text: 'Increment', selector: '#inc', rect: { x: 10, y: 10, width: 80, height: 30 } },
                  { index: 1, tag: 'button', text: 'Reset', selector: '#reset', rect: { x: 100, y: 10, width: 80, height: 30 } },
                ],
              },
            },
          };
        }
        if (expr.includes('const q =')) {
          // autoclick crawl discovery
          return {
            result: {
              value: [
                { selector: '#inc', label: 'Increment', x: 50, y: 25 },
                { selector: '#reset', label: 'Reset', x: 140, y: 25 },
              ],
            },
          };
        }
        if (expr.includes('domLen')) {
          evalCall += 1;
          return {
            result: {
              value: {
                url: 'http://localhost:3000/',
                domLen: 100 + evalCall,
                found: true,
                x: 50,
                y: 25,
              },
            },
          };
        }
        if (expr.includes('scrollIntoView')) {
          return { result: { value: { found: true, x: 50, y: 25, label: 'Increment' } } };
        }
        if (expr === 'location.href') return { result: { value: 'http://localhost:3000/' } };
        return { result: { value: true } };
      }
      return {};
    },
  };

  return {
    cdp,
    sent,
    emit(method, params) {
      for (const h of handlers.get(method) ?? []) h(params);
    },
  };
}

describe('browser tool (zero-dep CDP + autoclicking)', () => {
  it('validates URLs: allows http/https including localhost and blocks file:// and cloud metadata', () => {
    expect(validateBrowserUrl('http://localhost:3000/app').ok).toBe(true);
    expect(validateBrowserUrl('http://127.0.0.1:5173/').ok).toBe(true);
    expect(validateBrowserUrl('https://example.com').ok).toBe(true);

    const fileRes = validateBrowserUrl('file:///etc/passwd');
    expect(fileRes.ok).toBe(false);
    const metaRes = validateBrowserUrl('http://169.254.169.254/latest/meta-data/');
    expect(metaRes.ok).toBe(false);
  });

  it('supports open, snapshot, click, autoclick (crawl & repeat), fill, diagnostics, screenshot, and close', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-browser-test-'));
    try {
      const mock = createMockCdp();
      const driver: BrowserDriver = { cdp: mock.cdp, close: async () => {} };
      const mgr = new BrowserSessionManager(tmpRoot, async () => driver);

      const openOut = JSON.parse(await mgr.run({ action: 'open', url: 'http://localhost:3000/' }));
      expect(openOut.ok).toBe(true);
      expect(openOut.title).toBe('Test App');

      // Inject simulated console/network error
      mock.emit('Runtime.consoleAPICalled', {
        type: 'error',
        args: [{ value: 'Boom console error' }],
      });
      mock.emit('Network.responseReceived', {
        response: { status: 500, url: 'http://localhost:3000/api/fail' },
      });

      const snapOut = JSON.parse(await mgr.run({ action: 'snapshot' }));
      expect(snapOut.interactiveCount).toBe(2);

      const clickOut = JSON.parse(await mgr.run({ action: 'click', selector: '#inc' }));
      expect(clickOut.ok).toBe(true);

      const crawlOut = JSON.parse(await mgr.run({ action: 'autoclick', intervalMs: 10 }));
      expect(crawlOut.mode).toBe('crawl');
      expect(crawlOut.clickedCount).toBe(2);
      expect(crawlOut.diagnostics.consoleErrors).toContain('Boom console error');
      expect(crawlOut.diagnostics.networkErrors[0]).toContain('HTTP 500');

      const repeatOut = JSON.parse(
        await mgr.run({ action: 'autoclick', selector: '#inc', repeat: 3, intervalMs: 10 }),
      );
      expect(repeatOut.mode).toBe('repeat');
      expect(repeatOut.completed).toBe(3);

      const fillOut = JSON.parse(
        await mgr.run({ action: 'fill', selector: '#name', value: 'Alice', submit: true }),
      );
      expect(fillOut.ok).toBe(true);

      const shotOut = JSON.parse(
        await mgr.run({ action: 'screenshot', path: 'shots/test.png' }),
      );
      expect(shotOut.ok).toBe(true);
      expect(fs.existsSync(path.join(tmpRoot, 'shots', 'test.png'))).toBe(true);

      // Workspace containment check
      const escapeShot = await mgr.run({ action: 'screenshot', path: '../outside.png' });
      expect(escapeShot).toContain('outside the workspace');

      const closeOut = JSON.parse(await mgr.run({ action: 'close' }));
      expect(closeOut.closed).toBe(true);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('publishes JPEG frames and state after actions, and an inactive state on close', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-browser-events-'));
    try {
      const frames: BrowserFrame[] = [];
      const states: BrowserState[] = [];
      const mock = createMockCdp();
      const driver: BrowserDriver = { cdp: mock.cdp, close: async () => {} };
      const mgr = new BrowserSessionManager(tmpRoot, async () => driver, {
        onFrame: (frame) => frames.push(frame),
        onState: (state) => states.push(state),
      });

      await mgr.run({ action: 'open', url: 'http://localhost:3000/' });
      expect(states[0]?.busy).toBe(true);
      expect(frames.length).toBeGreaterThan(0);
      expect(frames[frames.length - 1]!.dataUrl).toMatch(/^data:image\/jpeg;base64,/);
      const live = states[states.length - 1]!;
      expect(live.active).toBe(true);
      expect(live.busy).toBe(false);
      expect(live.headless).toBe(true);
      expect(live.url).toBe('http://localhost:3000/');

      const framesBeforeClose = frames.length;
      await mgr.run({ action: 'close' });
      expect(states[states.length - 1]!.active).toBe(false);
      expect(frames.length).toBe(framesBeforeClose);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('surfaces launch failures as an error state instead of failing silently', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-browser-fail-'));
    try {
      const states: BrowserState[] = [];
      const mgr = new BrowserSessionManager(
        tmpRoot,
        async () => {
          throw new Error('no Chrome binary');
        },
        { onState: (state) => states.push(state) },
      );
      await expect(
        mgr.run({ action: 'open', url: 'http://localhost:3000/' }),
      ).rejects.toThrow(/no Chrome binary/);
      const final = states[states.length - 1]!;
      expect(final.active).toBe(false);
      expect(final.busy).toBe(false);
      expect(final.lastError).toContain('no Chrome binary');
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it('reuses an injected browser manager across workspaceTools instances', async () => {
    const mock = createMockCdp();
    const driver: BrowserDriver = { cdp: mock.cdp, close: async () => {} };
    const mgr = new BrowserSessionManager(process.cwd(), async () => driver);

    const first = createWorkspaceTools(process.cwd(), { browserManager: mgr });
    const second = createWorkspaceTools(process.cwd(), { browserManager: mgr });
    const openOut = JSON.parse(
      await first.toolRegistry.browser!({
        id: 'b1',
        name: 'browser',
        arguments: JSON.stringify({ action: 'open', url: 'http://localhost:3000' }),
      }),
    );
    expect(openOut.ok).toBe(true);
    const snapOut = JSON.parse(
      await second.toolRegistry.browser!({
        id: 'b2',
        name: 'browser',
        arguments: JSON.stringify({ action: 'snapshot' }),
      }),
    );
    expect(snapOut.interactiveCount).toBe(2);
    await mgr.close();
  });

  it('activates the browser bundle for localhost/site preview prompts', () => {
    for (const prompt of [
      'preview the trust site',
      'open localhost:8099',
      'check the dev server on port 3000',
      'look at the html frontend',
    ]) {
      expect(determineActiveBundles(prompt)).toContain('EXTENSIONS');
    }
  });

  it('wires into workspaceTools, permissions (deny in plan, ask in act), and hybrid toolPruner', async () => {
    const mock = createMockCdp();
    const { tools, toolRegistry } = createWorkspaceTools(process.cwd(), {
      browserDriverFactory: async () => ({ cdp: mock.cdp, close: async () => {} }),
    });
    expect(tools.some((t) => t.name === 'browser')).toBe(true);
    expect(typeof toolRegistry.browser).toBe('function');

    const res = JSON.parse(
      await toolRegistry.browser({
        id: 'b1',
        name: 'browser',
        arguments: JSON.stringify({ action: 'open', url: 'http://localhost:3000' }),
      }),
    );
    expect(res.ok).toBe(true);

    expect(
      resolveToolPermission(defaultPolicyForMode('plan'), {
        id: 'b2',
        name: 'browser',
        arguments: '{}',
      }),
    ).toBe('deny');
    expect(
      resolveToolPermission(defaultPolicyForMode('act'), {
        id: 'b3',
        name: 'browser',
        arguments: '{}',
      }),
    ).toBe('ask');

    const bundles = determineActiveBundles('Test the webapp UI with autoclick in browser');
    expect(bundles).toContain('EXTENSIONS');
    const pruned = pruneToolSchemas(WORKSPACE_TOOL_DEFINITIONS, bundles);
    expect(pruned.activeToolNames).toContain('browser');
  });
});
