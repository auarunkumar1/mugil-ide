#!/usr/bin/env node
/**
 * Token-efficiency benchmark (v0.11.0 T0/T5).
 *
 * Deterministic, offline, no provider calls: runs the shipped token-efficiency
 * modules against synthetic fixtures and prints a table of measured savings.
 * Run after `npm run build`:   node scripts/bench/token-efficiency.mjs
 *
 * Fixtures are intentionally small and deterministic so the numbers act as a
 * regression baseline in CI and PR descriptions (see specs/token-efficiency.md).
 */
import {
  ReadLedger,
  buildPromptLayout,
  compactToolLoopMessagesV2,
  getTokenCacheStats,
  resetTokenCache,
} from '../../packages/core/dist/index.js';
import { countTokens } from '../../packages/core/dist/token/tokenizer.js';

const rows = [];
function row(metric, baseline, optimised, extra = '') {
  rows.push({ metric, baseline, optimised, extra });
}
function pctSaved(before, after) {
  if (before <= 0) return 0;
  return Math.max(0, Math.round(((before - after) / before) * 100));
}

// ---------------------------------------------------------------------------
// 1. Token-count memoisation
// ---------------------------------------------------------------------------
resetTokenCache();
const corpus = Array.from({ length: 120 }, (_, i) => `message ${i}: ${'token '.repeat(8 + (i % 7))}payload_${i}`);
for (const text of corpus) countTokens(text); // cold: misses
for (const text of corpus) countTokens(text); // warm: hits
const tokenStats = getTokenCacheStats();
row(
  'Token-count memo (120 repeated texts)',
  `${tokenStats.calls} calls, ${tokenStats.misses} misses`,
  `${tokenStats.hits} hits (${tokenStats.hitRatePct}% hit rate)`,
  `${tokenStats.size} entries cached`,
);

// ---------------------------------------------------------------------------
// 2. Read ledger: repeated reads of an unchanged file
// ---------------------------------------------------------------------------
const fileText = Array.from({ length: 40 }, (_, i) => `line ${i + 1}: const value_${i} = ${i * 7}; // detail`).join('\n');
const rawReadTokens = countTokens(
  fileText.split('\n').map((line, i) => `${i + 1}: ${line}`).join('\n'),
);
const ledger = new ReadLedger('/bench');
ledger.beginTurn();
let ledgerSentTokens = 0;
ledger.plan('src/sample.ts', fileText, 1, 40);
ledger.record('src/sample.ts', fileText, 1, 40, rawReadTokens);
ledgerSentTokens += rawReadTokens;
for (let i = 0; i < 5; i += 1) {
  const plan = ledger.plan('src/sample.ts', fileText, 1, 40);
  if (plan.action === 'stub') ledgerSentTokens += countTokens(plan.message || '');
  else ledgerSentTokens += rawReadTokens;
}
const rawSixReads = rawReadTokens * 6;
row(
  'Read ledger: 6 identical reads of a 40-line file',
  `${rawSixReads} tok (full file each time)`,
  `${ledgerSentTokens} tok (-${pctSaved(rawSixReads, ledgerSentTokens)}%)`,
  `stubs=${ledger.stats().stubs}, avoided=${ledger.stats().tokensAvoided} tok`,
);

// Partial + changed reads
const partial = ledger.plan('src/sample.ts', fileChanged(fileText), 1, 40);
function fileChanged(text) {
  return text.replace('line 20:', 'line 20 (edited):');
}
const changedPlan = partial;
row(
  'Read ledger: changed file read',
  `${rawReadTokens} tok (full re-read)`,
  `${countTokens(changedPlan.message || '')} tok (changed-lines summary)`,
  `action=${changedPlan.action}`,
);

// ---------------------------------------------------------------------------
// 3. Prompt layer prefix stability
// ---------------------------------------------------------------------------
const stableLayers = [
  { id: 'mode-instruction', text: 'MODE: act — precise, terse engineering assistant.' },
  { id: 'workspace-context', text: 'Project context: AGENTS.md conventions...' },
  { id: 'skills-index', text: 'Skills: security-auditor, test-driven-development' },
  { id: 'runtime-identity', text: 'Active model: bench-model (bench-provider)' },
];
const turnA = buildPromptLayout(stableLayers);
const turnB = buildPromptLayout(stableLayers);
const turnC = buildPromptLayout(
  stableLayers.map((l) => (l.id === 'runtime-identity' ? { ...l, text: l.text + ' role=critic' } : l)),
);
row(
  'Prompt prefix stability (same stable layers across turns)',
  'hash changes every request (volatile env in system)',
  turnA.stablePrefixHash === turnB.stablePrefixHash ? 'stable: prefix hash identical' : 'UNSTABLE',
  `cache_key=${turnA.promptCacheKey}`,
);
if (turnA.stablePrefixHash !== turnB.stablePrefixHash) throw new Error('prefix hash must be stable');
if (turnC.stablePrefixHash === turnA.stablePrefixHash) throw new Error('changed layer must change prefix hash');

