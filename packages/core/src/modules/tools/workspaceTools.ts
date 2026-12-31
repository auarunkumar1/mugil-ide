/**
 * Built-in Workspace Tools
 * ========================
 * Provides standard IDE tools (read_file, list_files, search_code, codegraph,
 * write_file, edit_file, apply_patch, run_command, todowrite, todoread, skill,
 * webfetch, websearch, question, task) for the bounded agentic ToolLoop harness.
 *
 * Tool descriptions are written to teach the model how to use them (absolute
 * paths, batched parallel reads, output caps), following the established
 * coding-agent practice from OpenCode / Claude Code. Tool execution is
 * hardened: reads reject binary files and over-long lines, and every path is
 * contained inside the workspace root.
 *
 * Credit: tool semantics + usage-first descriptions inspired by OpenCode —
 * https://github.com/sst/opencode. See ATTRIBUTIONS.md for the full list.
 */
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as dns from 'node:dns/promises';
import { spawn } from 'node:child_process';
import type { ToolCall, ToolDefinition } from '../../types.js';
import { ToolLoop, parseToolArguments, type ToolRegistry } from '../tool-loop/index.js';
import { globalStepDebugger, type StepDebugger } from '../tool-loop/stepDebugger.js';
import type { HandoffManager } from '../handoff/index.js';
import { buildCodeGraph, invalidateCodeGraphCache, queryCodeGraph } from '../codegraph/index.js';
import { cavemanStrategy } from '../caveman/index.js';
import { compressCommandOutput, applyDeltaMode } from '../rtk/index.js';
import { discoverSkills, loadSkill } from '../skills/index.js';
import { isRestrictedIp } from '../security/restrictedNet.js';
import {
  createPermissionCheck,
  defaultPolicyForMode,
  type PermissionCheck,
} from './permissions.js';
import { runDiagnostics, type DiagnosticsResult } from './diagnostics.js';
import { sanitizeOutbound } from '../security/outboundGuard.js';
import { captureFile, pushEdit } from '../undo.js';
import {
  connectMcpServers,
  type McpConnector,
  type McpServerConfig,
  type McpToolsBundle,
} from '../mcp-client/index.js';
import { getLspClient, type LspClient } from '../lsp/index.js';
import { globalBlobStore } from './blobStore.js';
import { countTokens } from '../../token/tokenizer.js';
import { generateImage } from './mediaTools.js';
import type { ProviderImageCatalog } from '../handoff/models.js';
import { resolveInsideWorkspace } from './paths.js';
import { findSymbolInContent } from './symbolReader.js';
import { globalSecretVault } from '../security/secretVault.js';
import { ReadLedger, type RecordedRange } from '../workspace-context/readLedger.js';
import {
  BrowserSessionManager,
  type BrowserActionArgs,
  type BrowserDriverFactory,
} from './browserTool.js';

