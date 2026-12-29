/**
 * Anchored context checkpoints (compaction v2, T2).
 *
 * Instead of a lossy bag of truncated lines, compaction writes a structured
 * checkpoint whose sections are merged over time:
 *   Task & acceptance criteria / Constraints & preferences / Decisions &
 *   rationale / Files touched (manifest with hashes) / Verified evidence /
 *   Open questions & next steps.
 *
 * Merge semantics:
 *  - existing sections are append-only (new facts are added; old decisions are
 *    never silently rewritten, so a model-written summary cannot shrink them);
 *  - a fresh deterministic derivation always contributes the file manifest and
 *    receipts, even when an LLM summary is used;
 *  - evicted tool outputs are stored in the blob store and referenced by a
 *    `blob:<id>` handle (`read_blob` restores the exact text), so compaction is
 *    recoverable instead of lossy.
 */
import type { ChatMessage } from '../../types.js';
import { hashFileContent } from '../workspace-context/readLedger.js';
import { globalBlobStore } from '../tools/blobStore.js';

export const CHECKPOINT_MARKER = '[Context checkpoint v2';

export interface AnchorFile {
  path: string;
  hash: string;
  note: string;
}

export interface AnchorCheckpoint {
  task: string[];
  constraints: string[];
  decisions: string[];
  files: AnchorFile[];
  evidence: string[];
  nextSteps: string[];
}

const LIMITS = {
  task: 4,
  constraints: 8,
  decisions: 18,
  files: 24,
  evidence: 10,
  nextSteps: 8,
};
const MAX_ITEM_CHARS = 260;
const BLOB_THRESHOLD_CHARS = 600;

export interface BlobSink {
  put(content: string): string;
}

export function emptyCheckpoint(): AnchorCheckpoint {
  return { task: [], constraints: [], decisions: [], files: [], evidence: [], nextSteps: [] };
}

function cleanLine(text: string, max = MAX_ITEM_CHARS): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, max);
}

function pushUnique(list: string[], item: string, limit: number, keep: 'first' | 'last' = 'last'): void {
  const clean = cleanLine(item);
  if (!clean) return;
  if (list.includes(clean)) return;
  list.push(clean);
  if (list.length > limit) {
    if (keep === 'first') list.splice(limit);
    else list.splice(0, list.length - limit);
  }
}

function upsertFile(files: AnchorFile[], entry: AnchorFile): void {
  const idx = files.findIndex((f) => f.path === entry.path);
  if (idx >= 0) {
    files[idx] = { ...files[idx]!, ...entry };
    // Move to the end so LIMITS trimming keeps recent files.
    const [moved] = files.splice(idx, 1);
    files.push(moved!);
  } else {
    files.push(entry);
  }
  if (files.length > LIMITS.files) files.splice(0, files.length - LIMITS.files);
}

/** Renders a checkpoint as the markdown block carried in a checkpoint message. */
export function renderCheckpoint(
  cp: AnchorCheckpoint,
  meta: { compactedSteps: number; hadPrevious: boolean },
): string {
  const bullets = (items: string[]): string[] =>
    items.length > 0 ? items.map((item) => `- ${item}`) : ['- (none yet)'];
  const carried = meta.hadPrevious ? ' (merged with earlier checkpoint)' : '';
  return [
    `${CHECKPOINT_MARKER} — ${meta.compactedSteps} earlier step(s) compacted${carried}; earlier tool output is available via blob handles]`,
    '',
    '## Task & acceptance criteria',
    ...bullets(cp.task),
    '',
    '## Constraints & preferences',
    ...bullets(cp.constraints),
    '',
    '## Decisions & rationale',
    ...bullets(cp.decisions),
    '',
    '## Files touched (manifest)',
    ...(cp.files.length > 0
      ? cp.files.map((f) => `- ${f.path} · sha256:${f.hash} · ${f.note}`)
      : ['- (none yet)']),
    '',
    '## Verified evidence',
    ...bullets(cp.evidence),
    '',
    '## Open questions / next steps',
    ...bullets(cp.nextSteps),
  ].join('\n');
}

