# Token-efficiency specification (v0.11.1)

This document is the contract shared by the test-suite, the benchmark and any
future client. Implementation lives in `packages/core/src/modules/`.

## 1. Cache-aware prompt layers (`modules/prompt-layout`)

Rendered order, change frequency first. The agent runtime emits three cacheable
system blocks:

| System block | Content | Cacheable |
| --- | --- | --- |
| L0 `mode-instruction` | Act/Plan/Critic/Coder instruction | yes |
| L1 `workspace-stable` | `AGENTS.md`/`CLAUDE.md` conventions (`buildStableEnvironmentContext`), session-pinned repo map (`buildRepoMap` via `RepoMapSession`), skills index (`skillsContextBlock`) | yes |
| L0 `runtime-identity` (kept last) | model/provider/developer/role identity facts | yes |
| L3 history | kept turns + compaction checkpoints | provider decides |
| L4 volatile tail | env snapshot (date/platform/listing/todo names), prompt-triggered skill bodies, repo-map refresh notes | **never** — appended to the final user message inside `<runtime_context …>` |

Rules:

- Each layer becomes its own `system` message with `cacheBreakpoint: true|false`.
- Anthropic (`messages` protocol): a `cache_control: {type:'ephemeral'}` marker is
  placed on each `cacheBreakpoint: true` system block, capped defensively at the
  latest 3 system blocks plus the last tool definition (4 total). With the three
  runtime blocks every layer keeps its marker. Legacy single-system callers
  without flags keep the old behaviour (last system block is cached). Adding a
  history-tail breakpoint later requires dropping one system marker to stay
  within the 4-breakpoint budget.
- Chat Completions and Responses protocols send `prompt_cache_key` derived from
  the stable prefix hash (`mugil-<hash>`), stable across turns for the same
  workspace/model/layers.
- Changing a cacheable layer changes `stablePrefixHash`; changing only volatile
  context never does.
- `parseCheckpoint`-independent helpers: `hashPromptPart(text)` (16 hex chars).

## 2. Compaction v2 (`modules/compaction/compactor.ts`, `checkpoint.ts`)

Trigger: mid-loop when `messages + tools` token estimate exceeds
`computeCompactionThreshold(contextWindow, reserveTokens)` (default 0.75 ratio,
2048 reserve; v2 reserves an extra ~700 tokens for the checkpoint).

Ladder:

1. Existing output shaping (RTK/Caveman/Ponytail) still runs at the tool boundary.
2. Evict oldest atomic steps (assistant tool call + its tool results kept
   together); keep the newest steps that fit the remaining budget, always at
   least the latest step.
3. Deterministic anchored checkpoint derived from evicted steps:
   - Task & acceptance criteria (original first user ask, verbatim-ish)
   - Constraints & preferences
   - Decisions & rationale (assistant text + read/search tool outcomes)
   - Files touched (manifest): `path · sha256:<8> · note` for write/edit/patch
   - Verified evidence: `$ command → first line · full output: blob:<id> (read_blob restores it)`
   - Open questions / next steps
4. Optional LLM summariser (`MUGIL_IDE_COMPACTION_MODEL`, `MUGIL_IDE_COMPACTION_SUMMARIZER=0`
   disables, skipped for mock handoffs) returns the same markdown schema; it is
   parsed, empty sections are filled from the deterministic checkpoint, and the
   deterministic manifest/receipts are merged on top. Failures fall back to the
   deterministic checkpoint.
5. The checkpoint is its own `user` message placed after the system messages and
   before kept steps. Earlier messages are never mutated. On a later compaction
   the previous checkpoint is parsed, merged (`mergeCheckpoints`: append-only;
   files merge by path), and replaced by a single new checkpoint message with
   `merged with earlier checkpoint` in the header.

Env: `MUGIL_IDE_COMPACTION_V2=0` restores the v1 digest; `MUGIL_IDE_COMPACTION_MODEL`
selects the summariser model (`off`/`none` disables); `MUGIL_IDE_COMPACTION_SUMMARIZER=0`
disables the LLM call only. Summariser budget is clamped to `max(300, min(1200, 5% of context))`.

## 3. Read ledger (`modules/workspace-context/readLedger.ts`)

- `ReadLedger` records per workspace path: content sha256, delivered 1-indexed
  line ranges with token counts, turn id, evicted flag, and a content snapshot
  (≤2 MB) for change diffs. `setRoot()` clears on workspace switch.
- `plan(relPath, content, start, end, {force})` returns:
  - `stub`: every requested line is live-delivered for the same sha256 →
    `[read_file … unchanged since turn N · sha256 xxxx · K tokens already supplied — not re-sent; pass force:true …]`
  - `partial`: render only the missing line ranges, prefixed by a header naming
    the skipped ranges/tokens
  - `changed`: sha256 differs → bounded `-old/+new` summary of the changed middle
    (common prefix/suffix trimmed, ≤80 lines per side) and delivered ranges reset
  - `full`: no entry, all ranges evicted, or `force`/`raw`
- Eviction: compaction events call `markAllEvicted()`, so evicted ranges are
  re-served on the next read.
- Invalidation: successful `write_file`/`edit_file` invalidate that file;
  `apply_patch` invalidates all; `reset` command and workspace switch clear.
- Stats: `{ fullReads, partialReads, stubs, changedReads, tokensAvoided }`.
- Env: `MUGIL_IDE_READ_LEDGER=0` disables attachment in `AgentRepl`.

## 4. Outline index & repo map (`outlineIndex.ts`, `repoMap.ts`)

