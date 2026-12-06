/**
 * Zero-Dependency CDP Browser Testing Tool (with Autoclicking)
 * ============================================================
 * Controls Chrome / Chromium / Edge over the Chrome DevTools Protocol (CDP)
 * using Node's built-in `globalThis.WebSocket` (with a minimal RFC 6455 HTTP
 * upgrade fallback for Node 20–21), requiring zero external dependencies.
 *
 * Designed for testing websites and local/remote webapps:
 *   - Navigate, snapshot interactive DOM controls, click, fill, select, press keys
 *   - Capture live JS exceptions, console errors, and HTTP 4xx/5xx/network failures
 *   - Autoclicking in two modes:
 *       1. Autonomous UI Crawl/Test mode: discovers visible clickable controls
 *          and exercises them while recording route changes, DOM diffs, and errors.
 *       2. Targeted Repeat/Interval mode: repeatedly clicks a selector or (x,y)
 *          coordinates with configurable repeat count, interval, and stop condition.
 *   - Save screenshots inside the workspace via `resolveInsideWorkspace`.
 */
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as http from 'node:http';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import { generatePqId } from '../security/pqIds.js';
import { resolveInsideWorkspace } from './paths.js';

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export interface CdpTransport {
  send(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>>;
  onEvent(method: string, handler: (params: Record<string, unknown>) => void): void;
  close(): void;
}

export interface BrowserDiagnostics {
  consoleErrors: string[];
  exceptions: string[];
  networkErrors: string[];
}

export interface BrowserActionArgs {
  action:
    | 'open'
    | 'navigate'
    | 'snapshot'
    | 'click'
    | 'autoclick'
    | 'fill'
    | 'type'
    | 'select'
    | 'press'
    | 'wait_for'
    | 'evaluate'
    | 'diagnostics'
    | 'screenshot'
    | 'close';
  url?: string;
  selector?: string;
  excludeSelector?: string;
  text?: string;
  x?: number;
  y?: number;
  value?: string;
  key?: string;
  script?: string;
  path?: string;
  fullPage?: boolean;
  headless?: boolean;
  viewport?: { width: number; height: number };
  timeoutMs?: number;
  waitMs?: number;
  intervalMs?: number;
  repeat?: number;
  maxClicks?: number;
  allowExternal?: boolean;
  stopWhenSelector?: string;
  clear?: boolean;
  submit?: boolean;
}

export interface BrowserDriver {
  cdp: CdpTransport;
  close(): Promise<void>;
}

export type BrowserDriverFactory = (options: { headless: boolean }) => Promise<BrowserDriver>;

/** A JPEG frame captured from the live page for the in-IDE Browser pane. */
export interface BrowserFrame {
  dataUrl: string;
  url: string;
  title: string;
  width: number;
  height: number;
  timestamp: number;
}

/** Coarse session state mirrored into the Browser pane. */
export interface BrowserState {
  active: boolean;
  headless: boolean;
  url?: string;
  title?: string;
  diagnostics: {
    consoleErrors: number;
    exceptions: number;
    networkErrors: number;
  };
  lastAction?: string;
  lastError?: string;
  /** True while an action is in flight (launch/navigate/click/etc.). */
  busy?: boolean;
}

export interface BrowserSessionEvents {
  onFrame?: (frame: BrowserFrame) => void;
  onState?: (state: BrowserState) => void;
}

const BLOCKED_METADATA_HOSTS = new Set([
  '169.254.169.254',
  'metadata.google.internal',
  'metadata.goog',
]);

/**
 * Validates URLs for website and webapp testing.
 * Allows http:// and https:// (including localhost / 127.0.0.1 for dev servers),
 * while blocking local file://, javascript:, chrome://, and cloud metadata IPs.
 */
export function validateBrowserUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: `Error: invalid URL: ${rawUrl}` };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: `Error: browser tool only supports http:// and https:// URLs (got ${parsed.protocol}//).`,
    };
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (BLOCKED_METADATA_HOSTS.has(host)) {
    return {
      ok: false,
      error: `Error: access to cloud metadata host "${host}" is forbidden.`,
    };
  }
  return { ok: true, url: parsed };
}