const SECTION_MAP: Record<string, keyof AnchorCheckpoint> = {
  'task & acceptance criteria': 'task',
  'constraints & preferences': 'constraints',
  'decisions & rationale': 'decisions',
  'files touched (manifest)': 'files',
  'verified evidence': 'evidence',
  'open questions / next steps': 'nextSteps',
};

/** Parses a rendered checkpoint back into its structured form (best effort). */
export function parseCheckpoint(text: string): AnchorCheckpoint | null {
  if (!text || !text.includes(CHECKPOINT_MARKER) && !text.includes('## Task & acceptance criteria')) {
    return null;
  }
  const cp = emptyCheckpoint();
  let current: keyof AnchorCheckpoint | null = null;
  let foundSection = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith('## ')) {
      const key = SECTION_MAP[line.slice(3).trim().toLowerCase()];
      current = key ?? null;
      if (key) foundSection = true;
      continue;
    }
    if (!current || !line.startsWith('- ')) continue;
    const item = line.slice(2).trim();
    if (!item || item === '(none yet)') continue;
    if (current === 'files') {
      const match = /^(.*?)\s*·\s*sha256:([0-9a-f]+)\s*·\s*(.*)$/.exec(item);
      if (match) {
        upsertFile(cp.files, { path: match[1]!.trim(), hash: match[2]!, note: match[3]!.trim() });
      } else {
        const parts = item.split('·').map((p) => p.trim());
        if (parts[0]) upsertFile(cp.files, { path: parts[0], hash: parts[1] ?? '', note: parts[2] ?? '' });
      }
    } else {
      const list = cp[current] as string[];
      if (!list.includes(item)) list.push(item);
    }
  }
  return foundSection ? cp : null;
}

/** Appends `addition` onto `base`; files merge by path with addition winning. */
export function mergeCheckpoints(base: AnchorCheckpoint, addition: AnchorCheckpoint): AnchorCheckpoint {
  const out = emptyCheckpoint();
  out.task = [...base.task];
  for (const item of addition.task) pushUnique(out.task, item, LIMITS.task, 'first');
  out.constraints = [...base.constraints];
  for (const item of addition.constraints) pushUnique(out.constraints, item, LIMITS.constraints, 'first');
  out.decisions = [...base.decisions];
  for (const item of addition.decisions) pushUnique(out.decisions, item, LIMITS.decisions, 'last');
  out.files = base.files.map((f) => ({ ...f }));
  for (const file of addition.files) upsertFile(out.files, { ...file });
  out.evidence = [...base.evidence];
  for (const item of addition.evidence) pushUnique(out.evidence, item, LIMITS.evidence, 'last');
  out.nextSteps = addition.nextSteps.length > 0 ? [...addition.nextSteps] : [...base.nextSteps];
  out.nextSteps = out.nextSteps.slice(0, LIMITS.nextSteps);
  return out;
}

/** Fills sections a summary left empty with deterministic facts. */
export function fillEmptySections(parsed: AnchorCheckpoint, deterministic: AnchorCheckpoint): AnchorCheckpoint {
  return {
    task: parsed.task.length > 0 ? parsed.task : deterministic.task,
    constraints: parsed.constraints.length > 0 ? parsed.constraints : deterministic.constraints,
    decisions: parsed.decisions.length > 0 ? parsed.decisions : deterministic.decisions,
    files: parsed.files.length > 0 ? parsed.files : deterministic.files,
    evidence: parsed.evidence.length > 0 ? parsed.evidence : deterministic.evidence,
    nextSteps: parsed.nextSteps.length > 0 ? parsed.nextSteps : deterministic.nextSteps,
  };
}

function parseArgs(argumentsJson: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(argumentsJson);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function firstMeaningfulLine(text: string): string {
  for (const line of text.split(/\r?\n/)) {
    const clean = line.replace(/\s+/g, ' ').trim();
    if (clean && !clean.startsWith('```')) return clean.slice(0, 120);
  }
  return text.trim().slice(0, 120);
}

function filePathsForCall(name: string, args: Record<string, unknown>): string[] {
  if (name === 'write_file' || name === 'edit_file') {
    return typeof args.path === 'string' ? [args.path] : [];
  }
  if (name === 'apply_patch' && typeof args.patch === 'string') {
    const paths: string[] = [];
    for (const m of args.patch.matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)) {
      const p = m[1]?.trim();
      if (p && !paths.includes(p)) paths.push(p);
    }
    return paths;
  }
  return [];
}

