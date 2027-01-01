import {
  createWorkspaceTools,
  loadConfig,
  VERSION,
  type Engine,
} from '@mugil-ide/core';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import WebSocket from 'ws';
import { startIdeServer } from '../src/server/server.js';
import { MOBILE_DISABLED_TOOLS } from '../src/terminal/agentRepl.js';

const TOKEN = 'mobile-test-token-fixed';

// A real engine is heavier than needed for HTTP routes; build a tiny stub with
// just the surface the server touches before a model call is made.
function stubEngine(): Engine {
  const config = loadConfig();
  const engine = {
    cache: {
      clear: async () => {},
      get: async () => null,
      set: async () => {},
      stats: () => ({}),
      getMetrics: () => ({
        entries: 0,
        hits: 0,
        misses: 0,
        exactHits: 0,
        partialHits: 0,
        semanticHits: 0,
        hitRate: 0,
        tokensSaved: 0,
      }),
    },
    handoff: { route: () => ({ contextWindow: 128000 }), setClient: () => {}, setModels: () => {} },
    pipeline: { ask: async () => { throw new Error('no model call expected'); } },
    backend: { close: async () => {} },
    config: { ...config, openRouterApiKey: '', openaiApiKey: '', anthropicApiKey: '' },
    reconfigure: () => engine,
  };
  return engine as unknown as Engine;
}