export const WORKSPACE_TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    name: 'read_file',
    description:
      'Read a file from the workspace with optional 1-indexed line ranges. Paths may be relative to the workspace root; files must stay inside the workspace. Files >300 lines are auto-tiered to a structural skeleton with symbol anchors to save tokens (pass raw: true or line ranges to read full code). Binary files are rejected. Lines longer than 2000 characters are truncated with "…". Repeated reads of unchanged ranges return a short unchanged-stub instead of the text (pass force: true to re-read). Batch independent reads in a single response.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'File path, relative to the workspace root or absolute inside the workspace.',
        },
        startLine: { type: 'number', description: 'Optional 1-indexed start line (inclusive).' },
        endLine: { type: 'number', description: 'Optional 1-indexed end line (inclusive).' },
        skeleton: {
          type: 'boolean',
          description:
            'When true, returns the AST skeleton/signatures omitting internal function bodies for token efficiency.',
        },
        raw: {
          type: 'boolean',
          description:
            'When true, forces full text reading even if the file exceeds 300 lines (disables auto-tiering) and bypasses the read ledger.',
        },
        force: {
          type: 'boolean',
          description:
            'When true, ignores the read ledger and returns the requested lines again (use when previously read content was evicted by compaction or you need to re-read unchanged lines).',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'read_symbol',
    description:
      'Extract the full implementation code of a specific function, class, interface, method, or type by name from a workspace file. Returns only the target symbol with line numbers, avoiding full-file token consumption.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'File path, relative to the workspace root or absolute inside the workspace.',
        },
        symbol: {
          type: 'string',
          description: 'Exact name of the symbol (function, class, interface, or type) to extract.',
        },
      },
      required: ['path', 'symbol'],
    },
  },
  {
    name: 'read_skeleton',
    description:
      'Extract the AST skeleton/outline of a code file (interfaces, types, classes, methods, functions, exported symbols) omitting internal function bodies. Provides 70-80% token reduction when exploring large files. Paths may be relative to the workspace root.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'File path, relative to the workspace root or absolute inside the workspace.',
        },
      },
      required: ['path'],
    },
  },
  {
    name: 'list_files',
    description:
      'List files and directories in the workspace (ignores node_modules, .git, dist, .cache, build, coverage). Optionally filter by a file extension (e.g. ".tsx") or a substring (e.g. "app"). Results are capped at 80 entries — use a pattern to narrow a large tree.',
    parameters: {
      type: 'object',
      properties: {
        dir: {
          type: 'string',
          description:
            'Directory path relative to the workspace root (defaults to the root itself).',
        },
        pattern: {
          type: 'string',
          description: 'Optional file extension or substring filter (e.g. ".tsx" or "app").',
        },
      },
    },
  },
  {
    name: 'search_code',
    description:
      'Search for text or a regular expression across workspace files. Returns up to 40 matches as "file:line: content". Use it to find where a symbol is defined, referenced, or where an error message originates. Prefer this over reading files blindly.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Text or regex pattern to search for.' },
        extension: {
          type: 'string',
          description: 'Optional file extension filter (e.g. "ts", "tsx", "py").',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'codegraph',
    description:
      'Query the codebase knowledge graph for the symbols, callers, imports, and definitions relevant to a function, class, or task. Returns the top 10 ranked symbols with signatures. Use it to understand how code connects before editing.',
    parameters: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Task, function, or symbol name to look up in the code graph.',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'write_file',
    description:
      'Create a new file, overwrite an existing file, or append to an existing file in the workspace with content. Parent directories are created automatically. Paths must stay inside the workspace. This tool may require user approval — expect a "Permission denied" result if it is not granted.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'File path, relative to the workspace root or absolute inside the workspace.',
        },
        content: { type: 'string', description: 'File content to write or append.' },
        append: {
          type: 'boolean',
          description:
            'If true, append content to the existing file rather than overwriting. Defaults to false.',
        },
      },
      required: ['path', 'content'],
    },
  },
  {
    name: 'edit_file',
    description:
      'Surgically replace a unique target text block in a file with replacement text. The target must match exactly (including indentation) and appear exactly once — otherwise the edit is rejected. Prefer small, precise edits over rewriting whole files. This tool may require user approval.',
    parameters: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'File path, relative to the workspace root or absolute inside the workspace.',
        },
        target: { type: 'string', description: 'Exact string to be replaced in the file.' },
        replacement: { type: 'string', description: 'Replacement content.' },
      },
      required: ['path', 'target', 'replacement'],
    },
  },
  {
    name: 'apply_patch',
    description:
      'Apply a patch that edits multiple files in a single call (OpenCode-style). Directives are separated by *** markers:\n' +
      '  *** Add File: src/new.ts\n  <file content>\n' +
      '  *** Update File: src/existing.ts\n  @@\n  -line to remove\n  +line to add\n   unchanged context\n' +
      '  *** Delete File: src/old.ts\n  *** Update File: src/a.ts\n  *** Move to: src/b.ts\n' +
      'Update hunks use - / + / (space) prefixes; each hunk needs at least one context or removed line to anchor a unique match. Add overwrites; Move renames. Returns a per-file summary.',
    parameters: {
      type: 'object',
      properties: {
        patch: { type: 'string', description: 'The full patch text with *** directives.' },
      },
      required: ['patch'],
    },
  },
  {
    name: 'run_command',
    description:
      'Execute a shell command in the workspace root and return its (compressed) output. Test/build commands support Delta Mode which diffs failures and collapses unchanged stack traces. Timeout is 60 seconds (configurable via MUGIL_IDE_COMMAND_TIMEOUT); output is capped at ~2 MB. Prefer non-interactive commands (e.g. "npm test -- --runInBand", "npm run typecheck", "git status"). For long-lived dev servers or watch processes, pass background:true instead of using start/nohup hacks: it returns immediately with a PID instead of blocking on the server output pipe. Explain to the user what a state-changing command will do before running it. This tool may require user approval.',
    parameters: {
      type: 'object',
      properties: {
        command: {
          type: 'string',
          description: 'Shell command to execute (e.g. "npm test", "git status").',
        },
        delta: {
          type: 'boolean',
          description:
            'When true (default for tests/builds), enables Delta Mode to collapse unchanged failures and surface new/resolved errors.',
        },
        background: {
          type: 'boolean',
          description:
            'Run a long-lived server/watch command detached and return immediately with its PID. Use this for dev servers before browser open.',
        },
      },
      required: ['command'],
    },
  },
  {
    name: 'todowrite',
    description:
      'Replace the current task list with a new list of todo items. Use this to track multi-step work: write the plan, mark items in_progress/completed as you go, and finish with a completed list. Items carry a status: pending, in_progress, completed, or canceled. IMPORTANT: todowrite is only for tracking — you must also execute each task using write_file, edit_file, apply_patch, or run_command. Never stop at just listing tasks.',
    parameters: {
      type: 'object',
      properties: {
        todos: {
          type: 'array',
          description: 'The full replacement task list.',
          items: {
            type: 'object',
            properties: {
              content: { type: 'string', description: 'Short description of the task.' },
              status: {
                type: 'string',
                enum: ['pending', 'in_progress', 'completed', 'canceled'],
                description: 'Task status (defaults to pending).',
              },
            },
            required: ['content'],
          },
        },
      },
      required: ['todos'],
    },
  },
  {
    name: 'todoread',
    description:
      'Read the current task list. Returns active session todos from todowrite, or scans the workspace for task/todo/audit files (e.g. TODO.md, broken-placeholder-links.md). Call this to inspect pending tasks or unfinished work.',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'skill',
    description:
      'Load the full instructions of an available agent skill by its name (from the available-skills list in the system prompt). Use a skill when the task matches its purpose — it contains the exact workflow to follow.',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: 'Skill name, e.g. "subagent-driven-development".' },
      },
      required: ['name'],
    },
  },
  {
    name: 'webfetch',
    description:
      'Fetch a web page and return its text content (HTML stripped). Use it to look up documentation, read an article, or inspect a remote page. Only http/https URLs are allowed; the response is capped and compressed to keep tokens low. Batch independent fetches in a single response.',
    parameters: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'The http(s) URL to fetch.' },
        maxChars: { type: 'number', description: 'Optional output cap (default 8000 chars).' },
      },
      required: ['url'],
    },
  },
  {
    name: 'websearch',
    description:
      "Search the web for a topic and return clean, ready-to-use results (Exa AI hosted MCP, no key required; enable with MUGIL_IDE_ENABLE_EXA=1). Use it to research current information, find docs, or answer questions beyond the model's training data. Prefer websearch for discovery and webfetch for retrieving a specific page.",
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'The search query.' },
        numResults: {
          type: 'number',
          description: 'Optional result count (default 5, capped at 10).',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'lsp',
    description:
      'Language-server code intelligence on a file position: goToDefinition, findReferences, or hover. Positions are 1-indexed (line 1 = first line, character 1 = first column — matching read_file). Returns matches as file:line:col entries (goToDefinition/findReferences) or the hover signature/documentation. Requires MUGIL_IDE_ENABLE_LSP=1 and typescript-language-server installed.',
    parameters: {
      type: 'object',
      properties: {
        operation: {
          type: 'string',
          enum: ['goToDefinition', 'findReferences', 'hover'],
          description: 'The code-intelligence operation to run.',
        },
        path: {
          type: 'string',
          description:
            'File path, relative to the workspace root or absolute inside the workspace.',
        },
        line: { type: 'number', description: '1-indexed line of the symbol (default 1).' },
        character: { type: 'number', description: '1-indexed column of the symbol (default 1).' },
      },
      required: ['operation', 'path'],
    },
  },
  {
    name: 'read_blob',
    description:
      'Content-Compressed Retrieval (CCR): inspect a specific character range of an oversized tool output that was truncated and cached as a blob. Specify the blob ID (from the truncation notice), offset, and character limit.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'The blob ID (e.g. blob_1_abcd).' },
        offset: { type: 'number', description: '0-indexed character offset (default 0).' },
        limit: {
          type: 'number',
          description: 'Number of characters to read (default 2000, capped at 8000).',
        },
      },
      required: ['id'],
    },
  },
  {
    name: 'question',
    description:
      "Ask the user a question mid-task — for clarifying requirements, getting a decision, or offering implementation choices. Provide a short header, the question, and 2-6 concise options; the user picks one and it is returned as this tool's result. Use it only when a decision genuinely blocks progress.",
    parameters: {
      type: 'object',
      properties: {
        header: {
          type: 'string',
          description: 'Short label for the question (e.g. "Test runner").',
        },
        question: { type: 'string', description: 'The question to ask the user.' },
        options: {
          type: 'array',
          items: { type: 'string' },
          description: '2-6 concise answer options (one is returned as the answer).',
        },
      },
      required: ['question', 'options'],
    },
  },
  {
    name: 'task',
    description:
      "Delegate a self-contained sub-task to a subagent with its own fresh context and tool loop (OpenCode-style). Use explore for read-only codebase research — it returns concise findings with file:line references. Use general for a full agent that can read, write, edit, and run commands (subject to the same approval policy). The subagent result is returned as this tool's output. Do not use task for work you can do directly in a few steps — it costs a separate model round-trip.",
    parameters: {
      type: 'object',
      properties: {
        description: {
          type: 'string',
          description:
            'Clear, self-contained instructions for the subagent (include file paths and acceptance criteria).',
        },
        mode: {
          type: 'string',
          enum: ['explore', 'general'],
          description:
            'explore = read-only research (default); general = full agent with write/command access (asks for approval).',
        },
      },
      required: ['description'],
    },
  },
  {
    name: 'generate_image',
    description:
      'Generate an image or visual asset from a prompt and save it to the workspace using the user-selected provider and model (no silent fallback to default models or other providers). If the provider catalog lists image-generation-capable models, advise the user to pick one; otherwise ask the user to confirm the selected model supports image generation before running with confirmed: true. The returned path may differ from the requested one when the provider returns a different format (the extension always matches the bytes).',
    parameters: {
      type: 'object',
      properties: {
        prompt: {
          type: 'string',
          description: 'Detailed visual description of the image to generate.',
        },
        path: {
          type: 'string',
          description:
            'Destination file path relative to workspace root (e.g. "assets/hero.png", "icons/badge.svg").',
        },
        size: {
          type: 'string',
          description:
            'Dimensions in WxH format (e.g. "1024x1024", "512x512", "1280x720"). Defaults to 1024x1024.',
        },
        style: {
          type: 'string',
          description:
            'Optional visual style guide (e.g. "vector icon", "photorealistic", "flat illustration", "pixel art").',
        },
        provider: {
          type: 'string',
          description:
            'Optional explicit provider ("pollinations", "openai", "together", "openrouter", "vercel", "mock"). Defaults to the user-selected image provider.',
        },
        model: {
          type: 'string',
          description:
            'Optional explicit model identifier for the chosen provider. Defaults to the user-selected image model.',
        },
        confirmed: {
          type: 'boolean',
          description:
            'Set true only after the user confirms that the selected model is capable of image generation (when not verified in the provider catalog).',
        },
      },
      required: ['prompt', 'path'],
    },
  },
  {
    name: 'browser',
    description:
      'Interactive headless/headed Chromium browser tool (zero-dep CDP) for testing websites and local/remote webapps with autoclicking. ' +
      'Use this for every http(s) or localhost preview instead of curl/run_command: start long-lived dev servers with run_command {background:true}, then call action:"open" with the URL so the IDE Browser pane mirrors the page. ' +
      'Supports open/navigate (including http://localhost), snapshot (lists visible interactive elements & CSS selectors), click, ' +
      'autoclick (crawls & clicks all visible controls reporting JS/console/network errors, OR repeat-clicks a target with intervalMs), ' +
      'fill/type, select, press, wait_for, evaluate, diagnostics, screenshot (saved in workspace), and close.',
    parameters: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: [
            'open',
            'navigate',
            'snapshot',
            'click',
            'autoclick',
            'fill',
            'type',
            'select',
            'press',
            'wait_for',
            'evaluate',
            'diagnostics',
            'screenshot',
            'close',
          ],
          description: 'Browser action to perform.',
        },
        url: { type: 'string', description: 'Target http(s) URL for open/navigate.' },
        selector: { type: 'string', description: 'CSS selector for snapshot/click/autoclick/fill/select/wait_for.' },
        excludeSelector: { type: 'string', description: 'CSS selector to exclude during autoclick crawl.' },
        text: { type: 'string', description: 'Visible text match for click or wait_for.' },
        x: { type: 'number', description: 'Viewport X coordinate for click/autoclick.' },
        y: { type: 'number', description: 'Viewport Y coordinate for click/autoclick.' },
        value: { type: 'string', description: 'Input or option value for fill/type/select.' },
        key: { type: 'string', description: 'Key name for press (e.g. "Enter", "Escape", "Tab").' },
        script: { type: 'string', description: 'JavaScript expression for evaluate or wait_for.' },
        path: { type: 'string', description: 'Workspace-relative PNG output path for screenshot.' },
        fullPage: { type: 'boolean', description: 'Capture full scrollable page for screenshot.' },
        headless: { type: 'boolean', description: 'Run headless (default true).' },
        viewport: {
          type: 'object',
          properties: { width: { type: 'number' }, height: { type: 'number' } },
          description: 'Optional viewport dimensions.',
        },
        timeoutMs: { type: 'number', description: 'Timeout in milliseconds for open/wait_for.' },
        waitMs: { type: 'number', description: 'Wait delay after open or click (ms).' },
        intervalMs: { type: 'number', description: 'Delay between clicks in autoclick mode (ms).' },
        repeat: { type: 'number', description: 'Number of clicks for targeted repeat autoclick mode.' },
        maxClicks: { type: 'number', description: 'Optional max controls to click in autoclick crawl mode.' },
        allowExternal: { type: 'boolean', description: 'Allow autoclick crawl to follow external-origin links.' },
        stopWhenSelector: { type: 'string', description: 'Stop repeat autoclick once this CSS selector matches.' },
        clear: { type: 'boolean', description: 'Clear field before fill/type (default true).' },
        submit: { type: 'boolean', description: 'Press Enter after fill/type.' },
      },
      required: ['action'],
    },
  },
];

/** Read-only policy for explore subagents (mirrors plan mode). */
const EXPLORE_POLICY = {
  tools: {
    write_file: 'deny' as const,
    edit_file: 'deny' as const,
    apply_patch: 'deny' as const,
    run_command: 'deny' as const,
    todowrite: 'deny' as const,
    generate_image: 'deny' as const,
    browser: 'deny' as const,
  },
  bash: { defaultAction: 'deny' as const, rules: [] },
};

const SUBAGENT_EXPLORE_PROMPT =
  'You are an explore subagent: a fast, read-only codebase researcher. ' +
  'Investigate the assigned question using read_file, list_files, search_code, codegraph, and skill. ' +
  'Return concise findings with file:line references and a short answer. Do not modify files or run commands.';

const SUBAGENT_GENERAL_PROMPT =
  'You are a general subagent: a focused coding agent completing a self-contained task. ' +
  'Use the workspace tools as needed; write/edit/command calls may require approval. ' +
  'Return the outcome concisely, including what changed and how it was verified.';

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'dist-packages',
  '.cache',
  '.turbo',
  'build',
  'coverage',
]);
const MAX_LINE_LENGTH = 2000;

// Web tools: webfetch is a direct fetch; websearch delegates to Exa AI's hosted
// MCP server (https://mcp.exa.ai/mcp) — the same no-key endpoint OpenCode uses.
const WEBFETCH_TIMEOUT_MS = 10_000;
const WEBFETCH_MAX_BYTES = 200_000;
const WEBSEARCH_MAX_RESULTS = 10;
const EXA_MCP_URL = 'https://mcp.exa.ai/mcp';
const EXA_TOOL_NAME = 'mcp__exa__web_search_exa';

/**
 * Lazily-created Exa MCP bundle, shared across calls (and retried on failure).
 * Keyed by connector so tests can inject distinct fakes; production always
 * passes `undefined` and gets a single shared bundle.
 */
const exaBundleCaches = new Map<McpConnector | undefined, Promise<McpToolsBundle>>();

function envTruthy(value: string | undefined): boolean {
  return value === '1' || value === 'true' || value === 'yes';
}

