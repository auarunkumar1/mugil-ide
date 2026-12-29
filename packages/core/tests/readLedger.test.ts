import {
  ReadLedger,
  hashFileContent,
  summarizeChangedRegions,
} from '../src/modules/workspace-context/readLedger.js';

const FILE = Array.from({ length: 60 }, (_, i) => `line ${i + 1}`).join('\n');

describe('ReadLedger (T3: no redundant re-reads)', () => {
  it('serves the first read and turns an identical repeat read into a stub', () => {
    const ledger = new ReadLedger('/w');
    ledger.beginTurn();

    const first = ledger.plan('src/a.ts', FILE, 1, 60);
    expect(first.action).toBe('full');
    expect(first.missingRanges).toEqual([{ start: 1, end: 60 }]);
    ledger.record('src/a.ts', FILE, 1, 60, 500);

    const second = ledger.plan('src/a.ts', FILE, 1, 60);
    expect(second.action).toBe('stub');
    expect(second.missingRanges).toEqual([]);
    expect(second.skippedTokens).toBe(500);
    expect(second.message).toContain('unchanged since turn 1');
    expect(second.message).toContain(hashFileContent(FILE).slice(0, 8));
    expect(second.message).toContain('pass force:true');

    const stats = ledger.stats();
    expect(stats.stubs).toBe(1);
    expect(stats.tokensAvoided).toBe(500);
  });

  it('serves only the missing ranges when the request spans delivered and new lines', () => {
    const ledger = new ReadLedger('/w');
    ledger.beginTurn();
    ledger.plan('src/a.ts', FILE, 1, 20);
    ledger.record('src/a.ts', FILE, 1, 20, 200);

    const partial = ledger.plan('src/a.ts', FILE, 1, 60);
    expect(partial.action).toBe('partial');
    expect(partial.missingRanges).toEqual([{ start: 21, end: 60 }]);
    expect(partial.skippedTokens).toBe(200);
    expect(partial.message).toContain('missing lines 21–60');
    expect(partial.message).toContain('1–20');

    // A range fully inside what was delivered is a stub.
    expect(ledger.plan('src/a.ts', FILE, 5, 15).action).toBe('stub');

    // A range partially inside sends only the gap.
    const gap = ledger.plan('src/a.ts', FILE, 15, 30);
    expect(gap.action).toBe('partial');
    expect(gap.missingRanges).toEqual([{ start: 21, end: 30 }]);

    // After the gap is recorded, the whole file is covered.
    ledger.record('src/a.ts', FILE, 21, 60, 400);
    expect(ledger.plan('src/a.ts', FILE, 1, 60).action).toBe('stub');
  });

  it('returns a bounded changed-lines summary for modified content and resets ranges', () => {
    const ledger = new ReadLedger('/w');
    ledger.beginTurn();
    ledger.record('src/a.ts', FILE, 1, 60, 500);

    const modified = FILE.replace('line 30', 'line thirty (fixed)').replace('line 31', 'line 31 + extra');
    const changed = ledger.plan('src/a.ts', modified, 1, 60);
    expect(changed.action).toBe('changed');
    expect(changed.message).toContain('changed since last read');
    expect(changed.message).toContain('-line 30');
    expect(changed.message).toContain('+line thirty (fixed)');
    expect(changed.message).toContain(hashFileContent(modified).slice(0, 8));

    // Ranges were reset because line numbers may have shifted: next read serves fresh.
    const after = ledger.plan('src/a.ts', modified, 1, 60);
    expect(after.action).toBe('full');
  });

  it('re-serves content after compaction evicts delivered ranges', () => {
    const ledger = new ReadLedger('/w');
    ledger.beginTurn();
    ledger.record('src/a.ts', FILE, 1, 60, 500);
    expect(ledger.plan('src/a.ts', FILE, 1, 60).action).toBe('stub');

    ledger.markAllEvicted();
    expect(ledger.plan('src/a.ts', FILE, 1, 60).action).toBe('full');

    ledger.record('src/a.ts', FILE, 1, 60, 500);
    expect(ledger.plan('src/a.ts', FILE, 1, 60).action).toBe('stub');
  });

  it('force bypasses the ledger, invalidate drops a file, setRoot clears everything', () => {
    const ledger = new ReadLedger('/w');
    ledger.beginTurn();
    ledger.record('src/a.ts', FILE, 1, 60, 500);

    expect(ledger.plan('src/a.ts', FILE, 1, 60, { force: true }).action).toBe('full');
    expect(ledger.plan('src/a.ts', FILE, 1, 60).action).toBe('stub');

    ledger.invalidate('src/a.ts');
    expect(ledger.plan('src/a.ts', FILE, 1, 60).action).toBe('full');

    ledger.record('src/a.ts', FILE, 1, 60, 500);
    ledger.setRoot('/other');
    expect(ledger.plan('src/a.ts', FILE, 1, 60).action).toBe('full');
    expect(ledger.stats().fullReads).toBeGreaterThanOrEqual(2);
  });

  it('caps changed-region output for very large edits', () => {
    const oldText = Array.from({ length: 400 }, (_, i) => `old line ${i}`).join('\n');
    const newText = Array.from({ length: 400 }, (_, i) => `new line ${i}`).join('\n');
    const summary = summarizeChangedRegions('big.ts', 'a'.repeat(64), 'b'.repeat(64), oldText, newText);
    const lines = summary.split('\n');
    expect(summary).toContain('diff capped at 80 lines per side');
    expect(lines.length).toBeLessThan(200);
    expect(lines.filter((l) => l.startsWith('-')).length).toBe(80);
    expect(lines.filter((l) => l.startsWith('+')).length).toBe(80);
  });
});
