#!/usr/bin/env node
/**
 * Browser smoke — Modern View (markdown + LaTeX + ANSI/OSC 8) and top bar.
 *
 * Boots the real web server + a real headless Chrome, drives the page over the
 * Chrome DevTools Protocol (raw `ws` — no new deps) and verifies:
 *
 *   1. A canned agent payload (SGR colours, OSC 8 citation, LaTeX, markdown,
 *      injected <script>) renders as real DOM: .katex, <strong>, <h2>, real
 *      <a href>, no `[]8;;` garbage and no script element.
 *   2. The header does not overlap at 1440 px and 1024 px (logo, badges and
 *      controls), and never scrolls horizontally.
 *   3. The gallery advertises `Skills Gallery (19)` and the Compliance filter
 *      yields exactly the two shipped skills.
 *
 * Usage:  npm run smoke:modern-view   (in packages/cli — builds first)
 *         or: node scripts/smoke-modern-view.mjs (after `npm run build`)
 *
 * Exit code 0 = all paths pass; non-zero = a path failed.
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

/** Minimal scripted engine (mirrors packages/cli/tests/server.test.ts). */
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
    env.LOCALAPPDATA
      ? join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
      : undefined,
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
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
    ],
    [
      '--headless',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--remote-debugging-port=0',
    ],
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
  onEvent(method, handler) {
    const list = this.eventHandlers.get(method) ?? [];
    list.push(handler);
    this.eventHandlers.set(method, list);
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
  /** Polls `expr` until truthy; returns its value. Throws on timeout. */
  async waitFor(expression, { timeout = 20000, interval = 150, label = expression } = {}) {
    const deadline = Date.now() + timeout;
    let lastErr;
    while (Date.now() < deadline) {
      try {
        const value = await this.evaluate(expression);
        if (value) return value;
      } catch (err) {
        lastErr = err; // navigation mid-flight etc. — keep polling
      }
      await sleep(interval);
    }
    throw new Error(
      `timed out waiting for: ${label}${lastErr ? ` (last error: ${lastErr.message})` : ''}`,
    );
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
  await cdp.send('Log.enable');
  await cdp.send('Network.enable');
  const diagnostics = { console: [], exceptions: [] };
  cdp.onEvent('Runtime.consoleAPICalled', (p) => {
    diagnostics.console.push(p.args.map((a) => a.value ?? a.description ?? '').join(' '));
  });
  cdp.onEvent('Runtime.exceptionThrown', (p) => {
    diagnostics.exceptions.push(
      p.exceptionDetails?.exception?.description ?? p.exceptionDetails?.text ?? 'unknown',
    );
  });
  cdp.onEvent('Log.entryAdded', (p) => {
    diagnostics.console.push(`[log:${p.entry.level}] ${p.entry.text}`);
  });
  return { cdp, diagnostics };
}

// ----------------------------------------------------------------- Smoke

function assertEq(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(
      `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function assertTrue(actual, label, detail) {
  if (!actual) {
    throw new Error(`${label} failed${detail === undefined ? '' : `: ${JSON.stringify(detail)}`}`);
  }
}

const HEADER_LAYOUT_PROBE = `(() => {
  const visible = (el) => el && el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().height > 0;
  const intersects = (a, b) => {
    const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
    const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
    return overlapX > 2 && overlapY > 2;
  };
  const label = (el) => el.id || (typeof el.className === 'string' ? el.className.split(' ')[0] : 'node');
  const row = document.querySelector('header > div:first-child');
  const header = document.querySelector('header');
  const logo = document.querySelector('.logo-container');
  const logoRect = logo.getBoundingClientRect();
  const badges = Array.from(logo.children).filter(visible);
  const controls = Array.from(document.querySelector('.controls').children).filter(visible);
  const problems = [];
  for (const b of badges) {
    const r = b.getBoundingClientRect();
    if (r.right > logoRect.right + 2 || r.bottom > logoRect.bottom + 2) {
      problems.push('badge overflows logo container: ' + label(b));
    }
  }
  const controlRects = controls.map((el) => ({ name: label(el), rect: el.getBoundingClientRect() }));
  for (const c of controlRects) {
    if (intersects(logoRect, c.rect)) problems.push('logo overlaps control: ' + c.name);
  }
  for (let i = 0; i < controlRects.length; i += 1) {
    for (let j = i + 1; j < controlRects.length; j += 1) {
      if (intersects(controlRects[i].rect, controlRects[j].rect)) {
        problems.push('controls overlap: ' + controlRects[i].name + ' / ' + controlRects[j].name);
      }
    }
  }
  return {
    problems,
    rowOverflow: row.scrollWidth - row.clientWidth,
    headerOverflow: header.scrollWidth - header.clientWidth,
    headerHeight: Math.round(header.getBoundingClientRect().height),
    metricsHidden: (() => {
      const el = document.getElementById('metrics-pill');
      return !el || getComputedStyle(el).display === 'none';
    })(),
    metricsWidth: (() => {
      const el = document.getElementById('metrics-pill');
      return el ? Math.round(el.getBoundingClientRect().width) : 0;
    })(),
  };
})()`;

async function runScenario() {
  const engine = scriptedEngine();
  const server = await startIdeServer({ engine, port: 0 });

  const chrome = await launchChrome(findChrome());
  const { cdp, diagnostics } = await connectPage(chrome.port);
  try {
    const pageUrl = server.tokenUrl;
    const htmlRes = await fetch(pageUrl);
    const htmlText = await htmlRes.text();
    if (htmlRes.status !== 200 || !htmlText.includes('id="chat-input"')) {
      throw new Error(`server did not serve the app HTML (${pageUrl}, status ${htmlRes.status})`);
    }
    for (const asset of [
      '/vendor/web/marked.min.js',
      '/vendor/web/katex.min.js',
      '/vendor/web/katex.min.css',
      '/vendor/web/modernView.js',
      '/vendor/web/fonts/KaTeX_Main-Regular.woff2',
    ]) {
      const res = await fetch(`${server.url}${asset}`);
      assertEq(res.status, 200, `vendor asset ${asset}`);
    }

    await cdp.send('Page.navigate', { url: pageUrl });
    await cdp.waitFor(
      `location.href.indexOf(${JSON.stringify(server.url)}) === 0 && ` +
        `typeof ws !== 'undefined' && ws.readyState === WebSocket.OPEN && ` +
        `typeof renderModernStreamChunk === 'function' && ` +
        `typeof MugilModernView !== 'undefined' && ` +
        `typeof marked !== 'undefined' && typeof katex !== 'undefined'`,
      { timeout: 30000, label: 'page WS + Modern View vendor scripts ready' },
    );

    // 1. Verify the CLI banner stays in the Raw Terminal buffer (not dumped
    //    into Modern View) and default side panes are collapsed for max chat width.
    await cdp.waitFor(
      `typeof rawAgentBuffer === 'string' && rawAgentBuffer.includes('Credited Modules')`,
      { timeout: 30000, label: 'connect banner buffered for Raw Terminal' },
    );
    const initialChrome = await cdp.evaluate(`(() => {
      const stream = document.getElementById('modern-chat-stream');
      const filesPane = document.getElementById('files-pane');
      const diffPane = document.getElementById('diff-pane');
      return {
        bannerInModern: stream.textContent.includes('Credited Modules'),
        hasEmptyState: document.getElementById('modern-empty-state') !== null,
        filesCollapsed: filesPane ? filesPane.classList.contains('collapsed') : false,
        diffCollapsed: diffPane ? diffPane.classList.contains('collapsed') : false,
      };
    })()`);
    assertTrue(!initialChrome.bannerInModern, 'CLI banner suppressed in Modern View', initialChrome);
    assertTrue(initialChrome.hasEmptyState, 'compact empty state visible on connect', initialChrome);
    assertTrue(initialChrome.filesCollapsed, 'files pane collapsed by default', initialChrome);
    assertTrue(initialChrome.diffCollapsed, 'diff pane collapsed by default', initialChrome);

    await cdp.evaluate(
      `document.getElementById('modern-chat-stream').innerHTML = ''; currentAssistantBubble = null; true`,
    );
    const payload = [
      '## Grounded answer',
      '',
      'A **bold** claim with a citation ',
      '\u001b]8;;https://example.com/paper\u001b\\[1]\u001b]8;;\u001b\\',
      ' and \u001b[32mgreen\u001b[0m text.',
      '',
      '\\[ n=\\frac{1}{2} \\]',
      '',
      '- first item',
      '- second item',
      '',
      '1. step one',
      '2. step two',
      '',
      '| Law | Statement |',
      '|---|---|',
      '| First | Inertia |',
      '| Second | F = ma |',
      '',
      '`inline code`',
      '',
      '```js',
      'const x = 1;',
      '```',
      '',
      '<script>window.__mvPwned = 1</script>',
    ].join('\n');
    // Assistant text is frame-batched now; flush before reading the DOM synchronously.
    await cdp.evaluate(`renderModernStreamChunk(${JSON.stringify(payload)}); if (typeof flushAssistantRender === 'function') flushAssistantRender(); true`);

    const dom = await cdp.evaluate(`(() => {
      const view = document.getElementById('modern-chat-stream');
      const html = view.innerHTML;
      return {
        hasGarbage: view.textContent.includes('[]8;;'),
        hasAnsiEscape: html.includes('\\u001b['),
        hasKatex: view.querySelector('.katex') !== null,
        hasFraction: view.querySelector('.katex .mfrac') !== null,
        hasStrong: view.querySelector('strong') !== null,
        hasH2: view.querySelector('h2') !== null,
        hasList: view.querySelector('ol') !== null && view.querySelector('ul') !== null,
        hasTable: view.querySelector('table') !== null,
        hasTh: view.querySelector('table th') !== null,
        hasCode: view.querySelector('pre code') !== null && view.querySelector('code') !== null,
        anchorHref: (view.querySelector('a') || {}).getAttribute ? view.querySelector('a').getAttribute('href') : null,
        scriptCount: view.querySelectorAll('script').length,
        pwned: typeof window.__mvPwned !== 'undefined',
      };
    })()`);
    assertTrue(!dom.hasGarbage, 'no []8;; garbage in Modern View', dom);
    assertTrue(!dom.hasAnsiEscape, 'no raw ESC bytes in Modern View', dom);
    assertTrue(dom.hasKatex, 'KaTeX element rendered', dom);
    assertTrue(dom.hasFraction, 'KaTeX fraction rendered', dom);
    assertTrue(dom.hasStrong, 'markdown <strong> rendered', dom);
    assertTrue(dom.hasH2, 'markdown <h2> rendered', dom);
    assertTrue(dom.hasList, 'markdown list rendered', dom);
    assertTrue(dom.hasTable, 'markdown table rendered', dom);
    assertTrue(dom.hasTh, 'markdown table header rendered', dom);
    assertTrue(dom.hasCode, 'markdown code rendered', dom);
    assertEq(dom.anchorHref, 'https://example.com/paper', 'OSC 8 citation is a real anchor');
    assertEq(dom.scriptCount, 0, 'injected model HTML created no <script>');
    assertEq(dom.pwned, false, 'injected model script did not execute');

    // 2. Header layout at two desktop widths.
    for (const width of [1440, 1024]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: false,
      });
      await sleep(300);
      const layout = await cdp.evaluate(HEADER_LAYOUT_PROBE);
      assertEq(
        layout.problems.length,
        0,
        `header has no overlapping elements at ${width}px (${layout.problems.join('; ')})`,
      );
      assertTrue(
        layout.rowOverflow <= 1,
        `header row does not scroll horizontally at ${width}px`,
        layout,
      );
      assertTrue(
        layout.headerOverflow <= 1,
        `header does not scroll horizontally at ${width}px`,
        layout,
      );
    }
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 390,
      height: 844,
      deviceScaleFactor: 1,
      mobile: true,
    });
    await sleep(300);
    const mobile = await cdp.evaluate(HEADER_LAYOUT_PROBE);
    assertEq(
      mobile.problems.length,
      0,
      `mobile header has no overlapping elements (${mobile.problems.join('; ')})`,
    );
    assertTrue(mobile.rowOverflow <= 1, 'mobile header row does not scroll horizontally', mobile);
    assertTrue(mobile.headerOverflow <= 1, 'mobile header does not scroll horizontally', mobile);
    assertTrue(mobile.headerHeight <= 48, 'mobile header stays single-line and compact', mobile);
    assertTrue(
      !mobile.metricsHidden && mobile.metricsWidth <= 132,
      'mobile header keeps a compact savings pill',
      mobile,
    );
    await cdp.send('Emulation.clearDeviceMetricsOverride');

    console.log('  ✓ Modern View: markdown, tables, KaTeX, OSC 8 anchors, XSS guard');
    console.log('  ✓ Header: single line, no overlap at 1440 / 1024 / 390 px');

    // 3. Gallery: total count + Compliance filter.
    await cdp.evaluate(`openExtensionsModal(); switchExtTab('gallery'); true`);
    await cdp.waitFor(
      `document.getElementById('exttab-gallery').textContent === 'Skills Gallery (19)'`,
      { timeout: 30000, label: 'gallery tab shows Skills Gallery (19)' },
    );
    await cdp.evaluate(`switchGalleryCategory('Compliance'); true`);
    const cards = await cdp.evaluate(`(() => {
      const list = document.getElementById('gallery-list');
      const items = Array.from(list.children).filter((el) => el.tagName === 'DIV' && el.querySelector('button'));
      return {
        count: items.length,
        text: list.textContent,
        thorndyke: list.textContent.includes('thorndyke'),
        sudarshan: list.textContent.includes('e-c-g-sudarshan'),
        chipActive: document.getElementById('cat-compliance').className.includes('btn-primary'),
      };
    })()`);
    assertEq(cards.count, 2, 'Compliance filter shows exactly 2 gallery cards');
    assertTrue(cards.thorndyke, 'thorndyke card present', cards);
    assertTrue(cards.sudarshan, 'e-c-g-sudarshan card present', cards);
    assertTrue(cards.chipActive, 'Compliance chip is active', cards);

    console.log('  ✓ Gallery: Skills Gallery (19), Compliance → 2 cards');

    // 4. Hamburger menu dropdown scrollbar on short desktop viewport (1280x480)
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 480,
      deviceScaleFactor: 1,
      mobile: false,
    });
    await sleep(200);
    await cdp.evaluate(`toggleMenuDropdown(); true`);
    const menuProbe = await cdp.evaluate(`(() => {
      const dd = document.getElementById('header-menu-dropdown');
      const rect = dd.getBoundingClientRect();
      const cs = getComputedStyle(dd);
      return {
        isOpen: dd.classList.contains('show'),
        overflowY: cs.overflowY,
        scrollHeight: dd.scrollHeight,
        clientHeight: dd.clientHeight,
        bottom: Math.round(rect.bottom),
        innerHeight: window.innerHeight,
      };
    })()`);
    assertTrue(menuProbe.isOpen, 'hamburger menu opens', menuProbe);
    assertEq(menuProbe.overflowY, 'auto', 'hamburger menu has vertical scrollbar (overflow-y: auto)');
    assertTrue(
      menuProbe.scrollHeight > menuProbe.clientHeight,
      'hamburger menu scrolls when taller than short viewport',
      menuProbe,
    );
    assertTrue(
      menuProbe.bottom <= menuProbe.innerHeight,
      'hamburger menu stays clamped inside viewport (not clipped off bottom)',
      menuProbe,
    );
    await cdp.evaluate(`closeMenuDropdown(); true`);
    await cdp.send('Emulation.clearDeviceMetricsOverride');
    console.log('  ✓ Hamburger Menu: scrollable, clamped within short viewport');

    // 5. Browser pane in the main pane: state + JPEG frame render next to Shell.
    await cdp.evaluate(`switchLeftTab('browser'); true`);
    await cdp.evaluate(`(() => {
      applyBrowserState({
        active: true,
        headless: true,
        url: 'http://localhost:3000/app',
        title: 'Demo App',
        diagnostics: { consoleErrors: 1, exceptions: 0, networkErrors: 2 },
        lastAction: 'open',
      });
      applyBrowserFrame({
        dataUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAP//2Q==',
        url: 'http://localhost:3000/app',
        title: 'Demo App',
        width: 800,
        height: 600,
        timestamp: Date.now(),
      });
      return true;
    })()`);
    const browserProbe = await cdp.evaluate(`(() => {
      const pane = document.getElementById('browser-view');
      const img = document.getElementById('browser-frame-img');
      return {
        tabActive: document.getElementById('tab-browser').className.includes('active'),
        display: getComputedStyle(pane).display,
        badge: document.getElementById('browser-mode-badge').textContent,
        title: document.getElementById('browser-page-title').textContent,
        diag: document.getElementById('browser-diag').textContent,
        imgDisplay: getComputedStyle(img).display,
        imgSrc: img.getAttribute('src') || '',
        urlValue: document.getElementById('browser-page-url').value,
        hasOpen: !!document.querySelector('button[onclick="openBrowserExternally()"]'),
        hasGo: !!document.querySelector('button[onclick="openBrowserUrl()"]'),
      };
    })()`);
    assertTrue(browserProbe.tabActive, 'Browser tab is active', browserProbe);
    assertEq(browserProbe.display, 'flex', 'Browser pane fills the main pane');
    assertEq(browserProbe.badge, 'HEADLESS', 'Browser badge shows HEADLESS');
    assertEq(browserProbe.title, 'Demo App', 'Browser title updates from state');
    assertTrue(
      browserProbe.diag.includes('Console 1') && browserProbe.diag.includes('Net 2'),
      'Browser diagnostics counts update',
      browserProbe,
    );
    assertEq(browserProbe.imgDisplay, 'block', 'Browser frame is visible');
    assertTrue(
      browserProbe.imgSrc.startsWith('data:image/jpeg;base64,'),
      'Browser frame is a JPEG data URL',
      browserProbe,
    );
    assertTrue(browserProbe.hasOpen, 'Browser Open externally button exists', browserProbe);
    assertTrue(browserProbe.urlValue === 'http://localhost:3000/app', 'Browser URL bar mirrors state', browserProbe);
    assertTrue(browserProbe.hasGo, 'Browser Go button exists', browserProbe);

    await cdp.evaluate(`(() => {
      applyBrowserState({
        active: false,
        headless: true,
        busy: true,
        lastAction: 'open',
        diagnostics: { consoleErrors: 0, exceptions: 0, networkErrors: 0 },
      });
      return true;
    })()`);
    const busyProbe = await cdp.evaluate(`(() => ({
      badge: document.getElementById('browser-mode-badge').textContent,
      status: document.getElementById('browser-status-text').textContent,
    }))()`);
    assertEq(busyProbe.badge, 'STARTING', 'Browser pane shows startup progress');
    assertTrue(busyProbe.status.includes('open'), 'Browser pane names the running action', busyProbe);

    await cdp.evaluate(`(() => {
      applyBrowserState({
        active: false,
        headless: true,
        busy: false,
        lastError: 'Error: no Chrome binary',
        diagnostics: { consoleErrors: 0, exceptions: 0, networkErrors: 0 },
      });
      return true;
    })()`);
    const errorProbe = await cdp.evaluate(`(() => ({
      badge: document.getElementById('browser-mode-badge').textContent,
      status: document.getElementById('browser-status-text').textContent,
    }))()`);
    assertEq(errorProbe.badge, 'ERROR', 'Browser pane surfaces launch errors');
    assertTrue(errorProbe.status.includes('no Chrome binary'), 'Browser pane shows the failure reason', errorProbe);

    await cdp.evaluate(`switchLeftTab('agent'); true`);
    console.log('  ✓ Browser pane: state + JPEG frame render in the main pane');

    // 6. Responsive Modern View + lazy Raw Terminal + sticky scroll.
    const wideMd = [
      '| Col 1 | Col 2 | Col 3 | Col 4 | Col 5 | Col 6 |',
      '|---|---|---|---|---|---|',
      '| ' + 'wide content '.repeat(8) + '| ... | ... | ... | ... | ... |',
      '',
      '```js',
      'const veryLong = "' + 'x'.repeat(220) + '";',
      '```',
    ].join('\n');
    const wideJson = JSON.stringify(wideMd);

    const rawBefore = await cdp.evaluate(`typeof agentTerm`);
    assertEq(rawBefore, 'undefined', 'Raw Terminal is lazy until opened');
    await cdp.evaluate(`switchAgentViewMode('terminal'); true`);
    await sleep(250);
    const rawProbe = await cdp.evaluate(`(() => ({
      initialized: typeof agentTerm !== 'undefined' && !!agentTerm,
      xterm: !!document.querySelector('#agent-view .xterm'),
    }))()`);
    assertTrue(rawProbe.initialized && rawProbe.xterm, 'Raw Terminal initializes on demand', rawProbe);
    await cdp.evaluate(`switchAgentViewMode('modern'); true`);

    for (const width of [320, 390, 768, 1024, 1440, 1920]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width <= 768,
      });
      await sleep(120);
      await cdp.evaluate(`(() => {
        switchLeftTab('agent');
        switchAgentViewMode('modern');
        const old = document.getElementById('smoke-responsive-bubble');
        if (old) old.remove();
        const bubble = document.createElement('div');
        bubble.className = 'chat-bubble assistant';
        bubble.id = 'smoke-responsive-bubble';
        bubble.innerHTML = '<div class="chat-bubble-content md-body"></div>';
        document.getElementById('modern-chat-stream').appendChild(bubble);
        bubble.querySelector('.chat-bubble-content').innerHTML = MugilModernView.render(${wideJson});
        return true;
      })()`);
      const probe = await cdp.evaluate(`(() => {
        const bubble = document.getElementById('smoke-responsive-bubble');
        const wrap = bubble.querySelector('.md-table-scroll');
        const pre = bubble.querySelector('pre');
        return {
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          wrapper: !!wrap,
          table: !!(wrap && wrap.querySelector('table')),
          tableScrolls: !!wrap && wrap.scrollWidth > wrap.clientWidth,
          codeScrolls: !!pre && pre.scrollWidth > pre.clientWidth,
          font: parseFloat(getComputedStyle(bubble).fontSize),
        };
      })()`);
      assertTrue(probe.wrapper && probe.table, width + 'px: table wrapper + table render', probe);
      assertTrue(probe.docOverflow <= 1, width + 'px: no page-level horizontal overflow', probe);
      assertTrue(probe.font >= 13, width + 'px: readable chat font', probe);
      if (width <= 768) {
        assertTrue(probe.tableScrolls, width + 'px: wide table scrolls inside wrapper', probe);
        assertTrue(probe.codeScrolls, width + 'px: long code line scrolls inside pre', probe);
      }
    }
    await cdp.send('Emulation.clearDeviceMetricsOverride');

    // 7. Attachments upload to the workspace and render as removable chips.
    const attachmentProbe = await cdp.evaluate(`(async () => {
      const file = new File(['# Smoke\\n\\nAttachment body'], 'smoke-notes.md', { type: 'text/markdown' });
      const canvas = document.createElement('canvas');
      canvas.width = 8;
      canvas.height = 8;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#e33';
      ctx.fillRect(0, 0, 8, 8);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      const imageFile = new File([blob], 'pixel.png', { type: 'image/png' });
      handleAttachmentFiles([file, imageFile]);
      const deadline = Date.now() + 8000;
      while (Date.now() < deadline && pendingAttachments.some((a) => a.status === 'preparing' || a.status === 'uploading')) {
        await new Promise((resolve) => setTimeout(resolve, 60));
      }
      const atts = pendingAttachments.slice();
      const chips = Array.from(document.querySelectorAll('.attachment-chip'));
      const fileInput = document.getElementById('chat-file-input');
      return {
        statuses: atts.map((a) => a.status),
        kinds: atts.map((a) => a.kind),
        names: chips.map((chip) => chip.querySelector('.attachment-chip-name').textContent),
        chipCount: chips.length,
        imageChips: chips.filter((chip) => !!chip.querySelector('img')).length,
        hasButton: !!document.getElementById('attach-btn'),
        accept: fileInput ? fileInput.accept : '',
        paths: atts.map((a) => a.path),
        ids: atts.map((a) => a.id),
      };
    })()`);
    assertTrue(attachmentProbe.hasButton, 'attachment button is rendered', attachmentProbe);
    assertTrue(attachmentProbe.accept.includes('image/png'), 'file input accepts images', attachmentProbe);
    assertTrue(
      attachmentProbe.accept.includes('.pdf') && attachmentProbe.accept.includes('.docx'),
      'file input accepts PDF/DOCX',
      attachmentProbe,
    );
    assertEq(attachmentProbe.statuses.join(','), 'ready,ready', 'text + image attachments upload');
    assertEq(attachmentProbe.kinds.join(','), 'document,image', 'attachment kinds are detected');
    assertEq(attachmentProbe.chipCount, 2, 'attachment chips render');
    assertEq(attachmentProbe.imageChips, 1, 'image attachment shows a preview thumbnail');
    assertTrue(attachmentProbe.names.includes('smoke-notes.md'), 'attachment chip shows the filename', attachmentProbe);
    assertTrue(
      attachmentProbe.paths.every((p) => p.startsWith('.mugil/attachments/')),
      'attachments are stored under .mugil',
      attachmentProbe,
    );
    await cdp.evaluate(`(() => { while (pendingAttachments.length) removePendingAttachment(0); return true; })()`);
    const attachmentRemoved = await cdp.evaluate(`document.querySelectorAll('.attachment-chip').length`);
    assertEq(attachmentRemoved, 0, 'attachment chips can be removed');
    for (const id of attachmentProbe.ids) {
      if (id) {
        rmSync(join(process.cwd(), '.mugil', 'attachments', id), {
          recursive: true,
          force: true,
        });
      }
    }
    console.log('  ✓ Attachments: image + document upload, chip preview, remove');

    // 8. Tool calls render as collapsed grey cards.
    await cdp.evaluate(`renderModernStreamChunk('⚡ Tool Call: run_command(cmd: "npm test")'); true`);
    const toolProbe = await cdp.evaluate(`(() => {
      const cards = document.querySelectorAll('.tool-call-card');
      const card = cards[cards.length - 1];
      return {
        count: cards.length,
        open: !!card.open,
        name: card.querySelector('.tool-name')?.textContent || '',
        args: card.querySelector('.tool-args')?.textContent || '',
        bg: getComputedStyle(card).backgroundColor,
      };
    })()`);
    assertTrue(toolProbe.count >= 1, 'tool call card renders', toolProbe);
    assertEq(toolProbe.name, 'run_command', 'tool call card names the tool');
    assertTrue(toolProbe.args.includes('npm test'), 'tool call card shows arguments', toolProbe);
    assertEq(toolProbe.open, false, 'tool call card is minimized by default');
    assertTrue(toolProbe.bg !== 'rgba(0, 0, 0, 0)', 'tool call card has a grey surface', toolProbe);

    await cdp.evaluate(`renderModernStreamChunk('✓ Tool Result: tests passed'); true`);
    const toolResultProbe = await cdp.evaluate(`(() => {
      const cards = document.querySelectorAll('.tool-call-card');
      const card = cards[cards.length - 1];
      return {
        status: card.querySelector('.tool-status')?.textContent || '',
        result: card.querySelector('.tool-result')?.textContent || '',
        open: !!card.open,
      };
    })()`);
    assertEq(toolResultProbe.status, '✓', 'tool result updates status');
    assertTrue(toolResultProbe.result.includes('tests passed'), 'tool result is stored in the card', toolResultProbe);
    assertEq(toolResultProbe.open, false, 'tool result card stays minimized');
    console.log('  ✓ Tool calls: collapsed grey cards with result updates');

    // 9. turn_complete must replace the terminal-formatted stream with the raw
    // response, so tables rendered by the terminal formatter are corrected.
    const finalRenderProbe = await cdp.evaluate(`(() => {
      const stream = document.getElementById('modern-chat-stream');
      const bubble = document.createElement('div');
      bubble.className = 'chat-bubble assistant';
      bubble.innerHTML = '<div class="chat-bubble-content md-body"><pre>| Library | Declared | Installed |\\n|---|---|---|\\n| x | ^1 | 1 |</pre></div>';
      stream.appendChild(bubble);
      currentAssistantBubble = bubble;
      renderFinalAssistantResponse({
        response: '| Library | Declared | Installed |\\n|---|---|---|\\n| x | ^1 | 1 |',
      });
      const last = stream.querySelectorAll('.chat-bubble.assistant');
      const target = last[last.length - 1];
      return {
        tables: target.querySelectorAll('.md-table-scroll table').length,
        pre: target.querySelectorAll('pre').length,
        raw: target.textContent.includes('| Library | Declared | Installed |'),
      };
    })()`);
    assertEq(finalRenderProbe.tables, 1, 'turn_complete renders the raw response table');
    assertEq(finalRenderProbe.pre, 0, 'turn_complete removes the terminal pre block');
    assertEq(finalRenderProbe.raw, false, 'turn_complete removes literal pipe text');
    console.log('  ✓ turn_complete: raw response replaces terminal-formatted tables');

    const sticky = await cdp.evaluate(`(() => {
      const v = document.getElementById('modern-agent-view');
      const pill = document.getElementById('scroll-bottom-pill');
      scrollModernToBottom();
      v.scrollTop = Math.max(0, v.scrollHeight - v.clientHeight - 200);
      const before = v.scrollTop;
      currentAssistantBubble = null;
      appendAssistantText('\\n\\nsticky ' + 'line '.repeat(40));
      if (typeof flushAssistantRender === 'function') flushAssistantRender();
      return { before, after: v.scrollTop, pill: pill.style.display };
    })()`);
    assertTrue(sticky.after === sticky.before, 'sticky scroll keeps a scrolled-up viewport in place', sticky);
    assertEq(sticky.pill, 'block', 'new-output pill appears when scrolled up');
    await cdp.evaluate(`scrollModernToBottom(); true`);
    console.log('  ✓ Responsive chat: 320–1920, tables/code scroll, lazy Raw, sticky scroll');

    // 10. Workspace changes clear stale transcript and attachment state.
    const resetProbe = await cdp.evaluate(`(() => {
      const stream = document.getElementById('modern-chat-stream');
      const bubble = document.createElement('div');
      bubble.className = 'chat-bubble assistant';
      bubble.textContent = 'stale workspace A answer';
      stream.appendChild(bubble);
      sessionTurns = [{ id: 99 }];
      pendingAttachments = [{ name: 'stale.md', status: 'ready' }];
      renderAttachmentChips();
      resetModernWorkspaceView();
      return {
        chat: stream.querySelectorAll('.chat-bubble, .tool-call-card').length,
        hasEmptyState: document.getElementById('modern-empty-state') !== null,
        chips: document.querySelectorAll('.attachment-chip').length,
        turns: sessionTurns.length,
      };
    })()`);
    assertEq(resetProbe.chat, 0, 'workspace change clears the chat transcript');
    assertTrue(resetProbe.hasEmptyState, 'workspace change restores compact empty state', resetProbe);
    assertEq(resetProbe.chips, 0, 'workspace change clears pending attachments');
    assertEq(resetProbe.turns, 0, 'workspace change clears turn state');
    console.log('  ✓ Workspace changes clear stale chat and attachments');

    const rendererErrors = diagnostics.exceptions.filter((e) =>
      /MugilModernView|katex|marked|renderModernStreamChunk/.test(e),
    );
    assertEq(rendererErrors.length, 0, `no renderer exceptions (${rendererErrors.join(' | ')})`);
  } catch (err) {
    if (process.env.MUGIL_SMOKE_DEBUG) {
      const safeEval = async (expr) => {
        try {
          return await cdp.evaluate(expr);
        } catch (e) {
          return `(eval failed: ${e.message})`;
        }
      };
      console.error(
        'DEBUG modern chat HTML:',
        await safeEval(`document.getElementById('modern-chat-stream').innerHTML.slice(0, 3000)`),
      );
      console.error('DEBUG console/exceptions:', JSON.stringify(diagnostics.console, null, 2));
      console.error('DEBUG exceptions:', JSON.stringify(diagnostics.exceptions, null, 2));
    }
    throw err;
  } finally {
    cdp.close();
    killChrome(chrome.proc, chrome.profile);
    await server.close();
    await engine.backend.close();
  }
}

async function main() {
  // Sandbox: never read the developer's real sessions or keys.
  const sandbox = mkdtempSync(join(tmpdir(), 'mugil-smoke-env-'));
  process.env.MUGIL_IDE_CACHE_DIR = join(sandbox, 'cache');
  process.env.MUGIL_IDE_ENV_FILE = join(sandbox, 'user.env');

  const chromePath = findChrome();
  if (!chromePath) {
    console.error('No Chrome found. Install Chrome or set CHROME_PATH.');
    process.exit(2);
  }
  console.log(`Chrome: ${chromePath}`);
  console.log('Smoke: Modern View + top bar (real browser)\n');

  await runScenario();
  console.log('\nAll modern-view smoke paths passed ✔');
}

main().then(
  () => process.exit(0),
  (err) => {
    console.error('\nSmoke FAILED:', err.message);
    process.exit(1);
  },
);
