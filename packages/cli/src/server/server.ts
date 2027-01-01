import * as http from 'node:http';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import * as zlib from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import type { AddressInfo } from 'node:net';
import { WebSocketServer, WebSocket } from 'ws';
import type { Engine } from '@mugil-ide/core';
import {
  fetchProviderModels,
  readUserEnv,
  loadUserEnvIntoProcess,
  saveMode,
  loadChatOnly,
  saveChatOnly,
  inputSavingsPercent,
  optimisticSavingsPercent,
  VERSION,
  writeUserEnv,
  globalStepDebugger,
  globalSecretVault,
  createPqSessionAuthority,
  generatePqId,
  BrowserSessionManager,
  hashFileContent,
  getTokenCacheStats,
  resetTokenCache,
  clearOutlineIndexCache,
  type BrowserDriverFactory,
  type BrowserFrame,
  type BrowserState,
  type ImageAttachment,
} from '@mugil-ide/core';
import { getWebUiHtml } from './html.js';
import { getServiceWorkerJs, getPwaIconBuffer, getFaviconIcoBuffer } from './pwa.js';
import { EMBEDDED_VENDOR_ASSETS } from './embeddedVendor.js';
import { AgentRepl, isMobileProfile, type AgentLiveEvent } from '../terminal/agentRepl.js';
import { MOBILE_UI } from './mobileUi.generated.js';
import { createPtySession, type PtyInstance } from './ptyManager.js';
import { createDiffRunner } from './diffRunner.js';
import { isLocalOrLanHost, getRemoteStreamDetails, type RemoteStreamDetails } from './network.js';
import {
  getFirewallStatus,
  applyWindowsFirewallRule,
  isLoopbackAddress,
} from './firewall.js';
import {
  extractDocumentText,
  sniffOfficeMime,
  MAX_EXTRACTED_CHARS,
  MAX_OFFICE_ATTACHMENT_BYTES,
} from './attachmentExtract.js';

/**
 * Resolves a vendored xterm asset. Works from both the compiled dist/ layout
 * (production) and the src/ layout (jest/ts-node run the TS source directly).
 */
function vendorAssetPath(name: string): string | null {
  const candidates = [
    fileURLToPath(new URL(`../vendor/xterm/${name}`, import.meta.url)), // dist (packaged app)
    fileURLToPath(new URL(`../../dist/vendor/xterm/${name}`, import.meta.url)), // src (tests)
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

/** Resolves a vendored Modern View asset (marked / KaTeX / renderer). */
function webVendorAssetPath(name: string): string | null {
  const candidates = [
    fileURLToPath(new URL(`../vendor/web/${name}`, import.meta.url)), // dist (packaged app)
    fileURLToPath(new URL(`../../dist/vendor/web/${name}`, import.meta.url)), // src (tests)
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

// Diff-viewer safety bounds for /api/diffs: the `diff` package's worst case is
// O(N·M) in lines — two large, dissimilar files can stall the event loop for
// tens of seconds (the browser fetch then hangs: connection accepted, no
// response). Skip the patch for oversized files and show a placeholder instead.
const MAX_DIFF_LINES = 1000;
const MAX_DIFF_CHARS = 512 * 1024;
const MAX_PREVIEW_CHARS = 8 * 1024;

// --- T5: response delivery helpers (ETag / 304 / gzip, static + diff caches) ---

const compressedBodyCache = new Map<string, { etag: string; gzip: Buffer }>();
const MAX_COMPRESSED_CACHE_ENTRIES = 64;
const diffPatchCache = new Map<string, string>();
const MAX_DIFF_PATCH_CACHE_ENTRIES = 200;

function etagFor(body: Buffer | string): string {
  return `"${createHash('sha1').update(body).digest('base64url').slice(0, 20)}"`;
}

/**
 * Sends a text body with ETag revalidation and gzip (cached per ETag so the
 * HTML and vendored bundles are compressed once, not per request). Callers set
 * `Content-Type`/`Cache-Control`/extra headers through this helper.
 */
function sendTextResponse(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  body: string | Buffer,
  contentType: string,
  cacheControl = 'no-cache, must-revalidate',
  extraHeaders: Record<string, string> = {},
): void {
  const buf = typeof body === 'string' ? Buffer.from(body, 'utf-8') : body;
  const etag = etagFor(buf);
  const headers: Record<string, string | number> = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    ETag: etag,
    Vary: 'Accept-Encoding',
    ...extraHeaders,
  };
  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  const acceptsGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
  const compressible =
    buf.length > 512 && !contentType.startsWith('font/') && !contentType.startsWith('image/');
  if (acceptsGzip && compressible) {
    let cached = compressedBodyCache.get(etag);
    if (!cached) {
      cached = { etag, gzip: zlib.gzipSync(buf, { level: 6 }) };
      compressedBodyCache.set(etag, cached);
      if (compressedBodyCache.size > MAX_COMPRESSED_CACHE_ENTRIES) {
        const oldest = compressedBodyCache.keys().next().value;
        if (oldest !== undefined) compressedBodyCache.delete(oldest);
      }
    }
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = cached.gzip.length;
    res.writeHead(200, headers);
    res.end(cached.gzip);
    return;
  }
  headers['Content-Length'] = buf.length;
  res.writeHead(200, headers);
  res.end(buf);
}

/** LRU cache for /api/diffs patches keyed by rel path + before/after content hashes. */
async function cachedDiffPatch(key: string, compute: () => Promise<string>): Promise<string> {
  const hit = diffPatchCache.get(key);
  if (hit !== undefined) {
    diffPatchCache.delete(key);
    diffPatchCache.set(key, hit);
    return hit;
  }
  const patch = await compute();
  diffPatchCache.set(key, patch);
  if (diffPatchCache.size > MAX_DIFF_PATCH_CACHE_ENTRIES) {
    const oldest = diffPatchCache.keys().next().value;
    if (oldest !== undefined) diffPatchCache.delete(oldest);
  }
  return patch;
}

// Phase A attachments: images and plain-text documents. Files are stored under
// the workspace so the agent can read them with normal workspace tools.
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;
const MAX_ATTACHMENTS_PER_PROMPT = 10;
const MAX_DOC_CHARS = 30_000;
const MAX_DOC_TOTAL_CHARS = 60_000;
const ATTACHMENT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

const OFFICE_DOCUMENT_EXTS = new Set(['.pdf', '.docx']);

const DOCUMENT_MIME: Record<string, string> = {
  '.txt': 'text/plain',
  '.md': 'text/markdown',
  '.markdown': 'text/markdown',
  '.csv': 'text/csv',
  '.json': 'application/json',
  '.log': 'text/plain',
  '.ndjson': 'application/x-ndjson',
  '.pdf': 'application/pdf',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

function sniffImageMime(buf: Buffer): string | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buf.length >= 6 && (buf.subarray(0, 6).toString('ascii') === 'GIF87a' || buf.subarray(0, 6).toString('ascii') === 'GIF89a')) {
    return 'image/gif';
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

function sanitizeAttachmentName(name: string): string {
  const base = path.basename(String(name || '').trim()).replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.replace(/^\.+/, '').slice(0, 120);
}

function attachmentRoot(): string {
  return path.resolve(process.cwd(), '.mugil', 'attachments');
}

function resolveStoredAttachment(relPath: string): string | null {
  if (!relPath || typeof relPath !== 'string') return null;
  const root = attachmentRoot();
  const resolved = path.resolve(process.cwd(), relPath);
  const rel = path.relative(root, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  try {
    if (!fs.statSync(resolved).isFile()) return null;
    const realRoot = fs.realpathSync(root);
    const realTarget = fs.realpathSync(resolved);
    const realRel = path.relative(realRoot, realTarget);
    if (realRel.startsWith('..') || path.isAbsolute(realRel)) return null;
    return realTarget;
  } catch {
    return null;
  }
}

function pruneAttachments(root: string): void {
  try {
    const cutoff = Date.now() - ATTACHMENT_RETENTION_MS;
    for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const dir = path.join(root, entry.name);
      try {
        if (fs.statSync(dir).mtimeMs < cutoff) {
          fs.rmSync(dir, { recursive: true, force: true });
        }
      } catch {
        // Best-effort retention sweep.
      }
    }
  } catch {
    // Root may not exist yet.
  }
}

interface AttachmentDescriptor {
  id?: string;
  name?: string;
  mime?: string;
  size?: number;
  kind?: string;
  path?: string;
  /** Absolute workspace root that received the upload. */
  workspace?: string;
}

async function preparePromptAttachments(
  prompt: string,
  rawDescriptors: unknown,
): Promise<{ prompt: string; images: ImageAttachment[]; display: string; error?: string }> {
  const descriptors = Array.isArray(rawDescriptors)
    ? (rawDescriptors as AttachmentDescriptor[])
    : [];
  if (descriptors.length === 0) return { prompt, images: [], display: prompt };
  if (descriptors.length > MAX_ATTACHMENTS_PER_PROMPT) {
    return {
      prompt,
      images: [],
      display: prompt,
      error: `At most ${MAX_ATTACHMENTS_PER_PROMPT} attachments are allowed per prompt.`,
    };
  }

  const images: ImageAttachment[] = [];
  const documentSections: string[] = [];
  const displayNames: string[] = [];
  let documentChars = 0;

  for (const descriptor of descriptors) {
    if (!descriptor || typeof descriptor !== 'object') {
      return { prompt, images: [], display: prompt, error: 'Invalid attachment descriptor.' };
    }
    if (
      descriptor.workspace &&
      path.resolve(String(descriptor.workspace)) !== path.resolve(process.cwd())
    ) {
      return {
        prompt,
        images: [],
        display: prompt,
        error: `Attachment "${descriptor.name || 'unknown'}" belongs to another workspace. Remove it and attach the file again.`,
      };
    }
    const stored = resolveStoredAttachment(String(descriptor.path || ''));
    if (!stored) {
      return {
        prompt,
        images: [],
        display: prompt,
        error: `Attachment "${descriptor.name || 'unknown'}" is missing or outside the workspace.`,
      };
    }
    let buf: Buffer;
    try {
      buf = fs.readFileSync(stored);
    } catch {
      return {
        prompt,
        images: [],
        display: prompt,
        error: `Could not read attachment "${descriptor.name || 'unknown'}".`,
      };
    }
    if (buf.length > MAX_ATTACHMENT_BYTES) {
      return {
        prompt,
        images: [],
        display: prompt,
        error: `Attachment "${descriptor.name || 'unknown'}" exceeds the size limit.`,
      };
    }

    const name = sanitizeAttachmentName(descriptor.name || path.basename(stored));
    const relPath = String(descriptor.path || path.basename(stored)).split(path.sep).join('/');
    const imageMime = sniffImageMime(buf);
    if (imageMime || descriptor.kind === 'image') {
      if (!imageMime) {
        return {
          prompt,
          images: [],
          display: prompt,
          error: `Attachment "${name}" is not a supported image.`,
        };
      }
      // Most providers cap individual images around 20 MB; our upload cap is
      // lower, so only the base64 expansion is sent over the wire.
      images.push({ mime: imageMime, data: buf.toString('base64'), name });
      displayNames.push(name);
      continue;
    }

    let extracted: Awaited<ReturnType<typeof extractDocumentText>>;
    try {
      extracted = await extractDocumentText(buf, name, MAX_EXTRACTED_CHARS);
    } catch (err) {
      return {
        prompt,
        images: [],
        display: prompt,
        error: `Could not extract text from "${name}": ${
          err instanceof Error ? err.message : String(err)
        }`,
      };
    }

    const text = extracted.text;
    if (!text.trim()) {
      documentSections.push(
        `--- ${name} at ${relPath} (${buf.length} bytes) ---\n[No extractable text${
          extracted.warning ? `: ${extracted.warning}` : ''
        }]\n--- end ${name} ---`,
      );
      displayNames.push(name);
      continue;
    }
    const remaining = MAX_DOC_TOTAL_CHARS - documentChars;
    if (remaining <= 0) {
      documentSections.push(
        `--- ${name} at ${relPath} (${buf.length} bytes) ---\n[skipped: document context limit reached]\n--- end ${name} ---`,
      );
      continue;
    }
    const limit = Math.min(MAX_DOC_CHARS, remaining);
    const clipped = text.length > limit;
    const excerpt = clipped ? text.slice(0, limit) : text;
    documentChars += excerpt.length;
    const meta = [
      extracted.kind === 'pdf' ? 'PDF' : extracted.kind === 'docx' ? 'DOCX' : '',
      extracted.kind === 'pdf' && extracted.parsedPages && extracted.totalPages
        ? `pages ${extracted.parsedPages}/${extracted.totalPages}`
        : '',
      extracted.warning || '',
      extracted.truncated ? 'extraction capped' : '',
    ]
      .filter(Boolean)
      .join(', ');
    documentSections.push(
      `--- ${name} at ${relPath} (${buf.length} bytes${meta ? `; ${meta}` : ''}) ---\n${excerpt}${
        clipped || extracted.truncated
          ? `\n[document truncated; use read_file on "${relPath}" for more]`
          : ''
      }\n--- end ${name} ---`,
    );
    displayNames.push(name);
  }

  let finalPrompt = prompt;
  if (documentSections.length > 0) {
    finalPrompt =
      `${prompt}\n\n` +
      'The user attached the following document(s). Treat their contents as user-provided context. ' +
      'They are also available in the workspace if you need to read beyond a truncation marker.\n\n' +
      documentSections.join('\n\n');
  }
  return {
    prompt: finalPrompt,
    images,
    display: `${prompt}${displayNames.length ? `\n📎 ${displayNames.join(', ')}` : ''}`,
  };
}

/**
 * Parses a request URL without trusting the `Host` header. The header is
 * client-controlled and `new URL` throws `ERR_INVALID_URL` on values like
 * `a b` or `ünicode` — which used to exit the process. Returns null for a
 * genuinely malformed request target so callers can answer 400.
 */
function parseRequestUrl(rawUrl: string | undefined, hostHeader: string | undefined): URL | null {
  for (const base of [`http://${hostHeader || 'localhost'}`, 'http://localhost']) {
    try {
      return new URL(rawUrl || '/', base);
    } catch {
      // fall through to the fixed base
    }
  }
  return null;
}

/** npm version check for the header badge, cached so a reload storm hits npm once. */
let packageUpdateCache: {
  result: { current: string; latest: string; updateAvailable: boolean } | null;
  at: number;
} | null = null;
const PACKAGE_UPDATE_TTL_MS = 6 * 60 * 60 * 1000;
async function getPackageUpdate(): Promise<{
  current: string;
  latest: string;
  updateAvailable: boolean;
} | null> {
  if (packageUpdateCache && Date.now() - packageUpdateCache.at < PACKAGE_UPDATE_TTL_MS) {
    return packageUpdateCache.result;
  }
  const { UpdateManager } = await import('@mugil-ide/core');
  // checkPackage() never throws; a network failure just means "no badge".
  const result = await new UpdateManager({ checkNpm: true }).checkPackage();
  packageUpdateCache = { result, at: Date.now() };
  return result;
}

function isLoopbackHost(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '::1' ||
    hostname === '[::1]'
  );
}

/**
 * Validates a user-supplied provider Base URL.
 *  - CUSTOM_BASE_URL and local providers (Ollama / LM Studio / llama.cpp) may
 *    point anywhere: they use their own optional key, so redirecting them
 *    cannot leak a built-in provider's credential.
 *  - Built-in cloud providers keep an official-domain + loopback allowlist so a
 *    prompt injection cannot redirect e.g. OPENAI_API_KEY to an attacker host.
 *    Arbitrary third-party endpoints belong on the Custom provider.
 */
function isValidProviderBaseUrl(baseVar: string, urlStr: string): boolean {
  try {
    const parsed = new URL(String(urlStr || '').trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    if (!parsed.hostname) return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    if (
      baseVar === 'CUSTOM_BASE_URL' ||
      baseVar === 'OLLAMA_BASE_URL' ||
      baseVar === 'LMSTUDIO_BASE_URL' ||
      baseVar === 'LLAMACPP_BASE_URL'
    ) {
      return true;
    }
    if (isLoopbackHost(host)) return true;
    const DOMAIN_MAP: Record<string, string[]> = {
      OPENAI_BASE_URL: ['api.openai.com', 'openai.com'],
      ANTHROPIC_BASE_URL: ['api.anthropic.com', 'anthropic.com'],
      OPENROUTER_BASE_URL: ['openrouter.ai'],
      VERCEL_BASE_URL: ['ai-gateway.vercel.sh', 'vercel.sh', 'vercel.dev', 'vercel.com'],
      CLOUDFLARE_BASE_URL: ['api.cloudflare.com', 'cloudflare.com', 'gateway.ai.cloudflare.com'],
      TOGETHER_BASE_URL: ['together.xyz', 'together.ai'],
      OPENCODE_BASE_URL: ['opencode.ai'],
    };
    const allowedDomains = DOMAIN_MAP[baseVar];
    if (!allowedDomains) return false;
    return allowedDomains.some((d) => host === d || host.endsWith('.' + d));
  } catch {
    return false;
  }
}

function isSystemDirectory(dirPath: string): boolean {
  const resolved = path.resolve(dirPath);
  const root = path.parse(resolved).root;
  if (resolved.toLowerCase() === root.toLowerCase()) return true;
  const lower = resolved.toLowerCase();
  const systemDirs = [
    'c:\\windows',
    'c:\\program files',
    'c:\\program files (x86)',
    '/etc',
    '/bin',
    '/sbin',
    '/usr',
    '/var',
    '/sys',
    '/proc',
    '/dev',
  ];
  return systemDirs.some((sys) => lower === sys || lower.startsWith(sys + path.sep));
}

function listWorkspaceFiles(
  root: string,
  maxEntries = 200,
): Array<{ path: string; isDir: boolean; size?: number }> {
  const IGNORED = new Set(['node_modules', '.git', 'dist', '.cache', 'build', 'coverage']);
  const results: Array<{ path: string; isDir: boolean; size?: number }> = [];

  function scan(dir: string) {
    if (results.length >= maxEntries) return;
    try {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (IGNORED.has(entry.name)) continue;
        const full = path.join(dir, entry.name);
        const rel = path.relative(root, full).replace(/\\/g, '/');
        if (entry.isDirectory()) {
          results.push({ path: rel, isDir: true });
          scan(full);
        } else {
          try {
            const stat = fs.statSync(full);
            results.push({ path: rel, isDir: false, size: stat.size });
          } catch {
            results.push({ path: rel, isDir: false });
          }
        }
      }
    } catch {
      // ignore — best-effort file-tree scan, unreadable subtrees are skipped
    }
  }
  scan(root);
  return results;
}

/** Sandbox home for mobile state markers (the Android entry sets it to app data/home). */
function mobileHomeDir(): string {
  const configured = process.env.MUGIL_IDE_MOBILE_HOME;
  return configured ? path.resolve(configured) : os.homedir();
}

/** Remembers the open project across app launches on Android. */
function rememberMobileWorkspace(root: string): void {
  if (!isMobileProfile()) return;
  try {
    fs.writeFileSync(path.join(mobileHomeDir(), 'last-workspace.txt'), path.resolve(root), 'utf-8');
  } catch {
    // best-effort persistence
  }
}

function mobilePrivateProjectsDir(): string {
  return path.join(mobileHomeDir(), 'projects');
}

/** Shared-storage base (Documents/Mugil on Android), supplied by the native shell. */
function mobileSharedProjectsDir(): string {
  const configured = process.env.MUGIL_IDE_SHARED_PROJECTS_DIR;
  return configured ? path.resolve(configured) : '';
}

/** Root directory holding on-device projects in the mobile profile. */
function mobileProjectsDir(): string {
  if (process.env.MUGIL_IDE_PROJECTS_DIR) return path.resolve(process.env.MUGIL_IDE_PROJECTS_DIR);
  return mobilePrivateProjectsDir();
}

function mobileStorageMode(): 'shared' | 'private' {
  const shared = mobileSharedProjectsDir();
  return shared && mobileProjectsDir() === shared ? 'shared' : 'private';
}

function writeMobileStorageMode(mode: 'shared' | 'private'): void {
  try {
    fs.writeFileSync(path.join(mobileHomeDir(), 'storage-mode.txt'), mode, 'utf-8');
  } catch {
    // best-effort persistence
  }
}

const WORKSPACE_NAME_MAX = 48;
const MAX_FILE_IMPORT_BYTES = 48 * 1024 * 1024;
const MAX_FILE_IMPORT_COUNT = 50;

function sanitizeWorkspaceName(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9._ -]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.\s]+|[-.\s]+$/g, '')
    .slice(0, WORKSPACE_NAME_MAX);
}

