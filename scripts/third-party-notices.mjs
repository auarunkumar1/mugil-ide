#!/usr/bin/env node
/**
 * Generates THIRD-PARTY-NOTICES.md from the installed production dependency
 * tree recorded in package-lock.json, plus the Bun runtime license for compiled
 * standalone binaries.
 *
 *   node scripts/third-party-notices.mjs          # write the file
 *   node scripts/third-party-notices.mjs --check  # fail if it is stale
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'THIRD-PARTY-NOTICES.md');
const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));

function packageNameFromKey(key) {
  const rest = key.replace(/^node_modules\//, '');
  const parts = rest.split('node_modules/');
  return parts[parts.length - 1];
}

function normalizeLicense(value) {
  if (!value) return 'UNKNOWN';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(normalizeLicense).join(' OR ');
  if (typeof value === 'object' && value.type) return String(value.type);
  return 'UNKNOWN';
}

function findLicenseText(dir) {
  // Match license file names case-insensitively ourselves. Windows would find
  // `license.md` when asked for `LICENSE.md`; Linux is case-sensitive.
  let names = [];
  try {
    names = fs
      .readdirSync(dir)
      .filter((name) => /^(licen[cs]e|copying)([._-].*)?$/i.test(name))
      .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  } catch {
    return '';
  }
  for (const name of names) {
    const file = path.join(dir, name);
    try {
      if (fs.statSync(file).isFile()) {
        const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n').trim();
        if (text) return text;
      }
    } catch {
      // try the next matching file
    }
  }
  return '';
}

// Optional dependencies are platform-specific and are present in node_modules
// only on matching runners. Use vendored notices for optional packages we ship
// on every platform, and skip per-platform binaries so this file is identical
// on Windows, macOS, and Linux CI checkouts.
const STATIC_LICENSES = new Map([
  ['node-pty', path.join(root, 'docs', 'third-party', 'node-pty-LICENSE')],
]);

const seen = new Set();
const packages = [];
for (const [key, meta] of Object.entries(lock.packages || {})) {
  if (!key.startsWith('node_modules/') || meta.dev || meta.link || !meta.version) continue;
  const name = packageNameFromKey(key);
  const id = `${name}@${meta.version}`;
  if (seen.has(id)) continue;
  seen.add(id);
  const optional = Boolean(meta.optional);
  const staticLicense = STATIC_LICENSES.get(name);
  let text = '';
  if (staticLicense) {
    try {
      text = fs.readFileSync(staticLicense, 'utf8').replace(/\r\n/g, '\n').trim();
    } catch {
      text = '';
    }
  } else if (!optional) {
    text = findLicenseText(path.join(root, key));
  }
  packages.push({
    name,
    version: meta.version,
    license: normalizeLicense(meta.license),
    optional,
    text,
  });
}
// Code-point ordering is locale-independent: localeCompare can order scoped
// packages differently on Windows vs the Linux CI runner.
const byCodePoint = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
packages.sort((a, b) => byCodePoint(a.name, b.name) || byCodePoint(a.version, b.version));

let bunLicense = '';
try {
  bunLicense = fs
    .readFileSync(path.join(root, 'docs', 'third-party', 'BUN-LICENSE.md'), 'utf8')
    .replace(/\r\n/g, '\n')
    .trim();
} catch {
  console.error('Missing docs/third-party/BUN-LICENSE.md — cannot generate notices.');
  process.exit(1);
}

const lines = [];
lines.push('# Third-Party Notices');
lines.push('');
lines.push(
  'Mugil IDE is released under the [MIT License](LICENSE). This file lists the open-source libraries and runtimes distributed with, or bundled into, Mugil IDE and its standalone binaries. Each project remains under its own license; the license text is reproduced below when shipped in the installed package.',
);
lines.push('');
lines.push('## Build and runtime tools');
lines.push('');
lines.push('| Tool | Use | License | Upstream |');
lines.push('| --- | --- | --- | --- |');
lines.push(
  '| **Bun** | Compiles and embeds the standalone Windows, Linux, and macOS executables | MIT (Bun); LGPL-2 JavaScriptCore/WebKit and additional notices in Bun’s license | https://github.com/oven-sh/bun |',
);
lines.push(
  '| **TypeScript** | Build-time type checking and compilation | Apache-2.0 | https://github.com/microsoft/TypeScript |',
);
lines.push('| **Jest** | Test runner | MIT | https://github.com/jestjs/jest |');
lines.push('| **ESLint** | Linter | MIT | https://github.com/eslint/eslint |');
lines.push('| **Prettier** | Formatter | MIT | https://github.com/prettier/prettier |');
lines.push('');
lines.push('## Bundled JavaScript dependencies');
lines.push('');
lines.push('| Package | Version | License |');
lines.push('| --- | --- | --- |');
for (const pkg of packages) {
  lines.push(`| \`${pkg.name}\` | ${pkg.version} | ${pkg.license} |`);
}
lines.push('');
lines.push(
  'The table covers production dependencies from `package-lock.json` and their transitive dependencies. Development-only packages are not included in published binaries.',
);
lines.push('');
lines.push('## Bun runtime license');
lines.push('');
lines.push('The standalone executables are produced with `bun build --compile`. Bun’s license notice follows:');
lines.push('');
lines.push('```text');
lines.push(bunLicense);
lines.push('```');
lines.push('');
lines.push('## Package license texts');
lines.push('');
for (const pkg of packages) {
  if (!pkg.text) continue;
  lines.push(`### ${pkg.name} ${pkg.version}`);
  lines.push('');
  lines.push(`License: ${pkg.license} · npm: https://www.npmjs.com/package/${pkg.name}/v/${pkg.version}`);
  lines.push('');
  lines.push('```text');
  lines.push(pkg.text);
  lines.push('```');
  lines.push('');
}

const output = lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n';
if (process.argv.includes('--check')) {
  const existing = fs.existsSync(outFile) ? fs.readFileSync(outFile, 'utf8') : '';
  if (existing !== output) {
    const e = existing.split('\n');
    const g = output.split('\n');
    let i = 0;
    while (i < e.length && i < g.length && e[i] === g[i]) i += 1;
    console.error('THIRD-PARTY-NOTICES.md is stale. Run: npm run notices');
    console.error(`First difference at line ${i + 1} of ${e.length}/${g.length}:`);
    console.error(`  existing:  ${JSON.stringify(e[i] ?? '<EOF>')}`);
    console.error(`  generated: ${JSON.stringify(g[i] ?? '<EOF>')}`);
    process.exit(1);
  }
  console.log(`✓ THIRD-PARTY-NOTICES.md is current (${packages.length} packages + Bun runtime)`);
} else {
  fs.writeFileSync(outFile, output, 'utf8');
  console.log(`✓ wrote THIRD-PARTY-NOTICES.md (${packages.length} packages + Bun runtime)`);
}