describe('mobile profile + Android UI server support', () => {
  const savedEnv: Record<string, string | undefined> = {};
  const savedCwd = process.cwd();
  let tmp = '';
  let projects = '';
  let workspace = '';
  let server: Awaited<ReturnType<typeof startIdeServer>> | null = null;

  beforeEach(async () => {
    for (const key of [
      'MUGIL_IDE_PROFILE',
      'MUGIL_IDE_PROJECTS_DIR',
      'MUGIL_IDE_SHARED_PROJECTS_DIR',
      'MUGIL_IDE_AUTH_TOKEN',
      'MUGIL_IDE_CACHE_DIR',
      'MUGIL_IDE_ENV_FILE',
      'MUGIL_IDE_MOBILE_HOME',
      'MUGIL_IDE_LOCAL_ONLY',
      'MUGIL_IDE_MODEL',
      'MUGIL_IDE_IMAGE_PROVIDER',
      'MUGIL_IDE_IMAGE_MODEL',
      'MUGIL_IDE_MOCK',
      'AI_PROVIDER',
      'CUSTOM_API_KEY',
      'CUSTOM_BASE_URL',
      'CUSTOM_MODEL',
      'OPENAI_API_KEY',
      'OPENAI_BASE_URL',
      'OLLAMA_BASE_URL',
      'HOME',
      'USERPROFILE',
    ]) {
      savedEnv[key] = process.env[key];
    }
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-mobile-test-'));
    const home = path.join(tmp, 'home');
    projects = path.join(home, 'projects');
    workspace = path.join(projects, 'default');
    fs.mkdirSync(workspace, { recursive: true });
    process.env.HOME = home;
    process.env.USERPROFILE = home;
    process.env.MUGIL_IDE_MOBILE_HOME = home;
    process.env.MUGIL_IDE_PROFILE = 'mobile';
    process.env.MUGIL_IDE_PROJECTS_DIR = projects;
    process.env.MUGIL_IDE_AUTH_TOKEN = TOKEN;
    process.env.MUGIL_IDE_CACHE_DIR = path.join(tmp, 'cache');
    process.env.MUGIL_IDE_ENV_FILE = path.join(tmp, 'user.env');
    process.env.MUGIL_IDE_LOCAL_ONLY = '1';
    process.chdir(workspace);
    server = await startIdeServer({ engine: stubEngine(), port: 0, remote: false });
  });

  afterEach(async () => {
    if (server) {
      await server.close();
      server = null;
    }
    process.chdir(savedCwd);
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  const auth = (extra: Record<string, string> = {}) => ({
    'x-mugil-token': TOKEN,
    'Content-Type': 'application/json',
    ...extra,
  });

  const json = async (p: string, init: RequestInit = {}) => {
    const res = await fetch(`${server!.url}${p}`, {
      ...init,
      headers: auth((init.headers as Record<string, string>) || {}),
    });
    const body = await res.json().catch(() => ({}));
    return { res, body };
  };

  test('serves the mobile UI shell with token auth and cookie exchange', async () => {
    const unauth = await fetch(`${server!.url}/m`);
    expect(unauth.status).toBe(401);

    const html = await fetch(`${server!.url}/m?token=${TOKEN}`);
    expect(html.status).toBe(200);
    expect(html.headers.get('content-type')).toContain('text/html');
    expect(html.headers.get('set-cookie')).toContain(`mugil_session=${TOKEN}`);
    const body = await html.text();
    expect(body).toContain('/m/app.js');
    expect(body).toContain('id="composer-input"');

    const js = await fetch(`${server!.url}/m/app.js`);
    expect(js.status).toBe(200);
    const jsText = await js.text();
    expect(jsText).toContain('__mugilMobile');
    expect(jsText).toContain('openSheet');

    const css = await fetch(`${server!.url}/m/app.css`);
    expect(css.status).toBe(200);
    expect(await css.text()).toContain('.token-pill');
  });

  test('desktop-only routes are blocked in the mobile profile', async () => {
    expect((await json('/api/shutdown', { method: 'POST' })).res.status).toBe(403);
    expect((await json('/api/llamacpp/status')).res.status).toBe(403);
    expect((await json('/api/session/remote-stream')).res.status).toBe(403);
  });

  test('mobile tool registry hides shell, browser and LSP tools', () => {
    const { tools, toolRegistry } = createWorkspaceTools(workspace, {
      disabledTools: MOBILE_DISABLED_TOOLS,
      lspEnabled: false,
      websearchEnabled: false,
    });
    const names = tools.map((t) => t.name);
    for (const blocked of ['run_command', 'browser', 'lsp']) {
      expect(names).not.toContain(blocked);
    }
    for (const allowed of ['read_file', 'write_file', 'edit_file', 'apply_patch', 'list_files', 'skill']) {
      expect(names).toContain(allowed);
    }
    expect(toolRegistry.read_file).toBeDefined();
  });

  test('file manager: create, save, import, rename, delete with sandbox containment', async () => {
    const created = await json('/api/files/create', {
      method: 'POST',
      body: JSON.stringify({ path: 'note.md', content: 'version one' }),
    });
    expect(created.res.status).toBe(200);
    expect(fs.readFileSync(path.join(workspace, 'note.md'), 'utf8')).toBe('version one');

    const saved = await json('/api/files/save', {
      method: 'POST',
      body: JSON.stringify({ path: 'note.md', content: 'version two' }),
    });
    expect(saved.res.status).toBe(200);
    expect(fs.readFileSync(path.join(workspace, 'note.md'), 'utf8')).toBe('version two');

    const imported = await json('/api/files/import', {
      method: 'POST',
      body: JSON.stringify({
        dir: '',
        files: [
          { name: 'from-phone.txt', dataBase64: Buffer.from('picked on Android').toString('base64') },
          { name: '../escaped.txt', dataBase64: Buffer.from('still inside').toString('base64') },
        ],
      }),
    });
    expect(imported.res.status).toBe(200);
    expect(imported.body.imported).toHaveLength(2);
    expect(fs.existsSync(path.join(workspace, 'from-phone.txt'))).toBe(true);
    expect(fs.existsSync(path.join(workspace, 'escaped.txt'))).toBe(true);
    expect(fs.existsSync(path.join(projects, 'escaped.txt'))).toBe(false);

    const renamed = await json('/api/files/rename', {
      method: 'POST',
      body: JSON.stringify({ from: 'note.md', to: 'docs/renamed.md' }),
    });
    expect(renamed.res.status).toBe(200);
    expect(fs.existsSync(path.join(workspace, 'docs', 'renamed.md'))).toBe(true);

    const listed = await json('/api/files?limit=500');
    expect(listed.body.files.map((f: { path: string }) => f.path)).toEqual(
      expect.arrayContaining(['from-phone.txt', 'docs', 'docs/renamed.md']),
    );

    const removed = await json('/api/files/delete', {
      method: 'POST',
      body: JSON.stringify({ path: 'docs' }),
    });
    expect(removed.res.status).toBe(200);
    expect(fs.existsSync(path.join(workspace, 'docs'))).toBe(false);
  });

  test('file manager rejects workspace escapes and internal state folders', async () => {
    const escape = await json('/api/files/create', {
      method: 'POST',
      body: JSON.stringify({ path: '../outside.txt', content: 'nope' }),
    });
    expect(escape.res.status).toBe(400);
    expect(fs.existsSync(path.join(workspace, '..', 'outside.txt'))).toBe(false);

    const internal = await json('/api/files/delete', {
      method: 'POST',
      body: JSON.stringify({ path: '.mugil/config.json' }),
    });
    expect(internal.res.status).toBe(400);

    const rootDelete = await json('/api/files/delete', {
      method: 'POST',
      body: JSON.stringify({ path: '' }),
    });
    expect(rootDelete.res.status).toBe(404);
    expect(fs.existsSync(workspace)).toBe(true);
  });

  test('projects: list, create, switch and delete inside the app sandbox', async () => {
    const list = await json('/api/workspaces');
    expect(list.res.status).toBe(200);
    expect(list.body.base).toBe(projects);
    expect(list.body.workspaces.map((w: { name: string }) => w.name)).toContain('default');

    const created = await json('/api/workspaces/create', {
      method: 'POST',
      body: JSON.stringify({ name: 'Second App!' }),
    });
    expect(created.res.status).toBe(200);
    expect(created.body.name).toBe('Second-App');
    expect(path.resolve(process.cwd())).toBe(path.join(projects, 'Second-App'));

    const duplicate = await json('/api/workspaces/create', {
      method: 'POST',
      body: JSON.stringify({ name: 'Second-App' }),
    });
    expect(duplicate.res.status).toBe(200);
    expect(duplicate.body.name).toBe('Second-App-2');
    expect(duplicate.body.unique).toBe(true);
    expect(path.resolve(duplicate.body.root)).toBe(path.join(projects, 'Second-App-2'));
    expect(fs.existsSync(path.join(projects, 'Second-App', '..', 'Second-App'))).toBe(true);

    const switched = await json('/api/workspace', {
      method: 'POST',
      body: JSON.stringify({ path: workspace }),
    });
    expect(switched.res.status).toBe(200);
    expect(path.resolve(process.cwd())).toBe(path.resolve(workspace));

    const removed = await json('/api/workspaces/delete', {
      method: 'POST',
      body: JSON.stringify({ name: 'Second-App' }),
    });
    expect(removed.res.status).toBe(200);
    expect(fs.existsSync(path.join(projects, 'Second-App'))).toBe(false);

    const removeCurrent = await json('/api/workspaces/delete', {
      method: 'POST',
      body: JSON.stringify({ name: 'default' }),
    });
    expect(removeCurrent.res.status).toBe(409);
  });

  test('storage modes: private app storage vs shared Documents-style folder', async () => {
    const sharedBase = path.join(tmp, 'Documents', 'Mugil');
    process.env.MUGIL_IDE_SHARED_PROJECTS_DIR = sharedBase;

    const initial = await json('/api/storage');
    expect(initial.res.status).toBe(200);
    expect(initial.body.mode).toBe('private');
    expect(initial.body.sharedBase).toBe(path.resolve(sharedBase));
    expect(initial.body.base).toBe(path.resolve(projects));

    const switched = await json('/api/storage/mode', {
      method: 'POST',
      body: JSON.stringify({ mode: 'shared' }),
    });
    expect(switched.res.status).toBe(200);
    expect(switched.body.mode).toBe('shared');
    expect(switched.body.base).toBe(path.resolve(sharedBase));
    expect(path.resolve(process.cwd())).toBe(path.join(sharedBase, 'default'));
    expect(fs.existsSync(path.join(sharedBase, 'default'))).toBe(true);
    expect(fs.readFileSync(path.join(tmp, 'home', 'storage-mode.txt'), 'utf8')).toBe('shared');

    const created = await json('/api/workspaces/create', {
      method: 'POST',
      body: JSON.stringify({ name: 'shared-proj' }),
    });
    expect(created.res.status).toBe(200);
    expect(path.resolve(created.body.root)).toBe(path.join(sharedBase, 'shared-proj'));

    const back = await json('/api/storage/mode', {
      method: 'POST',
      body: JSON.stringify({ mode: 'private' }),
    });
    expect(back.res.status).toBe(200);
    expect(back.body.mode).toBe('private');
    expect(path.resolve(process.cwd())).toBe(path.join(projects, 'default'));
    expect(fs.existsSync(path.join(sharedBase, 'shared-proj'))).toBe(true);
  });

  test('chat-only mode isolates files/diffs and mobile fs browse returns mobile shortcuts', async () => {
    const enabled = await json('/api/chat-mode', {
      method: 'POST',
      body: JSON.stringify({ enabled: true }),
    });
    expect(enabled.res.status).toBe(200);
    expect(enabled.body.chatOnly).toBe(true);

    const files = await json('/api/files');
    expect(files.res.status).toBe(200);
    expect(files.body.chatOnly).toBe(true);
    expect(files.body.files).toEqual([]);

    const diffs = await json('/api/diffs');
    expect(diffs.res.status).toBe(200);
    expect(diffs.body.chatOnly).toBe(true);
    expect(diffs.body.diffs).toEqual([]);

    const browse = await json(`/api/fs/browse?path=${encodeURIComponent(projects)}`);
    expect(browse.res.status).toBe(200);
    expect(Array.isArray(browse.body.shortcuts)).toBe(true);
    expect(browse.body.shortcuts.some((s: { label: string }) => s.label === 'Mugil Projects')).toBe(true);

    const restored = await json('/api/workspace', {
      method: 'POST',
      body: JSON.stringify({ path: workspace }),
    });
    expect(restored.res.status).toBe(200);
    expect(restored.body.chatOnly).toBe(false);

    const filesAfter = await json('/api/files');
    expect(filesAfter.res.status).toBe(200);
    expect(filesAfter.body.chatOnly).toBeUndefined();
  });

  test('custom provider: Base URL + optional key + model ID; base URL overrides for built-ins', async () => {
    // Custom provider without a Base URL is rejected.
    const missing = await json('/api/keys', {
      method: 'POST',
      body: JSON.stringify({ provider: 'custom' }),
    });
    expect(missing.res.status).toBe(400);
    expect(String(missing.body.error)).toMatch(/Base URL/i);

    const saved = await json('/api/keys', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'custom',
        keyVar: 'CUSTOM_API_KEY',
        value: 'sk-custom-test',
        baseVar: 'CUSTOM_BASE_URL',
        baseUrl: 'https://api.deepseek.com/v1/',
        model: 'deepseek-chat',
      }),
    });
    expect(saved.res.status).toBe(200);
    expect(saved.body.provider).toBe('custom');
    expect(saved.body.activeModel).toBe('deepseek-chat');

    const envFile = fs.readFileSync(path.join(tmp, 'user.env'), 'utf8');
    expect(envFile).toContain('CUSTOM_BASE_URL=https://api.deepseek.com/v1');
    expect(envFile).toContain('CUSTOM_API_KEY=sk-custom-test');
    expect(envFile).toContain('AI_PROVIDER=custom');
    expect(envFile).toContain('CUSTOM_MODEL=deepseek-chat');

    const keys = await json('/api/keys');
    const custom = keys.body.providers.find((p: { id: string }) => p.id === 'custom');
    expect(custom).toMatchObject({
      isConfigured: true,
      isActive: true,
      baseUrl: 'https://api.deepseek.com/v1',
      defaultBaseUrl: 'https://api.example.com/v1',
      openaiCompatible: true,
    });

    // Point the custom endpoint at a dead loopback port so /api/models fails
    // fast and the synthetic manual model is exercised.
    const rebased = await json('/api/keys', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'custom',
        baseVar: 'CUSTOM_BASE_URL',
        baseUrl: 'http://127.0.0.1:9/v1',
      }),
    });
    expect(rebased.res.status).toBe(200);

    const listed = await json('/api/models');
    expect(listed.res.status).toBe(200);
    expect(listed.body.models).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'deepseek-chat', provider: 'custom', configured: true }),
      ]),
    );

    const manual = await json('/api/model', {
      method: 'POST',
      body: JSON.stringify({ model: 'manual-custom-model', provider: 'custom' }),
    });
    expect(manual.res.status).toBe(200);
    expect(manual.body.activeModel).toBe('manual-custom-model');
    expect(manual.body.provider).toBe('custom');

    // Built-in providers accept official domains/subdomains and loopback only;
    // arbitrary hosts are rejected so keys cannot be redirect-exfiltrated.
    const openai = await json('/api/keys', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'openai',
        keyVar: 'OPENAI_API_KEY',
        value: 'sk-openai-test',
        baseVar: 'OPENAI_BASE_URL',
        baseUrl: 'https://eu.api.openai.com/v1',
      }),
    });
    expect(openai.res.status).toBe(200);
    const exfil = await json('/api/keys', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'openai',
        baseVar: 'OPENAI_BASE_URL',
        baseUrl: 'http://attacker.com/v1',
      }),
    });
    expect(exfil.res.status).toBe(400);
    expect(String(exfil.body.error)).toMatch(/Disallowed Base URL/);
    const ollama = await json('/api/keys', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'ollama',
        baseVar: 'OLLAMA_BASE_URL',
        baseUrl: 'http://192.168.1.50:11434/v1',
      }),
    });
    expect(ollama.res.status).toBe(200);
    const keys2 = await json('/api/keys');
    expect(
      keys2.body.providers.find((p: { id: string }) => p.id === 'openai').baseUrl,
    ).toBe('https://eu.api.openai.com/v1');
    expect(keys2.body.providers.find((p: { id: string }) => p.id === 'ollama')).toMatchObject({
      isConfigured: true,
      baseUrl: 'http://192.168.1.50:11434/v1',
    });

    const badUrl = await json('/api/keys', {
      method: 'POST',
      body: JSON.stringify({
        provider: 'custom',
        baseVar: 'CUSTOM_BASE_URL',
        baseUrl: 'ftp://invalid.example.com',
      }),
    });
    expect(badUrl.res.status).toBe(400);
    expect(String(badUrl.body.error)).toMatch(/Base URL/i);
  });

  test('image generation endpoints discover dynamically and require confirmation in mobile profile', async () => {
    delete process.env.MUGIL_IDE_MOCK;
    delete process.env.MUGIL_IDE_IMAGE_PROVIDER;
    delete process.env.MUGIL_IDE_IMAGE_MODEL;

    const catalog = await json('/api/image-models');
    expect(catalog.res.status).toBe(200);
    expect(Array.isArray(catalog.body.providers)).toBe(true);
    expect(catalog.body.providers.some((p: { id: string }) => p.id === 'auto')).toBe(false);
    expect(catalog.body.moeModels).toBeUndefined();
    for (const p of catalog.body.providers as Array<{ id: string; models: unknown[] }>) {
      if (p.id === 'mock') continue;
      expect(p.models).toEqual([]);
    }

    const rejected = await json('/api/generate-image', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'Logo', path: 'logo.png' }),
    });
    expect(rejected.res.status).toBe(400);

    const saved = await json('/api/image-config', {
      method: 'POST',
      body: JSON.stringify({ provider: 'openrouter', model: 'vendor/custom-image' }),
    });
    expect(saved.res.status).toBe(200);
    expect(saved.body.selected).toEqual({
      provider: 'openrouter',
      model: 'vendor/custom-image',
    });

    const unconfirmed = await json('/api/generate-image', {
      method: 'POST',
      body: JSON.stringify({ prompt: 'Logo', path: 'logo.png' }),
    });
    expect(unconfirmed.res.status).toBe(409);
    expect(unconfirmed.body.needsConfirmation).toBe(true);
  });

  test('WebSocket announces a mobile_session snapshot with version and profile', async () => {
    const wsUrl = `${server!.url.replace(/^http/, 'ws')}/ws?token=${TOKEN}`;
    const frames = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const ws = new WebSocket(wsUrl);
      const seen: Array<Record<string, unknown>> = [];
      const timer = setTimeout(() => {
        ws.close();
        reject(new Error(`timed out waiting for mobile_session; saw ${seen.map((f) => f.type).join(',')}`));
      }, 5000);
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        seen.push(msg);
        if (msg.type === 'mobile_session') {
          clearTimeout(timer);
          ws.close();
          resolve(seen);
        }
      });
      ws.on('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    const session = frames.find((f) => f.type === 'mobile_session')!;
    expect(session.profile).toBe('mobile');
    expect(session.version).toBe(VERSION);
    expect(Array.isArray(session.turns)).toBe(true);
    expect(session.workspace).toBe(path.resolve(workspace));
  });
});