- `OutlineIndex`: content-hash keys `${rel}:${sha256}` → `{language, symbols[
  {name, kind, signature, line}], lines, updatedAt}`, persisted atomically to
  `<cacheDir>/outline-index.json` (`MUGIL_IDE_CACHE_DIR` or `~/.cache/mugil-ide`).
  `schema: 1`, LRU cap 2000 entries, files >512 KB skipped, corrupt file →
  empty index. A stat-gated `outlineForFile(rel, abs)` returns cached records
  without reading files when size+mtime match.
  Env: `MUGIL_IDE_OUTLINE_INDEX=0` disables the shared instance.
- `buildRepoMap(root, {maxChars=3600, maxFiles=40, maxSymbolsPerFile=6})`:
  ranks files by `symbols + 2×import fan-in + 0.25×call sites + recency(≤7d +3,
  ≤30d +1)`, deterministic tie-break by path. Output starts with
  `Repo map — N files, M symbols …`, gives up to 6 first-source-line signatures
  with `:line`, and ends with a truncation note when files are omitted. Returns
  `{text, sha, files, listedFiles, symbols, truncated}`. Env: `MUGIL_IDE_REPO_MAP=0`.
- Session pinning (`RepoMapSession`): the map is built once per session/workspace
  and kept byte-identical in `workspace-stable`; no filesystem scan runs on
  later turns. When the code-graph revision changes (agent write/edit/patch),
  the map is rebuilt only far enough to produce a compact update note (added /
  changed / removed paths, file/symbol counts, sha256) that rides in Layer 4
  `<runtime_context>`. Workspace switch, `/reset`, and explicit `/reindex` clear
  or repin the layer; edits never rewrite it mid-session.

## 5. Response cache (`modules/smart-cache`)

- Exact → partial → semantic lookup; workspace (`workspace-v2`) and model scoped.
- Semantic and partial lookups use in-memory indexes built lazily from the
  backend once; only the winning candidate is verified against the backend.
  Stale entries are dropped from the index.
- Pipeline stores responses only for turns without tools/images and not
  truncated. The semantic layer is opt-in via `MUGIL_IDE_SEMANTIC_CACHE=1`
  (default off): when disabled, semantic lookup is skipped and no embeddings are
  computed or stored; exact and partial hits are unaffected.
- `POST /api/cache/clear {scope: 'response'|'index'|'all'}` clears engine
  `SmartCache` (`response`), the outline index file (`index`), and the token
  memo (`all`).

## 6. Token-count memo (`token/tokenizer.ts`)

LRU keyed by exact text; 4096 entries, strings >200,000 chars bypass caching.
`getTokenCacheStats()` → `{calls, hits, misses, size, hitRatePct}`;
`resetTokenCache()` for tests and cache clearing.

## 7. Tool-loop execution & delivery (T5)

- `MUGIL_IDE_PARALLEL_TOOLS=0` disables concurrency. Read-only tools
  (`read_file`, `read_skeleton`, `read_symbol`, `read_blob`, `list_files`,
  `search_code`, `codegraph`, `webfetch`, `websearch`, `todoread`, `lsp`,
  `skill`) run as contiguous batches of at most 6; mutating/approval-gated
  tools and any step-debugged call run serially. Outcomes always append in the
  model's original call order.
- `agent_data` coalescing is opt-in per WebSocket client: the browser UI sends
  `{type:'stream_coalesce', enabled:true}` on connect. Plain assistant chunks
  are then batched for that client for 40 ms / 8 KB, with its own timer and
  buffer; other clients are unaffected. Chunks that look like control frames
  (`⚡`, `✓`, `✗`, `👤`, `> `, `Turn #`, ` thinking`, ` response`, `[Auto`,
  `[Context checkpoint`) flush every client's buffer and go out immediately;
  every other broadcast flushes pending text first. Clients that never send the
  opt-in — or opt out with `enabled:false` — keep one `agent_data` frame per
  write. Closing a socket clears its timer and buffer. Kill switch:
  `MUGIL_IDE_WS_COALESCE=0`.
- `browser_frame` messages go to every connected client except those that sent
  `{type:'browser_subscribe', visible:false}`. The browser UI mutes frames while
  the Browser pane is hidden and un-mutes (replaying the latest frame) when it
  becomes visible; legacy clients that never send the message keep receiving
  frames as before.
- HTTP static responses (HTML, vendor assets, PWA assets) carry `ETag`
  (`If-None-Match` → 304) and gzip (`Accept-Encoding: gzip`, cached compressed
  body, >512 bytes, non-font/image). `/api/diffs` patch results are LRU-cached
  (200 entries) by `rel + sha256(before) + sha256(after) + existed flags`.

## 8. Efficiency snapshot (`GET /api/efficiency`, WS `status.efficiency`)

```json
{
  "readLedger": { "fullReads": 0, "partialReads": 0, "stubs": 0, "changedReads": 0, "tokensAvoided": 0 },
  "lastCheckpoint": { "text": "…", "removedCount": 2, "savedTokens": 123, "at": 1767000000000 },
  "usage": { "promptTokens": 0, "completionTokens": 0, "totalTokens": 0, "cachedTokens": 0, "cacheWriteTokens": 0, "cacheHitRatio": 0 },
  "tokenCache": { "calls": 0, "hits": 0, "misses": 0, "size": 0, "hitRatePct": 0 },
  "responseCache": { "lookups": 0, "hits": 0, "exactHits": 0, "partialHits": 0, "semanticHits": 0, "misses": 0, "hitRatePct": 0, "stores": 0 }
}
```

## 9. Benchmarks

`node scripts/bench/token-efficiency.mjs` (after `npm run build`) runs
deterministic fixtures: token-memo hit rate, read-ledger savings on repeated /
changed reads, prompt prefix stability, compaction v2 first and second crossing
(anchor checks are hard assertions). See the printed table for the recorded
baseline of this release.