/** Locates Chrome, Chromium, or Chromium-based Edge on the host machine. */
export function findBrowserExecutable(env: NodeJS.ProcessEnv = process.env): string | undefined {
  const candidates = [
    env.MUGIL_IDE_CHROME_PATH,
    env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    env.LOCALAPPDATA
      ? path.join(env.LOCALAPPDATA, 'Google', 'Chrome', 'Application', 'chrome.exe')
      : undefined,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter((p): p is string => Boolean(p));
  return candidates.find((p) => fs.existsSync(p));
}

interface RawWsLike {
  send(data: string): void;
  close(): void;
  onMessage(cb: (data: string) => void): void;
  onClose(cb: () => void): void;
  onError(cb: (err: Error) => void): void;
}

/**
 * Connects a WebSocket using Node's native `globalThis.WebSocket` (Node 22+),
 * falling back to a minimal pure-Node RFC 6455 HTTP/1.1 upgrade client on Node 20–21.
 */
async function connectWebSocket(wsUrl: string): Promise<RawWsLike> {
  const GlobalWs = (globalThis as unknown as { WebSocket?: new (u: string) => unknown }).WebSocket;
  if (typeof GlobalWs === 'function') {
    return new Promise<RawWsLike>((resolve, reject) => {
      const ws = new GlobalWs(wsUrl) as {
        readyState: number;
        send(d: string): void;
        close(): void;
        addEventListener(ev: string, cb: (e: unknown) => void): void;
      };
      const messageListeners: Array<(data: string) => void> = [];
      const closeListeners: Array<() => void> = [];
      const errorListeners: Array<(err: Error) => void> = [];
      let settled = false;

      ws.addEventListener('open', () => {
        settled = true;
        resolve({
          send: (data: string) => ws.send(data),
          close: () => {
            try {
              ws.close();
            } catch {
              /* ignore */
            }
          },
          onMessage: (cb) => messageListeners.push(cb),
          onClose: (cb) => closeListeners.push(cb),
          onError: (cb) => errorListeners.push(cb),
        });
      });

      ws.addEventListener('message', (evt: unknown) => {
        const data = (evt as { data?: unknown })?.data;
        const text = typeof data === 'string' ? data : String(data ?? '');
        for (const l of messageListeners) l(text);
      });

      ws.addEventListener('close', () => {
        for (const l of closeListeners) l();
      });

      ws.addEventListener('error', () => {
        const err = new Error('CDP WebSocket connection failed');
        if (!settled) {
          settled = true;
          reject(err);
        }
        for (const l of errorListeners) l(err);
      });
    });
  }

  // Fallback for Node 20–21 without global WebSocket: minimal RFC 6455 client over node:http.
  return new Promise<RawWsLike>((resolve, reject) => {
    const parsed = new URL(wsUrl);
    const key = crypto.randomBytes(16).toString('base64');
    const req = http.request({
      host: parsed.hostname,
      port: Number(parsed.port) || 80,
      path: `${parsed.pathname}${parsed.search}`,
      headers: {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Version': '13',
        'Sec-WebSocket-Key': key,
      },
    });

    req.on('error', reject);
    req.on('upgrade', (_res, socket, head) => {
      const messageListeners: Array<(data: string) => void> = [];
      const closeListeners: Array<() => void> = [];
      const errorListeners: Array<(err: Error) => void> = [];
      let buf = head.length > 0 ? Buffer.from(head) : Buffer.alloc(0);

      const writeFrame = (opcode: number, payload: Buffer) => {
        const mask = crypto.randomBytes(4);
        const len = payload.length;
        let header: Buffer;
        if (len < 126) {
          header = Buffer.alloc(6);
          header[0] = 0x80 | opcode;
          header[1] = 0x80 | len;
          mask.copy(header, 2);
        } else if (len < 65536) {
          header = Buffer.alloc(8);
          header[0] = 0x80 | opcode;
          header[1] = 0x80 | 126;
          header.writeUInt16BE(len, 2);
          mask.copy(header, 4);
        } else {
          header = Buffer.alloc(14);
          header[0] = 0x80 | opcode;
          header[1] = 0x80 | 127;
          header.writeBigUInt64BE(BigInt(len), 2);
          mask.copy(header, 10);
        }
        const masked = Buffer.alloc(len);
        for (let i = 0; i < len; i++) masked[i] = payload[i]! ^ mask[i % 4]!;
        socket.write(Buffer.concat([header, masked]));
      };

      let fragmented: Buffer[] = [];
      const drainFrames = () => {
        while (buf.length >= 2) {
          const b0 = buf[0]!;
          const b1 = buf[1]!;
          const fin = (b0 & 0x80) !== 0;
          const opcode = b0 & 0x0f;
          const hasMask = (b1 & 0x80) !== 0;
          let payloadLen = b1 & 0x7f;
          let offset = 2;
          if (payloadLen === 126) {
            if (buf.length < 4) return;
            payloadLen = buf.readUInt16BE(2);
            offset = 4;
          } else if (payloadLen === 127) {
            if (buf.length < 10) return;
            payloadLen = Number(buf.readBigUInt64BE(2));
            offset = 10;
          }
          const maskOffset = hasMask ? 4 : 0;
          const totalLen = offset + maskOffset + payloadLen;
          if (buf.length < totalLen) return;
          let payload = buf.subarray(offset + maskOffset, totalLen);
          if (hasMask) {
            const maskKey = buf.subarray(offset, offset + 4);
            const unmasked = Buffer.alloc(payloadLen);
            for (let i = 0; i < payloadLen; i++) unmasked[i] = payload[i]! ^ maskKey[i % 4]!;
            payload = unmasked;
          }
          buf = buf.subarray(totalLen);

          if (opcode === 0x8) {
            socket.end();
            return;
          }
          if (opcode === 0x9) {
            writeFrame(0x0a, payload); // pong
            continue;
          }
          if (opcode === 0x1 || opcode === 0x0) {
            fragmented.push(payload);
            if (fin) {
              const text = Buffer.concat(fragmented).toString('utf8');
              fragmented = [];
              for (const l of messageListeners) l(text);
            }
          }
        }
      };

      socket.on('data', (chunk: Buffer) => {
        buf = Buffer.concat([buf, chunk]);
        drainFrames();
      });
      socket.on('close', () => {
        for (const l of closeListeners) l();
      });
      socket.on('error', (err) => {
        for (const l of errorListeners) l(err);
      });

      resolve({
        send: (data: string) => writeFrame(0x1, Buffer.from(data, 'utf8')),
        close: () => {
          try {
            writeFrame(0x8, Buffer.alloc(0));
            socket.end();
          } catch {
            socket.destroy();
          }
        },
        onMessage: (cb) => messageListeners.push(cb),
        onClose: (cb) => closeListeners.push(cb),
        onError: (cb) => errorListeners.push(cb),
      });
    });
    req.end();
  });
}

class NativeCdpTransport implements CdpTransport {
  private seq = 0;
  private pending = new Map<
    number,
    { resolve: (res: Record<string, unknown>) => void; reject: (err: Error) => void }
  >();
  private eventHandlers = new Map<string, Array<(params: Record<string, unknown>) => void>>();

  constructor(private readonly ws: RawWsLike) {
    ws.onMessage((raw) => {
      let msg: {
        id?: number;
        method?: string;
        params?: Record<string, unknown>;
        result?: Record<string, unknown>;
        error?: { message?: string; code?: number };
      };
      try {
        msg = JSON.parse(raw);
      } catch {
        return;
      }
      if (msg.id !== undefined) {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        if (msg.error) {
          entry.reject(new Error(`${msg.error.message ?? 'CDP error'} (${msg.error.code ?? ''})`));
        } else {
          entry.resolve(msg.result ?? {});
        }
      } else if (msg.method) {
        const handlers = this.eventHandlers.get(msg.method) ?? [];
        for (const h of handlers) h(msg.params ?? {});
      }
    });
    ws.onClose(() => {
      for (const entry of this.pending.values()) {
        entry.reject(new Error('CDP WebSocket closed'));
      }
      this.pending.clear();
    });
  }

  onEvent(method: string, handler: (params: Record<string, unknown>) => void): void {
    const list = this.eventHandlers.get(method) ?? [];
    list.push(handler);
    this.eventHandlers.set(method, list);
  }

  send(method: string, params: Record<string, unknown> = {}): Promise<Record<string, unknown>> {
    const id = ++this.seq;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
    });
  }

  close(): void {
    this.ws.close();
  }
}