export interface DeriveCheckpointOptions {
  firstUser?: string;
  blobStore?: BlobSink;
  /** Maximum characters kept per tool result inside the checkpoint prose. */
  maxToolResultChars?: number;
}

/**
 * Builds / extends a checkpoint from evicted steps deterministically (no LLM):
 * the always-available fallback and the provenance floor for LLM summaries.
 * Mutating tool calls update the file manifest; large tool outputs are stored
 * in the blob store and referenced by handle; assistant text becomes decisions.
 */
export function deriveCheckpointFromSteps(
  previousCheckpointText: string | null,
  evictedMessages: ChatMessage[],
  options: DeriveCheckpointOptions = {},
): AnchorCheckpoint {
  const base = previousCheckpointText ? parseCheckpoint(previousCheckpointText) : null;
  const cp = base ? { ...base, task: [...base.task], constraints: [...base.constraints], decisions: [...base.decisions], files: base.files.map((f) => ({ ...f })), evidence: [...base.evidence], nextSteps: [...base.nextSteps] } : emptyCheckpoint();
  const blobs = options.blobStore ?? globalBlobStore;

  if (cp.task.length === 0 && options.firstUser) {
    pushUnique(cp.task, cleanLine(options.firstUser, 320), LIMITS.task, 'first');
  }

  // Map tool call ids → name/args so tool results can be paired even when the
  // caller passes a flat message list.
  const callsById = new Map<string, { name: string; args: Record<string, unknown> }>();
  for (const msg of evictedMessages) {
    if (msg.role === 'assistant' && msg.toolCalls) {
      for (const call of msg.toolCalls) {
        const args = parseArgs(call.arguments);
        callsById.set(call.id, { name: call.name, args });
        for (const path of filePathsForCall(call.name, args)) {
          const material =
            typeof args.content === 'string'
              ? args.content
              : typeof args.replacement === 'string'
                ? args.replacement
                : typeof args.patch === 'string'
                  ? args.patch
                  : call.arguments;
          const note =
            call.name === 'write_file'
              ? `written${args.append ? ' (append)' : ''}`
              : call.name === 'edit_file'
                ? 'edited'
                : 'patched';
          upsertFile(cp.files, { path, hash: hashFileContent(material).slice(0, 8), note });
        }
      }
    }
  }

  for (const msg of evictedMessages) {
    if (msg.role === 'user' && msg.content.trim()) {
      if (!msg.content.includes(CHECKPOINT_MARKER)) {
        pushUnique(cp.task, cleanLine(msg.content, 260), LIMITS.task, 'first');
      }
    } else if (msg.role === 'assistant') {
      if (msg.content.trim()) {
        pushUnique(cp.decisions, `Assistant: ${cleanLine(msg.content, 180)}`, LIMITS.decisions, 'last');
      }
    } else if (msg.role === 'tool') {
      const linked = msg.toolCallId ? callsById.get(msg.toolCallId) : undefined;
      const toolName = linked?.name ?? 'tool';
      const args = linked?.args ?? {};
      let handle = '';
      if (msg.content.length > BLOB_THRESHOLD_CHARS) {
        try {
          handle = ` · full output: blob:${blobs.put(msg.content)} (read_blob restores it)`;
        } catch {
          handle = '';
        }
      }
      if (toolName === 'run_command') {
        const cmd = cleanLine(typeof args.command === 'string' ? args.command : 'command', 110);
        pushUnique(cp.evidence, `$ ${cmd} → ${firstMeaningfulLine(msg.content)}${handle}`, LIMITS.evidence, 'last');
      } else if (filePathsForCall(toolName, args).length === 0) {
        const target =
          typeof args.path === 'string'
            ? args.path
            : typeof args.query === 'string'
              ? args.query
              : typeof args.symbol === 'string'
                ? args.symbol
                : '';
        pushUnique(
          cp.decisions,
          `${toolName}${target ? `(${cleanLine(target, 60)})` : ''} → ${firstMeaningfulLine(msg.content)}${handle}`,
          LIMITS.decisions,
          'last',
        );
      }
    }
  }
  return cp;
}