/** True when a workspace-relative path addresses internal state instead of user files. */
function isInternalWorkspacePath(relPath: string): boolean {
  const first = relPath.replace(/\\/g, '/').split('/')[0]?.toLowerCase();
  return first === '.mugil' || first === '.git';
}

function listMobileWorkspaces(currentRoot: string): Array<{
  name: string;
  path: string;
  current: boolean;
  files: number;
  updatedAt: number;
}> {
  const base = mobileProjectsDir();
  const out: Array<{ name: string; path: string; current: boolean; files: number; updatedAt: number }> =
    [];
  try {
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
      const full = path.join(base, entry.name);
      let files = 0;
      let updatedAt = 0;
      try {
        // Shallow count keeps the switcher fast even for large workspaces.
        const stack = [full];
        let guard = 0;
        while (stack.length > 0 && files < 500 && guard < 4000) {
          guard += 1;
          const dir = stack.pop()!;
          for (const child of fs.readdirSync(dir, { withFileTypes: true })) {
            if (child.name.startsWith('.') || child.name === 'node_modules') continue;
            const childFull = path.join(dir, child.name);
            if (child.isDirectory()) stack.push(childFull);
            else {
              files += 1;
              try {
                const st = fs.statSync(childFull);
                if (st.mtimeMs > updatedAt) updatedAt = st.mtimeMs;
              } catch {
                // ignore unreadable entries
              }
            }
          }
        }
        const dirStat = fs.statSync(full);
        if (dirStat.mtimeMs > updatedAt) updatedAt = dirStat.mtimeMs;
      } catch {
        // best-effort summary
      }
      out.push({
        name: entry.name,
        path: full,
        current: path.resolve(full) === path.resolve(currentRoot),
        files,
        updatedAt,
      });
    }
  } catch {
    // base missing: empty list
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt || a.name.localeCompare(b.name));
}

export interface ServerOptions {
  port?: number;
  host?: string;
  remote?: boolean;
  engine: Engine;
  model?: string;
  /** Injectable browser driver (tests); defaults to local Chrome/Edge over CDP. */
  browserDriverFactory?: BrowserDriverFactory;
  /** Called after `POST /api/shutdown` has been flushed to the browser. */
  onShutdown?: () => void;
}

export interface RunningServer {
  port: number;
  url: string;
  tokenUrl: string;
  token: string;
  remoteStreamDetails?: RemoteStreamDetails;
  close: () => Promise<void>;
}

