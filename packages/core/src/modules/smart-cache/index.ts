import type { CacheEntry, CacheLookupResult, Usage } from '../../types.js';
import { exactKey, normalizePrompt, type CacheBackend } from './backends.js';
import { cosineSimilarity, LexicalEmbedding, type EmbeddingProvider } from './embeddings.js';

export interface SmartCacheOptions {
  backend: CacheBackend;
  ttlSeconds: number;
  embedding?: EmbeddingProvider;
  /** Minimum cosine similarity for a semantic hit. */
  semanticThreshold?: number;
  /**
   * Enables the semantic (embedding-similarity) lookup layer. Defaults to true
   * for direct construction; the engine wires it to
   * `MUGIL_IDE_SEMANTIC_CACHE=1` (off by default) because embedding calls have
   * a cost on every lookup/store.
   */
  semanticEnabled?: boolean;
  /**
   * Scopes every cache key to a namespace (e.g. the workspace directory), so
   * one project's cached answers are never served for another project that
   * happens to ask the same question. A function is re-evaluated for every
   * lookup/store, so switching workspaces changes the scope.
   */
  namespace?: string | (() => string);
  /**
   * Minimum fraction of a new prompt that must already be cached before a
   * partial (continuation) hit is allowed. Without this, any two prompts
   * sharing a short prefix — a pasted file header, a common preamble — spliced
   * two unrelated answers together.
   */
  partialMinRatio?: number;
  /** Absolute floor on the shared prefix, in characters. */
  partialMinChars?: number;
  /**
   * Upper bound on trie entries. The backend LRU (2 000 by default) evicts
   * prompts, but the parallel trie used to keep every prompt ever stored —
   * a heap leak in a process meant to stay up for days. When the cap is
   * reached the trie is flushed (it is a fast path only; lookups fall back
   * to scanning backend keys).
   */
  maxTrieEntries?: number;
}

/**
 * Smart Cache System.
 *
 * Three lookup layers, checked in order of cost:
 *
 *  1. `exact`    — normalized prompt hash. Cheap, deterministic.
 *  2. `semantic` — embedding similarity above a threshold. Catches
 *     rewordings without burning an API call.
 *  3. `partial`  — the stored prompt is a prefix of the current one; the
 *     cached response covers the shared part and only the delta needs a
 *     fresh completion.
 */
/**
 * Bumped when the workspace-scoping contract changes. Entries written under
 * older scopes are ignored rather than accidentally matching after an upgrade.
 */
const CACHE_SCOPE_VERSION = 'workspace-v2';

export interface CacheMetrics {
  lookups: number;
  hits: number;
  exactHits: number;
  partialHits: number;
  semanticHits: number;
  misses: number;
  hitRatePct: number;
  stores: number;
}

interface TrieNode<T> {
  children: Map<string, TrieNode<T>>;
  value?: T;
  isEnd?: boolean;
}

export class PrefixTrie<T> {
  private root: TrieNode<T> = { children: new Map() };

  insert(prefix: string, value: T): void {
    let node = this.root;
    for (const char of prefix) {
      if (!node.children.has(char)) {
        node.children.set(char, { children: new Map() });
      }
      node = node.children.get(char)!;
    }
    node.value = value;
    node.isEnd = true;
  }

  findLongestPrefix(query: string): { prefix: string; value: T } | undefined {
    let node = this.root;
    let longest: { prefix: string; value: T } | undefined;
    let curr = '';

    for (const char of query) {
      if (!node.children.has(char)) break;
      node = node.children.get(char)!;
      curr += char;
      if (node.isEnd && node.value !== undefined && curr.length < query.length) {
        longest = { prefix: curr, value: node.value };
      }
    }
    return longest;
  }

  clear(): void {
    this.root = { children: new Map() };
  }
}

