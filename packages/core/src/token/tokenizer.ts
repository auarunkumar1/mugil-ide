import type { Tiktoken, TiktokenEncoding } from 'tiktoken';

/**
 * Tokenizer interface. The engine never depends on a concrete tokenizer so it
 * can degrade gracefully: if tiktoken's WASM cannot be initialized (offline,
 * sandboxed env, bundler issues) we fall back to a deterministic estimator.
 */
export interface Tokenizer {
  readonly name: string;
  count(text: string): number;
  encode(text: string): number[];
  decode(tokens: number[]): string;
}

const DEFAULT_ENCODING: TiktokenEncoding = 'cl100k_base';

// tiktoken is loaded lazily so this module (and everything that imports it)
// stays browser-safe: in a browser bundle the require below is undefined and
// the try/catch falls back to the deterministic estimator. The import is
// type-only above, so no tiktoken code ships to browsers.
type TiktokenModule = { get_encoding: (encoding: string) => Tiktoken };
let tiktokenModule: TiktokenModule | undefined;
let tiktokenFailed = false;

function loadTiktoken(): TiktokenModule | undefined {
  if (tiktokenModule) return tiktokenModule;
  if (tiktokenFailed) return undefined;
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    tiktokenModule = require('tiktoken') as TiktokenModule;
  } catch {
    tiktokenFailed = true;
    return undefined;
  }
  return tiktokenModule;
}

/**
 * Heuristic estimator used when tiktoken is unavailable. Roughly
 * chars/4 for English text, slightly conservative on the low side.
 */
class EstimatorTokenizer implements Tokenizer {
  readonly name = 'estimator';

  count(text: string): number {
    if (text.length === 0) return 0;
    // ~4 chars per token for English, but code/symbols are denser.
    const words = text.trim().split(/\s+/).length;
    return Math.max(1, Math.ceil(text.length / 4) + Math.floor(words / 8));
  }

  encode(text: string): number[] {
    // Estimator doesn't produce a real vocabulary; emit a per-character sketch.
    return Array.from({ length: this.count(text) }, (_, i) => i);
  }

  decode(tokens: number[]): string {
    return `[${tokens.length} tokens]`;
  }
}

const estimator = new EstimatorTokenizer();

/**
 * Content-keyed LRU around token counting.
 *
 * Token counting sits on hot paths: history budgeting, the compaction check
 * every tool-loop iteration, savings accounting, tool-result sizing. tiktoken
 * encodes the whole string on every call, so repeated identical text (system
 * blocks, tool schemas, unchanged messages, cached results) is pure waste.
 * Keys are the exact text (so the count can never be wrong); the cache is
 * bounded by entry count and skips very large strings to keep memory flat.
 */
const TOKEN_CACHE_MAX_ENTRIES = 4096;
const TOKEN_CACHE_MAX_TEXT_CHARS = 200_000;
const tokenCache = new Map<string, number>();
const tokenCacheStats = { calls: 0, hits: 0, misses: 0 };

function memoizedCount(text: string, compute: (text: string) => number): number {
  tokenCacheStats.calls += 1;
  if (text.length === 0) return 0;
  if (text.length > TOKEN_CACHE_MAX_TEXT_CHARS) {
    tokenCacheStats.misses += 1;
    return compute(text);
  }
  const hit = tokenCache.get(text);
  if (hit !== undefined) {
    tokenCacheStats.hits += 1;
    // Refresh recency (Map preserves insertion order).
    tokenCache.delete(text);
    tokenCache.set(text, hit);
    return hit;
  }
  tokenCacheStats.misses += 1;
  const value = compute(text);
  tokenCache.set(text, value);
  if (tokenCache.size > TOKEN_CACHE_MAX_ENTRIES) {
    const oldest = tokenCache.keys().next().value;
    if (oldest !== undefined) tokenCache.delete(oldest);
  }
  return value;
}

export interface TokenCacheStats {
  calls: number;
  hits: number;
  misses: number;
  size: number;
  hitRatePct: number;
}

export function getTokenCacheStats(): TokenCacheStats {
  const { calls, hits, misses } = tokenCacheStats;
  return {
    calls,
    hits,
    misses,
    size: tokenCache.size,
    hitRatePct: calls > 0 ? Math.round((hits / calls) * 100) : 0,
  };
}

/** Test/diagnostic helper: clears the memo cache and zeroes its counters. */
export function resetTokenCache(): void {
  tokenCache.clear();
  tokenCacheStats.calls = 0;
  tokenCacheStats.hits = 0;
  tokenCacheStats.misses = 0;
}

class TiktokenTokenizer implements Tokenizer {
  readonly name = `tiktoken:${DEFAULT_ENCODING}`;
  private enc: Tiktoken | undefined;
  private failed = false;

  private init(): Tiktoken | undefined {
    if (this.enc) return this.enc;
    if (this.failed) return undefined;
    const mod = loadTiktoken();
    if (!mod) {
      this.failed = true;
      return undefined;
    }
    try {
      // get_encoding loads the WASM synchronously from node_modules.
      this.enc = mod.get_encoding(DEFAULT_ENCODING);
    } catch {
      this.failed = true;
      return undefined;
    }
    return this.enc;
  }

  count(text: string): number {
    return memoizedCount(text, (value) => {
      const enc = this.init();
      if (!enc) return estimator.count(value);
      return enc.encode(value, 'all').length;
    });
  }

  encode(text: string): number[] {
    const enc = this.init();
    if (!enc) return estimator.encode(text);
    return Array.from(enc.encode(text, 'all'));
  }

  decode(tokens: number[]): string {
    const enc = this.init();
    if (!enc) return estimator.decode(tokens);
    return new TextDecoder().decode(enc.decode(new Uint32Array(tokens)));
  }
}

let shared: Tokenizer | undefined;

/**
 * Returns a shared tokenizer instance. Prefers tiktoken; transparently
 * degrades to the estimator if initialization fails.
 */
export function getTokenizer(): Tokenizer {
  if (!shared) shared = new TiktokenTokenizer();
  return shared;
}

export function countTokens(text: string): number {
  return getTokenizer().count(text);
}