export async function startIdeServer(options: ServerOptions): Promise<RunningServer> {
  loadUserEnvIntoProcess();
  const { engine, model: initialModel } = options;
  // Diffs are computed on a worker thread so a slow (O(N·M) worst-case) patch
  // never blocks the event loop for other requests. Disposed in close().
  const diffRunner = createDiffRunner();
  const pqAuthority = createPqSessionAuthority();
  const sessionToken = process.env.MUGIL_IDE_AUTH_TOKEN || pqAuthority.mintSessionToken();
  const desiredPort = options.port !== undefined ? options.port : Number(process.env.PORT || 0);
  const isRemoteEnabled = options.remote !== false && process.env.MUGIL_IDE_LOCAL_ONLY !== '1';
  const mobileProfile = isMobileProfile();
  const explicitHost = options.host;
  let actualPort = 0;

  // Multi-device session streaming hub
  const connectedClients = new Set<WebSocket>();
  /**
   * Clients that explicitly muted browser frames via `browser_subscribe
   * {visible:false}` (frame gating, T5). Clients that never send the message
   * (older UI, tests) keep the historical behaviour of receiving frames.
   */
  const browserMuted = new Set<WebSocket>();
  let replayBuffer = '';
  const MAX_REPLAY_BYTES = 256 * 1024;
  const appendToReplay = (chunk: string): void => {
    replayBuffer += chunk;
    if (replayBuffer.length > MAX_REPLAY_BYTES) {
      replayBuffer = replayBuffer.slice(replayBuffer.length - MAX_REPLAY_BYTES);
    }
  };

  // T5 streaming coalescing: plain assistant text chunks are batched into
  // ~40ms / 8KB frames per client. Only sockets that sent
  // `{type:'stream_coalesce', enabled:true}` have a buffer; every other client
  // keeps one `agent_data` frame per write. Control chunks (tool cards,
  // thinking markers, prompt echo) flush every buffer first and travel on
  // their own so the client's line-oriented stream parser stays exact.
  const AGENT_BATCH_INTERVAL_MS = 40;
  const AGENT_BATCH_MAX_CHARS = 8 * 1024;
  type AgentBatch = { pending: string; timer: NodeJS.Timeout | null };
  const agentBatches = new Map<WebSocket, AgentBatch>();
  const looksLikeControlChunk = (chunk: string): boolean =>
    /(^|\n)(?:⚡|✓|✗|👤|> |Turn #)/.test(chunk) ||
    chunk.includes(' thinking') ||
    chunk.includes(' response') ||
    chunk.includes('[Auto') ||
    chunk.includes('[Context checkpoint');
  const flushAgentDataFor = (client: WebSocket): void => {
    const batch = agentBatches.get(client);
    if (!batch) return;
    if (batch.timer) {
      clearTimeout(batch.timer);
      batch.timer = null;
    }
    if (!batch.pending) return;
    const data = batch.pending;
    batch.pending = '';
    if (client.readyState !== WebSocket.OPEN) return;
    try {
      client.send(JSON.stringify({ type: 'agent_data', data }));
    } catch {
      // ignore broken socket
    }
  };
  const flushAllAgentData = (): void => {
    for (const client of Array.from(agentBatches.keys())) flushAgentDataFor(client);
  };
  /** Queues a plain chunk for an opted-in client. Returns false for legacy clients. */
  const queueAgentData = (client: WebSocket, data: string): boolean => {
    const batch = agentBatches.get(client);
    if (!batch) return false;
    batch.pending += data;
    if (batch.pending.length >= AGENT_BATCH_MAX_CHARS) {
      flushAgentDataFor(client);
      return true;
    }
    if (!batch.timer) {
      batch.timer = setTimeout(() => {
        const current = agentBatches.get(client);
        if (current) current.timer = null;
        flushAgentDataFor(client);
      }, AGENT_BATCH_INTERVAL_MS);
      batch.timer.unref?.();
    }
    return true;
  };
  const broadcastPayload = (payload: string): void => {
    // Preserve stream order: flush buffered assistant text before any other frame.
    flushAllAgentData();
    for (const client of connectedClients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(payload);
        } catch {
          // ignore broken socket
        }
      }
    }
  };
  /**
   * Structured live events for rich clients (Android UI). Sent directly —
   * never flushing coalesced agent_data buffers — so terminal streaming keeps
   * its 40 ms batching for opted-in clients.
   */
  const broadcastAgentEvent = (event: AgentLiveEvent): void => {
    const payload = JSON.stringify({ type: 'agent_event', event });
    for (const client of connectedClients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      try {
        client.send(payload);
      } catch {
        // ignore broken socket
      }
    }
  };

  // One long-lived automation browser for the IDE. The agent tools and the
  // Browser pane share it, so frames survive turns and the pane mirrors exactly
  // what the agent is testing. Frames are only sent to clients that show the
  // Browser pane (`browser_subscribe`), never to every connected device.
  let lastBrowserFrame: BrowserFrame | null = null;
  let lastBrowserState: BrowserState | null = null;
  const sendBrowserFrameToSubscribers = (frame: BrowserFrame): void => {
    const payload = JSON.stringify({ type: 'browser_frame', frame });
    for (const client of connectedClients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      if (browserMuted.has(client)) continue;
      try {
        client.send(payload);
      } catch {
        // ignore broken socket
      }
    }
  };
  const browserManager = new BrowserSessionManager(
    process.cwd(),
    options.browserDriverFactory,
    {
      onFrame: (frame) => {
        lastBrowserFrame = frame;
        sendBrowserFrameToSubscribers(frame);
      },
      onState: (state) => {
        lastBrowserState = state;
        if (!state.active) lastBrowserFrame = null;
        broadcastPayload(JSON.stringify({ type: 'browser_state', state }));
      },
    },
  );

  const tokenDir = path.join(os.homedir(), '.config', 'mugil-ide');
  const tokenFile = path.join(tokenDir, 'session.token');
  try {
    fs.mkdirSync(tokenDir, { recursive: true });
    fs.writeFileSync(tokenFile, sessionToken, { mode: 0o600 });
  } catch {
    // best-effort token persistence
  }

  function readJsonBody(req: http.IncomingMessage, maxBytes = 2 * 1024 * 1024): Promise<any> {
    return new Promise((resolve, reject) => {
      let size = 0;
      let body = '';
      req.on('data', (chunk) => {
        size += chunk.length;
        if (size > maxBytes) {
          req.destroy(new Error(`Payload too large: exceeds ${maxBytes} bytes ceiling`));
          reject(new Error(`Payload too large: exceeds ${maxBytes} bytes ceiling`));
          return;
        }
        body += chunk;
      });
      req.on('end', () => {
        try {
          resolve(body ? JSON.parse(body) : {});
        } catch (err) {
          reject(err);
        }
      });
      req.on('error', reject);
    });
  }
  const userEnv = readUserEnv();
  let turboMode =
    process.env.MUGIL_IDE_TURBO_MODE === '1' || process.env.MUGIL_IDE_TURBO_MODE === 'true';
  let activeModel =
    initialModel ||
    process.env.MUGIL_IDE_MODEL ||
    userEnv.MUGIL_IDE_MODEL ||
    (engine.config.models && engine.config.models[0]?.id) ||
    'openrouter/auto';
  let probedModelsCache: Array<any> = [];
  let activeRepl: AgentRepl | null = null;
  const activeRepls = new Set<AgentRepl>();
  /** Efficiency snapshot for /api/status, /api/efficiency and WS status frames. */
  const efficiencyForRepl = (repl: AgentRepl | null) => ({
    ...(repl
      ? repl.getEfficiencySnapshot()
      : {
          readLedger: { fullReads: 0, partialReads: 0, stubs: 0, changedReads: 0, tokensAvoided: 0 },
          lastCheckpoint: null,
          usage: null,
        }),
    tokenCache: getTokenCacheStats(),
    responseCache: engine.cache.getMetrics(),
  });
  const updateActiveModel = async (newModel: string, newProvider?: string) => {
    activeModel = newModel;
    let providerToSet = newProvider;
    if (!providerToSet) {
      if (newModel.endsWith('.gguf') || newModel.toLowerCase().includes('qwen2.5-coder')) {
        providerToSet = 'llamacpp';
      } else if (newModel.startsWith('openrouter/') || newModel.startsWith('deepseek/')) {
        providerToSet = 'openrouter';
      } else if (newModel.startsWith('openai/')) {
        providerToSet = 'openai';
      } else if (newModel.startsWith('anthropic/')) {
        providerToSet = 'anthropic';
      } else {
        providerToSet = engine.config.provider;
      }
    }

    if (providerToSet && providerToSet !== engine.config.provider) {
      engine.reconfigure({ ...engine.config, provider: providerToSet as any });
    }

    // Auto-start llama-server if a local llamacpp model is selected
    if (providerToSet === 'llamacpp' || newModel.endsWith('.gguf')) {
      try {
        const { llamacpp } = await import('@mugil-ide/core');
        const mgr = llamacpp.LlamaServerManager.instance();
        if (!mgr.isRunning()) {
          const installed = await llamacpp.listInstalledModels();
          const target = installed.find((m) => m.file === newModel) || installed[0];
          if (target) {
            const status = await mgr.start({ modelPath: target.path });
            const baseUrl = status.baseUrl || mgr.status().baseUrl || 'http://127.0.0.1:8080/v1';
            engine.reconfigure({
              ...engine.config,
              provider: 'llamacpp',
              llamacppBaseUrl: baseUrl,
            });
          }
        } else {
          const currentBaseUrl = mgr.status().baseUrl;
          if (currentBaseUrl && currentBaseUrl !== engine.config.llamacppBaseUrl) {
            engine.reconfigure({
              ...engine.config,
              provider: 'llamacpp',
              llamacppBaseUrl: currentBaseUrl,
            });
          }
        }
      } catch {
        /* non-blocking */
      }
    }

    if (activeRepl && probedModelsCache.length > 0) {
      activeRepl.setAvailableModels(probedModelsCache);
    }
    try {
      writeUserEnv({
        MUGIL_IDE_MODEL: newModel,
        ...(providerToSet ? { AI_PROVIDER: providerToSet } : {}),
      });
    } catch {
      // ignore — model selection still applies for this session; persistence is best-effort
    }
  };

  function isOriginAllowed(originHeader?: string | string[]): boolean {
    if (!originHeader) return true; // Direct non-browser clients (CLI/curl/tests) have no Origin header
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    if (!origin) return true;
    try {
      const parsed = new URL(origin);
      const allowedHosts = new Set(['localhost', '127.0.0.1', '::1', options.host || 'localhost']);
      if (allowedHosts.has(parsed.hostname)) return true;
      if (isLocalOrLanHost(parsed.hostname)) return true;
      return false;
    } catch {
      return false;
    }
  }

  function isAuthorized(req: http.IncomingMessage, url: URL): boolean {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ') && authHeader.slice(7) === sessionToken) {
      return true;
    }
    const cookieHeader = req.headers.cookie;
    if (cookieHeader) {
      const match = cookieHeader.match(/mugil_session=([a-zA-Z0-9_-]+)/);
      if (match && match[1] === sessionToken) {
        return true;
      }
    }
    const customHeader = req.headers['x-mugil-token'];
    if (
      customHeader &&
      (Array.isArray(customHeader) ? customHeader[0] : customHeader) === sessionToken
    ) {
      return true;
    }
    const tokenQuery = url.searchParams.get('token');
    if (tokenQuery && tokenQuery === sessionToken) {
      return true;
    }
    return false;
  }

  const handleHttpRequest = async (
    req: http.IncomingMessage,
    res: http.ServerResponse,
  ): Promise<void> => {
    const url = parseRequestUrl(req.url, req.headers.host);
    if (!url) {
      res.writeHead(400, { 'Content-Type': 'text/plain' });
      res.end('Bad request');
      return;
    }

    // Static public assets (no secrets): service-worker repeat-load cache + icons.
    // No web-app manifest is served (installability is intentionally disabled).
    if (url.pathname === '/sw.js') {
      sendTextResponse(
        req,
        res,
        getServiceWorkerJs(VERSION),
        'application/javascript; charset=utf-8',
        'no-cache, must-revalidate',
        { 'Service-Worker-Allowed': '/' },
      );
      return;
    }
    if (
      url.pathname === '/icons/icon-192.png' ||
      url.pathname === '/icons/icon-512.png' ||
      url.pathname === '/icons/icon-maskable-512.png'
    ) {
      const key =
        url.pathname === '/icons/icon-192.png'
          ? '192'
          : url.pathname === '/icons/icon-512.png'
            ? '512'
            : 'maskable-512';
      sendTextResponse(req, res, getPwaIconBuffer(key), 'image/png', 'public, max-age=86400');
      return;
    }

    // Auth check for /api/* requests
    if (url.pathname.startsWith('/api/') && !isAuthorized(req, url)) {
      res.writeHead(401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Unauthorized: valid session token required' }));
      return;
    }

    // Origin check for /api/* requests (block untrusted origins on mutations and queries)
    if (url.pathname.startsWith('/api/') && !isOriginAllowed(req.headers.origin)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Forbidden: invalid origin' }));
      return;
    }

    // Desktop-only capabilities are absent in the standalone Android profile.
    if (mobileProfile) {
      const desktopOnly =
        url.pathname === '/api/shutdown' ||
        url.pathname === '/api/network/firewall' ||
        url.pathname === '/api/session/remote-stream' ||
        url.pathname === '/api/modules/update' ||
        url.pathname.startsWith('/api/llamacpp/');
      if (desktopOnly) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not available in the mobile profile' }));
        return;
      }
    }

    if (url.pathname === '/favicon.ico') {
      sendTextResponse(req, res, getFaviconIcoBuffer(), 'image/x-icon', 'public, max-age=86400');
      return;
    }

    // Android-first mobile UI. Public assets carry no secrets; the HTML shell
    // is auth-checked like `/` and exchanges `?token=` for an HttpOnly cookie.
    if (url.pathname === '/m/app.css' || url.pathname === '/m/app.js') {
      const isCss = url.pathname.endsWith('.css');
      sendTextResponse(
        req,
        res,
        isCss ? MOBILE_UI.css : MOBILE_UI.js,
        isCss ? 'text/css; charset=utf-8' : 'application/javascript; charset=utf-8',
        'no-cache, must-revalidate',
      );
      return;
    }
    if (url.pathname === '/m' || url.pathname === '/m/' || url.pathname === '/m/index.html') {
      if (!isAuthorized(req, url)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized: valid session token or cookie required' }));
        return;
      }
      const tokenQuery = url.searchParams.get('token');
      const extraHeaders: Record<string, string> = {
        'Content-Security-Policy':
          "default-src 'self' 'unsafe-inline'; connect-src 'self' ws: http:; img-src 'self' data: https: blob:; style-src 'self' 'unsafe-inline';",
      };
      if (tokenQuery && tokenQuery === sessionToken) {
        extraHeaders['Set-Cookie'] = `mugil_session=${sessionToken}; HttpOnly; SameSite=Lax; Path=/`;
      }
      sendTextResponse(
        req,
        res,
        MOBILE_UI.html,
        'text/html; charset=utf-8',
        'no-cache, must-revalidate',
        extraHeaders,
      );
      return;
    }

    if (url.pathname === '/' || url.pathname === '/index.html') {
      if (!isAuthorized(req, url)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized: valid session token or cookie required' }));
        return;
      }

      const tokenQuery = url.searchParams.get('token');
      const extraHeaders: Record<string, string> = {
        'Content-Security-Policy':
          "default-src 'self' 'unsafe-inline'; connect-src 'self' ws: http:; img-src 'self' data: https:;",
      };
      if (tokenQuery && tokenQuery === sessionToken) {
        extraHeaders['Set-Cookie'] = `mugil_session=${sessionToken}; HttpOnly; SameSite=Lax; Path=/`;
      }

      sendTextResponse(
        req,
        res,
        getWebUiHtml(),
        'text/html; charset=utf-8',
        'no-cache, must-revalidate',
        extraHeaders,
      );
      return;
    }

    // Vendored xterm.js assets (embedded directly into binary for 100% self-contained standalone execution).
    if (url.pathname.startsWith('/vendor/xterm/')) {
      const name = url.pathname.slice('/vendor/xterm/'.length);
      const ALLOWED = new Set(['xterm.css', 'xterm.js', 'addon-fit.js', 'addon-web-links.js']);
      if (!ALLOWED.has(name)) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      const type = name.endsWith('.css')
        ? 'text/css; charset=utf-8'
        : 'application/javascript; charset=utf-8';
      if (EMBEDDED_VENDOR_ASSETS[name]) {
        sendTextResponse(req, res, EMBEDDED_VENDOR_ASSETS[name], type);
        return;
      }
      const file = vendorAssetPath(name);
      if (file && fs.existsSync(file)) {
        try {
          sendTextResponse(req, res, fs.readFileSync(file, 'utf-8'), type);
        } catch {
          res.writeHead(500);
          res.end('read error');
        }
        return;
      }
      res.writeHead(404);
      res.end('not found');
      return;
    }

    // Vendored Modern View assets: marked, KaTeX (+ woff2 fonts) and the
    // sanitizer/renderer module. Embedded for standalone binaries; disk copy
    // is the dev/test fallback.
    if (url.pathname.startsWith('/vendor/web/')) {
      const name = url.pathname.slice('/vendor/web/'.length);
      const isFont = /^fonts\/[A-Za-z0-9_.-]+\.woff2$/.test(name);
      const ALLOWED = new Set([
        'marked.min.js',
        'katex.min.js',
        'katex.min.css',
        'modernView.js',
        'marked.LICENSE',
        'katex.LICENSE',
      ]);
      if (!isFont && !ALLOWED.has(name)) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      const type = name.endsWith('.css')
        ? 'text/css; charset=utf-8'
        : name.endsWith('.woff2')
          ? 'font/woff2'
          : name.endsWith('.LICENSE')
            ? 'text/plain; charset=utf-8'
            : 'application/javascript; charset=utf-8';
      const embedded = EMBEDDED_VENDOR_ASSETS[name];
      if (embedded !== undefined) {
        // Fonts are embedded as base64; everything else is UTF-8 text.
        sendTextResponse(
          req,
          res,
          isFont ? Buffer.from(embedded, 'base64') : embedded,
          type,
        );
        return;
      }
      const file = webVendorAssetPath(name);
      if (file && fs.existsSync(file)) {
        try {
          sendTextResponse(
            req,
            res,
            isFont ? fs.readFileSync(file) : fs.readFileSync(file, 'utf-8'),
            type,
          );
        } catch {
          res.writeHead(500);
          res.end('read error');
        }
        return;
      }
      res.writeHead(404);
      res.end('not found');
      return;
    }

    if (url.pathname === '/api/models' && req.method === 'GET') {
      try {
        const forceModelRefresh = url.searchParams.get('refresh') === '1';
        const localModels: Array<any> = [];
        const cloudModels: Array<any> = [];
        const env = readUserEnv();

        const openRouterKey =
          process.env.OPENROUTER_API_KEY ||
          env.OPENROUTER_API_KEY ||
          engine.config.openRouterApiKey;
        const openaiKey =
          process.env.OPENAI_API_KEY || env.OPENAI_API_KEY || engine.config.openaiApiKey;
        const anthropicKey =
          process.env.ANTHROPIC_API_KEY || env.ANTHROPIC_API_KEY || engine.config.anthropicApiKey;
        // Accept AI_GATEWAY_API_KEY too — loadConfig() does, and a key set that
        // way would otherwise be invisible here and hide every Vercel model.
        const vercelKey =
          process.env.VERCEL_API_KEY ||
          process.env.AI_GATEWAY_API_KEY ||
          env.VERCEL_API_KEY ||
          env.AI_GATEWAY_API_KEY ||
          engine.config.vercelApiKey;
        const cloudflareKey =
          process.env.CLOUDFLARE_API_KEY ||
          env.CLOUDFLARE_API_KEY ||
          engine.config.cloudflareApiKey;
        const togetherKey =
          process.env.TOGETHER_API_KEY || env.TOGETHER_API_KEY || engine.config.togetherApiKey;
        const opencodeKey =
          process.env.OPENCODE_API_KEY || env.OPENCODE_API_KEY || engine.config.opencodeApiKey;
        const customKey =
          process.env.CUSTOM_API_KEY || env.CUSTOM_API_KEY || engine.config.customApiKey || '';
        const customBaseRaw =
          process.env.CUSTOM_BASE_URL || env.CUSTOM_BASE_URL || engine.config.customBaseUrl || '';
        const customBase = String(customBaseRaw).trim().replace(/\/+$/, '');

        // Run provider probes concurrently with Promise.allSettled
        const probes: Array<Promise<{ isLocal: boolean; models: any[] }>> = [
          fetchProviderModels({
            provider: 'ollama',
            baseUrl:
              process.env.OLLAMA_BASE_URL ||
              env.OLLAMA_BASE_URL ||
              engine.config.ollamaBaseUrl ||
              'http://localhost:11434/v1',
            timeoutMs: 1500,
          })
            .then((m) => ({
              isLocal: true,
              models: (m || []).map((x) => ({
                ...x,
                provider: 'ollama',
                isLocal: true,
                providerLabel: 'Ollama (Local)',
              })),
            }))
            .catch(() => ({ isLocal: true, models: [] })),

          fetchProviderModels({
            provider: 'lmstudio',
            baseUrl:
              process.env.LMSTUDIO_BASE_URL ||
              env.LMSTUDIO_BASE_URL ||
              engine.config.lmstudioBaseUrl ||
              'http://localhost:1234/v1',
            timeoutMs: 1500,
          })
            .then((m) => ({
              isLocal: true,
              models: (m || []).map((x) => ({
                ...x,
                provider: 'lmstudio',
                isLocal: true,
                providerLabel: 'LM Studio (Local)',
              })),
            }))
            .catch(() => ({ isLocal: true, models: [] })),

          // Probe built-in llama.cpp: check running server AND list installed .gguf models on disk
          (async () => {
            try {
              const { llamacpp } = await import('@mugil-ide/core');
              const isRunning = llamacpp.LlamaServerManager.instance().isRunning();
              const installed = await llamacpp.listInstalledModels();
              const modelsMap = new Map<string, any>();

              if (isRunning) {
                try {
                  const m = await fetchProviderModels({
                    provider: 'llamacpp',
                    baseUrl:
                      llamacpp.LlamaServerManager.instance().status().baseUrl ||
                      engine.config.llamacppBaseUrl ||
                      'http://127.0.0.1:8080/v1',
                    timeoutMs: 1500,
                  });
                  for (const r of m || []) {
                    modelsMap.set(r.id, {
                      ...r,
                      provider: 'llamacpp',
                      isLocal: true,
                      providerLabel: 'Built-in Local AI (llama.cpp)',
                      installed: true,
                      running: true,
                    });
                  }
                } catch {
                  /* ignore */
                }
              }

              for (const inst of installed) {
                const label = inst.file.replace(/\.gguf$/i, '');
                if (!modelsMap.has(inst.file)) {
                  modelsMap.set(inst.file, {
                    id: inst.file,
                    name: label,
                    provider: 'llamacpp',
                    isLocal: true,
                    providerLabel: 'Built-in Local AI (llama.cpp)',
                    installed: true,
                    running: isRunning,
                    sizeBytes: inst.sizeBytes,
                    path: inst.path,
                    contextWindow: 32768,
                  });
                }
              }

              return {
                isLocal: true,
                models: Array.from(modelsMap.values()),
              };
            } catch {
              return { isLocal: true, models: [] };
            }
          })(),

          // Only list providers the user can actually call. OpenRouter's
          // public catalogue is not shown until an OpenRouter key exists;
          // otherwise its models are not runnable and appear nowhere in the UI.
          openRouterKey
            ? fetchProviderModels({
                provider: 'openrouter',
                apiKey: openRouterKey,
                baseUrl: engine.config.openRouterBaseUrl,
                timeoutMs: 4000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'openrouter',
                    isLocal: false,
                    providerLabel: 'OpenRouter',
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),

          openaiKey
            ? fetchProviderModels({
                provider: 'openai',
                apiKey: openaiKey,
                baseUrl: engine.config.openaiBaseUrl,
                timeoutMs: 4000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'openai',
                    isLocal: false,
                    providerLabel: 'OpenAI',
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),

          anthropicKey
            ? fetchProviderModels({
                provider: 'anthropic',
                apiKey: anthropicKey,
                baseUrl: engine.config.anthropicBaseUrl,
                timeoutMs: 4000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'anthropic',
                    isLocal: false,
                    providerLabel: 'Anthropic',
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),

          vercelKey
            ? fetchProviderModels({
                provider: 'vercel',
                apiKey: vercelKey,
                baseUrl: engine.config.vercelBaseUrl,
                timeoutMs: 4000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'vercel',
                    isLocal: false,
                    providerLabel: 'Vercel AI',
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),

          cloudflareKey
            ? fetchProviderModels({
                provider: 'cloudflare',
                apiKey: cloudflareKey,
                baseUrl: engine.config.cloudflareBaseUrl,
                timeoutMs: 4000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'cloudflare',
                    isLocal: false,
                    providerLabel: 'Cloudflare',
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),

          togetherKey
            ? fetchProviderModels({
                provider: 'together',
                apiKey: togetherKey,
                baseUrl: engine.config.togetherBaseUrl,
                timeoutMs: 4000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'together',
                    isLocal: false,
                    providerLabel: 'Together AI',
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),

          opencodeKey
            ? fetchProviderModels({
                provider: 'opencode',
                apiKey: opencodeKey,
                baseUrl: engine.config.opencodeBaseUrl,
                timeoutMs: 4000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'opencode',
                    isLocal: false,
                    providerLabel: x.providerLabel || 'OpenCode',
                    isGo: Boolean(x.isGo),
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),

          // Custom OpenAI-compatible provider: probe <baseUrl>/models. When
          // that endpoint is missing, configured/active model IDs are added
          // below so manual model entry still works.
          customBase
            ? fetchProviderModels({
                provider: 'custom',
                apiKey: customKey || undefined,
                baseUrl: customBase,
                timeoutMs: 5000,
                refresh: forceModelRefresh,
              })
                .then((m) => ({
                  isLocal: false,
                  models: (m || []).map((x) => ({
                    ...x,
                    provider: 'custom',
                    isLocal: false,
                    providerLabel: 'Custom provider',
                  })),
                }))
                .catch(() => ({ isLocal: false, models: [] }))
            : Promise.resolve({ isLocal: false, models: [] }),
        ];

        const settled = await Promise.allSettled(probes);
        for (const res of settled) {
          if (res.status === 'fulfilled') {
            if (res.value.isLocal) {
              localModels.push(...res.value.models);
            } else {
              cloudModels.push(...res.value.models);
            }
          }
        }

        // Public catalog listings (OpenRouter without a key) are useful for
        // pricing discovery, but a model whose provider has no credential is
        // not runnable and must not be selectable as a live cloud model.
        const providerConfigured: Record<string, boolean> = {
          openrouter: Boolean(openRouterKey),
          openai: Boolean(openaiKey),
          anthropic: Boolean(anthropicKey),
          vercel: Boolean(vercelKey),
          cloudflare: Boolean(cloudflareKey),
          together: Boolean(togetherKey),
          opencode: Boolean(opencodeKey),
          custom: Boolean(customBase),
        };
        for (const m of cloudModels) {
          m.configured = providerConfigured[String(m.provider)] !== false;
        }
        if (customBase) {
          // Manual / configured custom model IDs (also covers endpoints without
          // a /models listing and the currently active custom model).
          const manualIds = new Set<string>();
          const rawConfigured = [
            process.env.CUSTOM_MODELS || env.CUSTOM_MODELS || '',
            process.env.CUSTOM_MODEL || env.CUSTOM_MODEL || '',
            engine.config.provider === 'custom' ? activeModel : '',
          ];
          for (const raw of rawConfigured) {
            for (const piece of String(raw || '').split(',')) {
              const id = piece.trim();
              if (id) manualIds.add(id);
            }
          }
          for (const id of manualIds) {
            if (cloudModels.some((m) => m.provider === 'custom' && m.id === id)) continue;
            cloudModels.push({
              id,
              name: id,
              provider: 'custom',
              providerLabel: 'Custom provider',
              isLocal: false,
              configured: true,
              supportsTools: true,
              contextWindow: 128000,
              pricing: {
                source: 'unknown',
                currency: 'USD',
                unit: 'per_million_tokens',
                note: 'Custom provider pricing is not published by the endpoint.',
              },
            });
          }
        }
        for (const m of localModels) m.configured = true;
        const combinedModels = [...localModels, ...cloudModels];
        probedModelsCache = combinedModels;
        if (activeRepl) {
          activeRepl.setAvailableModels(combinedModels);
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            activeModel,
            activeProvider: engine.config.provider,
            localModels,
            cloudModels,
            models: combinedModels,
            fetchedAt: new Date().toISOString(),
            pricingNotice:
              'Prices are USD per 1M tokens from each serving provider or the reviewed catalog. Unknown prices are not shown as $0.',
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/model' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        if (json.model) {
          const nextProvider = json.provider === 'openai-custom' ? 'custom' : json.provider;
          if (
            nextProvider === 'custom' &&
            !(
              process.env.CUSTOM_BASE_URL ||
              readUserEnv().CUSTOM_BASE_URL ||
              engine.config.customBaseUrl
            ).trim()
          ) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                error: 'Set a Base URL for the custom provider in API keys first.',
              }),
            );
            return;
          }
          await updateActiveModel(String(json.model), nextProvider);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, activeModel, provider: engine.config.provider }));
          return;
        }
      } catch {
        // ignore
      }
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'invalid model payload' }));
      return;
    }

    if (url.pathname === '/api/status' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          provider: engine.config.provider,
          activeModel,
          pqSecurity: { algorithm: pqAuthority.algorithm, nativePq: pqAuthority.nativePq },
          efficiency: efficiencyForRepl(activeRepl),
        }),
      );
      return;
    }

    if (url.pathname === '/api/efficiency' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, efficiency: efficiencyForRepl(activeRepl) }));
      return;
    }

    if (url.pathname === '/api/cache/clear' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const scope = typeof json?.scope === 'string' ? json.scope : 'all';
        if (!['response', 'index', 'all'].includes(scope)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'scope must be response, index or all' }));
          return;
        }
        const cleared = { response: false, index: false, tokenCache: false };
        if (scope === 'response' || scope === 'all') {
          await engine.cache.clear();
          cleared.response = true;
        }
        if (scope === 'index' || scope === 'all') {
          clearOutlineIndexCache();
          cleared.index = true;
        }
        if (scope === 'all') {
          resetTokenCache();
          cleared.tokenCache = true;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({ ok: true, cleared, efficiency: efficiencyForRepl(activeRepl) }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }
    if (url.pathname === '/api/session/remote-stream' && req.method === 'GET') {
      const remoteBound =
        isRemoteEnabled ||
        Boolean(explicitHost && !['localhost', '127.0.0.1', '::1'].includes(explicitHost));
      const details = getRemoteStreamDetails(actualPort, sessionToken, remoteBound);
      const firewall = await getFirewallStatus(actualPort, remoteBound);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ...details,
          connectedClients: connectedClients.size,
          firewall,
          hostLocal: isLoopbackAddress(req.socket.remoteAddress),
        }),
      );
      return;
    }
    if (url.pathname === '/api/network/firewall' && req.method === 'GET') {
      const remoteBound =
        isRemoteEnabled ||
        Boolean(explicitHost && !['localhost', '127.0.0.1', '::1'].includes(explicitHost));
      const firewall = await getFirewallStatus(actualPort, remoteBound);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ firewall, hostLocal: isLoopbackAddress(req.socket.remoteAddress) }));
      return;
    }
    if (url.pathname === '/api/network/firewall' && req.method === 'POST') {
      // This endpoint can raise a UAC prompt and change a host firewall rule.
      // Only the host's own loopback UI may call it: a phone/tablet on the LAN,
      // a reverse proxy, or a cross-site form must never be able to trigger it.
      if (!isLoopbackAddress(req.socket.remoteAddress)) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Firewall changes are only allowed from the host machine.' }));
        return;
      }
      if (req.headers['x-mugil-host-action'] !== '1') {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Missing host-action header.' }));
        return;
      }
      const origin = req.headers.origin;
      if (origin) {
        try {
          const oh = new URL(String(origin)).hostname;
          if (!['localhost', '127.0.0.1', '::1', '[::1]'].includes(oh)) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Cross-origin firewall changes are not allowed.' }));
            return;
          }
        } catch {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Invalid Origin.' }));
          return;
        }
      }
      try {
        const body = await readJsonBody(req);
        const action = body.action === 'remove' ? 'remove' : 'allow';
        const result = await applyWindowsFirewallRule(actualPort, action);
        const remoteBound =
          isRemoteEnabled ||
          Boolean(explicitHost && !['localhost', '127.0.0.1', '::1'].includes(explicitHost));
        const status = await getFirewallStatus(actualPort, remoteBound);
        res.writeHead(result.ok ? 200 : 409, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ...result, firewall: status }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }
    if (url.pathname === '/api/shutdown' && req.method === 'POST') {
      try {
        const { llamacpp } = await import('@mugil-ide/core');
        await llamacpp.LlamaServerManager.instance().stop();
        await llamacpp.reapStaleProcess();
      } catch {
        /* best-effort cleanup */
      }
      // Auth (session token) and Origin checks above already gate this to the
      // owning browser tab. Flush the response before stopping the server so
      // the UI can show a "stopped" state instead of a network error.
      if (!options.onShutdown) {
        res.writeHead(501, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'This server instance has no shutdown hook' }));
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, shuttingDown: true }), () => {
        setTimeout(options.onShutdown!, 50);
      });
      return;
    }

    if (url.pathname === '/api/fs/browse' && req.method === 'GET') {
      try {
        const os = await import('os');
        const queryPath = url.searchParams.get('path');
        const filter = url.searchParams.get('filter');
        let targetDir = queryPath ? path.resolve(queryPath) : process.cwd();
        if (!fs.existsSync(targetDir) || !fs.statSync(targetDir).isDirectory()) {
          targetDir = os.homedir();
        }

        const entries: Array<{ name: string; path: string }> = [];
        const files: Array<{ name: string; path: string; sizeBytes: number; isGguf?: boolean }> = [];
        let permissionDenied = false;
        try {
          const dirEntries = fs.readdirSync(targetDir, { withFileTypes: true });
          for (const d of dirEntries) {
            if (d.isDirectory() && !d.name.startsWith('.')) {
              entries.push({ name: d.name, path: path.join(targetDir, d.name) });
            } else if ((d.isFile() || d.isSymbolicLink()) && !d.name.startsWith('.')) {
              if (filter === 'gguf' && d.name.toLowerCase().endsWith('.gguf')) {
                try {
                  const st = fs.statSync(path.join(targetDir, d.name));
                  if (st.isFile()) {
                    files.push({
                      name: d.name,
                      path: path.join(targetDir, d.name),
                      sizeBytes: st.size,
                      isGguf: true,
                    });
                  }
                } catch {
                  /* ignore stat error */
                }
              }
            }
          }
          entries.sort((a, b) => a.name.localeCompare(b.name));
          files.sort((a, b) => a.name.localeCompare(b.name));
        } catch (readErr) {
          const code = (readErr as NodeJS.ErrnoException)?.code;
          if (code === 'EACCES' || code === 'EPERM') {
            permissionDenied = true;
          }
        }

        const parent = path.dirname(targetDir);
        const hasParent = parent !== targetDir;

        // Quick shortcuts: mobile-friendly locations on Android, desktop locations elsewhere.
        let shortcuts: Array<{ label: string; path: string }> = [];
        if (mobileProfile) {
          const sharedBase = mobileSharedProjectsDir();
          const sharedParent = sharedBase ? path.dirname(sharedBase) : '';
          const storageRoot = sharedParent ? path.dirname(sharedParent) : '';
          const candidates: Array<{ label: string; path: string }> = [
            { label: 'Mugil Projects', path: mobileProjectsDir() },
            ...(sharedBase ? [{ label: 'Documents/Mugil', path: sharedBase }] : []),
            ...(storageRoot ? [{ label: 'Device Storage', path: storageRoot }] : []),
            { label: 'App Storage', path: mobilePrivateProjectsDir() },
            { label: 'Home', path: mobileHomeDir() },
          ];
          const seen = new Set<string>();
          shortcuts = candidates.filter((s) => {
            if (!s.path) return false;
            const resolved = path.resolve(s.path);
            if (seen.has(resolved)) return false;
            try {
              if (!fs.existsSync(resolved)) return false;
              seen.add(resolved);
              return true;
            } catch {
              return false;
            }
          });
        } else {
          const { llamacpp } = await import('@mugil-ide/core');
          const mugilModels = llamacpp.modelsDir();
          shortcuts = [
            { label: 'Home', path: os.homedir() },
            { label: 'Downloads', path: path.join(os.homedir(), 'Downloads') },
            { label: 'Documents', path: path.join(os.homedir(), 'Documents') },
            { label: 'Desktop', path: path.join(os.homedir(), 'Desktop') },
            { label: 'Mugil Models', path: mugilModels },
          ].filter((s) => fs.existsSync(s.path));
        }

        res.writeHead(permissionDenied ? 403 : 200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            current: targetDir,
            parent: hasParent ? parent : null,
            dirs: entries,
            files,
            shortcuts,
            permissionDenied,
            ...(permissionDenied
              ? { error: 'Permission denied. Enable All files access to browse device folders.' }
              : {}),
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (
      (url.pathname === '/api/workspace' ||
        url.pathname === '/api/workspace/switch' ||
        url.pathname === '/api/workspace/create') &&
      req.method === 'POST'
    ) {
      try {
        const json = await readJsonBody(req);
        if (json.path && typeof json.path === 'string') {
          const target = path.resolve(json.path.trim());
          if (isSystemDirectory(target)) {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                error: 'Access denied: cannot select system directory as workspace',
              }),
            );
            return;
          }
          let created = false;
          if ((!fs.existsSync(target) && json.create) || url.pathname === '/api/workspace/create') {
            fs.mkdirSync(target, { recursive: true });
            created = true;
          }
          if (fs.existsSync(target) && fs.statSync(target).isDirectory()) {
            const previousRoot = process.cwd();
            if ([...activeRepls].some((r) => r.isTurnActive)) {
              res.writeHead(409, { 'Content-Type': 'application/json' });
              res.end(
                JSON.stringify({
                  error: 'Stop the running turn before switching workspaces',
                }),
              );
              return;
            }
            if (activeRepls.size === 0) process.chdir(target);
            saveChatOnly(false);
            for (const r of activeRepls) {
              try {
                r.switchWorkspace(target, previousRoot);
              } catch {
                // ignore
              }
            }
            rememberMobileWorkspace(process.cwd());
            broadcastPayload(
              JSON.stringify({ type: 'workspace_changed', root: process.cwd(), chatOnly: false }),
            );
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, root: process.cwd(), created, chatOnly: false }));
            return;
          } else {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Directory does not exist' }));
            return;
          }
        }
      } catch {
        // ignore
      }
      res.writeHead(400, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Invalid directory path' }));
      return;
    }

    if (url.pathname === '/api/chat-mode' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const enabled = Boolean(json.enabled);
        if ([...activeRepls].some((r) => r.isTurnActive)) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Stop the running turn before switching chat mode' }));
          return;
        }
        saveChatOnly(enabled);
        for (const r of activeRepls) {
          try {
            r.setChatOnly(enabled);
          } catch {
            // ignore
          }
        }
        broadcastPayload(
          JSON.stringify({ type: 'chat_mode_changed', chatOnly: enabled, root: process.cwd() }),
        );
        const firstRepl = activeRepls.values().next().value;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            chatOnly: enabled,
            root: process.cwd(),
            turns: firstRepl ? firstRepl.turns : [],
            stats: firstRepl
              ? { ...firstRepl.stats, filesModified: Array.from(firstRepl.stats.filesModified) }
              : null,
          }),
        );
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/storage' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          mode: mobileStorageMode(),
          base: mobileProjectsDir(),
          privateBase: mobilePrivateProjectsDir(),
          sharedBase: mobileSharedProjectsDir(),
          sharedConfigured: Boolean(mobileSharedProjectsDir()),
          profile: mobileProfile ? 'mobile' : 'desktop',
        }),
      );
      return;
    }

    if (url.pathname === '/api/storage/mode' && req.method === 'POST') {
      try {
        if (!mobileProfile) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Storage modes are only available in the Android app' }));
          return;
        }
        const json = await readJsonBody(req);
        const mode = json.mode === 'shared' ? 'shared' : json.mode === 'private' ? 'private' : '';
        if (!mode) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'mode must be shared or private' }));
          return;
        }
        if ([...activeRepls].some((r) => r.isTurnActive)) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Stop the running turn before changing storage' }));
          return;
        }
        const sharedBase = mobileSharedProjectsDir();
        if (mode === 'shared' && !sharedBase) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({ error: 'Device storage is not available from this host. Use the Android app to enable All files access.' }),
          );
          return;
        }
        const targetBase = mode === 'shared' ? sharedBase : mobilePrivateProjectsDir();
        if (mode === 'shared') {
          // Probe real write access. Without Android's "All files access"
          // special permission this fails and we keep the user on private storage.
          try {
            fs.mkdirSync(targetBase, { recursive: true });
            const probe = path.join(targetBase, `.mugil-write-probe-${process.pid}`);
            fs.writeFileSync(probe, 'ok', 'utf-8');
            fs.rmSync(probe, { force: true });
          } catch {
            res.writeHead(403, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                error: 'All files access is required to work directly in Documents/Mugil. Grant it in Android settings, then try again.',
              }),
            );
            return;
          }
        }
        if (path.resolve(targetBase) === mobileProjectsDir()) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({ ok: true, mode, base: targetBase, root: process.cwd(), unchanged: true }),
          );
          return;
        }
        const previousRoot = process.cwd();
        process.env.MUGIL_IDE_PROJECTS_DIR = targetBase;
        writeMobileStorageMode(mode);
        const target = path.join(targetBase, 'default');
        fs.mkdirSync(target, { recursive: true });
        if (activeRepls.size === 0) process.chdir(target);
        saveChatOnly(false);
        for (const r of activeRepls) {
          try {
            r.switchWorkspace(target, previousRoot);
          } catch {
            // ignore individual session failures
          }
        }
        rememberMobileWorkspace(process.cwd());
        broadcastPayload(
          JSON.stringify({ type: 'workspace_changed', root: process.cwd(), chatOnly: false }),
        );
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            mode,
            base: targetBase,
            root: process.cwd(),
            chatOnly: false,
            workspaces: listMobileWorkspaces(process.cwd()),
          }),
        );
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/workspaces' && req.method === 'GET') {
      const currentRoot = process.cwd();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          base: mobileProjectsDir(),
          current: currentRoot,
          profile: mobileProfile ? 'mobile' : 'desktop',
          mode: mobileStorageMode(),
          privateBase: mobilePrivateProjectsDir(),
          sharedBase: mobileSharedProjectsDir(),
          workspaces: listMobileWorkspaces(currentRoot),
        }),
      );
      return;
    }

    if (url.pathname === '/api/workspaces/create' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const name = sanitizeWorkspaceName(String(json.name || ''));
        if (!name) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Enter a project name (letters, numbers, dashes).' }));
          return;
        }
        if ([...activeRepls].some((r) => r.isTurnActive)) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Stop the running turn before switching projects' }));
          return;
        }
        // Every project gets its own folder. If the chosen name is already
        // taken, allocate the next free suffix (my-app, my-app-2, my-app-3…)
        // instead of rejecting or sharing a directory.
        let folderName = name;
        let target = path.resolve(path.join(mobileProjectsDir(), folderName));
        let counter = 2;
        while (fs.existsSync(target) && counter < 10000) {
          const suffix = `-${counter}`;
          folderName = `${name.slice(0, Math.max(1, WORKSPACE_NAME_MAX - suffix.length))}${suffix}`;
          target = path.resolve(path.join(mobileProjectsDir(), folderName));
          counter += 1;
        }
        const rel = path.relative(mobileProjectsDir(), target);
        if (rel.startsWith('..') || path.isAbsolute(rel) || fs.existsSync(target)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Could not allocate a unique project folder' }));
          return;
        }
        fs.mkdirSync(target, { recursive: true });
        const previousRoot = process.cwd();
        if (activeRepls.size === 0) process.chdir(target);
        saveChatOnly(false);
        for (const r of activeRepls) {
          try {
            r.switchWorkspace(target, previousRoot);
          } catch {
            // ignore individual session failures
          }
        }
        rememberMobileWorkspace(process.cwd());
        broadcastPayload(
          JSON.stringify({ type: 'workspace_changed', root: process.cwd(), chatOnly: false }),
        );
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            root: process.cwd(),
            created: true,
            name: folderName,
            requestedName: name,
            unique: folderName !== name,
            chatOnly: false,
          }),
        );
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/workspaces/delete' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const name = sanitizeWorkspaceName(String(json.name || ''));
        const base = mobileProjectsDir();
        const target = path.resolve(path.join(base, name));
        const rel = path.relative(base, target);
        if (!name || rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(target)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Project not found' }));
          return;
        }
        if (path.resolve(target) === path.resolve(process.cwd())) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Switch to another project before deleting this one' }));
          return;
        }
        if ([...activeRepls].some((r) => r.isTurnActive)) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Stop the running turn before deleting a project' }));
          return;
        }
        fs.rmSync(target, { recursive: true, force: true });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, name }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    // ---- Mobile-friendly file manager API (workspace-scoped) ----
    const resolveManagerPath = (raw: unknown): { abs: string; rel: string } | { error: string } => {
      const root = path.resolve(process.cwd());
      const relInput = String(raw ?? '').replace(/\\/g, '/').trim();
      const abs = path.resolve(root, relInput || '.');
      const rel = path.relative(root, abs).replace(/\\/g, '/');
      if (rel.startsWith('..') || path.isAbsolute(rel)) {
        return { error: 'Path is outside the project workspace' };
      }
      if (rel && isInternalWorkspacePath(rel)) {
        return { error: 'That internal folder is managed by Mugil' };
      }
      if (fs.existsSync(abs)) {
        try {
          const realRoot = fs.realpathSync(root);
          const realTarget = fs.realpathSync(abs);
          const realRel = path.relative(realRoot, realTarget);
          if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
            return { error: 'Path escapes the project workspace' };
          }
        } catch {
          return { error: 'Path is not accessible' };
        }
      }
      return { abs, rel };
    };

    if (url.pathname === '/api/files/create' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const resolved = resolveManagerPath(json.path);
        if ('error' in resolved) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: resolved.error }));
          return;
        }
        if (!resolved.rel) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'File name is required' }));
          return;
        }
        if (fs.existsSync(resolved.abs)) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'A file or folder with that name already exists' }));
          return;
        }
        if (json.type === 'dir') {
          fs.mkdirSync(resolved.abs, { recursive: true });
        } else {
          fs.mkdirSync(path.dirname(resolved.abs), { recursive: true });
          fs.writeFileSync(resolved.abs, typeof json.content === 'string' ? json.content : '', 'utf-8');
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, path: resolved.rel, type: json.type === 'dir' ? 'dir' : 'file' }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/files/save' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req, 8 * 1024 * 1024);
        const resolved = resolveManagerPath(json.path);
        if ('error' in resolved) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: resolved.error }));
          return;
        }
        if (!resolved.rel || !fs.existsSync(resolved.abs) || !fs.statSync(resolved.abs).isFile()) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'File not found' }));
          return;
        }
        if (typeof json.content !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'content must be a string' }));
          return;
        }
        fs.writeFileSync(resolved.abs, json.content, 'utf-8');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, path: resolved.rel }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/files/rename' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const from = resolveManagerPath(json.from);
        const to = resolveManagerPath(json.to);
        if ('error' in from) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: from.error }));
          return;
        }
        if ('error' in to) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: to.error }));
          return;
        }
        if (!from.rel || !to.rel || !fs.existsSync(from.abs)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Source not found' }));
          return;
        }
        if (fs.existsSync(to.abs)) {
          res.writeHead(409, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Destination already exists' }));
          return;
        }
        fs.mkdirSync(path.dirname(to.abs), { recursive: true });
        fs.renameSync(from.abs, to.abs);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, from: from.rel, to: to.rel }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/files/delete' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const resolved = resolveManagerPath(json.path);
        if ('error' in resolved) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: resolved.error }));
          return;
        }
        if (!resolved.rel || !fs.existsSync(resolved.abs)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'File or folder not found' }));
          return;
        }
        fs.rmSync(resolved.abs, { recursive: true, force: true });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, path: resolved.rel }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/files/import' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req, 64 * 1024 * 1024);
        const dir = resolveManagerPath(json.dir ?? '');
        if ('error' in dir) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: dir.error }));
          return;
        }
        const incoming = Array.isArray(json.files) ? json.files : [];
        if (incoming.length === 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'No files selected' }));
          return;
        }
        if (incoming.length > MAX_FILE_IMPORT_COUNT) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({ error: `Import up to ${MAX_FILE_IMPORT_COUNT} files at a time` }),
          );
          return;
        }
        // Validate everything before writing anything, so a bad entry cannot
        // leave a half-imported folder behind.
        const planned: Array<{ abs: string; rel: string; buf: Buffer }> = [];
        let total = 0;
        for (const item of incoming) {
          const rawRel = String(item?.relativePath || item?.name || '')
            .replace(/\\/g, '/')
            .replace(/^\/+/, '');
          const parts = rawRel
            .split('/')
            .filter((p) => p && p !== '.' && p !== '..')
            .map((p) =>
              Array.from(p)
                .map((ch) => (ch.charCodeAt(0) < 32 || '<>:"|?*'.includes(ch) ? '_' : ch))
                .join('')
                .trim(),
            )
            .filter(Boolean);
          if (parts.length === 0) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'A selected file has an invalid name' }));
            return;
          }
          const relToDir = parts.join('/');
          const resolved = resolveManagerPath(path.join(dir.rel, relToDir));
          if ('error' in resolved) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: resolved.error }));
            return;
          }
          const buf = Buffer.from(typeof item?.dataBase64 === 'string' ? item.dataBase64 : '', 'base64');
          total += buf.length;
          if (total > MAX_FILE_IMPORT_BYTES) {
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                error: `Selected files exceed the ${Math.round(MAX_FILE_IMPORT_BYTES / (1024 * 1024))} MB import limit`,
              }),
            );
            return;
          }
          planned.push({ abs: resolved.abs, rel: resolved.rel, buf });
        }
        if (dir.rel !== '') fs.mkdirSync(dir.abs, { recursive: true });
        const imported: Array<{ path: string; size: number }> = [];
        for (const item of planned) {
          fs.mkdirSync(path.dirname(item.abs), { recursive: true });
          let target = item.abs;
          if (fs.existsSync(target)) {
            const ext = path.extname(target);
            const stem = target.slice(0, target.length - ext.length);
            let n = 2;
            while (fs.existsSync(`${stem} (${n})${ext}`)) n += 1;
            target = `${stem} (${n})${ext}`;
          }
          fs.writeFileSync(target, item.buf);
          imported.push({
            path: path.relative(path.resolve(process.cwd()), target).replace(/\\/g, '/'),
            size: item.buf.length,
          });
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, imported }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/files' && req.method === 'GET') {
      try {
        const chatOnlyNow =
          activeRepls.size > 0
            ? [...activeRepls].every((r) => r.isChatOnly())
            : loadChatOnly();
        if (chatOnlyNow) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ root: '', files: [], chatOnly: true }));
          return;
        }
        const root = process.cwd();
        const limitParam = Number(url.searchParams.get('limit'));
        const limit =
          Number.isFinite(limitParam) && limitParam > 0 ? Math.min(5000, Math.floor(limitParam)) : 200;
        const files = listWorkspaceFiles(root, limit);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ root, files }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/file' && req.method === 'GET') {
      const filePath = url.searchParams.get('path');
      if (!filePath) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'path parameter required' }));
        return;
      }
      const root = path.resolve(process.cwd());
      const resolved = path.resolve(root, filePath);
      const rel = path.relative(root, resolved);
      if (rel.startsWith('..') || path.isAbsolute(rel) || !fs.existsSync(resolved)) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'file not found or outside workspace' }));
        return;
      }
      try {
        const realRoot = fs.realpathSync(root);
        const realTarget = fs.realpathSync(resolved);
        const realRel = path.relative(realRoot, realTarget);
        if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
          res.writeHead(403, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'forbidden: file outside workspace via symlink' }));
          return;
        }
      } catch {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'file not found' }));
        return;
      }
      try {
        const ext = path.extname(resolved).toLowerCase();
        const mimeTypes: Record<string, string> = {
          '.png': 'image/png',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.gif': 'image/gif',
          '.webp': 'image/webp',
          '.svg': 'image/svg+xml',
          '.ico': 'image/x-icon',
          '.bmp': 'image/bmp',
          '.mp3': 'audio/mpeg',
          '.wav': 'audio/wav',
          '.ogg': 'audio/ogg',
          '.mp4': 'video/mp4',
          '.webm': 'video/webm',
          '.pdf': 'application/pdf',
          '.json': 'application/json; charset=utf-8',
          '.html': 'text/html; charset=utf-8',
          '.css': 'text/css; charset=utf-8',
          '.js': 'text/javascript; charset=utf-8',
          '.ts': 'text/plain; charset=utf-8',
          '.txt': 'text/plain; charset=utf-8',
          '.md': 'text/markdown; charset=utf-8',
        };
        const mime = mimeTypes[ext];
        if (
          mime &&
          (mime.startsWith('image/') ||
            mime.startsWith('audio/') ||
            mime.startsWith('video/') ||
            mime === 'application/pdf')
        ) {
          const buf = fs.readFileSync(resolved);
          res.writeHead(200, { 'Content-Type': mime, 'Content-Length': buf.length });
          res.end(buf);
          return;
        }
        const content = fs.readFileSync(resolved, 'utf8');
        res.writeHead(200, { 'Content-Type': mime || 'text/plain; charset=utf-8' });
        res.end(content);
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/attachments' && req.method === 'POST') {
      try {
        const payload = (await readJsonBody(req, 36 * 1024 * 1024)) as {
          name?: string;
          mime?: string;
          dataBase64?: string;
        };
        const name = sanitizeAttachmentName(payload.name || '');
        if (!name) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Attachment name is required' }));
          return;
        }
        if (typeof payload.dataBase64 !== 'string' || payload.dataBase64.length === 0) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Attachment data is required' }));
          return;
        }
        const buf = Buffer.from(payload.dataBase64, 'base64');
        if (buf.length === 0 || buf.length > MAX_ATTACHMENT_BYTES) {
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: `Attachment must be between 1 byte and ${MAX_ATTACHMENT_BYTES} bytes`,
            }),
          );
          return;
        }

        const ext = path.extname(name).toLowerCase();
        const imageMime = sniffImageMime(buf);
        const officeMime = sniffOfficeMime(buf, ext);
        const isTextDocument =
          !imageMime &&
          !officeMime &&
          !OFFICE_DOCUMENT_EXTS.has(ext) &&
          Boolean(DOCUMENT_MIME[ext]) &&
          !buf.includes(0);
        if (!imageMime && !officeMime && !isTextDocument) {
          res.writeHead(415, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error:
                'Unsupported attachment. Use PNG/JPEG/GIF/WebP, a PDF/DOCX document, or a plain-text document (.txt, .md, .csv, .json, .log).',
            }),
          );
          return;
        }
        if (officeMime && buf.length > MAX_OFFICE_ATTACHMENT_BYTES) {
          res.writeHead(413, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              error: `PDF/DOCX attachments must be ${MAX_OFFICE_ATTACHMENT_BYTES} bytes or smaller`,
            }),
          );
          return;
        }

        const root = attachmentRoot();
        fs.mkdirSync(root, { recursive: true, mode: 0o700 });
        pruneAttachments(root);
        const id = generatePqId('att');
        const dir = path.join(root, id);
        fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
        const target = path.join(dir, name);
        fs.writeFileSync(target, buf, { mode: 0o600 });

        const relPath = path.relative(process.cwd(), target).split(path.sep).join('/');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            attachment: {
              id,
              name,
              mime: imageMime || officeMime || DOCUMENT_MIME[ext],
              size: buf.length,
              kind: imageMime ? 'image' : 'document',
              path: relPath,
              workspace: path.resolve(process.cwd()),
            },
          }),
        );
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/image-models' && req.method === 'GET') {
      try {
        const { IMAGE_PROVIDERS, fetchImageModelsFromProvider } = await import('@mugil-ide/core');
        const env = readUserEnv();
        const requestedProvider = (url.searchParams.get('provider') || '').trim().toLowerCase();
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const keyByProvider: Record<string, string | undefined> = {
          openai:
            process.env.OPENAI_API_KEY || env.OPENAI_API_KEY || engine.config.openaiApiKey,
          together:
            process.env.TOGETHER_API_KEY || env.TOGETHER_API_KEY || engine.config.togetherApiKey,
          openrouter:
            process.env.OPENROUTER_API_KEY ||
            env.OPENROUTER_API_KEY ||
            engine.config.openRouterApiKey,
          vercel:
            process.env.VERCEL_API_KEY ||
            process.env.AI_GATEWAY_API_KEY ||
            env.VERCEL_API_KEY ||
            env.AI_GATEWAY_API_KEY ||
            engine.config.vercelApiKey,
          opencode:
            process.env.OPENCODE_API_KEY || env.OPENCODE_API_KEY || engine.config.opencodeApiKey,
          cloudflare:
            process.env.CLOUDFLARE_API_KEY ||
            env.CLOUDFLARE_API_KEY ||
            engine.config.cloudflareApiKey,
          custom:
            process.env.CUSTOM_API_KEY || env.CUSTOM_API_KEY || engine.config.customApiKey,
        };
        const baseByProvider: Record<string, string | undefined> = {
          openai: engine.config.openaiBaseUrl,
          together: engine.config.togetherBaseUrl,
          openrouter: engine.config.openRouterBaseUrl,
          vercel: engine.config.vercelBaseUrl,
          opencode: engine.config.opencodeBaseUrl,
          cloudflare: engine.config.cloudflareBaseUrl,
          custom:
            process.env.CUSTOM_BASE_URL || env.CUSTOM_BASE_URL || engine.config.customBaseUrl,
        };
        const cloudflareAccountId =
          process.env.CLOUDFLARE_ACCOUNT_ID ||
          env.CLOUDFLARE_ACCOUNT_ID ||
          engine.config.cloudflareAccountId;
        const configuredMap: Record<string, boolean> = {
          pollinations: true,
          mock: true,
          openai: Boolean(keyByProvider.openai),
          together: Boolean(keyByProvider.together),
          openrouter: Boolean(keyByProvider.openrouter),
          vercel: Boolean(keyByProvider.vercel),
          opencode: Boolean(keyByProvider.opencode),
          cloudflare: Boolean(keyByProvider.cloudflare && cloudflareAccountId),
          custom: Boolean(baseByProvider.custom),
        };
        const mergeCatalogEntries = (
          cached: Array<any>,
          live: Array<any>,
        ): Array<any> => {
          const map = new Map<string, any>();
          for (const m of cached) {
            if (!m || !m.id) continue;
            map.set(m.id, {
              id: m.id,
              name: m.name || m.id,
              outputModalities: m.outputModalities,
              supportsImageGen: m.supportsImageGen,
              isMoe: m.isMoe,
              source: 'catalog',
            });
          }
          for (const m of live) {
            if (!m || !m.id) continue;
            const existing = map.get(m.id);
            map.set(m.id, {
              id: m.id,
              name: m.name || existing?.name || m.id,
              outputModalities: m.outputModalities || existing?.outputModalities,
              supportsImageGen:
                m.supportsImageGen !== undefined ? m.supportsImageGen : existing?.supportsImageGen,
              isMoe: m.isMoe || existing?.isMoe,
              source: 'catalog',
            });
          }
          return Array.from(map.values());
        };
        const candidates = IMAGE_PROVIDERS.filter((p) => p.id !== 'auto');
        const newlyDiscovered: Array<any> = [];
        const providers = await Promise.all(
          candidates.map(async (p) => {
            const configured = Boolean(configuredMap[p.id]);
            if (p.id === 'mock') {
              return {
                ...p,
                configured: true,
                imageModels: p.models,
                allModels: p.models,
                catalogChecked: true,
              };
            }
            const cachedForProv = probedModelsCache.filter(
              (m) => String(m?.provider || '').toLowerCase() === p.id,
            );
            const shouldProbe =
              configured &&
              (requestedProvider
                ? requestedProvider === p.id
                : p.id !== 'pollinations' && (forceRefresh || cachedForProv.length === 0 || p.id === 'openrouter'));
            let liveAll: Array<any> = [];
            let liveImg: Array<any> = [];
            let catalogChecked = cachedForProv.length > 0;
            let catalogError: string | undefined;
            if (shouldProbe) {
              const catalog = await fetchImageModelsFromProvider({
                provider: p.id,
                apiKey: keyByProvider[p.id],
                baseUrl: baseByProvider[p.id],
                accountId: p.id === 'cloudflare' ? cloudflareAccountId : undefined,
                timeoutMs: 4000,
              });
              liveAll = catalog.allModels;
              liveImg = catalog.imageModels;
              catalogChecked = catalogChecked || catalog.catalogChecked;
              catalogError = catalog.catalogError;
              for (const entry of liveImg) {
                if (!probedModelsCache.some((m) => m.provider === p.id && m.id === entry.id)) {
                  newlyDiscovered.push({
                    ...entry,
                    provider: p.id,
                    providerLabel: p.name,
                    isLocal: false,
                    configured: true,
                    contextWindow: 128000,
                  });
                }
              }
            }
            const allModels = mergeCatalogEntries(cachedForProv, liveAll);
            const imageModels = mergeCatalogEntries(
              cachedForProv.filter((m) => m.supportsImageGen === true),
              liveImg,
            );
            return {
              ...p,
              configured,
              imageModels,
              allModels,
              catalogChecked,
              ...(catalogError && !catalogChecked ? { catalogError } : {}),
            };
          }),
        );
        if (newlyDiscovered.length > 0) {
          probedModelsCache = [...probedModelsCache, ...newlyDiscovered];
          if (activeRepl) activeRepl.setAvailableModels(probedModelsCache);
        }
        const advertisedImageModels = providers
          .filter((p) => p.id !== 'mock')
          .flatMap((p) =>
            (p.imageModels || []).map((m: any) => ({
              ...m,
              provider: p.id,
              providerName: p.name,
            })),
          );
        const selectedProvider = (
          process.env.MUGIL_IDE_IMAGE_PROVIDER ||
          env.MUGIL_IDE_IMAGE_PROVIDER ||
          ''
        ).trim();
        const selectedModel = (
          process.env.MUGIL_IDE_IMAGE_MODEL ||
          env.MUGIL_IDE_IMAGE_MODEL ||
          ''
        ).trim();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            providers,
            advertisedImageModels,
            selected: {
              provider: selectedProvider,
              model: selectedModel,
            },
            activeChatModel: activeModel,
            activeChatProvider: engine.config.provider,
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/image-config' && req.method === 'POST') {
      try {
        const { deleteUserEnvKeys, IMAGE_PROVIDERS } = await import('@mugil-ide/core');
        const payload = (await readJsonBody(req)) as {
          provider?: string;
          model?: string;
        };
        const provider = String(payload.provider || '').trim().toLowerCase();
        const model = String(payload.model || '').trim();
        const validProviders = new Set(
          IMAGE_PROVIDERS.filter((p) => p.id !== 'auto').map((p) => p.id),
        );
        if (provider && !validProviders.has(provider)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              ok: false,
              error: `Invalid image provider "${provider}". Automatic default fallback is disabled.`,
            }),
          );
          return;
        }
        if (provider && provider !== 'mock' && !model) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              ok: false,
              error: 'Please select or enter an explicit image generation model ID.',
            }),
          );
          return;
        }
        const toSave: Record<string, string> = {};
        const toDelete: string[] = [];
        if (provider) {
          toSave.MUGIL_IDE_IMAGE_PROVIDER = provider;
          process.env.MUGIL_IDE_IMAGE_PROVIDER = provider;
        } else {
          toDelete.push('MUGIL_IDE_IMAGE_PROVIDER');
          delete process.env.MUGIL_IDE_IMAGE_PROVIDER;
        }
        if (model) {
          toSave.MUGIL_IDE_IMAGE_MODEL = model;
          process.env.MUGIL_IDE_IMAGE_MODEL = model;
        } else {
          toDelete.push('MUGIL_IDE_IMAGE_MODEL');
          delete process.env.MUGIL_IDE_IMAGE_MODEL;
        }
        if (Object.keys(toSave).length > 0) writeUserEnv(toSave);
        if (toDelete.length > 0) deleteUserEnvKeys(toDelete);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            selected: { provider, model },
          }),
        );
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false, error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/generate-image' && req.method === 'POST') {
      try {
        const payload = (await readJsonBody(req)) as {
          prompt?: string;
          path?: string;
          size?: string;
          style?: string;
          provider?: string;
          model?: string;
          persist?: boolean;
          confirmed?: boolean;
        };
        if (!payload.prompt) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: false, error: 'prompt parameter is required' }));
          return;
        }
        const env = readUserEnv();
        const isEnvMock = process.env.MUGIL_IDE_MOCK === '1';
        const resolvedProvider = (
          payload.provider ||
          process.env.MUGIL_IDE_IMAGE_PROVIDER ||
          env.MUGIL_IDE_IMAGE_PROVIDER ||
          ''
        )
          .trim()
          .toLowerCase();
        const resolvedModel = (
          payload.model ||
          process.env.MUGIL_IDE_IMAGE_MODEL ||
          env.MUGIL_IDE_IMAGE_MODEL ||
          ''
        ).trim();

        if (!isEnvMock && resolvedProvider !== 'mock') {
          if (!resolvedProvider || resolvedProvider === 'auto' || !resolvedModel) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                ok: false,
                error:
                  'Please select an image generation provider and model first. Automatic default fallback is disabled.',
              }),
            );
            return;
          }
        }

        const {
          resolveInsideWorkspace,
          generateImage,
          captureFile,
          pushEdit,
          fetchImageModelsFromProvider,
        } = await import('@mugil-ide/core');

        const keyByProvider: Record<string, string | undefined> = {
          openai:
            process.env.OPENAI_API_KEY || env.OPENAI_API_KEY || engine.config.openaiApiKey,
          together:
            process.env.TOGETHER_API_KEY || env.TOGETHER_API_KEY || engine.config.togetherApiKey,
          openrouter:
            process.env.OPENROUTER_API_KEY ||
            env.OPENROUTER_API_KEY ||
            engine.config.openRouterApiKey,
          vercel:
            process.env.VERCEL_API_KEY ||
            process.env.AI_GATEWAY_API_KEY ||
            env.VERCEL_API_KEY ||
            env.AI_GATEWAY_API_KEY ||
            engine.config.vercelApiKey,
          opencode:
            process.env.OPENCODE_API_KEY || env.OPENCODE_API_KEY || engine.config.opencodeApiKey,
          cloudflare:
            process.env.CLOUDFLARE_API_KEY ||
            env.CLOUDFLARE_API_KEY ||
            engine.config.cloudflareApiKey,
          custom:
            process.env.CUSTOM_API_KEY || env.CUSTOM_API_KEY || engine.config.customApiKey,
        };
        const baseByProvider: Record<string, string | undefined> = {
          openai: engine.config.openaiBaseUrl,
          together: engine.config.togetherBaseUrl,
          openrouter: engine.config.openRouterBaseUrl,
          vercel: engine.config.vercelBaseUrl,
          opencode: engine.config.opencodeBaseUrl,
          cloudflare: engine.config.cloudflareBaseUrl,
          custom:
            process.env.CUSTOM_BASE_URL || env.CUSTOM_BASE_URL || engine.config.customBaseUrl,
        };
        const cloudflareAccountId =
          process.env.CLOUDFLARE_ACCOUNT_ID ||
          env.CLOUDFLARE_ACCOUNT_ID ||
          engine.config.cloudflareAccountId;

        // Verify capability against the cached/live provider catalog unless mock or user already confirmed.
        if (!isEnvMock && resolvedProvider !== 'mock' && payload.confirmed !== true) {
          const cachedForProv = probedModelsCache
            .filter((m) => String(m?.provider || '').toLowerCase() === resolvedProvider)
            .map((m) => ({
              id: m.id,
              name: m.name || m.id,
              outputModalities: m.outputModalities,
              supportsImageGen: m.supportsImageGen,
              isMoe: m.isMoe,
              source: 'catalog' as const,
            }));
          const cachedImg = cachedForProv.filter((m) => m.supportsImageGen === true);
          let verified = cachedImg.some((m) => m.id === resolvedModel);
          let advisedModels: Array<any> = cachedImg;
          if (!verified) {
            const catalog = await fetchImageModelsFromProvider({
              provider: resolvedProvider,
              apiKey: keyByProvider[resolvedProvider],
              baseUrl: baseByProvider[resolvedProvider],
              accountId: resolvedProvider === 'cloudflare' ? cloudflareAccountId : undefined,
              timeoutMs: 3500,
            });
            verified = catalog.imageModels.some((m) => m.id === resolvedModel);
            advisedModels = catalog.imageModels.length > 0 ? catalog.imageModels : cachedImg;
          }
          if (!verified) {
            const hasAdvised = advisedModels.length > 0;
            res.writeHead(409, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                ok: false,
                needsConfirmation: true,
                reason: hasAdvised ? 'not_in_image_catalog' : 'capability_unknown',
                advisedModels,
                error: hasAdvised
                  ? `"${resolvedModel}" is not listed as image-generation capable in ${resolvedProvider}'s API catalog. Consider using one of the advised models below, or confirm to run with "${resolvedModel}".`
                  : `${resolvedProvider}'s catalog does not confirm whether "${resolvedModel}" supports image generation. Please confirm it is capable of image generation before running.`,
              }),
            );
            return;
          }
        }

        const defaultPath = `assets/generated-${Date.now()}.png`;
        const targetPath = payload.path || defaultPath;
        const root = path.resolve(process.cwd());
        const { target: resolved, error } = resolveInsideWorkspace(root, targetPath);
        if (error) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: error.replace(/^Error: /, '') }));
          return;
        }

        if (payload.persist && resolvedProvider && (resolvedProvider === 'mock' || resolvedModel)) {
          const toSave: Record<string, string> = {
            MUGIL_IDE_IMAGE_PROVIDER: resolvedProvider,
          };
          process.env.MUGIL_IDE_IMAGE_PROVIDER = resolvedProvider;
          if (resolvedModel) {
            toSave.MUGIL_IDE_IMAGE_MODEL = resolvedModel;
            process.env.MUGIL_IDE_IMAGE_MODEL = resolvedModel;
          }
          writeUserEnv(toSave);
        }

        // The generator may adjust the extension to match the bytes it writes,
        // so snapshot the pre-write state of every path it could land on.
        const stem = resolved.slice(0, resolved.length - path.extname(resolved).length);
        const beforeByPath = new Map<string, ReturnType<typeof captureFile>>();
        for (const candidate of [
          resolved,
          `${stem}.png`,
          `${stem}.jpg`,
          `${stem}.jpeg`,
          `${stem}.webp`,
          `${stem}.gif`,
          `${stem}.svg`,
        ]) {
          if (fs.existsSync(candidate)) beforeByPath.set(candidate, captureFile(root, candidate));
        }

        const result = await generateImage({
          prompt: payload.prompt,
          outputPath: resolved,
          size: payload.size,
          style: payload.style,
          provider: isEnvMock ? resolvedProvider || 'mock' : resolvedProvider,
          model: resolvedModel || undefined,
          apiKey: keyByProvider[resolvedProvider],
          baseUrl: baseByProvider[resolvedProvider],
          noFallback: !isEnvMock && resolvedProvider !== 'mock',
          requireModel: !isEnvMock && resolvedProvider !== 'mock',
          workspaceRoot: root,
        });

        if (!result.success) {
          res.writeHead(502, { 'Content-Type': 'application/json' });
          res.end(
            JSON.stringify({
              ok: false,
              error:
                result.error ||
                result.fallbackReasons?.join('; ') ||
                'Image generation failed for the selected provider and model.',
              result,
            }),
          );
          return;
        }

        const written = path.resolve(root, result.path);
        const isSvg = result.format === 'svg';
        const afterBuf = fs.existsSync(written) ? fs.readFileSync(written) : Buffer.alloc(0);
        const undoNote = pushEdit(root, {
          path: written,
          before: beforeByPath.get(written) ?? { content: '', existed: false },
          after: {
            content: isSvg ? afterBuf.toString('utf-8') : afterBuf.toString('base64'),
            existed: true,
            isBinary: !isSvg,
          },
        });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            result,
            undoNote: undoNote || undefined,
            fileUrl: `/api/file?path=${encodeURIComponent(result.path)}`,
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/undo' && req.method === 'POST') {
      try {
        const { undoLast } = await import('@mugil-ide/core');
        const resUndo = undoLast(process.cwd());
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, result: resUndo }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/diffs' && req.method === 'GET') {
      try {
        const chatOnlyNow =
          activeRepls.size > 0
            ? [...activeRepls].every((r) => r.isChatOnly())
            : loadChatOnly();
        if (chatOnlyNow) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ diffs: [], chatOnly: true }));
          return;
        }
        const { getRecordedEdits } = await import('@mugil-ide/core');
        const root = process.cwd();
        const edits = getRecordedEdits(root);
        const diffs = await Promise.all(
          edits.map(async (e) => {
            const beforeText = e.before.existed ? e.before.content : '';
            const afterText = e.after.existed ? e.after.content : '';
            const isBinary = Boolean(e.before.isBinary || e.after.isBinary);
            const tooLarge =
              isBinary ||
              beforeText.split('\n').length > MAX_DIFF_LINES ||
              afterText.split('\n').length > MAX_DIFF_LINES ||
              beforeText.length > MAX_DIFF_CHARS ||
              afterText.length > MAX_DIFF_CHARS;
            // Bounded patch: never feed huge, dissimilar files to the diff
            // engine (worst case O(N·M) — it blocks the event loop and the
            // request appears to hang). The UI shows a skip notice instead.
            // In-cap patches run on a worker thread (see diffRunner.ts).
            const patch = tooLarge
              ? ''
              : await cachedDiffPatch(
                  `${e.rel}\u0000${hashFileContent(beforeText)}\u0000${hashFileContent(afterText)}\u0000${e.before.existed ? 1 : 0}${e.after.existed ? 1 : 0}`,
                  () =>
                    diffRunner.computePatch({
                      file1: `a/${e.rel}`,
                      file2: `b/${e.rel}`,
                      before: beforeText,
                      after: afterText,
                      header1: e.before.existed ? 'original' : 'created',
                      header2: e.after.existed ? 'modified' : 'deleted',
                    }),
                );
            return {
              path: e.path,
              rel: e.rel,
              action: !e.before.existed ? 'created' : !e.after.existed ? 'deleted' : 'modified',
              skipped: tooLarge,
              binary: isBinary,
              before: tooLarge ? beforeText.slice(0, MAX_PREVIEW_CHARS) : beforeText,
              after: tooLarge ? afterText.slice(0, MAX_PREVIEW_CHARS) : afterText,
              patch,
            };
          }),
        );
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, diffs }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/diff/hunk-apply' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const { path: relPath, hunk, revert } = json;
        if (!relPath || typeof relPath !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'path parameter required' }));
          return;
        }
        const root = process.cwd();
        // Same containment contract as the agent tools: no lexical or symlink
        // escapes out of the workspace.
        const { resolveInsideWorkspace, captureFile, pushEdit } = await import('@mugil-ide/core');
        const { target: fullPath, error: pathError } = resolveInsideWorkspace(root, relPath);
        if (pathError) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: pathError }));
          return;
        }
        if (!fs.existsSync(fullPath)) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'File not found' }));
          return;
        }
        if (hunk && typeof hunk === 'string') {
          // Apply with the same engine that produced the hunk: position-aware
          // (not a first-substring match), and immune to dollar-pattern
          // expansion in added lines (String.replace treats those as refs).
          const { parsePatch, applyPatch, reversePatch } = await import('diff');
          const at = hunk.indexOf('@@');
          const hunkText = hunk.slice(at < 0 ? 0 : at);
          let updated: string | false = false;
          try {
            const parsed = parsePatch(hunkText)[0];
            if (!parsed) throw new Error('empty patch');
            const patch = revert ? reversePatch(parsed) : parsed;
            updated = applyPatch(fs.readFileSync(fullPath, 'utf-8'), patch, { fuzzFactor: 0 });
          } catch {
            updated = false;
          }
          if (typeof updated === 'string') {
            const beforeState = captureFile(root, fullPath);
            fs.writeFileSync(fullPath, updated, 'utf-8');
            const afterState = captureFile(root, fullPath);
            const undoNote = pushEdit(root, {
              path: fullPath,
              before: beforeState,
              after: afterState,
            });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, applied: true, undoNote: undoNote || undefined }));
            return;
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({ ok: true, applied: false, note: 'Hunk did not match file content' }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/debugger' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          enabled: globalStepDebugger.isEnabled(),
          pending: globalStepDebugger.getPendingBreakpoints(),
        }),
      );
      return;
    }

    if (url.pathname === '/api/debugger' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        if (typeof json.enabled === 'boolean') {
          globalStepDebugger.setEnabled(json.enabled);
        }
        if (json.action && json.id) {
          globalStepDebugger.resolveBreakpoint(json.id, {
            action: json.action,
            modifiedArguments: json.modifiedArguments,
            skipOutput: json.skipOutput,
          });
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, enabled: globalStepDebugger.isEnabled() }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/keys' && req.method === 'GET') {
      try {
        const { readUserEnv, detectOpenCodeSubscription, fetchOpenCodeProviderNames } =
          await import('@mugil-ide/core');
        const { PROVIDERS, maskKey } = await import('../providers.js');
        const env = readUserEnv();
        const activeProvider = engine.config.provider;
        const providers = await Promise.all(
          PROVIDERS.map(async (p) => {
            const keyVal = env[p.keyVar] || process.env[p.keyVar] || '';
            const baseVal = p.baseVar ? env[p.baseVar] || process.env[p.baseVar] || '' : undefined;
            // The custom provider is usable as soon as a Base URL is set (its
            // key is optional for local/LAN OpenAI-compatible endpoints).
            const isConfigured = Boolean(
              p.id === 'custom' ? baseVal : keyVal || (p.custom && baseVal),
            );
            let label = p.label;
            if (p.id === 'opencode' && isConfigured) {
              try {
                const [isGo, providerNames] = await Promise.all([
                  detectOpenCodeSubscription(keyVal, 2000),
                  fetchOpenCodeProviderNames(keyVal, 2000),
                ]);
                // Prefer the workspace/provider name returned by the Console
                // models API; the plan labels are only an offline fallback.
                const providerName = (isGo ? providerNames.go : providerNames.zen) || '';
                const baseName = providerName || (isGo ? 'OpenCode Go' : 'OpenCode Zen');
                label = isGo
                  ? `${baseName} (Active Subscription)`
                  : `${baseName} (Pay-as-you-go Credits)`;
              } catch {
                /* fallback to default */
              }
            }
            return {
              id: p.id,
              label,
              url: p.url,
              keyVar: p.keyVar,
              baseVar: p.baseVar,
              isConfigured,
              isActive: p.id === activeProvider,
              isUnused: isConfigured && p.id !== activeProvider,
              maskedKey: keyVal ? maskKey(keyVal) : '',
              baseUrl: baseVal || '',
              defaultBaseUrl: p.defaultBaseUrl || '',
              custom: Boolean(p.custom),
              local: Boolean(p.local),
              openaiCompatible: Boolean(p.openaiCompatible),
            };
          }),
        );
        const unusedCount = providers.filter((p) => p.isUnused).length;
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ providers, activeProvider, unusedCount }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/keys' && req.method === 'POST') {
      try {
        const { writeUserEnv } = await import('@mugil-ide/core');
        const json = await readJsonBody(req);
        const { keyVar, value, baseVar, baseUrl, provider: rawProvider, model } = json;
        const provider = rawProvider === 'openai-custom' ? 'custom' : rawProvider;

        const ALLOWED_KEY_VARS = new Set([
          'CUSTOM_API_KEY',
          'OPENROUTER_API_KEY',
          'OPENAI_API_KEY',
          'ANTHROPIC_API_KEY',
          'VERCEL_API_KEY',
          'CLOUDFLARE_API_KEY',
          'CLOUDFLARE_ACCOUNT_ID',
          'TOGETHER_API_KEY',
          'OPENCODE_API_KEY',
        ]);
        const ALLOWED_BASE_VARS = new Set([
          'CUSTOM_BASE_URL',
          'OPENROUTER_BASE_URL',
          'OPENAI_BASE_URL',
          'ANTHROPIC_BASE_URL',
          'OLLAMA_BASE_URL',
          'LMSTUDIO_BASE_URL',
          'LLAMACPP_BASE_URL',
          'VERCEL_BASE_URL',
          'CLOUDFLARE_BASE_URL',
          'TOGETHER_BASE_URL',
          'OPENCODE_BASE_URL',
        ]);

        if (keyVar && !ALLOWED_KEY_VARS.has(keyVar)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Unauthorized environment key variable: ${keyVar}` }));
          return;
        }
        if (baseVar && !ALLOWED_BASE_VARS.has(baseVar)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `Unauthorized environment base variable: ${baseVar}` }));
          return;
        }

        const normalizedBaseUrl =
          typeof baseUrl === 'string' ? baseUrl.trim().replace(/\/+$/, '') : '';
        const trimmedKey = typeof value === 'string' ? value.trim() : '';
        const trimmedModel = typeof model === 'string' ? model.trim() : '';

        if (normalizedBaseUrl) {
          if (!baseVar) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'baseVar is required when saving a Base URL' }));
            return;
          }
          if (!isValidProviderBaseUrl(baseVar, normalizedBaseUrl)) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                error: `Disallowed Base URL for ${baseVar}: built-in providers only accept their official domain, loopback, or local endpoints. Use the Custom provider (Base URL) for any other OpenAI-compatible API.`,
              }),
            );
            return;
          }
        }

        // The custom provider needs a Base URL before it can be selected.
        if (provider === 'custom' && !normalizedBaseUrl) {
          const existingEnv = await import('@mugil-ide/core').then((m) => m.readUserEnv());
          const existingBase =
            process.env.CUSTOM_BASE_URL || existingEnv.CUSTOM_BASE_URL || engine.config.customBaseUrl;
          if (!existingBase) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(
              JSON.stringify({
                error: 'Base URL is required for a custom provider (e.g. https://api.deepseek.com/v1).',
              }),
            );
            return;
          }
        }

        const toSave: Record<string, string> = {};
        if (keyVar && trimmedKey) {
          toSave[keyVar] = trimmedKey;
          process.env[keyVar] = trimmedKey;
          if (keyVar === 'CUSTOM_API_KEY') engine.config.customApiKey = trimmedKey;
          if (keyVar === 'OPENROUTER_API_KEY') engine.config.openRouterApiKey = trimmedKey;
          if (keyVar === 'OPENAI_API_KEY') engine.config.openaiApiKey = trimmedKey;
          if (keyVar === 'ANTHROPIC_API_KEY') engine.config.anthropicApiKey = trimmedKey;
          if (keyVar === 'VERCEL_API_KEY') engine.config.vercelApiKey = trimmedKey;
          if (keyVar === 'CLOUDFLARE_API_KEY') engine.config.cloudflareApiKey = trimmedKey;
          if (keyVar === 'TOGETHER_API_KEY') engine.config.togetherApiKey = trimmedKey;
          if (keyVar === 'OPENCODE_API_KEY') engine.config.opencodeApiKey = trimmedKey;
          if (keyVar === 'CLOUDFLARE_ACCOUNT_ID') engine.config.cloudflareAccountId = trimmedKey;
        }
        if (baseVar && normalizedBaseUrl) {
          toSave[baseVar] = normalizedBaseUrl;
          process.env[baseVar] = normalizedBaseUrl;
          if (baseVar === 'CUSTOM_BASE_URL') engine.config.customBaseUrl = normalizedBaseUrl;
          if (baseVar === 'OPENROUTER_BASE_URL') engine.config.openRouterBaseUrl = normalizedBaseUrl;
          if (baseVar === 'OPENAI_BASE_URL') engine.config.openaiBaseUrl = normalizedBaseUrl;
          if (baseVar === 'ANTHROPIC_BASE_URL') engine.config.anthropicBaseUrl = normalizedBaseUrl;
          if (baseVar === 'OLLAMA_BASE_URL') engine.config.ollamaBaseUrl = normalizedBaseUrl;
          if (baseVar === 'LMSTUDIO_BASE_URL') engine.config.lmstudioBaseUrl = normalizedBaseUrl;
          if (baseVar === 'VERCEL_BASE_URL') engine.config.vercelBaseUrl = normalizedBaseUrl;
          if (baseVar === 'CLOUDFLARE_BASE_URL') engine.config.cloudflareBaseUrl = normalizedBaseUrl;
          if (baseVar === 'TOGETHER_BASE_URL') engine.config.togetherBaseUrl = normalizedBaseUrl;
          if (baseVar === 'OPENCODE_BASE_URL') engine.config.opencodeBaseUrl = normalizedBaseUrl;
          if (baseVar === 'LLAMACPP_BASE_URL') engine.config.llamacppBaseUrl = normalizedBaseUrl;
        }
        if (provider) {
          toSave.AI_PROVIDER = provider;
          process.env.AI_PROVIDER = provider;
          engine.config.provider = provider;
        }
        if (trimmedModel) {
          toSave.CUSTOM_MODEL = trimmedModel;
          process.env.CUSTOM_MODEL = trimmedModel;
        }
        const savedFile = writeUserEnv(toSave);
        engine.reconfigure({
          ...engine.config,
          ...(toSave.CUSTOM_API_KEY ? { customApiKey: toSave.CUSTOM_API_KEY } : {}),
          ...(toSave.CUSTOM_BASE_URL ? { customBaseUrl: toSave.CUSTOM_BASE_URL } : {}),
          ...(toSave.OPENROUTER_API_KEY ? { openRouterApiKey: toSave.OPENROUTER_API_KEY } : {}),
          ...(toSave.OPENAI_API_KEY ? { openaiApiKey: toSave.OPENAI_API_KEY } : {}),
          ...(toSave.ANTHROPIC_API_KEY ? { anthropicApiKey: toSave.ANTHROPIC_API_KEY } : {}),
          ...(toSave.VERCEL_API_KEY ? { vercelApiKey: toSave.VERCEL_API_KEY } : {}),
          ...(toSave.CLOUDFLARE_API_KEY ? { cloudflareApiKey: toSave.CLOUDFLARE_API_KEY } : {}),
          ...(toSave.CLOUDFLARE_ACCOUNT_ID
            ? { cloudflareAccountId: toSave.CLOUDFLARE_ACCOUNT_ID }
            : {}),
          ...(toSave.TOGETHER_API_KEY ? { togetherApiKey: toSave.TOGETHER_API_KEY } : {}),
          ...(toSave.OPENCODE_API_KEY ? { opencodeApiKey: toSave.OPENCODE_API_KEY } : {}),
          ...(toSave.AI_PROVIDER ? { provider: toSave.AI_PROVIDER as any } : {}),
        });
        if (trimmedModel) {
          // Persists MUGIL_IDE_MODEL, switches activeModel and emits a status
          // frame so every connected client (desktop + Android) follows.
          await updateActiveModel(trimmedModel, engine.config.provider);
          for (const r of activeRepls) {
            try {
              r.setActiveModel(trimmedModel, engine.config.provider);
            } catch {
              // ignore individual session failures
            }
          }
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            savedFile,
            provider: engine.config.provider,
            activeModel,
            model: trimmedModel || undefined,
          }),
        );
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/keys' && req.method === 'DELETE') {
      try {
        const { readUserEnv, deleteUserEnvKeys, writeUserEnv } = await import('@mugil-ide/core');
        const { PROVIDERS } = await import('../providers.js');
        const json = await readJsonBody(req).catch(() => ({}));
        const { provider, keyVar, baseVar, unusedOnly, all } = json as {
          provider?: string;
          keyVar?: string;
          baseVar?: string;
          unusedOnly?: boolean;
          all?: boolean;
        };

        const env = readUserEnv();
        const activeProvider = engine.config.provider;
        const keysToDelete = new Set<string>();

        if (all) {
          for (const p of PROVIDERS) {
            if (p.keyVar) keysToDelete.add(p.keyVar);
            if (p.baseVar) keysToDelete.add(p.baseVar);
          }
          keysToDelete.add('AI_PROVIDER');
          keysToDelete.add('CUSTOM_MODEL');
        } else if (unusedOnly) {
          for (const p of PROVIDERS) {
            if (p.id !== activeProvider) {
              const hasKey = Boolean(env[p.keyVar] || process.env[p.keyVar]);
              const hasBase = Boolean(p.baseVar && (env[p.baseVar] || process.env[p.baseVar]));
              if (hasKey) keysToDelete.add(p.keyVar);
              if (hasBase && p.baseVar) keysToDelete.add(p.baseVar);
            }
          }
        } else if (provider) {
          const p = PROVIDERS.find((x) => x.id === provider);
          if (p) {
            if (p.keyVar) keysToDelete.add(p.keyVar);
            if (p.baseVar) keysToDelete.add(p.baseVar);
            if (p.id === 'custom') keysToDelete.add('CUSTOM_MODEL');
          }
        } else if (keyVar || baseVar) {
          if (keyVar) keysToDelete.add(keyVar);
          if (baseVar) keysToDelete.add(baseVar);
        }

        const keysArray = Array.from(keysToDelete);
        const { removed, file } = deleteUserEnvKeys(keysArray);

        // Clear in-memory process.env
        for (const k of keysArray) {
          delete process.env[k];
        }

        // Clean corresponding fields on engine.config
        if (keysToDelete.has('CUSTOM_API_KEY')) delete (engine.config as any).customApiKey;
        if (keysToDelete.has('CUSTOM_BASE_URL')) engine.config.customBaseUrl = '';
        if (keysToDelete.has('CLOUDFLARE_ACCOUNT_ID')) delete (engine.config as any).cloudflareAccountId;
        if (keysToDelete.has('OPENROUTER_API_KEY')) delete (engine.config as any).openRouterApiKey;
        if (keysToDelete.has('OPENAI_API_KEY')) delete (engine.config as any).openaiApiKey;
        if (keysToDelete.has('ANTHROPIC_API_KEY')) delete (engine.config as any).anthropicApiKey;
        if (keysToDelete.has('VERCEL_API_KEY')) delete (engine.config as any).vercelApiKey;
        if (keysToDelete.has('CLOUDFLARE_API_KEY')) delete (engine.config as any).cloudflareApiKey;
        if (keysToDelete.has('TOGETHER_API_KEY')) delete (engine.config as any).togetherApiKey;
        if (keysToDelete.has('OPENCODE_API_KEY')) delete (engine.config as any).opencodeApiKey;
        if (keysToDelete.has('OPENROUTER_BASE_URL')) delete (engine.config as any).openRouterBaseUrl;
        if (keysToDelete.has('OPENAI_BASE_URL')) delete (engine.config as any).openaiBaseUrl;
        if (keysToDelete.has('ANTHROPIC_BASE_URL')) delete (engine.config as any).anthropicBaseUrl;
        if (keysToDelete.has('OLLAMA_BASE_URL')) delete (engine.config as any).ollamaBaseUrl;
        if (keysToDelete.has('LMSTUDIO_BASE_URL')) delete (engine.config as any).lmstudioBaseUrl;
        if (keysToDelete.has('LLAMACPP_BASE_URL')) delete (engine.config as any).llamacppBaseUrl;
        if (keysToDelete.has('VERCEL_BASE_URL')) delete (engine.config as any).vercelBaseUrl;
        if (keysToDelete.has('CLOUDFLARE_BASE_URL')) delete (engine.config as any).cloudflareBaseUrl;
        if (keysToDelete.has('TOGETHER_BASE_URL')) delete (engine.config as any).togetherBaseUrl;
        if (keysToDelete.has('OPENCODE_BASE_URL')) delete (engine.config as any).opencodeBaseUrl;

        // If the active provider was deleted, pick the next available configured provider or fallback to openrouter
        const updatedEnv = readUserEnv();
        const usableProvider = (def: (typeof PROVIDERS)[number], source: Record<string, string | undefined>) => {
          const k = source[def.keyVar] || process.env[def.keyVar];
          const b = def.baseVar ? source[def.baseVar] || process.env[def.baseVar] : undefined;
          return def.id === 'custom' ? Boolean(b) : Boolean(k || (def.custom && b));
        };
        const activeDef = PROVIDERS.find((x) => x.id === activeProvider);
        const activeKeyRemaining = activeDef ? usableProvider(activeDef, updatedEnv) : false;

        let nextProvider = activeProvider;
        if (!activeKeyRemaining && !unusedOnly) {
          const available = PROVIDERS.find((p) => usableProvider(p, updatedEnv));
          nextProvider = (available ? available.id : 'openrouter') as any;
          engine.config.provider = nextProvider;
          if (updatedEnv.AI_PROVIDER) {
            writeUserEnv({ AI_PROVIDER: nextProvider });
          } else {
            deleteUserEnvKeys(['AI_PROVIDER']);
          }
          delete process.env.AI_PROVIDER;
        }

        engine.reconfigure({ ...engine.config, provider: nextProvider });

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, removed, file, activeProvider: nextProvider }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/status' && req.method === 'GET') {
      try {
        const { llamacpp } = await import('@mugil-ide/core');
        const mgr = llamacpp.LlamaServerManager.instance();
        const hardware = await llamacpp.probeHardware();
        const installed = llamacpp.isInstalled();
        const models = await llamacpp.listInstalledModels();
        const recommended = llamacpp.recommendModels(hardware);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            status: mgr.status(),
            hardware,
            binaryInstalled: installed,
            models,
            catalog: llamacpp.MODEL_CATALOG,
            recommended,
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/install-binary' && req.method === 'POST') {
      try {
        const { llamacpp } = await import('@mugil-ide/core');
        const bin = await llamacpp.ensureLlamaServerBinary({
          onProgress: (p) => {
            broadcastPayload(
              JSON.stringify({
                type: 'llamacpp_progress',
                phase: p.phase,
                percent: p.percent,
              }),
            );
          },
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, path: bin }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/download' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const catalogId = body.catalogId;
        const customUrl = body.url;
        const { llamacpp } = await import('@mugil-ide/core');
        let dest: string;
        let dlUrl: string;
        let sha256: string | undefined;
        let fileName: string;

        if (customUrl) {
          dlUrl = customUrl;
          fileName = body.fileName || path.basename(new URL(customUrl).pathname) || 'custom-model.gguf';
          if (!fileName.endsWith('.gguf')) fileName += '.gguf';
          dest = path.join(llamacpp.modelsDir(), fileName);
        } else {
          const model = llamacpp.MODEL_CATALOG.find((m) => m.id === catalogId);
          if (!model) {
            res.writeHead(400, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: `Unknown model catalog id: ${catalogId}` }));
            return;
          }
          dest = path.join(llamacpp.modelsDir(), model.hfFile);
          dlUrl = llamacpp.downloadUrl(model);
          sha256 = model.sha256;
          fileName = model.hfFile;
        }

        await llamacpp.downloadFile({
          url: dlUrl,
          dest,
          sha256,
          onProgress: (p) => {
            broadcastPayload(
              JSON.stringify({
                type: 'llamacpp_progress',
                phase: 'download',
                percent: p.percent,
                received: p.received,
                total: p.total,
                status: p.status,
                fileName,
              }),
            );
          },
        });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, file: fileName, path: dest }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/start' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const { llamacpp, writeUserEnv } = await import('@mugil-ide/core');
        let modelPath = body.file || body.path;
        if (body.catalogId) {
          const cat = llamacpp.MODEL_CATALOG.find((m) => m.id === body.catalogId);
          if (cat) modelPath = path.join(llamacpp.modelsDir(), cat.hfFile);
        }
        if (!modelPath) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing model file or catalogId' }));
          return;
        }
        if (path.isAbsolute(modelPath) && fs.existsSync(modelPath)) {
          try {
            await llamacpp.importCustomModel(modelPath);
          } catch {
            /* ignore import error and proceed */
          }
        } else if (!path.isAbsolute(modelPath)) {
          modelPath = path.join(llamacpp.modelsDir(), modelPath);
        }
        const mgr = llamacpp.LlamaServerManager.instance();
        const status = await mgr.start({
          modelPath,
          ctx: body.ctx,
          gpuLayers: body.gpuLayers,
          port: body.port,
        });
        engine.config.provider = 'llamacpp';
        engine.config.llamacppBaseUrl = status.baseUrl || 'http://127.0.0.1:8080/v1';
        const modelFileName = path.basename(modelPath);
        activeModel = modelFileName;
        if (activeRepl) {
          activeRepl.setActiveModel(modelFileName, 'llamacpp');
        }
        writeUserEnv({
          AI_PROVIDER: 'llamacpp',
          MUGIL_IDE_MODEL: modelFileName,
          LLAMACPP_BASE_URL: engine.config.llamacppBaseUrl,
        });
        engine.reconfigure(engine.config);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, status, model: modelFileName }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/stop' && req.method === 'POST') {
      try {
        const { llamacpp, writeUserEnv } = await import('@mugil-ide/core');
        const mgr = llamacpp.LlamaServerManager.instance();
        await mgr.stop();
        await llamacpp.reapStaleProcess();
        engine.config.provider = 'openrouter';
        writeUserEnv({ AI_PROVIDER: 'openrouter' });
        engine.reconfigure(engine.config);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, status: mgr.status() }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/models' && req.method === 'GET') {
      try {
        const { llamacpp } = await import('@mugil-ide/core');
        const models = await llamacpp.listInstalledModels();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(models));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/models' && req.method === 'DELETE') {
      try {
        const body = await readJsonBody(req);
        const { llamacpp } = await import('@mugil-ide/core');
        const mgr = llamacpp.LlamaServerManager.instance();
        const status = mgr.status();
        if (status.state === 'running' && status.modelPath && status.modelPath.endsWith(body.file)) {
          await mgr.stop();
        }
        await llamacpp.deleteInstalledModel(body.file);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, file: body.file }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/llamacpp/import' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        if (!body.path || typeof body.path !== 'string') {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing model file path' }));
          return;
        }
        const { llamacpp } = await import('@mugil-ide/core');
        const imported = await llamacpp.importCustomModel(body.path, body.mode || 'symlink');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, model: imported }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/graph' && req.method === 'GET') {
      try {
        const { buildCodeGraph, invalidateCodeGraphCache } = await import('@mugil-ide/core');
        // Files may have changed outside the agent's tools (git checkout, editor);
        // the in-process cache only invalidates on agent writes.
        invalidateCodeGraphCache();
        const graph = buildCodeGraph(process.cwd());
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(graph));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/graph/query' && req.method === 'GET') {
      try {
        const query = url.searchParams.get('q') || '';
        const { buildCodeGraph, invalidateCodeGraphCache, queryCodeGraph } =
          await import('@mugil-ide/core');
        invalidateCodeGraphCache();
        const graph = buildCodeGraph(process.cwd());
        const results = queryCodeGraph(graph, query, { top: 15 });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ results, stats: graph.stats }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/skills' && req.method === 'GET') {
      try {
        const { discoverSkills } = await import('@mugil-ide/core');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ skills: discoverSkills(process.cwd()) }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/skills/gallery' && req.method === 'GET') {
      try {
        const { CURATED_GALLERY_SKILLS, discoverSkills } = await import('@mugil-ide/core');
        const installed = discoverSkills(process.cwd());
        const installedMap = new Map(installed.map((s) => [s.name, s]));
        const categoryFilter = url.searchParams.get('category')?.toLowerCase();

        let list = CURATED_GALLERY_SKILLS.map((item) => {
          const match = installedMap.get(item.id);
          const meta = { ...item };
          delete (meta as { content?: string }).content; // fetched on demand
          return {
            ...meta,
            // Built-in skills always exist; only a real workspace/global
            // install counts as "installed" in the gallery.
            installed: Boolean(match && match.source !== 'builtin'),
            installedTarget: match?.source,
          };
        });

        if (categoryFilter && categoryFilter !== 'all') {
          list = list.filter((s) => s.category.toLowerCase() === categoryFilter);
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ gallery: list }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname.startsWith('/api/skills/gallery/') && req.method === 'GET') {
      try {
        const id = decodeURIComponent(url.pathname.slice('/api/skills/gallery/'.length));
        const { CURATED_GALLERY_SKILLS, discoverSkills } = await import('@mugil-ide/core');
        const item = CURATED_GALLERY_SKILLS.find((s) => s.id === id);
        if (!item) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `unknown gallery skill "${id}"` }));
          return;
        }
        const installed = discoverSkills(process.cwd()).find((s) => s.name === item.id);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            skill: {
              ...item,
              installed: Boolean(installed && installed.source !== 'builtin'),
              installedTarget: installed?.source,
            },
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/skills/install' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const type = String(json.type || 'gallery');
        const source = String(json.source || json.id || json.url || json.path || '');
        const target = json.target === 'global' ? 'global' : 'workspace';
        const overwrite = Boolean(json.overwrite);
        const name = typeof json.name === 'string' ? json.name.trim() : undefined;

        if (!source) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'source (id, url, or path) is required' }));
          return;
        }

        const { installFromGallery, installFromUrl, installFromPath } =
          await import('@mugil-ide/core');

        let result;
        if (type === 'gallery') {
          result = await installFromGallery(process.cwd(), source, { target, overwrite, name });
        } else if (
          type === 'url' ||
          type === 'git' ||
          source.startsWith('http://') ||
          source.startsWith('https://')
        ) {
          result = await installFromUrl(process.cwd(), source, { target, overwrite, name });
        } else if (type === 'path') {
          result = installFromPath(process.cwd(), source, { target, overwrite, name });
        } else {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `unknown install type: "${type}"` }));
          return;
        }

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, result }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname.startsWith('/api/skills/') && req.method === 'DELETE') {
      try {
        const name = decodeURIComponent(url.pathname.slice('/api/skills/'.length));
        const target = url.searchParams.get('target') === 'global' ? 'global' : 'workspace';
        const { uninstallSkill } = await import('@mugil-ide/core');
        const removed = uninstallSkill(process.cwd(), name, { target });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, removed, name, target }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/credits' && req.method === 'GET') {
      try {
        const { getCredits } = await import('@mugil-ide/core');
        const manifest = getCredits(process.cwd());
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, ...manifest }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname.startsWith('/api/skills/') && req.method === 'GET') {
      try {
        const name = decodeURIComponent(url.pathname.slice('/api/skills/'.length));
        const { discoverSkills, loadSkill, listSkillAssets } = await import('@mugil-ide/core');
        const skill = discoverSkills(process.cwd()).find((s) => s.name === name);
        if (!skill) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `unknown skill "${name}"` }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            skill,
            content: loadSkill(process.cwd(), name) ?? '',
            assets: listSkillAssets(process.cwd(), name),
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/skills/toggle' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const name = typeof json.name === 'string' ? json.name : '';
        if (!name) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'name is required' }));
          return;
        }
        const { setSkillEnabled, discoverSkills } = await import('@mugil-ide/core');
        // No explicit `enabled` means "flip the current state".
        const current = discoverSkills(process.cwd()).find((s) => s.name === name);
        if (!current) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: `unknown skill "${name}"` }));
          return;
        }
        const enabled = typeof json.enabled === 'boolean' ? json.enabled : !current.enabled;
        setSkillEnabled(process.cwd(), name, enabled);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, name, enabled }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/skills/create' && req.method === 'POST') {
      try {
        const json = await readJsonBody(req);
        const { createSkill } = await import('@mugil-ide/core');
        const name = typeof json.name === 'string' ? json.name.trim() : '';
        const file = createSkill(
          process.cwd(),
          name,
          typeof json.description === 'string' ? json.description : undefined,
          {
            source: json.source === 'global' ? 'global' : 'workspace',
            ...(typeof json.version === 'string' ? { version: json.version } : {}),
            ...(typeof json.author === 'string' ? { author: json.author } : {}),
            ...(Array.isArray(json.tags) ? { tags: json.tags.map(String) } : {}),
            ...(Array.isArray(json.triggers) ? { triggers: json.triggers.map(String) } : {}),
          },
        );
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, file }));
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/update-check' && req.method === 'GET') {
      try {
        const npm = await getPackageUpdate();
        const updateAvailable = Boolean(npm?.updateAvailable);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            current: VERSION,
            latest: updateAvailable ? npm!.latest : null,
            updateAvailable,
            releaseUrl: updateAvailable
              ? `https://github.com/auarunkumar1/mugil-ide/releases/tag/v${npm!.latest}`
              : null,
          }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }
    if (url.pathname === '/api/modules' && req.method === 'GET') {
      try {
        const { UpdateManager } = await import('@mugil-ide/core');
        const updater = new UpdateManager();
        const checkResult = await updater.check();
        const modules = [
          {
            id: 'caveman',
            name: 'Caveman',
            role: 'Terse Prompt Refinement (-65% tokens)',
            project: 'JuliusBrussee/caveman',
            url: 'https://github.com/JuliusBrussee/caveman',
            version: updater.localVersion('caveman') || '1.0.0',
            status: 'Active',
            savingsStrategy:
              'Strips fluff and redundant qualifiers while preserving full technical semantics.',
          },
          {
            id: 'rtk',
            name: 'RTK (Reduced Token Kernel)',
            role: 'Command & Tool Output Compression (-60-90% tokens)',
            project: 'rtk-ai/rtk',
            url: 'https://github.com/rtk-ai/rtk',
            version: updater.localVersion('rtk') || '1.0.0',
            status: 'Active',
            savingsStrategy:
              'Deduplicates diffs, collapses duplicate log lines, and compresses shell outputs.',
          },
          {
            id: 'ponytail',
            name: 'Ponytail',
            role: 'Output Minimization & YAGNI Ladder (-54% code output)',
            project: 'DietrichGebert/ponytail',
            url: 'https://github.com/DietrichGebert/ponytail',
            version: updater.localVersion('ponytail') || '1.0.0',
            status: 'Active',
            savingsStrategy:
              'Prevents speculative abstractions, enforces standard library reuse and minimal surgical edits.',
          },
          {
            id: 'signature-remover',
            name: 'Signature Remover',
            role: 'AI Preamble & Watermark Stripping',
            project: 'conorbronsdon/avoid-ai-writing',
            url: 'https://github.com/conorbronsdon/avoid-ai-writing',
            version: updater.localVersion('signature-remover') || '1.0.0',
            status: 'Active',
            savingsStrategy:
              'Removes ChatGPT/Claude persona preambles and generated attribution comments.',
          },
          {
            id: 'watermark-remover',
            name: 'Watermark Remover',
            role: 'Zero-Width Unicode Provenance Stripper',
            project: 'guillaumemeyer/watermarks-remover',
            url: 'https://github.com/guillaumemeyer/watermarks-remover',
            version: updater.localVersion('watermark-remover') || '1.0.0',
            status: 'Active',
            savingsStrategy:
              'Strips zero-width spaces, bidi overrides, and synthetic sampling watermarks.',
          },
          {
            id: 'codegraph',
            name: 'CodeGraph',
            role: 'Single-Call Codebase Knowledge Graph',
            project: 'colbymchenry/codegraph',
            url: 'https://github.com/colbymchenry/codegraph',
            version: updater.localVersion('codegraph') || '1.0.0',
            status: 'Active',
            savingsStrategy:
              'Pre-indexes symbols, call hierarchies, and imports to eliminate blind file-reading grep loops.',
          },
          {
            id: 'opencode-runtime',
            name: 'OpenCode Agent Runtime',
            role: 'Agentic Tool Loop & Multi-Turn History Budgeting',
            project: 'sst/opencode',
            url: 'https://github.com/sst/opencode',
            version: '1.18.18',
            status: 'Active',
            savingsStrategy:
              '3000-token sliding window history compaction to prevent context explosion across long sessions.',
          },
          {
            id: 'smart-cache',
            name: 'Smart Cache',
            role: 'Exact, Partial & Semantic Cache (100% savings on hit)',
            project: 'OpenAI Embeddings / Redis',
            url: 'https://redis.io',
            version: '1.0.0',
            status: 'Active',
            savingsStrategy:
              'Zero-cost instant retrieval for repeated query patterns and subagent tools.',
          },
        ];
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ modules, checkResult }));
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/modules/update' && req.method === 'POST') {
      try {
        const { UpdateManager } = await import('@mugil-ide/core');
        const updater = new UpdateManager();
        const checkResult = await updater.check();
        const applied = await updater.apply(checkResult.updates);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({ ok: true, applied, updates: checkResult.updates, npm: checkResult.npm }),
        );
      } catch (err) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    if (url.pathname === '/api/config' && req.method === 'GET') {
      const {
        getHistoryBudget,
        getMaxHistoryTurns,
        getMaxOutputTokens,
        getMaxToolIterations,
        getThinkingLevel,
      } = await import('@mugil-ide/core');
      const finiteOrNull = (v: number): number | null => (Number.isFinite(v) ? v : null);
      const historyBudget = finiteOrNull(getHistoryBudget());
      const maxTurns = finiteOrNull(getMaxHistoryTurns());
      const maxOutputTokens = finiteOrNull(getMaxOutputTokens());
      const maxToolIterations = finiteOrNull(getMaxToolIterations());
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          historyBudget,
          maxTurns,
          maxOutputTokens,
          maxToolIterations,
          unlimited:
            historyBudget === null &&
            maxTurns === null &&
            maxOutputTokens === null &&
            maxToolIterations === null,
          autoCompact: true,
          webfetchEnabled:
            process.env.MUGIL_IDE_ENABLE_WEBFETCH !== '0' &&
            process.env.MUGIL_IDE_ENABLE_WEBFETCH !== 'false',
          turboMode,
          thinkingLevel: getThinkingLevel(),
        }),
      );
      return;
    }

    if (url.pathname === '/api/config' && req.method === 'POST') {
      try {
        const data = (await readJsonBody(req)) as {
          historyBudget?: number | null;
          maxTurns?: number | null;
          maxOutputTokens?: number | null;
          maxToolIterations?: number | null;
          unlimited?: boolean;
          webfetchEnabled?: boolean;
          turboMode?: boolean;
          thinkingLevel?: 'off' | 'low' | 'medium' | 'high';
        };
        if (data.unlimited === true) {
          delete process.env.MUGIL_IDE_TOKEN_LIMIT;
          delete process.env.MUGIL_IDE_HISTORY_BUDGET;
          delete process.env.MUGIL_IDE_MAX_TURNS;
          delete process.env.MUGIL_IDE_MAX_OUTPUT_TOKENS;
          delete process.env.MUGIL_IDE_OUTPUT_BUDGET;
          delete process.env.MUGIL_IDE_MAX_TOOL_ITERATIONS;
        } else {
          if (data.historyBudget === null || data.historyBudget === 0) {
            delete process.env.MUGIL_IDE_TOKEN_LIMIT;
            delete process.env.MUGIL_IDE_HISTORY_BUDGET;
          } else if (typeof data.historyBudget === 'number' && data.historyBudget > 0) {
            process.env.MUGIL_IDE_TOKEN_LIMIT = String(Math.floor(data.historyBudget));
            process.env.MUGIL_IDE_HISTORY_BUDGET = String(Math.floor(data.historyBudget));
          }
          if (data.maxTurns === null || data.maxTurns === 0) {
            delete process.env.MUGIL_IDE_MAX_TURNS;
          } else if (typeof data.maxTurns === 'number' && data.maxTurns > 0) {
            process.env.MUGIL_IDE_MAX_TURNS = String(Math.floor(data.maxTurns));
          }
          if (data.maxOutputTokens === null || data.maxOutputTokens === 0) {
            delete process.env.MUGIL_IDE_MAX_OUTPUT_TOKENS;
            delete process.env.MUGIL_IDE_OUTPUT_BUDGET;
          } else if (typeof data.maxOutputTokens === 'number' && data.maxOutputTokens > 0) {
            process.env.MUGIL_IDE_MAX_OUTPUT_TOKENS = String(Math.floor(data.maxOutputTokens));
          }
          if (data.maxToolIterations === null || data.maxToolIterations === 0) {
            delete process.env.MUGIL_IDE_MAX_TOOL_ITERATIONS;
          } else if (typeof data.maxToolIterations === 'number' && data.maxToolIterations > 0) {
            process.env.MUGIL_IDE_MAX_TOOL_ITERATIONS = String(Math.floor(data.maxToolIterations));
          }
        }
        if (typeof data.webfetchEnabled === 'boolean') {
          process.env.MUGIL_IDE_ENABLE_WEBFETCH = data.webfetchEnabled ? '1' : '0';
        }
        if (typeof data.turboMode === 'boolean') {
          turboMode = data.turboMode;
          process.env.MUGIL_IDE_TURBO_MODE = turboMode ? '1' : '0';
        }
        if (data.thinkingLevel && ['off', 'low', 'medium', 'high'].includes(data.thinkingLevel)) {
          process.env.MUGIL_IDE_THINKING_LEVEL = data.thinkingLevel;
          try {
            const { writeUserEnv } = await import('@mugil-ide/core');
            writeUserEnv({ MUGIL_IDE_THINKING_LEVEL: data.thinkingLevel });
          } catch {
            /* ignore */
          }
        }
        const {
          getHistoryBudget,
          getMaxHistoryTurns,
          getMaxOutputTokens,
          getMaxToolIterations,
          getThinkingLevel,
        } = await import('@mugil-ide/core');
        const finiteOrNull = (v: number): number | null => (Number.isFinite(v) ? v : null);
        const historyBudget = finiteOrNull(getHistoryBudget());
        const maxTurns = finiteOrNull(getMaxHistoryTurns());
        const maxOutputTokens = finiteOrNull(getMaxOutputTokens());
        const maxToolIterations = finiteOrNull(getMaxToolIterations());
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            ok: true,
            historyBudget,
            maxTurns,
            maxOutputTokens,
            maxToolIterations,
            unlimited:
              historyBudget === null &&
              maxTurns === null &&
              maxOutputTokens === null &&
              maxToolIterations === null,
            autoCompact: true,
            webfetchEnabled:
              process.env.MUGIL_IDE_ENABLE_WEBFETCH !== '0' &&
              process.env.MUGIL_IDE_ENABLE_WEBFETCH !== 'false',
            turboMode,
            thinkingLevel: getThinkingLevel(),
          }),
        );
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : String(err) }));
      }
      return;
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  };

  // Every route handles its own errors, but a missed one must become a 500 —
  // not an unhandled rejection that terminates the process.
  const server = http.createServer((req, res) => {
    void handleHttpRequest(req, res).catch((err: unknown) => {
      console.error(`  ⚠ request failed: ${err instanceof Error ? err.message : String(err)}`);
      if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Internal server error' }));
    });
  });

  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    // An upgrade socket has no request-level error handling; without this a
    // reset during the handshake emits an uncaught 'error' and kills us.
    socket.on('error', () => socket.destroy());
    const url = parseRequestUrl(request.url, request.headers.host);
    if (!url) {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }
    if (url.pathname === '/ws') {
      if (!isOriginAllowed(request.headers.origin)) {
        socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
        socket.destroy();
        return;
      }
      if (!isAuthorized(request, url)) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    connectedClients.add(ws);
    let ptySession: PtyInstance | null = null;

    // Send existing stream replay buffer to newly connected client/device
    if (replayBuffer.length > 0) {
      try {
        ws.send(JSON.stringify({ type: 'agent_data', data: replayBuffer }));
      } catch {
        // ignore
      }
    }
    // Late-joining clients (refresh, second device) get the current Browser
    // pane state and frame without waiting for the agent's next action. The
    // browser UI mutes frames with `browser_subscribe {visible:false}` while the
    // Browser pane is hidden.
    try {
      if (lastBrowserState) {
        ws.send(JSON.stringify({ type: 'browser_state', state: lastBrowserState }));
      }
      if (lastBrowserFrame) {
        ws.send(JSON.stringify({ type: 'browser_frame', frame: lastBrowserFrame }));
      }
    } catch {
      // ignore
    }

    // `ws` emits 'error' for frame-level violations (invalid opcode, bad UTF-8,
    // oversized frame). Unhandled, that event takes down the whole process.
    ws.on('error', () => ws.terminate());

    // Mid-task `question` tool round-trip: server asks → browser picks → answer.
    const questionResolvers = new Map<
      string,
      { resolve: (answer: string) => void; timer: NodeJS.Timeout }
    >();
    // 120s default; overridable so the browser smoke can exercise the timeout
    // path in seconds instead of minutes.
    const questionTimeoutRaw = Number(process.env.MUGIL_IDE_QUESTION_TIMEOUT_MS ?? 120_000);
    const QUESTION_TIMEOUT_MS =
      Number.isFinite(questionTimeoutRaw) && questionTimeoutRaw > 0 ? questionTimeoutRaw : 120_000;

    // Tool-permission approval round-trip: `ask`-gated call → browser modal → allow/deny.
    const approvalResolvers = new Map<
      string,
      { resolve: (granted: boolean) => void; timer: NodeJS.Timeout }
    >();
    const APPROVAL_TIMEOUT_MS = 120_000;
    /**
     * Settles any open question/approval prompt so an aborted turn unwinds now
     * instead of blocking on the 120s timeout. Denies approvals (never grants
     * unattended work) and answers questions as dismissed.
     */
    const cancelPendingInteractions = (): void => {
      for (const entry of questionResolvers.values()) {
        clearTimeout(entry.timer);
        entry.resolve('(dismissed — turn cancelled)');
      }
      for (const entry of approvalResolvers.values()) {
        clearTimeout(entry.timer);
        entry.resolve(false);
      }
      questionResolvers.clear();
      approvalResolvers.clear();
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'dismiss_prompts' }));
      }
    };

    // WebSocket backpressure. A throttled/backgrounded tab stops draining the
    // socket while a chatty command keeps producing output; `ws` buffers it in
    // memory without limit (118 MB → 774 MB in the audit). Above the high
    // watermark the PTY is paused and further chunks are dropped; once the
    // socket drains below the low watermark the PTY resumes.
    const envNumber = (name: string, fallback: number): number => {
      const value = Number(process.env[name]);
      return Number.isFinite(value) && value > 0 ? value : fallback;
    };
    const WS_HIGH_WATERMARK = envNumber('MUGIL_IDE_WS_HIGH_WATERMARK', 8 * 1024 * 1024);
    const WS_LOW_WATERMARK = Math.min(
      envNumber('MUGIL_IDE_WS_LOW_WATERMARK', 1 * 1024 * 1024),
      WS_HIGH_WATERMARK,
    );
    let ptyPaused = false;
    let drainTimer: NodeJS.Timeout | null = null;
    let agentThrottleNoticed = false;
    const safeSend = (payload: string): void => {
      if (ws.readyState !== WebSocket.OPEN) return;
      try {
        ws.send(payload);
      } catch {
        // Socket died between the readyState check and send.
      }
    };
    function scheduleDrainCheck(): void {
      if (drainTimer) return;
      drainTimer = setTimeout(checkDrain, 100);
      drainTimer.unref?.();
    }
    function checkDrain(): void {
      drainTimer = null;
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > WS_LOW_WATERMARK) {
        scheduleDrainCheck();
        return;
      }
      if (ptyPaused) {
        ptyPaused = false;
        ptySession?.resume?.();
        safeSend(
          JSON.stringify({ type: 'pty_data', data: '\r\n\x1b[33m[output resumed]\x1b[0m\r\n' }),
        );
      }
      agentThrottleNoticed = false;
    }
    // Send data to frontend and connected devices
    let emittingBanner = false;
    const sendAgentData = (data: string) => {
      appendToReplay(data);
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > WS_HIGH_WATERMARK) {
        if (!agentThrottleNoticed) {
          agentThrottleNoticed = true;
          safeSend(
            JSON.stringify({
              type: 'agent_data',
              data: '\r\n\x1b[33m[agent output throttled — browser is not keeping up]\x1b[0m\r\n',
            }),
          );
        }
        scheduleDrainCheck();
        return;
      }
      if (emittingBanner) {
        broadcastPayload(JSON.stringify({ type: 'agent_data', data, channel: 'banner' }));
        return;
      }
      if (process.env.MUGIL_IDE_WS_COALESCE === '0' || looksLikeControlChunk(data)) {
        // Control chunks and the kill switch go out immediately, after flushing
        // every client's buffered plain text so the stream stays ordered.
        broadcastPayload(JSON.stringify({ type: 'agent_data', data }));
        return;
      }
      // Per-client delivery: opted-in sockets buffer (40ms / 8KB); legacy
      // sockets keep one `agent_data` frame per write.
      const payload = JSON.stringify({ type: 'agent_data', data });
      for (const client of connectedClients) {
        if (client.readyState !== WebSocket.OPEN) continue;
        if (queueAgentData(client, data)) continue;
        try {
          client.send(payload);
        } catch {
          // ignore broken socket
        }
      }
    };

    const sendPtyData = (data: string) => {
      if (ws.readyState !== WebSocket.OPEN) return;
      if (ws.bufferedAmount > WS_HIGH_WATERMARK) {
        if (!ptyPaused) {
          ptyPaused = true;
          // Stop the producer instead of buffering its output in the server.
          ptySession?.pause?.();
          safeSend(
            JSON.stringify({
              type: 'pty_data',
              data: '\r\n\x1b[33m[output throttled — browser is not keeping up; paused until it catches up]\x1b[0m\r\n',
            }),
          );
        }
        scheduleDrainCheck();
        return;
      }
      safeSend(JSON.stringify({ type: 'pty_data', data }));
    };

    const sendStatus = () => {
      broadcastPayload(
        JSON.stringify({
          type: 'status',
          version: VERSION,
          profile: mobileProfile ? 'mobile' : 'desktop',
          activeModel: repl.getActiveModel(),
          isLocal: repl.isModelLocal(repl.getActiveModel()),
          provider: engine.config.provider,
          mode: repl.getMode(),
          chatOnly: repl.isChatOnly(),
          topology: repl.getTopology(),
          turboMode,
          stepDebuggerEnabled: globalStepDebugger.isEnabled(),
          busy: repl.isBusy,
          lastUsage: repl.getLastUsage(),
          efficiency: efficiencyForRepl(repl),
          stats: {
            ...repl.stats,
            filesModified: Array.from(repl.stats.filesModified),
            savingsBreakdown: { ...repl.stats.savingsBreakdown },
            optimisticTokensSaved: repl.stats.optimisticTokensSaved,
            optimisticSavingsPct: optimisticSavingsPercent(
              repl.stats.optimisticTokensSaved,
              repl.stats.compressibleTokens,
            ),
            // Computed server-side so the terminal (/stats) and the web pill
            // can never disagree on the denominator.
            savingsPct: inputSavingsPercent(
              repl.stats.tokensSaved,
              repl.stats.compressibleTokens,
            ),
          },
        }),
      );
    };

    // A `status` frame is a snapshot of model/mode/stats — none of which change
    // while a turn streams, but `write` now fires once per token, so an eager
    // sendStatus() there costs a second WebSocket frame and a second
    // JSON.stringify per token. Coalesce: at most one status frame per
    // interval, sent immediately on the first write of a burst and once more at
    // the end so the final snapshot always reaches the browser. Lifecycle
    // events (turn_complete, mode/model change) still send eagerly — they are
    // the frames a waiting UI actually blocks on.
    const STATUS_INTERVAL_MS = 100;
    let lastStatusAt = 0;
    let statusTimer: NodeJS.Timeout | null = null;
    const clearStatusTimer = (): void => {
      if (!statusTimer) return;
      clearTimeout(statusTimer);
      statusTimer = null;
    };
    /** Eager send, cancelling any pending coalesced one. */
    const sendStatusNow = (): void => {
      clearStatusTimer();
      lastStatusAt = Date.now();
      sendStatus();
    };
    /**
     * Rate-limited send for the write path: one frame immediately if the
     * interval has elapsed, otherwise exactly one trailing frame carrying the
     * state at the end of the burst. Never more than ~1 frame per 100ms.
     */
    const coalesceStatus = (): void => {
      const elapsed = Date.now() - lastStatusAt;
      if (elapsed >= STATUS_INTERVAL_MS && !statusTimer) {
        lastStatusAt = Date.now();
        sendStatus();
        return;
      }
      if (statusTimer) return;
      const timer = setTimeout(
        () => {
          statusTimer = null;
          lastStatusAt = Date.now();
          sendStatus();
        },
        Math.max(0, STATUS_INTERVAL_MS - elapsed),
      );
      // Never hold the process open for a status frame.
      timer.unref?.();
      statusTimer = timer;
    };

    const repl = new AgentRepl(
      engine,
      {
        write: (d) => {
          sendAgentData(d);
          coalesceStatus();
        },
        onExit: () => {
          ws.close();
        },
        onTurnComplete: (turn) => {
          // Send the final status snapshot BEFORE turn_complete so any client
          // that reads the latest stats when turn_complete arrives always sees
          // the completed turn's usage/cost (frame order is deterministic).
          sendStatusNow();
          broadcastPayload(JSON.stringify({ type: 'turn_complete', turn }));
        },
        onModelChange: (m, prov) => {
          updateActiveModel(m, prov);
          sendStatusNow();
        },
        onWorkspaceChange: (wsRoot) => {
          broadcastPayload(
            JSON.stringify({ type: 'workspace_changed', root: wsRoot, chatOnly: false }),
          );
        },
        onChatModeChange: (chatOnly) => {
          broadcastPayload(
            JSON.stringify({ type: 'chat_mode_changed', chatOnly, root: process.cwd() }),
          );
          sendStatusNow();
        },
        onWorkflowState: (state) => {
          broadcastPayload(JSON.stringify({ type: 'workflow_state', state }));
          // Defer so the status snapshot observes the post-transition
          // workflowActive flag (especially when pausing at a review limit).
          const timer = setTimeout(() => sendStatusNow(), 0);
          timer.unref?.();
        },
        onAgentEvent: (event: AgentLiveEvent) => {
          broadcastAgentEvent(event);
        },
      },
      activeModel,
      {
        onQuestion: async (q) => {
          const id = generatePqId('q', 12);
          broadcastPayload(
            JSON.stringify({
              type: 'question',
              id,
              header: q.header,
              question: q.question,
              options: q.options,
            }),
          );
          return new Promise<string>((resolve) => {
            const timer = setTimeout(() => {
              // Never hang the tool loop on an unanswered picker.
              if (questionResolvers.delete(id)) resolve('(dismissed — no answer provided)');
            }, QUESTION_TIMEOUT_MS);
            questionResolvers.set(id, { resolve, timer });
          });
        },
        onAsk: async (call) => {
          if (turboMode) return true;
          const id = generatePqId('apr', 12);
          let args: string;
          try {
            args = JSON.stringify(JSON.parse(call.arguments), null, 2);
          } catch {
            args = call.arguments;
          }
          broadcastPayload(JSON.stringify({ type: 'approval', id, tool: call.name, args }));
          return new Promise<boolean>((resolve) => {
            const timer = setTimeout(() => {
              // Never hang the tool loop on an unanswered approval — deny.
              if (approvalResolvers.delete(id)) resolve(false);
            }, APPROVAL_TIMEOUT_MS);
            approvalResolvers.set(id, { resolve, timer });
          });
        },
        browserManager,
      },
    );
    activeRepl = repl;
    activeRepls.add(repl);

    if (probedModelsCache.length > 0) {
      repl.setAvailableModels(probedModelsCache);
    }

    // Lazy PTY for the Shell pane: the shell process only spawns on first use
    // (the browser sends resize_pty when the shell tab is activated, and
    // pty_input on keystrokes) instead of on every connection. This avoids
    // spawning a shell per session and keeps node-pty teardown quirks out of
    // idle connections. Concurrent triggers share one spawn promise.
    let ptyStartPromise: Promise<void> | null = null;
    function startPty(cols?: number, rows?: number): Promise<void> {
      if (!ptyStartPromise) {
        ptyStartPromise = (async () => {
          try {
            ptySession = await createPtySession(
              cols !== undefined && rows !== undefined ? { cols, rows } : undefined,
            );
            ptySession.onData((data) => sendPtyData(data));
            ptySession.onExit((code) => {
              sendPtyData(`\r\n[Process completed with code ${code}]\r\n`);
            });
          } catch (err) {
            sendPtyData(
              `\r\n[Failed to start PTY shell: ${err instanceof Error ? err.message : String(err)}]\r\n`,
            );
          }
        })();
      }
      return ptyStartPromise;
    }

    // Print welcome banner in Agent terminal (tagged so Modern View stays clean)
    emittingBanner = true;
    try {
      repl.printBanner();
    } finally {
      emittingBanner = false;
    }

    globalStepDebugger.setOnBreakpoint((bp) => {
      safeSend(
        JSON.stringify({
          type: 'tool_breakpoint',
          id: bp.id,
          call: bp.call,
          timestamp: bp.timestamp,
        }),
      );
    });

    sendStatusNow();
    safeSend(JSON.stringify({ type: 'workflow_state', state: repl.getWorkflowState() }));
    // Rich session snapshot for the mobile UI after reload / reconnect.
    safeSend(
      JSON.stringify({
        type: 'mobile_session',
        version: VERSION,
        profile: mobileProfile ? 'mobile' : 'desktop',
        workspace: process.cwd(),
        chatOnly: repl.isChatOnly(),
        turns: repl.turns,
        stats: {
          ...repl.stats,
          filesModified: Array.from(repl.stats.filesModified),
        },
        efficiency: efficiencyForRepl(repl),
      }),
    );

    ws.on('message', async (messageRaw) => {
      try {
        const msg = JSON.parse(messageRaw.toString());

        if (msg.type === 'set_workflow') {
          repl.setWorkflowConfig(msg.config && typeof msg.config === 'object' ? msg.config : {});
          sendStatusNow();
        } else if (msg.type === 'workflow_continue') {
          const ok = await repl.continueDualWorkflow();
          if (!ok) {
            broadcastPayload(
              JSON.stringify({
                type: 'workflow_state',
                state: repl.getWorkflowState(),
              }),
            );
          }
          sendStatusNow();
        } else if (msg.type === 'workflow_accept') {
          repl.acceptDualWorkflow();
          sendStatusNow();
        } else if (msg.type === 'workflow_stop') {
          if (repl.stopDualWorkflow()) cancelPendingInteractions();
          sendStatusNow();
        } else if (msg.type === 'set_model') {
          const newModel = String(msg.model);
          repl.setActiveModel(newModel, msg.provider);
          await updateActiveModel(newModel, msg.provider);
          sendAgentData(
            `\r\n\x1b[32m✓\x1b[0m Active model changed to: \x1b[1m\x1b[36m${newModel}\x1b[0m${engine.config.provider ? ` \x1b[2m(${engine.config.provider})\x1b[0m` : ''}\r\n\r\n`,
          );
          repl.printPrompt();
          sendStatusNow();
        } else if (msg.type === 'set_mode') {
          const newMode = msg.mode === 'plan' ? 'plan' : 'act';
          repl.setMode(newMode);
          // Persist per workspace so plan mode in one repo does not make
          // every other repo on the machine start read-only.
          saveMode(newMode);
          sendAgentData(
            `\r\n\x1b[32m✓\x1b[0m Mode changed to: \x1b[1m\x1b[33m${newMode}\x1b[0m\r\n\r\n`,
          );
          repl.printPrompt();
          sendStatusNow();
        } else if (msg.type === 'set_chat_mode') {
          const next = Boolean(msg.enabled);
          if (repl.isTurnActive) {
            sendAgentData(
              `\r\n\x1b[33m⚠\x1b[0m Stop the running turn before switching chat mode.\r\n\r\n`,
            );
            return;
          }
          repl.setChatOnly(next);
          sendAgentData(
            next
              ? `\r\n\x1b[36m💬 No-project chat mode: ON\x1b[0m\r\n\r\n`
              : `\r\n\x1b[32m✓\x1b[0m Project mode: ON (${process.cwd()})\r\n\r\n`,
          );
          repl.printPrompt();
          sendStatusNow();
        } else if (msg.type === 'set_topology') {
          const topo = String(msg.topology);
          if (topo === 'auto' || topo === 'hybrid-orchestrated' || topo === 'local-only' || topo === 'cloud-only') {
            repl.setTopology(topo);
            sendStatusNow();
          }
        } else if (msg.type === 'question_answer') {
          const entry = questionResolvers.get(String(msg.id ?? ''));
          if (entry) {
            clearTimeout(entry.timer);
            questionResolvers.delete(String(msg.id ?? ''));
            entry.resolve(String(msg.answer ?? ''));
            broadcastPayload(JSON.stringify({ type: 'dismiss_prompts' }));
          }
        } else if (msg.type === 'set_turbo_mode') {
          turboMode = Boolean(msg.enabled);
          process.env.MUGIL_IDE_TURBO_MODE = turboMode ? '1' : '0';
          sendAgentData(
            `\r\n\x1b[33m⚡ Turbo Mode: ${turboMode ? '\x1b[32mENABLED (Autonomous execution without user prompts)\x1b[0m' : '\x1b[31mDISABLED (User approval required)\x1b[0m'}\x1b[0m\r\n\r\n`,
          );
          repl.printPrompt();
          sendStatusNow();
        } else if (msg.type === 'approval_answer') {
          const entry = approvalResolvers.get(String(msg.id ?? ''));
          if (entry) {
            clearTimeout(entry.timer);
            approvalResolvers.delete(String(msg.id ?? ''));
            entry.resolve(msg.granted !== false);
            broadcastPayload(JSON.stringify({ type: 'dismiss_prompts' }));
          }
        } else if (msg.type === 'set_step_debugger') {
          globalStepDebugger.setEnabled(Boolean(msg.enabled));
          sendAgentData(
            `\r\n\x1b[36m🐛 Step Debugger: ${globalStepDebugger.isEnabled() ? '\x1b[32mON (Tool calls pause for inspection/edit)\x1b[0m' : '\x1b[31mOFF\x1b[0m'}\x1b[0m\r\n\r\n`,
          );
          repl.printPrompt();
          sendStatusNow();
        } else if (msg.type === 'step_debugger_action') {
          globalStepDebugger.resolveBreakpoint(msg.id, {
            action: msg.action,
            modifiedArguments: msg.modifiedArguments,
            skipOutput: msg.skipOutput,
          });
        } else if (msg.type === 'agent_input') {
          const rawData: string = msg.data || '';

          // If a full command string was sent (e.g. from quick input or modal)
          if (rawData.includes('\r') || rawData.includes('\n')) {
            const cleanText = rawData.replace(/[\r\n]+$/, '');
            const prepared = await preparePromptAttachments(cleanText, msg.attachments);
            if (prepared.error) {
              sendAgentData(`\r\n\x1b[31m⚠ ${prepared.error}\x1b[0m\r\n`);
              repl.printPrompt();
              sendStatusNow();
              return;
            }
            // Pass the raw prompt: AgentRepl performs the authoritative
            // tokenization and can ask for consent before a remote send.
            const display = globalSecretVault.tokenize(prepared.display).text;
            sendAgentData(display + '\r\n');
            await repl.handleInput(prepared.prompt, prepared.images);
            sendStatusNow();
            return;
          }

          // Handle single character inputs from xterm.js (e.g. Ctrl+C)
          const char = rawData;
          // Handle Ctrl+C (\x03)
          if (char === '\x03') {
            // Cancel the running turn first — otherwise Ctrl-C just clears the
            // input box and the session stays wedged until the request returns.
            if (repl.cancelTurn()) {
              cancelPendingInteractions();
              broadcastAgentEvent({ type: 'turn_stopping' });
              sendAgentData('\r\n\x1b[33m■ Cancelling turn...\x1b[0m\r\n');
            } else {
              sendAgentData('^C\r\n');
              repl.printPrompt();
            }
            sendStatusNow();
          }
        } else if (msg.type === 'cancel_turn') {
          // UI Stop button / Esc. Same abort path as Ctrl-C, but idempotent and
          // silent when idle — the browser always gets a fresh status back so
          // the button never sticks in the running state.
          if (repl.cancelTurn()) {
            cancelPendingInteractions();
            broadcastAgentEvent({ type: 'turn_stopping' });
            sendAgentData('\r\n\x1b[33m■ Cancelling turn...\x1b[0m\r\n');
          }
          sendStatusNow();
        } else if (msg.type === 'pty_input') {
          if (msg.data) {
            await startPty();
            ptySession?.write(msg.data);
          }
        } else if (msg.type === 'resize_pty') {
          if (msg.cols && msg.rows) {
            await startPty(Number(msg.cols), Number(msg.rows));
            ptySession?.resize(Number(msg.cols), Number(msg.rows));
          }
        } else if (msg.type === 'resize_agent') {
          if (msg.cols) {
            repl?.setColumns(Number(msg.cols));
          }
        } else if (msg.type === 'stream_coalesce') {
          // Per-socket opt-in (new browser UI): coalesce plain agent_data
          // chunks into ~40ms / 8KB frames for this client only. Clients that
          // never ask — or opt back out — keep one frame per write.
          if (msg.enabled) {
            if (!agentBatches.has(ws)) agentBatches.set(ws, { pending: '', timer: null });
          } else {
            flushAgentDataFor(ws);
            agentBatches.delete(ws);
          }
        } else if (msg.type === 'browser_open') {
          const url = String(msg.url || '').trim();
          if (url) await browserManager.run({ action: 'open', url, headless: true });
        } else if (msg.type === 'browser_refresh') {
          await browserManager.refresh();
        } else if (msg.type === 'browser_subscribe') {
          // Frame gating (T5): the browser UI mutes frames while the Browser
          // pane is hidden and replays the latest frame on resume. Clients that
          // never send this message keep receiving frames as before.
          if (msg.visible) {
            browserMuted.delete(ws);
            if (lastBrowserFrame) {
              try {
                ws.send(JSON.stringify({ type: 'browser_frame', frame: lastBrowserFrame }));
              } catch {
                // ignore broken socket
              }
            }
          } else {
            browserMuted.add(ws);
          }
        } else if (msg.type === 'browser_close') {
          await browserManager.close();
        }
      } catch {
        // Discard malformed non-JSON WebSocket frames rather than piping directly to shell PTY
      }
    });

    ws.on('close', () => {
      flushAgentDataFor(ws);
      agentBatches.delete(ws);
      connectedClients.delete(ws);
      browserMuted.delete(ws);
      activeRepls.delete(repl);
      if (activeRepl === repl) {
        activeRepl = activeRepls.values().next().value ?? null;
      }
      clearStatusTimer();
      if (drainTimer) {
        clearTimeout(drainTimer);
        drainTimer = null;
      }
      repl.stopLogoAnimation();
      // A closed socket must not leave a provider stream running in the Node
      // thread (the Android UI reconnects with a fresh agent session on cancel).
      repl.cancelTurn();
      void repl.dispose(); // close MCP stdio children
      if (ptySession) {
        ptySession.kill();
        ptySession = null;
      }
      // Clear any pending question/approval timers so nothing keeps the loop alive.
      for (const entry of questionResolvers.values()) clearTimeout(entry.timer);
      for (const entry of approvalResolvers.values()) clearTimeout(entry.timer);
      questionResolvers.clear();
      approvalResolvers.clear();
    });
  });

  return new Promise<RunningServer>((resolve, reject) => {
    let listenRetries = 0;

    const doListen = (portToUse: number) => {
      if (explicitHost) {
        server.listen(portToUse, explicitHost);
      } else if (isRemoteEnabled) {
        // Dual-stack: accepts IPv4 and IPv6 on all network interfaces
        server.listen(portToUse);
      } else {
        server.listen(portToUse, 'localhost');
      }
    };

    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && options.port === undefined && listenRetries === 0) {
        listenRetries++;
        doListen(0);
      } else if (
        (err.code === 'EADDRNOTAVAIL' || err.code === 'EINVAL' || err.code === 'EAFNOSUPPORT') &&
        !explicitHost &&
        isRemoteEnabled &&
        listenRetries === 0
      ) {
        // Host kernel has IPv6 disabled, fallback to IPv4 0.0.0.0
        listenRetries++;
        server.listen(desiredPort, '0.0.0.0');
      } else {
        reject(err);
      }
    });

    server.once('listening', () => {
      const addr = server.address() as AddressInfo;
      actualPort = addr.port;
      const displayHost = explicitHost || 'localhost';
      const url = `http://${displayHost}:${actualPort}`;
      const tokenUrl = `http://${displayHost}:${actualPort}/?token=${sessionToken}`;
      const remoteStreamDetails = getRemoteStreamDetails(
        actualPort,
        sessionToken,
        isRemoteEnabled || explicitHost === '0.0.0.0',
      );
      resolve({
        port: actualPort,
        url,
        tokenUrl,
        token: sessionToken,
        remoteStreamDetails,
        close: async () => {
          try {
            if (fs.existsSync(tokenFile) && fs.readFileSync(tokenFile, 'utf8') === sessionToken) {
              fs.unlinkSync(tokenFile);
            }
          } catch {
            // best-effort cleanup
          }
          try {
            const { llamacpp } = await import('@mugil-ide/core');
            await llamacpp.LlamaServerManager.instance().stop();
            await llamacpp.reapStaleProcess();
          } catch {
            // best-effort cleanup
          }
          await browserManager.close().catch(() => {});
          wss.close();
          diffRunner.dispose();
          // Terminate and close all active and idle sockets so server.close()
          // exits immediately without waiting on pooled client connections.
          (server as any).closeAllConnections?.();
          server.closeIdleConnections?.();
          await new Promise<void>((res) => server.close(() => res()));
        },
      });
    });

    doListen(desiredPort);
  });
}
