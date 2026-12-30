<div align="center">

# Mugil IDE — Coder + Critic AI Coding Agent, Local-First Browser IDE & MCP Harness

### An open-source AI coding agent with a built-in Coder + Critic orchestrator, local LLM support, MCP tools, and up to 40–70% lower token costs on compressible work.

[![GitHub Release](https://img.shields.io/github/v/release/auarunkumar1/mugil-ide?label=release&color=1f6feb&style=flat-square)](https://github.com/auarunkumar1/mugil-ide/releases)
[![CI](https://github.com/auarunkumar1/mugil-ide/actions/workflows/ci.yml/badge.svg)](https://github.com/auarunkumar1/mugil-ide/actions/workflows/ci.yml)
[![Tests: 932 Passing](https://img.shields.io/badge/tests-932%20passing-3fb950.svg?style=flat-square)](https://github.com/auarunkumar1/mugil-ide)
[![Coder + Critic Orchestrator](https://img.shields.io/badge/new-Coder%20%2B%20Critic%20orchestrator-2dd4bf.svg?style=flat-square)](#coder--critic-orchestrator)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg?style=flat-square)](LICENSE)
[![Platforms: Windows · macOS · Linux · Android](https://img.shields.io/badge/platforms-Windows%20%7C%20macOS%20%7C%20Linux%20%7C%20Android-brightgreen.svg?style=flat-square)](https://github.com/auarunkumar1/mugil-ide/releases)
[![Node: 20 | 22 | 24](https://img.shields.io/badge/node-20%20%7C%2022%20%7C%2024-339933.svg?style=flat-square)](https://nodejs.org/)
[![Local AI](https://img.shields.io/badge/local%20AI-llama.cpp%20%7C%20Ollama%20%7C%20LM%20Studio-8957e5.svg?style=flat-square)](#local-ai-and-hybrid-routing)
[![MCP](https://img.shields.io/badge/MCP-client%20%26%20server-blueviolet.svg?style=flat-square)](#model-context-protocol-mcp)
[![Telemetry: none](https://img.shields.io/badge/telemetry-none-2ea043.svg?style=flat-square)](#security-and-privacy)

<br />
<br />

<img src="docs/assets/mugil-ide-hero-ui.png" alt="Mugil IDE for Desktop and Android: unified Concept B logo, Mugil Teal theme, single chronological Coder + Critic transcript, high-contrast controls, and local-first token efficiency" width="100%" />

<br />

<img src="docs/assets/mugil-ide-hero-features.png" alt="Mugil IDE key features: standalone Mugil for Android (~52 MB split APK with embedded Node 24), Coder + Critic orchestrator, cache-aware prompt layering, anchored compaction v2, read ledger and repo map, any OpenAI-compatible provider, and portable binaries for Windows, Linux, macOS and Android" width="100%" />

<br />

### Mugil for Android — Standalone App (~52 MB Split APK)

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/android-launch.png" alt="Mugil for Android launch screen" width="210" /><br /><sub><b>Launch screen</b> — Concept B mark</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-chat.png" alt="Mugil for Android chat and tool card" width="210" /><br /><sub><b>Chat &amp; tools</b> — streaming &amp; code copy</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-files.png" alt="Mugil for Android Files pane" width="210" /><br /><sub><b>Files pane</b> — browse, edit &amp; import</sub></td>
  </tr>
  <tr>
    <td align="center" width="33%"><img src="docs/assets/android-changes.png" alt="Mugil for Android Changes diff pane" width="210" /><br /><sub><b>Changes pane</b> — diffs, revert &amp; undo</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-tokens.png" alt="Mugil for Android Token usage sheet" width="210" /><br /><sub><b>Token ring</b> — cache hits &amp; savings</sub></td>
    <td align="center" width="33%"><img src="docs/assets/android-providers.png" alt="Mugil for Android API keys and Custom provider" width="210" /><br /><sub><b>Providers</b> — Custom Base URL first</sub></td>
  </tr>
</table>

<sub><a href="docs/android-release-v0.11.2.md">Read the Mugil for Android v0.11.2 write-up →</a> &nbsp;·&nbsp; <a href="https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.2">Download APK (arm64-v8a, 52.5 MB) →</a></sub>

</div>

**Mugil IDE** is an open-source AI coding agent, local-first browser IDE, and complete agent harness. It reads, edits, tests, and debugs real repositories through a tool-driven loop — while a token-efficiency pipeline trims prompts, compresses noisy tool output, caches repeated work, and keeps an honest per-turn ledger of what you spend.

**New in v0.11.2 — Mugil for Android, unified brand & Mugil Teal UI:** standalone Capacitor 9 Android app with an embedded Node 24 runtime (`mugil-ide-v0.11.2-android-arm64-v8a.apk`, **52.51 MB**, down from 381.9 MB), unified Concept B logo across desktop (`mugil.ico` + `/favicon.ico`), Linux `.deb`, web/PWA, and Android adaptive/monochrome icons, **Mugil Teal** as the default desktop theme matching Android, improved Send button contrast, and Custom OpenAI-compatible Base URL support on both platforms. **v0.11.x** also brings cache-aware prompt layering, anchored compaction v2, a read ledger that stops repeated code reads, a persistent repo map and outline index, parallel read-only tool calls, memoised token counting, a rebuilt mobile prompt composer, and a Token Efficiency panel. **Coder + Critic** (from v0.9.0) remains included.

Mugil is built for **cloud-model capability without cloud-only assumptions**. Run fully offline with built-in `llama.cpp`, connect Ollama or LM Studio, or route to OpenCode Go/Zen, OpenRouter, OpenAI, Anthropic, Vercel AI Gateway, Cloudflare, or Together — only providers with configured keys appear in model lists. The same browser IDE, tools, permissions, diffs, MCP client/server, and fail-closed secret protection apply in every mode. Portable Windows, Linux, and macOS binaries are compiled with Bun and published with checksums.

> **New in v0.11.2:** standalone Android APKs (~52 MB) · unified Concept B logo (`mugil.ico` + Android adaptive icons + dark splash) · **Mugil Teal** default desktop theme &amp; teal accents · Custom OpenAI-compatible Base URL · [Android write-up](docs/android-release-v0.11.2.md) · [full changelog](CHANGELOG.md)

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
- [What is new in v0.11.1](#what-is-new-in-v0111)
- [What is new in v0.11.0](#what-is-new-in-v0110)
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
| **Interface** | Browser-based IDE + CLI + standalone portable Bun binaries + Android APK + MCP |
| **Platforms** | Windows x64, Linux x64/arm64, macOS arm64/x64, Android (`arm64-v8a`, `armeabi-v7a`) |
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
# Linux (x64) — release artifact names include the version tag (v0.11.1 here)
tar -xzf mugil-ide-v0.11.1-linux-x64.tar.gz
./mugil-ide-v0.11.1-linux-x64 --version   # prints 0.11.1

# macOS (Apple Silicon)
tar -xzf mugil-ide-v0.11.1-darwin-arm64.tar.gz
./mugil-ide-v0.11.1-darwin-arm64 --version

# Windows (PowerShell)
.\mugil-ide-v0.11.1-windows-x64.exe --version
```

Available artifacts are portable Bun-compiled executables for Windows x64, Linux x64, Linux arm64, macOS arm64, and macOS x64, plus a Debian package and `SHA256SUMS.txt`. Artifact file names include the release version tag (`mugil-ide-v<version>-<platform>`); `--version` prints the numeric version without the leading `v`. No Node.js runtime is required for these binaries. On Windows, Stream Session can request an app-scoped Windows Firewall rule after UAC approval (TCP for the portable exe, Private profile and LocalSubnet only); Linux and macOS packages include CLI guidance for the equivalent host firewall allowance.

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

### Option 5 — Mugil for Android (standalone app)

The `mobile/` project packages the same agent core, token pipeline and server with an embedded Node 24 runtime and a focused Android UI served at `/m`:

- Chat-first interface with collapsible **Files** and **Changes** panes, a prominent **token counter** with ledger, **skill gallery**, **model browser**, and friendly **API-key** setup. The desktop web UI has the same provider setup: a **Custom provider** (any OpenAI-compatible Base URL, optional key, optional model ID, including LAN endpoints) plus a Base URL override on every built-in provider (official domains/subdomains or a loopback proxy).
- Multiple projects with a clearly displayed **working directory**. Choose **Limited access** (system file picker, private app storage — no permissions) or **All files access** (optional; projects live directly in `Documents/Mugil` on shared storage).
- Standalone with your own provider key; Git sync to a PC is planned for a follow-up. Source, releases and issues: <https://github.com/auarunkumar1/mugil-ide>.

Download **`mugil-ide-v0.11.2-android-arm64-v8a.apk`** (**52.51 MB**, or `armeabi-v7a` **51.26 MB** for 32-bit devices) directly from the [`v0.11.2` GitHub Release](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.2), or build locally from source:

```bash
npm install && npm install --prefix mobile
npm run android:sync
npm --prefix mobile run build:debug
adb install -r mobile/android/app/build/outputs/apk/debug/app-arm64-v8a-debug.apk
```

See [`docs/android-release-v0.11.2.md`](docs/android-release-v0.11.2.md) for screenshots and release notes, and [`mobile/README.md`](mobile/README.md) for architecture, permission details and device test notes.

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

Artifact names include the release tag (`<tag>` is e.g. `v0.11.1`); archives contain a binary with the same versioned name.

| Platform | Artifact (v0.11.1) |
| --- | --- |
| Windows x64 | `mugil-ide-v0.11.1-windows-x64.exe` |
| Linux x64 | `mugil-ide-v0.11.1-linux-x64.tar.gz` (contains `mugil-ide-v0.11.1-linux-x64`) |
| Linux arm64 | `mugil-ide-v0.11.1-linux-arm64.tar.gz` (contains `mugil-ide-v0.11.1-linux-arm64`) |
| Debian/Ubuntu x64 | `mugil-ide-v0.11.1-linux-amd64.deb` (installs `/usr/local/bin/mugil-ide`) |
| macOS Apple Silicon | `mugil-ide-v0.11.1-darwin-arm64.tar.gz` (contains `mugil-ide-v0.11.1-darwin-arm64`) |
| macOS Intel | `mugil-ide-v0.11.1-darwin-x64.tar.gz` (contains `mugil-ide-v0.11.1-darwin-x64`) |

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
| `MUGIL_IDE_CACHE_LAYOUT` | `1` | Cache-aware prompt layers: three stable system layers (mode, workspace-stable bundle, runtime identity) carry provider cache breakpoints; volatile env/triggered skills/repo-map refresh notes ride in the final user message (`0` disables) |
| `MUGIL_IDE_SEMANTIC_CACHE` | `0` | `1` enables embedding-similarity (semantic) response-cache hits for non-tool, non-image Q&A turns; off by default so no embeddings are computed or queried |
| `MUGIL_IDE_COMPACTION_V2` | `1` | Anchored checkpoint compaction for the tool loop (`0` restores the legacy step digest) |
| `MUGIL_IDE_COMPACTION_MODEL` | auto | Summariser model for compaction v2 checkpoints; `off`/`none` keeps the deterministic checkpoint only |
| `MUGIL_IDE_COMPACTION_SUMMARIZER` | `1` | `0` disables the summariser LLM call while keeping compaction v2 |
| `MUGIL_IDE_REPO_MAP` | `1` | Inject the compact ranked repo map into the cached prompt prefix, pinned per session/workspace; edits send a compact runtime-context refresh note and `/reindex` repins (`0` disables) |
| `MUGIL_IDE_READ_LEDGER` | `1` | Per-session read ledger: repeated reads of unchanged ranges return short stubs (`0` disables) |
| `MUGIL_IDE_OUTLINE_INDEX` | `1` | Persistent content-hash outline index under the cache directory (`0` disables) |
| `MUGIL_IDE_PARALLEL_TOOLS` | `1` | Run contiguous read-only tool calls concurrently (batch ≤ 6); mutating/approval tools stay serial (`0` disables) |
| `MUGIL_IDE_WS_COALESCE` | `1` | Per-client batch of plain `agent_data` chunks into ~40 ms / 8 KB WebSocket frames for clients that opt in with `stream_coalesce`; legacy clients keep one frame per write (`0` sends every chunk immediately) |
| `MUGIL_IDE_CACHE_DIR` | `~/.cache/mugil-ide` | Cache directory (outline index, file cache backend) |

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

## What is new in v0.11.1

**v0.11.1 is a cache and streaming correctness release.** Standalone binaries built from this tag report `0.11.1`, and release artifact file names now include the version tag (for example `mugil-ide-v0.11.1-linux-x64.tar.gz`).

### Fixes

- **Semantic response cache is truly opt-in:** `MUGIL_IDE_SEMANTIC_CACHE=1` enables embedding-similarity hits; with the default (`0`) the semantic layer is skipped and no embeddings are computed or queried. Exact and partial prefix hits are unchanged.
- **Session-pinned repo map:** the repo map is built once per session/workspace and kept byte-identical in the cached prompt prefix — no per-turn filesystem scan and no prefix invalidation after edits. When the code graph changes, a compact refresh note travels in the volatile runtime context; `/reindex` repins the layer on demand.
- **Anthropic four-breakpoint budget:** the runtime system prompt is emitted as three cacheable layers (mode instruction, workspace-stable bundle of conventions/repo map/skills index, runtime identity last), so all three plus the last tool definition carry `cache_control` without dropping a marker.
- **Per-client stream coalescing:** `stream_coalesce` is applied per WebSocket — opted-in clients receive coalesced `agent_data` frames while legacy clients keep one frame per write; control chunks flush buffered text first and order is preserved. The v0.11.0 follow-up that sends the final `status` before `turn_complete` is included in this release.

**Quality gate:** 932 tests pass (core 769, CLI 144, docs 10, MCP 9), alongside `build`, `typecheck`, `lint`, the secret guard, `notices:check`, `bench:tokens`, and the composer/Modern View browser smokes.

See [CHANGELOG.md](CHANGELOG.md) and the [v0.11.1 release](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.1) for details.

## What is new in v0.11.0

**v0.11.0 is the token-efficiency release.** It cuts repeated context cost on both sides of the provider call — fewer tokens sent, fewer provider round-trips, and no codebase re-reading — and rebuilds the mobile prompt composer. Standalone binaries built from this tag report `0.11.0`.

### Cache-aware prompt layering and provider caching

- Stable system layers — mode instruction, workspace conventions (`AGENTS.md`/`CLAUDE.md`), repo map, skills index, runtime identity — are rendered once and carry provider cache breakpoints (Anthropic `cache_control` per layer, OpenAI Chat/Responses `prompt_cache_key` derived from the stable prefix hash), so an unchanged prefix stays cached across turns.
- Volatile context (today's date, workspace listing, prompt-triggered skill bodies) travels in the final user message as `<runtime_context>` and never invalidates the cached prefix.
- `MUGIL_IDE_CACHE_LAYOUT=0` disables the layered layout.

### Compaction v2 — anchored, mergeable, recoverable

- Replaces the truncated step digest with a structured checkpoint: Task & acceptance criteria, Constraints & preferences, Decisions & rationale, Files touched (manifest with hashes), Verified evidence, Open questions / next steps.
- Checkpoints merge across crossings (earlier decisions are append-only) and are inserted as their own message; earlier messages are never rewritten.
- Evicted tool outputs stay recoverable through `blob:<id>` handles (`read_blob` restores exact text). An optional LLM summariser (`MUGIL_IDE_COMPACTION_MODEL`) is merged over the deterministic manifest and receipts, with deterministic fallback on failure.
- `MUGIL_IDE_COMPACTION_V2=0` restores the legacy digest.

### Read ledger, repo map and persistent outline index

- **Read ledger:** repeat reads of unchanged line ranges return a compact unchanged-stub instead of re-sending the text; partially delivered ranges send only the missing lines; changed files return a bounded changed-lines summary. Compaction evicts delivered ranges so they can be re-fetched; agent edits invalidate the edited file.
- **Repo map:** a compact ranked repository outline (imports, symbols, call sites, recency; ≤3.6 KB by default) is injected into the cached prompt prefix.
- **Persistent outline index:** symbol outlines are cached by content hash under `~/.cache/mugil-ide/outline-index.json` with a stat-gated fast path, LRU bound and corrupt-file recovery.

### Performance

- **Token counting** is memoised (content-keyed LRU, 4,096 entries; stats shown in the efficiency panel).
- **Parallel read-only tool calls:** contiguous reads/searches run concurrently in batches of up to 6; mutating, approval-gated and step-debugged calls stay serial and results append in the model's original call order.
- **Streaming:** streamed assistant Markdown renders on animation frames with adaptive throttling for long answers; plain `agent_data` chunks are coalesced into ~40 ms / 8 KB WebSocket frames for the browser UI (opt-in; control frames such as tool cards and thinking markers still go out immediately).
- **Browser frames** are muted while the Browser pane is hidden.
- **Delivery:** HTML and vendor assets carry `ETag`/304 and cached gzip; `/api/diffs` patches are LRU-cached by content hash.

### Mobile composer, Token Efficiency panel and static cache assets

- **Mobile prompt composer rebuilt:** one-row auto-growing textarea (44 px minimum, capped at 35vh/220 px then scrolls internally), single action bar with inline SVG attach/send/stop buttons (≥44×44 px), 16 px input font, hidden desktop hint on mobile, safe-area padding, `interactive-widget=resizes-content` viewport and IME-safe Enter handling.
- **Token Efficiency panel** (header ⚡ button, or Menu → Token Efficiency & Cache on mobile): provider prompt-cache reads/writes and hit ratio, read-ledger savings, token-memo stats, response-cache stats, the latest compaction checkpoint, and buttons to clear response, outline or all caches (`GET /api/efficiency`, `POST /api/cache/clear`).
- **Static cache assets:** a static-assets-only `/sw.js` service worker and icons speed up repeat loads (vendor assets and icons only; never HTML, `/api/*` or `/ws`). There is **no web-app manifest, install button or install prompt for now** — the app still needs the local Mugil server running, so distribution remains the Bun-compiled single binaries on the [GitHub releases page](https://github.com/auarunkumar1/mugil-ide/releases).

### Quality gate

- **922 tests** across core, CLI, docs, and MCP, including 38 new core tests for prompt layout, compaction v2, the read ledger, outline index/repo map, SmartCache indexes and the token-count memo.
- New real-browser `npm run smoke:composer` covers composer geometry at 320/360/412 px, static-cache assets, the efficiency panel, cache clearing and ETag revalidation; `npm run smoke:modern-view` still passes every Modern View path; `npm run bench:tokens` prints the deterministic token-efficiency baseline (spec in `specs/token-efficiency.md`).
- `npm run build`, `npm run typecheck`, `npm run lint`, the secret guard and `npm run notices:check` all pass.

See [CHANGELOG.md](CHANGELOG.md) and the [v0.11.2 release](https://github.com/auarunkumar1/mugil-ide/releases/tag/v0.11.2) for the complete list.

### Earlier release highlights (v0.9.x)

**v0.9.1** made OpenCode provider names API-sourced: the workspace-scoped Console models API returns the actual provider display name, which now flows into model pickers, Coder + Critic selectors, model cards, and Accounts & Keys instead of fixed “OpenCode Go” / “OpenCode Zen” labels. Fixed names remain offline fallbacks only.

v0.9.x also includes **Coder + Critic**, a single-transcript pair workflow with bounded reviews, theme-aware role colours, CRT colourways, a prominent agent activity bar, accurate pricing provenance, truthful model self-identification, clipboard image handling, and Windows firewall permission guidance.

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

- **922 tests** across core, CLI, docs, and MCP, including Coder + Critic plan/review orchestration, review-limit continuation, accept-with-objections, unclear-verdict pause, reload persistence, missing-key preflight, API-sourced provider names, pricing provenance and no-fabrication rules, firewall loopback/rule-scope safeguards, and the existing secret-pause, attachment, cache, workspace-isolation, and browser coverage.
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
