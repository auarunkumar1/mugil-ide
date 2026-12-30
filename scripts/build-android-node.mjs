#!/usr/bin/env node
/**
 * Builds the Android app payload:
 *   mobile/www/nodejs/index.js      bridge bootstrap (sets HOME/cwd, starts server)
 *   mobile/www/nodejs/server.cjs    bundled Mugil server + core (esbuild)
 *   mobile/www/nodejs/tiktoken_bg.wasm
 *   mobile/www/index.html|shell.js|shell.css   Capacitor shell (launch screen)
 *
 * Usage: npm run build (repo root, once) && node scripts/build-android-node.mjs
 */
import { build } from 'esbuild';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cliDist = join(root, 'packages', 'cli', 'dist', 'server', 'server.js');
if (!existsSync(cliDist)) {
  console.error('Build the workspace first: npm run build');
  process.exit(1);
}

const mobileDir = join(root, 'mobile');
const wwwDir = join(mobileDir, 'www');
const nodeOut = join(wwwDir, 'nodejs');
const shellSrc = join(mobileDir, 'shell');

rmSync(nodeOut, { recursive: true, force: true });
mkdirSync(nodeOut, { recursive: true });
mkdirSync(wwwDir, { recursive: true });

const childProcessStub = join(root, 'scripts', 'android-stubs', 'child_process.cjs');

// ------------------------------------------------------------ server bundle

const entry = `
export { startIdeServer } from './packages/cli/dist/server/server.js';
export {
  createEngine,
  loadConfig,
  loadUserEnvIntoProcess,
  VERSION,
} from '@mugil-ide/core';
`;

const result = await build({
  stdin: { contents: entry, resolveDir: root, sourcefile: 'mugil-mobile-entry.js', loader: 'js' },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node24',
  outfile: join(nodeOut, 'server.cjs'),
  minify: true,
  legalComments: 'none',
  logLevel: 'warning',
  plugins: [
    {
      name: 'android-no-child-process',
      setup(b) {
        b.onResolve({ filter: /^(node:)?child_process$/ }, () => ({
          path: childProcessStub,
        }));
      },
    },
  ],
});

const serverSize = statSync(join(nodeOut, 'server.cjs')).size;
if (result.errors.length > 0) {
  console.error(result.errors);
  process.exit(1);
}

// tiktoken loads ./tiktoken_bg.wasm relative to the bundle's __dirname.
const wasm = require.resolve('tiktoken/tiktoken_bg.wasm');
copyFileSync(wasm, join(nodeOut, 'tiktoken_bg.wasm'));

// ------------------------------------------------------------ Node bootstrap