// ---------------------------------------------------------------------------
// 4. Compaction v2: anchored checkpoint + receipts + merge across crossings
// ---------------------------------------------------------------------------
function huge(label, lines = 240) {
  return Array.from({ length: lines }, (_, i) => `${label}_entry_${i}: detail_${i * 13}`).join('\n');
}
const messages = [
  { role: 'system', content: 'sys' },
  { role: 'user', content: 'Refactor the parser and keep the public API stable' },
  {
    role: 'assistant',
    content: '',
    toolCalls: [{ id: 'c1', name: 'run_command', arguments: '{"command":"npm test"}' }],
  },
  { role: 'tool', toolCallId: 'c1', content: huge('testlog') },
  {
    role: 'assistant',
    content: '',
    toolCalls: [{ id: 'c2', name: 'edit_file', arguments: '{"path":"src/parser.ts","target":"old","replacement":"new"}' }],
  },
  { role: 'tool', toolCallId: 'c2', content: huge('edited', 180) },
  {
    role: 'assistant',
    content: '',
    toolCalls: [{ id: 'c3', name: 'read_file', arguments: '{"path":"keep.ts"}' }],
  },
  { role: 'tool', toolCallId: 'c3', content: 'short keep result' },
];
const beforeTokens = messages.reduce((sum, m) => sum + countTokens(m.content || ''), 0);
const compacted = await compactToolLoopMessagesV2(messages, 3600, { reserveTokens: 512 });
const afterTokens = compacted.messages.reduce((sum, m) => sum + countTokens(m.content || ''), 0);
if (!compacted.compacted) throw new Error('compaction v2 fixture should compact');
const cpText = compacted.checkpoint || '';
const anchors = {
  task: cpText.includes('Refactor the parser and keep the public API stable'),
  manifest: cpText.includes('src/parser.ts'),
  evidence: cpText.includes('npm test'),
  receipt: cpText.includes('blob:'),
  sections: ['## Task & acceptance criteria', '## Decisions & rationale', '## Files touched (manifest)', '## Verified evidence'].every((s) => cpText.includes(s)),
};
row(
  'Compaction v2: 4-step tool loop near context limit',
  `${beforeTokens} tok (uncompacted)`,
  `${afterTokens} tok (-${pctSaved(beforeTokens, afterTokens)}%)`,
  `checkpoint ${countTokens(cpText)} tok; anchors ${Object.values(anchors).filter(Boolean).length}/${Object.keys(anchors).length}`,
);
if (Object.values(anchors).some((v) => !v)) throw new Error(`checkpoint missing anchors: ${JSON.stringify(anchors)}`);

// Second crossing: merge preserves the original task + manifest and adds new files
const more = [
  ...compacted.messages,
  {
    role: 'assistant',
    content: '',
    toolCalls: [{ id: 'c4', name: 'write_file', arguments: '{"path":"src/new-helper.ts","content":"export const h = 1;"}' }],
  },
  { role: 'tool', toolCallId: 'c4', content: '✓ wrote src/new-helper.ts' },
  {
    role: 'assistant',
    content: '',
    toolCalls: [{ id: 'c5', name: 'read_file', arguments: '{"path":"huge.txt"}' }],
  },
  { role: 'tool', toolCallId: 'c5', content: huge('omega', 300) },
  {
    role: 'assistant',
    content: '',
    toolCalls: [{ id: 'c6', name: 'read_file', arguments: '{"path":"keep2.ts"}' }],
  },
  { role: 'tool', toolCallId: 'c6', content: 'tiny' },
];
const second = await compactToolLoopMessagesV2(more, 3600, { reserveTokens: 512 });
const secondCp = second.checkpoint || '';
const merged = {
  task: secondCp.includes('Refactor the parser and keep the public API stable'),
  oldManifest: secondCp.includes('src/parser.ts'),
  newManifest: secondCp.includes('src/new-helper.ts'),
  mergedHeader: secondCp.includes('merged with earlier checkpoint'),
  singleCheckpoint:
    second.messages.filter((m) => m.role === 'user' && (m.content || '').includes('[Context checkpoint v2')).length === 1,
};
row(
  'Compaction v2: second crossing merges previous checkpoint',
  'old facts re-summarised / lost',
  second.compacted ? 'new checkpoint merged' : 'not compacted',
  `task=${merged.task}, files=${merged.oldManifest && merged.newManifest}, single=${merged.singleCheckpoint}`,
);
if (!second.compacted || Object.values(merged).some((v) => !v)) {
  throw new Error(`second compaction merge failed: ${JSON.stringify(merged)}`);
}

// ---------------------------------------------------------------------------
// Output
// ---------------------------------------------------------------------------
const widths = [46, 38, 44, 46];
const headers = ['Metric', 'Baseline', 'v0.11.0 result', 'Notes'];
const line = (cells) => `| ${cells.map((c, i) => String(c).padEnd(widths[i])).join(' | ')} |`;
console.log('\nMugil IDE — token-efficiency benchmark (deterministic fixtures)\n');
console.log(line(headers));
console.log(`| ${widths.map((w) => '-'.repeat(w)).join(' | ')} |`);
for (const r of rows) console.log(line([r.metric, r.baseline, r.optimised, r.extra]));
console.log('\nAll hard invariants passed (prefix stability, checkpoint anchors, merge).');