function killChromeProcess(proc: ChildProcess, profileDir: string): void {
  try {
    if (proc.pid) {
      if (process.platform === 'win32') {
        spawnSync('taskkill', ['/pid', String(proc.pid), '/T', '/F'], { stdio: 'ignore' });
      } else {
        proc.kill('SIGKILL');
      }
    }
  } catch {
    /* best-effort */
  }
  try {
    fs.rmSync(profileDir, { recursive: true, force: true });
  } catch {
    /* best-effort */
  }
}

async function launchDefaultBrowserDriver(options: { headless: boolean }): Promise<BrowserDriver> {
  const exe = findBrowserExecutable();
  if (!exe) {
    throw new Error(
      'No Chrome/Chromium/Edge binary found. Install Chrome/Edge or set CHROME_PATH / MUGIL_IDE_CHROME_PATH.',
    );
  }
  const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-browser-'));
  const baseFlags = [
    ...(options.headless ? ['--headless=new'] : []),
    '--disable-gpu',
    '--no-first-run',
    '--no-default-browser-check',
    '--remote-debugging-port=0',
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ];

  let proc: ChildProcess | null = null;
  let debugPort = '';
  const attempts = options.headless
    ? [baseFlags, baseFlags.map((f) => (f === '--headless=new' ? '--headless' : f))]
    : [baseFlags];

  for (const flags of attempts) {
    const child = spawn(exe, flags, { stdio: 'ignore' });
    const portFile = path.join(profileDir, 'DevToolsActivePort');
    const deadline = Date.now() + 12_000;
    while (Date.now() < deadline && !fs.existsSync(portFile) && child.exitCode === null) {
      await sleep(100);
    }
    if (fs.existsSync(portFile)) {
      const [portLine] = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/);
      if (portLine) {
        proc = child;
        debugPort = portLine.trim();
        break;
      }
    }
    killChromeProcess(child, '');
    await sleep(150);
  }

  if (!proc || !debugPort) {
    fs.rmSync(profileDir, { recursive: true, force: true });
    throw new Error('Failed to launch headless browser (DevToolsActivePort not created).');
  }

  let rawWs: RawWsLike | undefined;
  try {
    const targetRes = await fetch(`http://127.0.0.1:${debugPort}/json/new?about:blank`, {
      method: 'PUT',
    });
    const target = (await targetRes.json()) as { webSocketDebuggerUrl?: string };
    if (!target.webSocketDebuggerUrl) {
      throw new Error('Browser did not return a DevTools page webSocketDebuggerUrl');
    }
    rawWs = await connectWebSocket(target.webSocketDebuggerUrl);
  } catch (err) {
    killChromeProcess(proc, profileDir);
    throw err;
  }

  const cdp = new NativeCdpTransport(rawWs);
  return {
    cdp,
    close: async () => {
      cdp.close();
      killChromeProcess(proc, profileDir);
    },
  };
}

