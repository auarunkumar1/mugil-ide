/**
 * Session-pinned repo map.
 *
 * The repo map lives in the cached system prefix, so rebuilding it on every
 * turn from the live filesystem would (a) stat every source file each turn and
 * (b) change the prefix hash after any edit, invalidating the provider cache
 * for everything after it. Instead the map is built once per session/workspace
 * and pinned. When the code graph changes (an agent write/edit/delete bumps the
 * code-graph revision), the map is rebuilt for a compact update note that
 * travels in the volatile runtime context; the cached layer stays byte-identical
 * until the next session boundary or an explicit `/reindex`.
 */
import * as path from 'node:path';
import { getCodeGraphRevision } from '../codegraph/index.js';
import { getOutlineIndex } from './outlineIndex.js';
import { buildRepoMap, type RepoMapResult } from './repoMap.js';

export interface RepoMapSessionOptions {
  /** Injectable builder (tests). Defaults to buildRepoMap with the shared outline index. */
  build?: (root: string) => RepoMapResult;
  /** Injectable revision source (tests). Defaults to getCodeGraphRevision. */
  getRevision?: () => number;
  /** Character cap for the refresh note (default 1200). */
  noteMaxChars?: number;
}

export interface RepoMapSessionState {
  root: string;
  sha: string;
  text: string;
}

const DEFAULT_NOTE_MAX_CHARS = 1200;
const MAX_PATHS_PER_KIND = 8;

export class RepoMapSession {
  private readonly buildMap: (root: string) => RepoMapResult;
  private readonly getRevision: () => number;
  private readonly noteMaxChars: number;
  private pinned: { root: string; text: string; sha: string } | null = null;
  private latest: RepoMapResult | null = null;
  private lastRevision = -1;
  private refreshNote = '';

  constructor(options: RepoMapSessionOptions = {}) {
    this.buildMap =
      options.build ??
      ((root) => buildRepoMap(root, { index: getOutlineIndex() ?? undefined }));
    this.getRevision = options.getRevision ?? getCodeGraphRevision;
    this.noteMaxChars = Math.max(200, options.noteMaxChars ?? DEFAULT_NOTE_MAX_CHARS);
  }

  /** The pinned map text for `root` (built once per workspace/session). */
  getLayerText(root: string): string {
    const resolved = path.resolve(root);
    if (this.pinned && this.pinned.root === resolved) return this.pinned.text;
    const result = this.buildMap(resolved);
    this.pinned = { root: resolved, text: result.text, sha: result.sha };
    this.latest = result;
    this.lastRevision = this.getRevision();
    this.refreshNote = '';
    return this.pinned.text;
  }

  /**
   * Returns a compact update note when the workspace changed since the pinned
   * map was built (or the last refresh), keeping the pinned layer untouched.
   * Does not run a filesystem scan unless the code-graph revision moved.
   */
  refreshIfStale(root: string): string {
    const resolved = path.resolve(root);
    if (!this.pinned || this.pinned.root !== resolved) {
      this.getLayerText(resolved);
      return '';
    }
    const revision = this.getRevision();
    if (revision === this.lastRevision) return this.refreshNote;

    const result = this.buildMap(resolved);
    this.lastRevision = revision;
    this.latest = result;
    if (result.text === this.pinned.text) {
      this.refreshNote = '';
      return '';
    }
    this.refreshNote = renderUpdateNote(this.pinned.text, this.pinned.sha, result, this.noteMaxChars);
    return this.refreshNote;
  }

  /** Snapshot of the pinned map (diagnostics/tests). */
  get pinnedState(): RepoMapSessionState | null {
    return this.pinned ? { ...this.pinned } : null;
  }

  /** Latest refreshed map result, if a refresh has been built. */
  get latestResult(): RepoMapResult | null {
    return this.latest;
  }

  /** Clears the pinned map so the next turn rebuilds the layer (reset/reindex/workspace switch). */
  reset(): void {
    this.pinned = null;
    this.latest = null;
    this.lastRevision = -1;
    this.refreshNote = '';
  }

  /** Rebuilds and repins immediately (explicit `/reindex`). */
  reindex(root: string): string {
    this.reset();
    return this.getLayerText(root);
  }
}

function mapFileEntries(text: string): Map<string, string> {
  const entries = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    if (!line || line.startsWith(' ') || line.startsWith('Repo map ')) continue;
    if (line.startsWith('…') || line.startsWith('...')) continue;
    const sep = line.indexOf(' — ');
    if (sep <= 0) continue;
    entries.set(line.slice(0, sep), line);
  }
  return entries;
}

function formatPaths(paths: string[]): string {
  const shown = paths.slice(0, MAX_PATHS_PER_KIND);
  const extra = paths.length - shown.length;
  return `${shown.join(', ')}${extra > 0 ? ` (+${extra} more)` : ''}`;
}

function renderUpdateNote(
  pinnedText: string,
  pinnedSha: string,
  latest: RepoMapResult,
  maxChars: number,
): string {
  if (!latest.text.trim()) {
    return 'Repo map refreshed: the workspace now has no indexed source files; the session-pinned map in the system prompt is stale.';
  }
  const before = mapFileEntries(pinnedText);
  const after = mapFileEntries(latest.text);
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  for (const [file, line] of after) {
    if (!before.has(file)) added.push(file);
    else if (before.get(file) !== line) changed.push(file);
  }
  for (const file of before.keys()) {
    if (!after.has(file)) removed.push(file);
  }
  const parts = [
    `Repo map refreshed (workspace changed since the session-pinned map in the system prompt; pinned sha256 ${pinnedSha.slice(0, 8)}, current ${latest.sha.slice(0, 8)}; ${latest.files} files, ${latest.symbols} symbols).`,
  ];
  if (added.length > 0) parts.push(`Added: ${formatPaths(added.sort())}.`);
  if (changed.length > 0) parts.push(`Changed: ${formatPaths(changed.sort())}.`);
  if (removed.length > 0) parts.push(`Removed: ${formatPaths(removed.sort())}.`);
  if (added.length + changed.length + removed.length === 0) {
    parts.push('File list unchanged; rankings or signatures may have shifted.');
  }
  parts.push(
    'Use codegraph/search_code for current details, or /reindex to repin the system repo map.',
  );
  let note = parts.join(' ');
  if (note.length > maxChars) note = `${note.slice(0, Math.max(0, maxChars - 1))}…`;
  return note;
}
