/**
 * Persistent, content-addressed outline index (token-efficiency T3).
 *
 * Parsing a repository to find symbols is repeated on every session even when
 * nothing changed. Outlines are pure functions of (path, content), so they are
 * cached by a content hash under the user cache directory and reused across
 * sessions, servers and restarts. Mutations are flushed atomically with an LRU
 * cap so the cache stays bounded and corrupt files are simply discarded.
 */
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { languageFor, parseCodeFile } from '../codegraph/index.js';
import { hashFileContent } from './readLedger.js';

const INDEX_SCHEMA = 1;
const INDEX_FILE = 'outline-index.json';
const DEFAULT_MAX_ENTRIES = 2000;
const MAX_INDEXED_CHARS = 512 * 1024;

export interface OutlineSymbol {
  name: string;
  kind: string;
  signature: string;
  line: number;
}

export interface OutlineRecord {
  hash: string;
  language: string;
  symbols: OutlineSymbol[];
  lines: number;
  updatedAt: number;
}

interface PersistedIndex {
  schema: number;
  entries: Record<string, OutlineRecord>;
  statIndex?: Record<string, { size: number; mtimeMs: number; key: string }>;
}

export interface OutlineIndexOptions {
  /** Cache directory (defaults to MUGIL_IDE_CACHE_DIR or ~/.cache/mugil-ide). */
  dir?: string;
  maxEntries?: number;
  /** Disable disk persistence (in-memory only, useful for tests/ephemeral runs). */
  persist?: boolean;
  now?: () => number;
}

export interface OutlineIndexStats {
  hits: number;
  misses: number;
  unsupported: number;
  pruned: number;
  persists: number;
}

export function defaultCacheDir(): string {
  return process.env.MUGIL_IDE_CACHE_DIR || path.join(os.homedir(), '.cache', 'mugil-ide');
}

export class OutlineIndex {
  private readonly file: string;
  private readonly maxEntries: number;
  private readonly persist: boolean;
  private readonly now: () => number;
  private entries: Record<string, OutlineRecord> = {};
  private statIndex: Record<string, { size: number; mtimeMs: number; key: string }> = {};
  private loaded = false;
  private flushTimer: NodeJS.Timeout | null = null;
  private counters: OutlineIndexStats = {
    hits: 0,
    misses: 0,
    unsupported: 0,
    pruned: 0,
    persists: 0,
  };

  constructor(options: OutlineIndexOptions = {}) {
    const dir = options.dir ?? defaultCacheDir();
    this.file = path.join(dir, INDEX_FILE);
    this.maxEntries = Math.max(16, options.maxEntries ?? DEFAULT_MAX_ENTRIES);
    this.persist = options.persist !== false;
    this.now = options.now ?? Date.now;
  }

  stats(): OutlineIndexStats {
    return { ...this.counters };
  }

  get size(): number {
    this.load();
    return Object.keys(this.entries).length;
  }

  /** Returns the outline for a file, computing and caching it on first use. */
  outlineFor(relPath: string, content: string): OutlineRecord | null {
    if (content.length > MAX_INDEXED_CHARS) return null;
    this.load();
    const hash = hashFileContent(content);
    const key = `${relPath}:${hash}`;
    const existing = this.entries[key];
    if (existing) {
      this.counters.hits += 1;
      existing.updatedAt = this.now();
      return existing;
    }
    if (!languageFor(relPath)) {
      this.counters.unsupported += 1;
      return null;
    }
    const parsed = parseCodeFile(relPath, content);
    this.counters.misses += 1;
    const record: OutlineRecord = {
      hash,
      language: parsed.language,
      symbols: parsed.symbols.map((s) => ({
        name: s.name,
        kind: s.kind,
        // Prefer the real first source line (reads better in the repo map);
        // fall back to the generic codegraph signature.
        signature:
          (s.snippet?.split(/\r?\n/)[0] ?? '').trim().slice(0, 110) || s.signature,
        line: s.line,
      })),
      lines: content.split(/\r?\n/).length,
      updatedAt: this.now(),
    };
    this.entries[key] = record;
    this.prune();
    this.scheduleFlush();
    return record;
  }

