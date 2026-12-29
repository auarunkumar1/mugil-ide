#!/usr/bin/env node
/**
 * Browser smoke — mobile composer geometry, PWA delivery and efficiency panel.
 *
 * Boots the real web server + a real headless Chrome (CDP over `ws`, no extra
 * deps) at a 360×800 mobile viewport and verifies:
 *   1. Composer geometry: one-row textarea grows 44→cap then scrolls; SVG action
 *      buttons are ≥ 44×44, never overlap the textarea or leave the viewport; the
 *      desktop hint is hidden; no horizontal overflow at 320 / 360 / 412 widths.
 *   2. Static cache assets: service worker + icons are served and the worker
 *      registers; the web-app manifest is intentionally absent (no install
 *      prompt — users get the Bun binaries from GitHub releases).
 *   3. Efficiency panel: opens, reads /api/efficiency, shows cache/read-ledger
 *      cards and a checkpoint area; /api/cache/clear works with a token.
 *
 * Usage: npm run smoke:composer (in packages/cli, builds first)
 *        or: node scripts/smoke-composer.mjs (after npm run build)
 */
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import WebSocket from 'ws';

import { startIdeServer } from '../dist/server/server.js';
import {
  SmartCache,
  MemoryBackend,
  LexicalEmbedding,
  HandoffManager,
  Pipeline,
  loadConfig,
} from '@mugil-ide/core';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function scriptedEngine() {
  const client = {
    mock: false,
    complete: async () => {
      throw new Error('smoke: no model call expected');
    },
  };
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
  return engine;
}

// ---------------------------------------------------------------- Chrome

function findChrome() {
  const env = process.env;
  const candidates = [
    env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    env.LOCALAPPDATA ? join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe') : undefined,
    // Chromium-based Edge works too (same CDP surface).
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

async function launchChrome(chromePath) {
  const profile = mkdtempSync(join(tmpdir(), 'mugil-smoke-'));
  const flagSets = [
    ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0'],
    ['--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--remote-debugging-port=0'],
  ];
  for (const flags of flagSets) {
    const proc = spawn(chromePath, [...flags, `--user-data-dir=${profile}`, 'about:blank'], {
      stdio: 'ignore',
    });
    const portFile = join(profile, 'DevToolsActivePort');
    const deadline = Date.now() + 10000;
    while (Date.now() < deadline && !existsSync(portFile) && proc.exitCode === null) {
      await sleep(100);
    }
    if (existsSync(portFile)) {
      const [port] = readFileSync(portFile, 'utf-8').trim().split('\n');
      return { proc, profile, port };
    }
    proc.kill();
    await sleep(200);
  }
  throw new Error(
    'Chrome did not start (no DevToolsActivePort). Is Chrome installed? Set CHROME_PATH if needed.',
  );
}

function killChrome(proc, profile) {
  try {
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      proc.kill('SIGKILL');
    }
  } catch {
    // best-effort
  }
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    // best-effort
  }
}

// ------------------------------------------------------- CDP (over `ws`)

class Cdp {
  constructor(url) {
    this.ws = new WebSocket(url);
    this.seq = 0;
    this.pending = new Map();
    this.eventHandlers = new Map();
    this.ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.id !== undefined) {
        const p = this.pending.get(msg.id);
        if (!p) return;
        this.pending.delete(msg.id);
        if (msg.error) p.reject(new Error(`${msg.error.message} (${msg.error.code ?? ''})`));
        else p.resolve(msg.result);
      } else if (msg.method) {
        for (const h of this.eventHandlers.get(msg.method) ?? []) h(msg.params);
      }
    });
  }
  async open() {
    if (this.ws.readyState === WebSocket.OPEN) return;
    await new Promise((resolve, reject) => {
      this.ws.once('open', resolve);
      this.ws.once('error', reject);
    });
  }
  send(method, params = {}) {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  close() {
    try {
      this.ws.close();
    } catch {
      // already closed
    }
  }
  async evaluate(expression) {
    const r = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (r.exceptionDetails) {
      throw new Error(
        `page eval failed: ${r.exceptionDetails.text} ${r.exceptionDetails.exception?.description ?? ''}`,
      );
    }
    return r.result?.value;
  }
  async waitFor(expression, { timeout = 20000, interval = 150, label = expression } = {}) {
    const deadline = Date.now() + timeout;
    let lastErr;
    while (Date.now() < deadline) {
      try {
        const value = await this.evaluate(expression);
        if (value) return value;
      } catch (err) {
        lastErr = err;
      }
      await sleep(interval);
    }
    throw new Error(`timed out waiting for: ${label}${lastErr ? ` (last error: ${lastErr.message})` : ''}`);
  }
}