/** Strips HTML down to readable text (scripts/styles removed, entities decoded). */
function htmlToText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** One parsed patch directive. */
export interface PatchDirective {
  kind: 'add' | 'update' | 'delete' | 'move';
  /** Workspace-relative target path. */
  path: string;
  /** add: file content lines; update: hunk lines (-/+/space prefixed). */
  body: string[];
  /** move: rename target (workspace-relative). */
  moveTo?: string;
}

/**
 * Parses OpenCode-style patch text into directives. A `*** Move to:` line
 * renames the file named by the preceding `*** Update File:` header (and is
 * an error otherwise).
 */
export function parsePatch(patchText: string): PatchDirective[] {
  const directives: PatchDirective[] = [];
  const headerRe = /^\*\*\* (Add File|Update File|Delete File|Move to): (.+)$/;
  let current: PatchDirective | null = null;
  for (const line of patchText.split(/\r?\n/)) {
    const match = line.match(headerRe);
    if (match) {
      const kind = match[1] as 'Add File' | 'Update File' | 'Delete File' | 'Move to';
      if (kind === 'Move to') {
        const previous = directives[directives.length - 1];
        if (
          previous &&
          previous.kind === 'update' &&
          previous.body.length === 0 &&
          !previous.moveTo
        ) {
          previous.moveTo = match[2]!.trim();
        } else {
          directives.push({ kind: 'move', path: match[2]!.trim(), body: [], moveTo: undefined });
        }
        current = null;
        continue;
      }
      current = {
        kind: kind === 'Add File' ? 'add' : kind === 'Update File' ? 'update' : 'delete',
        path: match[2]!.trim(),
        body: [],
      };
      directives.push(current);
    } else if (current) {
      current.body.push(line);
    }
  }
  return directives.filter((d) => d.kind !== 'update' || d.body.length > 0 || d.moveTo);
}

/** Splits an update body into hunks (context + removed lines = search, added = replacement). */
export function parsePatchHunks(body: string[]): { before: string[]; after: string[] }[] {
  const hunks: { before: string[]; after: string[] }[] = [];
  let current: { before: string[]; after: string[] } | null = null;
  const flush = (): void => {
    if (current && (current.before.length > 0 || current.after.length > 0)) hunks.push(current);
    current = null;
  };
  for (const line of body) {
    if (line.startsWith('@@')) {
      flush();
      current = { before: [], after: [] };
      continue;
    }
    current = current ?? { before: [], after: [] };
    if (line.startsWith('-')) {
      current.before.push(line.slice(1));
    } else if (line.startsWith('+')) {
      current.after.push(line.slice(1));
    } else {
      const ctx = line.startsWith(' ') ? line.slice(1) : line;
      current.before.push(ctx);
      current.after.push(ctx);
    }
  }
  flush();
  return hunks;
}

function getExaBundle(connect: McpConnector | undefined): Promise<McpToolsBundle> {
  let cached = exaBundleCaches.get(connect);
  if (!cached) {
    const headers = process.env.MUGIL_IDE_EXA_API_KEY
      ? { 'x-api-key': process.env.MUGIL_IDE_EXA_API_KEY }
      : undefined;
    const configs: McpServerConfig[] = [
      { name: 'exa', url: EXA_MCP_URL, ...(headers ? { headers } : {}) },
    ];
    cached = (connect ? connectMcpServers(configs, connect) : connectMcpServers(configs)).catch(
      (err: unknown) => {
        exaBundleCaches.delete(connect); // allow a later call to retry
        throw err;
      },
    );
    exaBundleCaches.set(connect, cached);
  }
  return cached;
}
const BINARY_PROBE_BYTES = 8192;

interface TodoItem {
  content: string;
  status: 'pending' | 'in_progress' | 'completed' | 'canceled';
}

/** Session task lists, keyed by workspace root (one list per open project). */
const todoStore = new Map<string, TodoItem[]>();

export interface WorkspaceToolsOptions {
  /** Run `tsc --noEmit` after writes/edits and feed errors back (default false). */
  diagnostics?: boolean;
  /**
   * Shared per-session read ledger (T3). When provided, repeated reads of
   * unchanged content return a compact stub and the ledger tracks what the
   * model already has; pass the same instance across turns.
   */
  readLedger?: ReadLedger;
  /** Injectable diagnostics runner (tests). Defaults to `runDiagnostics`. */
  runDiagnostics?: (root: string) => DiagnosticsResult;
  /** Handoff used by the `task` tool to run subagents (required for task). */
  handoff?: HandoffManager;
  /** Permission check applied inside the subagent loop (general mode). */
  subagentPermission?: PermissionCheck;
  /** Model for subagent completions (defaults to the handoff ladder). */
  subagentModel?: string;
  /** User-selected image generation provider (no silent fallback to auto/defaults). */
  defaultImageProvider?: string;
  /** User-selected image generation model ID (no silent fallback to hardcoded defaults). */
  defaultImageModel?: string;
  /** Already-fetched models from the user's configured API catalog, announced in generate_image. */
  availableModels?: Array<{
    id: string;
    name?: string;
    provider?: string;
    isLocal?: boolean;
    supportsImageGen?: boolean;
    isMoe?: boolean;
  }>;
  /** Optional live provider catalog lookup to advise on image-capable models before running. */
  lookupImageCatalog?: (provider: string) => Promise<ProviderImageCatalog>;
  /** Subagent loop bound. Defaults to unlimited (Infinity). */
  subagentMaxIterations?: number;
  /** Cancels subagent loops (the user pressed Ctrl-C mid-turn). */
  signal?: AbortSignal;
  /**
   * Fired for each tool call executed inside a subagent loop (mode + call),
   * so the caller can stream subagent progress (e.g. into a live status line).
   */
  onSubagentTool?: (mode: 'explore' | 'general', call: ToolCall) => void;
  /** Injectable fetch for webfetch (tests). Defaults to globalThis.fetch. */
  fetchFn?: typeof fetch;
  /** Injectable DNS lookup for webfetch (tests). Defaults to dns.lookup. */
  dnsLookupFn?: (hostname: string) => Promise<{ address: string; family: number }>;
  /** Enable the webfetch tool (defaults to true; set MUGIL_IDE_ENABLE_WEBFETCH=0 to disable). */
  webfetchEnabled?: boolean;
  /** Injectable Exa MCP connector for websearch (tests). */
  websearchConnect?: McpConnector;
  /**
   * Enable the websearch tool (defaults to `MUGIL_IDE_ENABLE_EXA=1`). It
   * delegates to Exa AI's hosted MCP server (https://mcp.exa.ai/mcp) — no key
   * needed for casual use; set MUGIL_IDE_EXA_API_KEY to lift rate limits.
   */
  websearchEnabled?: boolean;
  /**
   * Interactive handler for the `question` tool. Returns the user's chosen
   * option. Without it the tool answers that no handler is wired, so headless
   * callers never hang waiting on a human.
   */
  onQuestion?: (q: { header?: string; question: string; options: string[] }) => Promise<string>;
  /**
   * Enable the `lsp` tool (defaults to `MUGIL_IDE_ENABLE_LSP=1`). Requires a
   * language server on PATH (`typescript-language-server`).
   */
  lspEnabled?: boolean;
  /** Step debugger handed to subagent loops so the UI can pause their tools. */
  stepDebugger?: StepDebugger;
  /** Injectable LSP client factory (tests). Defaults to the stdio client. */
  lspConnect?: (root: string) => Promise<LspClient>;
  /** Injectable CDP browser driver factory (tests). Defaults to local Chrome/Edge. */
  browserDriverFactory?: BrowserDriverFactory;
  /**
   * Tool names removed from the model-facing definitions (and from `task`
   * subagents). Used by the Android mobile profile to hide tools that need
   * child processes / a desktop browser (run_command, browser, lsp, ...).
   */
  disabledTools?: string[];
  /** Shared browser session (IDE/UI mode); created per call when omitted. */
  browserManager?: BrowserSessionManager;
}

/** Extensions whose structure `extractCodeSkeleton` can actually recognise. */
export const SKELETON_EXTENSIONS = [
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.py',
  '.rs',
  '.go',
  '.java',
  '.c',
  '.h',
  '.cc',
  '.cpp',
  '.hpp',
  '.cs',
  '.rb',
  '.php',
  '.kt',
  '.swift',
];

/** True when a skeleton would be meaningful for this path (i.e. it is code). */
export function isSkeletonizable(filePath: string): boolean {
  return SKELETON_EXTENSIONS.includes(path.extname(filePath).toLowerCase());
}

/**
 * Last-resort skeleton: the first 50 lines. Only reachable for a code file
 * whose structure the patterns missed, so say so instead of silently dropping
 * the rest of the file behind a "saved tokens" banner.
 */
function headFallback(lines: string[]): string {
  const head = lines.slice(0, 50).map((l, i) => `${i + 1}: ${l}`);
  if (lines.length > head.length) {
    head.push(
      `/* … ${lines.length - head.length} of ${lines.length} lines omitted (no structural symbols found) */`,
    );
  }
  return head.join('\n');
}

