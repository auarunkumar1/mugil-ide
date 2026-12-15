# Attributions

The Mugil IDE engine is built as separate, focused modules. Several of them
implement ideas that were popularized by specific open-source projects and
authors — those are credited below, in the module header comments, and in each
module's `README.md`. Where a license is stated it is the upstream project's
own; check the linked repository for the authoritative version.

| Module | Concept | Creator / Project | Upstream | License |
| **OpenCode — Agent & Tool Patterns** | Architectural patterns for coding agents: bounded multi-turn tool loop, hunk-based `apply_patch`, `question` mid-task tool, `todowrite`/`todoread` task tracking, MCP namespacing, and permission gating models. | OpenCode (`sst/opencode`) | https://github.com/sst/opencode | MIT |
| **Caveman** | Terse, filler-free prompting — "why use many token when few token do trick" | Julius Brussee — `JuliusBrussee/caveman` (Claude Code skill cutting ~65% of output tokens; also compresses inputs) | https://github.com/JuliusBrussee/caveman | Skill: MIT; proxy/engine: BSL-1.1 |
| **RTK — Reduced Token Kernel** | Compressing redundant tool/command output and prompt context before it reaches the model | `rtk-ai/rtk` — "Rust Token Killer", a CLI proxy that compresses command output (git status/diff/log, test output, grep) for 60–90% fewer tokens | https://github.com/rtk-ai/rtk | See upstream repo |
| **Ponytail** | Output minimization — make the agent the "laziest senior dev in the room": smallest solution that works (YAGNI ladder), ~54% less code on real agentic sessions | Dietrich Gebert — `DietrichGebert/ponytail` | https://github.com/DietrichGebert/ponytail | See upstream repo |
| **Signature Remover** (prompt side) | Stripping identity preambles and message-format signatures ("You are Claude…", `Human:`/`Assistant:` markers, "As an AI language model…") | Anthropic (message format), OpenAI (ChatGPT preamble family) | https://docs.anthropic.com · https://platform.openai.com | n/a (formats) |
| **Signature Remover** (code side) | Removing AI-generated attribution headers, AI-attribution comments and invisible watermark characters from code | Community "de-AI" tooling: `conorbronsdon/avoid-ai-writing`, `wiltodelta/remove-ai-watermarks` and the clean-paste watermark strippers | https://github.com/conorbronsdon/avoid-ai-writing · https://github.com/wiltodelta/remove-ai-watermarks | See upstream repos |
| **Watermark Remover** | Stripping AI provenance watermarks from generated text — invisible Unicode carriers (zero-width chars, bidi, tag chars, exotic spaces) and vendor attribution lines; its "Layer B" (statistical token-sampling marks) is documented as a best-effort rewrite pass | Guillaume Meyer — `guillaumemeyer/watermarks-remover` (agent skill + Python scripts stripping multi-vendor AI provenance marks: Claude, Gemini/SynthID-Text, OpenAI surfaces) | https://github.com/guillaumemeyer/watermarks-remover | See upstream repo |
| **Codegraph** | Pre-built knowledge graph of a codebase — every symbol, call edge and dependency — so the agent gets the exact code it needs in one call | Colby McHenry — `colbymchenry/codegraph` | https://github.com/colbymchenry/codegraph | See upstream repo |
| **Tool Loop & Function Calling Harness** | Bounded multi-turn agentic function-calling loop with wire translation across OpenAI, Anthropic, and MCP tools | Model Context Protocol (`modelcontextprotocol/sdk`) · OpenAI Function Calling · Anthropic Tool Use | https://modelcontextprotocol.io · https://platform.openai.com · https://docs.anthropic.com | MCP: MIT |
| **MCP Client Consumption** | Consuming stdio/HTTP MCP servers as agent tools — `mcp__server__tool` namespacing, lazy per-session connection, soft failures, permission prefix rules | Model Context Protocol (`modelcontextprotocol/sdk` client: `Client`, `StdioClientTransport`, `StreamableHTTPClientTransport`) · OpenCode MCP consumption pattern | https://modelcontextprotocol.io · https://opencode.ai/docs/mcp | MCP: MIT |
| **Web Search (Exa MCP)** | The `websearch` agent tool delegates to Exa AI's hosted MCP server (`https://mcp.exa.ai/mcp`, tools `web_search_exa` / `web_fetch_exa`) — the same no-key endpoint OpenCode wires up | Exa Labs (`exa-labs/exa-mcp-server`) · OpenCode MCP config pattern | https://mcp.exa.ai/mcp · https://github.com/exa-labs/exa-mcp-server | n/a (hosted service; key optional) |
| **Agent Skills & Subagent Harness** | Modular prompt-engineering skill standards, runtime injection, and subagent delegation workflows | Anthropic Tool Use & Claude Code Skills architecture (`anthropics/anthropic-tools`, `JuliusBrussee/caveman`, `DietrichGebert/ponytail`) | https://github.com/anthropics · https://github.com/JuliusBrussee/caveman | MIT / See upstreams |
| **Agent Toolset & Session Patterns** | `apply_patch` multi-file patch edits, the `question` mid-task clarification tool, and named session save/list/resume — OpenCode's built-in tool + session patterns | OpenCode (`sst/opencode`) | https://opencode.ai/docs/tools · https://opencode.ai/docs/sessions | MIT |
| **LSP Client** | Minimal JSON-RPC-over-stdio client speaking the Language Server Protocol for `goToDefinition`/`findReferences`/`hover` via `typescript-language-server` | Microsoft LSP specification · TypeFox `typescript-language-server` | https://microsoft.github.io/language-server-protocol · https://github.com/typescript-language-server/typescript-language-server | MIT |
| **Coding-Agent Permissions & Environment Context** | Per-tool `allow`/`ask`/`deny` permission policy (incl. per-command bash patterns, plan=read-only / act=ask defaults), environment-context injection (cwd, platform, date, `AGENTS.md`/`CLAUDE.md`), usage-first tool descriptions, and `todowrite`/`todoread` task tracking | OpenCode (`sst/opencode`) · Pi agent harness (`earendil-works/pi`) — the established open-source coding-agent architectures | https://github.com/sst/opencode · https://github.com/earendil-works/pi | MIT / See upstreams |
| **Skills Harness, Subagents, History Compaction, Diagnostics & Session Resume** | Lazy-loaded `SKILL.md` skill discovery (descriptions in the prompt, bodies on demand), `task`-tool subagent delegation (explore/general modes, nested bounded loop, read-only explore policy), token-budgeted history trimming + conversation compaction, post-edit diagnostics fed back to the model, and conversation auto-save/resume | Anthropic Claude Code skills (`anthropics/anthropic-tools`) · OpenCode subagents, context management, LSP diagnostics loop, and session store (`sst/opencode`) | https://github.com/anthropics · https://github.com/sst/opencode | MIT / See upstreams |
| **Smart Cache** | Exact + semantic + partial caching; distributed backend | Redis (backend), semantic-caching pattern from OpenAI embedding docs | https://redis.io · https://platform.openai.com/docs/guides/embeddings | Redis: BSD-3 |
| **Auto Handoff** | Model routing and automatic fallback across providers | OpenRouter (unified model API) | https://openrouter.ai | n/a (service) |
| **OpenCode Zen provider** | Curated multi-vendor model gateway routed as a first-class completion provider (Anthropic Messages + OpenAI chat-completions wire formats behind one key) | OpenCode Zen (`sst/opencode`) | https://opencode.ai/zen | n/a (service) |
| **Tokenizer** | Byte-pair-encoding token counting | OpenAI `tiktoken` (cl100k_base) | https://github.com/openai/tiktoken | MIT |
| **xterm.js (vendored)** | The browser terminal pane — the xterm.js runtime and add-ons are vendored into `dist/vendor/xterm/` so the installed client runs fully offline; their MIT license files ship alongside the copies | xterm.js project (`xtermjs/xterm.js` · `xtermjs/xterm.js` addons) | https://github.com/xtermjs/xterm.js | MIT |

