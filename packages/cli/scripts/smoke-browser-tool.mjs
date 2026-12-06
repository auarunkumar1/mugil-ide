#!/usr/bin/env node
/**
 * Browser Tool E2E Smoke — real HTTP webapp + real headless Chrome/Edge via CDP.
 *
 * Verifies BrowserSessionManager (open, snapshot, fill, click, autoclick crawl &
 * repeat modes, diagnostics capture, screenshot inside workspace, close).
 */
import * as http from 'node:http';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BrowserSessionManager, findBrowserExecutable } from '@mugil-ide/core';

function assertTrue(cond, label, detail) {
  if (!cond) {
    throw new Error(`${label} failed${detail !== undefined ? `: ${JSON.stringify(detail)}` : ''}`);
  }
}

async function main() {
  const exe = findBrowserExecutable();
  if (!exe) {
    console.error('No Chrome/Edge binary found. Set CHROME_PATH.');
    process.exit(2);
  }
  console.log(`Chrome: ${exe}`);

  const tmpWs = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-browser-smoke-'));
  const server = http.createServer((req, res) => {
    if (req.url === '/about') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><head><title>About</title></head><body><h1>About Page</h1></body></html>');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(`<!doctype html>
<html>
<head><title>Webapp Test Target</title></head>
<body>
  <h1 id="heading">Demo App</h1>
  <input id="name-input" type="text" placeholder="Enter name" />
  <button id="btn-inc" onclick="const c=document.getElementById('cnt'); c.textContent=String(Number(c.textContent)+1);">Inc</button>
  <span id="cnt">0</span>
  <button id="btn-greet" onclick="document.getElementById('greeting').textContent='Hi ' + document.getElementById('name-input').value;">Greet</button>
  <div id="greeting"></div>
  <a id="link-about" href="/about">About</a>
</body>
</html>`);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const frames = [];
  const states = [];
  const mgr = new BrowserSessionManager(tmpWs, undefined, {
    onFrame: (frame) => frames.push(frame),
    onState: (state) => states.push(state),
  });

  try {
    const openRes = JSON.parse(await mgr.run({ action: 'open', url: baseUrl }));
    assertTrue(openRes.ok && openRes.title === 'Webapp Test Target', 'open webapp', openRes);
    assertTrue(frames.length > 0, 'open emitted a Browser pane frame', { frames: frames.length });
    assertTrue(
      frames[frames.length - 1].dataUrl.startsWith('data:image/jpeg;base64,'),
      'frame is a JPEG data URL',
      { prefix: frames[frames.length - 1].dataUrl.slice(0, 32) },
    );
    assertTrue(
      states.some((s) => s.active && typeof s.url === 'string' && s.url.startsWith(baseUrl)),
      'state reports the live page',
      states,
    );

    const snapRes = JSON.parse(await mgr.run({ action: 'snapshot' }));
    assertTrue(snapRes.interactiveCount >= 4, 'snapshot finds interactive controls', snapRes);

    await mgr.run({ action: 'fill', selector: '#name-input', value: 'Mugil' });
    await mgr.run({ action: 'click', selector: '#btn-greet' });
    const evalGreet = JSON.parse(
      await mgr.run({ action: 'evaluate', script: 'document.getElementById("greeting").textContent' }),
    );
    assertTrue(evalGreet.value === 'Hi Mugil', 'fill + click updated greeting', evalGreet);

    const repeatRes = JSON.parse(
      await mgr.run({ action: 'autoclick', selector: '#btn-inc', repeat: 3, intervalMs: 25 }),
    );
    assertTrue(repeatRes.completed === 3, 'repeat autoclick 3 times', repeatRes);
    const cntEval = JSON.parse(
      await mgr.run({ action: 'evaluate', script: 'document.getElementById("cnt").textContent' }),
    );
    assertTrue(cntEval.value === '3', 'counter incremented to 3 by autoclick', cntEval);

    const crawlRes = JSON.parse(
      await mgr.run({ action: 'autoclick', intervalMs: 50, maxClicks: 4 }),
    );
    assertTrue(crawlRes.mode === 'crawl' && crawlRes.clickedCount >= 3, 'crawl autoclick visited controls', crawlRes);

    const framesBeforeShot = frames.length;
    const shotRes = JSON.parse(
      await mgr.run({ action: 'screenshot', path: 'artifacts/smoke.png' }),
    );
    const shotPath = path.join(tmpWs, 'artifacts', 'smoke.png');
    assertTrue(
      shotRes.ok && fs.existsSync(shotPath),
      'screenshot saved in workspace',
      shotRes,
    );
    const shotBytes = fs.readFileSync(shotPath);
    const pngMagic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const isPng = pngMagic.every((byte, i) => shotBytes[i] === byte);
    assertTrue(
      shotBytes.length > 100 && isPng,
      'screenshot is a real non-empty PNG',
      { bytes: shotBytes.length },
    );
    assertTrue(
      frames.length > framesBeforeShot,
      'screenshot also updates the Browser pane frame',
      { before: framesBeforeShot, after: frames.length },
    );

    const closeRes = JSON.parse(await mgr.run({ action: 'close' }));
    assertTrue(closeRes.closed, 'close browser session', closeRes);
    assertTrue(
      states[states.length - 1].active === false,
      'close emits an inactive Browser pane state',
      states[states.length - 1],
    );
    console.log('\nBrowser tool E2E smoke passed ✔');
  } finally {
    await mgr.close();
    server.close();
    fs.rmSync(tmpWs, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('\nBrowser tool smoke FAILED:', err.message);
  process.exit(1);
});