export function extractCodeSkeleton(content: string, filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  const lines = content.split(/\r?\n/);
  const out: string[] = [];

  if (['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'].includes(ext)) {
    let inBlockComment = false;
    let braceDepth = 0;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const trimmed = line.trim();

      if (inBlockComment) {
        if (trimmed.includes('*/')) inBlockComment = false;
        continue;
      }
      if (trimmed.startsWith('/*')) {
        if (!trimmed.includes('*/')) inBlockComment = true;
        continue;
      }
      if (trimmed.startsWith('//')) {
        continue;
      }

      // Track braces
      const opens = (line.match(/\{/g) || []).length;
      const closes = (line.match(/\}/g) || []).length;

      // Imports / exports
      if (
        trimmed.startsWith('import ') ||
        trimmed.startsWith('export *') ||
        trimmed.startsWith('export default')
      ) {
        out.push(`${i + 1}: ${trimmed}`);
        braceDepth += opens - closes;
        continue;
      }

      // Interface / Type / Enum definitions
      if (/^(export\s+)?(type|interface|enum)\s+/.test(trimmed)) {
        out.push(`${i + 1}: ${line}`);
        braceDepth += opens - closes;
        continue;
      }

      // Class / Abstract Class
      if (/^(export\s+)?(abstract\s+)?class\s+/.test(trimmed)) {
        out.push(`${i + 1}: ${line.replace(/\{.*$/, '{')}`);
        braceDepth += opens - closes;
        continue;
      }

      // Function / Method declarations
      if (
        /^(export\s+)?(async\s+)?function(\s+\w+)?\s*\(/.test(trimmed) ||
        /^(public|private|protected|static|override|async|readonly)*\s*(get\s+|set\s+)?(\w+)\s*\([^)]*\)\s*(:\s*[^{;]+)?\s*(\{|;|$)/.test(
          trimmed,
        ) ||
        /^(export\s+)?(const|let|var)\s+\w+\s*=\s*(async\s*)?\([^)]*\)\s*(=>|:)/.test(trimmed)
      ) {
        if (opens > 0 && closes >= opens) {
          out.push(`${i + 1}: ${line.replace(/\{.*\}/, '{ … }')}`);
        } else if (opens > 0) {
          out.push(`${i + 1}: ${line.replace(/\{.*$/, '{ … }')}`);
        } else {
          out.push(`${i + 1}: ${trimmed}`);
        }
        braceDepth += opens - closes;
        continue;
      }

      // Inside interface / type / class top-level
      if (braceDepth === 1 && (trimmed.endsWith(';') || trimmed.endsWith(','))) {
        out.push(`${i + 1}: ${line}`);
      } else if (braceDepth > 0 && closes > 0 && braceDepth - closes === 0) {
        out.push(`${i + 1}: ${line}`);
      }

      braceDepth = Math.max(0, braceDepth + opens - closes);
    }
    return out.join('\n') || headFallback(lines);
  }

  if (['.py'].includes(ext)) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]!;
      const trimmed = line.trim();
      if (
        trimmed.startsWith('class ') ||
        trimmed.startsWith('def ') ||
        trimmed.startsWith('async def ') ||
        trimmed.startsWith('import ') ||
        trimmed.startsWith('from ') ||
        trimmed.startsWith('@')
      ) {
        out.push(`${i + 1}: ${line}`);
      }
    }
    return out.join('\n') || headFallback(lines);
  }

  // Fallback for general languages
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const trimmed = line.trim();
    if (
      /^(pub\s+)?(fn|struct|enum|trait|impl|type)\s+/.test(trimmed) ||
      /^(func|type|struct|interface)\s+/.test(trimmed) ||
      /^(public|private|protected|class|interface|void|int|string|boolean)/.test(trimmed)
    ) {
      out.push(`${i + 1}: ${line}`);
    }
  }
  return out.join('\n') || headFallback(lines);
}