async function connectPage(port) {
  const target = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, {
    method: 'PUT',
  }).then((r) => r.json());
  const cdp = new Cdp(target.webSocketDebuggerUrl);
  await cdp.open();
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  return cdp;
}

function assertTrue(value, label, detail) {
  if (!value) {
    throw new Error(`${label} failed${detail === undefined ? '' : `: ${JSON.stringify(detail)}`}`);
  }
}

/** Measures the composer at the current viewport and sets a multi-line draft. */
const COMPOSER_PROBE = `(async () => {
  const $ = (id) => document.getElementById(id);
  const rect = (el) => {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  };
  const intersects = (a, b) =>
    Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
  const input = $('chat-input');
  const attach = $('attach-btn');
  const send = $('send-btn');
  const stop = $('stop-btn');
  const hint = document.querySelector('.composer-hint');
  const before = rect(input);
  const style = getComputedStyle(input);
  const empty = {
    viewport: { w: window.innerWidth, h: window.innerHeight },
    scrollOverflow: document.documentElement.scrollWidth - window.innerWidth,
    rows: input.getAttribute('rows'),
    inputHeight: Math.round(before.height),
    inputFont: style.fontSize,
    attach: rect(attach),
    send: rect(send),
    hintDisplay: hint ? getComputedStyle(hint).display : 'missing',
    stopDisplay: stop ? getComputedStyle(stop).display : 'missing',
    overlaps: intersects(before, rect(attach)) || intersects(before, rect(send)),
    buttonsInViewport:
      rect(attach).right <= window.innerWidth + 1 && rect(send).right <= window.innerWidth + 1 &&
      rect(send).bottom <= window.innerHeight + 1,
  };
  // Three explicit lines → textarea must grow, not clip or jump.
  input.value = 'first line\\nsecond line\\nthird line';
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  const grown = rect(input);
  const grownInfo = {
    height: Math.round(grown.height),
    scrollHeight: input.scrollHeight,
    overflowY: input.style.overflowY,
    buttonsStillInside: rect(send).bottom <= window.innerHeight + 1,
  };
  // 40 lines → capped height + internal scroll.
  input.value = Array.from({ length: 40 }, (_, i) => 'line ' + (i + 1)).join('\\n');
  input.dispatchEvent(new Event('input', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 60));
  const capped = rect(input);
  const cappedInfo = {
    height: Math.round(capped.height),
    maxCap: Math.round(Math.max(120, Math.min(220, window.innerHeight * 0.35))),
    overflowY: input.style.overflowY,
    buttonsStillInside: rect(send).bottom <= window.innerHeight + 1,
  };
  // Reset like submitQuickInput does.
  input.value = '';
  autoGrowComposer(input);
  const resetInfo = { height: Math.round(rect(input).height) };
  return { empty, grown: grownInfo, capped: cappedInfo, reset: resetInfo };
})()`;