/**
 * Manages an interactive CDP browser session for website & webapp testing.
 */
export class BrowserSessionManager {
  private driver: BrowserDriver | null = null;
  private headless = true;
  private diagnostics: BrowserDiagnostics = {
    consoleErrors: [],
    exceptions: [],
    networkErrors: [],
  };
  private exitHookInstalled = false;
  private lastAction?: string;
  private lastError?: string;

  constructor(
    private workspaceRoot: string,
    private readonly driverFactory: BrowserDriverFactory = launchDefaultBrowserDriver,
    private readonly events: BrowserSessionEvents = {},
  ) {}

  /** Keeps screenshot paths aligned after the IDE switches workspace. */
  setWorkspaceRoot(root: string): void {
    if (root.trim().length > 0) this.workspaceRoot = root;
  }

  /** Current coarse state, for UIs that connect after the last action. */
  getState(): BrowserState {
    return this.buildState(undefined);
  }

  private async ensureSession(headless?: boolean): Promise<CdpTransport> {
    if (this.driver) return this.driver.cdp;
    this.headless = headless ?? true;
    this.driver = await this.driverFactory({ headless: this.headless });
    const cdp = this.driver.cdp;

    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');

    cdp.onEvent('Runtime.consoleAPICalled', (p) => {
      if (p.type === 'error') {
        const args = Array.isArray(p.args) ? p.args : [];
        const msg = args
          .map((a) => {
            const obj = a as { value?: unknown; description?: string };
            return obj.value !== undefined ? String(obj.value) : (obj.description ?? '');
          })
          .join(' ');
        this.diagnostics.consoleErrors.push(msg);
      }
    });

    cdp.onEvent('Runtime.exceptionThrown', (p) => {
      const details = p.exceptionDetails as
        | { text?: string; exception?: { description?: string } }
        | undefined;
      const msg = details?.exception?.description ?? details?.text ?? 'Uncaught exception';
      this.diagnostics.exceptions.push(msg);
    });

    cdp.onEvent('Log.entryAdded', (p) => {
      const entry = p.entry as { level?: string; text?: string } | undefined;
      if (entry?.level === 'error' && entry.text) {
        this.diagnostics.consoleErrors.push(entry.text);
      }
    });

    cdp.onEvent('Network.responseReceived', (p) => {
      const resp = p.response as { status?: number; url?: string } | undefined;
      if (resp && typeof resp.status === 'number' && resp.status >= 400) {
        this.diagnostics.networkErrors.push(`HTTP ${resp.status} ${resp.url ?? ''}`);
      }
    });

    cdp.onEvent('Network.loadingFailed', (p) => {
      const errText = typeof p.errorText === 'string' ? p.errorText : 'loadingFailed';
      this.diagnostics.networkErrors.push(`Network error: ${errText}`);
    });

    if (!this.exitHookInstalled) {
      this.exitHookInstalled = true;
      process.once('exit', () => {
        void this.close();
      });
    }

    return cdp;
  }

  private async evaluate<T = unknown>(cdp: CdpTransport, expression: string): Promise<T> {
    const res = await cdp.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    const exc = res.exceptionDetails as
      | { text?: string; exception?: { description?: string } }
      | undefined;
    if (exc) {
      throw new Error(exc.exception?.description ?? exc.text ?? 'Page evaluation failed');
    }
    const result = res.result as { value?: T } | undefined;
    return result?.value as T;
  }

  private snapshotDiagnostics(): BrowserDiagnostics {
    return {
      consoleErrors: [...this.diagnostics.consoleErrors],
      exceptions: [...this.diagnostics.exceptions],
      networkErrors: [...this.diagnostics.networkErrors],
    };
  }

  private diagCounts(): { consoleErrors: number; exceptions: number; networkErrors: number } {
    return {
      consoleErrors: this.diagnostics.consoleErrors.length,
      exceptions: this.diagnostics.exceptions.length,
      networkErrors: this.diagnostics.networkErrors.length,
    };
  }

  private diffDiagnostics(before: {
    consoleErrors: number;
    exceptions: number;
    networkErrors: number;
  }): BrowserDiagnostics {
    return {
      consoleErrors: this.diagnostics.consoleErrors.slice(before.consoleErrors),
      exceptions: this.diagnostics.exceptions.slice(before.exceptions),
      networkErrors: this.diagnostics.networkErrors.slice(before.networkErrors),
    };
  }

