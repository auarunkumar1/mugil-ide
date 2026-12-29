/**
 * Per-session read ledger (token-efficiency T3).
 *
 * The workspace tool cache already avoids recomputing a file read on the
 * server, but every repeat read still re-sends the whole text to the model.
 * The ledger remembers what was delivered to the model (content hash + line
 * ranges, still-live vs evicted by compaction) so a repeat read of unchanged
 * content becomes a ~30-token stub, a multi-range read sends only the missing
 * ranges, and a changed file sends only a bounded summary of what changed.
 *
 * Safety rules:
 *  - entries are keyed by content hash, never by mtime;
 *  - `force` always bypasses the ledger;
 *  - compaction marks delivered ranges evicted so the model can re-fetch;
 *  - a changed file resets the delivered ranges (line numbers may have moved).
 */
import { createHash } from 'node:crypto';

export function hashFileContent(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

export interface DeliveredRange {
  /** 1-indexed inclusive line range. */
  start: number;
  end: number;
  /** Tokens sent for this range (including line-number prefixes). */
  tokens: number;
  turnId: number;
  /** True once compaction evicted the content from the active context window. */
  evicted?: boolean;
}

export interface LedgerEntry {
  sha256: string;
  totalLines: number;
  ranges: DeliveredRange[];
  lastTurn: number;
  /** Full content snapshot used to compute changed-region summaries. */
  content: string;
}

export interface ReadLedgerStats {
  fullReads: number;
  partialReads: number;
  stubs: number;
  changedReads: number;
  tokensAvoided: number;
}

export interface ReadPlan {
  action: 'full' | 'partial' | 'stub' | 'changed';
  sha: string;
  totalLines: number;
  /** Ranges that still need rendering (full: the whole request; partial: the gap). */
  missingRanges: Array<{ start: number; end: number }>;
  /** Stub text / partial header / changed-region summary. */
  message?: string;
  /** Estimated tokens not re-sent by this decision. */
  skippedTokens: number;
}

export interface RecordedRange {
  start: number;
  end: number;
  tokens: number;
}

const MAX_CONTENT_CHARS = 2_000_000;

export class ReadLedger {
  private entries = new Map<string, LedgerEntry>();
  private turnId = 0;
  private root: string;
  private counters: ReadLedgerStats = {
    fullReads: 0,
    partialReads: 0,
    stubs: 0,
    changedReads: 0,
    tokensAvoided: 0,
  };

  constructor(root = '') {
    this.root = root;
  }

  /** Advances and returns the turn id. Call once per user turn. */
  beginTurn(): number {
    this.turnId += 1;
    return this.turnId;
  }

  get currentTurn(): number {
    return this.turnId;
  }

  get workspaceRoot(): string {
    return this.root;
  }

  /** Switching workspace clears the ledger (deliveries belonged to another root). */
  setRoot(root: string): void {
    if (root !== this.root) {
      this.root = root;
      this.entries.clear();
    }
  }

  stats(): ReadLedgerStats {
    return { ...this.counters };
  }

  resetStats(): void {
    this.counters = { fullReads: 0, partialReads: 0, stubs: 0, changedReads: 0, tokensAvoided: 0 };
  }

  /** True when this path has a recorded entry (diagnostics/tests). */
  has(relPath: string): boolean {
    return this.entries.has(relPath);
  }

  entry(relPath: string): LedgerEntry | undefined {
    return this.entries.get(relPath);
  }

  /** Drops a file after an agent edit/write (next read is served fresh). */
  invalidate(relPath: string): void {
    this.entries.delete(relPath);
  }

  /** Drops every entry (multi-file patch or a full workspace context reset). */
  invalidateAll(): void {
    this.entries.clear();
  }

  /**
   * Marks every delivered range evicted (call after context compaction): the
   * content is no longer in the model's window, so the next read must serve it.
   */
  markAllEvicted(): void {
    for (const entry of this.entries.values()) {
      for (const range of entry.ranges) range.evicted = true;
    }
  }

  /**
   * Decides how to serve `[start, end]` of `relPath` with the given content.
   * Pure decision: the caller renders `missingRanges` and then calls `record`.
   */
  plan(
    relPath: string,
    content: string,
    start: number,
    end: number,
    options: { force?: boolean } = {},
  ): ReadPlan {
    const sha = hashFileContent(content);
    const totalLines = content.split(/\r?\n/).length;
    const s = Math.max(1, Math.min(start, totalLines));
    const e = Math.max(s, Math.min(end, totalLines));
    const full: ReadPlan = {
      action: 'full',
      sha,
      totalLines,
      missingRanges: [{ start: s, end: e }],
      skippedTokens: 0,
    };
    if (options.force) return full;

    const existing = this.entries.get(relPath);
    if (!existing) {
      this.counters.fullReads += 1;
      return full;
    }

    if (existing.sha256 !== sha) {
      // Changed since the delivered snapshot: show what changed, then reset the
      // delivered ranges because line numbers may have shifted.
      this.counters.changedReads += 1;
      const message =
        existing.content && content.length <= MAX_CONTENT_CHARS
          ? summarizeChangedRegions(relPath, existing.sha256, sha, existing.content, content)
          : `[${relPath} changed since last read · sha256 ${existing.sha256.slice(0, 8)} → ${sha.slice(0, 8)} · re-read with read_file to see the new content]`;
      existing.sha256 = sha;
      existing.totalLines = totalLines;
      existing.content = content.slice(0, MAX_CONTENT_CHARS);
      existing.ranges = [];
      existing.lastTurn = this.turnId;
      return { action: 'changed', sha, totalLines, missingRanges: [], message, skippedTokens: 0 };
    }

    const live = existing.ranges.filter((r) => !r.evicted);
    const covered = mergeRanges(live);
    const missing = complementOfCovered(s, e, covered);
    if (missing.length === 0) {
      const skipped = estimateSkippedTokens(live, s, e);
      const firstTurn = Math.min(...live.filter((r) => r.end >= s && r.start <= e).map((r) => r.turnId));
      this.counters.stubs += 1;
      this.counters.tokensAvoided += skipped;
      return {
        action: 'stub',
        sha,
        totalLines,
        missingRanges: [],
        skippedTokens: skipped,
        message:
          `[read_file ${relPath} lines ${s}–${e} unchanged since turn ${firstTurn} · ` +
          `sha256 ${sha.slice(0, 8)} · ${skipped} tokens already supplied — not re-sent; ` +
          `pass force:true to read it again]`,
      };
    }

    const missingLineCount = missing.reduce((sum, r) => sum + (r.end - r.start + 1), 0);
    if (missingLineCount >= e - s + 1) {
      this.counters.fullReads += 1;
      return { ...full, missingRanges: missing };
    }

    const skipped = Math.max(0, estimateSkippedTokens(live, s, e) - 0);
    const coveredText = covered
      .map((r) => `${Math.max(s, r.start)}–${Math.min(e, r.end)}`)
      .join(', ');
    const neededText = missing.map((r) => `${r.start}–${r.end}`).join(', ');
    this.counters.partialReads += 1;
    this.counters.tokensAvoided += skipped;
    return {
      action: 'partial',
      sha,
      totalLines,
      missingRanges: missing,
      skippedTokens: skipped,
      message:
        `[read_file ${relPath} · lines ${coveredText} already supplied (unchanged, sha256 ${sha.slice(0, 8)}) — ` +
        `showing only the missing lines ${neededText}; ~${skipped} tokens skipped]`,
    };
  }

  /**
   * Stores what the model was actually sent for `[start, end]` (1-indexed) at
   * the current content version.
   */
  record(
    relPath: string,
    content: string,
    start: number,
    end: number,
    tokens: number,
    ranges?: RecordedRange[],
  ): void {
    const sha = hashFileContent(content);
    const totalLines = content.split(/\r?\n/).length;
    const s = Math.max(1, Math.min(start, totalLines));
    const e = Math.max(s, Math.min(end, totalLines));
    let entry = this.entries.get(relPath);
    if (!entry || entry.sha256 !== sha) {
      entry = {
        sha256: sha,
        totalLines,
        ranges: [],
        lastTurn: this.turnId,
        content: content.length <= MAX_CONTENT_CHARS ? content : '',
      };
      this.entries.set(relPath, entry);
    }
    entry.totalLines = totalLines;
    entry.lastTurn = this.turnId;
    const toAdd: RecordedRange[] =
      ranges && ranges.length > 0 ? ranges : [{ start: s, end: e, tokens }];
    for (const r of toAdd) {
      recordRange(entry, r.start, r.end, r.tokens, this.turnId);
    }
  }
}

function recordRange(
  entry: LedgerEntry,
  start: number,
  end: number,
  tokens: number,
  turnId: number,
): void {
  // Merge with overlapping/adjacent live ranges of the same file version; the
  // ledger keeps this bounded so long sessions do not accumulate hundreds of
  // tiny ranges.
  const overlapping = entry.ranges.find(
    (r) => !r.evicted && r.start <= end + 1 && r.end >= start - 1,
  );
  if (overlapping) {
    const newStart = Math.min(overlapping.start, start);
    const newEnd = Math.max(overlapping.end, end);
    const overlapLines = Math.max(
      0,
      Math.min(overlapping.end, end) - Math.max(overlapping.start, start) + 1,
    );
    const addedLines = end - start + 1 - overlapLines;
    overlapping.start = newStart;
    overlapping.end = newEnd;
    overlapping.tokens = overlapping.tokens + Math.max(0, Math.round((tokens * addedLines) / Math.max(1, end - start + 1)));
    overlapping.turnId = turnId;
    return;
  }
  entry.ranges.push({ start, end, tokens, turnId });
  if (entry.ranges.length > 64) entry.ranges = mergeRanges(entry.ranges);
}

function mergeRanges(ranges: DeliveredRange[]): DeliveredRange[] {
  const sorted = ranges
    .map((r) => ({ ...r }))
    .sort((a, b) => a.start - b.start || a.end - b.end);
  const out: DeliveredRange[] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && r.start <= last.end + 1 && Boolean(last.evicted) === Boolean(r.evicted)) {
      last.end = Math.max(last.end, r.end);
      last.tokens += r.tokens;
      last.turnId = Math.min(last.turnId, r.turnId);
    } else {
      out.push(r);
    }
  }
  return out;
}

