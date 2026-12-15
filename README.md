<div align="center">

# Mugil IDE — Coder + Critic AI Coding Agent, Local-First Browser IDE & MCP Harness

### An open-source AI coding agent with a built-in Coder + Critic orchestrator, local LLM support, MCP tools, and up to 40–70% lower token costs on compressible work.

[![GitHub Release](https://img.shields.io/github/v/release/auarunkumar1/mugil-ide?label=release&color=1f6feb&style=flat-square)](https://github.com/auarunkumar1/mugil-ide/releases)
[![CI](https://github.com/auarunkumar1/mugil-ide/actions/workflows/ci.yml/badge.svg)](https://github.com/auarunkumar1/mugil-ide/actions/workflows/ci.yml)
[![Tests: 884 Passing](https://img.shields.io/badge/tests-884%20passing-3fb950.svg?style=flat-square)](https://github.com/auarunkumar1/mugil-ide)
[![Coder + Critic Orchestrator](https://img.shields.io/badge/new-Coder%20%2B%20Critic%20orchestrator-2dd4bf.svg?style=flat-square)](#coder--critic-orchestrator)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](LICENSE)
[![Platforms: Windows · macOS · Linux](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux-brightgreen.svg?style=flat-square)](https://github.com/auarunkumar1/mugil-ide/releases)
[![Node: 20 | 22](https://img.shields.io/badge/node-20%20%7C%2022-339933.svg?style=flat-square)](https://nodejs.org/)
[![Local AI](https://img.shields.io/badge/local%20AI-llama.cpp%20%7C%20Ollama%20%7C%20LM%20Studio-8957e5.svg?style=flat-square)](#local-ai-and-hybrid-routing)
[![MCP](https://img.shields.io/badge/MCP-client%20%26%20server-blueviolet.svg?style=flat-square)](#model-context-protocol-mcp)
[![Telemetry: none](https://img.shields.io/badge/telemetry-none-2ea043.svg?style=flat-square)](#security-and-privacy)

<br />
<br />

<img src="docs/assets/mugil-ide-hero-ui.png" alt="Mugil IDE v0.9.1 Coder + Critic orchestrator: one shared transcript with role-coloured User, Coder and Critic blocks, a prominent waiting-for-decision activity bar, and bounded review-cycle controls" width="100%" />

<br />

<img src="docs/assets/mugil-ide-hero-features.png" alt="Mugil IDE v0.9.1 key features: Coder + Critic orchestrator, single-pane visible agent, four CRT colourways, honest model pricing, token-efficient harness, and private portable binaries for Windows, Linux and macOS" width="100%" />

</div>

**Mugil IDE** is an open-source AI coding agent, local-first browser IDE, and complete agent harness. It reads, edits, tests, and debugs real repositories through a tool-driven loop — while a token-efficiency pipeline trims prompts, compresses noisy tool output, caches repeated work, and keeps an honest per-turn ledger of what you spend.

**New in v0.9.0 — Coder + Critic:** pick two models in the session setup popup and get a second opinion without a second UI. The Critic plans first and reviews each Coder turn in read-only plan mode; the Coder implements, documents, and tests. Everything stays in one theme-coloured chronological transcript with a pinned activity bar, bounded review cycles, and explicit **Continue**, **Accept**, or **Stop** decisions. It works on desktop and small screens without split panes or role tabs.

Mugil is built for **cloud-model capability without cloud-only assumptions**. Run fully offline with built-in `llama.cpp`, connect Ollama or LM Studio, or route to OpenCode Go/Zen, OpenRouter, OpenAI, Anthropic, Vercel AI Gateway, Cloudflare, or Together — only providers with configured keys appear in model lists. The same browser IDE, tools, permissions, diffs, MCP client/server, and fail-closed secret protection apply in every mode. Portable Windows, Linux, and macOS binaries are compiled with Bun and published with checksums.

> **New in this release:** [Coder + Critic orchestrator](#coder--critic-orchestrator) · four CRT colourways · prominent agent activity bar · pricing provenance · truthful runtime identity · Windows app-scoped LAN firewall prompt · lossless clipboard screenshots · [full changelog](CHANGELOG.md)

---

## Table of Contents

- [What is Mugil IDE?](#what-is-mugil-ide)
- [At a glance](#at-a-glance)
- [Why Mugil IDE?](#why-mugil-ide)
- [Quick start](#quick-start)
- [Feature highlights](#feature-highlights)
- [Local AI and hybrid routing](#local-ai-and-hybrid-routing)
- [Supported providers and protocols](#supported-providers-and-protocols)
- [Security and privacy](#security-and-privacy)
- [How token savings work](#how-token-savings-work)
- [Compatibility](#compatibility)
- [Configuration](#configuration)
- [CLI and MCP](#cli-and-mcp)
- [What is new in v0.9.1](#what-is-new-in-v091)
- [FAQ](#faq)
- [Contributing](#contributing)
- [License and attributions](#license-and-attributions)

---

## What is Mugil IDE?

Mugil IDE is not just a chat box or an autocomplete layer. It is a full **agent harness** around a language model:

- **A real coding loop.** The agent can inspect files, search a codebase, read symbols and AST skeletons, apply patches, run commands, collect diagnostics, and verify its own work.
- **A browser IDE.** Open a terminal-style agent pane, file explorer, split diff viewer, and CodeGraph inspector in a normal browser tab. No Electron or Tauri shell required.
- **A token-efficient context engine.** Prompts and tool output are cleaned before they reach the model, and repeated work is served from a multi-tier cache where safe.
- **A local-first runtime.** Built-in `llama.cpp`, plus automatic detection of Ollama and LM Studio, so you can keep working without a cloud key.
- **A privacy boundary.** Credentials are vaulted locally, outbound payloads are sanitized, and secret-bearing turns can be forced to stay local.
- **An open protocol citizen.** Use it as an MCP client, run it as an MCP server, and route models through native Chat Completions, Anthropic Messages, or OpenAI Responses protocols.

In short: **a practical AI coding agent for people who care about cost, privacy, and owning their toolchain.**

---

## At a glance

| | |
| --- | --- |
| **License** | MIT |
| **Workflow** | Single-model chat or **Coder + Critic** in one shared transcript |
| **Interface** | Browser-based IDE + CLI + standalone portable Bun binaries + MCP |
| **Platforms** | Windows x64, Linux x64/arm64, macOS arm64/x64 |
| **Guardrails** | Up to five review cycles before pausing; Critic is read-only; only keyed providers listed |
| **Local models** | Built-in `llama.cpp`; Ollama; LM Studio |
| **Cloud providers** | OpenCode Go/Zen, OpenRouter, OpenAI, Anthropic, Vercel AI Gateway, Cloudflare Workers AI, Together AI |
| **Wire protocols** | OpenAI Chat Completions, Anthropic Messages, OpenAI Responses |
| **Extensibility** | MCP client and server; skills; custom tools |
| **Security** | Local secret vault, fail-closed egress guard, post-quantum session crypto (`ML-KEM-768` / `ML-DSA-65` / `SHAKE256`), no telemetry |
| **Best for** | Cost-sensitive developers, local/offline workflows, browser-first and mobile-adjacent development |

---

## Why Mugil IDE?

### Get a second opinion without a second UI

Mugil’s **Coder + Critic orchestrator** gives implementation and review to two models while keeping one conversation. The Critic works read-only, reviews the real changed files rather than the Coder’s summary, and can never silently loop forever: at the review limit the workflow waits for you to **Continue**, **Accept** with objections recorded, or **Stop**.

### Spend less on the same work

AI coding agents often waste context on filler, repeated logs, entire files, and stale conversation. Mugil IDE compresses the parts that can be compressed, caches the parts that repeat, and keeps your generation budget separate from your history budget.

### Work offline when you need to

The built-in `llama.cpp` runtime can download and run GGUF models directly. Ollama and LM Studio are detected automatically. You can also mix local and cloud models: draft locally, audit in the cloud, or keep the entire turn local.

### Keep secrets out of the cloud

Pasted keys, `.env` values, bearer tokens, private keys, and secrets in tool output are replaced with local vault tokens before they reach a model. In the default `local-only` mode, a secret-bearing turn is refused if the active provider is remote.

### Use the tools you already trust

Mugil IDE supports OpenCode Go and Zen, OpenRouter, OpenAI, Anthropic, Vercel AI Gateway, Cloudflare, Together AI, and local OpenAI-compatible endpoints. It does not lock you into one model vendor.

### Stay in the browser

The UI is served by a local Node server with vendored assets. It works on desktop, tablet, and phone browsers, and can stream a session to another device on your network with a QR code.

---

## Quick start

### Option 1 — Standalone binary (recommended)

Download the latest executable for your OS from **[GitHub Releases](https://github.com/auarunkumar1/mugil-ide/releases)**.

```bash
# Linux (x64)
chmod +x mugil-ide-linux-x64
./mugil-ide-linux-x64

# macOS (Apple Silicon)
chmod +x mugil-ide-darwin-arm64
./mugil-ide-darwin-arm64

# Windows (PowerShell)
.\mugil-ide-windows-x64.exe
```

Available artifacts are portable Bun-compiled executables for Windows x64, Linux x64, Linux arm64, macOS arm64, and macOS x64, plus a Debian package and `SHA256SUMS.txt`. No Node.js runtime is required for these binaries. On Windows, Stream Session can request an app-scoped Windows Firewall rule after UAC approval (TCP for the portable exe, Private profile and LocalSubnet only); Linux and macOS packages include CLI guidance for the equivalent host firewall allowance.

### Option 2 — Run from source

Requirements: **Node.js 20 or 22**.

```bash
git clone https://github.com/auarunkumar1/mugil-ide.git
cd mugil-ide
npm install
npm run build
npm start
```

The server opens the browser IDE automatically. If it does not, use the URL printed in the terminal.

### Option 3 — 100% offline with the built-in `llama.cpp` runtime

No cloud key, no Ollama, no LM Studio, and no Python required:

```bash
mugil-ide llamacpp download qwen2.5-coder-1.5b
mugil-ide
```

Then choose the local model in the model picker or the **Manage GGUF Models** dialog.

### Option 4 — Use Ollama or LM Studio

Start your local daemon, then launch Mugil IDE:

```bash
# Ollama
ollama serve

# In another terminal
mugil-ide
```

Mugil IDE probes `http://localhost:11434/v1` for Ollama and `http://localhost:1234/v1` for LM Studio.

---

## Feature highlights

### Coder + Critic orchestrator

Choose **Coder + Critic** in Session Setup (or the Workflow button in the chat header). Pick a Coder model for implementation and documentation and a Critic model for planning, review, or both.

- The Critic plans first in read-only plan mode; the Coder then implements in act mode with the existing permission and tool rules.
- After each Coder turn, the Critic reviews actual files, diffs, and test evidence, ending with `REVIEW_VERDICT: PASS` or `REVIEW_VERDICT: CHANGES_REQUIRED`.
- A cycle is one Coder turn plus one Critic review. The **Review cycles** slider defaults to 3 and allows 1–5 automatic cycles. At the limit the workflow pauses before another model call.
- **Continue for one cycle**, **Accept coder’s result**, or **Stop** are explicit choices. Paused decisions survive reload; accepting keeps unresolved critic objections visible in the result card.
- All messages live in one role-coloured transcript. There are no split panes, role tabs, or stacked mobile views.
- Only providers with configured API keys appear in the model selectors. Starting with an unconfigured model is blocked, and a missing key stops the workflow before any mock output is generated.

### Token-efficient context engine

A multi-stage pipeline runs before prompts reach a model:

- **Caveman-style prompt compression** removes conversational filler while preserving intent.
- **RTK output filtering** deduplicates repeated errors, strips ANSI noise, and collapses build/test logs.
- **Ponytail-style output discipline** encourages small, surgical diffs instead of boilerplate.
- **Signature and watermark removal** cleans model output before it is stored or written.
- **Smart caching** reuses exact, prefix, and semantically similar requests where safe.
- **AST skeletons and tool pruning** keep large codebases and local models within their context windows.
- **Provider prompt caching** uses stable JSON and Anthropic cache breakpoints where available.
- **Per-turn token ledger** reports prompt, completion, reasoning, cached, and cache-write tokens alongside cost or allowance source.

The savings target is **up to 40–70% of compressible input**, not a fixed guarantee. The UI reports measured savings rather than an optimistic marketing number.

### Autonomous coding tools

Mugil IDE ships with a focused set of workspace tools:

| Category | Tools |
| --- | --- |
| Inspection and AST | `read_file`, `read_symbol`, `read_skeleton`, `search_code`, `list_files`, `codegraph`, `read_blob` |
| Editing | `edit_file`, `apply_patch`, `write_file` |
| Execution | `run_command` with process-group timeouts and output filtering |
| Swarms | `task` for scoped subagents |
| External and media | `generate_image`, `webfetch`, `websearch`, MCP tools |

Every tool call respects the active permission policy: **Act** asks before dangerous actions, **Plan** is read-only, and **Turbo** runs autonomously.

### Browser IDE with real diffs and undo

- Modern View assistant transcript with streaming Markdown, responsive GFM tables, code blocks, KaTeX, and reasoning output
- collapsible grey tool-call cards (call, result, and error) that stay minimized by default
- attach PNG/JPEG/GIF/WebP images, PDF/DOCX files, and plain-text documents (`.txt`, `.md`, `.csv`, `.json`, `.log`) with chips, drag/drop, and paste; images go to vision models, while PDF/DOCX text is extracted server-side and bounded before it reaches the prompt
- xterm.js Shell terminal, with the agent’s Raw Terminal available as an optional fallback
- live split-pane diff viewer
- hunk-by-hunk review and reversion
- byte-exact undo for text and binary assets
- interactive step debugger for tool calls
- in-IDE **Browser** pane that mirrors the agent's Chrome/Edge page after each browser action, with a manual URL bar, diagnostics, and an “Open externally” button
- built-in CDP browser automation with **autoclick** (targeted repeat and autonomous crawl) and workspace-contained **screenshots**, plus a curated **Playwright E2E** skill in the gallery for full test suites
- long-lived dev servers start with `run_command {background:true}` (returns a PID immediately), so the agent can open and test them without blocking on the server’s output pipe
- session history, named sessions, and resume
- remote device streaming over LAN with a QR code

### Model Context Protocol (MCP)

Mugil IDE can consume external MCP servers as tools and can run as an MCP server for other clients:

```bash
# Run Mugil IDE as an MCP server
mugil-ide-mcp
```

MCP schemas are loaded lazily to avoid paying thousands of tokens of schema overhead on every turn.

---

## Local AI and hybrid routing

Mugil IDE treats local models as first-class providers, not a fallback.

### Built-in `llama.cpp`

- pinned upstream runtime with checksum verification
- automatic OS/architecture selection
- CPU and GPU execution
- curated GGUF catalog plus custom model import
- lifecycle commands: `status`, `download`, `start`, `stop`, `import`
- browser-based model manager with download progress and disk usage

### External local daemons

- **Ollama** at `http://localhost:11434/v1`
- **LM Studio** at `http://localhost:1234/v1`
- any OpenAI-compatible local endpoint via `LOCAL_BASE_URL`

### Hybrid local coder + cloud auditor

Use a small local model for fast exploration, AST summaries, and draft edits; hand architectural reviews, large refactors, or ambiguous failures to a stronger cloud model. Tool pruning and context budgeting adapt automatically for small local context windows.

---

## Supported providers and protocols

| Provider | Notes |
| --- | --- |
| **OpenCode Go** | `/inference/go`; plan-aware routing, usage and allowance tracking, native Responses/Messages/Chat support |
| **OpenCode Zen** | pay-as-you-go endpoint with automatic Go fallback handling |
| **OpenRouter** | reasoning effort, provider routing requirements, typed errors, `Retry-After` handling, GitHub attribution |
| **OpenAI** | Chat Completions and Responses-style models |
| **Anthropic** | native Messages client with thinking budgets |
| **Vercel AI Gateway** | namespaced model IDs and real provider pricing |
| **Cloudflare Workers AI** | direct API and AI Gateway paths |
| **Together AI** | OpenAI-compatible models and reasoning |
| **llama.cpp** | built-in local runtime |
| **Ollama / LM Studio** | auto-detected local daemons |
| **Custom local** | any OpenAI-compatible `LOCAL_BASE_URL` |

Protocol selection follows the live model catalog where available: Chat Completions, Anthropic Messages, or OpenAI Responses. That means GPT/Grok-style models are not forced through a chat-completions translation when their native protocol is available.

---

## Security and privacy

Mugil IDE is built for local-first use:

- **Post-quantum session authority & IDs.** Session tokens (`pq1_`), workspace tags, and entity IDs (attachments, turns, blobs, debugger breakpoints, and screenshots) use native **ML-KEM-768** (FIPS 203), **ML-DSA-65** (FIPS 204), and **SHAKE256** (FIPS 202) when supported by Node/OpenSSL, with zero-dependency 256-bit CSPRNG + SHAKE256/SHA3-512 fallback on Node 20–23.
- **No telemetry.** The IDE does not phone home.
- **In-memory secret vault.** Detected credentials are replaced with `[MUGIL_SECRET_TYPE_N]` tokens. Real values stay in process memory and are never written to session files, cache, logs, or webhooks.
- **Known-key registry.** Configured provider keys are registered as exact known secrets at startup and on reconfiguration.
- **Local-only default.** With `MUGIL_IDE_SECRET_POLICY=local-only`, a secret-bearing turn requires a local provider client. If the active client is remote, Mugil IDE pauses before sending and offers **Continue this turn with masked secrets**, **Always allow masked secrets this session**, or cancel. Cancel sends nothing; continuing sends only the vault placeholders.
- **Explicit redact mode.** Set `MUGIL_IDE_SECRET_POLICY=redact` if you want to send vault placeholders to a cloud model.
- **Outbound guard.** Media prompts, web search, `webfetch`, remote MCP calls, webhooks, provider headers, and provider request bodies are sanitized before egress.
- **Provider keys are credentials, not context.** A provider key is sent only in its own authorization header; it is never placed in model-visible content.

Read the full threat model in [SECURITY.md](SECURITY.md) and [docs/security/architecture.md](docs/security/architecture.md).

---

## How token savings work

Mugil IDE reduces cost in four places:

1. **Before the model:** prompt refinement, deduplication, history compaction, and AST/tool-schema pruning.
2. **Around the model:** exact, prefix, and semantic caching where a request is safe to reuse.
3. **After the model:** removal of signatures, disclaimers, and duplicate formatting before storage.
4. **Across providers:** prompt caching, cache-aware token accounting, and fail-fast handling of quota or entitlement errors so fallback chains do not burn tokens.

The result is not “free tokens.” It is **less waste per turn**, with a visible ledger so you can see what was sent, what was cached, and what it cost.

---

## Compatibility

### Operating systems and binaries

| Platform | Artifact |
| --- | --- |
| Windows x64 | `mugil-ide-windows-x64.exe` |
| Linux x64 | `mugil-ide-linux-x64.tar.gz` |
| Linux arm64 | `mugil-ide-linux-arm64.tar.gz` |
| Debian/Ubuntu x64 | `mugil-ide-linux-amd64.deb` |
| macOS Apple Silicon | `mugil-ide-darwin-arm64.tar.gz` |
| macOS Intel | `mugil-ide-darwin-x64.tar.gz` |

### Development and CI

- Node.js **20** and **22** in CI
- TypeScript 5.x
- Linux CI runners
- Windows/macOS/Linux binary compilation through GitHub Actions

### Browser

A modern desktop or mobile browser with WebSocket support. The UI is served locally and assets are vendored, so it works without a CDN.

---

## Configuration

Settings can be changed in the Web UI or in `~/.config/mugil-ide/.env`.

| Variable | Default | Purpose |
| --- | --- | --- |
| `AI_PROVIDER` | auto-detected | `opencode`, `openrouter`, `openai`, `anthropic`, `vercel`, `cloudflare`, `together`, `ollama`, `lmstudio`, `llamacpp`, or `local` |
| `OPENCODE_API_KEY` | — | OpenCode Go or Zen API key |
| `OPENCODE_BASE_URL` | auto | Optional explicit OpenCode base URL |
| `OPENROUTER_API_KEY` | — | OpenRouter API key |
| `OPENAI_API_KEY` | — | OpenAI API key |
| `ANTHROPIC_API_KEY` | — | Anthropic API key |
| `VERCEL_API_KEY` | — | Vercel AI Gateway key (`AI_GATEWAY_API_KEY` also accepted) |
| `CLOUDFLARE_API_KEY` | — | Cloudflare Workers AI key |
| `TOGETHER_API_KEY` | — | Together AI key |
| `OLLAMA_BASE_URL` | `http://localhost:11434/v1` | Ollama endpoint |
| `LMSTUDIO_BASE_URL` | `http://localhost:1234/v1` | LM Studio endpoint |
| `LLAMACPP_BASE_URL` | `http://127.0.0.1:8080/v1` | Built-in llama.cpp endpoint |
| `LOCAL_BASE_URL` | `http://localhost:8000/v1` | Generic local OpenAI-compatible endpoint |
| `MUGIL_IDE_MODEL` | provider default | Preferred model ID |
| `MUGIL_IDE_TOKEN_LIMIT` | `64000` | Context budget for multi-turn history |
| `MUGIL_IDE_MAX_OUTPUT_TOKENS` | `32768` | Maximum generation ceiling |
| `MUGIL_IDE_HISTORY_BUDGET` | `64000` | History token budget |
| `MUGIL_IDE_MAX_TURNS` | `100` | Turns kept before compaction |
| `MUGIL_IDE_MODE` | `act` | Default workflow: `act` (confirm changes) or `plan` (read-only) |
| `MUGIL_IDE_PROVIDER_V2` | `1` | Enable Provider Core v2 clients and native protocol adapters |
| `MUGIL_IDE_SECRET_POLICY` | `local-only` | `local-only` or `redact` |
| `MUGIL_IDE_LOCAL_ENDPOINTS` | `loopback` | `loopback` or `private-lan` |
| `MUGIL_IDE_SKILLS_DIR` | `~/.config/mugil-ide/skills` | Global skills directory |
| `MUGIL_IDE_IMAGE_MODEL` | `bfl/flux-2-klein-4b` | Default image model for Vercel AI Gateway |

See the Web UI setup dialog and [CONTRIBUTING.md](CONTRIBUTING.md) for the complete development configuration.

---

## CLI and MCP

```bash
# Start the browser IDE
mugil-ide

# One-shot headless prompt
mugil-ide run "Write a binary search in TypeScript"

# Specific model and thinking level
mugil-ide run -m deepseek-v4.1-flash -t high "Refactor auth middleware"

# JSON output with token accounting
mugil-ide run --json "Explain this stack trace"

# Generate project documentation
mugil-ide docs . -o DOCUMENTATION.md

# Local llama.cpp lifecycle
mugil-ide llamacpp status
mugil-ide llamacpp download qwen2.5-coder-1.5b
mugil-ide llamacpp start
mugil-ide llamacpp stop

# Run the MCP server
mugil-ide-mcp
```

---

## What is new in v0.9.1

**v0.9.1 is the current patch release.** It makes OpenCode provider names API-sourced: the workspace-scoped Console models API returns the actual provider display name, which now flows into model pickers, Coder + Critic selectors, model cards, and Accounts & Keys instead of fixed “OpenCode Go” / “OpenCode Zen” labels. Fixed names remain offline fallbacks only. Standalone binaries built from this tag report `0.9.1`.

v0.9.1 also includes the full v0.9.0 feature set: **Coder + Critic**, a single-transcript pair workflow with bounded reviews, theme-aware role colours, CRT colourways, a prominent agent activity bar, accurate pricing provenance, truthful model self-identification, clipboard image handling, and Windows firewall permission guidance.

### Coder + Critic in one conversation

- The session setup modal (and the Workflow button in the chat header) offers **Single model chat** or **Coder + Critic**. Pick a Coder model for code and documentation and a Critic model for planning and/or review.
- Everything renders chronologically in **one scrollable transcript** — no split panes, tabs, or stacked role views on mobile. The Critic runs read-only in plan mode; the Coder runs in act mode. User, Coder, and Critic blocks and the active chat tab use distinct role accents that follow the active theme.
- **Review cycles** default to 3 (slider 1–5). A cycle is one Coder turn followed by one Critic review. A `PASS` verdict finishes early; at the limit the workflow pauses **before another model call** and offers **Continue for one cycle**, **Accept coder’s result**, or **Stop**. The slider can raise the limit before continuing, and accepting lists unresolved objections in the result.
- Paused decisions persist per workspace across a browser reload. The Critic must end a review with `REVIEW_VERDICT: PASS` or `REVIEW_VERDICT: CHANGES_REQUIRED`; unclear verdicts pause immediately instead of spending more cycles.

### Agent activity bar

A pinned bar above the conversation shows the active role/model, current activity, elapsed time, cycle count, and a Stop button. It shows distinct states for Coder working, Critic planning/reviewing, waiting for approval or an answer, paused decisions, failure, and reconnecting. It respects `prefers-reduced-motion` and uses `role="status"` without announcing the timer every second.

### Themes and CRT colourways

- Role accents are semantic tokens (`--role-user`, `--role-coder`, `--role-critic`) defined for GitHub Dark, Day, Nord, OLED, Dracula, Cyberpunk, and every CRT colourway.
- CRT now includes **Phosphor Green**, **Amber**, **Ice Cyan**, and **Monochrome White**. Each has its own terminal palette, glow, scanline tint, and role accents. Monochrome relies on border patterns and labels as well as brightness, and forced-colours mode keeps explicit borders.
- Existing `crt` preferences keep working as Phosphor Green.

### Pricing, identity, and images

- **Pricing provenance:** each model can carry `pricing.source` (`provider_api`, `catalog`, `override`, `local`, `unknown`), observation time, developer, and image capability. Missing prices stay unknown rather than `$0`; OpenRouter decimal per-token prices are converted without inventing cache rates. The model picker shows the source and has **Refresh lists & prices** (`/api/models?refresh=1`). Cloud catalogues are listed only for providers whose API key is configured; vendors without keys (including OpenRouter without `OPENROUTER_API_KEY`) are omitted from every model selector instead of appearing as runnable options. Provider display names come from the provider API when it exposes one (for example OpenCode’s workspace-scoped Console models API); fixed labels are only offline fallbacks.
- **Identity:** every turn (including subagents and both workflow roles) gets a runtime identity block naming the active model, serving provider, developer when verified, and role. Models are no longer told blanket claims such as “not developed by Anthropic”; unknown developers must be described as unverified.
- **Clipboard images:** paste accepts clipboard `files` and `items`; PNG screenshots are resized losslessly rather than converted to lossy JPEG. Coder + Critic warns before sending images when a selected role is not marked image-capable.

### Windows network access

Stream Session checks whether the server is LAN-bound and reports the active Windows network category and firewall rule state. On the host machine, **Allow on Private networks…** explains the scope and requests Windows administrator approval; the resulting inbound rule is app-scoped like a ufw application allow: TCP for the actual Mugil executable (`process.execPath`, so the portable Bun exe), the Private profile, and LocalSubnet only. It keeps working across the server’s random session ports without another UAC prompt. The firewall mutation endpoint is loopback-only and requires a custom host-action header. Public networks are never enabled automatically, and non-Windows platforms receive diagnostics plus a manual command.

### Earlier v0.8.x highlights

### Workspace isolation

- **Cache scope follows the turn:** lookups and stores are pinned to the workspace that started the request, even if the process directory changes while a turn is in flight. A versioned cache scope invalidates entries written by older builds.
- **Sessions stay in their workspace:** autosave writes to the previous workspace before switching directories; session files carry a workspace identity; mismatched or legacy auto-resume files are rejected instead of restoring another project’s history.
- **No mid-turn switches:** switching workspaces while a turn is running is rejected, so tools, cache, and session state stay pinned to one project.
- **No stale UI or attachments:** workspace changes clear the transcript, turn chips, tool cards, thinking state, and pending attachment chips. Attachment descriptors are bound to the workspace that uploaded them.
- **Background digests are scoped:** background compaction summaries are only reused in the workspace that produced them.

### Resumable secret detection (pre-turn & mid-turn)

- A secret-bearing prompt — or a secret surfacing **mid-turn** inside tool output or conversation history — routed to a remote provider no longer fails abruptly with a hard `SecretLeakError`.
- Both pre-turn and mid-turn pauses offer **Continue this turn with masked secrets**, **Always allow masked secrets this session**, or **Cancel and switch model** over WebSocket/Browser IDE and the terminal, and **resume the turn automatically on consent**.
- Continuing sends only `[MUGIL_SECRET_...]` placeholders; real values stay in the local vault. Cancelling sends nothing, keeps the session usable, and returns to the prompt.
- One-turn consent restores the default `local-only` policy afterward; the session-wide option opts into masked continuation until it is changed.
- The duplicate browser confirm dialog is gone, and secrets inside attached document text follow the same flow.

### Modern View and chat rendering

- **marked 18.4.0** replaces marked 12, using a dedicated `marked.Marked` instance and token-based renderer overrides.
- Real **GFM tables**, headings, lists, links, code blocks, KaTeX math, and reasoning output render in the assistant transcript; tables and long code scroll inside their own containers instead of widening the page.
- Responsive chat from **320 px to 1920 px**, readable `--font-scale` sizing, no inherited `white-space: pre-wrap`, and sticky-bottom scrolling with a "new output" pill when you scroll back.
- On `turn_complete`, the final assistant bubble is replaced with the **raw model response** and re-rendered, so terminal box-drawing tables cannot leak into the transcript.
- Tool calls, results, and errors render as **collapsed grey cards** with the tool name, argument summary, and expandable result body.
- The Shell keeps xterm.js; **Raw Terminal** is lazy-initialized and replayed from a capped buffer only when selected.

### Attachments (Phases A + B)

- **📎 attach, drag/drop, and paste** in the prompt box, with removable preview chips, upload/error states, and image thumbnails.
- **Images:** PNG, JPEG, GIF, and WebP. Large images downscale to 1600 px in the browser and are sent as vision content blocks to OpenAI, Anthropic, and Responses-compatible models.
- **Documents:** PDF, DOCX, `.txt`, `.md`, `.csv`, `.json`, and `.log`. PDF/DOCX text is extracted server-side with Mammoth and `pdf-parse`; PDFs are capped at 80 pages and 200k characters, and the text still passes through the prompt-context budget with its workspace path exposed for `read_file`.
- **Safety:** magic-byte validation for images/PDF/DOCX, path-traversal checks, a 20 MB office-file cap, ZIP64/decompressed-size guards, 10 files per prompt, 25 MB per file, and 7-day pruning under `.mugil/attachments/`.
- Image requests bypass the prompt-only cache, so two different screenshots can never reuse one answer.

### Browser and release polish

- Modern View HTML and vendored assets send `Cache-Control: no-cache` and carry cache-busted URLs, so a restart cannot leave an old renderer in the tab.
- The chat layout, attachment chips, and tool-call cards stay inside the viewport on desktop, tablet, and mobile widths.

### Quality gate

- **884 tests** across core, CLI, docs, and MCP, including Coder + Critic plan/review orchestration, review-limit continuation, accept-with-objections, unclear-verdict pause, reload persistence, missing-key preflight, API-sourced provider names, pricing provenance and no-fabrication rules, firewall loopback/rule-scope safeguards, and the existing secret-pause, attachment, cache, workspace-isolation, and browser coverage.
- Real-browser smoke covers Modern View rendering, responsive layout, tool cards, restored-session table correction, and image/document attachment uploads.
- `npm run build`, `npm run typecheck`, `npm run lint`, and the secret guard all pass.

See [CHANGELOG.md](CHANGELOG.md) and the [v0.9.1 release](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.9.1) for the complete list.

---

## FAQ

### What is Mugil IDE?

Mugil IDE is an open-source AI coding agent and browser IDE. It combines a tool-driven coding loop, token-efficient context handling, local LLM support, and a privacy-focused secret boundary.

### Is Mugil IDE free and open source?

Yes. The project is MIT-licensed. You can use it with your own provider keys, local models, or a mix of both.

### Does it work fully offline?

Yes, with the built-in `llama.cpp` runtime or a local Ollama/LM Studio server. No cloud key is required for local-only operation.

### Which local models are supported?

Any GGUF model supported by the bundled `llama.cpp` runtime, plus models served by Ollama, LM Studio, or another OpenAI-compatible local endpoint.

### Does it work with OpenCode Go or OpenRouter?

Yes. OpenCode Go and Zen use plan-aware routing and usage tracking; OpenRouter supports reasoning effort, provider routing requirements, and typed error handling.

### How does token saving work?

Mugil IDE reduces prompt filler, compresses noisy tool output, prunes unnecessary tool schemas, uses AST skeletons, and caches safe repeated work. The UI reports measured savings rather than a fixed promise.

### Are my secrets sent to the cloud?

Not in cleartext. Detected secrets are vaulted as local placeholders. With the default `MUGIL_IDE_SECRET_POLICY=local-only`, a secret-bearing turn is refused if the active provider is remote. `redact` mode explicitly allows placeholders to reach a cloud model.

### Is Mugil IDE a VS Code extension?

No. It is a browser-first IDE served by a local Node process, with standalone binaries for Windows, macOS, and Linux. It is not an Electron/Tauri desktop wrapper or a VS Code extension.

### How is it different from a typical AI coding assistant?

It focuses on **token economics, local-first operation, explicit tool permissions, and local-only secret handling**, rather than only chat completion. The agent can run tools, show diffs, and undo changes, while the provider layer is open to multiple clouds and local runtimes.

### Does it collect telemetry?

No. The IDE does not send usage telemetry.

---

## Contributing

Contributions are welcome. Before opening a pull request:

```bash
npm install
npm run typecheck
npm run lint
npm test
node scripts/guard-secrets.mjs
```

Read [CONTRIBUTING.md](CONTRIBUTING.md) for architecture, test conventions, and opt-in live provider smoke tests. Report security issues according to [SECURITY.md](SECURITY.md).

---

## License and attributions

Mugil IDE is released under the [MIT License](LICENSE).

It builds on the ideas and work of the open-source community, including Caveman, RTK, Ponytail, Avoid AI Writing, Watermarks Remover, CodeGraph, and OpenCode. [ATTRIBUTIONS.md](ATTRIBUTIONS.md) credits those concepts and the bundled libraries; [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) reproduces the license texts for the production dependencies and the Bun runtime embedded in standalone binaries. The MIT license texts for vendored marked, KaTeX, and xterm.js assets are also shipped next to those assets in `dist/vendor/`.

<div align="center">

**Built for developers who want capable AI coding without giving up cost control, local models, or privacy.**

[GitHub](https://github.com/auarunkumar1/mugil-ide) · [Releases](https://github.com/auarunkumar1/mugil-ide/releases) · [Issues](https://github.com/auarunkumar1/mugil-ide/issues) · [Security](SECURITY.md)

</div>
