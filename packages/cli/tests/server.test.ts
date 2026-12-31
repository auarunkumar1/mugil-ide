import {
  createEngine,
  loadConfig,
  SmartCache,
  MemoryBackend,
  LexicalEmbedding,
  HandoffManager,
  Pipeline,
  saveSession,
  sessionFilePath,
  pushEdit,
  VERSION,
} from '@mugil-ide/core';
import type { Engine, ProviderClient } from '@mugil-ide/core';
import { startIdeServer } from '../src/server/server.js';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
  unlinkSync,
  symlinkSync,
} from 'node:fs';
import * as net from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import RawWebSocket from 'ws';
import { makeDocx, makePdf } from './fixtures/attachmentFixtures.js';

class WebSocket extends RawWebSocket {
  constructor(address: string | URL, protocols?: any, options?: any) {
    let clientOpts: RawWebSocket.ClientOptions | undefined;
    if (typeof protocols === 'object' && !Array.isArray(protocols)) {
      clientOpts = protocols;
      protocols = undefined;
    } else if (typeof options === 'object') {
      clientOpts = options;
    }
    const headers: Record<string, string> = { ...(clientOpts?.headers as Record<string, string>) };
    if (!headers['Authorization'] && !headers['x-no-auth'] && process.env.MUGIL_IDE_AUTH_TOKEN) {
      headers['Authorization'] = `Bearer ${process.env.MUGIL_IDE_AUTH_TOKEN}`;
    }
    delete headers['x-no-auth'];
    super(address, protocols, { ...clientOpts, headers });
  }
}

let cacheDir = '';
const originalFetch = globalThis.fetch;

beforeEach(() => {
  // Isolate session auto-save/resume (and never touch the real user cache).
  cacheDir = mkdtempSync(join(tmpdir(), 'mugil-cache-'));
  process.env.MUGIL_IDE_CACHE_DIR = cacheDir;
  // Isolate the user env file: set_model persists MUGIL_IDE_MODEL there via
  // writeUserEnv. (/plan and set_mode persist to the workspace-scoped mode file
  // in MUGIL_IDE_CACHE_DIR, which the line above already isolates.)
  process.env.MUGIL_IDE_ENV_FILE = join(cacheDir, 'user.env');
});

beforeAll(() => {
  // Use the child_process PTY backend: node-pty's Windows kill() leaks its
  // named-pipe sockets, which would hang the jest process on exit.
  process.env.MUGIL_IDE_PTY_BACKEND = 'child';
  process.env.MUGIL_IDE_AUTH_TOKEN = 'test-token-fixed-value';

  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    if (
      !headers.has('Authorization') &&
      !headers.has('x-no-auth') &&
      process.env.MUGIL_IDE_AUTH_TOKEN
    ) {
      headers.set('Authorization', `Bearer ${process.env.MUGIL_IDE_AUTH_TOKEN}`);
    }
    headers.delete('x-no-auth');
    return originalFetch(input, { ...init, headers });
  }) as typeof fetch;
});

afterAll(async () => {
  globalThis.fetch = originalFetch;
  delete process.env.MUGIL_IDE_AUTH_TOKEN;
  delete process.env.MUGIL_IDE_CACHE_DIR;
  delete process.env.MUGIL_IDE_ENV_FILE;
  delete process.env.MUGIL_IDE_PTY_BACKEND;
  // Close undici's pooled keep-alive sockets (Node's global fetch dispatcher)
  // so they don't hold the jest process open after the servers are closed.
  try {
    const dispatcher = (globalThis as any)[Symbol.for('undici.globalDispatcher.1')];
    await dispatcher?.close?.();
  } catch {
    // ignore — dispatcher cleanup is best-effort
  }
});

/** A minimal Engine whose handoff/pipeline use a scripted client (mock mode). */
function scriptedEngine(client: ProviderClient): Engine {
  const cache = new SmartCache({
    backend: new MemoryBackend(),
    ttlSeconds: 0,
    embedding: new LexicalEmbedding(),
  });
  const handoff = new HandoffManager({ client, models: [] });
  const pipeline = new Pipeline({ cache, handoff });
  const engine = {
    cache,
    handoff,
    pipeline,
    backend: { close: async () => {} },
    config: loadConfig(),
    get client() {
      return client;
    },
    reconfigure: () => engine,
  };
  return engine as unknown as Engine;
}

function scriptedResult(
  over: Partial<import('@mugil-ide/core').CompletionResult>,
): import('@mugil-ide/core').CompletionResult {
  return {
    provider: 'mock',
    model: 'mock-model',
    content: '',
    usage: { promptTokens: 10, completionTokens: 5, totalTokens: 15 },
    ...over,
  };
}

/** Connects a WS client and resolves with the first message matching a predicate. */
function waitForMessage<T>(
  ws: WebSocket,
  predicate: (msg: any) => boolean,
  timeoutMs = 10000,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out waiting for message')), timeoutMs);
    const onMessage = (data: WebSocket.RawData): void => {
      try {
        const msg = JSON.parse(data.toString());
        if (predicate(msg)) {
          clearTimeout(timer);
          ws.off('message', onMessage);
          resolve(msg);
        }
      } catch {
        // raw string frames — ignore
      }
    };
    ws.on('message', onMessage);
    ws.on('error', reject);
  });
}

