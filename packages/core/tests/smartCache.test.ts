import {
  SmartCache,
  PrefixTrie,
  type SmartCacheOptions,
} from '../src/modules/smart-cache/index.js';
import { MemoryBackend } from '../src/modules/smart-cache/backends.js';
import { cosineSimilarity, LexicalEmbedding } from '../src/modules/smart-cache/embeddings.js';

function makeCache(threshold = 0.85): SmartCache {
  return new SmartCache({
    backend: new MemoryBackend(),
    ttlSeconds: 3600,
    embedding: new LexicalEmbedding(),
    semanticThreshold: threshold,
  });
}

describe('SmartCache', () => {
  it('exact hit after store', async () => {
    const cache = makeCache();
    await cache.store('Write a fibonacci function.', 'function fib(n) {}', 'm');
    const { entry, kind } = await cache.lookup('Write a fibonacci function.');
    expect(kind).toBe('exact');
    expect(entry?.response).toBe('function fib(n) {}');
  });

  it('persists the mock flag on stored entries', async () => {
    const cache = makeCache();
    await cache.store(
      'Write a fibonacci function.',
      'fib A',
      'model-a',
      undefined,
      'model-a',
      true,
    );
    const live = await cache.lookup('Write a fibonacci function.', { model: 'model-a' });
    expect(live.kind).toBe('exact');
    expect(live.entry?.mock).toBe(true);
    // Without the flag the entry is explicitly non-mock (authoritative, so the
    // pipeline can serve it even if the text contains the [mock] marker).
    await cache.store(
      'Another prompt.',
      'mentions [mock] in text',
      'model-a',
      undefined,
      'model-a',
      false,
    );
    const nonMock = await cache.lookup('Another prompt.', { model: 'model-a' });
    expect(nonMock.entry?.mock).toBe(false);
  });

  it('exact lookup ignores whitespace differences', async () => {
    const cache = makeCache();
    await cache.store('Write a  parser.', 'ok', 'm');
    const { kind } = await cache.lookup('  Write a parser.  ');
    expect(kind).toBe('exact');
  });

  it('semantic hit for a reworded prompt above threshold', async () => {
    // Lexical embeddings are weaker than real ones, so the threshold is
    // intentionally low for this test.
    const cache = makeCache(0.3);
    await cache.store('How do I sort an array of numbers?', 'Use .sort()', 'm');
    const { entry, kind } = await cache.lookup('What is the best way to sort a list of numbers?');
    expect(kind).toBe('semantic');
    expect(entry?.response).toBe('Use .sort()');
  });

  it('semantic layer can be disabled without calling the embedding provider', async () => {
    const base = new LexicalEmbedding();
    const embed = jest.fn((text: string) => base.embed(text));
    const cache = new SmartCache({
      backend: new MemoryBackend(),
      ttlSeconds: 3600,
      embedding: { name: 'counting', embed },
      semanticThreshold: 0.3,
      semanticEnabled: false,
    });
    expect(cache.semanticEnabled).toBe(false);
    await cache.store(
      'How do I sort an array of numbers quickly and reliably?',
      'Use .sort()',
      'm',
    );
    expect(embed).not.toHaveBeenCalled();

    // Exact hits and prefix/partial hits still work...
    const exact = await cache.lookup('How do I sort an array of numbers quickly and reliably?');
    expect(exact.kind).toBe('exact');
    const partial = await cache.lookup(
      'How do I sort an array of numbers quickly and reliably? Explain.',
    );
    expect(partial.kind).toBe('partial');

    // ...but a reworded prompt gets no semantic hit and no embedding call.
    const reworded = await cache.lookup('What is the best way to sort a list of numbers?');
    expect(reworded.entry).toBeUndefined();
    expect(reworded.kind).toBeUndefined();
    expect(embed).not.toHaveBeenCalled();
    expect(cache.getMetrics().semanticHits).toBe(0);
  });

  it('semantic and partial lookups use in-memory indexes, not a backend read per key', async () => {
    const backend = new MemoryBackend();
    const cache = new SmartCache({
      backend,
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      semanticThreshold: 0.3,
    });
    const target = 'How do I sort an array of numbers quickly and reliably?';
    await cache.store(target, 'Use .sort()', 'm');
    for (let i = 0; i < 25; i += 1) {
      await cache.store(`Unrelated prompt ${i} about cooking recipes and vegetables`, `answer ${i}`, 'm');
    }
    // Warm both indexes with one lookup each.
    await cache.lookup('What is the best way to sort a list of numbers?');
    await cache.lookup(`${target} Please explain briefly.`);

    const getSpy = jest.spyOn(backend, 'get');
    const semantic = await cache.lookup('What is the best way to sort a list of numbers?');
    expect(semantic.kind).toBe('semantic');
    // Warm lookups: 1 get for the exact-key probe + at most 1 verification get.
    expect(getSpy.mock.calls.length).toBeLessThanOrEqual(3);

    getSpy.mockClear();
    const partial = await cache.lookup(`${target} Now in TypeScript.`);
    expect(partial.kind).toBe('partial');
    expect(getSpy.mock.calls.length).toBeLessThanOrEqual(3);
  });

  it('misses semantically distinct prompts', async () => {
    const cache = makeCache(0.95);
    await cache.store('How do I sort an array?', 'x', 'm');
    const { entry } = await cache.lookup('What color is the sky?');
    expect(entry).toBeUndefined();
  });

  it('scopes exact entries to the requested model', async () => {
    const cache = makeCache();
    await cache.store('Write a fibonacci function.', 'fib A', 'model-a', undefined, 'model-a');
    const other = await cache.lookup('Write a fibonacci function.', { model: 'model-b' });
    expect(other.entry).toBeUndefined();
    const own = await cache.lookup('Write a fibonacci function.', { model: 'model-a' });
    expect(own.kind).toBe('exact');
    expect(own.entry?.response).toBe('fib A');
  });

  it('semantic hits respect the model scope', async () => {
    const cache = makeCache(0.3);
    await cache.store('How do I sort an array of numbers?', 'Use .sort()', 'm-a', undefined, 'm-a');
    const other = await cache.lookup('What is the best way to sort a list of numbers?', {
      model: 'm-b',
    });
    expect(other.entry).toBeUndefined();
    const own = await cache.lookup('What is the best way to sort a list of numbers?', {
      model: 'm-a',
    });
    expect(own.kind).toBe('semantic');
    expect(own.entry?.response).toBe('Use .sort()');
  });

  it('partial hit returns the delta', async () => {
    const cache = makeCache();
    await cache.store('Write a function that adds two numbers together.', 'add(a, b)', 'm');
    const { kind, delta } = await cache.lookup(
      'Write a function that adds two numbers together. Then test it.',
    );
    expect(kind).toBe('partial');
    expect(delta).toContain('Then test it');
  });

  it('expires entries after TTL', async () => {
    const cache = new SmartCache({
      backend: new MemoryBackend(),
      ttlSeconds: 0,
      embedding: new LexicalEmbedding(),
    });
    await cache.store('prompt', 'response', 'm');
    await new Promise((r) => setTimeout(r, 5));
    const { entry } = await cache.lookup('prompt');
    expect(entry).toBeUndefined();
  });

  it('stores and clears', async () => {
    const cache = makeCache();
    await cache.store('a', 'b', 'm');
    await cache.clear();
    const { entry } = await cache.lookup('a');
    expect(entry).toBeUndefined();
  });

  it('namespaces isolate entries between workspaces sharing one backend', async () => {
    const backend = new MemoryBackend();
    const cacheA = new SmartCache({
      backend,
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      namespace: '/workspace/a',
    });
    const cacheB = new SmartCache({
      backend,
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      namespace: '/workspace/b',
    });
    // Project A stores an answer for a prompt project B will ask verbatim.
    await cacheA.store('Summarize context.md', 'Project A summary', 'm');
    // Project B must NOT receive project A's answer.
    const bLookup = await cacheB.lookup('Summarize context.md');
    expect(bLookup.entry).toBeUndefined();
    // Project A still gets its own cached answer.
    const aLookup = await cacheA.lookup('Summarize context.md');
    expect(aLookup.kind).toBe('exact');
    expect(aLookup.entry?.response).toBe('Project A summary');
  });

  it('semantic lookups respect the workspace namespace', async () => {
    const backend = new MemoryBackend();
    const cacheA = new SmartCache({
      backend,
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      semanticThreshold: 0.3,
      namespace: '/workspace/a',
    });
    const cacheB = new SmartCache({
      backend,
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      semanticThreshold: 0.3,
      namespace: '/workspace/b',
    });
    await cacheA.store('How do I sort an array of numbers?', 'A: use sort', 'm');
    // Reworded query in project B must not hit project A's semantic entry.
    const b = await cacheB.lookup('What is the best way to sort a list of numbers?');
    expect(b.entry).toBeUndefined();
    const a = await cacheA.lookup('What is the best way to sort a list of numbers?');
    expect(a.kind).toBe('semantic');
    expect(a.entry?.response).toBe('A: use sort');
  });

  it('re-scopes one cache instance when the workspace changes', async () => {
    let workspace = '/workspace/a';
    const cache = new SmartCache({
      backend: new MemoryBackend(),
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      namespace: () => workspace,
    });
    await cache.store('Summarize context.md', 'Project A summary', 'm');
    expect((await cache.lookup('Summarize context.md')).entry?.response).toBe(
      'Project A summary',
    );

    workspace = '/workspace/b';
    expect((await cache.lookup('Summarize context.md')).entry).toBeUndefined();
    await cache.store('Summarize context.md', 'Project B summary', 'm');

    workspace = '/workspace/a';
    expect((await cache.lookup('Summarize context.md')).entry?.response).toBe(
      'Project A summary',
    );
    workspace = '/workspace/b';
    expect((await cache.lookup('Summarize context.md')).entry?.response).toBe(
      'Project B summary',
    );
  });

  it('honors a per-request namespace override while a turn is in flight', async () => {
    let workspace = '/workspace/a';
    const cache = new SmartCache({
      backend: new MemoryBackend(),
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      namespace: () => workspace,
    });
    await cache.store(
      'Review the attached document',
      'A answer',
      'm',
      undefined,
      undefined,
      false,
      false,
      '/workspace/a',
    );
    workspace = '/workspace/b';
    expect(
      (await cache.lookup('Review the attached document', { namespace: '/workspace/a' })).entry
        ?.response,
    ).toBe('A answer');
    expect((await cache.lookup('Review the attached document')).entry).toBeUndefined();
  });

  it('tracks cache metrics and hit rates', async () => {
    const cache = makeCache(0.3);
    await cache.store('Add two numbers.', 'sum(a, b)', 'm');
    expect(cache.getMetrics().stores).toBe(1);

    // Exact hit
    await cache.lookup('Add two numbers.');
    // Semantic hit
    await cache.lookup('Compute the sum of two numbers.');
    // Miss
    await cache.lookup('What is the weather today?');

    const metrics = cache.getMetrics();
    expect(metrics.lookups).toBe(3);
    expect(metrics.exactHits).toBe(1);
    expect(metrics.semanticHits).toBe(1);
    expect(metrics.misses).toBe(1);
    expect(metrics.hits).toBe(2);
    expect(metrics.hitRatePct).toBe(67);

    cache.resetMetrics();
    expect(cache.getMetrics().lookups).toBe(0);
  });

  it('MemoryBackend cleans expired keys and bounds capacity with LRU eviction', async () => {
    const backend = new MemoryBackend({ maxEntries: 2 });
    const now = Date.now();

    // Expired entry
    await backend.set({
      key: 'expired-1',
      prompt: 'expired',
      response: 'old',
      model: 'm',
      createdAt: now - 5000,
      expiresAt: now - 1000,
    });

    // Live entries
    await backend.set({
      key: 'live-1',
      prompt: 'live 1',
      response: 'v1',
      model: 'm',
      createdAt: now,
      expiresAt: now + 60000,
    });

    await backend.set({
      key: 'live-2',
      prompt: 'live 2',
      response: 'v2',
      model: 'm',
      createdAt: now,
      expiresAt: now + 60000,
    });

    const keys = await backend.keys();
    expect(keys).not.toContain('expired-1');
    expect(keys).toContain('live-1');
    expect(keys).toContain('live-2');

    // Setting a 3rd live item should evict oldest live-1 when capacity is 2
    await backend.set({
      key: 'live-3',
      prompt: 'live 3',
      response: 'v3',
      model: 'm',
      createdAt: now,
      expiresAt: now + 60000,
    });

    const updatedKeys = await backend.keys();
    expect(updatedKeys).toHaveLength(2);
    expect(updatedKeys).not.toContain('live-1');
    expect(updatedKeys).toContain('live-2');
    expect(updatedKeys).toContain('live-3');
  });
});