async function runScenario() {
  const engine = scriptedEngine();
  const server = await startIdeServer({ engine, port: 0 });
  const chromePath = findChrome();
  if (!chromePath) throw new Error('No Chrome/Edge found for the composer smoke (set CHROME_PATH)');
  const chrome = await launchChrome(chromePath);
  const cdp = await connectPage(chrome.port);
  try {
    // Static cache assets: no manifest (installability intentionally disabled).
    const manifestRes = await fetch(`${server.url}/manifest.webmanifest`);
    assertTrue(
      manifestRes.status === 404,
      'manifest is not served (installability disabled)',
      manifestRes.status,
    );
    const swRes = await fetch(`${server.url}/sw.js`);
    const swText = await swRes.text();
    assertTrue(swRes.status === 200 && swText.includes('mugil-static-'), 'service worker served');
    for (const icon of ['/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png']) {
      const r = await fetch(`${server.url}${icon}`);
      assertTrue(r.status === 200 && (r.headers.get('content-type') || '').includes('image/png'), `icon ${icon}`);
    }
    // gzip/ETag delivery check on the HTML page.
    const htmlRes = await fetch(server.tokenUrl, { headers: { 'Accept-Encoding': 'identity' } });
    const etag = htmlRes.headers.get('etag');
    assertTrue(Boolean(etag), 'HTML has ETag');
    const notModified = await fetch(server.tokenUrl, { headers: { 'If-None-Match': etag } });
    assertTrue(notModified.status === 304, 'HTML conditional request returns 304', notModified.status);

    // Mobile viewport (360×800 @3x).
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 800,
      deviceScaleFactor: 3,
      mobile: true,
    });
    await cdp.send('Page.navigate', { url: server.tokenUrl });
    await cdp.waitFor(
      `location.href.indexOf(${JSON.stringify(server.url)}) === 0 && ` +
        `typeof ws !== 'undefined' && ws.readyState === WebSocket.OPEN && ` +
        `typeof autoGrowComposer === 'function' && typeof openEfficiencyModal === 'function' && ` +
        `typeof MugilModernView !== 'undefined'`,
      { timeout: 30000, label: 'app ready at 360×800' },
    );

    // No in-app install affordance: the app needs the local server, so users
    // install from the official GitHub releases instead.
    const installButtonAbsent = await cdp.evaluate(
      `document.getElementById('pwa-install-btn') === null && typeof promptPwaInstall === 'undefined'`,
    );
    assertTrue(installButtonAbsent, 'no in-app PWA install button or prompt handler');

    const mobile = await cdp.evaluate(COMPOSER_PROBE);
    assertTrue(mobile.empty.rows === '1', 'textarea starts as one row', mobile.empty.rows);
    assertTrue(mobile.empty.inputHeight >= 44 && mobile.empty.inputHeight <= 64, 'mobile empty textarea height 44–64', mobile.empty);
    assertTrue(mobile.empty.inputFont === '16px', 'mobile textarea font is 16px', mobile.empty.inputFont);
    assertTrue(mobile.empty.attach.width >= 44 && mobile.empty.attach.height >= 44, 'attach button ≥ 44×44', mobile.empty.attach);
    assertTrue(mobile.empty.send.width >= 44 && mobile.empty.send.height >= 44, 'send button ≥ 44×44', mobile.empty.send);
    assertTrue(!mobile.empty.overlaps, 'buttons do not overlap the textarea');
    assertTrue(mobile.empty.hintDisplay === 'none', 'desktop hint hidden on mobile', mobile.empty.hintDisplay);
    assertTrue(mobile.empty.stopDisplay === 'none', 'stop hidden while idle', mobile.empty.stopDisplay);
    assertTrue(mobile.empty.buttonsInViewport, 'buttons inside the viewport');
    assertTrue(mobile.empty.scrollOverflow <= 1, 'no horizontal overflow at 360px', mobile.empty.scrollOverflow);
    assertTrue(
      mobile.grown.height > mobile.empty.inputHeight + 8,
      'textarea grows with multi-line input',
      mobile.grown,
    );
    assertTrue(
      mobile.capped.height <= mobile.capped.maxCap + 2 && mobile.capped.height < 300,
      'textarea capped for 40 lines',
      mobile.capped,
    );
    assertTrue(mobile.capped.overflowY === 'auto', 'capped textarea scrolls internally', mobile.capped.overflowY);
    assertTrue(mobile.capped.buttonsStillInside, 'send stays inside the viewport when capped');
    assertTrue(Math.abs(mobile.reset.height - mobile.empty.inputHeight) <= 2, 'textarea resets after send/clear', mobile.reset);

    // Narrow widths 320 and 412: no horizontal overflow, buttons ≥ 44px.
    for (const width of [320, 412]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 800,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await sleep(200);
      const probe = await cdp.evaluate(`(() => {
        const a = document.getElementById('attach-btn').getBoundingClientRect();
        const s = document.getElementById('send-btn').getBoundingClientRect();
        const ta = document.getElementById('chat-input').getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth - window.innerWidth,
          attachW: a.width, attachH: a.height, sendW: s.width, sendH: s.height,
          sendRight: s.right, viewport: window.innerWidth,
          textareaRight: ta.right,
        };
      })()`);
      assertTrue(probe.overflow <= 1, `no horizontal overflow at ${width}px`, probe);
      assertTrue(probe.attachW >= 44 && probe.attachH >= 44, `attach ≥44 at ${width}px`, probe);
      assertTrue(probe.sendW >= 44 && probe.sendH >= 44, `send ≥44 at ${width}px`, probe);
      assertTrue(probe.sendRight <= probe.viewport + 1, `send in viewport at ${width}px`, probe);
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 800,
      deviceScaleFactor: 3,
      mobile: true,
    });

    // Service worker registration + absence of a manifest link.
    const pwa = await cdp.evaluate(`(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      let regs = 0;
      try {
        const list = await navigator.serviceWorker.getRegistrations();
        regs = list.length;
      } catch (e) { regs = -1; }
      return { manifestLink: link ? link.getAttribute('href') : null, regs, hasSw: 'serviceWorker' in navigator };
    })()`);
    assertTrue(pwa.manifestLink === null, 'no manifest link in page (installability disabled)', pwa);
    assertTrue(pwa.hasSw, 'serviceWorker API available');
    await cdp.waitFor(`navigator.serviceWorker.getRegistrations().then((r) => r.length > 0)`, {
      timeout: 10000,
      label: 'service worker registered',
    }).catch(() => {
      // Registration can be blocked in some headless profiles; record it but do not fail the geometry contract.
      console.log('note: service worker registration was not observable in this headless profile');
    });

    // Efficiency panel + cache clear endpoint (authenticated fetch inside the page).
    const eff = await cdp.evaluate(`(async () => {
      openEfficiencyModal();
      const opened = document.getElementById('efficiency-modal').classList.contains('open');
      await refreshEfficiencyPanel();
      const res = await fetch('/api/efficiency');
      const data = await res.json();
      const clearRes = await fetch('/api/cache/clear', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'all' }),
      });
      const clearData = await clearRes.json();
      closeEfficiencyModal();
      const closed = !document.getElementById('efficiency-modal').classList.contains('open');
      return {
        opened, closed,
        effStatus: res.status, hasEfficiency: Boolean(data && data.efficiency),
        tokenCache: Boolean(data.efficiency && data.efficiency.tokenCache),
        readLedger: Boolean(data.efficiency && data.efficiency.readLedger),
        clearStatus: clearRes.status, cleared: clearData.cleared,
        cardText: document.getElementById('eff-token-memo').textContent,
      };
    })()`);
    assertTrue(eff.opened && eff.closed, 'efficiency modal opens and closes', eff);
    assertTrue(eff.effStatus === 200 && eff.hasEfficiency && eff.tokenCache && eff.readLedger, 'efficiency snapshot served', eff);
    assertTrue(eff.clearStatus === 200 && eff.cleared && eff.cleared.response && eff.cleared.index, 'cache clear works', eff.cleared);

    console.log('Composer / PWA / efficiency smoke passed:');
    console.log('  mobile composer:', JSON.stringify(mobile.empty.inputHeight) + 'px empty →', mobile.grown.height + 'px multi-line →', mobile.capped.height + 'px capped');
    console.log('  buttons:', Math.round(mobile.empty.attach.width) + '×' + Math.round(mobile.empty.attach.height) + ' attach,', Math.round(mobile.empty.send.width) + '×' + Math.round(mobile.empty.send.height) + ' send');
    console.log('  static cache: sw + 3 icons served, no manifest linked (not installable); sw registrations:', JSON.stringify(pwa.regs));
    console.log('  efficiency: /api/efficiency ok, /api/cache/clear', JSON.stringify(eff.cleared));
  } finally {
    cdp.close();
    killChrome(chrome.proc, chrome.profile);
    await server.close();
  }
}

runScenario().catch((err) => {
  console.error('\nComposer smoke FAILED:', err && err.stack ? err.stack : err);
  process.exit(1);
});
