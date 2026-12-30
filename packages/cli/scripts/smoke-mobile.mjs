#!/usr/bin/env node
/**
 * Mobile UI smoke — boots the real server in the Android (`mobile`) profile
 * with a scripted OpenAI-compatible SSE provider + headless Chrome, then drives
 * the /m UI at 390×844: model browser → streamed chat → approval modal →
 * tool card + markdown answer → diff pane → token sheet → reload restore.
 *
 * Usage: npm run smoke:mobile (in packages/cli, builds first)
 *        SMOKE_KEEP=1 node scripts/smoke-mobile.mjs  (keeps screenshots)
 */
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import http from 'node:http';
import WebSocket from 'ws';
import { startIdeServer } from '../dist/server/server.js';
import { createEngine, loadConfig } from '@mugil-ide/core';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function findChrome() {
  return [process.env.CHROME_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'].filter(Boolean).find((p) => existsSync(p));
}
async function launchChrome(chromePath) {
  const profile = mkdtempSync(join(tmpdir(), 'mugil-chat-smoke-'));
  for (const flags of [['--headless=new', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0'], ['--headless', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0']]) {
    const proc = spawn(chromePath, [...flags, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
    const portFile = join(profile, 'DevToolsActivePort');
    const end = Date.now() + 8000;
    while (Date.now() < end && !existsSync(portFile) && proc.exitCode === null) await sleep(100);
    if (existsSync(portFile)) return { proc, port: readFileSync(portFile, 'utf8').trim().split('\n')[0] };
    try { proc.kill(); } catch { /* ignore */ }
  }
  throw new Error('no chrome');
}
class Cdp {
  constructor(url) { this.ws = new WebSocket(url); this.seq = 0; this.pending = new Map(); this.events = []; this.ws.on('message', (raw) => { const m = JSON.parse(raw.toString()); if (m.id !== undefined) { const p = this.pending.get(m.id); if (!p) return; this.pending.delete(m.id); if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result); } else if (m.method === 'Runtime.exceptionThrown') this.events.push(m.params.exceptionDetails?.exception?.description || m.params.exceptionDetails?.text); else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') this.events.push('console.error: ' + m.params.args.map((a) => a.value || a.description).join(' ')); }); }
  async open() { if (this.ws.readyState === WebSocket.OPEN) return; await new Promise((res, rej) => { this.ws.once('open', res); this.ws.once('error', rej); }); }
  send(method, params = {}) { const id = ++this.seq; this.ws.send(JSON.stringify({ id, method, params })); return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject })); }
  async eval(expr) { const r = await this.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('eval: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result?.value; }
  async waitFor(expr, timeout = 20000) { const end = Date.now() + timeout; while (Date.now() < end) { try { const v = await this.eval(expr); if (v) return v; } catch { /* page not ready */ } await sleep(120); } throw new Error('timeout: ' + expr); }
  async shot(path) { const r = await this.send('Page.captureScreenshot', { format: 'png' }); writeFileSync(path, Buffer.from(r.data, 'base64')); }
}

// Fake OpenAI-compatible provider
const requests = [];
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    if (req.url === '/v1/models') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ object: 'list', data: [
        { id: 'gpt-4o-mini', object: 'model', owned_by: 'openai' },
        { id: 'gpt-4o', object: 'model', owned_by: 'openai' },
        { id: 'gpt-4.1', object: 'model', owned_by: 'openai' },
      ] }));
      return;
    }
    if (req.url === '/v1/chat/completions') {
      const json = JSON.parse(body || '{}');
      requests.push(json);
      const hasToolResult = (json.messages || []).some((m) => m.role === 'tool');
      const userMessages = (json.messages || []).filter((m) => m.role === 'user');
      const lastUser = String(userMessages[userMessages.length - 1]?.content || '');
      if (lastUser.includes('[fail]')) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: { message: 'Invalid API key (smoke failure)' } }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
      const send = (obj) => res.write(`data: ${JSON.stringify(obj)}\n\n`);
      const model = json.model;
      if (lastUser.includes('[stall]')) {
        // Stream a little text and then hang until the client aborts or the
        // server test tears the mock down.
        send({ model, choices: [{ index: 0, delta: { role: 'assistant', content: 'Working on it' } }] });
        const timer = setInterval(() => {
          if (!res.writableEnded) res.write(': keep-alive\n\n');
        }, 1500);
        timer.unref?.();
        res.on('close', () => clearInterval(timer));
        return;
      }
      if (!hasToolResult && !lastUser.includes('Create hello.md')) {
        send({ model, choices: [{ index: 0, delta: { content: 'Recovered after stop and error.' } }] });
        send({ model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
        send({ model, choices: [], usage: { prompt_tokens: 90, completion_tokens: 8, total_tokens: 98 } });
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }
      if (!hasToolResult) {
        send({ model, choices: [{ index: 0, delta: { role: 'assistant', reasoning_content: 'I should create the file the user asked for. ' } }] });
        send({ model, choices: [{ index: 0, delta: { reasoning_content: 'Using write_file keeps it inside the project.' } }] });
        const args = JSON.stringify({ path: 'hello.md', content: '# Hello from Mugil\n\nCreated on your Android workspace.\n\n- Chat\n- Diff\n- Tokens\n' });
        for (let i = 0; i < args.length; i += 12) {
          const tc = i === 0
            ? { index: 0, id: 'call_1', type: 'function', function: { name: 'write_file', arguments: args.slice(0, 12) } }
            : { index: 0, function: { arguments: args.slice(i, i + 12) } };
          send({ model, choices: [{ index: 0, delta: { tool_calls: [tc] } }] });
        }
        send({ model, choices: [{ index: 0, delta: {}, finish_reason: 'tool_calls' }] });
        send({ model, choices: [], usage: { prompt_tokens: 320, completion_tokens: 40, total_tokens: 360, prompt_tokens_details: { cached_tokens: 0 } } });
        res.write('data: [DONE]\n\n');
        res.end();
        return;
      }
      const chunks = ['# Created `hello.md`\n\n', 'I added a small greeting file with **three** sections to review.\n\n', '```ts\n', 'export const hello = "Android";\n', '```\n\n', '- Chat stays in sync\n', '- Changes are reviewable\n', '- Tokens are visible'];
      for (const c of chunks) send({ model, choices: [{ index: 0, delta: { content: c } }] });
      send({ model, choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] });
      send({ model, choices: [], usage: { prompt_tokens: 1800, completion_tokens: 140, total_tokens: 1940, prompt_tokens_details: { cached_tokens: 1200 } } });
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    }
    res.writeHead(404); res.end('not found');
  });
});
await new Promise((r) => mock.listen(0, '127.0.0.1', r));
const mockPort = mock.address().port;