describe('Mugil IDE PTY + xterm.js Web Server', () => {
  it('answers browser_refresh with an inactive state when no browser session exists', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    try {
      await new Promise<void>((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      const state = await new Promise<{ active: boolean }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('browser_state timeout')), 3000);
        ws.on('message', (data) => {
          try {
            const msg = JSON.parse(data.toString());
            if (msg.type === 'browser_state') {
              clearTimeout(timer);
              resolve(msg.state);
            }
          } catch {
            // ignore unrelated frames
          }
        });
        ws.send(JSON.stringify({ type: 'browser_refresh' }));
      });
      expect(state.active).toBe(false);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('opens a Browser-pane URL over WebSocket and streams a frame/state', async () => {
    const engine = createEngine(loadConfig());
    const cdp = {
      send: async (method: string, params?: Record<string, unknown>) => {
        if (method === 'Runtime.evaluate') {
          const expr = String(params?.expression || '');
          if (expr.includes('document.readyState')) return { result: { value: 'complete' } };
          if (expr.includes('location.href, title')) {
            return {
              result: { value: { url: 'http://localhost:3000/', title: 'Manual Preview' } },
            };
          }
          if (expr.includes('innerWidth')) {
            return { result: { value: { width: 800, height: 600 } } };
          }
          return { result: { value: true } };
        }
        if (method === 'Page.captureScreenshot') {
          return { data: Buffer.from('fake-jpeg-bytes').toString('base64') };
        }
        return {};
      },
      onEvent: () => {},
      close: () => {},
    };
    const server = await startIdeServer({
      engine,
      port: 0,
      browserDriverFactory: async () => ({ cdp, close: async () => {} }),
    });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const messages: any[] = [];
    try {
      await new Promise<void>((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      ws.on('message', (data) => {
        try {
          messages.push(JSON.parse(data.toString()));
        } catch {
          // ignore
        }
      });
      ws.send(JSON.stringify({ type: 'browser_open', url: 'http://localhost:3000/' }));

      const deadline = Date.now() + 5000;
      while (Date.now() < deadline && !messages.some((m) => m.type === 'browser_frame')) {
        await new Promise((r) => setTimeout(r, 50));
      }
      const state = messages.filter((m) => m.type === 'browser_state').pop()?.state;
      expect(state.active).toBe(true);
      expect(state.url).toBe('http://localhost:3000/');
      const frame = messages.find((m) => m.type === 'browser_frame')?.frame;
      expect(frame.dataUrl).toMatch(/^data:image\/jpeg;base64,/);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('starts the server and serves HTML and JSON status', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });

    expect(server.port).toBeGreaterThan(0);
    expect(server.url).toContain(`http://localhost:${server.port}`);

    // Test GET /
    const htmlRes = await fetch(`${server.url}/`);
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain('xterm');
    expect(html).toContain('MUGIL IDE');
    // The UI shows the running build's version (links to its release page).
    expect(html).toContain(`id="app-version"`);
    expect(html).toContain(`v${VERSION}`);
    expect(html).toContain(`<title>Mugil IDE v${VERSION}`);
    // Stop button for in-flight agent streams.
    expect(html).toContain('id="stop-btn"');
    expect(html).toContain('stopAgentTurn()');
    expect(html).toContain("type: 'cancel_turn'");
    // Busy state is visible in the status bar, not just on the Stop button.
    expect(html).toContain('id="status-busy"');
    // Browser pane lives next to the agent/shell tabs and mirrors CDP frames.
    expect(html).toContain('id="tab-browser"');
    expect(html).toContain('id="browser-view"');
    expect(html).toContain('id="browser-frame-img"');
    expect(html).toContain("type: 'browser_refresh'");
    // Vendored assets, no CDN dependency (offline-capable).
    expect(html).toContain('/vendor/xterm/xterm.js');
    expect(html).not.toContain('cdn.jsdelivr');

    // Vendored xterm assets are served locally.
    expect(htmlRes.headers.get('cache-control')).toContain('no-cache');

    const jsRes = await fetch(`${server.url}/vendor/xterm/xterm.js`);
    expect(jsRes.status).toBe(200);
    expect(jsRes.headers.get('content-type')).toContain('javascript');
    expect(jsRes.headers.get('cache-control')).toContain('no-cache');
    expect((await jsRes.text()).length).toBeGreaterThan(1000);

    const rendererRes = await fetch(`${server.url}/vendor/web/modernView.js`);
    expect(rendererRes.status).toBe(200);
    expect(rendererRes.headers.get('cache-control')).toContain('no-cache');
    const cssRes = await fetch(`${server.url}/vendor/xterm/xterm.css`);
    expect(cssRes.status).toBe(200);
    expect(cssRes.headers.get('content-type')).toContain('text/css');
    const badRes = await fetch(`${server.url}/vendor/xterm/other.js`);
    expect(badRes.status).toBe(404);

    // Test GET /api/status
    const statusRes = await fetch(`${server.url}/api/status`);
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as { provider: string; activeModel: string };
    expect(statusJson.provider).toBeDefined();

    // Test WebSocket connection
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const received: string[] = [];

    const wsTimer = setTimeout(() => ws.close(), 5000);
    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'agent_input', data: '/stats\r' }));
      });
      ws.on('message', (data) => {
        received.push(data.toString());
        if (received.length >= 2) {
          clearTimeout(wsTimer);
          ws.close();
          resolve();
        }
      });
      ws.on('error', reject);
    });

    expect(received.length).toBeGreaterThan(0);

    // Test POST /api/model switches model and sticks
    const postModelRes = await fetch(`${server.url}/api/model`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: 'deepseek/deepseek-chat', provider: 'openrouter' }),
    });
    expect(postModelRes.status).toBe(200);
    const postJson = (await postModelRes.json()) as {
      ok: boolean;
      activeModel: string;
      provider: string;
    };
    expect(postJson.ok).toBe(true);
    expect(postJson.activeModel).toBe('deepseek/deepseek-chat');

    // Verify GET /api/status returns the updated model
    const newStatusRes = await fetch(`${server.url}/api/status`);
    const newStatusJson = (await newStatusRes.json()) as { provider: string; activeModel: string };
    expect(newStatusJson.activeModel).toBe('deepseek/deepseek-chat');

    // Verify GET /api/models returns the updated activeModel
    const modelsRes = await fetch(`${server.url}/api/models`);
    const modelsJson = (await modelsRes.json()) as { activeModel: string; activeProvider: string };
    expect(modelsJson.activeModel).toBe('deepseek/deepseek-chat');

    ws.terminate();
    await server.close();
    await engine.backend.close();
  });

  it('binds to a random available port when port is omitted', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    try {
      expect(server.port).toBeGreaterThan(0);
      expect(server.url).toContain(`http://localhost:${server.port}`);
      const res = await fetch(`${server.url}/api/status`);
      expect(res.status).toBe(200);
    } finally {
      await server.close();
      await engine.backend.close();
    }
  });

  it('serves files and binary media assets via /api/file with appropriate Content-Type', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    const testFile = join(process.cwd(), 'test-asset.png');
    const fakePng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    writeFileSync(testFile, fakePng);
    try {
      const res = await fetch(`${server.url}/api/file?path=test-asset.png`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toBe('image/png');
      const buf = Buffer.from(await res.arrayBuffer());
      expect(buf.equals(fakePng)).toBe(true);
    } finally {
      if (existsSync(testFile)) unlinkSync(testFile);
      await server.close();
      await engine.backend.close();
    }
  });

  it('stores image and text attachments inside the workspace via POST /api/attachments', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    const cleanup: string[] = [];
    try {
      const png = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        Buffer.from([0, 0, 0, 0]),
      ]);
      const imageRes = await fetch(`${server.url}/api/attachments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          // Traversal in the display name must be stripped.
          name: '../attachment-test.png',
          mime: 'image/png',
          dataBase64: png.toString('base64'),
        }),
      });
      expect(imageRes.status).toBe(200);
      const imageJson = (await imageRes.json()) as {
        ok: boolean;
        attachment: {
          id: string;
          name: string;
          mime: string;
          size: number;
          kind: string;
          path: string;
        };
      };
      expect(imageJson.ok).toBe(true);
      expect(imageJson.attachment.name).toBe('attachment-test.png');
      expect(imageJson.attachment.mime).toBe('image/png');
      expect(imageJson.attachment.kind).toBe('image');
      expect(imageJson.attachment.path.startsWith('.mugil/attachments/')).toBe(true);
      const imageAbs = join(process.cwd(), imageJson.attachment.path);
      expect(readFileSync(imageAbs).equals(png)).toBe(true);
      cleanup.push(join(process.cwd(), '.mugil', 'attachments', imageJson.attachment.id));

      const documentText = '# Notes\n\nAttached context.';
      const documentRes = await fetch(`${server.url}/api/attachments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'notes.md',
          mime: 'text/markdown',
          dataBase64: Buffer.from(documentText, 'utf8').toString('base64'),
        }),
      });
      expect(documentRes.status).toBe(200);
      const documentJson = (await documentRes.json()) as {
        attachment: { id: string; kind: string; size: number };
      };
      expect(documentJson.attachment.kind).toBe('document');
      expect(documentJson.attachment.size).toBe(Buffer.byteLength(documentText));
      cleanup.push(join(process.cwd(), '.mugil', 'attachments', documentJson.attachment.id));

      const rejectedRes = await fetch(`${server.url}/api/attachments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'payload.exe',
          mime: 'application/octet-stream',
          dataBase64: Buffer.from('MZ').toString('base64'),
        }),
      });
      expect(rejectedRes.status).toBe(415);

      // A .pdf extension alone is not enough; the magic bytes must match.
      const fakePdfRes = await fetch(`${server.url}/api/attachments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'fake.pdf',
          mime: 'application/pdf',
          dataBase64: Buffer.from('not a pdf').toString('base64'),
        }),
      });
      expect(fakePdfRes.status).toBe(415);
    } finally {
      for (const dir of cleanup) rmSync(dir, { recursive: true, force: true });
      await server.close();
      await engine.backend.close();
    }
  });

  it('passes uploaded images, text, PDF, and DOCX content to the model pipeline', async () => {
    let captured: import('@mugil-ide/core').ChatMessage[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        captured = messages;
        return scriptedResult({ content: 'attachments received' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const cleanup: string[] = [];
    const png = Buffer.concat([
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      Buffer.from([0, 0, 0, 0]),
    ]);
    const upload = async (name: string, mime: string, data: Buffer) => {
      const res = await fetch(`${server.url}/api/attachments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, mime, dataBase64: data.toString('base64') }),
      });
      expect(res.status).toBe(200);
      const json = (await res.json()) as { attachment: { id: string; path: string } };
      cleanup.push(join(process.cwd(), '.mugil', 'attachments', json.attachment.id));
      return json.attachment;
    };
    const image = await upload('screen.png', 'image/png', png);
    const document = await upload(
      'context.md',
      'text/markdown',
      Buffer.from('# Context\n\nThe build uses Jest.', 'utf8'),
    );
    const pdf = await upload('report.pdf', 'application/pdf', makePdf('PDF pipeline context'));
    const docx = await upload(
      'memo.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      await makeDocx('DOCX pipeline context'),
    );
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.send(
        JSON.stringify({
          type: 'agent_input',
          data: 'Review the attachments\r',
          attachments: [
            { ...image, name: 'screen.png', mime: 'image/png', size: png.length, kind: 'image' },
            {
              ...document,
              name: 'context.md',
              mime: 'text/markdown',
              size: 31,
              kind: 'document',
            },
            {
              ...pdf,
              name: 'report.pdf',
              mime: 'application/pdf',
              kind: 'document',
            },
            {
              ...docx,
              name: 'memo.docx',
              mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              kind: 'document',
            },
          ],
        }),
      );
      await waitForMessage(ws, (m) => m.type === 'turn_complete');
      const user = captured.find((m) => m.role === 'user');
      expect(user).toBeDefined();
      expect(user!.images).toHaveLength(1);
      expect(user!.images![0].mime).toBe('image/png');
      expect(user!.images![0].data).toBe(png.toString('base64'));
      expect(user!.content).toContain('# Context');
      expect(user!.content).toContain('The build uses Jest.');
      expect(user!.content).toContain('PDF pipeline context');
      expect(user!.content).toContain('DOCX pipeline context');
    } finally {
      ws.terminate();
      for (const dir of cleanup) rmSync(dir, { recursive: true, force: true });
      await server.close();
      await engine.backend.close();
    }
  });

  it('rejects attachment descriptors from another workspace', async () => {
    const engine = scriptedEngine({
      mock: false,
      complete: async () => {
        throw new Error('model should not be called');
      },
    });
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const cleanup: string[] = [];
    try {
      const uploadRes = await fetch(`${server.url}/api/attachments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'context.md',
          mime: 'text/markdown',
          dataBase64: Buffer.from('# Context', 'utf8').toString('base64'),
        }),
      });
      expect(uploadRes.status).toBe(200);
      const uploaded = (await uploadRes.json()) as {
        attachment: { id: string; path: string; workspace: string };
      };
      cleanup.push(join(process.cwd(), '.mugil', 'attachments', uploaded.attachment.id));

      const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
      try {
        await new Promise<void>((resolve) => ws.on('open', () => resolve()));
        ws.send(
          JSON.stringify({
            type: 'agent_input',
            data: 'Review this\r',
            attachments: [
              {
                ...uploaded.attachment,
                workspace: join(process.cwd(), 'some-other-workspace'),
                kind: 'document',
              },
            ],
          }),
        );
        const data = await waitForMessage<{ data: string }>(
          ws,
          (m) => m.type === 'agent_data' && m.data.includes('belongs to another workspace'),
        );
        expect(data.data).toContain('belongs to another workspace');
      } finally {
        ws.terminate();
      }
    } finally {
      for (const dir of cleanup) rmSync(dir, { recursive: true, force: true });
      await server.close();
      await engine.backend.close();
    }
  });

  it('serves dynamic /api/image-models without hardcoded lists and enforces selection + confirmation', async () => {
    const origMock = process.env.MUGIL_IDE_MOCK;
    const origProv = process.env.MUGIL_IDE_IMAGE_PROVIDER;
    const origModel = process.env.MUGIL_IDE_IMAGE_MODEL;
    delete process.env.MUGIL_IDE_MOCK;
    delete process.env.MUGIL_IDE_IMAGE_PROVIDER;
    delete process.env.MUGIL_IDE_IMAGE_MODEL;
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    try {
      const catRes = await fetch(`${server.url}/api/image-models`);
      expect(catRes.status).toBe(200);
      const cat = (await catRes.json()) as {
        providers: Array<{ id: string; models: Array<{ id: string }>; imageModels: Array<{ id: string }> }>;
        selected: { provider: string; model: string };
        moeModels?: unknown;
      };
      expect(cat.providers.some((p) => p.id === 'auto')).toBe(false);
      expect(cat.moeModels).toBeUndefined();
      for (const p of cat.providers) {
        if (p.id === 'mock') continue;
        expect(p.models).toEqual([]);
      }

      const genRes = await fetch(`${server.url}/api/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Logo without model', path: 'assets/no-model.png' }),
      });
      expect(genRes.status).toBe(400);
      const genJson = (await genRes.json()) as { ok: boolean; error: string };
      expect(genJson.ok).toBe(false);
      expect(genJson.error).toMatch(/Automatic default fallback is disabled/i);

      const cfgRes = await fetch(`${server.url}/api/image-config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openrouter', model: 'vendor/custom-image' }),
      });
      expect(cfgRes.status).toBe(200);
      const cfgJson = (await cfgRes.json()) as {
        ok: boolean;
        selected: { provider: string; model: string };
      };
      expect(cfgJson.selected).toEqual({
        provider: 'openrouter',
        model: 'vendor/custom-image',
      });

      const unconfirmedRes = await fetch(`${server.url}/api/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'Logo', path: 'assets/unconfirmed.png' }),
      });
      expect(unconfirmedRes.status).toBe(409);
      const unconfirmedJson = (await unconfirmedRes.json()) as { needsConfirmation: boolean };
      expect(unconfirmedJson.needsConfirmation).toBe(true);

      const catRes2 = await fetch(`${server.url}/api/image-models`);
      const cat2 = (await catRes2.json()) as { selected: { provider: string; model: string } };
      expect(cat2.selected).toEqual({
        provider: 'openrouter',
        model: 'vendor/custom-image',
      });
    } finally {
      if (origMock === undefined) delete process.env.MUGIL_IDE_MOCK;
      else process.env.MUGIL_IDE_MOCK = origMock;
      if (origProv === undefined) delete process.env.MUGIL_IDE_IMAGE_PROVIDER;
      else process.env.MUGIL_IDE_IMAGE_PROVIDER = origProv;
      if (origModel === undefined) delete process.env.MUGIL_IDE_IMAGE_MODEL;
      else process.env.MUGIL_IDE_IMAGE_MODEL = origModel;
      await server.close();
      await engine.backend.close();
    }
  });

  it('generates image assets via POST /api/generate-image with provider and model options', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    const targetRel = 'test-provider-model.svg';
    const targetAbs = join(process.cwd(), targetRel);
    try {
      const res = await fetch(`${server.url}/api/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Provider and model selector icon',
          path: targetRel,
          size: '256x256',
          provider: 'mock',
          model: 'svg-vector',
        }),
      });
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        ok: boolean;
        result: { width: number; height: number; provider: string };
        fileUrl: string;
      };
      expect(json.ok).toBe(true);
      expect(json.result.width).toBe(256);
      expect(json.result.provider).toBe('mock-offline');
      expect(json.fileUrl).toContain('test-provider-model.svg');
      expect(existsSync(targetAbs)).toBe(true);
    } finally {
      if (existsSync(targetAbs)) unlinkSync(targetAbs);
      await server.close();
      await engine.backend.close();
    }
  });

  it('generates image assets via POST /api/generate-image and tracks undo', async () => {
    const origMock = process.env.MUGIL_IDE_MOCK;
    process.env.MUGIL_IDE_MOCK = '1';
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    const targetRel = 'test-generated-logo.svg';
    const targetAbs = join(process.cwd(), targetRel);
    try {
      const res = await fetch(`${server.url}/api/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: 'Geometric hexagonal icon',
          path: targetRel,
          size: '512x512',
          style: 'vector icon',
        }),
      });
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        ok: boolean;
        result: { width: number; height: number; provider: string };
        fileUrl: string;
      };
      expect(json.ok).toBe(true);
      expect(json.result.width).toBe(512);
      expect(json.fileUrl).toContain('test-generated-logo.svg');
      expect(existsSync(targetAbs)).toBe(true);
    } finally {
      if (origMock === undefined) delete process.env.MUGIL_IDE_MOCK;
      else process.env.MUGIL_IDE_MOCK = origMock;
      if (existsSync(targetAbs)) unlinkSync(targetAbs);
      await server.close();
      await engine.backend.close();
    }
  });

  it('rejects /api/generate-image paths that escape the workspace via symlink', async () => {
    const origMock = process.env.MUGIL_IDE_MOCK;
    process.env.MUGIL_IDE_MOCK = '1';
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    const linkName = '.symlink-escape-test';
    const linkPath = join(process.cwd(), linkName);
    const outsideDir = mkdtempSync(join(tmpdir(), 'mugil-outside-'));
    try {
      symlinkSync(outsideDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
      const res = await fetch(`${server.url}/api/generate-image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'escape', path: `${linkName}/evil.png` }),
      });
      expect(res.status).toBe(400);
      const json = (await res.json()) as { error: string };
      expect(json.error).toContain('resolves outside workspace');
      expect(existsSync(join(outsideDir, 'evil.png'))).toBe(false);
    } finally {
      if (existsSync(linkPath)) unlinkSync(linkPath);
      rmSync(outsideDir, { recursive: true, force: true });
      if (origMock === undefined) delete process.env.MUGIL_IDE_MOCK;
      else process.env.MUGIL_IDE_MOCK = origMock;
      await server.close();
      await engine.backend.close();
    }
  });

  it('applies a diff hunk positionally, reversibly, and without dollar expansion', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    const root = process.cwd();
    const rel = 'hunk-apply-test.ts';
    const abs = join(root, rel);
    // Two identical `return 1;` bodies: a substring replace would hit the
    // FIRST one (wrong function). The hunk targets the second.
    const before = [
      'export function a() {',
      '  return 1;',
      '}',
      '',
      'export function b() {',
      '  return 1;',
      '}',
      '',
    ].join('\n');
    writeFileSync(abs, before, 'utf-8');
    // Exactly what `createTwoFilesPatch` produces for this edit (context
    // lines included), i.e. the payload the diff viewer now forwards.
    const hunk = [
      '@@ -2,6 +2,6 @@',
      '   return 1;',
      ' }',
      ' ',
      ' export function b() {',
      '-  return 1;',
      '+  const re = /x$&y/;',
      ' }',
      '',
    ].join('\n');
    try {
      const res = await fetch(`${server.url}/api/diff/hunk-apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: rel, hunk, revert: false }),
      });
      const json = (await res.json()) as { ok: boolean; applied: boolean };
      expect(json.applied).toBe(true);
      const applied = readFileSync(abs, 'utf-8');
      // a() untouched, b() rewritten, and `$&` written literally.
      expect(applied).toContain('export function a() {\n  return 1;\n}');
      expect(applied).toContain('const re = /x$&y/;');
      expect(applied).not.toContain('x  return 1;y');
      // Revert restores the original bytes.
      const back = await fetch(`${server.url}/api/diff/hunk-apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: rel, hunk, revert: true }),
      });
      expect(((await back.json()) as { applied: boolean }).applied).toBe(true);
      expect(readFileSync(abs, 'utf-8')).toBe(before);
    } finally {
      if (existsSync(abs)) unlinkSync(abs);
      await server.close();
      await engine.backend.close();
    }
  });
  it('rejects /api/diff/hunk-apply paths that escape the workspace', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    const outside = mkdtempSync(join(tmpdir(), 'mugil-hunk-outside-'));
    const victim = join(outside, 'victim.ts');
    writeFileSync(victim, 'export const a = 1;\n', 'utf-8');
    try {
      const res = await fetch(`${server.url}/api/diff/hunk-apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          path: join(outside, 'victim.ts'),
          hunk: '@@ -1 +1 @@\n-export const a = 1;\n+export const a = 2;',
        }),
      });
      expect(res.status).toBe(400);
      const json = (await res.json()) as { error: string };
      expect(json.error).toContain('outside the workspace');
      expect(readFileSync(victim, 'utf-8')).toContain('a = 1');
    } finally {
      rmSync(outside, { recursive: true, force: true });
      await server.close();
      await engine.backend.close();
    }
  });
  it('serves Web UI inline scripts that parse', async () => {
    const { getWebUiHtml } = await import('../src/server/html.js');
    const html = getWebUiHtml();
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    expect(scripts.length).toBeGreaterThan(0);
    for (const src of scripts) {
      // `new Function` throws on any syntax error — a truncated string literal
      // in the template once shipped a UI with dead event handlers.
      expect(() => new Function(src)).not.toThrow();
    }
  });

  it('prints clean banner without ASCII logo on connection even after session resume', async () => {
    // Simulate a returning user: the repl constructor auto-resumes the saved
    // last-session, so turns.length > 0 at connect time.
    saveSession(
      [{ id: 1, prompt: 'previous question', response: 'previous answer' }],
      sessionFilePath(),
    );

    const client: ProviderClient = {
      mock: false,
      complete: async () => scriptedResult({ content: 'ok' }),
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    const receivedData: string[] = [];
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'agent_data' && typeof msg.data === 'string') {
          receivedData.push(msg.data);
        }
      } catch {
        // raw frames — ignore
      }
    });

    try {
      await new Promise<void>((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      await new Promise((r) => setTimeout(r, 500));
      const combined = receivedData.join('');
      expect(combined).toContain('MUGIL IDE');
      expect(combined).toContain('Token-Efficient Autonomous AI IDE');
      // No 24-bit RGB cursor-animated ASCII banner
      expect(combined).not.toContain('\x1b[s\x1b[?25l');
    } finally {
      ws.terminate();
      await server.close();
      await engine.backend.close();
    }
  });

  it('spawns the shell PTY lazily on first use and streams output back (pty round-trip)', async () => {
    const client: ProviderClient = {
      mock: false,
      complete: async () => scriptedResult({ content: 'ok' }),
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    const ptyOutput: string[] = [];
    const gotEcho = new Promise<string>((resolve) => {
      const onMsg = (data: WebSocket.RawData): void => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'pty_data') {
            ptyOutput.push(String(msg.data));
            if (String(msg.data).includes('pty-alive')) resolve(String(msg.data));
          }
        } catch {
          // raw frames — ignore
        }
      };
      ws.on('message', onMsg);
    });

    try {
      await new Promise<void>((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      // Mirror the browser: activating the shell tab resizes it (which triggers
      // the lazy spawn), then keystrokes flow as pty_input.
      ws.send(JSON.stringify({ type: 'resize_pty', cols: 80, rows: 24 }));
      ws.send(JSON.stringify({ type: 'pty_input', data: 'echo pty-alive\r\n' }));

      let timeout: NodeJS.Timeout;
      try {
        const echoed = await Promise.race([
          gotEcho,
          new Promise<never>((_, reject) => {
            timeout = setTimeout(
              () => reject(new Error(`pty echo timed out; got: ${ptyOutput.join('|')}`)),
              15000,
            );
          }),
        ]);
        expect(echoed).toContain('pty-alive');
      } finally {
        clearTimeout(timeout!);
      }
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('applies prompt caching discounts to accurately calculate estimated spend', async () => {
    // With 20,000 prompt tokens where 18,000 are cached on gpt-4o:
    // Uncached: 2,000 * $2.50 / 1M = $0.0050
    // Cached: 18,000 * $1.25 / 1M = $0.0225
    // Completion: 100 * $10.00 / 1M = $0.0010
    // Total = $0.0285 (instead of $0.0510 uncached)
    const client: ProviderClient = {
      mock: false,
      complete: async () =>
        scriptedResult({
          model: 'openai/gpt-4o',
          content: 'done',
          usage: {
            promptTokens: 20000,
            completionTokens: 100,
            totalTokens: 20100,
            cachedTokens: 18000,
          },
        }),
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const statuses: Array<{ estimatedCost: number }> = [];
    ws.on('message', (data: WebSocket.RawData) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'status' && msg.stats) statuses.push(msg.stats);
      } catch {
        // ignore malformed frame
      }
    });
    try {
      ws.on('open', () => ws.send(JSON.stringify({ type: 'agent_input', data: 'test prompt\r' })));
      await waitForMessage(ws, (m) => m.type === 'turn_complete');
      const last = statuses.at(-1);
      expect(last).toBeDefined();
      expect(last!.estimatedCost).toBeCloseTo(0.0105, 4);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('asks before a secret-bearing remote turn and continues with masked values', async () => {
    let calls = 0;
    let captured: import('@mugil-ide/core').ChatMessage[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        calls += 1;
        captured = messages;
        return scriptedResult({ content: 'Masked request completed.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const secret = ['sk-ant-', 'api03-abcdef12345678901234567890'].join('');
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.send(JSON.stringify({ type: 'agent_input', data: `Use ${secret} in the config\r` }));

      const question = await waitForMessage<{
        id: number;
        header: string;
        question: string;
        options: string[];
      }>(ws, (m) => m.type === 'question');
      expect(question.header).toBe('Secret detected');
      expect(question.question).toContain('real values stay in the local vault');
      expect(question.options).toContain('Continue this turn with masked secrets');
      expect(question.options).toContain('Cancel and switch model');

      ws.send(
        JSON.stringify({
          type: 'question_answer',
          id: question.id,
          answer: 'Continue this turn with masked secrets',
        }),
      );

      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Masked request completed.');
      expect(calls).toBe(1);
      const serialized = JSON.stringify(captured);
      expect(serialized).not.toContain(secret);
      expect(serialized).toContain('[MUGIL_SECRET_');
      // The one-turn consent must not permanently downgrade the policy.
      expect(engine.handoff.getSecretPolicy()).toBe('local-only');
    } finally {
      ws.terminate();
      await server.close();
      await engine.backend.close();
    }
  });

  it('cancels a secret prompt gracefully and keeps the session usable', async () => {
    let calls = 0;
    const client: ProviderClient = {
      mock: false,
      complete: async () => {
        calls += 1;
        return scriptedResult({ content: 'Normal turn after cancel.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const secret = ['sk-ant-', 'api03-abcdef12345678901234567890'].join('');
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.send(JSON.stringify({ type: 'agent_input', data: `Use ${secret}\r` }));
      const question = await waitForMessage<{ id: number; options: string[] }>(
        ws,
        (m) => m.type === 'question',
      );
      ws.send(
        JSON.stringify({
          type: 'question_answer',
          id: question.id,
          answer: 'Cancel and switch model',
        }),
      );
      await waitForMessage(ws, (m) => m.type === 'status' && m.busy === false);
      expect(calls).toBe(0);
      expect(engine.handoff.getSecretPolicy()).toBe('local-only');

      ws.send(JSON.stringify({ type: 'agent_input', data: 'hello\r' }));
      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Normal turn after cancel.');
      expect(calls).toBe(1);
    } finally {
      ws.terminate();
      await server.close();
      await engine.backend.close();
    }
  });

  it('offers the masked-continuation choice when a secret surfaces mid-turn and resumes on consent', async () => {
    // The secret arrives through a tool result, not the prompt — the exact
    // case the old flow dead-ended on: the turn failed with SecretLeakError
    // and only printed "resend and choose", but a resend could never reach
    // the question because the prompt itself carried no secrets.
    let calls = 0;
    const captured: import('@mugil-ide/core').ChatMessage[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        calls += 1;
        // Both the failed attempt and the consented retry ask for the same
        // command; the third completion answers after seeing the masked result.
        if (calls <= 2) {
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c1',
                name: 'run_command',
                arguments: JSON.stringify({
                  command: 'echo https://vault.internal/api?token=abcdef123456',
                }),
              },
            ],
          });
        }
        captured.push(...messages);
        return scriptedResult({ content: 'Resumed with masked secrets.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.send(JSON.stringify({ type: 'agent_input', data: 'call the internal API\r' }));

      // Act mode gates the command; grant it so the secret reaches the tool output.
      const approval = await waitForMessage<{ id: number }>(ws, (m) => m.type === 'approval');
      ws.send(JSON.stringify({ type: 'approval_answer', id: approval.id, granted: true }));

      const question = await waitForMessage<{
        id: number;
        header: string;
        question: string;
        options: string[];
      }>(ws, (m) => m.type === 'question');
      expect(question.header).toBe('Secret protection paused');
      expect(question.question).toContain('nothing was sent to the remote model');
      expect(question.options).toContain('Continue this turn with masked secrets');
      expect(question.options).toContain('Always allow masked secrets this session');
      expect(question.options).toContain('Cancel and switch model');

      ws.send(
        JSON.stringify({
          type: 'question_answer',
          id: question.id,
          answer: 'Continue this turn with masked secrets',
        }),
      );

      // The retry re-runs the same prompt with placeholders allowed — no
      // manual resend needed. The replayed run_command asks for approval
      // again; grant it so the masked result reaches the third completion.
      const approval2 = await waitForMessage<{ id: number }>(ws, (m) => m.type === 'approval');
      ws.send(JSON.stringify({ type: 'approval_answer', id: approval2.id, granted: true }));

      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Resumed with masked secrets.');
      // One consented retry: tool call (attempt), tool call (retry), answer.
      expect(calls).toBe(3);
      const serialized = JSON.stringify(captured);
      expect(serialized).not.toContain('abcdef123456');
      expect(serialized).toContain('[MUGIL_SECRET_');
      // The one-turn consent must not permanently downgrade the policy.
      expect(engine.handoff.getSecretPolicy()).toBe('local-only');
    } finally {
      ws.terminate();
      await server.close();
      await engine.backend.close();
    }
  });

  it('keeps the session usable when the mid-turn secret pause is cancelled', async () => {
    let calls = 0;
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        calls += 1;
        if (calls === 1) {
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c1',
                name: 'run_command',
                arguments: JSON.stringify({
                  command: 'echo https://vault.internal/api?token=abcdef123456',
                }),
              },
            ],
          });
        }
        void messages;
        return scriptedResult({ content: 'Normal turn after mid-turn cancel.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.send(JSON.stringify({ type: 'agent_input', data: 'call the internal API\r' }));

      const approval = await waitForMessage<{ id: number }>(ws, (m) => m.type === 'approval');
      ws.send(JSON.stringify({ type: 'approval_answer', id: approval.id, granted: true }));

      const question = await waitForMessage<{ id: number; options: string[] }>(
        ws,
        (m) => m.type === 'question',
      );
      expect(question.options).toContain('Cancel and switch model');
      ws.send(
        JSON.stringify({
          type: 'question_answer',
          id: question.id,
          answer: 'Cancel and switch model',
        }),
      );
      await waitForMessage(ws, (m) => m.type === 'status' && m.busy === false);
      // Only the first completion ran; the blocked request never reached the client.
      expect(calls).toBe(1);
      expect(engine.handoff.getSecretPolicy()).toBe('local-only');

      ws.send(JSON.stringify({ type: 'agent_input', data: 'hello\r' }));
      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Normal turn after mid-turn cancel.');
      expect(calls).toBe(2);
    } finally {
      ws.terminate();
      await server.close();
      await engine.backend.close();
    }
  });

  it('round-trips a mid-task question over WebSocket (question tool)', async () => {
    let calls = 0;
    const fedBack: string[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        fedBack.push(JSON.stringify(messages));
        calls += 1;
        if (calls === 1) {
          // First completion asks the user a structured question.
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'q1',
                name: 'question',
                arguments: JSON.stringify({
                  header: 'Runner',
                  question: 'Which test runner?',
                  options: ['jest', 'vitest'],
                }),
              },
            ],
          });
        }
        return scriptedResult({ content: 'Final answer after the question.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      ws.on('open', () => ws.send(JSON.stringify({ type: 'agent_input', data: 'hello\r' })));

      const question = await waitForMessage<{ id: number; question: string; options: string[] }>(
        ws,
        (m) => m.type === 'question',
      );
      expect(question.question).toBe('Which test runner?');
      expect(question.options).toEqual(['jest', 'vitest']);

      ws.send(JSON.stringify({ type: 'question_answer', id: question.id, answer: 'vitest' }));

      const turn = await waitForMessage<{
        turn: { response: string; toolsCalled: Array<{ name: string }> };
      }>(ws, (m) => m.type === 'turn_complete');
      expect(turn.turn.response).toContain('Final answer after the question.');
      expect(turn.turn.toolsCalled.map((t) => t.name)).toContain('question');
      // The chosen answer was fed back to the model (tool result).
      expect(fedBack.some((s) => s.includes('vitest'))).toBe(true);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('reports non-zero input savings after a turn', async () => {
    // Verbose prompt: caveman strips the filler, so the status frame must show
    // a positive savingsPct. The old formula divided the few saved tokens by the
    // provider's whole prompt count and rounded to 0% on every run.
    const client: ProviderClient = {
      mock: false,
      complete: async () =>
        scriptedResult({
          content: 'fixed',
          usage: { promptTokens: 24500, completionTokens: 12, totalTokens: 24512 },
        }),
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    // Status frames are coalesced and can land before a listener is attached,
    // so collect every snapshot from the moment the socket opens.
    const statuses: Array<{
      tokensSaved: number;
      compressibleTokens: number;
      savingsPct: number;
      savingsBreakdown?: any;
      optimisticTokensSaved?: number;
      optimisticSavingsPct?: number;
    }> = [];
    ws.on('message', (data: WebSocket.RawData) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'status' && msg.stats) statuses.push(msg.stats);
      } catch {
        // raw frames — ignore
      }
    });
    try {
      ws.on('open', () =>
        ws.send(
          JSON.stringify({
            type: 'agent_input',
            data: 'Can you please fix the login bug in order to make the tests pass?\r',
          }),
        ),
      );
      await waitForMessage(ws, (m) => m.type === 'turn_complete');
      const last = statuses.at(-1);
      expect(last).toBeDefined();
      expect(last!.tokensSaved).toBeGreaterThan(0);
      expect(last!.compressibleTokens).toBeGreaterThan(0);
      expect(last!.savingsPct).toBeGreaterThan(0);
      expect(last!.savingsBreakdown).toBeDefined();
      expect(last!.savingsBreakdown.caveman).toBeGreaterThan(0);
      expect(last!.optimisticTokensSaved).toBeGreaterThan(0);
      expect(last!.optimisticSavingsPct).toBeGreaterThan(0);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('runs a task subagent over WebSocket (task tool)', async () => {
    let calls = 0;
    const client: ProviderClient = {
      mock: false,
      complete: async () => {
        calls += 1;
        if (calls === 1) {
          // Main loop delegates to a subagent.
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 't1',
                name: 'task',
                arguments: JSON.stringify({ description: 'Find the tool loop module' }),
              },
            ],
          });
        }
        if (calls === 2) {
          // Subagent answers.
          return scriptedResult({ content: 'Found at modules/tool-loop/index.ts' });
        }
        return scriptedResult({ content: 'Main answer using the subagent result.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      ws.on('open', () => ws.send(JSON.stringify({ type: 'agent_input', data: 'delegate\r' })));
      const turn = await waitForMessage<{
        turn: { response: string; toolsCalled: Array<{ name: string }> };
      }>(ws, (m) => m.type === 'turn_complete');
      expect(turn.turn.response).toContain('Main answer using the subagent result.');
      expect(turn.turn.toolsCalled.map((t) => t.name)).toContain('task');
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('asks for approval before gated calls in act mode and executes on allow', async () => {
    let calls = 0;
    const fedBack: string[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        fedBack.push(JSON.stringify(messages));
        calls += 1;
        if (calls === 1) {
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c1',
                name: 'run_command',
                arguments: JSON.stringify({ command: 'echo approved-ok' }),
              },
            ],
          });
        }
        return scriptedResult({ content: 'Done after approval.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      ws.on('open', () => ws.send(JSON.stringify({ type: 'agent_input', data: 'run it\r' })));

      const approval = await waitForMessage<{ id: number; tool: string; args: string }>(
        ws,
        (m) => m.type === 'approval',
      );
      expect(approval.tool).toBe('run_command');
      expect(approval.args).toContain('echo approved-ok');
      ws.send(JSON.stringify({ type: 'approval_answer', id: approval.id, granted: true }));

      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Done after approval.');
      // Environment-context injection: the system prompt carries the workspace.
      expect(fedBack[0]).toContain('Working directory:');
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('feeds a permission denial back to the model when the user denies', async () => {
    let calls = 0;
    const fedBack: string[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        fedBack.push(JSON.stringify(messages));
        calls += 1;
        if (calls === 1) {
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c1',
                name: 'run_command',
                arguments: JSON.stringify({ command: 'echo never-runs' }),
              },
            ],
          });
        }
        return scriptedResult({ content: 'Understood, skipped it.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      ws.on('open', () => ws.send(JSON.stringify({ type: 'agent_input', data: 'attempt\r' })));
      const approval = await waitForMessage<{ id: number }>(ws, (m) => m.type === 'approval');
      ws.send(JSON.stringify({ type: 'approval_answer', id: approval.id, granted: false }));

      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Understood, skipped it.');
      // The denial was fed back to the model as a tool result.
      expect(fedBack.some((s) => s.includes('Permission denied'))).toBe(true);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('denies gated calls outright in plan mode without prompting', async () => {
    let calls = 0;
    const fedBack: string[] = [];
    const messages: any[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages2) => {
        fedBack.push(JSON.stringify(messages2));
        calls += 1;
        if (calls === 1) {
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c1',
                name: 'run_command',
                arguments: JSON.stringify({ command: 'echo nope' }),
              },
            ],
          });
        }
        return scriptedResult({ content: 'Plan only — nothing ran.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    ws.on('message', (d) => {
      try {
        messages.push(JSON.parse(d.toString()));
      } catch {
        // raw frames — ignore
      }
    });

    try {
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'agent_input', data: '/plan\r' }));
        setTimeout(
          () => ws.send(JSON.stringify({ type: 'agent_input', data: 'try write\r' })),
          200,
        );
      });

      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Plan only');
      expect(messages.some((m) => m.type === 'approval')).toBe(false);
      expect(fedBack.some((s) => s.includes('Permission denied'))).toBe(true);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('switches mode via set_mode WebSocket message', async () => {
    let calls = 0;
    const fedBack: string[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        fedBack.push(JSON.stringify(messages));
        calls += 1;
        if (calls === 1) {
          // A write attempt while still in plan mode — denied outright.
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c1',
                name: 'write_file',
                arguments: JSON.stringify({ path: 'plan-test.txt', content: 'nope' }),
              },
            ],
          });
        }
        return scriptedResult({ content: 'Done in act mode.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      // First switch to plan mode
      ws.on('open', () => {
        ws.send(JSON.stringify({ type: 'set_mode', mode: 'plan' }));
      });

      // NOTE: predicate must include the mode — the server broadcasts an
      // initial `status` (mode 'act') on connect, so filtering on type alone
      // is racy.
      const planStatus = await waitForMessage<{ mode: string }>(
        ws,
        (m) => m.type === 'status' && m.mode === 'plan',
      );
      expect(planStatus.mode).toBe('plan');

      // Now send a prompt — the write tool call should be denied in plan mode
      ws.send(JSON.stringify({ type: 'agent_input', data: 'write a file\r' }));

      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toContain('Done in act mode.');
      // The plan-mode denial was fed back to the model as a tool result.
      expect(fedBack.some((s) => s.includes('Permission denied'))).toBe(true);

      // Switch back to act mode
      ws.send(JSON.stringify({ type: 'set_mode', mode: 'act' }));
      const actStatus = await waitForMessage<{ mode: string }>(
        ws,
        (m) => m.type === 'status' && m.mode === 'act',
      );
      expect(actStatus.mode).toBe('act');
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('tolerates an unreachable MCP server (soft failure, turn still runs)', async () => {
    process.env.MUGIL_IDE_MCP_SERVERS = JSON.stringify([
      { name: 'bad', command: 'no-such-mcp-binary-xyz', args: [] },
    ]);
    try {
      let calls = 0;
      const client: ProviderClient = {
        mock: false,
        complete: async () => {
          calls += 1;
          return scriptedResult({ content: 'Turn completed despite MCP failure.' });
        },
      };
      const engine = scriptedEngine(client);
      const server = await startIdeServer({ engine, port: 0 });
      const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
      const agentText: string[] = [];
      ws.on('message', (d) => {
        try {
          const m = JSON.parse(d.toString());
          if (m.type === 'agent_data') agentText.push(m.data);
        } catch {
          // ignore
        }
      });

      try {
        ws.on('open', () => ws.send(JSON.stringify({ type: 'agent_input', data: 'hi\r' })));
        const turn = await waitForMessage<{ turn: { response: string } }>(
          ws,
          (m) => m.type === 'turn_complete',
        );
        expect(turn.turn.response).toContain('Turn completed');
        expect(calls).toBeGreaterThan(0);
        // The soft-failure warning was surfaced in the terminal.
        expect(agentText.join('')).toContain('MCP server "bad" unavailable');
      } finally {
        ws.terminate();
        await server.close();
      }
    } finally {
      delete process.env.MUGIL_IDE_MCP_SERVERS;
    }
  });

  it('auto-saves the conversation and resumes it on the next connection', async () => {
    let calls = 0;
    const fedBack: string[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        fedBack.push(JSON.stringify(messages));
        calls += 1;
        return scriptedResult({
          model: 'openai/gpt-4o',
          content: calls === 1 ? 'first answer' : 'second answer',
          usage: { promptTokens: 1000, completionTokens: 500, totalTokens: 1500 },
        });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const url = `ws://localhost:${server.port}/ws`;

    // Connection 1: one completed turn → auto-save.
    const ws1 = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      ws1.on('open', () => resolve());
      ws1.on('error', reject);
    });
    ws1.send(JSON.stringify({ type: 'agent_input', data: 'hello\r' }));
    await waitForMessage(ws1, (m) => m.type === 'turn_complete');
    ws1.terminate();

    const file = sessionFilePath();
    expect(existsSync(file)).toBe(true);
    // The auto-saved session is scoped to this workspace, not a global file.
    expect(file).toMatch(/last-session-[0-9a-f]{16}\.json$/);
    expect(file).not.toContain('last-session.json');
    const saved = JSON.parse(readFileSync(file, 'utf8')) as {
      entries: Array<{ prompt: string }>;
      stats: { requests: number; estimatedCost?: number };
    };
    expect(saved.entries.some((e) => e.prompt === 'hello')).toBe(true);
    // Session metrics are persisted with the conversation (the one completed turn).
    expect(saved.stats.requests).toBe(1);
    // gpt-4o pricing is $2.50 / $10.00 per 1M: 1000 in ($0.0025) + 500 out ($0.005) = $0.0075
    expect(saved.stats.estimatedCost).toBeCloseTo(0.0075, 4);

    // Connection 2: auto-resume restores that turn into the new session's history.
    const ws2 = new WebSocket(url);
    await new Promise<void>((resolve, reject) => {
      ws2.on('open', () => resolve());
      ws2.on('error', reject);
    });
    ws2.send(JSON.stringify({ type: 'agent_input', data: 'again\r' }));
    const turn2 = await waitForMessage<{ turn: { response: string } }>(
      ws2,
      (m) => m.type === 'turn_complete',
    );
    expect(turn2.turn.response).toContain('second answer');
    // The second prompt saw the restored history.
    expect(fedBack[1]).toContain('first answer');
    // The restored stats carried into connection 2 and accumulated: the file
    // now shows 2 requests (1 restored + the new turn), not just 1.
    const saved2 = JSON.parse(readFileSync(file, 'utf8')) as {
      stats: { requests: number; estimatedCost?: number };
    };
    expect(saved2.stats.requests).toBe(2);
    expect(saved2.stats.estimatedCost).toBeCloseTo(0.015, 4);
    ws2.terminate();

    await server.close();
  });

  it('compacts the conversation with /compact and continues from the summary', async () => {
    let calls = 0;
    const fedBack: string[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        fedBack.push(JSON.stringify(messages));
        calls += 1;
        if (calls === 1) return scriptedResult({ content: 'first turn done' });
        if (calls === 2) return scriptedResult({ content: 'COMPACT-SUMMARY' });
        return scriptedResult({ content: 'after compact' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      ws.on('open', () => ws.send(JSON.stringify({ type: 'agent_input', data: 'turn one\r' })));
      await waitForMessage(ws, (m) => m.type === 'turn_complete' && m.turn?.prompt === 'turn one');

      ws.send(JSON.stringify({ type: 'agent_input', data: '/compact\r' }));
      // Give the compaction model call a beat before sending the next prompt.
      await new Promise((r) => setTimeout(r, 250));
      ws.send(JSON.stringify({ type: 'agent_input', data: 'continue\r' }));

      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete' && m.turn?.prompt === 'continue',
      );
      expect(turn.turn.response).toContain('after compact');
      // The post-compact prompt carried the summary as its history.
      expect(fedBack[2]).toContain('COMPACT-SUMMARY');
      expect(fedBack[2]).toContain('[Conversation compacted');
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('serves /api/diffs quickly and skips pathological large diffs', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const root = process.cwd();

    // A normal edit → a real patch. A large, totally-rewritten file → the
    // O(N·M) diff would block the event loop for seconds; it must be skipped.
    pushEdit(root, {
      path: join(root, 'diff-smoke-small.txt'),
      before: { content: 'hello\nworld\n', existed: true },
      after: { content: 'hello\nmugil\n', existed: true },
    });
    // Medium edit: in-cap but worst-case (900 dissimilar lines ≈ 300-400ms of
    // diff work) — exercises the worker-thread path.
    const mediumBefore = Array.from({ length: 900 }, (_, i) => `alpha line ${i}`).join('\n');
    const mediumAfter = Array.from({ length: 900 }, (_, i) => `beta line ${i}`).join('\n');
    pushEdit(root, {
      path: join(root, 'diff-smoke-medium.txt'),
      before: { content: mediumBefore, existed: true },
      after: { content: mediumAfter, existed: true },
    });
    const bigBefore = Array.from({ length: 3000 }, (_, i) => `alpha line ${i}`).join('\n');
    const bigAfter = Array.from({ length: 3000 }, (_, i) => `beta line ${i}`).join('\n');
    pushEdit(root, {
      path: join(root, 'diff-smoke-big.txt'),
      before: { content: bigBefore, existed: true },
      after: { content: bigAfter, existed: true },
    });
    // Binary edit → flagged, never rendered as base64 text.
    pushEdit(root, {
      path: join(root, 'diff-smoke-binary.png'),
      before: { content: '', existed: false },
      after: {
        content: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString(
          'base64',
        ),
        existed: true,
        isBinary: true,
      },
    });

    try {
      // Async diffing: the medium diff is computed on a worker thread, so a
      // cheap request fired while it's in flight must win the race. (If the
      // diff ran synchronously on the event loop, /api/status could only be
      // served after the ~400ms patch finished.)
      const t0 = Date.now();
      const statusP = fetch(`${server.url}/api/status`).then(() => ({
        kind: 'status',
        t: Date.now() - t0,
      }));
      const diffsP = fetch(`${server.url}/api/diffs`).then(() => ({
        kind: 'diffs',
        t: Date.now() - t0,
      }));
      const results = await Promise.all([statusP, diffsP]);
      const first = [...results].sort((a, b) => a.t - b.t)[0];
      expect(first.kind).toBe('status');

      const res = results[1].kind === 'diffs' ? results[1].t : 0;
      expect(res).toBeLessThan(2000);

      const data = (await (await fetch(`${server.url}/api/diffs`)).json()) as {
        diffs: Array<{
          rel: string;
          patch: string;
          skipped?: boolean;
          binary?: boolean;
          before: string;
        }>;
      };
      const small = data.diffs.find((d) => d.rel.includes('diff-smoke-small'));
      const medium = data.diffs.find((d) => d.rel.includes('diff-smoke-medium'));
      const big = data.diffs.find((d) => d.rel.includes('diff-smoke-big'));
      const binary = data.diffs.find((d) => d.rel.includes('diff-smoke-binary'));
      expect(small?.patch).toContain('mugil');
      expect(small?.skipped).toBe(false);
      // The medium diff went through the worker and produced a real patch.
      expect(medium?.skipped).toBe(false);
      expect(medium?.patch).toContain('beta line');
      expect(big?.skipped).toBe(true);
      expect(big?.patch).toBe('');
      // Binary edits are flagged so the viewer never prints base64 as text.
      expect(binary?.binary).toBe(true);
      expect(binary?.patch).toBe('');
      // Payload stays bounded for oversized edits (preview only).
      expect(big?.before.length).toBeLessThan(bigBefore.length);
    } finally {
      await server.close();
    }
  });

  it('updates model via WebSocket set_model and slash command', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0, model: 'initial/model' });

    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const messages: any[] = [];

    await new Promise<void>((resolve, reject) => {
      ws.on('open', () => {
        // Send set_model message
        ws.send(
          JSON.stringify({
            type: 'set_model',
            model: 'anthropic/claude-3.7-sonnet',
            provider: 'anthropic',
          }),
        );
      });
      ws.on('message', (data) => {
        try {
          const parsed = JSON.parse(data.toString());
          messages.push(parsed);
          if (parsed.type === 'status' && parsed.activeModel === 'anthropic/claude-3.7-sonnet') {
            ws.close();
            resolve();
          }
        } catch {
          // ignore raw string
        }
      });
      ws.on('error', reject);
    });

    // Verify GET /api/status reflects the model set via WS
    const statusRes = await fetch(`${server.url}/api/status`);
    const statusJson = (await statusRes.json()) as { activeModel: string; provider: string };
    expect(statusJson.activeModel).toBe('anthropic/claude-3.7-sonnet');
    expect(statusJson.provider).toBe('anthropic');

    ws.terminate();
    await server.close();
    await engine.backend.close();
  });

  it('writes file to disk in act mode after user approval', async () => {
    const testFile = 'act-write-test-output.txt';
    const testContent = 'hello from act mode write test';
    // Clean up any leftover file from a prior run.
    try {
      rmSync(testFile, { force: true });
    } catch {
      /* ignore */
    }

    let calls = 0;
    const fedBack: string[] = [];
    const client: ProviderClient = {
      mock: false,
      complete: async (messages) => {
        fedBack.push(JSON.stringify(messages));
        calls += 1;
        if (calls === 1) {
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'w1',
                name: 'write_file',
                arguments: JSON.stringify({ path: testFile, content: testContent }),
              },
            ],
          });
        }
        return scriptedResult({ content: 'File written successfully.' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      ws.on('open', () =>
        ws.send(JSON.stringify({ type: 'agent_input', data: 'create the file\r' })),
      );

      // The write_file tool should trigger an approval modal.
      const approval = await waitForMessage<{ id: number; tool: string; args: string }>(
        ws,
        (m) => m.type === 'approval',
      );
      expect(approval.tool).toBe('write_file');
      expect(approval.args).toContain(testFile);

      // User approves.
      ws.send(JSON.stringify({ type: 'approval_answer', id: approval.id, granted: true }));

      const turn = await waitForMessage<{
        turn: { response: string; toolsCalled: Array<{ name: string }> };
      }>(ws, (m) => m.type === 'turn_complete');
      expect(turn.turn.response).toContain('File written successfully.');

      // The write_file tool was actually called.
      expect(turn.turn.toolsCalled.map((t) => t.name)).toContain('write_file');

      // The file must exist on disk with the expected content.
      expect(existsSync(testFile)).toBe(true);
      expect(readFileSync(testFile, 'utf-8')).toBe(testContent);

      // The agent instruction should be in the system prompt.
      expect(fedBack[0]).toContain('autonomous coding agent');
    } finally {
      ws.terminate();
      await server.close();
      // Clean up.
      try {
        rmSync(testFile, { force: true });
      } catch {
        /* ignore */
      }
    }
  });

  /** Concatenated `agent_data` payloads seen on a socket, in arrival order. */
  const agentOutput = (chunks: string[]): string => chunks.join('');

  const occurrences = (haystack: string, needle: string): number =>
    haystack.split(needle).length - 1;

  it('streams assistant text to the browser before the turn completes', async () => {
    // The completion parks mid-flight so "the delta arrived while the turn was
    // still running" is a fact the test can observe, not a race it hopes wins.
    let release: () => void = () => {};
    const midFlight = new Promise<void>((resolve) => {
      release = resolve;
    });
    const streaming = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, _options: unknown, handlers: any) => {
        handlers?.onDelta?.('Hello ', true);
        await midFlight;
        handlers?.onDelta?.('world', true);
        return scriptedResult({
          provider: 'openai',
          model: 'm',
          content: 'Hello world',
          finishReason: 'stop',
        });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(streaming), port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const chunks: string[] = [];

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data') chunks.push(msg.data as string);
      });

      ws.send(JSON.stringify({ type: 'agent_input', data: 'hello there\r' }));

      const deadline = Date.now() + 10000;
      while (!agentOutput(chunks).includes('Hello ') && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      // The first token is already on the wire; the second is still inside the
      // provider. Only token-by-token delivery can look like this.
      const midTurn = agentOutput(chunks);
      expect(midTurn).toContain('Hello ');
      expect(midTurn).not.toContain('world');

      release();
      const turn = await waitForMessage<{ turn: { response: string } }>(
        ws,
        (m) => m.type === 'turn_complete',
      );
      expect(turn.turn.response).toBe('Hello world');

      // The streamed text is the answer, so the formatted response must not be
      // printed a second time underneath it.
      const out = agentOutput(chunks);
      expect(occurrences(out, 'Hello world')).toBe(1);
    } finally {
      release();
      ws.terminate();
      await server.close();
    }
  });

  it('coalesces status frames instead of sending one per streamed token', async () => {
    // 60 fragments land in one burst (no awaits between them), which is the
    // worst case streaming creates. Status must be rate-limited, not per-token.
    const TOKENS = 60;
    const client = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, _options: unknown, handlers: any) => {
        for (let i = 0; i < TOKENS; i += 1) handlers?.onDelta?.(`t${i} `, true);
        return scriptedResult({ content: 'done' });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const counts = { data: 0, status: 0 };

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data') counts.data += 1;
        if (msg.type === 'status') counts.status += 1;
      });
      ws.send(JSON.stringify({ type: 'agent_input', data: 'stream a lot\r' }));
      await waitForMessage(ws, (m) => m.type === 'turn_complete');
      // The trailing status (the one turn_complete sends eagerly) must arrive.
      const deadline = Date.now() + 2000;
      while (counts.status === 0 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }

      // Every token still reaches the browser...
      expect(counts.data).toBeGreaterThanOrEqual(TOKENS);
      // ...but status is bounded: the burst plus the turn_complete frame, not
      // one per token. 60 tokens produce 2 frames — the leading edge and the one
      // turn_complete sends eagerly — so 4 still leaves room for the trailing
      // frame firing just after this test reads the count, while failing by an
      // order of magnitude if the limiter is dropped.
      expect(counts.status).toBeLessThanOrEqual(4);
      expect(counts.status).toBeGreaterThan(0);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('coalesces agent_data per opted-in client without changing legacy clients', async () => {
    const TOKENS = 30;
    const expected = Array.from({ length: TOKENS }, (_, i) => `tok${i} `).join('');
    const client = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, _options: unknown, handlers: any) => {
        for (let i = 0; i < TOKENS; i += 1) handlers?.onDelta?.(`tok${i} `, true);
        return scriptedResult({ content: expected });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    const legacy = new WebSocket(`ws://localhost:${server.port}/ws`);
    const optIn = new WebSocket(`ws://localhost:${server.port}/ws`);
    const legacyChunks: string[] = [];
    const optChunks: string[] = [];

    try {
      await Promise.all([
        new Promise<void>((resolve) => legacy.on('open', () => resolve())),
        new Promise<void>((resolve) => optIn.on('open', () => resolve())),
      ]);
      legacy.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data' && typeof msg.data === 'string') legacyChunks.push(msg.data);
      });
      optIn.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data' && typeof msg.data === 'string') optChunks.push(msg.data);
      });

      // Deterministic opt-in sync: set_turbo_mode is processed after
      // stream_coalesce on the same socket and emits a control frame.
      const ready = waitForMessage(
        optIn,
        (m) => m.type === 'agent_data' && String(m.data).includes('Turbo Mode'),
      );
      optIn.send(JSON.stringify({ type: 'stream_coalesce', enabled: true }));
      optIn.send(JSON.stringify({ type: 'set_turbo_mode', enabled: false }));
      await ready;

      const legacyDone = waitForMessage(legacy, (m) => m.type === 'turn_complete');
      const optDone = waitForMessage(optIn, (m) => m.type === 'turn_complete');
      legacy.send(JSON.stringify({ type: 'agent_input', data: 'stream a burst\r' }));
      await Promise.all([legacyDone, optDone]);

      expect(legacyChunks.join('')).toContain(expected);
      expect(optChunks.join('')).toContain(expected);
      const tokenFrames = (chunks: string[]): number =>
        chunks.filter((chunk) => /tok\d+ /.test(chunk)).length;
      // Legacy clients keep one agent_data frame per write...
      expect(tokenFrames(legacyChunks)).toBe(TOKENS);
      // ...while the opted-in client receives fewer coalesced frames.
      expect(tokenFrames(optChunks)).toBeGreaterThan(0);
      expect(tokenFrames(optChunks)).toBeLessThan(TOKENS);
    } finally {
      legacy.terminate();
      optIn.terminate();
      await server.close();
    }
  });

  it('flushes an opted-in buffer before a control chunk and keeps stream order', async () => {
    const content = 'alpha \n⚡MARKER\nbeta ';
    const client = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, _options: unknown, handlers: any) => {
        handlers?.onDelta?.('alpha ', true);
        handlers?.onDelta?.('\n⚡MARKER\n', true);
        handlers?.onDelta?.('beta ', true);
        return scriptedResult({ content });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const chunks: string[] = [];

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data' && typeof msg.data === 'string') chunks.push(msg.data);
      });
      const ready = waitForMessage(
        ws,
        (m) => m.type === 'agent_data' && String(m.data).includes('Turbo Mode'),
      );
      ws.send(JSON.stringify({ type: 'stream_coalesce', enabled: true }));
      ws.send(JSON.stringify({ type: 'set_turbo_mode', enabled: false }));
      await ready;

      const done = waitForMessage(ws, (m) => m.type === 'turn_complete');
      ws.send(JSON.stringify({ type: 'agent_input', data: 'control flush test\r' }));
      await done;

      const alphaAt = chunks.findIndex((chunk) => chunk.includes('alpha '));
      const markerAt = chunks.findIndex((chunk) => chunk.includes('⚡MARKER'));
      const betaAt = chunks.findIndex((chunk) => chunk.includes('beta '));
      expect(alphaAt).toBeGreaterThanOrEqual(0);
      expect(markerAt).toBeGreaterThan(alphaAt);
      expect(betaAt).toBeGreaterThan(markerAt);
      // The buffered text was flushed as its own frame before the control frame.
      expect(chunks[alphaAt]).not.toContain('⚡MARKER');
      expect(chunks[markerAt]).not.toContain('alpha ');
      expect(chunks[markerAt]).not.toContain('beta ');
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('sends a trailing status frame when the burst ends inside the interval', async () => {
    // The trailing edge of the limiter. The synchronous burst above is all one
    // tick, so its pending trailing frame is cancelled by turn_complete before
    // it ever fires — only the leading edge is exercised there. Here the second
    // fragment lands mid-interval (arming the timer) and the stream then stays
    // open past it, so the trailing frame must arrive on its own, with no
    // lifecycle event behind it.
    const client = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, _options: unknown, handlers: any) => {
        handlers?.onDelta?.('first ', true);
        await new Promise((resolve) => setTimeout(resolve, 10));
        handlers?.onDelta?.('second', true);
        // Outlast the 100ms interval so the armed timer has room to fire before
        // the turn completes (which would otherwise cancel it).
        await new Promise((resolve) => setTimeout(resolve, 200));
        return scriptedResult({ content: 'done' });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const events: string[] = [];

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data' || msg.type === 'status' || msg.type === 'turn_complete') {
          events.push(`${msg.type}:${JSON.stringify(msg.data ?? '').slice(0, 20)}`);
        }
      });
      ws.send(JSON.stringify({ type: 'agent_input', data: 'two slow tokens\r' }));
      await waitForMessage(ws, (m) => m.type === 'turn_complete');

      // Both fragments reached the browser.
      expect(events.filter((e) => e.startsWith('agent_data:"first ')).length).toBe(1);
      expect(events.filter((e) => e.startsWith('agent_data:"second')).length).toBe(1);

      // The load-bearing assertion: the frame IMMEDIATELY after the second
      // fragment is a status. A coalescing trailing timer fires on its own
      // schedule, so nothing has to write first. Every other status in this turn
      // rides either a write (leading edge) or a lifecycle event, all of which
      // put an `agent_data` frame or `turn_complete` in front of them — with
      // the timer removed, the summary writes that follow the stream land
      // there instead and this fails.
      const secondDeltaAt = events.findIndex((e) => e.startsWith('agent_data:"second'));
      expect(events[secondDeltaAt + 1]).toMatch(/^status:/);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('stops a streaming turn when the UI sends cancel_turn', async () => {
    // Same parked-stream shape as the Ctrl-C test, but driven by the Stop
    // button's frame rather than a terminal keystroke.
    let aborted = false;
    let calls = 0;
    const client = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, options: any, handlers: any) => {
        calls += 1;
        if (calls > 1) {
          handlers?.onDelta?.('after cancel', true);
          return scriptedResult({ content: 'after cancel' });
        }
        handlers?.onDelta?.('streaming…', true);
        await new Promise<void>((_resolve, reject) => {
          options.signal.addEventListener('abort', () => {
            aborted = true;
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
          });
        });
        return scriptedResult({ content: 'never' });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const chunks: string[] = [];
    const busyFrames: boolean[] = [];
    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data') chunks.push(msg.data as string);
        if (msg.type === 'status' && typeof msg.busy === 'boolean') busyFrames.push(msg.busy);
      });
      ws.send(JSON.stringify({ type: 'agent_input', data: 'stream forever\r' }));
      const deadline = Date.now() + 10000;
      while (!agentOutput(chunks).includes('streaming') && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(agentOutput(chunks)).toContain('streaming');
      // Wait for the coalesced status frame that reports the turn as busy, so
      // the assertion below is about the server's state, not frame timing.
      const busyDeadline = Date.now() + 10000;
      while (!busyFrames.includes(true) && Date.now() < busyDeadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      ws.send(JSON.stringify({ type: 'cancel_turn' }));
      const cancelled = Date.now() + 10000;
      while (!aborted && Date.now() < cancelled) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(aborted).toBe(true);
      // The UI is told the turn ended, so the Stop button hides itself.
      const settled = Date.now() + 10000;
      while (busyFrames[busyFrames.length - 1] !== false && Date.now() < settled) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      // The connect-time frame is idle; the stream itself must have reported
      // busy at least once, and the last frame after cancelling must be idle.
      expect(busyFrames).toContain(true);
      expect(busyFrames[busyFrames.length - 1]).toBe(false);

      // The session must still accept work after a cancel — a wedged repl is
      // worse than a turn that ran to completion. The cancel request clears
      // isBusy immediately but isProcessing only when the turn unwinds, so
      // resend past a "Still processing" refusal instead of racing it.
      let next: { turn: { response: string } } | undefined;
      const retryDeadline = Date.now() + 10000;
      while (!next && Date.now() < retryDeadline) {
        const pending = waitForMessage<{ turn: { response: string } }>(
          ws,
          (m) => m.type === 'turn_complete',
          1000,
        ).catch(() => undefined);
        ws.send(JSON.stringify({ type: 'agent_input', data: 'try again\r' }));
        next = await pending;
      }
      expect(next?.turn.response).toBe('after cancel');
    } finally {
      ws.terminate();
      await server.close();
    }
  });
  it('marks partial streamed text as incomplete when the turn is cancelled', async () => {
    // Ctrl-C mid-stream. The fake client streams a fragment, then parks until
    // the turn's AbortSignal fires — the same shape as a real SSE body being
    // cut off mid-answer.
    const client = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, options: any, handlers: any) => {
        handlers?.onDelta?.('Here is half an ans', true);
        await new Promise<void>((_resolve, reject) => {
          options.signal.addEventListener('abort', () =>
            reject(Object.assign(new Error('aborted'), { name: 'AbortError' })),
          );
        });
        return scriptedResult({ content: 'never' });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const chunks: string[] = [];

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data') chunks.push(msg.data as string);
      });
      ws.send(JSON.stringify({ type: 'agent_input', data: 'long answer please\r' }));

      const deadline = Date.now() + 10000;
      while (!agentOutput(chunks).includes('half an ans') && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      expect(agentOutput(chunks)).toContain('Here is half an ans');

      ws.send(JSON.stringify({ type: 'agent_input', data: '\x03' }));

      const cancelled = Date.now() + 10000;
      while (!agentOutput(chunks).includes('Turn cancelled') && Date.now() < cancelled) {
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
      const out = agentOutput(chunks);
      expect(out).toContain('Turn cancelled');
      // The partial answer must be labelled as incomplete rather than left
      // looking like a finished one.
      expect(out).toContain('incomplete answer');
      expect(out).toContain('NOT saved');
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('discards provisional streamed text when the model then requests tools', async () => {
    let calls = 0;
    const client = {
      mock: false,
      complete: async () => scriptedResult({ content: 'unused' }),
      stream: async (_messages: unknown, _options: unknown, handlers: any) => {
        calls += 1;
        if (calls === 1) {
          // Narration, then a tool call: the narration was never the answer.
          handlers?.onDelta?.('Let me look that up.', true);
          return scriptedResult({
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'q1',
                name: 'question',
                arguments: JSON.stringify({
                  header: 'Runner',
                  question: 'Which runner?',
                  options: ['jest', 'vitest'],
                }),
              },
            ],
          });
        }
        handlers?.onDelta?.('The answer.', true);
        return scriptedResult({ content: 'The answer.' });
      },
    } as unknown as ProviderClient;
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const chunks: string[] = [];

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.on('message', (raw) => {
        const msg = JSON.parse(String(raw));
        if (msg.type === 'agent_data') chunks.push(msg.data as string);
      });
      ws.send(JSON.stringify({ type: 'agent_input', data: 'answer this\r' }));

      const question = await waitForMessage<{ id: number }>(ws, (m) => m.type === 'question');
      ws.send(JSON.stringify({ type: 'question_answer', id: question.id, answer: 'jest' }));

      const turn = await waitForMessage<{
        turn: { response: string; toolsCalled: Array<{ name: string }> };
      }>(ws, (m) => m.type === 'turn_complete');
      expect(turn.turn.response).toBe('The answer.');
      expect(turn.turn.toolsCalled.map((t) => t.name)).toContain('question');

      const out = agentOutput(chunks);
      // The provisional narration is labelled as discarded, and the answer that
      // actually ended the turn is printed exactly once.
      expect(out).toContain('Partial reasoning discarded');
      expect(occurrences(out, 'Let me look that up.')).toBe(1);
      expect(occurrences(out, 'The answer.')).toBe(1);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('handles GET and POST /api/config with unlimited defaults, overrides, and reset', async () => {
    const client: ProviderClient = {
      mock: false,
      complete: async () => scriptedResult({ content: 'done' }),
    };
    const server = await startIdeServer({ engine: scriptedEngine(client), port: 0 });
    try {
      const getRes = await fetch(`http://localhost:${server.port}/api/config`);
      expect(getRes.status).toBe(200);
      const getJson = (await getRes.json()) as any;
      expect(getJson.unlimited).toBe(true);
      expect(getJson.autoCompact).toBe(true);
      expect(getJson.historyBudget).toBeNull();
      expect(getJson.maxOutputTokens).toBeNull();
      expect(getJson.maxToolIterations).toBeNull();
      expect(typeof getJson.webfetchEnabled).toBe('boolean');
      expect(typeof getJson.turboMode).toBe('boolean');

      const postRes = await fetch(`http://localhost:${server.port}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          historyBudget: 24000,
          maxOutputTokens: 12000,
          maxToolIterations: 30,
          webfetchEnabled: false,
          turboMode: true,
        }),
      });
      expect(postRes.status).toBe(200);
      const postJson = (await postRes.json()) as any;
      expect(postJson.ok).toBe(true);
      expect(postJson.unlimited).toBe(false);
      expect(postJson.historyBudget).toBe(24000);
      expect(postJson.maxOutputTokens).toBe(12000);
      expect(postJson.maxToolIterations).toBe(30);
      expect(postJson.webfetchEnabled).toBe(false);
      expect(postJson.turboMode).toBe(true);
      expect(process.env.MUGIL_IDE_MAX_OUTPUT_TOKENS).toBe('12000');
      expect(process.env.MUGIL_IDE_MAX_TOOL_ITERATIONS).toBe('30');
      expect(process.env.MUGIL_IDE_ENABLE_WEBFETCH).toBe('0');
      expect(process.env.MUGIL_IDE_TURBO_MODE).toBe('1');

      const resetRes = await fetch(`http://localhost:${server.port}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unlimited: true }),
      });
      expect(resetRes.status).toBe(200);
      const resetJson = (await resetRes.json()) as any;
      expect(resetJson.unlimited).toBe(true);
      expect(resetJson.historyBudget).toBeNull();
      expect(resetJson.maxOutputTokens).toBeNull();
      expect(resetJson.maxToolIterations).toBeNull();
    } finally {
      process.env.MUGIL_IDE_ENABLE_WEBFETCH = '1';
      await server.close();
    }
  });

  it('rejects unauthenticated requests to / and /api/* when no token is supplied', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, model: 'test-model' });
    try {
      const resRoot = await originalFetch(`${server.url}/`);
      expect(resRoot.status).toBe(401);

      const resApi = await originalFetch(`${server.url}/api/status`);
      expect(resApi.status).toBe(401);

      const wsUnauth = new RawWebSocket(`ws://localhost:${server.port}/ws`);
      await new Promise<void>((resolve) => {
        wsUnauth.on('error', () => resolve());
        wsUnauth.on('unexpected-response', (_req, res) => {
          expect(res.statusCode).toBe(401);
          resolve();
        });
      });
    } finally {
      await server.close();
    }
  });

  it('rejects exfiltration attempts via POST /api/keys baseUrl', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, model: 'test-model' });
    try {
      const res = await fetch(`${server.url}/api/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ baseVar: 'OPENAI_BASE_URL', baseUrl: 'http://attacker.com/v1' }),
      });
      expect(res.status).toBe(400);
      const json = (await res.json()) as any;
      expect(json.error).toContain('Disallowed Base URL');
    } finally {
      await server.close();
    }
  });

  it('allows the Vercel AI Gateway host for VERCEL_BASE_URL', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, model: 'test-model' });
    try {
      const res = await fetch(`${server.url}/api/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseVar: 'VERCEL_BASE_URL',
          baseUrl: 'https://ai-gateway.vercel.sh/v1',
        }),
      });
      // The gateway lives on vercel.sh, not vercel.com — rejecting it made the
      // provider unusable from the Accounts & Keys modal.
      expect(res.status).toBe(200);
    } finally {
      await server.close();
    }
  });

  it('serves GET and DELETE /api/keys to manage and delete unused keys', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, model: 'test-model' });
    try {
      // 1. Configure OpenRouter (active) and Together (unused)
      await fetch(`${server.url}/api/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: 'openrouter',
          keyVar: 'OPENROUTER_API_KEY',
          value: 'sk-or-v1-test1234',
        }),
      });
      await fetch(`${server.url}/api/keys`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          keyVar: 'TOGETHER_API_KEY',
          value: 'together-test-key-9999',
          baseVar: 'TOGETHER_BASE_URL',
          baseUrl: 'https://api.together.xyz/v1',
        }),
      });

      // 2. Query GET /api/keys
      const getRes = await fetch(`${server.url}/api/keys`);
      expect(getRes.status).toBe(200);
      const getData = (await getRes.json()) as any;
      expect(getData.activeProvider).toBe('openrouter');
      expect(getData.unusedCount).toBeGreaterThanOrEqual(1);

      const orP = getData.providers.find((p: any) => p.id === 'openrouter');
      expect(orP.isActive).toBe(true);
      expect(orP.isUnused).toBe(false);

      const togP = getData.providers.find((p: any) => p.id === 'together');
      expect(togP.isActive).toBe(false);
      expect(togP.isUnused).toBe(true);

      // 3. Delete unused keys
      const delUnusedRes = await fetch(`${server.url}/api/keys`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ unusedOnly: true }),
      });
      expect(delUnusedRes.status).toBe(200);
      const delUnusedData = (await delUnusedRes.json()) as any;
      expect(delUnusedData.ok).toBe(true);
      expect(delUnusedData.removed).toContain('TOGETHER_API_KEY');

      // Verify together is no longer configured
      const afterDelRes = await fetch(`${server.url}/api/keys`);
      const afterDelData = (await afterDelRes.json()) as any;
      const togAfter = afterDelData.providers.find((p: any) => p.id === 'together');
      expect(togAfter.isConfigured).toBe(false);
      expect(afterDelData.unusedCount).toBe(0);

      // 4. Delete specific provider
      const delSingleRes = await fetch(`${server.url}/api/keys`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider: 'openrouter' }),
      });
      expect(delSingleRes.status).toBe(200);
      const delSingleData = (await delSingleRes.json()) as any;
      expect(delSingleData.removed).toContain('OPENROUTER_API_KEY');
    } finally {
      await server.close();
    }
  });
  it('rejects selection of system directories via POST /api/workspace', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, model: 'test-model' });
    try {
      const sysPath = process.platform === 'win32' ? 'C:\\Windows' : '/etc';
      const res = await fetch(`${server.url}/api/workspace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: sysPath }),
      });
      expect(res.status).toBe(403);
      const json = (await res.json()) as any;
      expect(json.error).toContain('cannot select system directory');
    } finally {
      await server.close();
    }
  });

  it('supports switching and creating workspaces via /api/workspace/switch and /api/workspace/create', async () => {
    const origCwd = process.cwd();
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-ws-api-test-'));
    const newWs = path.join(tmpBase, 'new-project');

    try {
      // 1. Create workspace
      const createRes = await fetch(`${server.url}/api/workspace/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: newWs }),
      });
      expect(createRes.status).toBe(200);
      const createJson = (await createRes.json()) as any;
      expect(createJson.ok).toBe(true);
      expect(createJson.created).toBe(true);
      expect(fs.existsSync(newWs)).toBe(true);

      // 2. Switch workspace
      const switchRes = await fetch(`${server.url}/api/workspace/switch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: tmpBase }),
      });
      expect(switchRes.status).toBe(200);
      const switchJson = (await switchRes.json()) as any;
      expect(switchJson.ok).toBe(true);
    } finally {
      process.chdir(origCwd);
      if (fs.existsSync(tmpBase)) fs.rmSync(tmpBase, { recursive: true, force: true });
      await server.close();
    }
  });

  it('broadcasts workspace_changed over WebSocket and switches REPL workspace when switching workspace', async () => {
    const origCwd = process.cwd();
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-ws-ws-test-'));
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('ws open timeout')), 3000);
        ws.on('open', () => {
          clearTimeout(timer);
          resolve();
        });
        ws.on('error', reject);
      });

      const messagePromise = new Promise<{ type: string; root: string }>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('workspace_changed timeout')), 4000);
        ws.on('message', (data) => {
          try {
            const msg = JSON.parse(data.toString());
            if (msg.type === 'workspace_changed') {
              clearTimeout(timer);
              resolve(msg);
            }
          } catch {
            // ignore non-json
          }
        });
      });

      const switchRes = await fetch(`${server.url}/api/workspace`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: tmpBase }),
      });
      expect(switchRes.status).toBe(200);

      const wsMsg = await messagePromise;
      expect(wsMsg.type).toBe('workspace_changed');
      expect(path.resolve(wsMsg.root)).toBe(path.resolve(tmpBase));
    } finally {
      ws.close();
      process.chdir(origCwd);
      if (fs.existsSync(tmpBase)) fs.rmSync(tmpBase, { recursive: true, force: true });
      await server.close();
    }
  });

  it('keeps autosaved history in the workspace that produced it', async () => {
    const origCwd = process.cwd();
    const tmpBase = mkdtempSync(join(tmpdir(), 'mugil-ws-session-test-'));
    const workspaceA = join(tmpBase, 'alpha');
    const workspaceB = join(tmpBase, 'beta');
    mkdirSync(workspaceA, { recursive: true });
    mkdirSync(workspaceB, { recursive: true });
    const client: ProviderClient = {
      mock: false,
      complete: async () => scriptedResult({ content: 'answer from alpha' }),
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      const switchToA = await fetch(`${server.url}/api/workspace/switch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: workspaceA }),
      });
      expect(switchToA.status).toBe(200);

      ws.send(JSON.stringify({ type: 'agent_input', data: 'alpha-only prompt\r' }));
      await waitForMessage(ws, (m) => m.type === 'turn_complete');

      const switchToB = await fetch(`${server.url}/api/workspace/switch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: workspaceB }),
      });
      expect(switchToB.status).toBe(200);

      const fileA = sessionFilePath(process.env, workspaceA);
      const fileB = sessionFilePath(process.env, workspaceB);
      expect(existsSync(fileA)).toBe(true);
      const sessionA = JSON.parse(readFileSync(fileA, 'utf8')) as {
        version: number;
        workspace: string;
        entries: Array<{ prompt: string }>;
      };
      expect(sessionA.version).toBe(3);
      expect(path.resolve(sessionA.workspace)).toBe(path.resolve(workspaceA));
      expect(sessionA.entries.some((entry) => entry.prompt.includes('alpha-only prompt'))).toBe(
        true,
      );
      if (existsSync(fileB)) {
        const sessionB = JSON.parse(readFileSync(fileB, 'utf8')) as {
          entries: Array<{ prompt: string }>;
        };
        expect(sessionB.entries.some((entry) => entry.prompt.includes('alpha-only prompt'))).toBe(
          false,
        );
      }
    } finally {
      ws.terminate();
      process.chdir(origCwd);
      rmSync(tmpBase, { recursive: true, force: true });
      await server.close();
      await engine.backend.close();
    }
  });

  it('rejects a workspace switch while a turn is running', async () => {
    const origCwd = process.cwd();
    const tmpBase = mkdtempSync(join(tmpdir(), 'mugil-ws-busy-test-'));
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const client: ProviderClient = {
      mock: false,
      complete: async () => {
        await gate;
        return scriptedResult({ content: 'finished' });
      },
    };
    const engine = scriptedEngine(client);
    const server = await startIdeServer({ engine, port: 0, model: 'gpt-4o' });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);

    try {
      await new Promise<void>((resolve) => ws.on('open', () => resolve()));
      ws.send(JSON.stringify({ type: 'agent_input', data: 'hold this turn\r' }));
      await waitForMessage(ws, (m) => m.type === 'status' && m.busy === true);

      const blocked = await fetch(`${server.url}/api/workspace/switch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: tmpBase }),
      });
      expect(blocked.status).toBe(409);

      release();
      await waitForMessage(ws, (m) => m.type === 'turn_complete');

      const allowed = await fetch(`${server.url}/api/workspace/switch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: tmpBase }),
      });
      expect(allowed.status).toBe(200);
    } finally {
      release();
      ws.terminate();
      process.chdir(origCwd);
      rmSync(tmpBase, { recursive: true, force: true });
      await server.close();
      await engine.backend.close();
    }
  });

  it('handles GET and POST /api/debugger', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    try {
      const getRes = await fetch(`${server.url}/api/debugger`);
      expect(getRes.status).toBe(200);
      const getJson = (await getRes.json()) as any;
      expect(typeof getJson.enabled).toBe('boolean');

      const postRes = await fetch(`${server.url}/api/debugger`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      });
      expect(postRes.status).toBe(200);
      const postJson = (await postRes.json()) as any;
      expect(postJson.ok).toBe(true);
      expect(postJson.enabled).toBe(true);
    } finally {
      await server.close();
    }
  });

  it('applies and reverts diff hunks via POST /api/diff/hunk-apply', async () => {
    const origCwd = process.cwd();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-hunk-test-'));
    process.chdir(tmpDir);
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const testFile = path.join(tmpDir, 'hunk-test.txt');
    fs.writeFileSync(testFile, 'line 1\nline to change\nline 3\n', 'utf-8');

    try {
      const hunk = `@@ -1,3 +1,3 @@\n line 1\n-line to change\n+line changed\n line 3`;
      const applyRes = await fetch(`${server.url}/api/diff/hunk-apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: 'hunk-test.txt', hunk }),
      });
      expect(applyRes.status).toBe(200);
      const applyJson = (await applyRes.json()) as any;
      expect(applyJson.ok).toBe(true);
      expect(applyJson.applied).toBe(true);
      expect(fs.readFileSync(testFile, 'utf-8')).toContain('line changed');

      // Revert hunk
      const revertRes = await fetch(`${server.url}/api/diff/hunk-apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: 'hunk-test.txt', hunk, revert: true }),
      });
      expect(revertRes.status).toBe(200);
      const revertJson = (await revertRes.json()) as any;
      expect(revertJson.ok).toBe(true);
      expect(revertJson.applied).toBe(true);
      expect(fs.readFileSync(testFile, 'utf-8')).toContain('line to change');
    } finally {
      process.chdir(origCwd);
      if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
      await server.close();
    }
  });

  it('survives a malformed Host header on HTTP and on the upgrade path', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    // Connect to the host the server actually bound to: `localhost` resolves to
    // ::1 on some CI runners, so a hard-coded 127.0.0.1 gets ECONNREFUSED.
    const connectHost = new URL(server.url).hostname;
    const raw = (payload: string): Promise<string> =>
      new Promise((resolve, reject) => {
        const socket = net.connect(server.port, connectHost, () => socket.write(payload));
        let out = '';
        socket.on('data', (d) => (out += d.toString()));
        socket.on('end', () => resolve(out));
        socket.on('close', () => resolve(out));
        socket.on('error', reject);
        setTimeout(() => socket.destroy(), 3000).unref?.();
      });
    try {
      // The malformed Host header is answered (400), or — when auth runs first —
      // 401. What matters is that the request never reaches `new URL` unguarded.
      const httpReply = await raw('GET / HTTP/1.1\r\nHost: a b\r\nConnection: close\r\n\r\n');
      expect(httpReply).toMatch(/^HTTP\/1\.1 (400|401)/);
      const upgradeReply = await raw(
        'GET /ws HTTP/1.1\r\nHost: a b\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
          'Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n',
      );
      expect(upgradeReply).toMatch(/^HTTP\/1\.1 (400|401)/);
      // The process is still serving — the malformed request was not fatal.
      const res = await fetch(`${server.url}/api/status`);
      expect(res.status).toBe(200);
    } finally {
      await server.close();
    }
  });

  it('survives a malformed WebSocket frame from an authenticated client', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    try {
      await new Promise<void>((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      // Reserved opcode: `ws` emits 'error' on the server socket. Without a
      // listener that event is an uncaught exception and the process exits.
      (ws as unknown as { _socket: { write: (b: Buffer) => void } })._socket.write(
        Buffer.from([0x8f, 0x00]),
      );
      await new Promise((r) => setTimeout(r, 300));
      const res = await fetch(`${server.url}/api/status`);
      expect(res.status).toBe(200);
    } finally {
      ws.terminate();
      await server.close();
    }
  });

  it('reports a shell spawn failure in the pane instead of exiting (fallback PTY)', async () => {
    const engine = createEngine(loadConfig());
    // Windows resolves the shell from COMSPEC, not SHELL. Point whichever
    // variable this platform uses at a path that cannot exist, so the spawn
    // failure path is exercised everywhere instead of launching cmd.exe.
    const shellVar = process.platform === 'win32' ? 'COMSPEC' : 'SHELL';
    const originalShell = process.env[shellVar];
    process.env[shellVar] = path.join(os.tmpdir(), 'mugil-missing-shell', 'shell');
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const messages: string[] = [];
    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'pty_data') messages.push(String(msg.data));
      } catch {
        // ignore
      }
    });
    try {
      await new Promise<void>((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      ws.send(JSON.stringify({ type: 'resize_pty', cols: 80, rows: 24 }));
      const deadline = Date.now() + 5000;
      while (Date.now() < deadline && !messages.some((m) => /failed to start/i.test(m))) {
        await new Promise((r) => setTimeout(r, 50));
      }
      expect(messages.join('')).toMatch(/failed to start/i);
      const res = await fetch(`${server.url}/api/status`);
      expect(res.status).toBe(200);
    } finally {
      ws.terminate();
      await server.close();
      if (originalShell === undefined) delete process.env[shellVar];
      else process.env[shellVar] = originalShell;
    }
  });

  it('exposes the update-available indicator and its data route', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const html = await (await fetch(`${server.url}/`)).text();
    expect(html).toContain('id="version-update"');
    expect(html).toContain('checkForAppUpdate');
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      if (String(input).includes('registry.npmjs.org/mugil-ide/latest')) {
        return new Response(JSON.stringify({ version: '99.0.0' }), { status: 200 });
      }
      return realFetch(input, init);
    }) as typeof fetch;
    try {
      const res = await fetch(`${server.url}/api/update-check`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        current: string;
        latest: string | null;
        updateAvailable: boolean;
        releaseUrl: string | null;
      };
      expect(json.current).toBe(VERSION);
      expect(json.updateAvailable).toBe(true);
      expect(json.latest).toBe('99.0.0');
      expect(json.releaseUrl).toContain('releases/tag/v99.0.0');
    } finally {
      globalThis.fetch = realFetch;
      await server.close();
    }
  });

  it('offers a Kill Server button and shuts down only on an authorized POST', async () => {
    const engine = createEngine(loadConfig());
    let shutdownCalls = 0;
    const onShutdown = () => {
      shutdownCalls++;
    };
    const server = await startIdeServer({ engine, port: 0, onShutdown });
    try {
      // The control and the warning modal ship in the page.
      const html = await (await fetch(`${server.url}/`)).text();
      expect(html).toContain('id="kill-server-btn"');
      expect(html).toContain('openKillServerModal');
      expect(html).toContain('id="kill-server-modal"');
      expect(html).toContain('confirmKillServer');
      expect(html).toMatch(/Kill Server<\/button>/);

      // Unauthenticated callers must not be able to stop the server.
      const unauth = await originalFetch(`${server.url}/api/shutdown`, { method: 'POST' });
      expect(unauth.status).toBe(401);
      expect(shutdownCalls).toBe(0);

      const res = await fetch(`${server.url}/api/shutdown`, { method: 'POST' });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, shuttingDown: true });
      // The callback fires just after the response flushes.
      const deadline = Date.now() + 2000;
      while (shutdownCalls === 0 && Date.now() < deadline) {
        await new Promise((r) => setTimeout(r, 20));
      }
      expect(shutdownCalls).toBe(1);
    } finally {
      await server.close();
    }

    // Without a shutdown hook (embedded/test instances) the route declines
    // instead of pretending the server will exit.
    const headless = await startIdeServer({ engine, port: 0 });
    try {
      const res = await fetch(`${headless.url}/api/shutdown`, { method: 'POST' });
      expect(res.status).toBe(501);
    } finally {
      await headless.close();
    }
  });
  it('throttles a paused WebSocket instead of buffering without bound (backpressure)', async () => {
    if (process.platform === 'win32') return;
    process.env.MUGIL_IDE_WS_HIGH_WATERMARK = '65536';
    process.env.MUGIL_IDE_WS_LOW_WATERMARK = '8192';
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, port: 0 });
    const ws = new WebSocket(`ws://localhost:${server.port}/ws`);
    const output: string[] = [];
    const seen = new Promise<void>((resolve) => {
      ws.on('message', (data) => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.type === 'pty_data') {
            output.push(String(msg.data));
            if (output.join('').includes('output throttled')) resolve();
          }
        } catch {
          // ignore
        }
      });
    });
    try {
      await new Promise<void>((resolve, reject) => {
        ws.on('open', resolve);
        ws.on('error', reject);
      });
      ws.send(JSON.stringify({ type: 'resize_pty', cols: 80, rows: 24 }));
      await new Promise((r) => setTimeout(r, 400));
      // Simulate a backgrounded tab: stop reading from the socket, then run a
      // command that never stops producing output.
      (ws as unknown as { _socket: net.Socket })._socket.pause();
      ws.send(JSON.stringify({ type: 'pty_input', data: 'yes mugil-backpressure\r\n' }));
      const timer = setTimeout(() => {
        (ws as unknown as { _socket: net.Socket })._socket.resume();
      }, 4000);
      await Promise.race([
        seen,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('no throttle notice after 20s')), 20000),
        ),
      ]);
      clearTimeout(timer);
      (ws as unknown as { _socket: net.Socket })._socket.resume();
      // Stop the flood and let the pane drain before tearing the socket down.
      ws.send(JSON.stringify({ type: 'pty_input', data: '\u0003' }));
      await new Promise((r) => setTimeout(r, 500));
      // The server is alive and the pane still responds.
      const res = await fetch(`${server.url}/api/status`);
      expect(res.status).toBe(200);
    } finally {
      delete process.env.MUGIL_IDE_WS_HIGH_WATERMARK;
      delete process.env.MUGIL_IDE_WS_LOW_WATERMARK;
      ws.terminate();
      await server.close();
    }
  }, 30000);

  it('serves the skills registry REST suite and persists enable/disable state', async () => {
    const origCwd = process.cwd();
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-skills-api-'));
    process.chdir(tmpDir);
    const engine = createEngine(loadConfig());
    let server: Awaited<ReturnType<typeof startIdeServer>> | undefined;
    try {
      server = await startIdeServer({ engine, port: 0 });

      // Empty registry: still a 200 with an array.
      const emptyRes = await fetch(`${server.url}/api/skills`);
      expect(emptyRes.status).toBe(200);
      const emptyJson = (await emptyRes.json()) as { skills: unknown[] };
      expect(Array.isArray(emptyJson.skills)).toBe(true);
      const before = emptyJson.skills.length;

      // Create a workspace skill.
      const createRes = await fetch(`${server.url}/api/skills/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'api-test-skill',
          description: 'Created through the REST API',
          triggers: ['api test trigger'],
        }),
      });
      expect(createRes.status).toBe(200);
      const createJson = (await createRes.json()) as { ok: boolean; file: string };
      expect(createJson.ok).toBe(true);
      expect(fs.existsSync(createJson.file)).toBe(true);
      expect(createJson.file).toContain(path.join('.mugil', 'skills', 'api-test-skill'));

      // It shows up in the listing with its metadata.
      const listRes = await fetch(`${server.url}/api/skills`);
      const listJson = (await listRes.json()) as { skills: any[] };
      expect(listJson.skills.length).toBe(before + 1);
      const skill = listJson.skills.find((s) => s.name === 'api-test-skill');
      expect(skill).toMatchObject({
        source: 'workspace',
        enabled: true,
        description: 'Created through the REST API',
        triggers: ['api test trigger'],
      });

      // Inspect returns the document body.
      const detailRes = await fetch(`${server.url}/api/skills/api-test-skill`);
      expect(detailRes.status).toBe(200);
      const detailJson = (await detailRes.json()) as {
        content: string;
        assets: { scripts: string[] };
      };
      expect(detailJson.content).toContain('api-test-skill');
      expect(detailJson.assets.scripts).toEqual([]);
      expect((await fetch(`${server.url}/api/skills/nope`)).status).toBe(404);

      // Toggle off → persisted in .mugil/config.json → toggle flips back.
      const offRes = await fetch(`${server.url}/api/skills/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'api-test-skill' }),
      });
      expect(offRes.status).toBe(200);
      expect(((await offRes.json()) as { enabled: boolean }).enabled).toBe(false);
      const config = JSON.parse(
        fs.readFileSync(path.join(tmpDir, '.mugil', 'config.json'), 'utf-8'),
      ) as { skills: { disabled: string[] } };
      expect(config.skills.disabled).toContain('api-test-skill');

      const onRes = await fetch(`${server.url}/api/skills/toggle`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'api-test-skill', enabled: true }),
      });
      expect(((await onRes.json()) as { enabled: boolean }).enabled).toBe(true);

      // Invalid names are rejected, not silently written.
      const badCreate = await fetch(`${server.url}/api/skills/create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: '../escape' }),
      });
      expect(badCreate.status).toBe(400);
      expect(fs.existsSync(path.join(tmpDir, 'escape'))).toBe(false);

      // Gallery endpoints: list & inspect
      const galleryRes = await fetch(`${server.url}/api/skills/gallery`);
      expect(galleryRes.status).toBe(200);
      const galleryJson = (await galleryRes.json()) as {
        gallery: Array<{ id: string; name: string; installed: boolean }>;
      };
      expect(galleryJson.gallery.length).toBeGreaterThanOrEqual(19);
      // The list payload must not ship every SKILL.md body.
      expect(
        (galleryJson.gallery as unknown as Array<{ content?: string }>).every(
          (g) => g.content === undefined,
        ),
      ).toBe(true);
      const playwright = galleryJson.gallery.find((g) => g.id === 'playwright-e2e');
      expect(playwright).toBeDefined();
      // A fresh workspace: nothing is "installed" from the gallery.
      expect(playwright!.installed).toBe(false);

      // Compliance category filter returns exactly the two grounded skills.
      const complianceRes = await fetch(`${server.url}/api/skills/gallery?category=compliance`);
      expect(complianceRes.status).toBe(200);
      const complianceJson = (await complianceRes.json()) as {
        gallery: Array<{ id: string; category: string }>;
      };
      expect(complianceJson.gallery.map((g) => g.id).sort()).toEqual([
        'e-c-g-sudarshan',
        'thorndyke',
      ]);
      expect(complianceJson.gallery.every((g) => g.category === 'Compliance')).toBe(true);

      // Detail endpoints serve both grounded skills with their bodies.
      for (const id of ['thorndyke', 'e-c-g-sudarshan']) {
        const detailRes = await fetch(`${server.url}/api/skills/gallery/${id}`);
        expect(detailRes.status).toBe(200);
        const detailJson = (await detailRes.json()) as {
          skill: { id: string; content: string };
        };
        expect(detailJson.skill.id).toBe(id);
        expect(detailJson.skill.content).toContain('---');
      }

      const galleryDetailRes = await fetch(`${server.url}/api/skills/gallery/playwright-e2e`);
      expect(galleryDetailRes.status).toBe(200);
      const detailGalleryJson = (await galleryDetailRes.json()) as {
        skill: { id: string; content: string };
      };
      expect(detailGalleryJson.skill.id).toBe('playwright-e2e');

      // Install from gallery via POST /api/skills/install
      const installRes = await fetch(`${server.url}/api/skills/install`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'gallery', source: 'playwright-e2e', target: 'workspace' }),
      });
      expect(installRes.status).toBe(200);
      expect(
        fs.existsSync(path.join(tmpDir, '.mugil', 'skills', 'playwright-e2e', 'SKILL.md')),
      ).toBe(true);

      // Credits endpoint: GET /api/credits
      const creditsRes = await fetch(`${server.url}/api/credits`);
      expect(creditsRes.status).toBe(200);
      const creditsJson = (await creditsRes.json()) as {
        skills: Array<{ name: string; installed: boolean }>;
        coreModules: unknown[];
      };
      expect(creditsJson.skills.length).toBeGreaterThanOrEqual(19);
      expect(creditsJson.coreModules.length).toBeGreaterThanOrEqual(5);

      // Uninstall via DELETE /api/skills/:name
      const deleteRes = await fetch(`${server.url}/api/skills/playwright-e2e`, {
        method: 'DELETE',
      });
      expect(deleteRes.status).toBe(200);
      expect(fs.existsSync(path.join(tmpDir, '.mugil', 'skills', 'playwright-e2e'))).toBe(false);
    } finally {
      process.chdir(origCwd);
      if (server) await server.close();
      if (fs.existsSync(tmpDir)) fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('serves /api/session/remote-stream and permits LAN origins while rejecting untrusted origins', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine, remote: true });
    try {
      expect(server.remoteStreamDetails).toBeDefined();
      expect(server.remoteStreamDetails?.enabled).toBe(true);
      expect(server.remoteStreamDetails?.token).toBe(server.token);

      // GET /api/session/remote-stream with valid auth
      const res = await fetch(`${server.url}/api/session/remote-stream`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as {
        token: string;
        port: number;
        localUrl: string;
        qrSvg: string;
        connectedClients: number;
      };
      expect(json.token).toBe(server.token);
      expect(json.port).toBe(server.port);
      expect(json.localUrl).toContain(server.token);
      expect(json.qrSvg).toContain('<svg');
      expect(typeof json.connectedClients).toBe('number');

      // Request with LAN Origin header (e.g. Wi-Fi device) should succeed
      const lanRes = await fetch(`${server.url}/api/session/remote-stream`, {
        headers: { Origin: 'http://192.168.1.105:3000' },
      });
      expect(lanRes.status).toBe(200);

      // Request with external/untrusted Origin header should be rejected with 403
      const untrustedRes = await fetch(`${server.url}/api/session/remote-stream`, {
        headers: { Origin: 'http://malicious-website.com' },
      });
      expect(untrustedRes.status).toBe(403);
    } finally {
      await server.close();
      await engine.backend.close();
    }
  });

  it('GET /api/llamacpp/status returns manager status, hardware, and catalog', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    try {
      const res = await fetch(`${server.url}/api/llamacpp/status`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(json.status).toBeDefined();
      expect(json.hardware).toBeDefined();
      expect(Array.isArray(json.catalog)).toBe(true);
      expect(json.catalog.length).toBeGreaterThan(0);
    } finally {
      await server.close();
      await engine.backend.close();
    }
  });

  it('GET /api/llamacpp/models returns installed models list', async () => {
    const engine = createEngine(loadConfig());
    const server = await startIdeServer({ engine });
    try {
      const res = await fetch(`${server.url}/api/llamacpp/models`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as any;
      expect(Array.isArray(json)).toBe(true);
    } finally {
      await server.close();
      await engine.backend.close();
    }
  });
});