export function createWorkspaceTools(
  workspaceRoot: string = process.cwd(),
  options: WorkspaceToolsOptions = {},
): {
  tools: ToolDefinition[];
  toolRegistry: ToolRegistry;
} {
  const root = path.resolve(workspaceRoot);
  const diagnosticsEnabled = options.diagnostics ?? false;
  const diagnosticsRunner = options.runDiagnostics ?? ((r: string) => runDiagnostics(r));
  const subagentMaxIterations = options.subagentMaxIterations ?? Number.POSITIVE_INFINITY;
  const webfetchEnabled =
    options.webfetchEnabled ??
    (process.env.MUGIL_IDE_ENABLE_WEBFETCH !== '0' &&
      process.env.MUGIL_IDE_ENABLE_WEBFETCH !== 'false');
  const websearchEnabled = options.websearchEnabled ?? envTruthy(process.env.MUGIL_IDE_ENABLE_EXA);
  const lspEnabled = options.lspEnabled ?? envTruthy(process.env.MUGIL_IDE_ENABLE_LSP);
  const disabledTools = new Set(options.disabledTools ?? []);
  const browserManager =
    options.browserManager ?? new BrowserSessionManager(root, options.browserDriverFactory);
  const toolCache = new Map<string, { result: string; mtimeMs?: number; rev: number }>();
  let workspaceRev = 0;

  function invalidateCache() {
    workspaceRev += 1;
    toolCache.clear();
    // The graph cache follows the same revision as the tool cache: a write,
    // edit, move or delete must never leave `/api/graph` serving old symbols.
    invalidateCodeGraphCache();
  }

  const ledgerForTool = options.readLedger;
  function invalidateLedgerFor(target: string): void {
    if (!ledgerForTool) return;
    ledgerForTool.invalidate(path.relative(root, target).replace(/\\/g, '/'));
  }

  /** Appends post-edit typecheck diagnostics to a successful tool result, skipping documentation and log files. */
  function withDiagnostics(base: string, targetPath?: string): string {
    if (!diagnosticsEnabled) return base;
    if (targetPath && /\.(md|markdown|log|txt|csv|tsv|json|yaml|yml)$/i.test(targetPath)) {
      return base;
    }
    const result = diagnosticsRunner(root);
    if (!result.ran) return base;
    if (result.output.trim().length === 0) {
      return `${base}\n\n[typecheck] ✓ no type errors detected.`;
    }
    return `${base}\n\n[typecheck] errors found:\n${result.output}`;
  }

  /** Resolves a tool-supplied path and enforces containment inside the root. */
  const resolveInWorkspace = (rawPath: string) => resolveInsideWorkspace(root, rawPath);

  function isBinaryFile(target: string): boolean {
    try {
      const fd = fs.openSync(target, 'r');
      try {
        const buffer = Buffer.alloc(BINARY_PROBE_BYTES);
        const read = fs.readSync(fd, buffer, 0, BINARY_PROBE_BYTES, 0);
        return buffer.subarray(0, read).includes(0);
      } finally {
        fs.closeSync(fd);
      }
    } catch {
      return false;
    }
  }

  const registry: ToolRegistry = {
    read_file: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as {
        path: string;
        startLine?: number;
        endLine?: number;
        skeleton?: boolean;
        raw?: boolean;
        force?: boolean;
      };
      if (!args.path) return 'Error: path parameter is required.';
      const { target, error } = resolveInWorkspace(args.path);
      if (error) return error;
      if (!fs.existsSync(target)) {
        return `Error: file not found: ${args.path}`;
      }
      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        return `Error: ${args.path} is a directory, use list_files instead.`;
      }
      if (isBinaryFile(target)) {
        return `Error: ${args.path} appears to be a binary file and cannot be read as text.`;
      }
      if (args.skeleton) {
        const cacheKey = `read_skeleton:${target}`;
        const cached = toolCache.get(cacheKey);
        if (cached && cached.mtimeMs === stat.mtimeMs) {
          return cached.result;
        }
        const content = fs.readFileSync(target, 'utf-8');
        const skeleton = extractCodeSkeleton(content, target);
        const compressed = compressCommandOutput(skeleton, { maxLineLength: 300 }).text;
        toolCache.set(cacheKey, { result: compressed, mtimeMs: stat.mtimeMs, rev: workspaceRev });
        return compressed;
      }
      const cacheKey = `read_file:${target}:${args.startLine ?? 1}:${args.endLine ?? 'all'}:${args.raw ? 'raw' : 'norm'}`;
      // The read ledger must see every read (to serve stubs / missing ranges /
      // changed-file summaries), so the mtime cache is only a fast path when no
      // ledger is attached.
      if (!ledgerForTool) {
        const cached = toolCache.get(cacheKey);
        if (cached && cached.mtimeMs === stat.mtimeMs) {
          return cached.result;
        }
      }
      const content = fs.readFileSync(target, 'utf-8');
      const lines = content.split(/\r?\n/);

      // Auto-Tiering: files > 300 lines read without line ranges automatically return outline skeleton
      if (
        !args.startLine &&
        !args.endLine &&
        !args.skeleton &&
        !args.raw &&
        lines.length > 300 &&
        isSkeletonizable(target)
      ) {
        const skeleton = extractCodeSkeleton(content, target);
        const fullTokens = countTokens(content);
        const skelTokens = countTokens(skeleton);
        const savedTokens = Math.max(0, fullTokens - skelTokens);
        // If the skeleton fell back to the first 50 lines (no recognisable
        // structure), do not call it a structural outline — say what it is.
        const structural = !skeleton.includes('lines omitted (no structural symbols found)');
        const autoTierMsg = structural
          ? `/* [Auto-Tiered: ${path.basename(args.path)} has ${lines.length} lines (>300). Showing structural skeleton with line anchors to save ~${savedTokens} tokens (${fullTokens} -> ${skelTokens} tok). Use read_symbol(path, symbol) or startLine/endLine for full implementation, or set raw: true to force full read.] */\n\n` +
            skeleton
          : `/* [Auto-Tiered: ${path.basename(args.path)} has ${lines.length} lines (>300) and no recognisable structure, so only a preview is shown. Use startLine/endLine or raw: true to read the rest.] */\n\n` +
            skeleton;
        toolCache.set(cacheKey, { result: autoTierMsg, mtimeMs: stat.mtimeMs, rev: workspaceRev });
        return autoTierMsg;
      }

      const start = Math.max(1, args.startLine ?? 1);
      const end = Math.min(lines.length, args.endLine ?? lines.length);
      const renderSlice = (from: number, to: number): string => {
        const slice = lines.slice(from - 1, to);
        return slice
          .map((line, idx) => {
            const num = from + idx;
            const text =
              line.length > MAX_LINE_LENGTH ? `${line.substring(0, MAX_LINE_LENGTH)}…` : line;
            return `${num}: ${text}`;
          })
          .join('\n');
      };
      if (!ledgerForTool) {
        const out = renderSlice(start, end);
        toolCache.set(cacheKey, { result: out, mtimeMs: stat.mtimeMs, rev: workspaceRev });
        return out;
      }
      const rel = path.relative(root, target).replace(/\\/g, '/');
      const plan = ledgerForTool.plan(rel, content, start, end, {
        force: args.force === true || args.raw === true,
      });
      if (plan.action === 'stub' || plan.action === 'changed') {
        return plan.message ?? '';
      }
      if (plan.action === 'partial') {
        const parts: string[] = [];
        const recorded: RecordedRange[] = [];
        for (const r of plan.missingRanges) {
          const text = renderSlice(r.start, r.end);
          parts.push(text);
          recorded.push({ start: r.start, end: r.end, tokens: countTokens(text) });
        }
        const out = [plan.message ?? '', ...parts].filter((p) => p.length > 0).join('\n');
        ledgerForTool.record(
          rel,
          content,
          start,
          end,
          recorded.reduce((sum, r) => sum + r.tokens, 0),
          recorded,
        );
        return out;
      }
      const out = renderSlice(start, end);
      ledgerForTool.record(rel, content, start, end, countTokens(out));
      return out;
    },

    read_symbol: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { path: string; symbol: string };
      if (!args.path) return 'Error: path parameter is required.';
      if (!args.symbol) return 'Error: symbol parameter is required.';
      const { target, error } = resolveInWorkspace(args.path);
      if (error) return error;
      if (!fs.existsSync(target)) return `Error: file not found: ${args.path}`;
      const stat = fs.statSync(target);
      if (stat.isDirectory()) return `Error: ${args.path} is a directory.`;
      if (isBinaryFile(target)) return `Error: ${args.path} is a binary file.`;

      const cacheKey = `read_symbol:${target}:${args.symbol}`;
      const cached = toolCache.get(cacheKey);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cached.result;
      }

      const content = fs.readFileSync(target, 'utf-8');
      const found = findSymbolInContent(content, args.symbol, target);
      if (!found) {
        return `Symbol "${args.symbol}" not found in ${args.path}. Use read_file with skeleton: true or search_code to locate its declaration.`;
      }

      const result = `// [read_symbol: ${found.name} in ${args.path} (lines ${found.startLine}-${found.endLine})]\n${found.snippet}`;
      toolCache.set(cacheKey, { result, mtimeMs: stat.mtimeMs, rev: workspaceRev });
      return result;
    },

    read_skeleton: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { path: string };
      if (!args.path) return 'Error: path parameter is required.';
      const { target, error } = resolveInWorkspace(args.path);
      if (error) return error;
      if (!fs.existsSync(target)) {
        return `Error: file not found: ${args.path}`;
      }
      const stat = fs.statSync(target);
      if (stat.isDirectory()) {
        return `Error: ${args.path} is a directory, use list_files instead.`;
      }
      if (isBinaryFile(target)) {
        return `Error: ${args.path} appears to be a binary file and cannot be read as text.`;
      }
      const cacheKey = `read_skeleton:${target}`;
      const cached = toolCache.get(cacheKey);
      if (cached && cached.mtimeMs === stat.mtimeMs) {
        return cached.result;
      }
      const content = fs.readFileSync(target, 'utf-8');
      const skeleton = extractCodeSkeleton(content, target);
      const compressed = compressCommandOutput(skeleton, { maxLineLength: 300 }).text;
      const fullTokens = countTokens(content);
      const skelTokens = countTokens(compressed);
      const savedTokens = Math.max(0, fullTokens - skelTokens);
      const resultWithMeta = `${compressed}\n\n/* [read_skeleton: saved ~${savedTokens} tokens vs reading full file (${fullTokens} -> ${skelTokens} tok)] */`;
      toolCache.set(cacheKey, { result: resultWithMeta, mtimeMs: stat.mtimeMs, rev: workspaceRev });
      return resultWithMeta;
    },

    list_files: async (call: ToolCall): Promise<string> => {
      const args = (parseToolArguments(call) as { dir?: string; pattern?: string }) || {};
      let targetDir = root;
      if (args.dir) {
        const resolved = resolveInWorkspace(args.dir);
        if (resolved.error) return resolved.error;
        targetDir = resolved.target;
      }
      if (!fs.existsSync(targetDir)) {
        return `Error: directory not found: ${args.dir ?? '.'}`;
      }
      const results: string[] = [];

      function walk(current: string) {
        if (results.length >= 80) return;
        const entries = fs.readdirSync(current, { withFileTypes: true });
        for (const entry of entries) {
          if (IGNORED_DIRS.has(entry.name)) continue;
          const fullPath = path.join(current, entry.name);
          const rel = path.relative(root, fullPath).replace(/\\/g, '/');
          if (entry.isDirectory()) {
            walk(fullPath);
          } else {
            if (!args.pattern || rel.toLowerCase().includes(args.pattern.toLowerCase())) {
              results.push(rel);
            }
          }
        }
      }

      walk(targetDir);
      if (results.length === 0) return '(no matching files found)';
      // rtk-style compression: collapses repeated lines and truncates very
      // long paths so a big tree does not blow the context window.
      return compressCommandOutput(results.join('\n'), { maxLineLength: 400 }).text;
    },

    search_code: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { query: string; extension?: string };
      if (!args.query) return 'Error: query parameter is required.';
      const cacheKey = `search_code:${args.query.toLowerCase()}:${args.extension ?? ''}`;
      const cached = toolCache.get(cacheKey);
      if (cached && cached.rev === workspaceRev) {
        return cached.result;
      }
      const matches: Array<{ file: string; line: number; text: string }> = [];
      const queryLower = args.query.toLowerCase();

      function walk(current: string) {
        if (matches.length >= 40) return;
        const entries = fs.readdirSync(current, { withFileTypes: true });
        for (const entry of entries) {
          if (IGNORED_DIRS.has(entry.name)) continue;
          const fullPath = path.join(current, entry.name);
          if (entry.isDirectory()) {
            walk(fullPath);
          } else {
            if (args.extension && !entry.name.endsWith(`.${args.extension.replace(/^\./, '')}`)) {
              continue;
            }
            try {
              const content = fs.readFileSync(fullPath, 'utf-8');
              const lines = content.split(/\r?\n/);
              for (let i = 0; i < lines.length; i++) {
                if (matches.length >= 40) break;
                if (lines[i]!.toLowerCase().includes(queryLower)) {
                  const rel = path.relative(root, fullPath).replace(/\\/g, '/');
                  matches.push({ file: rel, line: i + 1, text: lines[i]!.trim() });
                }
              }
            } catch {
              // skip binary or unreadable files
            }
          }
        }
      }

      walk(root);
      if (matches.length === 0) {
        const out = `(no matches found for "${args.query}")`;
        toolCache.set(cacheKey, { result: out, rev: workspaceRev });
        return out;
      }

      // Group matches by file
      const grouped = new Map<string, Array<{ line: number; text: string }>>();
      for (const m of matches) {
        if (!grouped.has(m.file)) grouped.set(m.file, []);
        grouped.get(m.file)!.push({ line: m.line, text: m.text });
      }

      const formatted: string[] = [];
      for (const [file, hits] of grouped.entries()) {
        formatted.push(`📁 ${file} (${hits.length} match${hits.length > 1 ? 'es' : ''}):`);
        for (const h of hits) {
          const truncated =
            h.text.length > 200
              ? `${h.text.slice(0, 200)}… (+${h.text.length - 200} chars)`
              : h.text;
          formatted.push(`  L${h.line}: ${truncated}`);
        }
      }

      const out = compressCommandOutput(formatted.join('\n'), { maxLineLength: 400 }).text;
      toolCache.set(cacheKey, { result: out, rev: workspaceRev });
      return out;
    },

    codegraph: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { query: string };
      if (!args.query) return 'Error: query parameter is required.';
      const cacheKey = `codegraph:${args.query.toLowerCase()}`;
      const cached = toolCache.get(cacheKey);
      if (cached && cached.rev === workspaceRev) {
        return cached.result;
      }
      const graph = buildCodeGraph(root);
      const queryResults = queryCodeGraph(graph, args.query, { top: 10 });
      const lines = [
        `CodeGraph Analysis for "${args.query}":`,
        `Top Relevant Symbols (${queryResults.length}):`,
        ...queryResults.map(
          (r) =>
            `  • [${r.symbol.kind}] ${r.symbol.name} (${r.symbol.file}:${r.symbol.line}) - ${r.symbol.signature} (score: ${r.score})`,
        ),
      ];
      const out = lines.join('\n');
      toolCache.set(cacheKey, { result: out, rev: workspaceRev });
      return out;
    },

    write_file: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { path: string; content: string; append?: boolean };
      if (!args.path || args.content === undefined)
        return 'Error: path and content parameters are required.';
      const { target, error } = resolveInWorkspace(args.path);
      if (error) return error;
      // Snapshot the pre-write state so /undo can revert this edit.
      const before = captureFile(root, target);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (args.append) {
        fs.appendFileSync(target, args.content, 'utf-8');
      } else {
        fs.writeFileSync(target, args.content, 'utf-8');
      }
      invalidateCache();
      invalidateLedgerFor(target);
      const afterContent =
        args.append && fs.existsSync(target) ? fs.readFileSync(target, 'utf-8') : args.content;
      const undoNote = pushEdit(root, {
        path: target,
        before,
        after: { content: afterContent, existed: true },
      });
      const rel = path.relative(root, target).replace(/\\/g, '/');
      const actionLabel = args.append ? 'appended to' : 'wrote';
      return withDiagnostics(
        `✓ Successfully ${actionLabel} ${Buffer.byteLength(args.content, 'utf-8')} bytes to ${rel}${undoNote ? ` (${undoNote})` : ''}`,
        target,
      );
    },

    edit_file: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as {
        path: string;
        target: string;
        replacement: string;
      };
      if (!args.path || !args.target || args.replacement === undefined) {
        return 'Error: path, target, and replacement parameters are required.';
      }
      const { target, error } = resolveInWorkspace(args.path);
      if (error) return error;
      if (!fs.existsSync(target)) {
        return `Error: file not found: ${args.path}`;
      }
      const content = fs.readFileSync(target, 'utf-8');
      const occurrences = content.split(args.target).length - 1;
      if (occurrences === 0) {
        return `Error: target text block not found in ${args.path}. Ensure exact indentation and character match.`;
      }
      if (occurrences > 1) {
        return `Error: target text block found ${occurrences} times in ${args.path}. Provide more surrounding context lines to make it unique.`;
      }
      // Snapshot the pre-edit state so /undo can revert this edit.
      const before = captureFile(root, target);
      const updated = content.replace(args.target, args.replacement);
      fs.writeFileSync(target, updated, 'utf-8');
      invalidateCache();
      invalidateLedgerFor(target);
      const undoNote = pushEdit(root, {
        path: target,
        before,
        after: { content: updated, existed: true },
      });
      const rel = path.relative(root, target).replace(/\\/g, '/');
      return withDiagnostics(
        `✓ Successfully edited ${rel}${undoNote ? ` (${undoNote})` : ''}`,
        target,
      );
    },

    apply_patch: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { patch: string };
      if (!args.patch) return 'Error: patch parameter is required.';
      const directives = parsePatch(args.patch);
      if (directives.length === 0) {
        return 'Error: empty patch — no *** directives (Add File / Update File / Delete File / Move to) found.';
      }
      invalidateCache();
      ledgerForTool?.invalidateAll();
      const results: string[] = [];
      for (const d of directives) {
        if (d.kind === 'add') {
          const { target, error } = resolveInWorkspace(d.path);
          if (error) return error;
          const before = captureFile(root, target);
          fs.mkdirSync(path.dirname(target), { recursive: true });
          const content = d.body.join('\n') + '\n';
          fs.writeFileSync(target, content, 'utf-8');
          const undoNote = pushEdit(root, {
            path: target,
            before,
            after: { content, existed: true },
          });
          results.push(
            `✓ Added ${path.relative(root, target).replace(/\\/g, '/')}${undoNote ? ` (${undoNote})` : ''}`,
          );
        } else if (d.kind === 'update') {
          const { target, error } = resolveInWorkspace(d.path);
          if (error) return error;
          if (!fs.existsSync(target)) return `Error: update target not found: ${d.path}`;
          const before = captureFile(root, target);
          let content = fs.readFileSync(target, 'utf-8');
          const hunks = parsePatchHunks(d.body);
          if (d.moveTo && hunks.length === 0) {
            // Pure rename: update header followed by *** Move to:
            const dest = resolveInWorkspace(d.moveTo);
            if (dest.error) return dest.error;
            if (fs.existsSync(dest.target)) return `Error: move target already exists: ${d.moveTo}`;
            fs.mkdirSync(path.dirname(dest.target), { recursive: true });
            fs.renameSync(target, dest.target);
            // Record the destination so undo removes the moved copy (no
            // duplicate) and redo re-creates it (no lost file).
            const undoNote = pushEdit(root, {
              path: target,
              before,
              after: { content: '', existed: false },
              movedTo: dest.target,
            });
            results.push(`✓ Moved ${d.path} → ${d.moveTo}${undoNote ? ` (${undoNote})` : ''}`);
            continue;
          }
          for (const hunk of hunks) {
            const search = hunk.before.join('\n');
            if (search.length === 0) {
              return `Error: hunk in ${d.path} has no context or removed lines — include a line to anchor the match.`;
            }
            const occurrences = content.split(search).length - 1;
            if (occurrences === 0) return `Error: hunk not found in ${d.path}.`;
            if (occurrences > 1) {
              return `Error: hunk matches ${occurrences} times in ${d.path} — add more surrounding context.`;
            }
            content = content.replace(search, hunk.after.join('\n'));
          }
          fs.writeFileSync(target, content, 'utf-8');
          const undoNote = pushEdit(root, {
            path: target,
            before,
            after: { content, existed: true },
          });
          results.push(
            `✓ Updated ${path.relative(root, target).replace(/\\/g, '/')} (${hunks.length} hunk${hunks.length === 1 ? '' : 's'})${undoNote ? ` (${undoNote})` : ''}`,
          );
        } else if (d.kind === 'delete') {
          const { target, error } = resolveInWorkspace(d.path);
          if (error) return error;
          if (!fs.existsSync(target)) return `Error: delete target not found: ${d.path}`;
          const before = captureFile(root, target);
          fs.rmSync(target, { force: true });
          const undoNote = pushEdit(root, {
            path: target,
            before,
            after: { content: '', existed: false },
          });
          results.push(`✓ Deleted ${d.path}${undoNote ? ` (${undoNote})` : ''}`);
        } else if (d.kind === 'move') {
          return 'Error: *** Move to: must follow an empty *** Update File: block (rename the updated file).';
        }
      }
      return withDiagnostics(results.join('\n'));
    },

    generate_image: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as {
        prompt: string;
        path: string;
        size?: string;
        style?: string;
        provider?: string;
        model?: string;
        confirmed?: boolean;
      };
      if (!args.prompt || !args.path) return 'Error: prompt and path parameters are required.';
      const { target, error } = resolveInWorkspace(args.path);
      if (error) return error;

      const isEnvMock = process.env.MUGIL_IDE_MOCK === '1';
      const resolvedProvider = (
        args.provider ||
        options.defaultImageProvider ||
        process.env.MUGIL_IDE_IMAGE_PROVIDER ||
        ''
      )
        .trim()
        .toLowerCase();
      const resolvedModel = (
        args.model ||
        options.defaultImageModel ||
        process.env.MUGIL_IDE_IMAGE_MODEL ||
        ''
      ).trim();

      if (!isEnvMock && resolvedProvider !== 'mock') {
        const cachedCloud = (options.availableModels || []).filter((m) => !m.isLocal);
        const advertisedImg = cachedCloud.filter((m) => m.supportsImageGen === true);
        if (!resolvedProvider || resolvedProvider === 'auto' || !resolvedModel) {
          const lines = [
            'Error: No image generation provider and model selected. Automatic default fallback is disabled.',
          ];
          if (advertisedImg.length > 0) {
            lines.push(
              `Image-generation capable models already advertised by your API catalog: ${advertisedImg
                .slice(0, 15)
                .map((m) => `${m.provider ? `${m.provider}:` : ''}${m.id}${m.isMoe ? ' [MoE]' : ''}`)
                .join(', ')}.`,
            );
          } else if (cachedCloud.length > 0) {
            const providersSeen = Array.from(
              new Set(cachedCloud.map((m) => m.provider).filter(Boolean)),
            ).join(', ');
            lines.push(
              `Your API catalog (${providersSeen || 'configured provider'}) currently lists ${cachedCloud.length} model(s), none explicitly flagged for image output. Open Generate Image to pick one and confirm capability, or pass explicit provider and model.`,
            );
          } else {
            lines.push(
              'Select a provider and model in Generate Image settings (Desktop: Menu → Generate Image; Android: Menu → Generate image), or pass explicit provider and model arguments.',
            );
          }
          return lines.join('\n');
        }

        const cachedForProvider = cachedCloud.filter(
          (m) => !m.provider || m.provider.toLowerCase() === resolvedProvider,
        );
        const cachedImgForProvider = cachedForProvider.filter((m) => m.supportsImageGen === true);
        const verifiedInCache = cachedImgForProvider.some((m) => m.id === resolvedModel);

        if (!verifiedInCache && options.lookupImageCatalog && args.confirmed !== true) {
          try {
            const catalog = await options.lookupImageCatalog(resolvedProvider);
            const verified =
              catalog.imageModels.some((m) => m.id === resolvedModel) || verifiedInCache;
            const mergedAdvised =
              catalog.imageModels.length > 0 ? catalog.imageModels : cachedImgForProvider;
            if (!verified) {
              if (mergedAdvised.length > 0) {
                const advised = mergedAdvised
                  .slice(0, 12)
                  .map((m) => `${m.id}${m.isMoe ? ' [MoE]' : ''}`)
                  .join(', ');
                return (
                  `Confirmation required: "${resolvedModel}" is not listed as image-generation capable in ${resolvedProvider}'s API catalog.\n` +
                  `Advised image-generation capable models already advertised by ${resolvedProvider}: ${advised}.\n` +
                  `Ask the user to switch to one of those models, or confirm "${resolvedModel}" supports image generation and retry with confirmed: true.`
                );
              }
              return (
                `Confirmation required: ${resolvedProvider}'s API catalog does not indicate whether "${resolvedModel}" supports image generation.\n` +
                `Please ask the user to ensure "${resolvedModel}" is capable of image generation, then retry with confirmed: true.`
              );
            }
          } catch {
            if (cachedImgForProvider.length > 0) {
              const advised = cachedImgForProvider
                .slice(0, 12)
                .map((m) => `${m.id}${m.isMoe ? ' [MoE]' : ''}`)
                .join(', ');
              return (
                `Confirmation required: "${resolvedModel}" is not listed as image-generation capable in ${resolvedProvider}'s cached API catalog.\n` +
                `Advised image-generation capable models: ${advised}.\n` +
                `Ask the user to switch to one of those models, or confirm "${resolvedModel}" supports image generation and retry with confirmed: true.`
              );
            }
            return (
              `Confirmation required: Could not inspect ${resolvedProvider}'s live catalog for "${resolvedModel}".\n` +
              `Please ask the user to ensure "${resolvedModel}" is capable of image generation, then retry with confirmed: true.`
            );
          }
        }
      }

      // The generator may rewrite the extension to match the bytes it wrote, so
      // snapshot the pre-write state of every path it could land on.
      const ext = path.extname(target);
      const stem = ext ? target.slice(0, target.length - ext.length) : target;
      const beforeByPath = new Map<string, ReturnType<typeof captureFile>>();
      for (const candidate of [
        stem + ext,
        stem + '.png',
        stem + '.jpg',
        stem + '.jpeg',
        stem + '.webp',
        stem + '.gif',
        stem + '.svg',
      ]) {
        if (fs.existsSync(candidate)) beforeByPath.set(candidate, captureFile(root, candidate));
      }
      try {
        const result = await generateImage({
          prompt: args.prompt,
          outputPath: target,
          size: args.size,
          style: args.style,
          provider: isEnvMock ? resolvedProvider || 'mock' : resolvedProvider,
          model: resolvedModel || undefined,
          noFallback: !isEnvMock && resolvedProvider !== 'mock',
          requireModel: !isEnvMock && resolvedProvider !== 'mock',
          workspaceRoot: root,
        });
        if (!result.success) {
          const details =
            result.error || result.fallbackReasons?.join('; ') || 'unknown image generation error';
          return `Error: image generation failed for ${result.provider}${resolvedModel ? ` (${resolvedModel})` : ''}: ${details}`;
        }
        invalidateCache();
        const written = path.resolve(root, result.path);
        const before = beforeByPath.get(written) ?? { content: '', existed: false };
        const isSvg = result.format === 'svg';
        const afterBuf = fs.existsSync(written) ? fs.readFileSync(written) : Buffer.alloc(0);
        const undoNote = pushEdit(root, {
          path: written,
          before,
          after: {
            content: isSvg ? afterBuf.toString('utf-8') : afterBuf.toString('base64'),
            existed: true,
            isBinary: !isSvg,
          },
        });
        const rel = result.path;
        const modelTag = result.model ? `, model: ${result.model}` : '';
        const warning = result.placeholder
          ? `\n⚠ No image provider produced an image — wrote a vector placeholder instead.${result.fallbackReasons?.length ? ` Tried: ${result.fallbackReasons.join('; ')}` : ''}`
          : '';
        return `✓ Generated image asset saved to ${rel} (${result.width}x${result.height}, ${result.format}, ${result.sizeBytes} bytes, provider: ${result.provider}${modelTag})${undoNote ? ` (${undoNote})` : ''}${warning}\nPreview available in file viewer: /api/file?path=${encodeURIComponent(rel)}`;
      } catch (err) {
        return `Error: failed to generate image: ${err instanceof Error ? err.message : String(err)}`;
      }
    },

    run_command: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as {
        command: string;
        timeout?: number;
        delta?: boolean;
        background?: boolean;
      };
      if (!args.command) return 'Error: command parameter is required.';
      // A token such as [MUGIL_SECRET_...] is only a placeholder for the model;
      // the shell needs the real value. Resolution happens here, in-process, and
      // the output is re-tokenized by the tool loop before it reaches the model.
      const command = globalSecretVault.resolve(args.command);
      const envTimeout = process.env.MUGIL_IDE_COMMAND_TIMEOUT
        ? Number(process.env.MUGIL_IDE_COMMAND_TIMEOUT)
        : NaN;
      const timeoutMs =
        typeof args.timeout === 'number' && args.timeout > 0
          ? args.timeout
          : Number.isFinite(envTimeout) && envTimeout > 0
            ? Math.floor(envTimeout)
            : 60_000;
      invalidateCache();

      // Long-lived dev servers must not inherit the tool's stdout/stderr pipes:
      // Node waits for those pipes to close, so `start /b`/`nohup` look like a
      // hang until the 60s timeout. Detach with ignored stdio and return a PID.
      if (args.background) {
        return new Promise<string>((resolve) => {
          const child = spawn(command, {
            cwd: root,
            shell: true,
            detached: true,
            windowsHide: true,
            stdio: 'ignore',
          });
          let settled = false;
          const finish = (message: string): void => {
            if (settled) return;
            settled = true;
            child.unref();
            resolve(message);
          };
          child.on('error', (err) =>
            finish(`Error: failed to start background command: ${err.message}`),
          );
          child.once('exit', (code, signal) => {
            finish(
              `Error: background command exited immediately (${code ?? signal ?? 'unknown'}).`,
            );
          });
          // Give spawn a moment to surface an immediate ENOENT/exit before returning.
          setTimeout(() => {
            finish(
              `✓ Started background command (pid ${child.pid ?? 'unknown'}). ` +
                `It keeps running after this tool returns; use browser open with its localhost URL to preview it. Stop it with PID ${child.pid ?? 'unknown'} if needed.`,
            );
          }, 150);
        });
      }

      return new Promise<string>((resolve) => {
        // spawn (not exec): execFile silently drops `detached`, so exec cannot
        // put the command in its own process group. Without that, a timeout
        // signals only the direct child and `nohup … &` grandchildren survive
        // the turn. The group kill below reaps the whole tree.
        const child = spawn(command, {
          cwd: root,
          shell: true,
          detached: process.platform !== 'win32',
          windowsHide: true,
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        const MAX_BUFFER = 4 * 1024 * 1024;
        const stdoutChunks: Buffer[] = [];
        const stderrChunks: Buffer[] = [];
        let buffered = 0;
        let timedOut = false;
        let settled = false;
        let killedForBuffer = false;
        const killTree = (signal: NodeJS.Signals): void => {
          try {
            if (process.platform !== 'win32' && child.pid) process.kill(-child.pid, signal);
            else child.kill(signal);
          } catch {
            // Already gone.
          }
        };
        const collect =
          (into: Buffer[]) =>
          (chunk: Buffer): void => {
            if (settled || killedForBuffer) return;
            buffered += chunk.length;
            if (buffered > MAX_BUFFER) {
              killedForBuffer = true;
              killTree('SIGKILL');
              return;
            }
            into.push(chunk);
          };
        child.stdout.on('data', collect(stdoutChunks));
        child.stderr.on('data', collect(stderrChunks));
        const timer = setTimeout(() => {
          timedOut = true;
          killTree('SIGTERM');
          // A shell that ignores SIGTERM must not outlive the turn either.
          const hard = setTimeout(() => killTree('SIGKILL'), 500);
          hard.unref?.();
        }, timeoutMs);
        timer.unref?.();
        const finish = (code: number | null, signal: NodeJS.Signals | null): void => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const stdout = Buffer.concat(stdoutChunks).toString('utf-8');
          const stderr = Buffer.concat(stderrChunks).toString('utf-8');
          const failed = timedOut || killedForBuffer || code !== 0 || signal !== null;
          if (!failed) {
            let out = compressCommandOutput(stdout || stderr || '', { command }).text;
            if (args.delta !== false) {
              out = applyDeltaMode(command, out).text;
            }
            resolve(out);
            return;
          }
          const combined = [
            stdout,
            stderr,
            timedOut ? `(command timed out after ${timeoutMs}ms)` : undefined,
            killedForBuffer ? `(output exceeded ${MAX_BUFFER} bytes; command killed)` : undefined,
            signal && !timedOut ? `(terminated by ${signal})` : undefined,
          ]
            .filter(Boolean)
            .join('\n');
          let out = compressCommandOutput(`Command failed:\n${combined}`, { command }).text;
          if (args.delta !== false) {
            out = applyDeltaMode(command, out).text;
          }
          resolve(out);
        };
        child.on('error', (err) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(
            compressCommandOutput(`Command failed:\n${err.message}`, { command: command }).text,
          );
        });
        child.on('close', (code, signal) => finish(code, signal));
        if (options.signal) {
          options.signal.addEventListener(
            'abort',
            () => {
              killTree('SIGKILL');
              finish(null, 'SIGKILL');
            },
            { once: true },
          );
        }
      });
    },
    todowrite: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { todos?: TodoItem[] };
      const todos = Array.isArray(args.todos)
        ? args.todos
            .filter((t) => t && typeof t.content === 'string' && t.content.trim().length > 0)
            .map((t) => ({
              content: t.content.trim(),
              status:
                t.status && ['pending', 'in_progress', 'completed', 'canceled'].includes(t.status)
                  ? t.status
                  : ('pending' as const),
            }))
        : [];
      todoStore.set(root, todos);
      return todos.length > 0
        ? `✓ Task list updated (${todos.length} items).`
        : '✓ Task list cleared.';
    },

    todoread: async (_call: ToolCall): Promise<string> => {
      const todos = todoStore.get(root) ?? [];
      if (todos.length > 0) {
        const mark: Record<TodoItem['status'], string> = {
          pending: ' ',
          in_progress: '~',
          completed: 'x',
          canceled: '-',
        };
        const lines = todos.map(
          (t, i) => `  [${mark[t.status]}] ${i + 1}. ${t.content} (${t.status})`,
        );
        return `Todo list (${todos.length}):\n${lines.join('\n')}`;
      }

      // If active session list is empty, scan workspace for disk files (e.g. broken-placeholder-links.md, TODO.md)
      const skipDirs = new Set([
        '.git',
        '.mugil',
        '.claude',
        '.gemini',
        'node_modules',
        'dist',
        'build',
        '.cache',
        'coverage',
        '.idea',
        '.vscode',
        'tests',
        'test',
      ]);
      const foundFiles: Array<{ name: string; fullPath: string; lineCount: number; preview: string }> = [];

      const isDocFile = (filename: string): boolean => {
        const lower = filename.toLowerCase();
        if (
          lower.includes('.test.') ||
          lower.includes('.spec.') ||
          lower.endsWith('.test.ts') ||
          lower.endsWith('.test.js') ||
          lower.endsWith('.spec.ts') ||
          lower.endsWith('.spec.js')
        ) {
          return false;
        }
        return (
          lower.endsWith('.md') ||
          lower.endsWith('.markdown') ||
          lower.endsWith('.txt') ||
          lower.endsWith('.org') ||
          lower === 'todo' ||
          lower === 'tasks'
        );
      };

      const scanDir = (dir: string, depth: number) => {
        if (depth > 2) return;
        try {
          const entries = fs.readdirSync(dir, { withFileTypes: true });
          for (const entry of entries) {
            if (entry.isDirectory()) {
              if (!skipDirs.has(entry.name) && !entry.name.startsWith('.')) {
                scanDir(path.join(dir, entry.name), depth + 1);
              }
            } else if (entry.isFile() && isDocFile(entry.name)) {
              const nameLower = entry.name.toLowerCase();
              if (
                nameLower.includes('todo') ||
                nameLower.includes('task') ||
                nameLower.includes('broken') ||
                nameLower.includes('audit') ||
                nameLower.includes('plan') ||
                nameLower.includes('roadmap') ||
                nameLower.includes('fixme') ||
                nameLower.includes('checklist')
              ) {
                const fullPath = path.join(dir, entry.name);
                const relPath = path.relative(root, fullPath);
                try {
                  const text = fs.readFileSync(fullPath, 'utf8');
                  const lines = text.split(/\r?\n/);
                  const preview = lines.slice(0, 100).join('\n');
                  foundFiles.push({ name: relPath, fullPath, lineCount: lines.length, preview });
                } catch {
                  // ignore unreadable files
                }
              }
            }
          }
        } catch {
          // ignore directory read errors
        }
      };

      scanDir(root, 0);

      let readmeSection: string | undefined;
      const readmePath = path.join(root, 'README.md');
      if (fs.existsSync(readmePath)) {
        try {
          const readmeText = fs.readFileSync(readmePath, 'utf8');
          const placeholderMatch = readmeText.match(
            /##\s+(?:Placeholders|TODO|Pending|Tasks|Roadmap)[^\n]*\n([\s\S]*?)(?=\n##|\s*$)/i,
          );
          if (placeholderMatch && placeholderMatch[0]) {
            readmeSection = placeholderMatch[0].trim().slice(0, 2000);
          }
        } catch {
          // ignore
        }
      }

      if (foundFiles.length > 0 || readmeSection) {
        const sections: string[] = [];
        sections.push('(no todos yet in active session — use todowrite to create an active list)');
        sections.push('Found workspace task/audit files on disk:');
        for (const f of foundFiles) {
          sections.push(`- ${f.name} (${f.lineCount} lines)`);
        }
        if (readmeSection) {
          sections.push('- README.md (contains pending/placeholders section)');
        }
        sections.push('');

        for (const f of foundFiles.slice(0, 3)) {
          sections.push(`--- ${f.name} ---`);
          sections.push(f.preview);
          if (f.lineCount > 100) {
            sections.push(`... (${f.lineCount - 100} more lines; use read_file("${f.name}") to read full file)`);
          }
          sections.push('');
        }

        if (readmeSection) {
          sections.push('--- README.md (Pending / Placeholders section) ---');
          sections.push(readmeSection);
          sections.push('');
        }

        sections.push('Inspect these pending points to answer the user or use todowrite to initialize an active tracking list.');
        return sections.join('\n');
      }

      return '(no todos yet — use todowrite to create a task list for multi-step work)';
    },

    skill: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { name: string };
      if (!args.name) return 'Error: name parameter is required.';
      const listed = discoverSkills(root);
      if (listed.some((s) => s.name === args.name && !s.enabled)) {
        return `Error: skill "${args.name}" is disabled in this workspace (.mugil/config.json).`;
      }
      const content = loadSkill(root, args.name);
      if (content === null) {
        const available = listed
          .filter((s) => s.enabled)
          .map((s) => s.name)
          .join(', ');
        return `Error: unknown skill "${args.name}". Available skills: ${available || '(none)'}`;
      }
      return content;
    },

    webfetch: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { url: string; maxChars?: number };
      if (!args.url) return 'Error: url parameter is required.';
      if (!webfetchEnabled) {
        return 'Error: webfetch is disabled by policy. Enable web access in session setup or set MUGIL_IDE_ENABLE_WEBFETCH=1.';
      }
      let parsed: URL;
      try {
        const sanitizedUrl = sanitizeOutbound(args.url, { destinationUrl: args.url });
        parsed = new URL(sanitizedUrl);
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'SecretLeakError') throw err;
        return `Error: invalid URL: ${args.url}`;
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return `Error: only http:// and https:// URLs are supported (got ${parsed.protocol}//).`;
      }

      const dnsLookup = options.dnsLookupFn ?? dns.lookup;
      const fetchFn = options.fetchFn ?? globalThis.fetch;

      let currentUrl = parsed;
      let response: Response | undefined;
      const MAX_REDIRECTS = 5;

      try {
        for (let redirectCount = 0; redirectCount <= MAX_REDIRECTS; redirectCount++) {
          const currentHostname = currentUrl.hostname;
          if (currentHostname === 'localhost' || isRestrictedIp(currentHostname)) {
            return `Error: webfetch to local or private network host "${currentHostname}" is forbidden for security.`;
          }
          try {
            const lookup = await dnsLookup(currentHostname);
            if (isRestrictedIp(lookup.address)) {
              return `Error: host "${currentHostname}" resolves to private address ${lookup.address} (forbidden).`;
            }
          } catch (err: unknown) {
            return `Error: DNS lookup failed for host "${currentHostname}": ${err instanceof Error ? err.message : String(err)}`;
          }

          response = await fetchFn(currentUrl, {
            redirect: 'manual',
            signal: AbortSignal.timeout(WEBFETCH_TIMEOUT_MS),
          });

          if ([301, 302, 303, 307, 308].includes(response.status)) {
            const location = response.headers.get('location');
            if (!location) {
              return `Error: HTTP ${response.status} redirect without Location header.`;
            }
            if (redirectCount === MAX_REDIRECTS) {
              return `Error: too many redirects (max ${MAX_REDIRECTS}).`;
            }
            try {
              currentUrl = new URL(location, currentUrl);
            } catch {
              return `Error: invalid redirect URL: ${location}`;
            }
            if (currentUrl.protocol !== 'http:' && currentUrl.protocol !== 'https:') {
              return `Error: only http:// and https:// URLs are supported in redirects (got ${currentUrl.protocol}//).`;
            }
            continue;
          }
          break;
        }

        if (!response) {
          return `Error: no response received for ${args.url}`;
        }
        if (!response.ok) {
          return `Error: HTTP ${response.status} ${response.statusText} for ${args.url}`;
        }
        const contentType = response.headers.get('content-type') ?? '';
        const isText =
          contentType === '' ||
          /^(text\/|application\/(json|xml|xhtml\+xml|javascript))/.test(contentType);
        const raw = await response.text();
        if (!isText) {
          return `[non-text content (${contentType || 'unknown'}) — cannot render]`;
        }
        const text = htmlToText(raw.slice(0, WEBFETCH_MAX_BYTES));
        const limit = Math.max(1000, Math.min(20_000, args.maxChars ?? 8000));
        const truncated =
          text.length > limit
            ? `${text.slice(0, limit)}\n… (truncated at ${limit} chars; pass maxChars to adjust)`
            : text;
        return compressCommandOutput(truncated, { maxLineLength: 400 }).text || '(empty page)';
      } catch (err: unknown) {
        return `Error: webfetch failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    },

    websearch: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { query: string; numResults?: number };
      if (!args.query) return 'Error: query parameter is required.';
      if (!websearchEnabled) {
        return 'Error: websearch is disabled. Set MUGIL_IDE_ENABLE_EXA=1 to enable (uses Exa AI hosted MCP, no key required for casual use).';
      }
      const sanitizedQuery = sanitizeOutbound(args.query, { destinationUrl: EXA_MCP_URL });
      try {
        const bundle = await getExaBundle(options.websearchConnect);
        const executor = bundle.registry[EXA_TOOL_NAME];
        if (!executor) {
          return `Error: websearch unavailable (${bundle.errors.join('; ') || `Exa server exposed no ${EXA_TOOL_NAME} tool`}).`;
        }
        const numResults = Math.max(1, Math.min(WEBSEARCH_MAX_RESULTS, args.numResults ?? 5));
        const out = await executor({
          id: call.id,
          name: EXA_TOOL_NAME,
          arguments: JSON.stringify({ query: sanitizedQuery, numResults }),
        });
        return out.length > 8000
          ? `${out.slice(0, 8000)}\n… (search results truncated at 8000 chars)`
          : out;
      } catch (err: unknown) {
        return `Error: websearch failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    },

    lsp: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as {
        operation?: string;
        path: string;
        line?: number;
        character?: number;
      };
      const operations = ['goToDefinition', 'findReferences', 'hover'];
      if (!args.operation || !operations.includes(args.operation)) {
        return `Error: operation must be one of: ${operations.join(', ')}.`;
      }
      if (!args.path) return 'Error: path parameter is required.';
      if (!lspEnabled) {
        return 'Error: the lsp tool is disabled. Set MUGIL_IDE_ENABLE_LSP=1 and install a language server (npm i -g typescript-language-server).';
      }
      const { target, error } = resolveInWorkspace(args.path);
      if (error) return error;
      if (!fs.existsSync(target)) return `Error: file not found: ${args.path}`;
      const line = Math.max(0, (args.line ?? 1) - 1);
      const character = Math.max(0, (args.character ?? 1) - 1);
      try {
        const client = await getLspClient(root, options.lspConnect);
        const op = args.operation as 'goToDefinition' | 'findReferences' | 'hover';
        const out = await client[op](target, line, character);
        return compressCommandOutput(out, { maxLineLength: 400 }).text;
      } catch (err) {
        return `Error: LSP request failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    },

    read_blob: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as { id: string; offset?: number; limit?: number };
      if (!args.id) return 'Error: id parameter is required.';
      const res = globalBlobStore.readChunk(args.id, args.offset ?? 0, args.limit ?? 2000);
      if (!res) {
        return `Error: blob "${args.id}" not found or expired from cache.`;
      }
      const marker = res.hasMore
        ? `\n\n… [more data available in ${args.id} (total ${res.total} chars); request with offset: ${(args.offset ?? 0) + res.text.length}]`
        : `\n\n[end of ${args.id} (${res.total} chars total)]`;
      return res.text + marker;
    },

    question: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as {
        header?: string;
        question: string;
        options?: string[];
      };
      if (!args.question) return 'Error: question parameter is required.';
      const choices = Array.isArray(args.options)
        ? args.options
            .filter((o) => typeof o === 'string' && o.trim().length > 0)
            .map((o) => o.trim())
            .slice(0, 6)
        : [];
      if (choices.length < 2) {
        return 'Error: provide 2-6 answer options for the user to choose from.';
      }
      if (!options.onQuestion) {
        return 'Error: no interactive question handler is wired (headless mode) — decide yourself or proceed with the most reasonable option.';
      }
      try {
        const answer = await options.onQuestion({
          header: args.header,
          question: args.question,
          options: choices,
        });
        return `User answered: ${answer}`;
      } catch (err) {
        return `Error: question failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    },

    task: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as {
        description: string;
        mode?: 'explore' | 'general';
      };
      if (!args.description) return 'Error: description parameter is required.';
      if (!options.handoff) {
        return 'Error: the task tool needs a handoff (engine) wired in to run subagents.';
      }
      const mode = args.mode === 'general' ? 'general' : 'explore';
      const subTools = WORKSPACE_TOOL_DEFINITIONS.filter(
        (t) =>
          t.name !== 'task' &&
          !disabledTools.has(t.name) &&
          (websearchEnabled || t.name !== 'websearch') &&
          (lspEnabled || t.name !== 'lsp'),
      );
      const subRegistry: ToolRegistry = { ...registry };
      delete subRegistry.task;
      const subPermission =
        mode === 'explore'
          ? createPermissionCheck(EXPLORE_POLICY)
          : (options.subagentPermission ?? createPermissionCheck(defaultPolicyForMode('act')));
      const loop = new ToolLoop({
        handoff: options.handoff,
        // Defaults to the process-wide debugger the Web UI toggles: subagent
        // tool calls pause there too, not just the parent loop's.
        stepDebugger: options.stepDebugger ?? globalStepDebugger,
        maxIterations: subagentMaxIterations,
        // Stream the subagent's internal tool calls to the caller (live status).
        onTool: (call) => options.onSubagentTool?.(mode, call),
      });
      const result = await loop.run(
        [
          {
            role: 'system',
            content: mode === 'explore' ? SUBAGENT_EXPLORE_PROMPT : SUBAGENT_GENERAL_PROMPT,
          },
          { role: 'user', content: args.description },
        ],
        {
          tools: subTools,
          registry: subRegistry,
          permission: subPermission,
          preferredModel: options.subagentModel,
          signal: options.signal,
        },
      );
      const content = result.content.trim();
      if (content.length === 0) return `[subagent (${mode}) returned no text]`;
      return compressCommandOutput(cavemanStrategy(content).text, { maxLineLength: 400 }).text;
    },

    browser: async (call: ToolCall): Promise<string> => {
      const args = parseToolArguments(call) as BrowserActionArgs;
      if (!args.action) return 'Error: action parameter is required.';
      try {
        return await browserManager.run(args);
      } catch (err: unknown) {
        return `Error: browser action failed: ${err instanceof Error ? err.message : String(err)}`;
      }
    },
  };

  const baseTools =
    disabledTools.size === 0 && websearchEnabled && lspEnabled && webfetchEnabled
      ? WORKSPACE_TOOL_DEFINITIONS
      : WORKSPACE_TOOL_DEFINITIONS.filter(
          (t) =>
            !disabledTools.has(t.name) &&
            (webfetchEnabled || t.name !== 'webfetch') &&
            (websearchEnabled || t.name !== 'websearch') &&
            (lspEnabled || t.name !== 'lsp'),
        );
  const advertisedImgModels = (options.availableModels || []).filter(
    (m) => !m.isLocal && m.supportsImageGen === true,
  );
  const tools =
    advertisedImgModels.length > 0
      ? baseTools.map((t) => {
          if (t.name !== 'generate_image') return t;
          const summary = advertisedImgModels
            .slice(0, 12)
            .map((m) => `${m.provider ? `${m.provider}:` : ''}${m.id}${m.isMoe ? ' [MoE]' : ''}`)
            .join(', ');
          return {
            ...t,
            description: `${t.description} Image-generation capable models already advertised by the user's API catalog: ${summary}.`,
          };
        })
      : baseTools;
  return {
    tools,
    toolRegistry: registry,
  };
}