export class SmartCache {
  private readonly backend: CacheBackend;
  private readonly ttlSeconds: number;
  private readonly embedding: EmbeddingProvider;
  private readonly threshold: number;
  /** Whether semantic lookup/storage (embedding calls) is enabled. */
  public readonly semanticEnabled: boolean;
  private readonly namespace: string | (() => string) | undefined;
  private lastNamespace: string | undefined;
  private readonly partialMinRatio: number;
  private readonly partialMinChars: number;
  private readonly prefixTrie = new PrefixTrie<string>();
  private readonly maxTrieEntries: number;
  /**
   * In-memory vector index for semantic lookups, built lazily from the backend
   * once and kept in sync with stores. Without it every semantic lookup called
   * `get` on every backend key (O(N) store I/O per request).
   */
  private semanticIndex: Map<string, CacheEntry> | null = null;
  /** In-memory prompt list for partial-prefix lookups (avoids O(N) backend gets). */
  private promptIndex: Array<{ key: string; prompt: string }> | null = null;
  /** Prompts currently represented in the trie (insertion order). */
  private readonly triePrompts = new Set<string>();
  private lookups = 0;
  private exactHits = 0;
  private partialHits = 0;
  private semanticHits = 0;
  private misses = 0;
  private stores = 0;

  constructor(options: SmartCacheOptions) {
    this.backend = options.backend;
    this.ttlSeconds = options.ttlSeconds;
    this.embedding = options.embedding ?? new LexicalEmbedding();
    this.threshold = options.semanticThreshold ?? 0.85;
    this.semanticEnabled = options.semanticEnabled !== false;
    this.namespace = options.namespace;
    this.partialMinRatio = resolveRatio(options.partialMinRatio);
    this.partialMinChars = options.partialMinChars ?? 40;
    this.maxTrieEntries = Math.max(1, options.maxTrieEntries ?? 2000);
  }

  /**
   * Resolves the workspace scope for this operation. A per-request override
   * pins a turn to the workspace it started in even if `process.cwd()` changes
   * while the request is in flight.
   */
  private resolveNamespace(override?: string): string | undefined {
    const resolved =
      override ?? (typeof this.namespace === 'function' ? this.namespace() : this.namespace);
    if (resolved !== this.lastNamespace) {
      this.lastNamespace = resolved;
      // Keys in the trie belong to the old scope; scope checks would reject
      // them, but clearing keeps the fast path honest and bounded.
      this.prefixTrie.clear();
      this.triePrompts.clear();
      this.semanticIndex = null;
      this.promptIndex = null;
    }
    return resolved;
  }

  /** Number of prompts currently in the prefix trie (diagnostics/tests). */
  get trieSize(): number {
    return this.triePrompts.size;
  }

  getMetrics(): CacheMetrics {
    const totalHits = this.exactHits + this.partialHits + this.semanticHits;
    const hitRatePct = this.lookups > 0 ? Math.round((totalHits / this.lookups) * 100) : 0;
    return {
      lookups: this.lookups,
      hits: totalHits,
      exactHits: this.exactHits,
      partialHits: this.partialHits,
      semanticHits: this.semanticHits,
      misses: this.misses,
      hitRatePct,
      stores: this.stores,
    };
  }

  resetMetrics(): void {
    this.lookups = 0;
    this.exactHits = 0;
    this.partialHits = 0;
    this.semanticHits = 0;
    this.misses = 0;
    this.stores = 0;
  }

  async lookup(
    prompt: string,
    options: { model?: string; namespace?: string } = {},
  ): Promise<CacheLookupResult> {
    const normalized = normalizePrompt(prompt);
    if (normalized.length === 0) return {};
    this.lookups += 1;
    const model = options.model;
    const namespace = this.resolveNamespace(options.namespace);

    // 1. Exact
    const exact = await this.backend.get(cacheKeyFor(normalized, model, namespace));
    if (exact) {
      this.exactHits += 1;
      return { entry: exact, kind: 'exact' };
    }

    // 2. Partial — a stored prompt that is a literal prefix of this one is a
    // stronger signal than fuzzy similarity, so it beats semantic.
    const partial = await this.partialLookup(normalized, model, namespace);
    if (partial) {
      this.partialHits += 1;
      return partial;
    }

    // 3. Semantic
    if (this.semanticEnabled) {
      const semantic = await this.semanticLookup(normalized, model, namespace);
      if (semantic) {
        this.semanticHits += 1;
        return { entry: semantic.entry, kind: 'semantic' };
      }
    }

    this.misses += 1;
    return {};
  }

