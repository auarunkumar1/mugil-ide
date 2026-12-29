/**
 * Repo map (token-efficiency T3).
 *
 * A compact, deterministic outline of the workspace ranked by structural
 * importance (imports/fan-in, symbol count, call sites, recent change) and
 * rendered once into the cached prompt prefix. Gives the model an orientation
 * without reading files, and doubles as a stable cache block: unchanged repos
 * hash identically turn after turn.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import { buildCodeGraph } from '../codegraph/index.js';
import { hashPromptPart } from '../prompt-layout/index.js';
import type { OutlineIndex } from './outlineIndex.js';

export interface RepoMapOptions {
  /** Hard character budget (default 3600 chars ≈ 900 tokens). */
  maxChars?: number;
  /** Maximum files listed (default 40). */
  maxFiles?: number;
  /** Signatures shown per file (default 6). */
  maxSymbolsPerFile?: number;
  /** Optional persistent outline index (signatures are read through it). */
  index?: OutlineIndex;
}

export interface RepoMapResult {
  text: string;
  sha: string;
  files: number;
  listedFiles: number;
  symbols: number;
  truncated: boolean;
}

const DEFAULT_MAX_CHARS = 3600;
const DEFAULT_MAX_FILES = 40;
const DEFAULT_MAX_SYMBOLS = 6;
const RECENT_7D_BONUS = 3;
const RECENT_30D_BONUS = 1;
const SNIPPET_MAX_CHARS = 96;

const RESOLVE_SUFFIXES = [
  '',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.go',
  '.rs',
  '/index.ts',
  '/index.tsx',
  '/index.js',
  '/index.mjs',
  '/__init__.py',
];

function resolveImportTarget(fromFile: string, spec: string, files: Set<string>): string | undefined {
  if (spec.startsWith('.')) {
    const base = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), spec));
    for (const suffix of RESOLVE_SUFFIXES) {
      const candidate = `${base}${suffix}`;
      if (files.has(candidate)) return candidate;
      // TS ESM imports sometimes include .js while the source is .ts.
      if (candidate.endsWith('.js')) {
        const tsCandidate = candidate.replace(/\.js$/, '.ts');
        if (files.has(tsCandidate)) return tsCandidate;
      }
    }
    return undefined;
  }
  // Bare specifier: best-effort suffix match (monorepo aliases, Python module paths).
  const cleaned = spec.replace(/^@[^/]+\//, '');
  for (const f of files) {
    if (
      f === cleaned ||
      f.endsWith(`/${cleaned}.ts`) ||
      f.endsWith(`/${cleaned}.tsx`) ||
      f.endsWith(`/${cleaned}.js`) ||
      f.endsWith(`/${cleaned}.py`) ||
      f.endsWith(`/${cleaned.replace(/\./g, '/')}.py`)
    ) {
      return f;
    }
  }
  return undefined;
}

/**
 * Builds the compact repo map for `root`. Never throws: any parse/read
 * failure degrades to a smaller map or an empty one.
 */
export function buildRepoMap(root: string, options: RepoMapOptions = {}): RepoMapResult {
  const maxChars = Math.max(200, options.maxChars ?? DEFAULT_MAX_CHARS);
  const maxFiles = Math.max(1, options.maxFiles ?? DEFAULT_MAX_FILES);
  const maxSymbolsPerFile = Math.max(1, options.maxSymbolsPerFile ?? DEFAULT_MAX_SYMBOLS);
  try {
    const graph = buildCodeGraph(root, { maxFileBytes: 512 * 1024 });
    if (graph.files.length === 0) {
      return {
        text: '',
        sha: hashPromptPart(''),
        files: 0,
        listedFiles: 0,
        symbols: graph.symbols.length,
        truncated: false,
      };
    }

    const fileSet = new Set(graph.files.map((f) => f.path));
    const fanIn = new Map<string, number>();
    for (const edge of graph.edges.imports) {
      const target = resolveImportTarget(edge.from, edge.to, fileSet);
      if (target && target !== edge.from) {
        fanIn.set(target, (fanIn.get(target) ?? 0) + 1);
      }
    }
    const calls = new Map<string, number>();
    for (const call of graph.edges.calls) {
      calls.set(call.file, (calls.get(call.file) ?? 0) + 1);
    }

    const now = Date.now();
    const ranked = graph.files
      .map((file) => {
        let score =
          file.symbols.length + (fanIn.get(file.path) ?? 0) * 2 + (calls.get(file.path) ?? 0) * 0.25;
        try {
          const stat = fs.statSync(path.join(root, file.path));
          const ageDays = (now - stat.mtimeMs) / 86_400_000;
          if (ageDays <= 7) score += RECENT_7D_BONUS;
          else if (ageDays <= 30) score += RECENT_30D_BONUS;
        } catch {
          /* ignore stat failures */
        }
        return { file, score };
      })
      .sort((a, b) => b.score - a.score || a.file.path.localeCompare(b.file.path));

    const lines: string[] = [
      `Repo map — ${graph.files.length} files, ${graph.symbols.length} symbols (ranked by imports, symbols, recency)`,
    ];
    let listed = 0;
    let truncated = false;
    let usedChars = lines[0]!.length;

    for (const { file } of ranked) {
      if (listed >= maxFiles) {
        truncated = true;
        break;
      }
      const importers = fanIn.get(file.path) ?? 0;
      const fileLines: string[] = [
        `${file.path} — ${file.symbols.length} symbol${file.symbols.length === 1 ? '' : 's'}${
          importers > 0 ? `, ${importers} importer${importers === 1 ? '' : 's'}` : ''
        }`,
      ];

      // Signatures: prefer the outline index (stat-gated, avoids re-reading on
      // warm cache), falling back to the in-memory graph symbols.
      const outline = options.index?.outlineForFile(file.path, path.join(root, file.path));
      if (outline) {
        for (const symbol of outline.symbols.slice(0, maxSymbolsPerFile)) {
          const sig = symbol.signature.replace(/\s+/g, ' ').trim();
          if (sig) fileLines.push(`  ${sig.slice(0, SNIPPET_MAX_CHARS)}  :${symbol.line}`);
        }
      } else {
        for (const symbol of file.symbols.slice(0, maxSymbolsPerFile)) {
          const sig = (symbol.snippet?.split(/\r?\n/)[0] ?? symbol.signature)
            .replace(/\s+/g, ' ')
            .trim();
          if (sig) fileLines.push(`  ${sig.slice(0, SNIPPET_MAX_CHARS)}  :${symbol.line}`);
        }
      }
      if (file.symbols.length > maxSymbolsPerFile) {
        fileLines.push(`  … +${file.symbols.length - maxSymbolsPerFile} more`);
      }

      const blockChars = fileLines.reduce((sum, l) => sum + l.length + 1, 0);
      if (usedChars + blockChars > maxChars) {
        truncated = true;
        break;
      }
      lines.push(...fileLines);
      usedChars += blockChars;
      listed += 1;
    }

    if (listed < graph.files.length) {
      lines.push(`… ${graph.files.length - listed} more file(s); use codegraph or search_code for details`);
    }
    let text = lines.join('\n');
    if (text.length > maxChars) {
      text = `${text.slice(0, Math.max(0, maxChars - 1))}…`;
      truncated = true;
    }
    return {
      text,
      sha: hashPromptPart(text),
      files: graph.files.length,
      listedFiles: listed,
      symbols: graph.symbols.length,
      truncated,
    };
  } catch {
    return {
      text: '',
      sha: hashPromptPart(''),
      files: 0,
      listedFiles: 0,
      symbols: 0,
      truncated: false,
    };
  }
}
