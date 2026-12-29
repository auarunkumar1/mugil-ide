import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { buildRepoMap } from '../src/modules/workspace-context/repoMap.js';
import { OutlineIndex } from '../src/modules/workspace-context/outlineIndex.js';
import { createWorkspaceTools } from '../src/modules/tools/workspaceTools.js';
import { ReadLedger } from '../src/modules/workspace-context/readLedger.js';
import { invalidateCodeGraphCache } from '../src/modules/codegraph/index.js';
import type { ToolCall } from '../src/types.js';

function makeTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function writeFixture(root: string): void {
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(root, 'src', 'util.ts'),
    'export function helper(x: number) {\n  return x + 1;\n}\nexport const VALUE = 1;\n',
    'utf-8',
  );
  fs.writeFileSync(
    path.join(root, 'src', 'main.ts'),
    "import { helper } from './util.js';\nexport function main() {\n  return helper(2);\n}\n",
    'utf-8',
  );
  fs.writeFileSync(
    path.join(root, 'src', 'extra.ts'),
    'export interface Extra { a: number }\nexport function extra() { return 1; }\n',
    'utf-8',
  );
  fs.writeFileSync(path.join(root, 'README.md'), '# fixture\n', 'utf-8');
}

describe('repo map (T3)', () => {
  let root: string;
  beforeEach(() => {
    invalidateCodeGraphCache();
    root = makeTempDir('mugil-repomap-');
    writeFixture(root);
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  it('renders a compact deterministic map with fan-in ranking', () => {
    const map = buildRepoMap(root);
    expect(map.files).toBe(3);
    expect(map.text).toContain('Repo map — 3 files');
    expect(map.text).toContain('src/util.ts — 2 symbols, 1 importer');
    expect(map.text).toContain('src/main.ts');
    expect(map.text).toContain('src/extra.ts');
    // util.ts is imported by main.ts, so it must rank before extra.ts.
    expect(map.text.indexOf('src/util.ts')).toBeLessThan(map.text.indexOf('src/extra.ts'));
    expect(map.sha).toMatch(/^[0-9a-f]{16}$/);

    const again = buildRepoMap(root);
    expect(again.text).toBe(map.text);
    expect(again.sha).toBe(map.sha);
  });

  it('respects the character budget and marks truncation', () => {
    const map = buildRepoMap(root, { maxChars: 200, maxFiles: 10 });
    expect(map.truncated).toBe(true);
    expect(map.text.length).toBeLessThanOrEqual(200);
    expect(map.listedFiles).toBeLessThan(3);
    expect(map.text).toContain('more file(s)');
  });

  it('returns an empty result for an empty workspace', () => {
    const empty = makeTempDir('mugil-repomap-empty-');
    try {
      const map = buildRepoMap(empty);
      expect(map.text).toBe('');
      expect(map.files).toBe(0);
    } finally {
      fs.rmSync(empty, { recursive: true, force: true });
    }
  });
});

describe('persistent outline index (T3)', () => {
  let root: string;
  let cacheDir: string;
  beforeEach(() => {
    root = makeTempDir('mugil-outline-ws-');
    cacheDir = makeTempDir('mugil-outline-cache-');
    writeFixture(root);
  });
  afterEach(() => {
    invalidateCodeGraphCache();
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(cacheDir, { recursive: true, force: true });
  });

  it('caches outlines by content hash and serves warm files from the stat fast path', () => {
    const abs = path.join(root, 'src', 'util.ts');
    const index = new OutlineIndex({ dir: cacheDir });
    const first = index.outlineForFile('src/util.ts', abs);
    expect(first).not.toBeNull();
    expect(first!.symbols.map((s) => s.name)).toEqual(expect.arrayContaining(['helper', 'VALUE']));
    expect(first!.symbols[0]!.signature).toContain('helper');
    expect(index.stats().misses).toBe(1);

    const second = index.outlineForFile('src/util.ts', abs);
    expect(second).toEqual(first);
    expect(index.stats().hits).toBe(1);
    expect(index.stats().misses).toBe(1);

    index.flush();
    const indexFile = path.join(cacheDir, 'outline-index.json');
    expect(fs.existsSync(indexFile)).toBe(true);
    const persisted = JSON.parse(fs.readFileSync(indexFile, 'utf-8'));
    expect(persisted.schema).toBe(1);
  });

  it('reuses a persisted index in a fresh process without re-parsing', () => {
    const abs = path.join(root, 'src', 'main.ts');
    const first = new OutlineIndex({ dir: cacheDir });
    expect(first.outlineForFile('src/main.ts', abs)).not.toBeNull();
    first.flush();

    const second = new OutlineIndex({ dir: cacheDir });
    const warm = second.outlineForFile('src/main.ts', abs);
    expect(warm).not.toBeNull();
    expect(second.stats().hits).toBe(1);
    expect(second.stats().misses).toBe(0);
    expect(warm!.symbols.some((s) => s.name === 'main')).toBe(true);
  });

  it('recovers from a corrupt cache file and ignores unsupported files', () => {
    fs.writeFileSync(path.join(cacheDir, 'outline-index.json'), '{not json', 'utf-8');
    const index = new OutlineIndex({ dir: cacheDir });
    expect(index.outlineForFile('src/util.ts', path.join(root, 'src', 'util.ts'))).not.toBeNull();
    expect(index.outlineForFile('README.md', path.join(root, 'README.md'))).toBeNull();
    expect(index.stats().unsupported).toBe(1);
  });

  it('prunes beyond maxEntries', () => {
    const index = new OutlineIndex({ dir: cacheDir, maxEntries: 16 });
    for (let i = 0; i < 20; i += 1) {
      index.outlineFor(`f${i}.ts`, `export const v${i} = ${i};\n`);
    }
    expect(index.size).toBeLessThanOrEqual(16);
    expect(index.stats().pruned).toBeGreaterThanOrEqual(4);
  });
});

describe('read_file ledger integration (T3)', () => {
  let root: string;
  beforeEach(() => {
    root = makeTempDir('mugil-ledger-tool-');
    fs.writeFileSync(
      path.join(root, 'sample.txt'),
      Array.from({ length: 20 }, (_, i) => `row ${i + 1}`).join('\n'),
      'utf-8',
    );
  });
  afterEach(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  const call = (name: string, args: Record<string, unknown>): ToolCall => ({
    id: `call-${Math.random().toString(36).slice(2)}`,
    name,
    arguments: JSON.stringify(args),
  });

  it('turns a repeat read into a stub, keeps force working and invalidates on edit', async () => {
    const ledger = new ReadLedger(root);
    ledger.beginTurn();
    const { toolRegistry } = createWorkspaceTools(root, { readLedger: ledger });

    const first = await toolRegistry.read_file!(
      call('read_file', { path: 'sample.txt', startLine: 1, endLine: 10 }),
    );
    expect(first).toContain('1: row 1');
    expect(first).toContain('10: row 10');
    expect(first).not.toContain('11: row 11');

    const second = await toolRegistry.read_file!(
      call('read_file', { path: 'sample.txt', startLine: 1, endLine: 10 }),
    );
    expect(second).toContain('unchanged since turn 1');
    expect(second).toContain('not re-sent');
    expect(second).not.toContain('1: row 1');

    const partial = await toolRegistry.read_file!(
      call('read_file', { path: 'sample.txt', startLine: 1, endLine: 20 }),
    );
    expect(partial).toContain('showing only the missing lines 11–20');
    expect(partial).toContain('11: row 11');
    expect(partial).not.toMatch(/^1: row 1$/m);
    expect(partial).not.toMatch(/^10: row 10$/m);

    const forced = await toolRegistry.read_file!(
      call('read_file', { path: 'sample.txt', force: true }),
    );
    expect(forced).toContain('1: row 1');

    // Agent edit invalidates that file: next read serves fresh content.
    await toolRegistry.edit_file!(
      call('edit_file', { path: 'sample.txt', target: 'row 12', replacement: 'row twelve' }),
    );
    const afterEdit = await toolRegistry.read_file!(call('read_file', { path: 'sample.txt' }));
    expect(afterEdit).toContain('1: row 1');
    expect(afterEdit).toContain('row twelve');

    expect(ledger.stats().stubs).toBeGreaterThanOrEqual(1);
    expect(ledger.stats().partialReads).toBeGreaterThanOrEqual(1);
  });

  it('reports an externally changed file as a bounded changed-lines summary', async () => {
    const ledger = new ReadLedger(root);
    ledger.beginTurn();
    const { toolRegistry } = createWorkspaceTools(root, { readLedger: ledger });
    await toolRegistry.read_file!(call('read_file', { path: 'sample.txt' }));

    fs.writeFileSync(
      path.join(root, 'sample.txt'),
      Array.from({ length: 20 }, (_, i) => (i === 4 ? 'row FIVE changed' : `row ${i + 1}`)).join('\n'),
      'utf-8',
    );
    const changed = await toolRegistry.read_file!(call('read_file', { path: 'sample.txt' }));
    expect(changed).toContain('changed since last read');
    expect(changed).toContain('-row 5');
    expect(changed).toContain('+row FIVE changed');
  });
});