## Bundled libraries and tools

Standalone binaries are compiled with Bun and bundle the production dependencies below (plus their transitive dependencies). The generated [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md) reproduces the package license texts and Bun runtime notice distributed with releases. Each library remains under its own license.

| Library / tool | Used for | License | Upstream |
| --- | --- | --- | --- |
| **Bun** | Compiles and embeds portable Windows/Linux/macOS executables | MIT (Bun); LGPL-2 JavaScriptCore/WebKit and additional notices in Bun's license | https://github.com/oven-sh/bun |
| **marked** | Offline Modern View Markdown renderer (vendored with its license) | MIT | https://github.com/markedjs/marked |
| **KaTeX** | Offline math rendering (vendored with its license and fonts) | MIT | https://github.com/KaTeX/KaTeX |
| **xterm.js + addons** | Browser terminal and shell pane (vendored with licenses) | MIT | https://github.com/xtermjs/xterm.js |
| **commander** | CLI command parsing | MIT | https://github.com/tj/commander.js |
| **diff** | Diff generation and hunk handling | BSD-3-Clause | https://github.com/kpdecker/jsdiff |
| **dotenv** | Local `.env` loading | BSD-2-Clause | https://github.com/motdotla/dotenv |
| **mammoth** | DOCX text extraction | BSD-2-Clause | https://github.com/mwilliamson/mammoth.js |
| **pdf-parse** | PDF text extraction | Apache-2.0 | https://github.com/mehmet-kozan/pdf-parse |
| **ws** | WebSocket server/client transport | MIT | https://github.com/websockets/ws |
| **node-pty** | Optional local PTY shell | MIT | https://github.com/microsoft/node-pty |
| **@modelcontextprotocol/sdk** | MCP client and server transport | MIT | https://github.com/modelcontextprotocol/typescript-sdk |
| **redis** | Optional distributed Smart Cache backend | MIT | https://github.com/redis/node-redis |
| **tiktoken** | BPE token counting | MIT | https://github.com/openai/tiktoken |
| **zod** | MCP server schema validation | MIT | https://github.com/colinhacks/zod |

Build and test tooling not bundled into the product includes TypeScript (Apache-2.0), Jest (MIT), ESLint (MIT), and Prettier (MIT).

## Notes

- This project's own code is original; the modules above are _inspired by_ the
  listed projects and reimplement the ideas in TypeScript for this codebase,
  they are not copies of upstream source.
- If you are the author of one of the projects above and would like the
  attribution adjusted, please open an issue.
