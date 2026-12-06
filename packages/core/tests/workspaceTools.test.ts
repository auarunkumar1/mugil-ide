import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import {
  createWorkspaceTools,
  WORKSPACE_TOOL_DEFINITIONS,
  extractCodeSkeleton,
} from '../src/modules/tools/workspaceTools.js';
import type { ToolCall } from '../src/types.js';

describe('Workspace Tools', () => {
  const root = path.resolve(__dirname, '..');
  const { tools, toolRegistry } = createWorkspaceTools(root);

  it('exposes the standard tool definitions', () => {
    const names = tools.map((t) => t.name);
    expect(names).toContain('read_file');
    expect(names).toContain('read_skeleton');
    expect(names).toContain('list_files');
    expect(names).toContain('search_code');
    expect(names).toContain('codegraph');
    expect(names).toContain('write_file');
    expect(names).toContain('edit_file');
    expect(names).toContain('run_command');
    expect(names).toContain('todowrite');
    expect(names).toContain('todoread');
    expect(names).toContain('skill');
    expect(names).toContain('task');
    expect(names).toContain('webfetch');
    // websearch is env-gated (MUGIL_IDE_ENABLE_EXA) — absent when disabled.
    expect(names).not.toContain('websearch');
    expect(tools).not.toBe(WORKSPACE_TOOL_DEFINITIONS);
  });

  it('includes websearch (and lsp) when enabled — full identity list', () => {
    const { tools } = createWorkspaceTools(root, { websearchEnabled: true, lspEnabled: true });
    const names = tools.map((t) => t.name);
    expect(names).toContain('websearch');
    expect(names).toContain('webfetch');
    expect(names).toContain('lsp');
    expect(tools).toBe(WORKSPACE_TOOL_DEFINITIONS);
  });

  it('write_file and edit_file write and patch files surgically', async () => {
    const tmpFile = path.join(root, '.test_tmp_file.txt');
    const writeCall: ToolCall = {
      id: 'w1',
      name: 'write_file',
      arguments: JSON.stringify({ path: tmpFile, content: 'line one\nfoo target bar\nline three' }),
    };
    const writeRes = await toolRegistry.write_file(writeCall);
    expect(writeRes).toContain('Successfully wrote');

    const editCall: ToolCall = {
      id: 'e1',
      name: 'edit_file',
      arguments: JSON.stringify({
        path: tmpFile,
        target: 'foo target bar',
        replacement: 'foo replaced bar',
      }),
    };
    const editRes = await toolRegistry.edit_file(editCall);
    expect(editRes).toContain('Successfully edited');

    const readCall: ToolCall = {
      id: 'r1',
      name: 'read_file',
      arguments: JSON.stringify({ path: tmpFile }),
    };
    const readRes = await toolRegistry.read_file(readCall);
    expect(readRes).toContain('foo replaced bar');

    // Test append
    const appendCall: ToolCall = {
      id: 'w2',
      name: 'write_file',
      arguments: JSON.stringify({ path: tmpFile, content: '\nappended line', append: true }),
    };
    const appendRes = await toolRegistry.write_file(appendCall);
    expect(appendRes).toContain('Successfully appended to');
    const readAfterAppend = await toolRegistry.read_file(readCall);
    expect(readAfterAppend).toContain('foo replaced bar');
    expect(readAfterAppend).toContain('appended line');

    // Clean up
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  });

  it('read_file reads file with line numbers and supports ranges', async () => {
    const call: ToolCall = {
      id: 'c1',
      name: 'read_file',
      arguments: JSON.stringify({ path: 'package.json', startLine: 1, endLine: 4 }),
    };
    const out = await toolRegistry.read_file(call);
    expect(out).toContain('1: {');
    expect(out).toContain('@mugil-ide/core');
  });

  it('list_files lists project files while skipping ignored directories', async () => {
    const call: ToolCall = {
      id: 'c2',
      name: 'list_files',
      arguments: JSON.stringify({ pattern: 'package.json' }),
    };
    const out = await toolRegistry.list_files(call);
    expect(out).toContain('package.json');
    expect(out).not.toContain('node_modules');
  });

  it('search_code finds code occurrences', async () => {
    const call: ToolCall = {
      id: 'c3',
      name: 'search_code',
      arguments: JSON.stringify({ query: 'ToolLoop', extension: 'ts' }),
    };
    const out = await toolRegistry.search_code(call);
    expect(out).toContain('tool-loop');
  });

  it('search_code truncates very long match lines (rtk compression)', async () => {
    const longFile = path.join(root, '.test_long_search.txt');
    fs.writeFileSync(longFile, `needle ${'x'.repeat(2000)} end`);
    const call: ToolCall = {
      id: 'c3b',
      name: 'search_code',
      arguments: JSON.stringify({ query: 'needle', extension: 'txt' }),
    };
    const out = await toolRegistry.search_code(call);
    expect(out).toContain('needle');
    expect(out.length).toBeLessThan(800);
    expect(out).toContain('+'); // the truncation marker from compressCommandOutput
    fs.unlinkSync(longFile);
  });

  it('codegraph analyzes symbols', async () => {
    const call: ToolCall = {
      id: 'c4',
      name: 'codegraph',
      arguments: JSON.stringify({ query: 'ToolLoop' }),
    };
    const out = await toolRegistry.codegraph(call);
    expect(out).toContain('CodeGraph Analysis');
    expect(out).toContain('ToolLoop');
  });

  it('run_command executes command and compresses output', async () => {
    const call: ToolCall = {
      id: 'c5',
      name: 'run_command',
      arguments: JSON.stringify({ command: 'node -e "console.log(12345)"' }),
    };
    const out = await toolRegistry.run_command(call);
    expect(out).toContain('12345');
  });

  it('run_command background mode returns immediately for a long-lived server', async () => {
    const started = Date.now();
    const out = await toolRegistry.run_command({
      id: 'bg1',
      name: 'run_command',
      arguments: JSON.stringify({
        command: 'node -e "setTimeout(() => {}, 1500)"',
        background: true,
      }),
    } as unknown as ToolCall);
    expect(out).toContain('Started background command');
    expect(Date.now() - started).toBeLessThan(1200);
  });

  it('run_command background mode reports an immediate failure instead of claiming success', async () => {
    const out = await toolRegistry.run_command({
      id: 'bg2',
      name: 'run_command',
      arguments: JSON.stringify({
        command: 'definitely-not-a-real-command-mugil-xyz',
        background: true,
      }),
    } as unknown as ToolCall);
    expect(out).toMatch(/Error: background command exited immediately/);
  });

  it('rejects binary files on read', async () => {
    const binary = path.join(root, '.test_binary.bin');
    fs.writeFileSync(binary, Buffer.from([0x00, 0x01, 0x02, 0xff]));
    const call: ToolCall = {
      id: 'b1',
      name: 'read_file',
      arguments: JSON.stringify({ path: binary }),
    };
    const out = await toolRegistry.read_file(call);
    expect(out).toContain('binary');
    fs.unlinkSync(binary);
  });

  it('truncates over-long lines in read output', async () => {
    const longFile = path.join(root, '.test_long.txt');
    fs.writeFileSync(longFile, `short line\n${'a'.repeat(2500)}\n`);
    const call: ToolCall = {
      id: 'b2',
      name: 'read_file',
      arguments: JSON.stringify({ path: longFile }),
    };
    const out = await toolRegistry.read_file(call);
    const longLine = out.split('\n')[1]!;
    expect(longLine.length).toBeLessThan(2100);
    expect(longLine.endsWith('…')).toBe(true);
    fs.unlinkSync(longFile);
  });

  it('rejects reads and writes outside the workspace root', async () => {
    const escapeRead: ToolCall = {
      id: 'b3',
      name: 'read_file',
      arguments: JSON.stringify({ path: path.join(root, '..', 'escape.txt') }),
    };
    const out = await toolRegistry.read_file(escapeRead);
    expect(out).toContain('outside the workspace');

    const escapeWrite: ToolCall = {
      id: 'b4',
      name: 'write_file',
      arguments: JSON.stringify({
        path: path.join(root, '..', 'escape-write.txt'),
        content: 'nope',
      }),
    };
    const writeOut = await toolRegistry.write_file(escapeWrite);
    expect(writeOut).toContain('outside the workspace');
    expect(fs.existsSync(path.join(root, '..', 'escape-write.txt'))).toBe(false);
  });

  it('appends typecheck errors to write results when diagnostics are enabled', async () => {
    const fakeRunner = (): { output: string; ran: boolean } => ({
      output: "src/a.ts(3,5): error TS2304: Cannot find name 'x'.",
      ran: true,
    });
    const { toolRegistry: reg } = createWorkspaceTools(root, {
      diagnostics: true,
      runDiagnostics: fakeRunner,
    });
    const tmpFile = path.join(root, '.test_diag.ts');
    const writeCall: ToolCall = {
      id: 'd1',
      name: 'write_file',
      arguments: JSON.stringify({ path: tmpFile, content: 'let x = 1;' }),
    };
    const out = await reg.write_file(writeCall);
    expect(out).toContain('Successfully wrote');
    expect(out).toContain('[typecheck] errors found:');
    expect(out).toContain('error TS2304');
    fs.unlinkSync(tmpFile);
  });

  it('appends a clean-typecheck note when diagnostics find nothing', async () => {
    const { toolRegistry: reg } = createWorkspaceTools(root, {
      diagnostics: true,
      runDiagnostics: () => ({ output: '', ran: true }),
    });
    const tmpFile = path.join(root, '.test_diag2.ts');
    const writeCall: ToolCall = {
      id: 'd2',
      name: 'write_file',
      arguments: JSON.stringify({ path: tmpFile, content: 'ok' }),
    };
    const out = await reg.write_file(writeCall);
    expect(out).toContain('no type errors detected');
    fs.unlinkSync(tmpFile);
  });

  it('skips diagnostics when writing markdown or log files', async () => {
    const fakeRunner = jest.fn(() => ({
      output: 'error TS2304: Cannot find name',
      ran: true,
    }));
    const { toolRegistry: reg } = createWorkspaceTools(root, {
      diagnostics: true,
      runDiagnostics: fakeRunner,
    });
    const logFile = path.join(root, 'audit.log');
    const mdFile = path.join(root, 'report.md');
    await reg.write_file({
      id: 'l1',
      name: 'write_file',
      arguments: JSON.stringify({ path: logFile, content: 'log line' }),
    });
    await reg.write_file({
      id: 'm1',
      name: 'write_file',
      arguments: JSON.stringify({ path: mdFile, content: '# Report' }),
    });
    expect(fakeRunner).not.toHaveBeenCalled();
    if (fs.existsSync(logFile)) fs.unlinkSync(logFile);
    if (fs.existsSync(mdFile)) fs.unlinkSync(mdFile);
  });

  it('does not run diagnostics when disabled', async () => {
    const runner = jest.fn(() => ({ output: 'should not run', ran: true }));
    const { toolRegistry: reg } = createWorkspaceTools(root, {
      diagnostics: false,
      runDiagnostics: runner,
    });
    const tmpFile = path.join(root, '.test_diag3.txt');
    const writeCall: ToolCall = {
      id: 'd3',
      name: 'write_file',
      arguments: JSON.stringify({ path: tmpFile, content: 'ok' }),
    };
    const out = await reg.write_file(writeCall);
    expect(out).not.toContain('[typecheck]');
    expect(runner).not.toHaveBeenCalled();
    fs.unlinkSync(tmpFile);
  });

  it('todowrite replaces the list and todoread reads it back', async () => {
    const writeCall: ToolCall = {
      id: 't1',
      name: 'todowrite',
      arguments: JSON.stringify({
        todos: [
          { content: 'implement parser' },
          { content: 'add tests', status: 'in_progress' },
          { content: 'run typecheck', status: 'completed' },
        ],
      }),
    };
    const writeRes = await toolRegistry.todowrite(writeCall);
    expect(writeRes).toContain('3 items');

    const readCall: ToolCall = { id: 't2', name: 'todoread', arguments: '{}' };
    const readRes = await toolRegistry.todoread(readCall);
    expect(readRes).toContain('Todo list (3)');
    expect(readRes).toContain('implement parser');
    expect(readRes).toContain('(in_progress)');
    expect(readRes).toContain('(completed)');

    // Replacing with an empty array clears the list.
    const clearCall: ToolCall = {
      id: 't3',
      name: 'todowrite',
      arguments: JSON.stringify({ todos: [] }),
    };
    await toolRegistry.todowrite(clearCall);
    const after = await toolRegistry.todoread(readCall);
    expect(after).toContain('no todos yet');
  });

  it('todoread discovers workspace task/audit files when in-memory list is empty', async () => {
    const brokenPath = path.join(root, 'broken-placeholder-links.md');
    fs.writeFileSync(
      brokenPath,
      '# Link Audit\n22 occurrences of broken href="#" links\nSuggested fix: add privacy.html',
    );
    try {
      const readCall: ToolCall = { id: 't_disk', name: 'todoread', arguments: '{}' };
      const readRes = await toolRegistry.todoread(readCall);
      expect(readRes).toContain('broken-placeholder-links.md');
      expect(readRes).toContain('22 occurrences of broken href="#" links');
      expect(readRes).toContain('Suggested fix: add privacy.html');
    } finally {
      if (fs.existsSync(brokenPath)) fs.unlinkSync(brokenPath);
    }
  });

  it('read_skeleton extracts code outline and signatures', async () => {
    const tsCode = `
import { foo } from './foo';
export interface User {
  id: string;
  name: string;
}
export class AccountService {
  constructor(private db: any) {}
  async getAccount(id: string): Promise<User> {
    const user = await this.db.find(id);
    return user;
  }
}
`;
    const skeleton = extractCodeSkeleton(tsCode, 'service.ts');
    expect(skeleton).toContain('export interface User');
    expect(skeleton).toContain('export class AccountService');
    expect(skeleton).toContain('async getAccount');
    expect(skeleton).not.toContain('const user = await this.db.find(id);');
  });

  it('search_code groups matches by file', async () => {
    const searchCall: ToolCall = {
      id: 's1',
      name: 'search_code',
      arguments: JSON.stringify({ query: 'createWorkspaceTools' }),
    };
    const res = await toolRegistry.search_code(searchCall);
    expect(res).toContain('📁');
    expect(res).toContain('matches');
    expect(res).toContain('L');
  });

  it('determistically caches read_file and invalidates on write_file', async () => {
    const testFile = path.join(root, '.cache_test_file.txt');
    await toolRegistry.write_file({
      id: 'w1',
      name: 'write_file',
      arguments: JSON.stringify({ path: testFile, content: 'version 1' }),
    });

    const read1 = await toolRegistry.read_file({
      id: 'r1',
      name: 'read_file',
      arguments: JSON.stringify({ path: testFile }),
    });
    expect(read1).toContain('version 1');

    // Repeated call hits cache
    const read2 = await toolRegistry.read_file({
      id: 'r2',
      name: 'read_file',
      arguments: JSON.stringify({ path: testFile }),
    });
    expect(read2).toBe(read1);

    // Mutation invalidates cache
    await toolRegistry.write_file({
      id: 'w2',
      name: 'write_file',
      arguments: JSON.stringify({ path: testFile, content: 'version 2' }),
    });
    const read3 = await toolRegistry.read_file({
      id: 'r3',
      name: 'read_file',
      arguments: JSON.stringify({ path: testFile }),
    });
    expect(read3).toContain('version 2');

    // Cleanup
    if (fs.existsSync(testFile)) fs.unlinkSync(testFile);
  });

  it('auto-tiers files > 300 lines to skeleton unless raw: true or line ranges are provided', async () => {
    const largeFile = path.join(root, 'large-module.ts');
    const content = Array.from(
      { length: 350 },
      (_, i) => `// Line ${i + 1}\nexport function fn${i + 1}() { return ${i + 1}; }`,
    ).join('\n');
    fs.writeFileSync(largeFile, content, 'utf-8');

    try {
      // 1. Unbounded read on >300 line file -> auto-tiers
      const autoTiered = await toolRegistry.read_file({
        id: 'r-auto',
        name: 'read_file',
        arguments: JSON.stringify({ path: 'large-module.ts' }),
      });
      expect(autoTiered).toContain('Auto-Tiered: large-module.ts has 700 lines');
      expect(autoTiered).toContain('Showing structural skeleton');

      // 2. Explicit raw: true -> returns full file
      const rawRead = await toolRegistry.read_file({
        id: 'r-raw',
        name: 'read_file',
        arguments: JSON.stringify({ path: 'large-module.ts', raw: true }),
      });
      expect(rawRead).not.toContain('Auto-Tiered');
      expect(rawRead).toContain('1: // Line 1');

      // 3. Line range -> returns specific range
      const rangeRead = await toolRegistry.read_file({
        id: 'r-range',
        name: 'read_file',
        arguments: JSON.stringify({ path: 'large-module.ts', startLine: 1, endLine: 5 }),
      });
      expect(rangeRead).not.toContain('Auto-Tiered');
      expect(rangeRead).toContain('1: // Line 1');
      expect(rangeRead).not.toContain('6: // Line 6');
    } finally {
      if (fs.existsSync(largeFile)) fs.unlinkSync(largeFile);
    }
  });

  it('does not skeletonize non-code files (csv/json/log keep every line)', async () => {
    const dataFile = path.join(root, 'auto-tier-data.csv');
    const content = Array.from({ length: 501 }, (_, i) => `row${i},value${i}`).join('\n');
    fs.writeFileSync(dataFile, content, 'utf-8');
    try {
      const out = await toolRegistry.read_file({
        id: 'r-csv',
        name: 'read_file',
        arguments: JSON.stringify({ path: 'auto-tier-data.csv' }),
      });
      expect(out).not.toContain('Auto-Tiered');
      // The last row is present, not silently dropped behind a token banner.
      expect(out).toContain('row500,value500');
    } finally {
      if (fs.existsSync(dataFile)) fs.unlinkSync(dataFile);
    }
  });
  it('does not claim a structural skeleton when the fallback only shows a preview', async () => {
    // Lines the stub-matcher recognises nothing in: the reader must say
    // "preview", not "Showing structural skeleton with line anchors".
    const flat = path.join(root, 'flat-generated.ts');
    const content = Array.from({ length: 700 }, (_, i) => `const v${i} = ${i};`).join('\n');
    fs.writeFileSync(flat, content, 'utf-8');
    try {
      const out = await toolRegistry.read_file({
        id: 'r-flat',
        name: 'read_file',
        arguments: JSON.stringify({ path: 'flat-generated.ts' }),
      });
      expect(out).toContain('no recognisable structure');
      expect(out).not.toContain('Showing structural skeleton');
      expect(out).toContain('lines omitted');
    } finally {
      if (fs.existsSync(flat)) fs.unlinkSync(flat);
    }
  });
  it('reports omitted lines when a code fallback truncates without symbols', () => {
    const content = Array.from({ length: 200 }, (_, i) => `const v${i} = ${i};`).join('\n');
    const skeleton = extractCodeSkeleton(content, 'flat.ts');
    expect(skeleton).toContain('of 200 lines omitted');
  });
  it('read_symbol surgically locates and extracts a single symbol', async () => {
    const testFile = path.join(root, 'symbols-test.ts');
    const code = `
export interface Config {
  host: string;
  port: number;
}

export function startService(cfg: Config): boolean {
  console.log('starting on ' + cfg.port);
  return true;
}

export function stopService(): void {
  console.log('stopping');
}
`;
    fs.writeFileSync(testFile, code, 'utf-8');

    try {
      const res = await toolRegistry.read_symbol({
        id: 's1',
        name: 'read_symbol',
        arguments: JSON.stringify({ path: 'symbols-test.ts', symbol: 'startService' }),
      });
      expect(res).toContain('[read_symbol: startService in symbols-test.ts');
      expect(res).toContain('export function startService');
      expect(res).toContain('return true;');
      expect(res).not.toContain('stopService');
    } finally {
      if (fs.existsSync(testFile)) fs.unlinkSync(testFile);
    }
  });

  it('blocks writing a new file through a symlinked/junction folder outside workspace', async () => {
    const tmpBase = fs.mkdtempSync(path.join(root, '.symlink-test-'));
    const wsDir = path.join(tmpBase, 'ws');
    const outsideDir = path.join(tmpBase, 'outside');
    fs.mkdirSync(wsDir);
    fs.mkdirSync(outsideDir);

    const linkPath = path.join(wsDir, 'escape_link');
    try {
      fs.symlinkSync(outsideDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir');
      const wsTools = createWorkspaceTools(wsDir);
      // Attempt to write a brand new (non-existent) file inside the symlinked dir
      const res = await wsTools.toolRegistry.write_file({
        id: 'w-escape',
        name: 'write_file',
        arguments: JSON.stringify({
          path: 'escape_link/subfolder/pwned.txt',
          content: 'compromised',
        }),
      });
      expect(res).toContain('resolves outside workspace via symlink');
      expect(fs.existsSync(path.join(outsideDir, 'subfolder', 'pwned.txt'))).toBe(false);
    } finally {
      fs.rmSync(tmpBase, { recursive: true, force: true });
    }
  });
});

describe('run_command process-group cleanup', () => {
  it('kills backgrounded grandchildren when the command times out', async () => {
    if (process.platform === 'win32') return;
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mugil-pgroup-'));
    const tools = createWorkspaceTools(dir).toolRegistry;
    const marker = path.join(dir, 'survivor.txt');
    const started = Date.now();
    const out = await tools.run_command({
      id: '1',
      name: 'run_command',
      // The shell outlives the timeout; its background grandchild writes the
      // marker 2s from now. Neither may survive the group kill.
      arguments: JSON.stringify({
        command: `(sleep 2; touch '${marker}') >/dev/null 2>&1 & sleep 30`,
        timeout: 500,
      }),
    } as unknown as ToolCall);
    expect(String(out)).toContain('timed out');
    expect(Date.now() - started).toBeLessThan(5000);
    await new Promise((r) => setTimeout(r, 2500));
    expect(fs.existsSync(marker)).toBe(false);
    fs.rmSync(dir, { recursive: true, force: true });
  }, 15000);
});