function complementOfCovered(
  s: number,
  e: number,
  covered: DeliveredRange[],
): Array<{ start: number; end: number }> {
  const missing: Array<{ start: number; end: number }> = [];
  let cursor = s;
  for (const r of covered) {
    if (r.end < s || r.start > e) continue;
    const cs = Math.max(s, r.start);
    const ce = Math.min(e, r.end);
    if (cs > cursor) missing.push({ start: cursor, end: Math.min(e, cs - 1) });
    cursor = Math.max(cursor, ce + 1);
    if (cursor > e) break;
  }
  if (cursor <= e) missing.push({ start: cursor, end: e });
  return missing.filter((r) => r.end >= r.start);
}

function estimateSkippedTokens(ranges: DeliveredRange[], s: number, e: number): number {
  let total = 0;
  for (const r of ranges) {
    if (r.end < s || r.start > e) continue;
    const overlap = Math.min(e, r.end) - Math.max(s, r.start) + 1;
    const span = Math.max(1, r.end - r.start + 1);
    total += Math.round((r.tokens * overlap) / span);
  }
  return Math.max(0, total);
}

/**
 * Human/model-readable summary of what changed between two versions: common
 * prefix/suffix trimmed, the changed middle shown with +/- lines and capped at
 * MAX_CHANGED_LINES. Deliberately bounded — the model can request a range for
 * detail.
 */