describe('cosineSimilarity', () => {
  it('is 1 for identical vectors and 0 for orthogonal', () => {
    expect(cosineSimilarity([1, 0], [1, 0])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
  });

  it('handles zero vectors', () => {
    expect(cosineSimilarity([0, 0], [1, 0])).toBe(0);
  });
});

describe('LexicalEmbedding', () => {
  it('produces unit vectors of fixed dimension', async () => {
    const emb = new LexicalEmbedding();
    const v = await emb.embed('alpha beta gamma');
    expect(v.length).toBe(256);
    const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0));
    expect(norm).toBeCloseTo(1, 5);
  });

  it('is deterministic', async () => {
    const emb = new LexicalEmbedding();
    const a = await emb.embed('same input');
    const b = await emb.embed('same input');
    expect(a).toEqual(b);
  });
});

describe('PrefixTrie', () => {
  it('finds the longest matching prefix for a query', () => {
    const trie = new PrefixTrie<string>();
    trie.insert('hello', 'val1');
    trie.insert('hello world', 'val2');

    const match = trie.findLongestPrefix('hello world and more');
    expect(match).toBeDefined();
    expect(match?.prefix).toBe('hello world');
    expect(match?.value).toBe('val2');

    const match2 = trie.findLongestPrefix('hello there');
    expect(match2).toBeDefined();
    expect(match2?.prefix).toBe('hello');
    expect(match2?.value).toBe('val1');

    const noMatch = trie.findLongestPrefix('goodbye');
    expect(noMatch).toBeUndefined();
  });
});

