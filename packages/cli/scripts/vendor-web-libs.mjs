#!/usr/bin/env node
/**
 * Vendors the Modern View browser libraries (marked + KaTeX) into
 * dist/vendor/web so the packaged `mugil-ide` app renders markdown and maths
 * fully offline — no CDN dependency at page-load time.
 *
 * Runs after vendor-xterm.mjs in the cli package's build script. That script
 * regenerates src/server/embeddedVendor.ts with the xterm asset map; this one
 * MERGES the web assets into the same generated file (read → parse → merge →
 * write) so a bun-compiled standalone binary — where disk reads are not
 * available — carries every asset.
 *
 * Fonts are binary, so they are embedded as base64 (the /vendor/web route
 * decodes `.woff2` entries before sending) and only woff2 is embedded: every
 * modern browser supports it and the other formats are unnecessary weight.
 *
 * Also stages src/server/modernView.js into dist/server (jest-style plain-JS
 * layout, like diffWorker.js) and dist/vendor/web (the served copy).
 */
import { createRequire } from 'node:module';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const pkgRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(pkgRoot, 'dist', 'vendor', 'web');
const fontOutDir = join(outDir, 'fonts');

mkdirSync(fontOutDir, { recursive: true });

/**
 * [npm package (for resolution), file inside it, output filename].
 * The LICENSE files ship alongside the vendored assets — MIT requires the
 * copyright + permission notice to accompany copies of the software, and
 * these copies are distributed in the npm tarball (files: ["dist"]).
 */
const TEXT_ASSETS = [
  ['marked/package.json', 'lib/marked.umd.js', 'marked.min.js'],
  ['marked/package.json', 'LICENSE', 'marked.LICENSE'],
  ['katex/package.json', 'dist/katex.min.js', 'katex.min.js'],
  ['katex/package.json', 'dist/katex.min.css', 'katex.min.css'],
  ['katex/package.json', 'LICENSE', 'katex.LICENSE'],
];

const embeddedWeb = {};
for (const [pkgJson, rel, out] of TEXT_ASSETS) {
  const src = join(dirname(require.resolve(pkgJson)), rel);
  copyFileSync(src, join(outDir, out));
  embeddedWeb[out] = readFileSync(src, 'utf8');
  console.log(`  vendored ${out} <- ${src}`);
}

// KaTeX woff2 fonts — the CSS references them relatively, so they must sit at
// dist/vendor/web/fonts/ (served at /vendor/web/fonts/).
const katexDist = dirname(require.resolve('katex/package.json'));
const fontsSrcDir = join(katexDist, 'dist', 'fonts');
let fontCount = 0;
for (const file of readdirSync(fontsSrcDir)) {
  if (!file.endsWith('.woff2')) continue;
  const src = join(fontsSrcDir, file);
  copyFileSync(src, join(fontOutDir, file));
  // Base64 so the embedded TS map stays valid UTF-8; the route decodes it.
  embeddedWeb[`fonts/${file}`] = readFileSync(src).toString('base64');
  fontCount += 1;
}
console.log(`  vendored ${fontCount} woff2 fonts`);

// Modern View renderer (plain JS, outside the tsc build — see diffWorker.js).
const rendererSrc = join(pkgRoot, 'src', 'server', 'modernView.js');
copyFileSync(rendererSrc, join(outDir, 'modernView.js'));
mkdirSync(join(pkgRoot, 'dist', 'server'), { recursive: true });
copyFileSync(rendererSrc, join(pkgRoot, 'dist', 'server', 'modernView.js'));
// Normalise line endings so the generated embedded map is identical on
// Windows (CRLF working tree) and Linux (LF checkout).
embeddedWeb['modernView.js'] = readFileSync(rendererSrc, 'utf8').replace(/\r\n/g, '\n');
console.log(`  vendored modernView.js <- ${rendererSrc}`);

// Merge into the generated embeddedVendor.ts (written by vendor-xterm.mjs).
const embeddedTsPath = join(pkgRoot, 'src', 'server', 'embeddedVendor.ts');
const existing = readFileSync(embeddedTsPath, 'utf8');
const start = existing.indexOf('= {') + 2;
const end = existing.lastIndexOf('};') + 1;
const embedded = { ...JSON.parse(existing.slice(start, end)), ...embeddedWeb };
const mergedTs = `export const EMBEDDED_VENDOR_ASSETS: Record<string, string> = ${JSON.stringify(embedded, null, 2)};\n`;
writeFileSync(embeddedTsPath, mergedTs, 'utf8');
console.log(
  `  merged ${Object.keys(embeddedWeb).length} web assets into src/server/embeddedVendor.ts`,
);