export function summarizeChangedRegions(
  relPath: string,
  oldSha: string,
  newSha: string,
  oldText: string,
  newText: string,
  maxLines = 80,
): string {
  const oldLines = oldText.split(/\r?\n/);
  const newLines = newText.split(/\r?\n/);
  let prefix = 0;
  const minLen = Math.min(oldLines.length, newLines.length);
  while (prefix < minLen && oldLines[prefix] === newLines[prefix]) prefix += 1;
  let suffix = 0;
  while (
    suffix < minLen - prefix &&
    oldLines[oldLines.length - 1 - suffix] === newLines[newLines.length - 1 - suffix]
  ) {
    suffix += 1;
  }
  const oldStart = prefix + 1;
  const oldEnd = oldLines.length - suffix;
  const newStart = prefix + 1;
  const newEnd = newLines.length - suffix;
  const removed = oldLines.slice(prefix, oldLines.length - suffix);
  const added = newLines.slice(prefix, newLines.length - suffix);
  const lines: string[] = [
    `[${relPath} changed since last read · sha256 ${oldSha.slice(0, 8)} → ${newSha.slice(0, 8)} · showing changed lines only]`,
    `@@ old ${oldStart}–${Math.max(oldStart - 1, oldEnd)} → new ${newStart}–${Math.max(newStart - 1, newEnd)} @@`,
  ];
  let truncated = false;
  const addCapped = (marker: '-' | '+', arr: string[]) => {
    let shown = 0;
    for (const line of arr) {
      if (shown >= maxLines) {
        truncated = true;
        break;
      }
      lines.push(`${marker}${line.length > 300 ? `${line.slice(0, 300)}…` : line}`);
      shown += 1;
    }
  };
  addCapped('-', removed);
  addCapped('+', added);
  if (truncated) {
    lines.push(
      `[… diff capped at ${maxLines} lines per side; use read_file with startLine/endLine for the rest]`,
    );
  }
  if (removed.length === 0 && added.length === 0) {
    lines.push('(no textual difference)');
  }
  return lines.join('\n');
}