  /**
   * Stores a response. `keyModel` scopes the cache entry to a specific
   * requested model (e.g. the model the user selected), so a cached answer
   * produced under one model is never served for another. When omitted the
   * entry is stored unscoped (shared across models) — the historical
   * behavior.
   */
  async store(
    prompt: string,
    response: string,
    model: string,
    usage?: Usage,
    keyModel?: string,
    /** True when the response came from the offline mock client. */
    mock?: boolean,
    /** True when the response is a concatenation of an earlier answer plus a delta. */
    partial?: boolean,
    /** Per-request workspace scope; defaults to the instance namespace. */
    namespace?: string,
  ): Promise<void> {
    const normalized = normalizePrompt(prompt);
    if (normalized.length === 0) return;
    this.stores += 1;
    const now = Date.now();
    const scope = this.resolveNamespace(namespace);
    const entry: CacheEntry = {
      key: cacheKeyFor(normalized, keyModel, scope),
      prompt: normalized,
      response,
      model,
      createdAt: now,
      expiresAt: now + this.ttlSeconds * 1000,
      usage,
      embedding: this.semanticEnabled ? await this.embedding.embed(normalized) : undefined,
      mock,
      partial,
    };
    await this.backend.set(entry);
    this.insertTrie(normalized, entry.key);
    if (this.semanticIndex && entry.embedding && !entry.partial) {
      this.semanticIndex.set(entry.key, entry);
    }
    if (this.promptIndex) this.promptIndex.push({ key: entry.key, prompt: normalized });
  }

  /**
   * Inserts into the prefix trie, keeping it bounded. The backend evicts
   * oldest-first, but it does not report evictions; flushing the whole trie
   * at the cap keeps the fast path useful on average and the heap bounded,
   * while `partialLookup`'s backend scan preserves correctness when the trie
   * is empty.
   */
  private insertTrie(prompt: string, key: string): void {
    if (!this.triePrompts.has(prompt) && this.triePrompts.size >= this.maxTrieEntries) {
      this.prefixTrie.clear();
      this.triePrompts.clear();
    }
    this.prefixTrie.insert(prompt, key);
    this.triePrompts.add(prompt);
  }

  async clear(): Promise<void> {
    this.prefixTrie.clear();
    this.triePrompts.clear();
    this.lastNamespace = undefined;
    this.semanticIndex = null;
    this.promptIndex = null;
    await this.backend.clear();
  }

  async close(): Promise<void> {
    this.prefixTrie.clear();
    this.triePrompts.clear();
    this.semanticIndex = null;
    this.promptIndex = null;
    await this.backend.close();
  }

  /** Lazily reads backend keys into an in-memory prompt index (shared by partial lookups). */
  private async getPromptIndex(): Promise<Array<{ key: string; prompt: string }>> {
    if (this.promptIndex) return this.promptIndex;
    const items: Array<{ key: string; prompt: string }> = [];
    for (const key of await this.backend.keys()) {
      const entry = await this.backend.get(key);
      if (entry && typeof entry.prompt === 'string' && !entry.partial) {
        items.push({ key, prompt: entry.prompt });
      }
    }
    this.promptIndex = items;
    return items;
  }

  /** Builds the semantic vector index once from the backend (cached in memory). */
  private async getSemanticIndex(): Promise<Map<string, CacheEntry>> {
    if (this.semanticIndex) return this.semanticIndex;
    const index = new Map<string, CacheEntry>();
    for (const key of await this.backend.keys()) {
      const entry = await this.backend.get(key);
      if (entry?.embedding && !entry.partial) index.set(key, entry);
    }
    this.semanticIndex = index;
    return index;
  }

  private async semanticLookup(
    normalized: string,
    model: string | undefined,
    namespace: string | undefined,
  ): Promise<{ entry: CacheEntry } | undefined> {
    const query = await this.embedding.embed(normalized);
    const index = await this.getSemanticIndex();
    const candidates: Array<{ key: string; score: number }> = [];
    for (const [key, entry] of index) {
      if (!entry.embedding || entry.partial) continue;
      if (!matchesScope(entry, model, namespace)) continue;
      const score = cosineSimilarity(query, entry.embedding);
      if (score > this.threshold) candidates.push({ key, score });
    }
    candidates.sort((a, b) => b.score - a.score);
    // Confirm the best candidate still exists in the backend (LRU/TTL eviction);
    // drop stale index entries and fall through to the next candidate.
    for (const candidate of candidates) {
      const fresh = await this.backend.get(candidate.key);
      if (fresh) return { entry: fresh };
      index.delete(candidate.key);
    }
    return undefined;
  }