const tmp = mkdtempSync(join(tmpdir(), 'mugil-chat-dev-'));
const home = join(tmp, 'home');
const projects = join(home, 'projects');
const wsDir = join(projects, 'pocket-app');
mkdirSync(wsDir, { recursive: true });
const oldCwd = process.cwd();
process.env.MUGIL_IDE_PROFILE = 'mobile';
process.env.MUGIL_IDE_PROJECTS_DIR = projects;
process.env.HOME = home;
process.env.USERPROFILE = home;
process.env.MUGIL_IDE_CACHE_DIR = join(home, '.cache', 'mugil-ide');
process.env.MUGIL_IDE_CONFIG_DIR = join(home, '.config', 'mugil-ide');
process.env.MUGIL_IDE_LOCAL_ONLY = '1';
process.env.MUGIL_IDE_TOPOLOGY = 'cloud-only';
process.env.MUGIL_IDE_MODEL = 'gpt-4o-mini';
process.env.AI_PROVIDER = 'openai';
process.env.OPENAI_API_KEY = 'sk-test-mobile-smoke-key';
process.env.OPENAI_BASE_URL = `http://127.0.0.1:${mockPort}/v1`;
process.env.MUGIL_IDE_ENABLE_EXA = '0';
process.env.MUGIL_IDE_ENABLE_LSP = '0';
process.chdir(wsDir);
const engine = createEngine(loadConfig());
const server = await startIdeServer({ engine, port: 0, remote: false, model: 'gpt-4o-mini' });
const chrome = await launchChrome(findChrome());
const target = await fetch(`http://127.0.0.1:${chrome.port}/json/new?about:blank`, { method: 'PUT' }).then((r) => r.json());
const cdp = new Cdp(target.webSocketDebuggerUrl);
await cdp.open();
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
const outDir = join(tmp, 'shots');
mkdirSync(outDir, { recursive: true });
try {
  await cdp.send('Page.navigate', { url: server.url + '/m?token=' + server.token });
  await cdp.waitFor('window.__mugilMobile && window.__mugilMobile.state.connected && window.__mugilMobile.state.keysLoaded && window.__mugilMobile.state.version', 20000);
  await sleep(500);
  console.log('READY', await cdp.eval(`({model: state.model, provider: state.provider, keys: state.keys.filter(k=>k.isConfigured).map(k=>k.id), sheet: state.sheetStack.map(s=>s.name), version: state.version})`.replace(/state\./g, 'window.__mugilMobile.state.')));
  await cdp.shot(join(outDir, '01-empty-ready.png'));
  // open models
  await cdp.eval(`document.getElementById('model-btn').click()`);
  await cdp.waitFor(`document.querySelectorAll('[data-model-id]').length >= 3`, 15000);
  await sleep(300);
  await cdp.shot(join(outDir, '02-models.png'));
  console.log('MODELS', await cdp.eval(`Array.from(document.querySelectorAll('[data-model-id]')).map(e=>e.getAttribute('data-model-id'))`));
  await cdp.eval(`document.querySelector('[data-model-id="gpt-4o"]').click()`);
  await sleep(700);
  console.log('MODEL PICKED', await cdp.eval(`({model: window.__mugilMobile.state.model, name: document.getElementById('model-name').textContent, sheetOpen: !document.getElementById('sheet-backdrop').hidden})`));
  // send chat
  await cdp.eval(`(() => { const i = document.getElementById('composer-input'); i.value = 'Create hello.md with a friendly greeting'; i.dispatchEvent(new Event('input', {bubbles:true})); document.getElementById('send-btn').click(); })()`);
  await cdp.waitFor(`!document.getElementById('modal-backdrop').hidden`, 15000);
  await sleep(300);
  await cdp.shot(join(outDir, '03-approval.png'));
  console.log('APPROVAL', await cdp.eval(`document.getElementById('modal').innerText.slice(0,200)`));
  await cdp.eval(`document.querySelector('[data-prompt-allow]').click()`);
  await cdp.waitFor(`window.__mugilMobile.state.turns.length === 1 && !window.__mugilMobile.state.busy`, 25000);
  await sleep(900);
  await cdp.shot(join(outDir, '04-chat-done.png'));
  console.log('AFTER TURN', await cdp.eval(`({turns: window.__mugilMobile.state.turns.length, tokens: window.__mugilMobile.state.stats.totalTokens, pill: document.getElementById('token-total').textContent, diffs: window.__mugilMobile.state.diffs.map(d=>d.rel), files: window.__mugilMobile.state.files.map(f=>f.path), tool: document.querySelector('.tool-card')?.className, md: document.querySelector('.md-body')?.innerText.slice(0,120)})`));
  // diff panel
  await cdp.eval(`document.getElementById('rail-diff').click()`);
  await sleep(700);
  await cdp.shot(join(outDir, '05-diff-list.png'));
  await cdp.eval(`document.querySelector('[data-diff]').click()`);
  await sleep(500);
  await cdp.shot(join(outDir, '06-diff-detail.png'));
  console.log('DIFF', await cdp.eval(`({head: document.getElementById('panel-head').innerText, hunks: document.querySelectorAll('[data-revert-hunk]').length, lines: document.querySelectorAll('.diff-line').length})`));
  await cdp.eval(`document.getElementById('rail-diff').click()`);
  // tokens
  await cdp.eval(`document.getElementById('token-btn').click()`);
  await sleep(800);
  await cdp.shot(join(outDir, '07-tokens.png'));
  console.log('TOKENS SHEET', await cdp.eval(`document.querySelector('.token-hero').innerText.replace(/\\n/g,' | ')`));
  await cdp.eval(`window.__mugilMobile.closeSheet()`);
  // skills: rail button wiring, detail, install + uninstall
  await cdp.eval(`document.getElementById('rail-skills').click()`);
  await cdp.waitFor(`window.__mugilMobile.state.sheetStack.some(s => s.name === 'skills') && document.querySelector('[data-gallery-skill]')`, 15000);
  const skillId = await cdp.eval(`document.querySelector('[data-gallery-skill]').getAttribute('data-gallery-skill')`);
  await cdp.eval(`document.querySelector('[data-gallery-skill]').click()`);
  await cdp.waitFor(`document.querySelector('[data-skill-detail-act="install"]')`, 10000);
  await cdp.eval(`document.querySelector('[data-skill-detail-act="install"]').click()`);
  await cdp.waitFor(`window.__mugilMobile.state.skills.some(s => s.name === ${JSON.stringify(skillId)})`, 15000);
  await cdp.eval(`document.querySelector('[data-skill-detail-act="uninstall"]')?.click()`);
  await cdp.waitFor(`!window.__mugilMobile.state.skills.some(s => s.name === ${JSON.stringify(skillId)})`, 15000);
  await cdp.eval(`window.__mugilMobile.openSheet('menu')`);
  await sleep(350);
  const menuGithub = await cdp.eval(`Boolean(document.querySelector('[data-open-github]'))`);
  if (!menuGithub) throw new Error('GitHub link missing from menu');
  await cdp.shot(join(outDir, '08-menu.png'));
  await cdp.eval(`window.__mugilMobile.closeSheet()`);
  // light theme screenshot of the chat
  await cdp.eval(`document.documentElement.dataset.theme='light'`);
  await sleep(300);
  await cdp.shot(join(outDir, '08b-light.png'));
  await cdp.eval(`document.documentElement.dataset.theme='dark'`);
  // stall -> Stop -> UI must recover (not stay stuck with a live spinner)
  await cdp.eval(`(() => { const i = document.getElementById('composer-input'); i.value = '[stall] test stop'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('send-btn').click(); })()`);
  await cdp.waitFor(`window.__mugilMobile.state.live && window.__mugilMobile.state.live.text.includes('Working on it')`, 10000);
  await cdp.eval(`document.getElementById('stop-btn').click()`);
  await cdp.waitFor(`!window.__mugilMobile.state.busy && !window.__mugilMobile.state.live && !window.__mugilMobile.state.stopRequested && !window.__mugilMobile.state.stopSettleTimer`, 9000);
  await sleep(400);
  const stopInfo = await cdp.eval(`({ activityHidden: document.getElementById('activity-line').hidden, sendVisible: !document.getElementById('send-btn').hidden, turns: window.__mugilMobile.state.turns.length, connected: window.__mugilMobile.state.connected })`);
  if (!stopInfo.activityHidden || !stopInfo.sendVisible) throw new Error('Stop UI did not reset: ' + JSON.stringify(stopInfo));
  // provider error -> visible error bubble, spinner clears, next prompt still works
  await cdp.eval(`(() => { const i = document.getElementById('composer-input'); i.value = '[fail] trigger error'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('send-btn').click(); })()`);
  await cdp.waitFor(`!document.getElementById('live-error').hidden`, 10000);
  await cdp.waitFor(`!window.__mugilMobile.state.busy`, 8000);
  await sleep(400);
  const errorInfo = await cdp.eval(`({ text: document.getElementById('live-error').textContent, activityHidden: document.getElementById('activity-line').hidden, turns: window.__mugilMobile.state.turns.length })`);
  if (!/Invalid API key|401|error/i.test(errorInfo.text)) throw new Error('Error was not surfaced: ' + JSON.stringify(errorInfo));
  if (!errorInfo.activityHidden) throw new Error('Spinner stuck after error: ' + JSON.stringify(errorInfo));
  await cdp.shot(join(outDir, '08c-error.png'));
  await cdp.eval(`(() => { const i = document.getElementById('composer-input'); i.value = 'Say recovered'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('send-btn').click(); })()`);
  await cdp.waitFor(`window.__mugilMobile.state.turns.length === 2 && !window.__mugilMobile.state.busy && !window.__mugilMobile.state.live`, 15000);
  const recoveryInfo = await cdp.eval(`({ turns: window.__mugilMobile.state.turns.length, last: window.__mugilMobile.state.turns[1].response.slice(0, 60), connected: window.__mugilMobile.state.connected, activityHidden: document.getElementById('activity-line').hidden })`);
  if (!/Recovered/.test(recoveryInfo.last) || !recoveryInfo.activityHidden) throw new Error('Recovery turn failed: ' + JSON.stringify(recoveryInfo));
  console.log('STOP/ERROR/RECOVERY', JSON.stringify({ stopInfo, errorInfo, recoveryInfo }));
  // custom provider via API keys UI: Base URL + optional key + model ID
  await cdp.eval(`window.__mugilMobile.openSheet('keys')`);
  await cdp.waitFor(`Boolean(document.querySelector('[data-provider-toggle="custom"]'))`, 15000);
  await cdp.eval(`document.querySelector('[data-provider-toggle="custom"]').click()`);
  await cdp.waitFor(`Boolean(document.getElementById('base-input-custom'))`, 6000);
  const preSave = await cdp.eval(`({ custom: window.__mugilMobile.state.keys.filter(k => k.isConfigured).map(k => k.id), model: window.__mugilMobile.state.model, sheet: window.__mugilMobile.state.sheetStack.map(s => s.name) })`);
  await cdp.eval(`(() => {
    document.getElementById('key-input-custom').value = 'sk-custom-smoke';
    document.getElementById('base-input-custom').value = ${JSON.stringify(`http://127.0.0.1:${mockPort}/v1`)};
    document.getElementById('model-input-custom').value = 'custom-model';
    document.querySelector('[data-key-save="custom"]').click();
  })()`);
  await cdp.waitFor(`window.__mugilMobile.state.provider === 'custom' && window.__mugilMobile.state.model === 'custom-model'`, 15000);
  const postSave = await cdp.eval(`({ sheet: window.__mugilMobile.state.sheetStack.map(s => s.name), model: window.__mugilMobile.state.model, provider: window.__mugilMobile.state.provider, keys: window.__mugilMobile.state.keys.filter(k => k.isConfigured).map(k => k.id) })`);
  console.log('CUSTOM SAVE', JSON.stringify({ preSave, postSave }));
  await cdp.eval(`window.__mugilMobile.closeSheet()`);
  await cdp.eval(`(() => { const i = document.getElementById('composer-input'); i.value = 'Hello from custom provider'; i.dispatchEvent(new Event('input', { bubbles: true })); document.getElementById('send-btn').click(); })()`);
  await cdp.waitFor(`window.__mugilMobile.state.turns.length === 3 && !window.__mugilMobile.state.busy && !window.__mugilMobile.state.live`, 15000);
  const customInfo = await cdp.eval(`({ provider: window.__mugilMobile.state.provider, model: window.__mugilMobile.state.model, last: window.__mugilMobile.state.turns[2].response.slice(0, 40), baseUrl: (window.__mugilMobile.state.keys.find(k => k.id === 'custom') || {}).baseUrl })`);
  if (!/Recovered/.test(customInfo.last) || customInfo.baseUrl !== `http://127.0.0.1:${mockPort}/v1`) throw new Error('Custom provider turn failed: ' + JSON.stringify(customInfo));
  console.log('CUSTOM PROVIDER', JSON.stringify(customInfo));
  // reload for persistence
  await sleep(1000);
  await cdp.send('Page.reload');
  await cdp.waitFor(`window.__mugilMobile && window.__mugilMobile.state.connected && window.__mugilMobile.state.turns.length === 3`, 20000);
  await sleep(800);
  await cdp.shot(join(outDir, '09-restored.png'));
  console.log('RESTORED', await cdp.eval(`({turns: window.__mugilMobile.state.turns.length, tokens: window.__mugilMobile.state.stats.totalTokens, pill: document.getElementById('token-total').textContent, answer: document.querySelector('.md-body')?.innerText.slice(0,80), requests: ${JSON.stringify(requests.length)}})`));
  console.log('REQUESTS', requests.length, 'ERRORS', JSON.stringify(cdp.events));
  console.log('OUT', outDir);
} catch (err) {
  console.error('SMOKE FAILED:', err.message);
  console.error('PAGE', await cdp.eval(`document.body.innerText.slice(0,1200)`).catch(() => ''));
  await cdp.shot(join(outDir, '99-fail.png')).catch(() => {});
  process.exitCode = 1;
} finally {
  try { cdp.ws.close(); } catch { /* already closed */ }
  try { spawnSync('taskkill', ['/pid', String(chrome.proc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* already gone */ }
  await server.close();
  await engine.backend.close?.();
  mock.close();
  process.chdir(oldCwd);
  if (process.env.SMOKE_KEEP !== '1') { try { rmSync(tmp, { recursive: true, force: true }); } catch { /* ignore */ } }
  setTimeout(() => { process.exit(process.exitCode || 0); }, 1000);
}


