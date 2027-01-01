<div align="center">

# Mugil IDE

### Token-efficient, local-first AI coding agent, browser IDE, standalone Android app, and telemetry-free MCP harness.

**Cut repeated context waste by up to 40–70% on compressible work. Run 100% offline or across any OpenAI-compatible provider. Own your runtime, keys, and code — on Windows, macOS, Linux, and Android.**

[![GitHub Release](https://img.shields.io/github/v/release/auarunkumar1/mugil-ide?label=release&color=1f6feb&style=flat-square)](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.4)
[![CI](https://img.shields.io/github/actions/workflow/status/auarunkumar1/mugil-ide/ci.yml?branch=master&style=flat-square&label=CI)](https://github.com/auarunkumar1/mugil-ide/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](LICENSE)
[![Platforms: Windows · macOS · Linux · Android](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Android-brightgreen.svg?style=flat-square)](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.4)
[![Local AI](https://img.shields.io/badge/local%20AI-llama.cpp%20%7C%20Ollama%20%7C%20LM%20Studio-8957e5.svg?style=flat-square)](#local-first-execution--hybrid-routing)
[![Security: Post-Quantum](https://img.shields.io/badge/crypto-ML--KEM--768%20%7C%20ML--DSA--65-2dd4bf.svg?style=flat-square)](#security-privacy--post-quantum-hardening)
[![MCP](https://img.shields.io/badge/MCP-client%20%26%20server-blueviolet.svg?style=flat-square)](#model-context-protocol-mcp)
[![Telemetry: none](https://img.shields.io/badge/telemetry-none-2ea043.svg?style=flat-square)](#security-privacy--post-quantum-hardening)

<br />

<img src="docs/assets/mugil-ide-hero-ui.png" alt="Mugil IDE browser interface across desktop and Android showing chronological Coder + Critic transcript, tool cards, diffs, and token efficiency" width="100%" />

<br />

<img src="docs/assets/mugil-ide-hero-features.png" alt="Mugil IDE core capabilities: token-efficiency engine, local-first AI runtime, standalone Android app with embedded Node 24, Coder + Critic orchestrator, any OpenAI-compatible provider, and OS-agnostic binaries" width="100%" />

<br />

[Download v0.11.4](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.4) &nbsp;·&nbsp; [Quick Start](#quick-start) &nbsp;·&nbsp; [Token Efficiency](#token-efficient-context-engine) &nbsp;·&nbsp; [Android App](#standalone-android-app) &nbsp;·&nbsp; [Security & PQ Crypto](#security-privacy--post-quantum-hardening) &nbsp;·&nbsp; [Tools](#autonomous-tool-suite-21-built-in-tools) &nbsp;·&nbsp; [Skill Gallery](#curated-skill-gallery-19-skills--4-originals)

</div>

---

**Mugil IDE** is an open-source, MIT-licensed **AI coding agent harness** built around two non-negotiables: **token efficiency** and **local-first ownership**. It drives real repositories through a permission-gated tool loop — inspecting symbols and AST skeletons, editing via surgical diffs, executing commands and headless browser checks, and reviewing its own changes — while keeping an honest per-turn ledger of every token sent, cached, and saved.

There is no Electron or Tauri wrapper, no mandatory cloud account, no hidden telemetry, and no vendor lock-in. The exact same core engine powers the **portable desktop binaries**, the **browser IDE**, the **CLI**, the **MCP server**, and the **standalone Android APK**.

---

## Core USPs

| Pillar | What sets Mugil IDE apart |
| --- | --- |
| **Token-Efficient by Design** | Multi-stage context pipeline (Caveman compression, RTK log filtering, Ponytail diff discipline, cache-aware prompt layering, anchored compaction v2, read ledger, pinned repo map, persistent outline index, smart caching, lazy MCP schemas) targeting **up to 40–70% lower token cost on compressible work**, tracked in a live per-turn ledger. |
| **Local-First & Provider-Agnostic** | Built-in `llama.cpp` runtime (GGUF catalog, download, GPU/CPU execution), auto-detected Ollama & LM Studio, any OpenAI-compatible Base URL (including LAN endpoints), plus OpenCode Go/Zen, OpenRouter, OpenAI, Anthropic, Vercel AI Gateway, Cloudflare Workers AI, and Together AI. |
| **Telemetry-Free Harness** | Zero phone-home, zero usage analytics, zero account requirements. Sessions, caches, read ledgers, skills, and project files stay on your machine or phone. |
| **Standalone Android App** | Full agent harness packaged inside a **~52 MB split APK** (Capacitor 9 + embedded Node 24 runtime) with no PC or companion server required. Full chat, tools, Files, Changes, diffs, token ring, skill gallery, and dynamic image generation on-device. |
| **Browser Web UI & OS-Agnostic Portability** | Served locally with vendored assets (works offline, zero CDN dependency) in any desktop, tablet, or mobile browser. Ships as portable single-file Bun binaries for **Windows x64, Linux x64/arm64 (+ `.deb`), macOS arm64/x64**, and **Android (`arm64-v8a`, `armeabi-v7a`)** — plus QR-code LAN session streaming. |
| **Post-Quantum Security & Secrets Vault** | Session tokens (`pq1_`), workspace tags, and entity IDs use **ML-KEM-768** (FIPS 203), **ML-DSA-65** (FIPS 204), and **SHAKE256** (FIPS 202). In-memory secret vault replaces credentials with `[MUGIL_SECRET_TYPE_N]` placeholders, with resumable `local-only` secret pauses and fail-closed outbound sanitization. |
| **Coder + Critic Orchestrator** | Pair two models inside one chronological transcript: a read-only Critic plans and reviews real files, diffs, and test output; a Coder implements in act mode; bounded 1–5 cycles pause explicitly for **Continue / Accept / Stop**. |
| **21 Built-In Tools + MCP** | Full inspection, AST, patching, shell, zero-dep CDP browser automation (`autoclick` + screenshots), LSP, task subagents, dynamic catalog-aware image generation, and lazy-loaded MCP client & server support. |
| **19-Skill Gallery (4 Originals)** | Reusable, triggerable playbooks stored locally — including Mugil's original **Process Auditor**, **Grounded Craft**, **Thorndyke**, and **E-C-G-Sudarshan** skills alongside 15 engineering workflow skills. |

---

## Token-Efficient Context Engine

Most coding agents burn context re-sending full files, noisy test logs, stale conversation history, and unchanging system prompts. Mugil IDE cuts waste at every stage of the request lifecycle without hiding what happened:

1. **Before the model (prompt & context shaping):**
   - **Cache-aware prompt layering** (`MUGIL_IDE_CACHE_LAYOUT=1`): three stable system layers (mode instructions, workspace-stable bundle of conventions/repo map/skills index, runtime identity) carry provider cache breakpoints (Anthropic `cache_control` markers; OpenAI `prompt_cache_key` derived from the prefix hash). Volatile context (date, directory listing, triggered skill bodies) rides inside the final user message so it never busts the cached prefix.
   - **Read ledger** (`MUGIL_IDE_READ_LEDGER=1`): repeat reads of unchanged line ranges return compact stubs; partial overlaps send only missing lines; modified files return bounded changed-line summaries.
   - **Session-pinned repo map** (`MUGIL_IDE_REPO_MAP=1`): compact ranked repository outline (imports, symbols, call sites, recency) pinned in the cached prefix with lightweight refresh notes after edits (`/reindex` repins on demand).
   - **Persistent outline index** (`MUGIL_IDE_OUTLINE_INDEX=1`): content-hash cached AST skeletons under `~/.cache/mugil-ide/outline-index.json` with a stat-gated fast path.
   - **Caveman prompt compression & tool pruning**: strips filler while preserving intent, and adapts tool schemas to small local context windows.
2. **During the loop (execution & compaction):**
   - **Anchored compaction v2** (`MUGIL_IDE_COMPACTION_V2=1`): replaces lossy digests with structured, mergeable checkpoints (Task & acceptance criteria, Constraints, Decisions, Files touched manifest, Verified evidence, Open questions). Evicted tool outputs stay recoverable via `blob:<id>` handles using `read_blob`.
   - **Parallel read-only tool batching** (`MUGIL_IDE_PARALLEL_TOOLS=1`): runs contiguous reads/searches concurrently (batches up to 6) while keeping mutating and approval-gated tools strictly serial in original call order.
   - **RTK output filtering**: deduplicates repeated errors, strips ANSI noise, and collapses verbose build/test logs before they enter context.
   - **Ponytail diff discipline**: biases output toward minimal, surgical edits instead of boilerplate rewrites.
3. **Around the model (caching & accounting):**
   - **Multi-tier response cache**: exact and partial prefix hits by default, with opt-in semantic similarity caching (`MUGIL_IDE_SEMANTIC_CACHE=1`).
   - **Memoised token counting**: content-keyed LRU cache (4,096 entries) eliminating redundant tokenization overhead.
   - **Honest per-turn ledger & efficiency panel**: reports prompt, completion, reasoning, cached, and cache-write tokens, read-ledger tokens avoided, cache hit ratio, compaction checkpoints, and pricing provenance (`provider_api`, `catalog`, `override`, `local`, or `unknown` — missing cloud prices are never displayed as `$0`).

---

## Local-First Execution & Hybrid Routing

Mugil IDE treats local models as primary runtimes, not second-class fallbacks:

- **Built-in `llama.cpp` runtime:** pinned upstream binary with checksum verification, automatic OS/architecture selection, CPU/GPU execution, curated GGUF catalog, custom `.gguf` import, and lifecycle commands (`status`, `download`, `start`, `stop`, `import`).
- **Auto-detected local daemons:** probes Ollama (`http://localhost:11434/v1`) and LM Studio (`http://localhost:1234/v1`) automatically.
- **Any OpenAI-compatible endpoint:** configure a `custom` provider with any Base URL (optional API key for local/LAN servers, optional Model ID). Built-in cloud providers keep strict official-domain/loopback allowlists on Base URL overrides so prompt injection cannot exfiltrate a built-in key to an attacker host.
- **Hybrid workflows:** draft, explore, and prune tools on a fast local model while delegating architectural review or complex refactors to a stronger cloud model.
- **Live catalog accuracy:** only providers with configured keys appear in model pickers. Wire protocols follow the live catalog — OpenAI Chat Completions, Anthropic Messages, or OpenAI Responses — rather than forcing translation layers.

### Supported Providers

| Category | Providers |
| --- | --- |
| **Local / Self-hosted** | Built-in `llama.cpp`, Ollama, LM Studio, generic `CUSTOM_BASE_URL` / `LOCAL_BASE_URL` |
| **Cloud Gateways & APIs** | OpenCode Go & Zen (plan-aware, console-sourced provider labels), OpenRouter, OpenAI, Anthropic, Vercel AI Gateway, Cloudflare Workers AI, Together AI |

---

## Standalone Android App

<div align="center">

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/android-launch.png" alt="Mugil for Android launch screen" width="210" /><br /><sub><b>On-device startup</b> — embedded Node 24</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-chat.png" alt="Mugil for Android chat and tool card" width="210" /><br /><sub><b>Chat &amp; tools</b> — streaming &amp; code copy</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-files.png" alt="Mugil for Android Files pane" width="210" /><br /><sub><b>Files pane</b> — browse, edit &amp; import</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/android-changes.png" alt="Mugil for Android Changes diff pane" width="210" /><br /><sub><b>Changes pane</b> — diffs, revert &amp; undo</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-tokens.png" alt="Mugil for Android Token usage sheet" width="210" /><br /><sub><b>Token ledger</b> — cache hits &amp; savings</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-providers.png" alt="Mugil for Android API keys and Custom provider" width="210" /><br /><sub><b>Providers</b> — Custom Base URL &amp; BYOK</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/android-projects.png" alt="Mugil for Android redesigned Projects sheet" width="210" /><br /><sub><b>Projects sheet</b> — quick actions &amp; short paths</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-folders.png" alt="Mugil for Android in-app Folder Browser" width="210" /><br /><sub><b>Folder browser</b> — shortcuts &amp; in-place mkdir</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-chat-only.png" alt="Mugil for Android no-project chat mode" width="210" /><br /><sub><b>Chat-only mode</b> — no project attached</sub></td>
  </tr>
</table>

<sub><a href="https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.4">Download v0.11.4 APK (arm64-v8a / armeabi-v7a) →</a> &nbsp;·&nbsp; <a href="mobile/README.md">Android Architecture &amp; Permissions →</a> &nbsp;·&nbsp; <a href="docs/android-release-v0.11.2.md">v0.11.2 Android Release Notes →</a></sub>

</div>

## Desktop Web App (v0.11.4)

<div align="center">

<table>
  <tr>
    <td align="center" width="50%"><img src="docs/assets/desktop-chat.png" alt="Mugil IDE desktop full-width empty chat canvas" width="100%" /><br /><sub><b>Full-width chat canvas</b> — collapsed side panes &amp; compact empty state</sub></td>
    <td align="center" width="50%"><img src="docs/assets/desktop-chat-active.png" alt="Mugil IDE desktop wide editorial markdown chat" width="100%" /><br /><sub><b>Modern View</b> — clean markdown, tables &amp; floating composer</sub></td>
  </tr>
</table>

</div>

**Mugil for Android** runs the full Mugil server, agent loop, token-efficiency engine, session store, and tool suite **directly on your phone** via Capacitor 9 and an embedded Node 24 runtime (`@capawesome/capacitor-nodejs`) — no PC, cloud relay, or Mugil account required.

- **Compact split APKs:** ~52 MB (`arm64-v8a`) and ~51 MB (`armeabi-v7a`) via ABI splits, resource shrinking, legacy native library compression, and minified JS bundles.
- **Full coding workflow:** streaming markdown & code blocks, collapsible tool/thinking cards, explicit Allow/Deny approval prompts, **Files** pane (browse, search, edit, view images/PDFs/media, SAF import, export/share), **Changes** pane (per-file diffs, hunk revert, undo), and **Generate image** sheet (live provider catalog discovery with confirmation prompts).
- **Private-by-default storage:** **Limited access** copies SAF-picked files into app-private storage with zero broad storage permissions; optional **All files access** lets you work directly inside `Documents/Mugil/<project>`. API keys, chats, and projects are excluded from Android cloud backups.
- **Honest mobile tool profile:** desktop-only tools (`run_command`, `browser`, `lsp`, stdio MCP, built-in `llama.cpp`) are hidden automatically on Android; file operations, search, codegraph, todos, skills, web fetch/search, `read_blob`, and image generation work natively.
- **Mobile-first ergonomics:** safe-area and soft-keyboard aware layout (`interactive-widget=resizes-content`), hardware/gesture back handling for overlays, IME-safe composer, and resilient WebSocket stop/error recovery.

---

## Security, Privacy & Post-Quantum Hardening

Security boundaries are enforced in code rather than left to prompt instructions:

- **Post-quantum session authority & identifiers (`pqIds.ts`):**
  - Ephemeral session tokens (`pq1_`), workspace tags, and entity IDs (attachments, turns, blobs, breakpoints, screenshots) use native **ML-KEM-768** (FIPS 203) key encapsulation, **ML-DSA-65** (FIPS 204) signatures, and **SHAKE256** (FIPS 202) hashing when supported by the Node/OpenSSL runtime, falling back cleanly to 256-bit OS CSPRNG + SHAKE256/SHA3-512 with zero external dependencies.
- **In-memory secrets vault (`secretVault.ts` & `secretScanner.ts`):**
  - Detected API keys, `.env` values, bearer tokens, private keys, and secrets inside tool output or attached documents are replaced with `[MUGIL_SECRET_TYPE_N]` placeholders. Raw secrets remain strictly in process memory and are never written to session files, caches, logs, or webhooks.
  - Configured provider keys are registered as exact known secrets at startup and on every reconfiguration.
- **Resumable `local-only` secret policy:**
  - Under the default `MUGIL_IDE_SECRET_POLICY=local-only`, if a secret surfaces pre-turn or mid-turn while routed to a remote provider, Mugil pauses before egress and offers **Continue with masked secrets (this turn)**, **Allow masked secrets (this session)**, or **Cancel**. Cancelling sends nothing; continuing transmits only vault placeholders.
  - Set `MUGIL_IDE_SECRET_POLICY=redact` to opt into placeholder-only redaction by default.
- **Fail-closed outbound guard (`outboundGuard.ts` & `restrictedNet.ts`):**
  - Outbound media prompts, web searches, `webfetch` calls, remote MCP calls, webhooks, headers, and request bodies are sanitized prior to egress.
  - Built-in cloud provider Base URL overrides are allowlisted to official domains and loopback addresses; arbitrary endpoints are isolated to `CUSTOM_BASE_URL` and local providers.
  - File operations, `/api/file`, `/api/generate-image`, and attachment handlers enforce symlink/junction-safe workspace containment via `resolveInsideWorkspace()`.
  - Binary/office attachments enforce magic-byte validation, size caps (20 MB office / 25 MB max), page/char caps, and ZIP64/decompression guards.
- **Zero telemetry:** no analytics, crash beacons, or tracking endpoints.

Read the full threat model in [SECURITY.md](SECURITY.md) and [docs/security/architecture.md](docs/security/architecture.md).

---

## Autonomous Tool Suite (21 Built-In Tools)

Every tool call obeys the active permission mode: **Plan** (read-only), **Act** (explicit approval on mutations and execution), or **Turbo** (autonomous).

| Category | Tools | Capabilities |
| --- | --- | --- |
| **Inspection & AST** | `read_file`, `read_symbol`, `read_skeleton`, `list_files`, `search_code`, `codegraph`, `read_blob` | Line-range reading backed by the read ledger, symbol extraction, structural AST skeletons, fast repo search, ranked CodeGraph queries, and lossless recovery of compacted tool outputs. |
| **Editing & Patches** | `write_file`, `edit_file`, `apply_patch` | Targeted edits, multi-hunk patches, and full byte-exact undo for both text and binary files. |
| **Execution & Testing** | `run_command`, `browser`, `lsp` | Process-group timeouts, `{background:true}` dev-server launches (non-blocking PID), RTK output compression, zero-dep CDP browser automation (`snapshot`, `click`, `fill`, `autoclick`, `diagnostics`, workspace-contained `screenshot`), and Language Server queries. |
| **Workflow & Swarms** | `todowrite`, `todoread`, `question`, `task`, `skill` | Structured task tracking, interactive user prompts, scoped subagents sharing the parent permission gate, and on-demand skill loading. |
| **External & Media** | `webfetch`, `websearch`, `generate_image` | Sanitized web fetching, opt-in Exa MCP search, and **dynamic catalog-aware image generation** — reuses already-advertised models from the user's API catalog, tags `[MoE]` from live metadata, prompts for confirmation when capability is unverified, and never silently falls back to defaults or placeholder SVGs. |

### Coder + Critic Orchestrator

Switch between **Single model chat** and **Coder + Critic** in the header/session setup:

- **One shared chronological transcript** — no split tabs or stacked mobile views.
- The **Critic** operates strictly read-only to plan and inspect real changed files, diffs, and test output, ending reviews with `REVIEW_VERDICT: PASS` or `REVIEW_VERDICT: CHANGES_REQUIRED`.
- The **Coder** implements in Act mode under normal tool permissions.
- Bounded **1–5 review cycles** (default 3) pause explicitly before spending another call, offering **Continue for one cycle**, **Accept coder's result** (preserving unresolved objections), or **Stop**. Paused state persists across reloads.

### Browser IDE Features

- Streaming Markdown (marked 18, GFM tables, KaTeX math, syntax blocks, reasoning blocks) with collapsible tool cards.
- File explorer, live split-pane diff reviewer, hunk-by-hunk revert, and interactive tool-call **step debugger**.
- Embedded **Browser** pane mirroring the agent's live Chromium/Edge session with manual URL bar and diagnostics.
- `xterm.js` Shell terminal + lazy-loaded Raw Terminal fallback.
- Image/PDF/DOCX/text attachments with client-side image downscaling and bounded server-side text extraction (`.mugil/attachments/`).
- Workspace-pinned sessions, named session save/resume, and QR-code **Stream Session** over LAN (with loopback-only, app-scoped Private/LocalSubnet Windows Firewall rule setup).

---

## Curated Skill Gallery (19 Skills — 4 Originals)

Skills are modular, local-first instruction playbooks stored under `.mugil/skills` (workspace) or `~/.config/mugil-ide/skills` (global). Enabled skills index cheaply in the cached prompt prefix and inject their full body only when triggered. Browse, install, toggle, or inspect them in both the Desktop and Android UIs.

### Original Skills (MIT — authored for Mugil IDE)

| Skill | Category | Purpose |
| --- | --- | --- |
| **Process Auditor** | Business Logic | Validates workflows, state machine guards, financial precision (no float money), append-only audit trails, and statutory tax/print document compliance across 10 verticals (ERP, Banking, HMS, Hospitality, Logistics, Manufacturing, Retail POS, Construction, Events, Tax Audit). |
| **Grounded Craft** | Git & Workflow | Defends against thinking-model runaway (3-hypothesis ceiling, early halting), applies "lazy smart" anti-overengineering nudges against scope drift, and enforces a zero-orphan UI-to-backend wiring contract. |
| **Thorndyke** | Compliance | Grounds medical and legal responses in fetched authoritative primary sources with inline citations, jurisdiction/date flags, emergency escalation, and mandatory non-professional-advice disclaimers. |
| **E-C-G-Sudarshan** | Compliance | Grounds science and mathematics answers in verified sources and checked derivations — preventing hallucinated constants, citations, theorems, or arithmetic errors. |

### Engineering Workflow Skills (15 Curated Playbooks)

- **Architecture:** System Architect, API Designer, Database Schema & Migrations
- **Testing:** Playwright E2E Testing, Mutation Testing, Test-Driven Development (TDD)
- **Security:** OWASP Security Guard, Dependency Auditor
- **Refactoring & Review:** Code Review Critic, Legacy Code Refactorer
- **DevOps & Docs:** Docker Packager, GitHub Actions CI/CD, Git Workflow Pro, Changelog Generator, Web Vitals Optimizer

---

## Model Context Protocol (MCP)

Mugil IDE works as both an **MCP client** (connect external servers with **lazy schema loading** so unused tool schemas don't bloat every turn) and an **MCP server** for other agents and editors:

```bash
# Start Mugil IDE as a stdio MCP server
mugil-ide-mcp
```

---

## Quick Start

### 1. Standalone Binary (No Node.js Required)

Download from **[GitHub Releases (v0.11.3)](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.3)**:

```bash
# Linux (x64)
tar -xzf mugil-ide-v0.11.3-linux-x64.tar.gz
./mugil-ide-v0.11.3-linux-x64

# macOS (Apple Silicon)
tar -xzf mugil-ide-v0.11.3-darwin-arm64.tar.gz
./mugil-ide-v0.11.3-darwin-arm64

# Windows (PowerShell)
.\mugil-ide-v0.11.3-windows-x64.exe
```

Verify downloads against `SHA256SUMS.txt`. A Debian package (`mugil-ide-v0.11.3-linux-amd64.deb`) is also published.

### 2. Run Fully Offline (`llama.cpp`, Ollama, or LM Studio)

```bash
# Built-in llama.cpp (no external daemon needed)
mugil-ide llamacpp download qwen2.5-coder-1.5b
mugil-ide

# Or start Ollama — Mugil detects http://localhost:11434/v1 automatically
ollama serve
```

### 3. Standalone Android App

Download `mugil-ide-v0.11.4-android-arm64-v8a.apk` (~52.5 MB) or `mugil-ide-v0.11.4-android-armeabi-v7a.apk` (~51.3 MB) from **[v0.11.4 Releases](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.4)**, or build from source:

```bash
npm install && npm install --prefix mobile
npm run android:sync
npm --prefix mobile run build:debug
adb install -r mobile/android/app/build/outputs/apk/debug/app-arm64-v8a-debug.apk
```

### 4. From Source (Desktop / CLI / MCP)

Requires **Node.js 20+** (CI runs on Node 22; Android bundle targets Node 24).

```bash
git clone https://github.com/auarunkumar1/mugil-ide.git
cd mugil-ide
npm install
npm run build
npm start
```

---

## CLI Reference

```bash
mugil-ide                                         # Launch local browser IDE
mugil-ide run "Write a binary search in TS"       # One-shot headless prompt
mugil-ide run -m <model> -t high "Refactor auth"  # Explicit model & thinking level
mugil-ide run --json "Explain this stack trace"   # JSON output + token accounting
mugil-ide docs . -o DOCUMENTATION.md              # Generate project documentation
mugil-ide llamacpp status|download|start|stop     # Manage built-in local runtime
mugil-ide-mcp                                     # Run as stdio MCP server
```

---

## Key Configuration

Settings are configurable in the Web UI, Android app, or `~/.config/mugil-ide/.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | auto | `opencode`, `openrouter`, `openai`, `anthropic`, `vercel`, `cloudflare`, `together`, `ollama`, `lmstudio`, `llamacpp`, `custom` |
| `CUSTOM_BASE_URL` / `CUSTOM_API_KEY` | — | Any OpenAI-compatible endpoint (cloud, proxy, or LAN) |
| `MUGIL_IDE_MODEL` | provider catalog | Preferred chat model ID |
| `MUGIL_IDE_IMAGE_PROVIDER` / `MUGIL_IDE_IMAGE_MODEL` | none (explicit) | User-selected image generation provider & model (no silent fallback) |
| `MUGIL_IDE_MODE` | `act` | `act` (approval-gated) or `plan` (read-only) |
| `MUGIL_IDE_SECRET_POLICY` | `local-only` | `local-only` (pause before remote egress) or `redact` |
| `MUGIL_IDE_CACHE_LAYOUT` | `1` | Cache-aware layered system prompt with provider breakpoints |
| `MUGIL_IDE_COMPACTION_V2` | `1` | Anchored mergeable checkpoints + `blob:<id>` recovery |
| `MUGIL_IDE_REPO_MAP` | `1` | Session-pinned ranked repo map in cached prefix |
| `MUGIL_IDE_READ_LEDGER` | `1` | Stub repeat reads of unchanged line ranges |
| `MUGIL_IDE_OUTLINE_INDEX` | `1` | Persistent content-hash AST outline index |
| `MUGIL_IDE_PARALLEL_TOOLS` | `1` | Concurrent batching for contiguous read-only tool calls (≤6) |
| `MUGIL_IDE_SEMANTIC_CACHE` | `0` | Opt-in embedding-similarity response cache |
| `MUGIL_IDE_ENABLE_EXA` | `0` | Enable `websearch` via Exa MCP |
| `MUGIL_IDE_SKILLS_DIR` | `~/.config/mugil-ide/skills` | Global skills directory |
| `MUGIL_IDE_CACHE_DIR` | `~/.cache/mugil-ide` | Persistent cache directory |

See the provider setup UI, `mobile/README.md`, and `CONTRIBUTING.md` for all provider key variables (`OPENROUTER_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `OPENCODE_API_KEY`, `VERCEL_API_KEY`, `CLOUDFLARE_API_KEY`, `TOGETHER_API_KEY`, `*_BASE_URL`).

---

## Platforms & Release Artifacts (v0.11.4)

| Platform | Artifact |
| --- | --- |
| Windows x64 | `mugil-ide-v0.11.4-windows-x64.exe` |
| Linux x64 | `mugil-ide-v0.11.4-linux-x64.tar.gz` |
| Linux arm64 | `mugil-ide-v0.11.4-linux-arm64.tar.gz` |
| Debian / Ubuntu x64 | `mugil-ide-v0.11.4-linux-amd64.deb` |
| macOS Apple Silicon | `mugil-ide-v0.11.4-darwin-arm64.tar.gz` |
| macOS Intel | `mugil-ide-v0.11.4-darwin-x64.tar.gz` |
| Android 64-bit | `mugil-ide-v0.11.4-android-arm64-v8a.apk` |
| Android 32-bit | `mugil-ide-v0.11.4-android-armeabi-v7a.apk` |

---

## Documentation & Release History

- [CHANGELOG.md](CHANGELOG.md) — full release history (`v0.11.4`, `v0.11.3`, `v0.11.2`, `v0.11.1`, `v0.11.0`, `v0.9.x`, and earlier)
- [mobile/README.md](mobile/README.md) — Mugil for Android architecture, storage modes, permissions, and build guide
- [docs/android-release-v0.11.2.md](docs/android-release-v0.11.2.md) — Android release deep dive and screenshots
- [SECURITY.md](SECURITY.md) & [docs/security/architecture.md](docs/security/architecture.md) — threat model, secret vault, and post-quantum crypto architecture
- [CONTRIBUTING.md](CONTRIBUTING.md) — development setup, tests, and smoke checks

---

## Contributing

```bash
npm install
npm run build
npm run typecheck
npm run lint
npm test
node scripts/guard-secrets.mjs
```

GitHub Actions CI runs a consolidated Node 22 pipeline (build, typecheck, lint, license notices, tests, and secret scan) on code changes. Release tags (`v*`) compile and publish all desktop and Android artifacts with `SHA256SUMS.txt`.

---

## License & Attributions

Released under the **[MIT License](LICENSE)**.

Mugil IDE builds on ideas from the open-source community including Caveman, RTK, Ponytail, Avoid AI Writing, Watermarks Remover, CodeGraph, and OpenCode. See [ATTRIBUTIONS.md](ATTRIBUTIONS.md) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) for full credits and bundled dependency licenses.

<div align="center">

**Built for developers who value token efficiency, local-first freedom, and owning their coding harness.**

[GitHub](https://github.com/auarunkumar1/mugil-ide) · [Releases](https://github.com/auarunkumar1/mugil-ide/releases) · [Issues](https://github.com/auarunkumar1/mugil-ide/issues) · [Security](SECURITY.md)

</div>