describe('partial lookup guards', () => {
  const mk = (opts: Partial<SmartCacheOptions> = {}) => {
    const backend = new MemoryBackend();
    return new SmartCache({
      backend,
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      ...opts,
    });
  };

  it('rejects a shared prefix that is too short a fraction of the new prompt', async () => {
    const cache = mk();
    // 30 chars stored; the new prompt is 300 chars, so 10% overlap.
    await cache.store('fix the parser bug in the lexer', 'The bug is in scanNumber.', 'm');
    const res = await cache.lookup(
      'fix the parser bug in the lexer and also rewrite the tokenizer to be iterative instead of recursive please',
    );
    expect(res.kind).not.toBe('partial');
    expect(res.entry).toBeUndefined();
  });

  it('rejects a shared prefix shorter than the absolute floor', async () => {
    const cache = mk();
    await cache.store('fix it', 'answer', 'm');
    const res = await cache.lookup('fix it and also add a test');
    expect(res.kind).not.toBe('partial');
  });

  it('still hits when the shared prefix is substantial', async () => {
    const cache = mk();
    const base =
      'Refactor the tokenizer so that lexNumber no longer allocates a temporary buffer for every character it scans, ';
    await cache.store(base, 'Here is the refactor.', 'm');
    const res = await cache.lookup(base + 'and add property tests for it.');
    expect(res.kind).toBe('partial');
    expect(res.delta).toBe('and add property tests for it.');
  });

  it('honours an explicit partialMinRatio of 1 to disable partial hits', async () => {
    const cache = mk({ partialMinRatio: 1 });
    const base = 'Explain the retry ladder in detail. ';
    await cache.store(base, 'Here it is.', 'm');
    const res = await cache.lookup(base + 'Now do the same for timeouts.');
    expect(res.kind).not.toBe('partial');
  });

  it('accepts a candidate that meets the partialMinRatio boundary exactly', async () => {
    // 60 chars candidate on 100 chars query with ratio 0.6
    const cache = mk({ partialMinRatio: 0.6, partialMinChars: 20 });
    const prefix = 'A'.repeat(60);
    const full = 'A'.repeat(60) + 'B'.repeat(40);
    await cache.store(prefix, 'prefix result', 'm');
    const res = await cache.lookup(full);
    expect(res.kind).toBe('partial');
    expect(res.delta).toBe('B'.repeat(40));
  });
});

describe('prefix trie eviction', () => {
  it('caps trie entries and stays correct after a flush', async () => {
    const cache = new SmartCache({
      backend: new MemoryBackend(),
      ttlSeconds: 3600,
      embedding: new LexicalEmbedding(),
      maxTrieEntries: 10,
    });
    for (let i = 0; i < 35; i += 1) {
      await cache.store(`Prompt number ${i} with enough shared padding text.`, `answer ${i}`, 'm');
    }
    // A generation flush keeps the trie bounded instead of growing forever.
    expect(cache.trieSize).toBeLessThanOrEqual(10);
    // Exact lookups are backend-only, so they still work for every entry.
    const hit = await cache.lookup('Prompt number 3 with enough shared padding text.');
    expect(hit.kind).toBe('exact');
    expect(hit.entry?.response).toBe('answer 3');
  });
});
