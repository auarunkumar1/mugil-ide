import * as fs from 'node:fs';
import * as path from 'node:path';

const ROOT = path.resolve(__dirname, '../../..');

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist') continue;
      out.push(...collectSourceFiles(full));
    } else if (/\.(ts|js|mjs|cjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('documented environment flags', () => {
  it('every MUGIL_IDE_* flag in README/spec exists in the runtime source', () => {
    const docs = [
      fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8'),
      fs.readFileSync(path.join(ROOT, 'specs', 'token-efficiency.md'), 'utf8'),
    ].join('\n');
    const documented = [...new Set((docs.match(/MUGIL_IDE_[A-Z0-9_]+/g) ?? []))].sort();
    expect(documented.length).toBeGreaterThan(10);
    expect(documented).toContain('MUGIL_IDE_SEMANTIC_CACHE');

    const source = [
      ...collectSourceFiles(path.join(ROOT, 'packages', 'core', 'src')),
      ...collectSourceFiles(path.join(ROOT, 'packages', 'cli', 'src')),
      ...collectSourceFiles(path.join(ROOT, 'scripts')),
    ]
      .map((file) => fs.readFileSync(file, 'utf8'))
      .join('\n');
    const missing = documented.filter((flag) => !source.includes(flag));
    expect(missing).toEqual([]);
  });
});