  /**
   * Stat-gated fast path: when the file's size+mtime match a previously indexed
   * version the outline is returned without reading or parsing the file. Falls
   * back to reading the content and keying by its hash (never by mtime alone
   * trusting blindly — a touched file that changed size or mtime re-hashes).
   */
  outlineForFile(relPath: string, absPath: string): OutlineRecord | null {
    if (!languageFor(relPath)) {
      this.counters.unsupported += 1;
      return null;
    }
    this.load();
    let stat: fs.Stats;
    try {
      stat = fs.statSync(absPath);
    } catch {
      return null;
    }
    if (!stat.isFile() || stat.size > MAX_INDEXED_CHARS) return null;
    const quick = this.statIndex[relPath];
    if (quick && quick.size === stat.size && quick.mtimeMs === stat.mtimeMs) {
      const existing = this.entries[quick.key];
      if (existing) {
        this.counters.hits += 1;
        existing.updatedAt = this.now();
        return existing;
      }
    }
    let content: string;
    try {
      content = fs.readFileSync(absPath, 'utf-8');
    } catch {
      return null;
    }
    const record = this.outlineFor(relPath, content);
    if (record) {
      this.statIndex[relPath] = {
        size: stat.size,
        mtimeMs: stat.mtimeMs,
        key: `${relPath}:${record.hash}`,
      };
      this.scheduleFlush();
    }
    return record;
  }

  /** Writes the index now (atomic temp + rename). Safe to call when empty. */
  flush(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (!this.persist) return;
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const payload: PersistedIndex = {
        schema: INDEX_SCHEMA,
        entries: this.entries,
        statIndex: this.statIndex,
      };
      const tmp = `${this.file}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(payload), 'utf-8');
      fs.renameSync(tmp, this.file);
      this.counters.persists += 1;
    } catch {
      // Cache persistence is best-effort and must never break a tool call.
    }
  }

  clear(): void {
    this.entries = {};
    this.statIndex = {};
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (this.persist) {
      try {
        fs.rmSync(this.file, { force: true });
      } catch {
        /* ignore */
      }
    }
  }

  private load(): void {
    if (this.loaded) return;
    this.loaded = true;
    if (!this.persist) return;
    try {
      const raw = fs.readFileSync(this.file, 'utf-8');
      const parsed = JSON.parse(raw) as PersistedIndex;
      if (parsed && parsed.schema === INDEX_SCHEMA && parsed.entries && typeof parsed.entries === 'object') {
        this.entries = parsed.entries;
        this.statIndex =
          parsed.statIndex && typeof parsed.statIndex === 'object' ? parsed.statIndex : {};
      }
    } catch {
      // Missing or corrupt cache: start empty; a fresh index is written on flush.
      this.entries = {};
    }
  }

  private prune(): void {
    const keys = Object.keys(this.entries);
    if (keys.length <= this.maxEntries) return;
    keys.sort((a, b) => this.entries[b]!.updatedAt - this.entries[a]!.updatedAt);
    const drop = keys.slice(this.maxEntries);
    for (const key of drop) delete this.entries[key];
    this.counters.pruned += drop.length;
  }

  private scheduleFlush(): void {
    if (!this.persist || this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, 750);
    this.flushTimer.unref?.();
  }
}

let sharedIndex: OutlineIndex | null = null;

/** Process-wide outline index (disabled by MUGIL_IDE_OUTLINE_INDEX=0). */
export function getOutlineIndex(): OutlineIndex | null {
  if (process.env.MUGIL_IDE_OUTLINE_INDEX === '0') return null;
  if (!sharedIndex) sharedIndex = new OutlineIndex();
  return sharedIndex;
}

/** Test helper: drop the shared instance so the next call reloads from disk. */
export function resetOutlineIndex(): void {
  sharedIndex = null;
}

/** Clears the persistent outline cache (Settings → Clear caches). */
export function clearOutlineIndexCache(): void {
  const index = getOutlineIndex();
  index?.clear();
  resetOutlineIndex();
}