const indexJs = `'use strict';
/*
 * Mugil for Android — embedded Node bootstrap.
 * Runs inside @capawesome/capacitor-nodejs (Node 24) on a background thread.
 * The Capacitor shell loads http://127.0.0.1:<port>/m?token=... once ready.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let bridge = null;
try {
  bridge = require('bridge');
} catch {
  bridge = null;
}

const usingBridge = Boolean(bridge);
const dataDir = usingBridge
  ? bridge.app.datadir()
  : process.env.MUGIL_MOBILE_DATADIR || path.join(os.tmpdir(), 'mugil-mobile-data');

const homeDir = path.join(dataDir, 'home');
const privateProjectsDir = path.join(homeDir, 'projects');
const sharedProjectsDir = process.env.MUGIL_IDE_SHARED_PROJECTS_DIR
  ? path.resolve(process.env.MUGIL_IDE_SHARED_PROJECTS_DIR)
  : '';
const cacheDir = path.join(homeDir, '.cache', 'mugil-ide');
const configDir = path.join(homeDir, '.config', 'mugil-ide');
const tmpDir = path.join(dataDir, 'tmp');
for (const dir of [homeDir, privateProjectsDir, cacheDir, configDir, tmpDir]) {
  fs.mkdirSync(dir, { recursive: true });
}

// Storage mode: private app storage by default; Documents/Mugil when the user
// granted Android "All files access" and chose device storage.
let storageMode = 'private';
try {
  storageMode = fs.readFileSync(path.join(homeDir, 'storage-mode.txt'), 'utf8').trim() || 'private';
} catch {
  storageMode = 'private';
}
let projectsDir = privateProjectsDir;
if (storageMode === 'shared' && sharedProjectsDir) {
  try {
    fs.mkdirSync(sharedProjectsDir, { recursive: true });
    const probe = path.join(sharedProjectsDir, '.mugil-probe-' + process.pid);
    fs.writeFileSync(probe, 'ok');
    fs.rmSync(probe, { force: true });
    projectsDir = sharedProjectsDir;
  } catch {
    projectsDir = privateProjectsDir;
    storageMode = 'private';
  }
}
const defaultProject = path.join(projectsDir, 'default');
fs.mkdirSync(defaultProject, { recursive: true });

// Isolate every Mugil path inside the app sandbox (or chosen shared folder) before loading the engine.
process.env.HOME = homeDir;
process.env.USERPROFILE = homeDir;
process.env.TMPDIR = tmpDir;
process.env.MUGIL_IDE_PROFILE = 'mobile';
process.env.MUGIL_IDE_MOBILE_HOME = homeDir;
process.env.MUGIL_IDE_PROJECTS_DIR = projectsDir;
process.env.MUGIL_IDE_PRIVATE_PROJECTS_DIR = privateProjectsDir;
if (sharedProjectsDir) process.env.MUGIL_IDE_SHARED_PROJECTS_DIR = sharedProjectsDir;
process.env.MUGIL_IDE_LOCAL_ONLY = '1';
process.env.MUGIL_IDE_CACHE_DIR = cacheDir;
process.env.MUGIL_IDE_CONFIG_DIR = configDir;

// Restore the last selected project if it is still inside the active storage base.
let workspace = defaultProject;
try {
  const marker = path.join(homeDir, 'last-workspace.txt');
  const saved = fs.readFileSync(marker, 'utf8').trim();
  const resolved = path.resolve(saved);
  const rel = path.relative(projectsDir, resolved);
  if (saved && !rel.startsWith('..') && !path.isAbsolute(rel) && fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
    workspace = resolved;
  }
} catch {
  // first launch
}
process.chdir(workspace);

let info = null;
let startError = null;

function post(event, payload) {
  if (bridge) {
    try {
      bridge.channel.post(event, payload);
    } catch {
      // shell not attached yet
    }
  }
}

async function start() {
  // Required lazily so HOME/cwd above are already in place.
  const api = require('./server.cjs');
  try {
    api.loadUserEnvIntoProcess();
  } catch {
    // no .env yet
  }
  const engine = api.createEngine(api.loadConfig());
  const server = await api.startIdeServer({
    engine,
    port: 0,
    host: '127.0.0.1',
    remote: false,
    model: process.env.MUGIL_IDE_MODEL || undefined,
  });
  info = {
    port: server.port,
    token: server.token,
    version: api.VERSION,
    workspace: process.cwd(),
  };
  post('server-ready', info);
  console.log('[mugil-mobile] server-ready ' + JSON.stringify({ port: info.port, version: info.version }));
  if (usingBridge) {
    bridge.channel.on('get-server', () => {
      if (info) post('server-ready', info);
      else post('server-status', { phase: startError ? 'error' : 'starting' });
    });
    bridge.channel.on('shutdown', async () => {
      try {
        await server.close();
      } catch {
        // best effort
      }
      post('server-stopped', { ok: true });
    });
    bridge.app.on('pause', (pauseLock) => {
      // Let the OS pause us; the server stays warm on its background thread.
      pauseLock.release();
    });
  }
}

if (usingBridge) {
  // The shell may ask for the address at any time (activity recreation).
  bridge.channel.on('get-server', () => {
    if (info) post('server-ready', info);
    else post('server-status', { phase: startError ? 'error' : 'starting' });
  });
  bridge.app.on('pause', (pauseLock) => pauseLock.release());
}

start().catch((err) => {
  startError = err;
  const message = err && err.message ? err.message : String(err);
  console.error('[mugil-mobile] failed: ' + message);
  post('server-error', { message });
});
`;

writeFileSync(join(nodeOut, 'index.js'), indexJs, 'utf8');
writeFileSync(
  join(nodeOut, 'package.json'),
  JSON.stringify({ name: 'mugil-mobile-node', version: '1.0.0', private: true, main: 'index.js' }, null, 2),
  'utf8',
);

// ----------------------------------------------------------- Capacitor shell

if (existsSync(shellSrc)) {
  for (const file of ['index.html', 'shell.css']) {
    const src = join(shellSrc, file);
    if (existsSync(src)) copyFileSync(src, join(wwwDir, file));
  }
  await build({
    entryPoints: [join(shellSrc, 'shell.js')],
    bundle: true,
    format: 'iife',
    target: ['es2020', 'chrome90'],
    outfile: join(wwwDir, 'shell.js'),
    minify: true,
    legalComments: 'none',
    logLevel: 'warning',
    nodePaths: [join(mobileDir, 'node_modules')],
  });
}

const total = statSync(join(nodeOut, 'server.cjs')).size + statSync(join(nodeOut, 'tiktoken_bg.wasm')).size;
console.log(
  `  android node bundle ready: server.cjs ${(serverSize / 1024 / 1024).toFixed(1)} MB + runtime assets (${(total / 1024 / 1024).toFixed(1)} MB)`,
);
console.log(`  output: ${relative(root, nodeOut)}`);
