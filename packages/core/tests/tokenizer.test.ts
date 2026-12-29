import {
  countTokens,
  getTokenCacheStats,
  getTokenizer,
  resetTokenCache,
} from '../src/token/tokenizer.js';

describe('tokenizer', () => {
  it('counts tokens and is deterministic', () => {
    const text = 'Write a function that sorts an array of numbers.';
    const a = countTokens(text);
    const b = countTokens(text);
    expect(a).toBeGreaterThan(0);
    expect(a).toBe(b);
  });

  it('counts zero for empty input', () => {
    expect(countTokens('')).toBe(0);
  });

  it('returns a tokenizer with a name', () => {
    const tok = getTokenizer();
    expect(tok.name.length).toBeGreaterThan(0);
  });

  it('longer text never yields fewer tokens than short text', () => {
    const short = countTokens('hello');
    const long = countTokens('hello '.repeat(200));
    expect(long).toBeGreaterThan(short);
  });

  it('encode/decode round trips to a string', () => {
    const tok = getTokenizer();
    const tokens = tok.encode('test input text');
    expect(Array.isArray(tokens)).toBe(true);
    expect(typeof tok.decode(tokens)).toBe('string');
  });

  it('memoises repeated counts and reports cache stats', () => {
    resetTokenCache();
    const text = 'Memo cache probe — repeated counts must not re-encode.';
    const first = countTokens(text);
    const second = countTokens(text);
    expect(second).toBe(first);
    const stats = getTokenCacheStats();
    expect(stats.hits).toBeGreaterThanOrEqual(1);
    expect(stats.misses).toBeGreaterThanOrEqual(1);
    expect(stats.size).toBeGreaterThanOrEqual(1);
    expect(stats.hitRatePct).toBeGreaterThan(0);
  });

  it('keeps the memo cache bounded for distinct inputs', () => {
    resetTokenCache();
    for (let i = 0; i < 5000; i += 1) countTokens(`distinct-input-${i}`);
    expect(getTokenCacheStats().size).toBeLessThanOrEqual(4096);
  });
});