  /**
   * True when `candidate` is a long enough prefix of `normalized` to be a
   * genuine continuation rather than a coincidental prefix collision.
   */
  private isContinuation(candidate: string, normalized: string): boolean {
    if (candidate.length < this.partialMinChars) return false;
    if (candidate.length / normalized.length < this.partialMinRatio - 1e-9) return false;
    return normalized.startsWith(candidate);
  }

  private async partialLookup(
    normalized: string,
    model: string | undefined,
    namespace: string | undefined,
  ): Promise<CacheLookupResult | undefined> {
    // 1. Fast Trie lookup for longest prefix
    const trieHit = this.prefixTrie.findLongestPrefix(normalized);
    if (trieHit) {
      const entry = await this.backend.get(trieHit.value);
      if (
        entry &&
        !entry.partial &&
        matchesScope(entry, model, namespace) &&
        this.isContinuation(entry.prompt, normalized)
      ) {
        return {
          entry,
          kind: 'partial',
          delta: normalized.slice(entry.prompt.length).trim(),
        };
      }
    }

    // 2. Scan the in-memory prompt index (persistent or pre-populated backends)
    //    instead of calling backend.get for every key.
    const normLen = normalized.length;
    const candidates: Array<{ key: string; prompt: string }> = [];
    for (const item of await this.getPromptIndex()) {
      const promptLen = item.prompt.length;
      if (promptLen >= normLen) continue;
      if (promptLen < this.partialMinChars) continue;
      if (!normalized.startsWith(item.prompt)) continue;
      // Key equality is the scope check (namespace + model + scope version).
      if (item.key !== cacheKeyFor(item.prompt, model, namespace)) continue;
      candidates.push(item);
    }
    candidates.sort((a, b) => b.prompt.length - a.prompt.length);
    for (const candidate of candidates) {
      const entry = await this.backend.get(candidate.key);
      if (entry && !entry.partial && this.isContinuation(entry.prompt, normalized)) {
        return {
          entry,
          kind: 'partial',
          delta: normalized.slice(entry.prompt.length).trim(),
        };
      }
      // Stale index entry (backend evicted): drop it so later lookups skip it.
      if (this.promptIndex) {
        this.promptIndex = this.promptIndex.filter((item) => item.key !== candidate.key);
      }
    }
    return undefined;
  }
}

/**
 * Cache key for a normalized prompt, optionally scoped to a namespace
 * (workspace) and a requested model — so a cached answer is never served
 * for another project or another model.
 */
function cacheKeyFor(normalized: string, model?: string, namespace?: string): string {
  const scope = [CACHE_SCOPE_VERSION, namespace, model].filter(Boolean).join('\n');
  return exactKey(`${scope}\n${normalized}`);
}

/**
 * True when the entry's key matches the given namespace + model scope.
 * Always checked (namespace is instance-level; model is per-lookup), so a
 * project or model never receives another's semantically-matched answer.
 */
function matchesScope(
  entry: CacheEntry,
  model: string | undefined,
  namespace: string | undefined,
): boolean {
  return entry.key === cacheKeyFor(normalizePrompt(entry.prompt), model, namespace);
}

/**
 * Reads the partial-hit ratio: explicit option first, then
 * `MUGIL_IDE_PARTIAL_MIN_RATIO`, then the 0.6 default. Invalid or
 * out-of-range values fall back to the default rather than throwing — a cache
 * guard must never break a turn.
 */
function resolveRatio(explicit: number | undefined): number {
  const raw =
    explicit ??
    (typeof process !== 'undefined' && process.env?.MUGIL_IDE_PARTIAL_MIN_RATIO
      ? Number(process.env.MUGIL_IDE_PARTIAL_MIN_RATIO)
      : undefined);
  if (raw === undefined || !Number.isFinite(raw) || raw <= 0 || raw > 1) return 0.6;
  return raw;
}