  private async dispatchClickCoords(cdp: CdpTransport, x: number, y: number): Promise<void> {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x,
      y,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mousePressed',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseReleased',
      x,
      y,
      button: 'left',
      clickCount: 1,
    });
  }

  async run(args: BrowserActionArgs): Promise<string> {
    this.lastAction = args.action;
    this.lastError = undefined;
    // Surface work immediately: launching Chrome can take seconds, and a
    // silent pane looks broken.
    this.emitState(undefined, true);
    try {
      const result = await this.runAction(args);
      if (typeof result === 'string' && result.startsWith('Error:')) this.lastError = result;
      await this.publish(args.action);
      return result;
    } catch (err) {
      this.lastError = err instanceof Error ? err.message : String(err);
      await this.publish(args.action).catch(() => {});
      throw err;
    }
  }

  /** Forces a fresh frame/state, used by the Browser pane's Refresh button. */
  async refresh(): Promise<void> {
    this.emitState(undefined, true);
    const cdp = this.driver?.cdp;
    if (!cdp) {
      this.emitState(undefined);
      return;
    }
    const meta = await this.readMeta(cdp);
    this.emitState(meta);
    const frame = await this.captureFrame(cdp, meta);
    if (frame) this.events.onFrame?.(frame);
  }

  private async publish(action: string): Promise<void> {
    const cdp = this.driver?.cdp;
    if (!cdp) {
      this.emitState(undefined);
      return;
    }
    // Let input/reactive updates paint before grabbing the frame.
    if (action !== 'screenshot') await sleep(60);
    const meta = await this.readMeta(cdp);
    this.emitState(meta);
    if (action === 'diagnostics' || action === 'close') return;
    const frame = await this.captureFrame(cdp, meta);
    if (frame) this.events.onFrame?.(frame);
  }

  private emitState(meta?: { url: string; title: string }, busy = false): void {
    this.events.onState?.(this.buildState(meta, busy));
  }

  private buildState(meta?: { url: string; title: string }, busy = false): BrowserState {
    return {
      active: this.driver !== null,
      headless: this.headless,
      url: meta?.url,
      title: meta?.title,
      diagnostics: {
        consoleErrors: this.diagnostics.consoleErrors.length,
        exceptions: this.diagnostics.exceptions.length,
        networkErrors: this.diagnostics.networkErrors.length,
      },
      lastAction: this.lastAction,
      lastError: this.lastError,
      busy,
    };
  }

  private async readMeta(
    cdp: CdpTransport,
  ): Promise<{ url: string; title: string } | undefined> {
    try {
      return await this.evaluate<{ url: string; title: string }>(
        cdp,
        '({ url: location.href, title: document.title })',
      );
    } catch {
      return undefined;
    }
  }

  private async captureFrame(
    cdp: CdpTransport,
    meta?: { url: string; title: string },
  ): Promise<BrowserFrame | null> {
    try {
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 70,
        captureBeyondViewport: false,
      });
      const data = typeof shot.data === 'string' ? shot.data : '';
      if (!data) return null;
      let dims = { width: 0, height: 0 };
      try {
        dims = await this.evaluate<{ width: number; height: number }>(
          cdp,
          '({ width: window.innerWidth, height: window.innerHeight })',
        );
      } catch {
        /* dimensions are cosmetic */
      }
      return {
        dataUrl: `data:image/jpeg;base64,${data}`,
        url: meta?.url ?? '',
        title: meta?.title ?? '',
        width: Number(dims.width) || 0,
        height: Number(dims.height) || 0,
        timestamp: Date.now(),
      };
    } catch {
      return null;
    }
  }

  private async runAction(args: BrowserActionArgs): Promise<string> {
    if (args.action === 'close') {
      await this.close();
      return JSON.stringify({ ok: true, action: 'close', closed: true });
    }

    if (args.action === 'diagnostics') {
      const snap = this.snapshotDiagnostics();
      if (args.clear) {
        this.diagnostics = { consoleErrors: [], exceptions: [], networkErrors: [] };
      }
      return JSON.stringify({ ok: true, action: 'diagnostics', ...snap }, null, 2);
    }

    const cdp = await this.ensureSession(args.headless);

    if (args.action === 'open' || args.action === 'navigate') {
      if (!args.url) return 'Error: url parameter is required for open/navigate.';
      const check = validateBrowserUrl(args.url);
      if (!check.ok) return check.error;

      if (args.viewport && args.viewport.width > 0 && args.viewport.height > 0) {
        await cdp.send('Emulation.setDeviceMetricsOverride', {
          width: Math.floor(args.viewport.width),
          height: Math.floor(args.viewport.height),
          deviceScaleFactor: 1,
          mobile: args.viewport.width <= 500,
        });
      }

      const beforeDiag = this.diagCounts();
      await cdp.send('Page.navigate', { url: check.url.toString() });

      const timeout = args.timeoutMs ?? 15_000;
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        try {
          const ready = await this.evaluate<string>(cdp, 'document.readyState');
          if (ready === 'complete' || ready === 'interactive') break;
        } catch {
          /* page loading */
        }
        await sleep(100);
      }
      if (args.waitMs && args.waitMs > 0) await sleep(args.waitMs);

      const meta = await this.evaluate<{ url: string; title: string }>(
        cdp,
        '({ url: location.href, title: document.title })',
      );
      return JSON.stringify(
        {
          ok: true,
          action: args.action,
          ...meta,
          newErrors: this.diffDiagnostics(beforeDiag),
        },
        null,
        2,
      );
    }

    if (args.action === 'snapshot') {
      const scopeExpr = args.selector ? JSON.stringify(args.selector) : 'null';
      const snap = await this.evaluate<Record<string, unknown>>(
        cdp,
        `(() => {
          const root = ${scopeExpr} ? document.querySelector(${scopeExpr}) : document.body;
          if (!root) return { error: 'Selector not found' };
          const isVisible = (el) => {
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          };
          const cssPath = (el) => {
            if (el.id) return '#' + CSS.escape(el.id);
            const parts = [];
            let cur = el;
            while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
              let seg = cur.tagName.toLowerCase();
              const cls = typeof cur.className === 'string'
                ? cur.className.trim().split(/\\s+/).filter(Boolean).slice(0, 2)
                : [];
              if (cls.length) seg += '.' + cls.map((c) => CSS.escape(c)).join('.');
              const parent = cur.parentElement;
              if (parent) {
                const same = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
                if (same.length > 1) seg += ':nth-of-type(' + (same.indexOf(cur) + 1) + ')';
              }
              parts.unshift(seg);
              cur = parent;
            }
            return parts.join(' > ');
          };
          const nodes = Array.from(root.querySelectorAll('a,button,input,select,textarea,[role="button"],[role="tab"],[role="menuitem"],[onclick],summary'));
          const interactive = [];
          for (const el of nodes) {
            if (!isVisible(el)) continue;
            const r = el.getBoundingClientRect();
            interactive.push({
              index: interactive.length,
              tag: el.tagName.toLowerCase(),
              type: el.getAttribute('type') || undefined,
              role: el.getAttribute('role') || undefined,
              text: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('value') || el.getAttribute('placeholder') || '').trim().slice(0, 100),
              href: el.getAttribute('href') || undefined,
              disabled: Boolean(el.disabled || el.getAttribute('aria-disabled') === 'true'),
              selector: cssPath(el),
              rect: { x: Math.round(r.left), y: Math.round(r.top), width: Math.round(r.width), height: Math.round(r.height) },
            });
          }
          return {
            url: location.href,
            title: document.title,
            viewport: { width: window.innerWidth, height: window.innerHeight },
            textPreview: (document.body ? document.body.innerText : '').replace(/\\s+/g, ' ').trim().slice(0, 2000),
            interactiveCount: interactive.length,
            interactive,
          };
        })()`,
      );
      return JSON.stringify({ ok: true, action: 'snapshot', ...snap }, null, 2);
    }

    if (args.action === 'click') {
      const beforeDiag = this.diagCounts();
      let clickTarget: { found: boolean; x?: number; y?: number; label?: string } = { found: false };

      if (typeof args.x === 'number' && typeof args.y === 'number') {
        await this.dispatchClickCoords(cdp, args.x, args.y);
        clickTarget = { found: true, x: args.x, y: args.y, label: `(${args.x},${args.y})` };
      } else {
        const selExpr = args.selector ? JSON.stringify(args.selector) : 'null';
        const txtExpr = args.text ? JSON.stringify(args.text) : 'null';
        clickTarget = await this.evaluate<typeof clickTarget>(
          cdp,
          `(() => {
            let el = ${selExpr} ? document.querySelector(${selExpr}) : null;
            if (!el && ${txtExpr}) {
              const needle = ${txtExpr}.toLowerCase();
              const cands = Array.from(document.querySelectorAll('a,button,[role="button"],[role="tab"],input[type="submit"],input[type="button"],summary'));
              el = cands.find((c) => ((c.innerText || c.value || c.getAttribute('aria-label') || '').toLowerCase().includes(needle))) || null;
            }
            if (!el) return { found: false };
            el.scrollIntoView({ block: 'center', inline: 'center' });
            const r = el.getBoundingClientRect();
            return {
              found: true,
              x: Math.round(r.left + r.width / 2),
              y: Math.round(r.top + r.height / 2),
              label: (el.innerText || el.getAttribute('aria-label') || el.tagName).trim().slice(0, 80),
            };
          })()`,
        );
        if (!clickTarget?.found) {
          return `Error: click target not found (selector=${args.selector ?? ''}, text=${args.text ?? ''}).`;
        }
        await this.dispatchClickCoords(cdp, clickTarget.x!, clickTarget.y!);
      }

      await sleep(args.waitMs ?? 150);
      const afterMeta = await this.evaluate<{ url: string; title: string }>(
        cdp,
        '({ url: location.href, title: document.title })',
      );
      return JSON.stringify(
        {
          ok: true,
          action: 'click',
          target: clickTarget,
          ...afterMeta,
          newErrors: this.diffDiagnostics(beforeDiag),
        },
        null,
        2,
      );
    }

    if (args.action === 'autoclick') {
      const intervalMs = Math.max(10, args.intervalMs ?? 120);

      // Mode 1: Targeted repeat/interval autoclicker (e.g. stress-testing or multi-click flows)
      if ((args.repeat && args.repeat > 1) || (typeof args.x === 'number' && typeof args.y === 'number')) {
        const repeatCount = Math.max(1, args.repeat ?? 1);
        const beforeDiag = this.diagCounts();
        let completed = 0;
        let stoppedReason = 'completed';

        for (let i = 0; i < repeatCount; i++) {
          if (args.stopWhenSelector) {
            const matched = await this.evaluate<boolean>(
              cdp,
              `Boolean(document.querySelector(${JSON.stringify(args.stopWhenSelector)}))`,
            );
            if (matched) {
              stoppedReason = `stopWhenSelector matched: ${args.stopWhenSelector}`;
              break;
            }
          }

          if (typeof args.x === 'number' && typeof args.y === 'number') {
            await this.dispatchClickCoords(cdp, args.x, args.y);
          } else if (args.selector) {
            const coords = await this.evaluate<{ found: boolean; x?: number; y?: number }>(
              cdp,
              `(() => {
                const el = document.querySelector(${JSON.stringify(args.selector)});
                if (!el) return { found: false };
                el.scrollIntoView({ block: 'center', inline: 'center' });
                const r = el.getBoundingClientRect();
                return { found: true, x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
              })()`,
            );
            if (!coords?.found) {
              stoppedReason = `target disappeared after ${completed} click(s)`;
              break;
            }
            await this.dispatchClickCoords(cdp, coords.x!, coords.y!);
          } else {
            return 'Error: targeted autoclick repeat mode requires selector or x/y coordinates.';
          }
          completed += 1;
          if (i < repeatCount - 1) await sleep(intervalMs);
        }

        const afterMeta = await this.evaluate<{ url: string; title: string }>(
          cdp,
          '({ url: location.href, title: document.title })',
        );
        return JSON.stringify(
          {
            ok: true,
            action: 'autoclick',
            mode: 'repeat',
            requested: repeatCount,
            completed,
            stoppedReason,
            ...afterMeta,
            newErrors: this.diffDiagnostics(beforeDiag),
          },
          null,
          2,
        );
      }

      // Mode 2: Autonomous UI crawler/tester — discovers visible controls & clicks through them.
      const startUrl = await this.evaluate<string>(cdp, 'location.href');
      const selFilter = args.selector ? JSON.stringify(args.selector) : 'null';
      const exclFilter = args.excludeSelector ? JSON.stringify(args.excludeSelector) : 'null';
      const allowExternal = Boolean(args.allowExternal);

      const candidates = await this.evaluate<
        Array<{ selector: string; label: string; href?: string; x: number; y: number }>
      >(
        cdp,
        `(() => {
          const isVisible = (el) => {
            const st = getComputedStyle(el);
            if (st.display === 'none' || st.visibility === 'hidden' || st.opacity === '0') return false;
            const r = el.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
          };
          const cssPath = (el) => {
            if (el.id) return '#' + CSS.escape(el.id);
            const parts = [];
            let cur = el;
            while (cur && cur.nodeType === 1 && cur !== document.body && parts.length < 5) {
              let seg = cur.tagName.toLowerCase();
              const parent = cur.parentElement;
              if (parent) {
                const same = Array.from(parent.children).filter((c) => c.tagName === cur.tagName);
                if (same.length > 1) seg += ':nth-of-type(' + (same.indexOf(cur) + 1) + ')';
              }
              parts.unshift(seg);
              cur = parent;
            }
            return parts.join(' > ');
          };
          const q = ${selFilter} || 'button,a[href],[role="button"],[role="tab"],input[type="button"],input[type="submit"],[onclick],summary';
          const nodes = Array.from(document.querySelectorAll(q));
          const out = [];
          for (const el of nodes) {
            if (!isVisible(el)) continue;
            if (el.disabled || el.getAttribute('aria-disabled') === 'true') continue;
            if (${exclFilter} && el.matches(${exclFilter})) continue;
            const href = el.getAttribute('href') || undefined;
            if (href && !${allowExternal}) {
              try {
                const resolved = new URL(href, location.href);
                if (resolved.origin !== location.origin) continue;
              } catch {}
            }
            const r = el.getBoundingClientRect();
            out.push({
              selector: cssPath(el),
              label: (el.innerText || el.getAttribute('aria-label') || el.getAttribute('value') || el.tagName).trim().slice(0, 80),
              href,
              x: Math.round(r.left + r.width / 2),
              y: Math.round(r.top + r.height / 2),
            });
          }
          return out;
        })()`,
      );

      const maxClicks =
        typeof args.maxClicks === 'number' && args.maxClicks > 0
          ? Math.floor(args.maxClicks)
          : candidates.length;
      const toVisit = candidates.slice(0, maxClicks);
      const results: Array<{
        label: string;
        selector: string;
        clicked: boolean;
        urlBefore: string;
        urlAfter: string;
        domChanged: boolean;
        newErrors: BrowserDiagnostics;
      }> = [];

      for (const item of toVisit) {
        const beforeDiag = this.diagCounts();
        const beforeState = await this.evaluate<{ url: string; domLen: number; found: boolean; x?: number; y?: number }>(
          cdp,
          `(() => {
            const el = document.querySelector(${JSON.stringify(item.selector)});
            if (!el) return { url: location.href, domLen: document.body ? document.body.innerHTML.length : 0, found: false };
            el.scrollIntoView({ block: 'center', inline: 'center' });
            const r = el.getBoundingClientRect();
            return {
              url: location.href,
              domLen: document.body ? document.body.innerHTML.length : 0,
              found: r.width > 0 && r.height > 0,
              x: Math.round(r.left + r.width / 2),
              y: Math.round(r.top + r.height / 2),
            };
          })()`,
        );

        if (!beforeState.found) {
          results.push({
            label: item.label,
            selector: item.selector,
            clicked: false,
            urlBefore: beforeState.url,
            urlAfter: beforeState.url,
            domChanged: false,
            newErrors: this.diffDiagnostics(beforeDiag),
          });
          continue;
        }

        await this.dispatchClickCoords(cdp, beforeState.x!, beforeState.y!);
        await sleep(intervalMs);

        const afterState = await this.evaluate<{ url: string; domLen: number }>(
          cdp,
          '({ url: location.href, domLen: document.body ? document.body.innerHTML.length : 0 })',
        );

        results.push({
          label: item.label,
          selector: item.selector,
          clicked: true,
          urlBefore: beforeState.url,
          urlAfter: afterState.url,
          domChanged: afterState.domLen !== beforeState.domLen || afterState.url !== beforeState.url,
          newErrors: this.diffDiagnostics(beforeDiag),
        });

        // If clicking navigated to another path, navigate back to continue testing remaining controls.
        if (afterState.url !== startUrl && afterState.url.split('#')[0] !== startUrl.split('#')[0]) {
          await cdp.send('Page.navigate', { url: startUrl });
          await sleep(150);
        }
      }

      return JSON.stringify(
        {
          ok: true,
          action: 'autoclick',
          mode: 'crawl',
          startUrl,
          totalDiscovered: candidates.length,
          clickedCount: results.filter((r) => r.clicked).length,
          skippedCount: candidates.length - toVisit.length,
          results,
          diagnostics: this.snapshotDiagnostics(),
        },
        null,
        2,
      );
    }

    if (args.action === 'fill' || args.action === 'type') {
      if (!args.selector) return 'Error: selector parameter is required for fill/type.';
      const val = args.value ?? '';
      const clear = args.clear !== false;
      const ok = await this.evaluate<boolean>(
        cdp,
        `(() => {
          const el = document.querySelector(${JSON.stringify(args.selector)});
          if (!el) return false;
          el.focus();
          const proto = el.tagName === 'TEXTAREA'
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype;
          const desc = Object.getOwnPropertyDescriptor(proto, 'value');
          const next = ${clear ? '""' : 'String(el.value || "")'} + ${JSON.stringify(val)};
          if (desc && desc.set) desc.set.call(el, next);
          else el.value = next;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()`,
      );
      if (!ok) return `Error: element not found for selector "${args.selector}".`;
      if (args.submit) {
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter' });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' });
      }
      return JSON.stringify({ ok: true, action: args.action, selector: args.selector });
    }

    if (args.action === 'select') {
      if (!args.selector) return 'Error: selector parameter is required for select.';
      if (args.value === undefined) return 'Error: value parameter is required for select.';
      const ok = await this.evaluate<boolean>(
        cdp,
        `(() => {
          const el = document.querySelector(${JSON.stringify(args.selector)});
          if (!el) return false;
          el.value = ${JSON.stringify(args.value)};
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        })()`,
      );
      if (!ok) return `Error: select element not found for selector "${args.selector}".`;
      return JSON.stringify({ ok: true, action: 'select', selector: args.selector, value: args.value });
    }

    if (args.action === 'press') {
      if (!args.key) return 'Error: key parameter is required for press.';
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: args.key });
      await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: args.key });
      return JSON.stringify({ ok: true, action: 'press', key: args.key });
    }

    if (args.action === 'wait_for') {
      const timeout = args.timeoutMs ?? 10_000;
      const deadline = Date.now() + timeout;
      while (Date.now() < deadline) {
        const matched = await this.evaluate<boolean>(
          cdp,
          args.script
            ? `Boolean(${args.script})`
            : args.selector
              ? `Boolean(document.querySelector(${JSON.stringify(args.selector)}))`
              : args.text
                ? `Boolean(document.body && document.body.innerText.includes(${JSON.stringify(args.text)}))`
                : 'true',
        ).catch(() => false);
        if (matched) {
          return JSON.stringify({ ok: true, action: 'wait_for', matched: true });
        }
        await sleep(100);
      }
      return `Error: wait_for timed out after ${timeout}ms.`;
    }

    if (args.action === 'evaluate') {
      if (!args.script) return 'Error: script parameter is required for evaluate.';
      const value = await this.evaluate(cdp, args.script);
      return JSON.stringify({ ok: true, action: 'evaluate', value }, null, 2);
    }

    if (args.action === 'screenshot') {
      const relPath = args.path || `.mugil/screenshots/${generatePqId('shot', 8)}.png`;
      const { target, error } = resolveInsideWorkspace(this.workspaceRoot, relPath);
      if (error) return error;
      const shot = await cdp.send('Page.captureScreenshot', {
        format: 'png',
        ...(args.fullPage ? { captureBeyondViewport: true } : {}),
      });
      const b64 = typeof shot.data === 'string' ? shot.data : '';
      if (!b64) return 'Error: browser returned empty screenshot data.';
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, Buffer.from(b64, 'base64'));
      return JSON.stringify({ ok: true, action: 'screenshot', path: path.relative(this.workspaceRoot, target) });
    }

    return `Error: unsupported browser action "${String(args.action)}".`;
  }

  async close(): Promise<void> {
    this.lastAction = 'close';
    if (!this.driver) {
      this.emitState(undefined);
      return;
    }
    const d = this.driver;
    this.driver = null;
    await d.close().catch(() => {});
    this.emitState(undefined);
  }
}
