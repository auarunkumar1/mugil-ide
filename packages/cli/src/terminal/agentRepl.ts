import * as fs from 'node:fs';
import * as path from 'node:path';
import type {
  Engine,
  ChatMessage,
  PipelineEvent,
  ModelSpec,
  PermissionCheck,
  ToolCall,
  ToolPermissionAction,
  McpToolsBundle,
  SessionEntry,
  SessionStats,
  ExecutionTopology,
  Usage,
  BrowserFrame,
  BrowserState,
  ImageAttachment,
} from '@mugil-ide/core';
import {
  fetchProviderModels,
  fetchImageModelsFromProvider,
  buildRuntimeIdentityPrompt,
  inferModelDeveloper,
  providerDisplayName,
  undoLast,
  buildCodeGraph,
  queryCodeGraph,
  createWorkspaceTools,
  ReadLedger,
  RepoMapSession,
  BrowserSessionManager,
  autoCompactHistory,
  computeCompactionThreshold,
  countTokens,
  getHistoryBudget,
  getMaxToolIterations,
  getThinkingLevel,
  inputSavingsPercent,
  defaultSavingsBreakdown,
  optimisticSavingsPercent,
  type SavingsBreakdown,
  buildStableEnvironmentContext,
  buildVolatileEnvironmentContext,
  createPermissionCheck,
  defaultPolicyForMode,
  applyPermissionOverrides,
  diagnosticsEnabledFromEnv,
  readUserEnv,
  connectMcpServers,
  parseMcpServerConfigs,
  skillsContextBlock,
  triggeredSkillsBlock,
  loadSkill,
  globalSecretVault,
  discoverSkills,
  setSkillEnabled,
  createSkill,
  listSkillAssets,
  CURATED_GALLERY_SKILLS,
  installFromGallery,
  installFromUrl,
  uninstallSkill,
  getCredits,
  renderConversationForSummary,
  saveSession,
  loadSessionFile,
  sessionFilePath,
  listSessions,
  clearSession,
  namedSessionPath,
  loadMode,
  saveMode,
  GENERAL_CHAT_WORKSPACE_KEY,
  generalChatSessionFilePath,
  loadChatOnly,
  saveChatOnly,
  llamacpp,
  DEFAULT_OPENROUTER_MODELS,
  DEFAULT_OPENAI_MODELS,
  DEFAULT_ANTHROPIC_MODELS,
  DEFAULT_OLLAMA_MODELS,
  DEFAULT_LMSTUDIO_MODELS,
  DEFAULT_LOCAL_MODELS,
  DEFAULT_VERCEL_MODELS,
  DEFAULT_CLOUDFLARE_MODELS,
  DEFAULT_TOGETHER_MODELS,
  DEFAULT_OPENCODE_MODELS,
  type ConversationTurn,
} from '@mugil-ide/core';
import {
  ANSI,
  c,
  bold,
  dim,
  cyan,
  green,
  yellow,
  red,
  magenta,
  formatMarkdown,
  StreamMarkdown,
} from './ansi.js';

/** Structured live events mirroring the terminal stream for rich clients (Android UI). */
export type AgentLiveEvent =
  | { type: 'turn_start'; turnId: number; prompt: string }
  | { type: 'thinking'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'tool_call'; name: string; args: Record<string, unknown>; summary: string }
  | { type: 'tool_result'; name: string; ok: boolean; result: string }
  | { type: 'compacted'; scope: string; removedCount: number; savedTokens: number }
  | { type: 'refined'; originalTokens: number; refinedTokens: number; savingsPct: number }
  | { type: 'turn_error'; message: string; aborted: boolean }
  | { type: 'turn_stopping' };

/** Tools that need a desktop OS / child processes and are hidden in the mobile profile. */
export const MOBILE_DISABLED_TOOLS = ['run_command', 'browser', 'lsp'];

/** Tools disabled in no-project chat mode (keeps websearch, webfetch, question, generate_image). */
export const CHAT_ONLY_DISABLED_TOOLS = [
  'read_file',
  'read_symbol',
  'read_skeleton',
  'list_files',
  'search_code',
  'codegraph',
  'write_file',
  'edit_file',
  'apply_patch',
  'run_command',
  'todowrite',
  'todoread',
  'skill',
  'lsp',
  'read_blob',
  'task',
  'browser',
];

export function isMobileProfile(env: NodeJS.ProcessEnv = process.env): boolean {
  return String(env.MUGIL_IDE_PROFILE || '').toLowerCase() === 'mobile';
}

export interface ReplIO {
  write: (data: string) => void;
  onLine?: (cb: (line: string) => void) => void;
  onExit?: () => void;
  onTurnComplete?: (turn: SessionTurn) => void;
  onModelChange?: (model: string, provider?: string) => void;
  onWorkspaceChange?: (workspace: string) => void;
  onChatModeChange?: (chatOnly: boolean) => void;
  /** Structured live events for clients that do not parse the ANSI terminal stream. */
  onAgentEvent?: (event: AgentLiveEvent) => void;
  /** Live screenshot/state from the agent's browser session, for the Browser pane. */
  onBrowserFrame?: (frame: BrowserFrame) => void;
  onBrowserState?: (state: BrowserState) => void;
  /** Live Coder + Critic workflow state for the prominent activity indicator. */
  onWorkflowState?: (state: DualWorkflowState) => void;
}

export interface DualWorkflowConfig {
  enabled: boolean;
  coderModel: string;
  coderProvider?: string;
  criticModel: string;
  criticProvider?: string;
  /** Planner, reviewer, or both. */
  criticDuties: 'plan' | 'review' | 'both';
  /** Maximum automatic coder→critic cycles before pausing for the user. */
  maxCycles: number;
}

export type WorkflowStatus =
  | 'idle'
  | 'running'
  | 'awaiting_decision'
  | 'completed'
  | 'failed'
  | 'stopped';

export interface DualWorkflowState {
  enabled: boolean;
  status: WorkflowStatus;
  phase: 'idle' | 'planning' | 'implementing' | 'reviewing' | 'paused' | 'done';
  role?: 'coder' | 'critic';
  model?: string;
  cycle: number;
  maxCycles: number;
  startedAt?: number;
  roleStartedAt?: number;
  message?: string;
  verdict?: 'pass' | 'changes_required' | 'unclear';
  unresolved?: string;
  config: DualWorkflowConfig;
}

const DEFAULT_WORKFLOW_CONFIG: DualWorkflowConfig = {
  enabled: false,
  coderModel: '',
  criticModel: '',
  criticDuties: 'both',
  maxCycles: 3,
};

export interface SessionTurn {
  id: number;
  prompt: string;
  response: string;
  model: string;
  timestamp: number;
  tokens: { prompt: number; completion: number; total: number; saved: number };
  toolsCalled: Array<{ name: string; args: any; result?: string; ok?: boolean }>;
  filesModified: string[];
  isLocal?: boolean;
  /** True when the offline/mock responder produced this turn instead of a real model. */
  mock?: boolean;
  provider?: string;
  topology?: ExecutionTopology;
}

/**
 * Act mode: the agent is expected to carry work out on disk, not describe it.
 */
const ACT_MODE_INSTRUCTION =
  "You are an autonomous coding agent operating inside the user's active workspace with direct tool access. " +
  'You have direct real-time access to inspect and modify local files through your tools; NEVER claim you cannot see the workspace or files. ' +
  'When the user asks questions about the workspace, files, pending tasks, or project status, ALWAYS inspect the workspace files first using your exploration tools (list_files, read_file, search_code, todoread) rather than guessing or reciting from memory. ' +
  'You must only report files and tasks that actually exist on disk in the current workspace. ' +
  'When asked to create, modify, or delete files, use the appropriate tools (write_file, edit_file, apply_patch, run_command) to make the actual changes on disk. ' +
  'When previewing or testing a website, webapp, or localhost/127.0.0.1 URL, use the `browser` tool (`open`, `snapshot`, `screenshot`, `click`) — its page is mirrored in the IDE Browser pane. Start long-lived dev servers with `run_command` and `background: true` (not `start`/`nohup`), then call `browser open`; do not use curl/run_command for visual verification. When presenting tabular data, use standard GFM tables: a header row, a separator row, and one row per line; do not wrap tables in code fences or collapse multiple rows onto one line. ' +
  'Do not just describe what you would do — do it using your tools. Do not stop at planning. Read if you need context, then immediately execute the changes using your tools. Never return a plan or todo list without also executing the work.';

const PLAN_MODE_INSTRUCTION =
  "You are a planning agent in READ-ONLY plan mode operating inside the user's active workspace with direct tool access. " +
  'You have direct real-time access to inspect local files through your tools; NEVER claim you cannot see the workspace or files. ' +
  'When asked about the project or pending tasks, ALWAYS inspect the workspace first using your exploration tools (list_files, read_file, search_code, todoread) to verify what actually exists on disk. ' +
  'Only reference files and tasks physically present in this workspace. ' +
  'Use the read tools (read_file, read_skeleton, list_files, search_code, codegraph, lsp, skill, webfetch, websearch) and todowrite to gather context and build a plan. ' +
  'Do NOT call write_file, edit_file, apply_patch or run_command — they are denied by policy in this mode, and asking again just wastes tokens. ' +
  'Deliver: (1) the files and symbols you found, with file:line references, (2) a concrete ordered plan of the changes to make, (3) any risks, unknowns or decisions you need the user to make. ' +
  'Be specific enough that the work can be executed mechanically. Do not write placeholder code — describe the changes instead.';

const CHAT_ONLY_INSTRUCTION =
  'You are a helpful, concise AI assistant in general chat mode with no project folder attached. ' +
  'Do not claim to inspect, read, or modify local files or run shell commands. ' +
  'When presenting tabular data, use standard GFM tables (header row, separator row, one row per line) and clean fenced code blocks with language tags for code snippets. ' +
  'Answer directly and accurately.';

export interface ReplSessionStats {
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  cacheHits: number;
  requests: number;
  /** Compressible input tokens removed by the token modules. */
  tokensSaved: number;
  /** Compressible input tokens that were still sent (post-compression). */
  compressibleTokens: number;
  estimatedCost: number;
  /** Turns served by a cloud model whose pricing was unknown (excluded from estimatedCost). */
  unknownCostRequests?: number;
  filesModified: Set<string>;
  savingsBreakdown: SavingsBreakdown;
  optimisticTokensSaved: number;
}

export interface AgentReplOptions {
  /**
   * Interactive handler for the `question` tool. The web server wires this to
   * a browser picker over WebSocket; without it the tool reports that no
   * handler is wired (headless callers never hang).
   */
  onQuestion?: (q: { header?: string; question: string; options: string[] }) => Promise<string>;
  /**
   * Interactive approval handler for `ask`-gated tool calls. The web server
   * wires this to an approval modal over WebSocket; without it, `ask` actions
   * are treated as denied (headless callers never auto-approve).
   */
  onAsk?: (call: ToolCall) => boolean | Promise<boolean>;
  /**
   * Shared browser session supplied by the IDE server so the screenshot pane
   * and the agent tools share one long-lived Chrome/Edge instance. CLI callers
   * omit it and get a lazily-created per-session manager.
   */
  browserManager?: BrowserSessionManager;
}

export class AgentRepl {
  private engine: Engine;
  private io: ReplIO;
  private options: AgentReplOptions;
  private activeModel: string;
  private mode: 'plan' | 'act' = 'act';
  private chatOnly = false;
  private topology: ExecutionTopology =
    (process.env.MUGIL_IDE_TOPOLOGY as ExecutionTopology) || 'auto';
  /** Abort handle for the turn currently in flight; null when idle. */
  private turnAbort: AbortController | null = null;
  private isProcessing = false;
  /** True for the whole duration of a multi-role workflow, including role handoffs. */
  private workflowActive = false;
  private workflowStopRequested = false;
  private workflowConfig: DualWorkflowConfig = { ...DEFAULT_WORKFLOW_CONFIG };
  private workflowState: DualWorkflowState = {
    enabled: false,
    status: 'idle',
    phase: 'idle',
    cycle: 0,
    maxCycles: 3,
    config: { ...DEFAULT_WORKFLOW_CONFIG },
  };
  private activeRole: 'coder' | 'critic' | undefined;
  private pendingWorkflowTurn: {
    prompt: string;
    images?: ImageAttachment[];
    cycle: number;
    plan: string;
    startModel: string;
    startProvider: string;
    startMode: 'plan' | 'act';
  } | null = null;
  private workflowStartModel: { model: string; provider: string; mode: 'plan' | 'act' } | null = null;
  private workflowFailureMessage: string | null = null;
  private lastTurnAborted = false;
  /** Set after the first autosave failure so the warning prints once per run. */
  private autoSaveFailed = false;
  private messageHistory: ChatMessage[] = [];
  public turns: SessionTurn[] = [];
  private shimmerInterval: NodeJS.Timeout | null = null;
  private shimmerHue = 0;
  private mcpConnecting: Promise<McpToolsBundle> | null = null;
  public stats: ReplSessionStats = AgentRepl.defaultStats();
  private terminalColumns = (typeof process !== 'undefined' && process.stdout?.columns) || 80;
  private secretUnsubscribe?: () => void;
  private activeStreamMarkdown?: StreamMarkdown;
  private lastUsage?: Usage;
  private backgroundDigest: { turnCount: number; summary: string; workspace: string } | null = null;
  private backgroundCompacting = false;
  /** Per-session read ledger: repeat reads of unchanged lines become stubs (T3). */
  private readonly readLedger = new ReadLedger();
  /**
   * Session-pinned repo map: built once per workspace/session, refreshed only
   * when the code-graph revision changes, keeping the cached Layer 1 prefix
   * byte-identical across edits (updates travel in Layer 4).
   */
  private readonly repoMapSession = new RepoMapSession();
  /** Latest compaction v2 checkpoint, shown in the efficiency panel. */
  private lastCheckpointInfo: {
    text: string;
    removedCount: number;
    savedTokens: number;
    at: number;
  } | null = null;
  private browserManager?: BrowserSessionManager;
  private ownsBrowserManager = false;

  constructor(engine: Engine, io: ReplIO, initialModel?: string, options: AgentReplOptions = {}) {
    this.engine = engine;
    this.io = io;
    this.options = options;
    this.browserManager = options.browserManager;
    this.ownsBrowserManager = !options.browserManager;
    this.activeModel =
      initialModel ||
      process.env.MUGIL_IDE_MODEL ||
      (engine.config.models && engine.config.models[0]?.id) ||
      'openrouter/auto';
    // Restore persisted mode (default: 'act'). Scoped to this workspace, with
    // an explicit env override taking precedence. MUGIL_IDE_MODE used to be
    // written to the global user env file, which made plan mode in one repo
    // silently apply to every other repo on the machine.
    const savedMode = process.env.MUGIL_IDE_MODE || loadMode();
    if (savedMode === 'plan' || savedMode === 'act') {
      this.mode = savedMode;
    }
    this.chatOnly =
      process.env.MUGIL_IDE_CHAT_ONLY === '1'
        ? true
        : process.env.MUGIL_IDE_CHAT_ONLY === '0'
          ? false
          : loadChatOnly();
    // Auto-resume the last session for this workspace or global chat mode.
    const resumed = this.chatOnly
      ? loadSessionFile(generalChatSessionFilePath(), GENERAL_CHAT_WORKSPACE_KEY)
      : loadSessionFile();
    this.restoreSessionEntries(resumed.entries);
    this.restoreSessionStats(resumed.stats);
    if (!this.chatOnly) this.restorePausedWorkflow();

    // Non-blocking secret discovery alert banner
    this.secretUnsubscribe = globalSecretVault.onSecretDiscovered((event) => {
      this.io.write(
        `\r\n  ${yellow('⚠️')} ${bold('[Secret Protected]')}: Detected and vaulted ${event.count} credential${event.count === 1 ? '' : 's'} (${event.types.join(', ')}). Local placeholders substituted.\r\n`,
      );
    });
  }

  /** Fresh zeroed stats — used at construction and on `/reset`. */
  private static defaultStats(): ReplSessionStats {
    return {
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      cacheHits: 0,
      requests: 0,
      tokensSaved: 0,
      compressibleTokens: 0,
      estimatedCost: 0,
      unknownCostRequests: 0,
      filesModified: new Set<string>(),
      savingsBreakdown: defaultSavingsBreakdown(),
      optimisticTokensSaved: 0,
    };
  }

  /** Lazily creates the session this REPL owns; server-supplied managers pass through. */
  private ensureBrowserManager(): BrowserSessionManager {
    if (!this.browserManager) {
      this.browserManager = new BrowserSessionManager(process.cwd(), undefined, {
        onFrame: (frame) => this.io.onBrowserFrame?.(frame),
        onState: (state) => this.io.onBrowserState?.(state),
      });
    }
    return this.browserManager;
  }

  /** Closes long-lived connections (MCP stdio children). */
  public async dispose(): Promise<void> {
    if (this.ownsBrowserManager) {
      await this.browserManager?.close().catch(() => {});
      this.browserManager = undefined;
    }
    if (this.secretUnsubscribe) {
      this.secretUnsubscribe();
      this.secretUnsubscribe = undefined;
    }
    if (this.mcpConnecting) {
      try {
        const bundle = await this.mcpConnecting;
        await bundle.close();
      } catch {
        // best-effort teardown
      }
      this.mcpConnecting = null;
    }
  }

  public getActiveModel(): string {
    return this.activeModel;
  }

  public getMode(): 'plan' | 'act' {
    return this.mode;
  }

  public setColumns(cols: number): void {
    if (cols > 0) {
      this.terminalColumns = cols;
      if (this.activeStreamMarkdown) {
        this.activeStreamMarkdown.setColumns(cols);
      }
    }
  }

  public getColumns(): number {
    return this.terminalColumns;
  }

  public setMode(mode: 'plan' | 'act'): void {
    this.mode = mode;
  }

  public isChatOnly(): boolean {
    return this.chatOnly;
  }

  public setChatOnly(enabled: boolean): void {
    const next = Boolean(enabled);
    if (next === this.chatOnly) return;
    if (this.isTurnActive) {
      this.io.write(
        `\r\n  ${yellow('⚠')} Stop the running turn before switching chat mode.\r\n\r\n`,
      );
      return;
    }
    // Save outgoing conversation in its own isolated store before switching.
    if (this.messageHistory.length > 0 || this.turns.length > 0) {
      this.autoSaveSession(process.cwd());
    }
    this.chatOnly = next;
    saveChatOnly(next);
    this.messageHistory = [];
    this.turns = [];
    this.readLedger.invalidateAll();
    this.repoMapSession.reset();
    this.stats = AgentRepl.defaultStats();
    this.backgroundDigest = null;
    this.lastUsage = undefined;
    const resumed = next
      ? loadSessionFile(generalChatSessionFilePath(), GENERAL_CHAT_WORKSPACE_KEY)
      : loadSessionFile(sessionFilePath(process.env, process.cwd()), process.cwd());
    this.restoreSessionEntries(resumed.entries);
    this.restoreSessionStats(resumed.stats);
    this.io.onChatModeChange?.(next);
  }

  public getTopology(): ExecutionTopology {
    return this.topology;
  }

  public setTopology(topology: ExecutionTopology): void {
    this.topology = topology;
  }

  public getWorkspace(): string {
    return process.cwd();
  }

  /** Efficiency counters for the status frame / efficiency panel (T3–T5). */
  public getEfficiencySnapshot(): {
    readLedger: { fullReads: number; partialReads: number; stubs: number; changedReads: number; tokensAvoided: number };
    lastCheckpoint: { text: string; removedCount: number; savedTokens: number; at: number } | null;
    usage: {
      promptTokens: number;
      completionTokens: number;
      totalTokens: number;
      cachedTokens: number;
      cacheWriteTokens: number;
      cacheHitRatio: number;
    } | null;
  } {
    const usage = this.lastUsage;
    return {
      readLedger: this.readLedger.stats(),
      lastCheckpoint: this.lastCheckpointInfo,
      usage: usage
        ? {
            promptTokens: usage.promptTokens ?? 0,
            completionTokens: usage.completionTokens ?? 0,
            totalTokens: usage.totalTokens ?? 0,
            cachedTokens: usage.cachedTokens ?? 0,
            cacheWriteTokens: usage.cacheWriteTokens ?? 0,
            cacheHitRatio:
              (usage.promptTokens ?? 0) > 0
                ? Math.round(((usage.cachedTokens ?? 0) / (usage.promptTokens ?? 1)) * 100)
                : 0,
          }
        : null,
    };
  }

  public switchWorkspace(newWorkspace: string, previousWorkspace = process.cwd()): void {
    const resolved = path.resolve(newWorkspace);
    const previous = path.resolve(previousWorkspace);
    if (this.isTurnActive) {
      this.io.write(
        `\r\n  ${yellow('⚠')} Stop the running turn before switching workspaces — the cache and session must stay pinned to one project.\r\n\r\n`,
      );
      return;
    }
    // Auto-save the old workspace (or global chat) under its own tag before changing cwd.
    if (this.messageHistory.length > 0 || this.turns.length > 0) {
      this.autoSaveSession(previous);
    }
    if (this.chatOnly) {
      this.chatOnly = false;
      saveChatOnly(false);
    }
    if (path.resolve(process.cwd()) !== resolved) {
      try {
        process.chdir(resolved);
      } catch (err) {
        this.io.write(
          `\r\n  ${red('✗')} Failed to switch directory to ${bold(resolved)}: ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
        );
        return;
      }
    }
    // Reset message history & stats for clean workspace boundary
    this.messageHistory = [];
    this.turns = [];
    this.readLedger.setRoot(resolved);
    this.repoMapSession.reset();
    this.stats = AgentRepl.defaultStats();
    this.backgroundDigest = null;
    this.lastUsage = undefined;

    // Switch to target workspace session if one exists
    const file = sessionFilePath(process.env, resolved);
    const resumed = loadSessionFile(file, resolved);
    if (resumed.entries.length > 0) {
      this.restoreSessionEntries(resumed.entries);
      this.restoreSessionStats(resumed.stats);
    }

    this.browserManager?.setWorkspaceRoot(resolved);
    this.io.write(
      `\r\n  📂 ${bold(cyan('Active workspace:'))} ${bold(resolved)}\r\n` +
        `  ${dim(`Restored ${resumed.entries.length} turn${resumed.entries.length === 1 ? '' : 's'} for this workspace.`)}\r\n\r\n`,
    );
    this.io.onWorkspaceChange?.(resolved);
  }

  /**
   * True while a turn is in flight. Once a cancel is requested the turn is
   * effectively over (the abort unwinds the in-flight request), so report idle
   * immediately — otherwise the UI's Stop button stays lit until the aborted
   * request finally settles.
   */
  public get isBusy(): boolean {
    if (!this.isProcessing && !this.workflowActive) return false;
    return !this.turnAbort?.signal.aborted;
  }

  /**
   * True until the turn has fully unwound, including a cancellation. Workspace
   * switches must wait for this stricter state so an aborted turn cannot
   * autosave its old history into the new workspace.
   */
  public get isTurnActive(): boolean {
    return this.isProcessing || this.workflowActive;
  }

  /**
   * Aborts the in-flight turn (Ctrl-C). Returns false when nothing is running.
   *
   * Without this, a provider that stalls — or a tool loop grinding through
   * iterations — could not be interrupted: `isProcessing` rejected all further
   * input, so the session was wedged until the request eventually returned.
   */
  public cancelTurn(): boolean {
    // Idempotent: a second Stop/any late cancel frame must not re-print
    // "Cancelling turn..." or re-settle prompts it already settled.
    if (!this.turnAbort || this.turnAbort.signal.aborted) return false;
    this.turnAbort.abort(new Error('cancelled by user'));
    return true;
  }

  public setActiveModel(model: string, provider?: string): void {
    this.activeModel = model;
    if (provider && provider !== this.engine.config.provider) {
      this.engine.reconfigure({ ...this.engine.config, provider: provider as any });
    }
    if (this.io.onModelChange) {
      this.io.onModelChange(model, provider);
    }
  }

  public getWorkflowConfig(): DualWorkflowConfig {
    return { ...this.workflowConfig };
  }

  public getWorkflowState(): DualWorkflowState {
    return { ...this.workflowState, config: { ...this.workflowState.config } };
  }

  private normalizeWorkflowConfig(input: Partial<DualWorkflowConfig>): DualWorkflowConfig {
    const duties =
      input.criticDuties === 'plan' || input.criticDuties === 'review' || input.criticDuties === 'both'
        ? input.criticDuties
        : this.workflowConfig.criticDuties;
    const rawCycles = Number(input.maxCycles ?? this.workflowConfig.maxCycles);
    const maxCycles = Number.isFinite(rawCycles)
      ? Math.max(1, Math.min(20, Math.round(rawCycles)))
      : 3;
    return {
      enabled: Boolean(input.enabled ?? this.workflowConfig.enabled),
      coderModel: String(input.coderModel ?? this.workflowConfig.coderModel ?? '').trim(),
      coderProvider: input.coderProvider ?? this.workflowConfig.coderProvider,
      criticModel: String(input.criticModel ?? this.workflowConfig.criticModel ?? '').trim(),
      criticProvider: input.criticProvider ?? this.workflowConfig.criticProvider,
      criticDuties: duties,
      maxCycles,
    };
  }

  /** Configures the workflow from the setup modal. Never interrupts an active role. */
  public setWorkflowConfig(input: Partial<DualWorkflowConfig>): void {
    const next = this.normalizeWorkflowConfig({ ...this.workflowConfig, ...input });
    if (this.workflowActive) {
      // A running workflow cannot be switched to single-model or have its
      // models changed mid-turn. Cycle limits are also locked until it pauses.
      return;
    }
    this.workflowConfig = next;
    if (!next.enabled) {
      this.pendingWorkflowTurn = null;
      this.clearPausedWorkflow();
      this.workflowState = {
        enabled: false,
        status: 'idle',
        phase: 'idle',
        cycle: 0,
        maxCycles: next.maxCycles,
        config: { ...next },
      };
      this.io.onWorkflowState?.(this.getWorkflowState());
      return;
    }
    if (this.workflowState.status === 'awaiting_decision' && this.pendingWorkflowTurn) {
      this.workflowState = {
        ...this.workflowState,
        enabled: true,
        maxCycles: next.maxCycles,
        config: { ...next },
      };
    } else {
      this.clearPausedWorkflow();
      this.workflowState = {
        enabled: true,
        status: 'idle',
        phase: 'idle',
        cycle: 0,
        maxCycles: next.maxCycles,
        config: { ...next },
      };
    }
    this.io.onWorkflowState?.(this.getWorkflowState());
  }

  private workflowSidecarPath(): string {
    return `${sessionFilePath(process.env, process.cwd())}.workflow.json`;
  }

  private clearPausedWorkflow(): void {
    try {
      fs.rmSync(this.workflowSidecarPath(), { force: true });
    } catch {
      // best-effort cleanup
    }
  }

  /**
   * Persists only the paused decision (never image bytes or API keys) so a
   * browser reload returns to the same Continue/Accept/Stop choice without
   * making a model call.
   */
  private persistPausedWorkflow(): void {
    const pending = this.pendingWorkflowTurn;
    if (!pending || this.workflowState.status !== 'awaiting_decision') return;
    try {
      const file = this.workflowSidecarPath();
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const payload = {
        version: 1,
        state: {
          ...this.workflowState,
          config: { ...this.workflowConfig },
        },
        pending: {
          prompt: pending.prompt,
          cycle: pending.cycle,
          plan: pending.plan,
          startModel: pending.startModel,
          startProvider: pending.startProvider,
          startMode: pending.startMode,
        },
      };
      fs.writeFileSync(file, JSON.stringify(payload), { encoding: 'utf8', mode: 0o600 });
    } catch {
      // Persistence is best-effort; the in-memory pause still works.
    }
  }

  private restorePausedWorkflow(): void {
    try {
      const file = this.workflowSidecarPath();
      if (!fs.existsSync(file)) return;
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as {
        version?: number;
        state?: DualWorkflowState;
        pending?: {
          prompt?: string;
          cycle?: number;
          plan?: string;
          startModel?: string;
          startProvider?: string;
          startMode?: 'plan' | 'act';
        };
      };
      if (
        raw.version !== 1 ||
        !raw.state ||
        raw.state.status !== 'awaiting_decision' ||
        !raw.pending ||
        typeof raw.pending.prompt !== 'string' ||
        !Number.isFinite(Number(raw.pending.cycle))
      ) {
        this.clearPausedWorkflow();
        return;
      }
      const cfg = this.normalizeWorkflowConfig({ ...raw.state.config, enabled: true });
      this.workflowConfig = cfg;
      this.workflowState = {
        ...raw.state,
        enabled: true,
        status: 'awaiting_decision',
        phase: 'paused',
        cycle: Number(raw.pending.cycle),
        maxCycles: cfg.maxCycles,
        config: { ...cfg },
      };
      this.pendingWorkflowTurn = {
        prompt: raw.pending.prompt,
        cycle: Number(raw.pending.cycle),
        plan: String(raw.pending.plan || ''),
        startModel: String(raw.pending.startModel || this.activeModel),
        startProvider: String(raw.pending.startProvider || this.engine.config.provider),
        startMode: raw.pending.startMode === 'plan' ? 'plan' : 'act',
        images: undefined,
      };
      this.workflowStartModel = {
        model: this.pendingWorkflowTurn.startModel,
        provider: this.pendingWorkflowTurn.startProvider,
        mode: this.pendingWorkflowTurn.startMode,
      };
    } catch {
      this.clearPausedWorkflow();
    }
  }

  private emitWorkflow(patch: Partial<DualWorkflowState>): void {
    this.workflowState = {
      ...this.workflowState,
      ...patch,
      enabled: this.workflowConfig.enabled,
      config: { ...this.workflowConfig },
    };
    if (this.workflowState.status === 'awaiting_decision') {
      this.persistPausedWorkflow();
    } else if (
      this.workflowState.status === 'completed' ||
      this.workflowState.status === 'stopped' ||
      this.workflowState.status === 'failed' ||
      this.workflowState.status === 'idle'
    ) {
      this.clearPausedWorkflow();
    }
    this.io.onWorkflowState?.(this.getWorkflowState());
  }

  /**
   * Whether the configured provider can make a real cloud call. Local runtimes
   * and unknown/custom providers are not blocked here; known cloud providers
   * without a credential would silently return the engine's offline mock.
   */
  private providerHasCredentials(provider?: string): boolean {
    const p = (provider || this.engine.config.provider || '').toLowerCase();
    if (['llamacpp', 'ollama', 'lmstudio', 'local'].includes(p)) return true;
    const cfg = this.engine.config as unknown as Record<string, unknown>;
    const has = (key: string, envName?: string) =>
      Boolean(cfg[key]) || Boolean(envName && process.env[envName]);
    switch (p) {
      case 'openrouter':
        return has('openRouterApiKey', 'OPENROUTER_API_KEY');
      case 'openai':
        return has('openaiApiKey', 'OPENAI_API_KEY');
      case 'anthropic':
        return has('anthropicApiKey', 'ANTHROPIC_API_KEY');
      case 'vercel':
        return (
          has('vercelApiKey', 'VERCEL_API_KEY') || Boolean(process.env.AI_GATEWAY_API_KEY)
        );
      case 'cloudflare':
        return has('cloudflareApiKey', 'CLOUDFLARE_API_KEY');
      case 'together':
        return has('togetherApiKey', 'TOGETHER_API_KEY');
      case 'opencode':
        return has('opencodeApiKey', 'OPENCODE_API_KEY');
      default:
        return true;
    }
  }

  /** Switches the model for an internal role without persisting it as the user's global default. */
  private switchModelForRole(model: string, provider?: string): void {
    if (!model) return;
    this.activeModel = model;
    if (provider && provider !== this.engine.config.provider) {
      this.engine.reconfigure({ ...this.engine.config, provider: provider as any });
    }
  }

  private restoreWorkflowModel(): void {
    const start = this.workflowStartModel;
    this.workflowStartModel = null;
    if (!start) return;
    this.switchModelForRole(start.model, start.provider);
    this.mode = start.mode;
  }

  private parseReviewVerdict(response: string): 'pass' | 'changes_required' | 'unclear' {
    const match = /REVIEW_VERDICT\s*:\s*(PASS|CHANGES[_ ]REQUIRED)/gi;
    let last: RegExpExecArray | null = null;
    for (let m = match.exec(response); m; m = match.exec(response)) last = m;
    if (!last) return 'unclear';
    return (last[1] ?? '').toUpperCase() === 'PASS' ? 'pass' : 'changes_required';
  }

  private reviewBody(response: string): string {
    return response
      .replace(/^\s*REVIEW_VERDICT\s*:\s*(PASS|CHANGES[_ ]REQUIRED)\s*$/gim, '')
      .trim()
      .slice(0, 4000);
  }

  private buildCriticPlanPrompt(request: string): string {
    return (
      `[Coder + Critic workflow — Critic planning]\n` +
      `You are the Critic acting as planner. This is READ-ONLY: do not modify files or run mutating commands.\n` +
      `The user's actual request is:\n"""\n${request}\n"""\n` +
      `Inspect the workspace as needed. Produce a concise, concrete plan: files/symbols involved, ordered changes, documentation/tests needed, and risks. ` +
      `The Coder will execute your plan next. Do not implement anything yourself.`
    );
  }

  private buildCoderPrompt(request: string, plan: string, cycle: number): string {
    const planBlock = plan
      ? `\nThe Critic's plan to follow:\n"""\n${plan.slice(0, 8000)}\n"""\n`
      : '';
    if (cycle === 1) {
      return (
        `[Coder + Critic workflow — Coder implementation, cycle 1]\n` +
        `You are the Coder. Implement the user's actual request now by using the workspace tools; write both code and documentation as needed, and verify with tests where possible. ` +
        `Do not stop at a plan or ask the Critic to implement it.\n` +
        `User request:\n"""\n${request}\n"""\n${planBlock}`
      );
    }
    return (
      `[Coder + Critic workflow — Coder revision, cycle ${cycle}]\n` +
      `Address every blocking issue in the Critic's most recent review above. Re-check the actual files, keep already-correct work intact, update tests/docs, and summarize what changed. ` +
      `User request:\n"""\n${request}\n"""\n`
    );
  }

  private buildCriticReviewPrompt(request: string, cycle: number, maxCycles: number): string {
    return (
      `[Coder + Critic workflow — Critic review, cycle ${cycle} of ${maxCycles}]\n` +
      `You are the Critic acting as reviewer. This is READ-ONLY: inspect actual files, diffs, and test evidence; do not edit files or run mutating commands.\n` +
      `Review the Coder's work against the user's actual request:\n"""\n${request}\n"""\n` +
      `Check correctness, completeness, regressions, security, and documentation. Report only actionable blocking issues (with file references where possible). ` +
      `Then end with exactly one line, either:\nREVIEW_VERDICT: PASS\nor\nREVIEW_VERDICT: CHANGES_REQUIRED`
    );
  }

  /** Runs one role turn through the existing agent loop and returns its final response. */
  private async runRoleTurn(
    role: 'coder' | 'critic',
    phase: 'planning' | 'implementing' | 'reviewing',
    prompt: string,
    images: ImageAttachment[] | undefined,
    mode: 'plan' | 'act',
    cycle: number,
  ): Promise<string | null> {
    if (this.workflowStopRequested) return null;
    this.workflowFailureMessage = null;
    const cfg = this.workflowConfig;
    const model = role === 'coder' ? cfg.coderModel || this.workflowStartModel?.model || this.activeModel : cfg.criticModel || this.workflowStartModel?.model || this.activeModel;
    const provider = role === 'coder' ? cfg.coderProvider || this.workflowStartModel?.provider : cfg.criticProvider || this.workflowStartModel?.provider;
    this.activeRole = role;
    if (!this.isModelLocal(model, provider) && !this.providerHasCredentials(provider)) {
      const roleLabel = role === 'coder' ? 'Coder' : 'Critic';
      this.workflowFailureMessage =
        `${roleLabel} model "${model}" uses ${providerDisplayName(provider)}, but no API key is configured for that provider. ` +
        `No request was sent. Add the key in Accounts & Keys (or workflow settings), or choose a local/configured model, then start the workflow again.`;
      return null;
    }
    this.switchModelForRole(model, provider);
    this.mode = mode;
    this.activeRole = role;
    const startedAt = Date.now();
    this.emitWorkflow({
      enabled: true,
      status: 'running',
      phase,
      role,
      model,
      cycle,
      maxCycles: cfg.maxCycles,
      startedAt: this.workflowState.startedAt ?? startedAt,
      roleStartedAt: startedAt,
      message:
        phase === 'planning'
          ? 'Planning the implementation'
          : phase === 'implementing'
            ? 'Writing code and documentation'
            : 'Reviewing the coder’s changes',
      verdict: undefined,
    });
    const before = this.turns.length;
    await this.executePrompt(prompt, images);
    if (this.turns.length <= before) return null;
    const turn = this.turns[this.turns.length - 1];
    if (turn?.mock) {
      this.workflowFailureMessage =
        `${role === 'coder' ? 'Coder' : 'Critic'} model "${model}" returned an offline mock response. ` +
        `Configure a real API key or choose a local/configured model; the workflow was stopped rather than continuing with mock output.`;
      return null;
    }
    return turn?.response ?? '';
  }

  private failWorkflowRole(roleName: string): void {
    const stopped = this.workflowStopRequested || this.lastTurnAborted;
    const failure = this.workflowFailureMessage;
    this.workflowFailureMessage = null;
    this.pendingWorkflowTurn = null;
    this.emitWorkflow({
      status: stopped ? 'stopped' : 'failed',
      phase: 'done',
      role: this.activeRole,
      model: this.activeModel,
      message: stopped ? 'Stopped by user.' : (failure || `${roleName} did not complete its turn.`),
    });
  }

  private async runDualCycles(startCycle: number): Promise<void> {
    const pending = this.pendingWorkflowTurn;
    if (!pending) return;
    const cfg = this.workflowConfig;
    let cycle = startCycle;
    while (cycle <= cfg.maxCycles) {
      if (this.workflowStopRequested) {
        this.failWorkflowRole('Coder');
        return;
      }
      pending.cycle = cycle;
      const coderResponse = await this.runRoleTurn(
        'coder',
        'implementing',
        this.buildCoderPrompt(pending.prompt, pending.plan, cycle),
        pending.images,
        'act',
        cycle,
      );
      if (coderResponse === null) {
        this.failWorkflowRole('Coder');
        return;
      }
      if (cfg.criticDuties === 'plan') {
        this.pendingWorkflowTurn = null;
        this.emitWorkflow({
          status: 'completed',
          phase: 'done',
          role: 'coder',
          model: this.activeModel,
          cycle,
          message: 'Coder finished (critic review is disabled for this session).',
          verdict: undefined,
          unresolved: undefined,
        });
        return;
      }
      const review = await this.runRoleTurn(
        'critic',
        'reviewing',
        this.buildCriticReviewPrompt(pending.prompt, cycle, cfg.maxCycles),
        pending.images,
        'plan',
        cycle,
      );
      if (review === null) {
        this.failWorkflowRole('Critic');
        return;
      }
      const verdict = this.parseReviewVerdict(review);
      if (verdict === 'pass') {
        this.pendingWorkflowTurn = null;
        this.emitWorkflow({
          status: 'completed',
          phase: 'done',
          role: 'critic',
          model: this.activeModel,
          cycle,
          verdict,
          message: 'Critic approved the result.',
          unresolved: undefined,
        });
        return;
      }
      if (verdict === 'unclear') {
        this.emitWorkflow({
          status: 'awaiting_decision',
          phase: 'paused',
          verdict,
          message: 'Critic did not return a clear verdict. Your call is needed.',
          unresolved: this.reviewBody(review),
        });
        return;
      }
      if (cycle >= cfg.maxCycles) {
        this.emitWorkflow({
          status: 'awaiting_decision',
          phase: 'paused',
          verdict,
          message: `Review limit reached after cycle ${cycle}. Continue, accept, or stop.`,
          unresolved: this.reviewBody(review),
        });
        return;
      }
      cycle += 1;
    }
  }

  private async executeDualWorkflow(prompt: string, images?: ImageAttachment[]): Promise<void> {
    if (this.workflowActive) return;
    const cfg = this.workflowConfig;
    this.workflowStartModel = {
      model: this.activeModel,
      provider: this.engine.config.provider,
      mode: this.mode,
    };
    this.pendingWorkflowTurn = {
      prompt,
      images,
      cycle: 1,
      plan: '',
      startModel: this.workflowStartModel.model,
      startProvider: this.workflowStartModel.provider,
      startMode: this.workflowStartModel.mode,
    };
    this.workflowStopRequested = false;
    this.workflowActive = true;
    this.workflowState = {
      enabled: true,
      status: 'running',
      phase: 'planning',
      cycle: 1,
      maxCycles: cfg.maxCycles,
      startedAt: Date.now(),
      config: { ...cfg },
    };
    try {
      if (cfg.criticDuties === 'plan' || cfg.criticDuties === 'both') {
        const plan = await this.runRoleTurn(
          'critic',
          'planning',
          this.buildCriticPlanPrompt(prompt),
          images,
          'plan',
          1,
        );
        if (plan === null) {
          this.failWorkflowRole('Critic');
          return;
        }
        this.pendingWorkflowTurn.plan = plan;
      }
      await this.runDualCycles(1);
    } finally {
      this.activeRole = undefined;
      this.restoreWorkflowModel();
      this.workflowActive = false;
      this.workflowStopRequested = false;
    }
  }

  /** Grants one additional coder→critic cycle when paused at the review limit. */
  public async continueDualWorkflow(): Promise<boolean> {
    const pending = this.pendingWorkflowTurn;
    if (!pending || this.workflowActive || this.workflowState.status !== 'awaiting_decision') {
      return false;
    }
    const nextCycle = pending.cycle + 1;
    this.workflowConfig = {
      ...this.workflowConfig,
      maxCycles: Math.max(this.workflowConfig.maxCycles, nextCycle),
    };
    this.workflowStopRequested = false;
    this.workflowActive = true;
    this.workflowStartModel = {
      model: pending.startModel,
      provider: pending.startProvider,
      mode: pending.startMode,
    };
    this.emitWorkflow({
      status: 'running',
      phase: 'implementing',
      cycle: nextCycle,
      maxCycles: this.workflowConfig.maxCycles,
      message: 'Continuing for one more cycle.',
      verdict: undefined,
    });
    try {
      await this.runDualCycles(nextCycle);
      return true;
    } finally {
      this.activeRole = undefined;
      this.restoreWorkflowModel();
      this.workflowActive = false;
      this.workflowStopRequested = false;
    }
  }

  /** Finishes without another model call, preserving the critic's outstanding objections. */
  public acceptDualWorkflow(): boolean {
    if (this.workflowActive || !this.pendingWorkflowTurn) return false;
    const unresolved = this.workflowState.unresolved;
    this.pendingWorkflowTurn = null;
    this.emitWorkflow({
      status: 'completed',
      phase: 'done',
      message: 'Accepted by you with unresolved critic objections.',
      unresolved,
    });
    return true;
  }

  /** Stops a running workflow or dismisses a paused decision. */
  public stopDualWorkflow(): boolean {
    this.workflowStopRequested = true;
    if (this.workflowActive) {
      this.cancelTurn();
      return true;
    }
    if (!this.pendingWorkflowTurn && this.workflowState.status !== 'awaiting_decision') {
      return false;
    }
    this.pendingWorkflowTurn = null;
    this.emitWorkflow({
      status: 'stopped',
      phase: 'done',
      message: 'Stopped by user.',
      verdict: undefined,
    });
    this.workflowStopRequested = false;
    return true;
  }

  public getStats(): ReplSessionStats {
    return { ...this.stats, filesModified: new Set(this.stats.filesModified) };
  }

  public getLastUsage(): Usage | undefined {
    return this.lastUsage;
  }

  public getTurns(): SessionTurn[] {
    return [...this.turns];
  }

  public startLogoAnimation(_intervalMs = 120): void {
    // No-op: ASCII logo removed from terminal
  }

  public stopLogoAnimation(): void {
    if (this.shimmerInterval) {
      clearInterval(this.shimmerInterval);
      this.shimmerInterval = null;
    }
  }

  public printBanner(): void {
    this.stopLogoAnimation();
    if (this.chatOnly) {
      const banner = [
        '',
        `  ${c('☁️ MUGIL IDE', ANSI.bold, ANSI.brightGreen)} ${dim('— General Chat (no project attached)')}`,
        `  ${dim('Model:')} ${bold(cyan(this.getActiveModel()))}  ${dim('Commands:')} ${cyan('/chat off')} ${dim('·')} ${cyan('/models')} ${dim('·')} ${cyan('/reset')} ${dim('·')} ${cyan('/clear')}`,
        '',
      ].join('\r\n');
      this.io.write(banner + '\r\n');
      this.printPrompt();
      return;
    }
    const modeLabel =
      this.mode === 'plan' ? yellow('plan (read-only)') : green('act (asks before writes)');
    const banner = [
      '',
      `  ${c('☁️ MUGIL IDE', ANSI.bold, ANSI.brightGreen)} ${dim('— Token-Efficient Autonomous AI IDE')}`,
      `  ${dim('Model:')} ${bold(cyan(this.getActiveModel()))}  ${dim('Workspace:')} ${yellow(process.cwd())}`,
      `  ${dim('Mode:')} ${modeLabel}`,
      `  ${dim('Credited Modules:')} ${dim('Caveman (JuliusBrussee) · RTK (rtk-ai) · Ponytail (DietrichGebert) · De-AI (conorbronsdon) · Watermarks (guillaumemeyer) · CodeGraph (colbymchenry) · OpenCode (sst)')}`,
      `  ${dim('Tools:')} ${green('read, write, edit, patch, run_command, search, codegraph, todo, skill, web, lsp, question, task')}`,
      `  ${dim('Commands:')} ${cyan('/help')} ${dim('·')} ${cyan('/models')} ${dim('·')} ${cyan('/plan')} ${dim('·')} ${cyan('/act')} ${dim('·')} ${cyan('/undo')} ${dim('·')} ${cyan('/graph')} ${dim('·')} ${cyan('/stats')} ${dim('·')} ${cyan('/clear')}`,
      '',
    ].join('\r\n');
    this.io.write(banner + '\r\n');
    this.printPrompt();
  }

  public printPrompt(): void {
    const turnCount = this.turns.length + 1;
    const promptStr = `${ANSI.bold}${ANSI.brightMagenta}[Turn ${turnCount}] mugil-ide${ANSI.reset}${dim('> ')}`;
    this.io.write(promptStr);
  }

  /**
   * Ask before a secret-bearing prompt is sent through a remote provider.
   * Continuing keeps the real values in the local vault and sends only the
   * masked [MUGIL_SECRET_...] placeholders; cancelling returns cleanly to the
   * prompt instead of failing the turn.
   */
  private async confirmSecretContinuation(
    count: number,
    tokens: string[],
  ): Promise<'continue' | 'continue-once' | 'always' | 'cancel'> {
    if (count <= 0 || !this.engine.handoff.requiresLocalProviderForSecrets(this.getActiveModel())) {
      return 'continue';
    }

    const once = 'Continue this turn with masked secrets';
    const always = 'Always allow masked secrets this session';
    const cancel = 'Cancel and switch model';
    if (!this.options.onQuestion) {
      this.io.write(
        `\r\n  ${yellow('🔒')} ${count} secret${count === 1 ? '' : 's'} detected. ` +
          `${dim(
            'The active provider is remote and the secret policy is "local-only". ' +
              'Switch to a local model, or set MUGIL_IDE_SECRET_POLICY=redact to send masked placeholders.',
          )}\r\n`,
      );
      return 'cancel';
    }

    let answer = '';
    try {
      answer = await this.options.onQuestion({
        header: 'Secret detected',
        question:
          `${count} secret${count === 1 ? '' : 's'} detected (${tokens.join(', ')}). ` +
          'The real values stay in the local vault. Sending to a remote model will use ' +
          'the masked [MUGIL_SECRET_...] placeholders instead. Continue this turn?',
        options: [once, always, cancel],
      });
    } catch {
      return 'cancel';
    }

    if (answer === always) {
      this.engine.handoff.setSecretPolicy('redact');
      this.engine.config.secretPolicy = 'redact';
      this.io.write(
        `\r\n  ${green('✓')} ${dim('Masked-secret continuation enabled for this session.')}\r\n`,
      );
      return 'always';
    }
    if (answer === once) return 'continue-once';
    this.io.write(
      `\r\n  ${yellow('🔒')} ${dim('Secret not sent. Choose a local model, or enable masked-secret continuation, then resend.')}\r\n`,
    );
    return 'cancel';
  }

  /**
   * Mid-turn secret pause: a secret surfaced after the turn started (tool
   * output, history), so the request to the remote provider was stopped before
   * anything was sent. Offers the same three-way choice as the pre-turn gate
   * and, on consent, resumes the turn automatically — the turn is re-run
   * exactly as if the user had resent the prompt, with masked
   * [MUGIL_SECRET_...] placeholders allowed for this turn (or the session).
   */
  private async offerSecretPause(
    prompt: string,
    images: ImageAttachment[] | undefined,
    allowRetry: boolean,
  ): Promise<'resumed' | 'stopped'> {
    this.io.write(
      `\r\n  ${yellow('🔒')} ${dim('Secret protection paused this turn before anything was sent to a remote provider.')}\r\n`,
    );
    if (!allowRetry) {
      // A consented retry already hit the secret boundary again — asking again
      // would only loop. Point the user at the ways out instead.
      this.io.write(
        `  ${red('✗')} ${dim('The masked retry still hit a secret boundary. Switch to a local model (llama.cpp, Ollama, LM Studio) for this task.')}\r\n\r\n`,
      );
      return 'stopped';
    }

    const once = 'Continue this turn with masked secrets';
    const always = 'Always allow masked secrets this session';
    const cancel = 'Cancel and switch model';
    if (!this.options.onQuestion) {
      this.io.write(
        `  ${dim('Resend the request and choose "Continue this turn with masked secrets", or switch to a local model.')}\r\n\r\n`,
      );
      return 'stopped';
    }

    let answer = '';
    try {
      answer = await this.options.onQuestion({
        header: 'Secret protection paused',
        question:
          'A secret surfaced mid-turn (tool output or history), so nothing was sent to the remote model. ' +
          'Continuing sends only the masked [MUGIL_SECRET_...] placeholders — the real values stay in the local vault. ' +
          'How should this turn proceed?',
        options: [once, always, cancel],
      });
    } catch {
      answer = cancel;
    }

    if (answer !== once && answer !== always) {
      this.io.write(
        `  ${dim('Turn cancelled without sending. Switch to a local model, then resend.')}\r\n\r\n`,
      );
      return 'stopped';
    }

    if (answer === always) {
      this.engine.handoff.setSecretPolicy('redact');
      this.engine.config.secretPolicy = 'redact';
      this.io.write(
        `  ${green('✓')} ${dim('Masked-secret continuation enabled for this session.')}\r\n`,
      );
    } else {
      this.io.write(`  ${dim('Resuming the turn with masked secrets...')}\r\n\r\n`);
    }

    const previousPolicy = this.engine.handoff.getSecretPolicy();
    if (answer === once) {
      this.engine.handoff.setSecretPolicy('redact');
    }
    try {
      // allowSecretRetry=false: if the masked retry hits the boundary again,
      // offerSecretPause reports it instead of re-asking in a loop.
      await this.executePrompt(prompt, images, false);
    } finally {
      if (answer === once) {
        this.engine.handoff.setSecretPolicy(previousPolicy);
      }
    }
    return 'resumed';
  }

  public async handleInput(rawLine: string, images?: ImageAttachment[]): Promise<void> {
    this.stopLogoAnimation();
    const line = rawLine.trim();
    if (!line) {
      this.printPrompt();
      return;
    }

    if (this.isProcessing || this.workflowActive) {
      this.io.write(`\r\n${yellow('⚠ Still processing previous prompt... please wait.')}\r\n`);
      return;
    }

    // Slash command handling
    if (line.startsWith('/')) {
      await this.handleSlashCommand(line);
      this.printPrompt();
      return;
    }

    if (line.toLowerCase() === 'exit' || line.toLowerCase() === 'quit') {
      this.io.write(`\r\n${dim('Goodbye!')}\r\n`);
      if (this.io.onExit) this.io.onExit();
      return;
    }

    // Gate 1: redact credentials before the prompt becomes history. Only the
    // token is stored, displayed back in the session files and sent remotely.
    const tokenized = globalSecretVault.tokenize(line);
    if (tokenized.count > 0) {
      this.io.write(
        `\r\n  ${yellow('🔒')} ${tokenized.count} secret${tokenized.count === 1 ? '' : 's'} masked ${dim(`(${tokenized.tokens.join(', ')}) — real values stay in memory and are only used by local tools.`)}\r\n`,
      );
    }

    const secretDecision =
      tokenized.count > 0
        ? await this.confirmSecretContinuation(tokenized.count, tokenized.tokens)
        : 'continue';
    if (secretDecision === 'cancel') {
      this.printPrompt();
      return;
    }

    const previousPolicy = this.engine.handoff.getSecretPolicy();
    if (secretDecision === 'continue-once') {
      this.engine.handoff.setSecretPolicy('redact');
    }
    try {
      if (this.workflowConfig.enabled) {
        await this.executeDualWorkflow(tokenized.text, images);
      } else {
        await this.executePrompt(tokenized.text, images);
      }
    } finally {
      if (secretDecision === 'continue-once') {
        this.engine.handoff.setSecretPolicy(previousPolicy);
      }
    }
    this.printPrompt();
  }

  private lastListedModels: Array<ModelSpec & { provider?: string; isLocal?: boolean }> = [];

  private async handleSlashCommand(cmdLine: string): Promise<void> {
    const [command, ...args] = cmdLine.slice(1).split(/\s+/);
    const argStr = args.join(' ').trim();
    if (!command) {
      this.printHelp();
      return;
    }

    switch (command.toLowerCase()) {
      case 'help':
      case 'h':
      case '?':
        this.printHelp();
        break;

      case 'model':
      case 'm':
        if (!argStr) {
          this.io.write(
            `\r\n  ${dim('Current model:')} ${bold(cyan(this.getActiveModel()))} ${dim(`(${this.engine.config.provider})`)}\r\n  ${dim('Use')} ${cyan('/model <id or number>')} ${dim('or')} ${cyan('/models')} ${dim('to list.')}\r\n\r\n`,
          );
        } else {
          let selected = argStr;
          let provider: string | undefined;
          const num = parseInt(argStr, 10);
          if (!isNaN(num) && num >= 1 && num <= this.lastListedModels.length) {
            const found = this.lastListedModels[num - 1]!;
            selected = found.id;
            provider = found.provider;
          } else {
            const found = this.lastListedModels.find(
              (m) => m.id.toLowerCase() === selected.toLowerCase(),
            );
            if (found) {
              selected = found.id;
              provider = found.provider;
            }
          }
          if (!provider) {
            if (selected.includes('/') && !selected.startsWith('http')) {
              provider = 'openrouter';
            }
          }
          this.setActiveModel(selected, provider);
          this.io.write(
            `\r\n  ${green('✓')} Active model changed to: ${bold(cyan(selected))}${provider ? dim(` (${provider})`) : ''}\r\n\r\n`,
          );
        }
        break;

      case 'models':
        await this.listModels();
        break;

      case 'plan':
        this.setMode('plan');
        saveMode('plan');
        this.io.write(
          `\r\n  ${yellow('🔒 Plan mode')} ${dim('— read-only: writes, edits and commands are denied.')}\r\n\r\n`,
        );
        break;

      case 'act':
        this.setMode('act');
        saveMode('act');
        this.io.write(
          `\r\n  ${green('⚡ Act mode')} ${dim('— writes, edits and commands ask for your approval.')}\r\n\r\n`,
        );
        break;

      case 'chat': {
        const sub = argStr.trim().toLowerCase();
        const next = sub === 'on' ? true : sub === 'off' ? false : !this.chatOnly;
        this.setChatOnly(next);
        this.io.write(
          next
            ? `\r\n  ${cyan('💬 No-project chat mode: ON')} ${dim('— general chat without workspace files or tools.')}\r\n\r\n`
            : `\r\n  ${green('📂 Project mode: ON')} ${dim(`— workspace: ${process.cwd()}`)}\r\n\r\n`,
        );
        break;
      }
      case 'turbo': {
        const isCurrent =
          process.env.MUGIL_IDE_TURBO_MODE === '1' || process.env.MUGIL_IDE_TURBO_MODE === 'true';
        const next = argStr === 'on' ? true : argStr === 'off' ? false : !isCurrent;
        process.env.MUGIL_IDE_TURBO_MODE = next ? '1' : '0';
        if (next) {
          this.io.write(
            `\r\n  ${yellow('⚡ Turbo Mode: ENABLED')} ${dim('— autonomous execution without user prompts. Tool confirmations bypassed.')}\r\n\r\n`,
          );
        } else {
          this.io.write(
            `\r\n  ${green('✓ Turbo Mode: DISABLED')} ${dim('— ask-gated tool actions require user confirmation.')}\r\n\r\n`,
          );
        }
        break;
      }

      case 'topology': {
        const top = argStr.trim().toLowerCase();
        const valid: Record<string, ExecutionTopology> = {
          auto: 'auto',
          hybrid: 'hybrid-orchestrated',
          'hybrid-orchestrated': 'hybrid-orchestrated',
          local: 'local-only',
          'local-only': 'local-only',
          cloud: 'cloud-only',
          'cloud-only': 'cloud-only',
        };
        if (!top) {
          this.io.write(
            `\r\n  ${dim('Current Execution Topology:')} ${bold(cyan(this.topology))}\r\n  ${dim('Available options:')} ${cyan('auto')}, ${cyan('hybrid')}, ${cyan('local')}, ${cyan('cloud')}\r\n  ${dim('Usage:')} ${cyan('/topology <auto | hybrid | local | cloud>')}\r\n\r\n`,
          );
        } else if (valid[top]) {
          this.setTopology(valid[top]);
          process.env.MUGIL_IDE_TOPOLOGY = valid[top];
          this.io.write(
            `\r\n  ${green('✓')} Execution Topology changed to: ${bold(cyan(valid[top]))}\r\n\r\n`,
          );
        } else {
          this.io.write(
            `\r\n  ${red('✗')} Invalid topology "${top}". Choose one of: ${cyan('auto')}, ${cyan('hybrid')}, ${cyan('local')}, ${cyan('cloud')}\r\n\r\n`,
          );
        }
        break;
      }

      case 'clear':
      case 'cls':
        this.io.write(ANSI.clearScreen);
        this.printBanner();
        break;

      case 'stats':
        this.printStats();
        break;

      case 'history':
        this.printHistory();
        break;

      case 'undo':
        try {
          const snapshot = undoLast(process.cwd());
          if (snapshot) {
            this.io.write(`\r\n  ${green('✓')} Reverted edit to: ${bold(snapshot.path)}\r\n\r\n`);
            this.stats.filesModified.delete(snapshot.path);
            // Keep the auto-saved session in sync with the updated stats.
            this.autoSaveSession();
          } else {
            this.io.write(`\r\n  ${yellow('ℹ')} Nothing to undo.\r\n\r\n`);
          }
        } catch (err) {
          this.io.write(
            `\r\n  ${red('✗')} Undo failed: ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
          );
        }
        break;

      case 'graph':
        await this.queryGraph(argStr);
        break;

      case 'skills':
        this.listSkills();
        break;

      case 'gallery':
        this.listGallerySkills(argStr);
        break;

      case 'skill-install':
        await this.installSkillFromCli(argStr);
        break;

      case 'skill-uninstall':
        this.uninstallSkillFromCli(argStr);
        break;

      case 'credits':
        this.showCredits(argStr);
        break;

      case 'skill':
        this.showSkill(argStr);
        break;

      case 'skill-create':
        this.createSkillFromCli(argStr);
        break;

      case 'session':
        if (!argStr) {
          this.io.write(
            `\r\n  ${yellow('Usage:')} ${cyan('/session <name>')} ${dim('— save the conversation under a name')}\r\n\r\n`,
          );
          break;
        }
        try {
          const file = await this.saveCurrentSession(namedSessionPath(argStr));
          this.io.write(
            `\r\n  ${green('✓')} Session saved as ${bold(argStr)} → ${dim(file)}\r\n\r\n`,
          );
        } catch (err) {
          this.io.write(
            `\r\n  ${red('✗')} Save failed: ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
          );
        }
        break;

      case 'sessions':
        this.listSavedSessions();
        break;

      case 'resume':
        if (!argStr) {
          this.io.write(
            `\r\n  ${yellow('Usage:')} ${cyan('/resume <name>')} ${dim('— load a named session')}\r\n\r\n`,
          );
          break;
        }
        {
          const resumed = loadSessionFile(namedSessionPath(argStr));
          if (resumed.entries.length === 0) {
            this.io.write(
              `\r\n  ${yellow('ℹ')} No saved session named ${bold(argStr)}. Try ${cyan('/sessions')}.\r\n\r\n`,
            );
            break;
          }
          this.restoreSessionEntries(resumed.entries);
          this.restoreSessionStats(resumed.stats);
          this.io.write(
            `\r\n  ${green('✓')} Resumed session ${bold(argStr)} (${resumed.entries.length} turns).\r\n\r\n`,
          );
        }
        break;

      case 'clear-session':
        clearSession();
        this.clearPausedWorkflow();
        this.io.write(
          `\r\n  ${green('✓')} Cleared the auto-saved session — the next launch starts fresh.\r\n\r\n`,
        );
        break;

      case 'compact':
        await this.compactConversation();
        break;

      case 'workspace':
      case 'cd':
        if (!argStr) {
          this.io.write(
            `\r\n  ${dim('Active workspace:')} ${bold(cyan(process.cwd()))}\r\n` +
              `  ${dim('Usage:')} ${cyan('/workspace <directory path>')}\r\n\r\n`,
          );
        } else {
          try {
            const target = path.resolve(argStr);
            if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
              this.io.write(`\r\n  ${red('✗')} Directory does not exist: ${bold(target)}\r\n\r\n`);
            } else {
              this.switchWorkspace(target);
            }
          } catch (err) {
            this.io.write(
              `\r\n  ${red('✗')} Failed to switch workspace: ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
            );
          }
        }
        break;

      case 'reindex':
        this.repoMapSession.reset();
        this.io.write(
          `\r\n  ${green('✓')} Repo map will be rebuilt and repinned on the next turn.\r\n\r\n`,
        );
        break;

      case 'reset':
        this.messageHistory = [];
        this.turns = [];
        this.readLedger.invalidateAll();
        this.repoMapSession.reset();
        this.stats = AgentRepl.defaultStats();
        // Also clear the auto-saved session file so a later launch doesn't
        // resurrect the reset conversation (or its stats).
        clearSession(this.chatOnly ? generalChatSessionFilePath() : sessionFilePath());
        if (!this.chatOnly) this.clearPausedWorkflow();
        this.io.write(
          `\r\n  ${green('✓')} Conversation context reset — the next launch starts fresh.\r\n\r\n`,
        );
        break;

      case 'exit':
      case 'quit':
      case 'q':
        this.io.write(`\r\n${dim('Goodbye!')}\r\n`);
        if (this.io.onExit) this.io.onExit();
        break;

      default:
        this.io.write(
          `\r\n  ${red('✗')} Unknown command: ${bold('/' + command)}. Type ${cyan('/help')} for command list.\r\n\r\n`,
        );
        break;
    }
  }

  private printHelp(): void {
    const lines = [
      '',
      `  ${bold('Mugil IDE Slash Commands:')}`,
      `  ${cyan('/models')}               ${dim('List available local (Ollama/LM Studio) and cloud models')}`,
      `  ${cyan('/model <name|number>')}   ${dim('Switch active model (e.g. /model 1 or /model llama3.2)')}`,
      `  ${cyan('/plan')}                 ${dim('Plan mode — read-only: writes/edits/commands denied')}`,
      `  ${cyan('/act')}                  ${dim('Act mode — asks before writes/edits/commands')}`,
      `  ${cyan('/turbo [on|off]')}       ${dim('Turbo mode — autonomous execution without user prompts')}`,
      `  ${cyan('/topology [mode]')}       ${dim('Switch execution topology: auto, hybrid, local, or cloud')}`,
      `  ${cyan('/compact')}              ${dim('Summarize the conversation so far and continue from the summary')}`,
      `  ${cyan('/session <name>')}       ${dim('Save the conversation under a name')}`,
      `  ${cyan('/sessions')}             ${dim('List saved named sessions')}`,
      `  ${cyan('/resume <name>')}        ${dim('Load a named session')}`,
      `  ${cyan('/clear-session')}        ${dim('Clear the auto-saved session')}`,
      `  ${cyan('/stats')}                ${dim('Display token savings and session metrics')}`,
      `  ${cyan('/graph <query>')}        ${dim('Search project code graph for relevant functions/symbols')}`,
      `  ${cyan('/skills')}               ${dim('List agent skills (workspace, global and built-in)')}`,
      `  ${cyan('/skill <name> [on|off]')} ${dim("Show a skill's instructions, or enable/disable it")}`,
      `  ${cyan('/gallery [category]')}    ${dim('Browse curated open-source skills gallery')}`,
      `  ${cyan('/skill-install <id|url>')} ${dim('Install a skill from gallery or Git/GitHub URL')}`,
      `  ${cyan('/skill-uninstall <name>')} ${dim('Remove an installed skill')}`,
      `  ${cyan('/credits')}              ${dim('View open-source credits, authors and upstream licenses')}`,
      `  ${cyan('/skill-create <name>')}   ${dim('Scaffold a new workspace skill under .mugil/skills')}`,
      `  ${cyan('/undo')}                 ${dim('Undo last file change made by tool execution')}`,
      `  ${cyan('/workspace [dir]')}       ${dim('Show or change active workspace directory')}`,
      `  ${cyan('/history')}              ${dim('View prompt history in current session')}`,
      `  ${cyan('/reset')}                ${dim('Clear conversation context history')}`,
      `  ${cyan('/reindex')}              ${dim('Rebuild and repin the cached repo map for this workspace')}`,
      `  ${cyan('/clear')}                ${dim('Clear terminal screen')}`,
      `  ${cyan('/exit')}                 ${dim('Exit Mugil IDE')}`,
      '',
    ];
    this.io.write(lines.join('\r\n'));
  }

  private async listModels(): Promise<void> {
    this.io.write(
      `\r\n  ${dim('Scanning for models (local Ollama, LM Studio, and configured providers)...')}\r\n`,
    );
    try {
      const allFound: Array<ModelSpec & { provider?: string; isLocal?: boolean }> = [];
      // 1. Local Ollama
      try {
        const ollama = await fetchProviderModels({
          provider: 'ollama',
          baseUrl:
            process.env.OLLAMA_BASE_URL ||
            this.engine.config.ollamaBaseUrl ||
            'http://localhost:11434/v1',
          timeoutMs: 1500,
        });
        if (ollama && ollama.length > 0) {
          ollama.forEach((m) => allFound.push({ ...m, provider: 'ollama', isLocal: true }));
        }
      } catch {
        // ignore — Ollama not reachable, continue to other providers
      }

      // 2. Local LM Studio
      try {
        const lm = await fetchProviderModels({
          provider: 'lmstudio',
          baseUrl:
            process.env.LMSTUDIO_BASE_URL ||
            this.engine.config.lmstudioBaseUrl ||
            'http://localhost:1234/v1',
          timeoutMs: 1500,
        });
        if (lm && lm.length > 0) {
          lm.forEach((m) => allFound.push({ ...m, provider: 'lmstudio', isLocal: true }));
        }
      } catch {
        // ignore — LM Studio not reachable, continue to other providers
      }

      // 2.5 Built-in Local AI (llama.cpp) - only if running
      try {
        const { llamacpp } = await import('@mugil-ide/core');
        if (llamacpp.LlamaServerManager.instance().isRunning()) {
          const lc = await fetchProviderModels({
            provider: 'llamacpp',
            baseUrl:
              llamacpp.LlamaServerManager.instance().status().baseUrl ||
              this.engine.config.llamacppBaseUrl ||
              'http://127.0.0.1:8080/v1',
            timeoutMs: 1500,
          });
          if (lc && lc.length > 0) {
            lc.forEach((m) => allFound.push({ ...m, provider: 'llamacpp', isLocal: true }));
          }
        }
      } catch {
        // ignore
      }

      // 3. Probe every cloud provider with a configured key (parity with the
      // web UI /api/models endpoint) so no provider's models are hidden.
      const env = readUserEnv();
      const keyFor = (names: string[]): string | undefined => {
        for (const n of names) {
          const k = process.env[n] || env[n];
          if (k) return k;
        }
        return undefined;
      };
      const cloudTargets: Array<{
        provider:
          'openrouter' | 'openai' | 'anthropic' | 'vercel' | 'cloudflare' | 'together' | 'opencode';
        label: string;
        apiKey?: string;
        baseUrl?: string;
      }> = [
        {
          provider: 'openrouter',
          label: 'OpenRouter',
          apiKey: keyFor(['OPENROUTER_API_KEY']),
          baseUrl: this.engine.config.openRouterBaseUrl,
        },
        {
          provider: 'openai',
          label: 'OpenAI',
          apiKey: keyFor(['OPENAI_API_KEY']),
          baseUrl: this.engine.config.openaiBaseUrl,
        },
        {
          provider: 'anthropic',
          label: 'Anthropic',
          apiKey: keyFor(['ANTHROPIC_API_KEY']),
          baseUrl: this.engine.config.anthropicBaseUrl,
        },
        {
          provider: 'vercel',
          label: 'Vercel AI',
          apiKey: keyFor(['VERCEL_API_KEY', 'AI_GATEWAY_API_KEY']),
          baseUrl: this.engine.config.vercelBaseUrl,
        },
        {
          provider: 'cloudflare',
          label: 'Cloudflare',
          apiKey: keyFor(['CLOUDFLARE_API_KEY']),
          baseUrl: this.engine.config.cloudflareBaseUrl,
        },
        {
          provider: 'together',
          label: 'Together AI',
          apiKey: keyFor(['TOGETHER_API_KEY']),
          baseUrl: this.engine.config.togetherBaseUrl,
        },
        {
          provider: 'opencode',
          label: 'OpenCode',
          apiKey: keyFor(['OPENCODE_API_KEY']),
          baseUrl: this.engine.config.opencodeBaseUrl,
        },
      ];
      for (const target of cloudTargets) {
        if (!target.apiKey && target.provider !== 'openrouter') continue;
        try {
          const found = await fetchProviderModels({
            provider: target.provider,
            apiKey: target.apiKey,
            baseUrl: target.baseUrl,
            timeoutMs: 3000,
          });
          if (found && found.length > 0) {
            found.forEach((m) =>
              allFound.push({
                ...m,
                provider: target.provider,
                providerLabel: m.providerLabel || target.label,
                isLocal: false,
              }),
            );
          }
        } catch {
          // ignore — provider probe failed (missing key / network), continue
        }
      }

      this.lastListedModels = allFound;

      if (this.lastListedModels.length === 0) {
        this.io.write(`\r\n  ${yellow('⚠ No active local or cloud models found.')}\r\n`);
        this.io.write(
          `  ${dim('Add a key in the web UI')} ${cyan('Accounts & Keys')} ${dim('modal (or set it in')} ${cyan('~/.config/mugil-ide/.env')}${dim('), or start a local Ollama / LM Studio instance.')}\r\n\r\n`,
        );
        return;
      }

      this.io.write(
        `\r\n  ${bold('Available Models (' + this.lastListedModels.length + ' found):')}\r\n`,
      );
      for (let i = 0; i < Math.min(this.lastListedModels.length, 30); i++) {
        const m = this.lastListedModels[i]!;
        const num = `[${i + 1}]`.padEnd(4);
        const isCurrent = m.id === this.getActiveModel();
        const indicator = isCurrent ? green('●') : dim('○');
        const tools = m.supportsTools ? cyan('[tools]') : '';
        const think = m.supportsThinking ? magenta('[think]') : '';
        const provLabel = m.providerLabel || m.provider || '';
        const prov = provLabel ? dim(`[${provLabel}]`) : '';
        this.io.write(
          `  ${cyan(num)} ${indicator} ${bold(m.id.padEnd(35))} ${prov.padEnd(18)} ${dim(m.tier.padEnd(8))} ${tools} ${think}\r\n`,
        );
      }
      this.io.write(
        `\r\n  ${dim('Type')} ${cyan('/model <number>')} ${dim('(e.g. /model 1) or')} ${cyan('/model <id>')} ${dim('to select.')}\r\n\r\n`,
      );
    } catch (err) {
      this.io.write(
        `  ${yellow('⚠ Could not probe models dynamically:')} ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
      );
    }
  }

  private printStats(): void {
    const s = this.stats;
    const savingsPct = inputSavingsPercent(s.tokensSaved, s.compressibleTokens);
    const optPct = optimisticSavingsPercent(s.optimisticTokensSaved, s.compressibleTokens);
    const cm = this.engine.cache?.getMetrics?.();
    const bd = s.savingsBreakdown;

    const lines = [
      '',
      `  ${bold('Session Token Efficiency Stats:')}`,
      `  ${dim('Requests / Turns:')}   ${bold(s.requests)}`,
      `  ${dim('Prompt Tokens:')}      ${cyan(s.promptTokens)}`,
      `  ${dim('Completion Tokens:')}  ${magenta(s.completionTokens)}`,
      `  ${dim('Total Tokens Used:')}  ${bold(s.totalTokens)}`,
      `  ${dim('Estimated Cost:')}     ${green(`$${s.estimatedCost.toFixed(4)}`)}`,
      ...(this.lastUsage
        ? [
            `  ${dim('Last Turn Ledger:')}   ${cyan(`${this.lastUsage.promptTokens} in`)} / ${magenta(`${this.lastUsage.completionTokens} out`)}` +
              (this.lastUsage.reasoningTokens
                ? ` / ${cyan(`${this.lastUsage.reasoningTokens} reasoning`)}`
                : '') +
              (this.lastUsage.cachedTokens
                ? ` / ${green(`${this.lastUsage.cachedTokens} cached`)}`
                : '') +
              (this.lastUsage.cacheWriteTokens
                ? ` / ${cyan(`${this.lastUsage.cacheWriteTokens} cache-write`)}`
                : ''),
            `  ${dim('Billing:')}           ${yellow(
              this.lastUsage.allowance
                ? this.lastUsage.allowance.total
                  ? `${this.lastUsage.billingSource ?? 'provider'} allowance ${this.lastUsage.allowance.used}/${this.lastUsage.allowance.total}`
                  : `${this.lastUsage.billingSource ?? 'provider'} allowance $${this.lastUsage.allowance.used.toFixed(6)}`
                : this.lastUsage.cost !== undefined
                  ? `${this.lastUsage.billingSource ?? 'provider'} $${this.lastUsage.cost.toFixed(4)}`
                  : (this.lastUsage.billingSource ?? 'unknown'),
            )}`,
          ]
        : []),
      `  ${dim('Tokens Saved (Real):')} ${green(s.tokensSaved)} of ${cyan(s.tokensSaved + s.compressibleTokens)} ${green(`(${savingsPct}% reduction)`)}`,
      `  ${dim('Optimistic Savings:')}  ${bold(green(`~${s.optimisticTokensSaved.toLocaleString()} tok (~${optPct}% overall efficiency)`))}`,
      `    ${dim('├─')} 🦴 ${bold('Caveman')} ${dim('(Prompt & History):')}   ${cyan(`${bd.caveman.toLocaleString()} tok`)}`,
      `    ${dim('├─')} ⚡ ${bold('YAGNI')} ${dim('(AST Skeletons & Code):')}  ${cyan(`${bd.yagni.toLocaleString()} tok`)}`,
      `    ${dim('├─')} 💾 ${bold('Cache')} ${dim('(Exact/Semantic Hits):')}   ${cyan(`${bd.cache.toLocaleString()} tok`)}`,
      `    ${dim('├─')} 🔌 ${bold('MCP & Tools')} ${dim('(RTK & Chunking):')}  ${cyan(`${bd.mcp.toLocaleString()} tok`)}`,
      `    ${dim('├─')} ✂️  ${bold('Tool Pruning')} ${dim('(Schema Omission):')}   ${cyan(`${(bd.toolPruning ?? 0).toLocaleString()} tok`)}`,
      `    ${dim('└─')} 🌐 ${bold('Hybrid Recon')} ${dim('(Local CodeGraph):')}   ${cyan(`${(bd.hybridRecon ?? 0).toLocaleString()} tok`)}`,
      `  ${dim('Smart Cache Hits:')}   ${yellow(s.cacheHits)}${cm ? dim(` (lookups: ${cm.lookups}, hit rate: ${cm.hitRatePct}%)`) : ''}`,
      `  ${dim('Files Modified:')}     ${cyan(s.filesModified.size)} ${dim(Array.from(s.filesModified).join(', ') || '(none)')}`,
      '',
    ];
    this.io.write(lines.join('\r\n'));
  }

  private printHistory(): void {
    if (this.turns.length === 0) {
      this.io.write(`\r\n  ${dim('No prompt history yet.')}\r\n\r\n`);
      return;
    }
    this.io.write(`\r\n  ${bold('Session Conversation Turns:')}\r\n`);
    this.turns.forEach((t) => {
      const timeStr = new Date(t.timestamp).toLocaleTimeString();
      this.io.write(
        `  ${bold(cyan(`[Turn ${t.id}]`))} ${dim(timeStr)} ${bold(t.prompt.slice(0, 50))}\r\n`,
      );
      this.io.write(
        `      ${dim(`Model: ${t.model} · Tokens: ${t.tokens.total} · Tools: ${t.toolsCalled.length}`)}\r\n`,
      );
      if (t.filesModified.length > 0) {
        this.io.write(`      ${green(`Modified: ${t.filesModified.join(', ')}`)}\r\n`);
      }
    });
    this.io.write('\r\n');
  }

  private listSavedSessions(): void {
    const infos = listSessions();
    if (infos.length === 0) {
      this.io.write(
        `\r\n  ${dim('No saved named sessions yet — use')} ${cyan('/session <name>')} ${dim('to save one.')}\r\n\r\n`,
      );
      return;
    }
    this.io.write(`\r\n  ${bold('Saved Sessions:')}\r\n`);
    for (const info of infos) {
      const time = new Date(info.savedAt).toLocaleString();
      this.io.write(`  ${cyan(info.name)} ${dim(`· ${info.turns} turns · ${time}`)}\r\n`);
    }
    this.io.write(`  ${dim('Resume one with')} ${cyan('/resume <name>')}.\r\n\r\n`);
  }

  /** Summarizes the conversation and replaces the history with the summary. */
  private async compactConversation(): Promise<void> {
    if (this.turns.length === 0) {
      this.io.write(`\r\n  ${dim('Nothing to compact yet — no completed turns.')}\r\n\r\n`);
      return;
    }
    const turns: ConversationTurn[] = this.turns.map((t) => ({
      prompt: t.prompt,
      response: t.response,
    }));
    const rendered = renderConversationForSummary(turns);
    this.io.write(`\r\n  ${dim('⚡ Summarizing conversation...')}\r\n`);
    try {
      const result = await this.engine.pipeline.ask(
        'Summarize the conversation below. Keep it dense: preserve decisions, file changes, tool outcomes, and any unfinished work.',
        {
          preferredModel: this.getActiveModel(),
          systemPrompt:
            'You are a conversation compactor. Output only the summary, with no preamble.',
          ponytail: { outputBudget: 1200 },
          history: [{ role: 'user', content: rendered }],
          workspaceDir: process.cwd(),
        },
      );
      const summary = result.response.trim();
      const turnCount = this.turns.length;
      this.messageHistory = [
        {
          role: 'user',
          content: `[Conversation compacted — earlier turns summarized]\n${summary}`,
        },
        { role: 'assistant', content: '[acknowledged]' },
      ];
      this.backgroundDigest = null;
      this.io.write(
        `  ${green('✓')} Conversation compacted (${turnCount} turns → summary).\r\n\r\n`,
      );
    } catch (err) {
      this.io.write(
        `\r\n  ${red('✗')} Compaction failed: ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
      );
    }
  }

  /**
   * Runs non-blocking background LLM summarization of older turns when the
   * conversation nears the active model's contextWindow threshold, caching the
   * digest for seamless injection on subsequent turns.
   */
  private maybeScheduleBackgroundCompaction(contextWindow: number): void {
    if (this.backgroundCompacting || this.engine.handoff.isMock) return;
    const threshold = computeCompactionThreshold(contextWindow);
    if (!Number.isFinite(threshold)) return;
    const totalTokens = this.messageHistory.reduce((acc, m) => acc + countTokens(m.content), 0);
    if (totalTokens < Math.floor(threshold * 0.85)) return;

    const totalTurns = Math.floor(this.messageHistory.length / 2);
    // Keep at least the newest 2 turns verbatim; summarize older turns in background.
    const olderCount = totalTurns - 2;
    if (olderCount < 2 || this.backgroundDigest?.turnCount === olderCount) return;

    const olderTurns: ConversationTurn[] = [];
    for (let i = 0; i < olderCount * 2; i += 2) {
      const u = this.messageHistory[i];
      const a = this.messageHistory[i + 1];
      if (u && a) olderTurns.push({ prompt: u.content, response: a.content });
    }
    if (olderTurns.length === 0) return;

    this.backgroundCompacting = true;
    const digestWorkspace = process.cwd();
    const rendered = renderConversationForSummary(olderTurns);
    void this.engine.pipeline
      .ask(
        'Summarize the earlier conversation turns below into a dense technical state digest (decisions, files changed, tool outcomes, and open tasks).',
        {
          preferredModel: this.getActiveModel(),
          systemPrompt:
            'You are a background conversation compactor. Output only the dense technical summary, with no preamble.',
          ponytail: { outputBudget: 1024 },
          noCache: true,
          history: [{ role: 'user', content: rendered }],
        },
      )
      .then((res) => {
        const text = res.response.trim();
        if (text.length > 0) {
          this.backgroundDigest = {
            turnCount: olderTurns.length,
            summary: text,
            workspace: digestWorkspace,
          };
        }
      })
      .catch(() => {
        // Non-fatal: synchronous structured compaction remains available as fallback.
      })
      .finally(() => {
        this.backgroundCompacting = false;
      });
  }

  private async queryGraph(query: string): Promise<void> {
    if (!query) {
      this.io.write(`\r\n  ${yellow('Usage:')} ${cyan('/graph <query text>')}\r\n\r\n`);
      return;
    }
    try {
      const graph = buildCodeGraph(process.cwd());
      const results = queryCodeGraph(graph, query, { top: 6 });
      this.io.write(`\r\n  ${bold(`CodeGraph Results for "${query}":`)}\r\n`);
      if (results.length === 0) {
        this.io.write(`  ${dim('No matching symbols found.')}\r\n\r\n`);
        return;
      }
      for (const r of results) {
        this.io.write(
          `  ${green(`[score ${r.score}]`)} ${bold(r.symbol.file)}:${cyan(r.symbol.line)} ${dim(r.symbol.signature)}\r\n`,
        );
      }
      this.io.write('\r\n');
    } catch (err) {
      this.io.write(
        `\r\n  ${red('✗')} CodeGraph query failed: ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
      );
    }
  }

  /** `/skills` — table of every discovered skill with source and state. */
  private listSkills(): void {
    const skills = discoverSkills(process.cwd());
    if (skills.length === 0) {
      this.io.write(
        `\r\n  ${dim('No skills found.')} Create one with ${cyan('/skill-create <name>')} or add ${cyan('.mugil/skills/<name>/SKILL.md')}.\r\n\r\n`,
      );
      return;
    }
    this.io.write(`\r\n  ${bold(`Available skills (${skills.length}):`)}\r\n`);
    for (const skill of skills) {
      const state = skill.enabled ? green('enabled') : dim('disabled');
      const assets = [
        skill.hasScripts ? 'scripts' : '',
        skill.hasReferences ? 'references' : '',
      ].filter(Boolean);
      const suffix = assets.length > 0 ? dim(` · ${assets.join('+')}`) : '';
      this.io.write(
        `  ${cyan(skill.name.padEnd(28))} ${dim(`[${skill.source}]`)} ${state}${suffix}\r\n`,
      );
      this.io.write(`  ${' '.repeat(28)} ${dim(skill.description)}\r\n`);
    }
    this.io.write(
      `\r\n  ${dim('Load one with')} ${cyan('/skill <name>')} ${dim('· toggle with')} ${cyan('/skill <name> on|off')}\r\n\r\n`,
    );
  }

  /** `/skill <name> [on|off]` — print a skill's instructions or toggle it. */
  private showSkill(argStr: string): void {
    const [name, toggle] = argStr.split(/\s+/);
    if (!name) {
      this.io.write(`\r\n  ${yellow('Usage:')} ${cyan('/skill <name> [on|off]')}\r\n\r\n`);
      return;
    }
    const skill = discoverSkills(process.cwd()).find((s) => s.name === name);
    if (!skill) {
      this.io.write(
        `\r\n  ${red('✗')} Unknown skill ${bold(name)}. Try ${cyan('/skills')}.\r\n\r\n`,
      );
      return;
    }
    if (toggle === 'on' || toggle === 'off') {
      setSkillEnabled(process.cwd(), name, toggle === 'on');
      this.io.write(
        `\r\n  ${green('✓')} ${bold(name)} ${toggle === 'on' ? 'enabled' : 'disabled'} for this workspace.\r\n\r\n`,
      );
      return;
    }
    const content = loadSkill(process.cwd(), name);
    if (!content) {
      this.io.write(`\r\n  ${red('✗')} Could not read ${skill.file}\r\n\r\n`);
      return;
    }
    const assets = listSkillAssets(process.cwd(), name);
    if (assets.scripts.length > 0)
      this.io.write(`\r\n  ${dim('scripts:')} ${assets.scripts.join(', ')}`);
    if (assets.references.length > 0)
      this.io.write(`\r\n  ${dim('references:')} ${assets.references.join(', ')}`);
    this.io.write(`\r\n\r\n${content}\r\n\r\n`);
  }

  /** `/skill-create <name> [description]` — scaffold a workspace skill. */
  private createSkillFromCli(argStr: string): void {
    const [name, ...rest] = argStr.split(/\s+/);
    if (!name) {
      this.io.write(
        `\r\n  ${yellow('Usage:')} ${cyan('/skill-create <name> [description]')}\r\n\r\n`,
      );
      return;
    }
    try {
      const description = rest.join(' ').trim();
      const file = description
        ? createSkill(process.cwd(), name, description)
        : createSkill(process.cwd(), name);
      this.io.write(`\r\n  ${green('✓')} Created skill ${bold(name)} → ${dim(file)}\r\n\r\n`);
    } catch (err) {
      this.io.write(
        `\r\n  ${red('✗')} ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
      );
    }
  }

  /** `/gallery [category]` — browse the curated open-source skills gallery. */
  private listGallerySkills(argStr: string): void {
    const category = argStr.trim().toLowerCase();
    const installed = new Set(discoverSkills(process.cwd()).map((s) => s.name));
    let items = CURATED_GALLERY_SKILLS;
    if (category && category !== 'all') {
      items = items.filter((s) => s.category.toLowerCase().includes(category));
    }

    this.io.write(`\r\n  ${bold(`Curated Open-Source Skills Gallery (${items.length}):`)}\r\n`);
    for (const item of items) {
      const isInst = installed.has(item.id);
      const statusPill = isInst ? green('✓ installed') : cyan('available');
      this.io.write(
        `  ${bold(cyan(item.id.padEnd(26)))} ${dim(`[${item.category}]`)} ${statusPill} ${dim(`(${item.license} · ${item.author})`)}\r\n`,
      );
      this.io.write(`  ${' '.repeat(26)} ${dim(item.description)}\r\n`);
    }
    this.io.write(
      `\r\n  ${dim('Install with')} ${cyan('/skill-install <id>')} ${dim('or')} ${cyan('/skill-install <id> --global')}\r\n\r\n`,
    );
  }

  /** `/skill-install <id|url> [--global] [--force]` — install a skill. */
  private async installSkillFromCli(argStr: string): Promise<void> {
    const parts = argStr.split(/\s+/);
    const source = parts[0];
    if (!source) {
      this.io.write(
        `\r\n  ${yellow('Usage:')} ${cyan('/skill-install <id|git-url|raw-url> [--global] [--force]')}\r\n\r\n`,
      );
      return;
    }
    const isGlobal = parts.includes('--global');
    const overwrite = parts.includes('--force');
    const target = isGlobal ? 'global' : 'workspace';

    this.io.write(`\r\n  ${dim(`Installing skill "${source}" into ${target} tier...`)}\r\n`);
    try {
      let result;
      if (source.startsWith('http://') || source.startsWith('https://')) {
        result = await installFromUrl(process.cwd(), source, { target, overwrite });
      } else {
        result = await installFromGallery(process.cwd(), source, { target, overwrite });
      }
      this.io.write(
        `  ${green('✓')} Successfully installed ${bold(result.name)} to ${dim(result.file)}\r\n\r\n`,
      );
    } catch (err) {
      this.io.write(
        `  ${red('✗')} Install failed: ${err instanceof Error ? err.message : String(err)}\r\n\r\n`,
      );
    }
  }

  /** `/skill-uninstall <name> [--global]` — remove an installed skill. */
  private uninstallSkillFromCli(argStr: string): void {
    const parts = argStr.split(/\s+/);
    const name = parts[0];
    if (!name) {
      this.io.write(
        `\r\n  ${yellow('Usage:')} ${cyan('/skill-uninstall <name> [--global]')}\r\n\r\n`,
      );
      return;
    }
    const isGlobal = parts.includes('--global');
    const target = isGlobal ? 'global' : 'workspace';
    const removed = uninstallSkill(process.cwd(), name, { target });
    if (removed) {
      this.io.write(
        `\r\n  ${green('✓')} Uninstalled skill ${bold(name)} from ${target} tier.\r\n\r\n`,
      );
    } else {
      this.io.write(
        `\r\n  ${yellow('ℹ')} Skill ${bold(name)} not found in ${target} tier.\r\n\r\n`,
      );
    }
  }

  /** `/credits [category]` — show open-source credits and license attributions. */
  private showCredits(argStr: string): void {
    const filter = argStr.trim().toLowerCase();
    const manifest = getCredits(process.cwd());

    this.io.write(`\r\n  ${bold('📜 Open-Source Credits & Attributions')}\r\n`);

    if (!filter || filter === 'modules' || filter === 'core') {
      this.io.write(`\r\n  ${bold('Core Engine Modules & Inspirations:')}\r\n`);
      for (const m of manifest.coreModules) {
        this.io.write(`  · ${bold(m.name)} ${dim(`[${m.license}]`)} — ${dim(m.author)}\r\n`);
        this.io.write(`    ${dim(m.concept)}\r\n`);
        this.io.write(`    ${cyan(m.upstreamUrl)}\r\n`);
      }
    }

    if (!filter || filter === 'skills') {
      this.io.write(`\r\n  ${bold(`Agent Skills (${manifest.skills.length}):`)}\r\n`);
      for (const s of manifest.skills) {
        const instBadge = s.installed ? green('✓ installed') : dim('gallery');
        this.io.write(
          `  · ${bold(s.name)} ${dim(`[${s.license}]`)} ${instBadge} — ${dim(s.author)}\r\n`,
        );
        this.io.write(`    ${cyan(s.upstreamUrl)}\r\n`);
      }
    }

    this.io.write(
      `\r\n  ${dim('View in browser:')} ${cyan('Menu ▾ -> 📜 Open Source Credits & Attributions')}\r\n\r\n`,
    );
  }

  /**
   * Builds the allow/ask/deny gate for the current mode, layered with any
   * persisted per-mode overrides from `MUGIL_IDE_TOOL_PERMISSIONS` (user env
   * file wins over process env). Without an `onAsk` handler, `ask` actions
   * are treated as denied so headless callers never auto-approve.
   */
  private buildPermissionCheck(): PermissionCheck {
    let policy = defaultPolicyForMode(this.mode);
    const raw =
      readUserEnv().MUGIL_IDE_TOOL_PERMISSIONS || process.env.MUGIL_IDE_TOOL_PERMISSIONS || '';
    if (raw.trim()) {
      try {
        const parsed = JSON.parse(raw) as Record<string, Record<string, ToolPermissionAction>>;
        const overrides = parsed[this.mode];
        if (overrides && typeof overrides === 'object') {
          policy = applyPermissionOverrides(policy, overrides);
        }
      } catch {
        this.io.write(
          `  ${yellow('⚠ Warning:')} Malformed MUGIL_IDE_TOOL_PERMISSIONS JSON — falling back to ${this.mode} mode defaults.\r\n`,
        );
      }
    }
    const isTurbo =
      process.env.MUGIL_IDE_TURBO_MODE === '1' || process.env.MUGIL_IDE_TURBO_MODE === 'true';
    const onAsk = isTurbo ? () => true : this.options.onAsk;
    return createPermissionCheck(policy, onAsk);
  }

  /**
   * Lazily connects configured MCP servers (once per session) and merges
   * their `mcp__<server>__<tool>` tools into the loop. Failures are soft:
   * the server is skipped, a warning is surfaced, and the turn proceeds.
   */
  private async getMcpTools(): Promise<McpToolsBundle> {
    if (!this.mcpConnecting) {
      this.mcpConnecting = (async () => {
        const configs = parseMcpServerConfigs();
        if (configs.length === 0) {
          return { tools: [], registry: {}, errors: [], servers: [], close: async () => {} };
        }
        const bundle = await connectMcpServers(configs);
        for (const err of bundle.errors) {
          this.io.write(`  ${yellow('⚠')} ${dim(err)}\r\n`);
        }
        if (bundle.servers.length > 0) {
          this.io.write(
            `  ${dim(`MCP servers connected: ${bundle.servers.join(', ')} (${bundle.tools.length} tools)`)}`,
          );
          this.io.write(
            `  ${dim('— mcp__* tools are ask-gated in act mode, denied in plan mode.')}\r\n`,
          );
        }
        return bundle;
      })().catch((err: unknown) => {
        this.mcpConnecting = null; // allow a later turn to retry
        this.io.write(
          `  ${yellow('⚠ MCP connection failed:')} ${err instanceof Error ? err.message : String(err)}\r\n`,
        );
        return { tools: [], registry: {}, errors: [], servers: [], close: async () => {} };
      });
    }
    return this.mcpConnecting;
  }

  /** Current conversation as persisted session entries (newest last). */
  private sessionEntries(): SessionEntry[] {
    return this.turns.map((t) => ({
      id: t.id,
      prompt: t.prompt,
      response: t.response,
      model: t.model,
      toolCalls: t.toolsCalled.length,
    }));
  }

  private async saveCurrentSession(file?: string, workspace = process.cwd()): Promise<string> {
    const entries = this.sessionEntries();
    if (entries.length === 0) return '';
    const isChat = this.chatOnly && !file;
    const targetFile = file ?? (isChat ? generalChatSessionFilePath() : sessionFilePath(process.env, workspace));
    const targetWs = isChat ? GENERAL_CHAT_WORKSPACE_KEY : workspace;
    const saved = saveSession(entries, targetFile, this.statsToSession(), targetWs);
    // saveSession() degrades to '' on a write failure; surface that to
    // explicit callers (/session) while automatic saves just warn once.
    if (!saved) throw new Error(`could not write session file (${targetFile})`);
    return saved;
  }
  /** Fire-and-forget autosave: a failed write must never escape the turn. */
  private autoSaveSession(workspace = process.cwd()): void {
    const targetFile = this.chatOnly
      ? generalChatSessionFilePath()
      : sessionFilePath(process.env, workspace);
    const targetWs = this.chatOnly ? GENERAL_CHAT_WORKSPACE_KEY : workspace;
    void this.saveCurrentSession(targetFile, targetWs).catch((err: unknown) => {
      if (this.autoSaveFailed) return;
      this.autoSaveFailed = true;
      this.io.write(
        `\r\n  ${yellow('⚠')} Session autosave failed (${err instanceof Error ? err.message : String(err)}) — the conversation continues.\r\n`,
      );
    });
  }

  /** Session metrics in the JSON-friendly shape persisted with the session. */
  private statsToSession(): SessionStats {
    return {
      ...this.stats,
      filesModified: Array.from(this.stats.filesModified),
      savingsBreakdown: { ...this.stats.savingsBreakdown },
      optimisticTokensSaved: this.stats.optimisticTokensSaved,
    };
  }

  /** Sets available models probed by web UI or CLI, retaining pricing specs. */
  public setAvailableModels(
    models: Array<ModelSpec & { provider?: string; isLocal?: boolean }>,
  ): void {
    if (Array.isArray(models) && models.length > 0) {
      this.lastListedModels = models;
    }
  }

  /** Resolves metadata and token pricing for a given model ID. */
  public async resolveModelMetaAsync(
    modelId: string,
  ): Promise<(ModelSpec & { provider?: string; isLocal?: boolean }) | undefined> {
    const cached = this.resolveModelMeta(modelId);
    if (cached && (cached.costPerMTokIn > 0 || cached.costPerMTokOut > 0 || cached.isLocal)) {
      return cached;
    }

    // If pricing is missing or 0, dynamically probe OpenRouter directly using API key
    const openRouterKey = process.env.OPENROUTER_API_KEY || this.engine.config.openRouterApiKey;
    if (openRouterKey) {
      try {
        const liveModels = await fetchProviderModels({
          provider: 'openrouter',
          apiKey: openRouterKey,
          baseUrl: this.engine.config.openRouterBaseUrl,
          timeoutMs: 4000,
        });
        if (liveModels && liveModels.length > 0) {
          this.setAvailableModels(
            liveModels.map((m) => ({ ...m, provider: 'openrouter', isLocal: false })),
          );
          const fresh = this.resolveModelMeta(modelId);
          if (fresh) return fresh;
        }
      } catch {
        // network probe failed, fallback to sync cache
      }
    }

    return cached;
  }

  /** Resolves metadata and token pricing for a given model ID. */
  public resolveModelMeta(
    modelId: string,
  ): (ModelSpec & { provider?: string; isLocal?: boolean }) | undefined {
    if (!modelId) return undefined;
    const direct = this.lastListedModels.find(
      (m) => m.id === modelId || m.id.toLowerCase() === modelId.toLowerCase(),
    );
    // An explicit pricing block (even source: 'unknown') is authoritative for
    // this provider/model, so never fall through to a different catalog entry.
    if (
      direct &&
      (direct.pricing || direct.costPerMTokIn > 0 || direct.costPerMTokOut > 0 || direct.isLocal)
    ) {
      return direct;
    }

    const allDefaults: ModelSpec[] = [
      ...DEFAULT_OPENROUTER_MODELS,
      ...DEFAULT_OPENAI_MODELS,
      ...DEFAULT_ANTHROPIC_MODELS,
      ...DEFAULT_TOGETHER_MODELS,
      ...DEFAULT_CLOUDFLARE_MODELS,
      ...DEFAULT_VERCEL_MODELS,
      ...DEFAULT_OPENCODE_MODELS,
      ...DEFAULT_OLLAMA_MODELS,
      ...DEFAULT_LMSTUDIO_MODELS,
      ...DEFAULT_LOCAL_MODELS,
    ];

    const foundDefault = allDefaults.find(
      (m) => m.id === modelId || m.id.toLowerCase() === modelId.toLowerCase(),
    );
    if (foundDefault) {
      const isLocal =
        DEFAULT_OLLAMA_MODELS.some((m) => m.id === foundDefault.id) ||
        DEFAULT_LMSTUDIO_MODELS.some((m) => m.id === foundDefault.id) ||
        DEFAULT_LOCAL_MODELS.some((m) => m.id === foundDefault.id);
      return { ...foundDefault, isLocal };
    }

    if (direct) return direct;

    const configured = this.engine.config.models?.find(
      (m) => m.id === modelId || m.id.toLowerCase() === modelId.toLowerCase(),
    );
    if (configured && (configured.costPerMTokIn > 0 || configured.costPerMTokOut > 0)) {
      return { ...configured, provider: this.engine.config.provider, isLocal: false };
    }

    // No fuzzy/substring pricing lookup: a price is tied to one exact model
    // id and serving provider. Models outside the reviewed list stay unpriced.

    if (configured) {
      return { ...configured, provider: this.engine.config.provider, isLocal: false };
    }

    return undefined;
  }

  /** Checks whether a model or provider runs locally on the user machine or via online cloud. */
  public isModelLocal(modelId: string, provider?: string): boolean {
    const mid = (modelId || '').toLowerCase();
    // Known cloud prefixes are always cloud models
    if (
      mid.startsWith('deepseek/') ||
      mid.startsWith('openrouter/') ||
      mid.startsWith('anthropic/') ||
      mid.startsWith('openai/') ||
      mid.startsWith('together/') ||
      mid.startsWith('groq/') ||
      mid.startsWith('google/') ||
      mid.startsWith('meta-llama/') ||
      mid.startsWith('mistralai/')
    ) {
      return false;
    }

    const prov = (provider || this.engine.config.provider || '').toLowerCase();
    if (['llamacpp', 'ollama', 'lmstudio', 'local'].includes(prov)) return true;
    if (
      mid.includes('gguf') ||
      mid.includes('qwen') ||
      mid.includes('llama') ||
      mid.includes('coder-') ||
      mid === 'local'
    ) {
      const meta = this.resolveModelMeta(modelId);
      if (meta && meta.isLocal !== undefined) return meta.isLocal;
      return true;
    }
    const meta = this.resolveModelMeta(modelId);
    return Boolean(meta?.isLocal);
  }

  /** Restores persisted session metrics (no-op when the file had none). */
  private restoreSessionStats(stats: SessionStats | null): void {
    if (!stats) return;
    this.stats = {
      ...stats,
      compressibleTokens:
        typeof stats.compressibleTokens === 'number' && Number.isFinite(stats.compressibleTokens)
          ? stats.compressibleTokens
          : 0,
      estimatedCost:
        typeof stats.estimatedCost === 'number' && Number.isFinite(stats.estimatedCost)
          ? stats.estimatedCost
          : 0,
      filesModified: new Set(stats.filesModified),
      savingsBreakdown: stats.savingsBreakdown ?? defaultSavingsBreakdown(),
      optimisticTokensSaved: stats.optimisticTokensSaved ?? (stats.tokensSaved || 0),
    };
  }

  /** Rebuilds message history + turn list from persisted entries. */
  private restoreSessionEntries(entries: SessionEntry[]): void {
    if (!entries || entries.length === 0) return;
    this.messageHistory = [];
    this.turns = [];
    let nextId = 1;
    for (const e of entries) {
      this.messageHistory.push({ role: 'user', content: e.prompt });
      this.messageHistory.push({ role: 'assistant', content: e.response });
      this.turns.push({
        id: nextId++,
        prompt: e.prompt,
        response: e.response,
        model: e.model ?? 'unknown',
        timestamp: 0,
        tokens: { prompt: 0, completion: 0, total: 0, saved: 0 },
        toolsCalled: [],
        filesModified: [],
      });
    }
  }

  private async executePrompt(
    prompt: string,
    images?: ImageAttachment[],
    allowSecretRetry = true,
  ): Promise<void> {
    this.isProcessing = true;
    this.lastTurnAborted = false;
    this.turnAbort = new AbortController();
    const started = Date.now();
    const currentTurnId = this.turns.length + 1;
    const toolsCalled: SessionTurn['toolsCalled'] = [];
    const filesModifiedThisTurn: string[] = [];

    // Streaming render state. Only a delta flagged `streamed: true` — a
    // fragment that really arrived incrementally over SSE — takes the live
    // path. The buffered fallback (stream:false, no client.stream(),
    // MUGIL_IDE_NO_STREAM=1) emits ONE delta carrying the whole answer, and
    // it is ignored here so the kill switch renders byte-for-byte what it
    // rendered before streaming existed: `formatMarkdown(result.response)`.
    // `streamed` is the text currently in the answer region — the completion
    // in flight, not the turn — so it resets when a tool call proves a new
    // completion has begun. Declared outside the try so the cancellation
    // handler can see what was left on screen.
    let streamed = '';
    let streamedRegion = false;
    let streamedThinking = '';
    let thinkingRegion = false;
    const streamMarkdown = new StreamMarkdown({ columns: this.terminalColumns });
    this.activeStreamMarkdown = streamMarkdown;

    this.io.write('\r\n' + `${ANSI.bold}${ANSI.cyan}` + '─'.repeat(64) + `${ANSI.reset}\r\n`);
    this.io.write(
      `  ${bold(cyan(`Turn #${currentTurnId}`))} ${dim('— Thinking & Planning...')}\r\n`,
    );
    this.io.onAgentEvent?.({ type: 'turn_start', turnId: currentTurnId, prompt });

    try {
      // Wire up workspace tools so model can read, write, edit, and run commands on disk.
      // handoff powers the `task` subagent tool; onQuestion powers the `question` tool;
      // subagents share the same permission gate as the main loop.
      const permission = this.buildPermissionCheck();
      const ledgerEnabled = !this.chatOnly && process.env.MUGIL_IDE_READ_LEDGER !== '0';
      if (!this.chatOnly) {
        this.readLedger.setRoot(process.cwd());
        this.readLedger.beginTurn();
      }
      const mobile = isMobileProfile();
      const disabledTools = this.chatOnly
        ? Array.from(
            new Set([
              ...(mobile ? MOBILE_DISABLED_TOOLS : []),
              ...CHAT_ONLY_DISABLED_TOOLS,
            ]),
          )
        : mobile
          ? MOBILE_DISABLED_TOOLS
          : undefined;
      const savedUserEnv = readUserEnv();
      const workspace = createWorkspaceTools(process.cwd(), {
        handoff: this.engine.handoff,
        readLedger: ledgerEnabled ? this.readLedger : undefined,
        browserManager: mobile || this.chatOnly ? undefined : this.ensureBrowserManager(),
        onQuestion: this.options.onQuestion,
        subagentPermission: permission,
        defaultImageProvider:
          process.env.MUGIL_IDE_IMAGE_PROVIDER || savedUserEnv.MUGIL_IDE_IMAGE_PROVIDER || undefined,
        defaultImageModel:
          process.env.MUGIL_IDE_IMAGE_MODEL || savedUserEnv.MUGIL_IDE_IMAGE_MODEL || undefined,
        availableModels: this.lastListedModels,
        lookupImageCatalog: async (providerId: string) => {
          const envNow = readUserEnv();
          const keyByProvider: Record<string, string | undefined> = {
            openrouter:
              process.env.OPENROUTER_API_KEY ||
              envNow.OPENROUTER_API_KEY ||
              this.engine.config.openRouterApiKey,
            openai:
              process.env.OPENAI_API_KEY ||
              envNow.OPENAI_API_KEY ||
              this.engine.config.openaiApiKey,
            together:
              process.env.TOGETHER_API_KEY ||
              envNow.TOGETHER_API_KEY ||
              this.engine.config.togetherApiKey,
            vercel:
              process.env.VERCEL_API_KEY ||
              process.env.AI_GATEWAY_API_KEY ||
              envNow.VERCEL_API_KEY ||
              envNow.AI_GATEWAY_API_KEY ||
              this.engine.config.vercelApiKey,
            opencode:
              process.env.OPENCODE_API_KEY ||
              envNow.OPENCODE_API_KEY ||
              this.engine.config.opencodeApiKey,
            cloudflare:
              process.env.CLOUDFLARE_API_KEY ||
              envNow.CLOUDFLARE_API_KEY ||
              this.engine.config.cloudflareApiKey,
            custom:
              process.env.CUSTOM_API_KEY ||
              envNow.CUSTOM_API_KEY ||
              this.engine.config.customApiKey,
          };
          const baseByProvider: Record<string, string | undefined> = {
            openrouter: this.engine.config.openRouterBaseUrl,
            openai: this.engine.config.openaiBaseUrl,
            together: this.engine.config.togetherBaseUrl,
            vercel: this.engine.config.vercelBaseUrl,
            opencode: this.engine.config.opencodeBaseUrl,
            cloudflare: this.engine.config.cloudflareBaseUrl,
            custom:
              process.env.CUSTOM_BASE_URL ||
              envNow.CUSTOM_BASE_URL ||
              this.engine.config.customBaseUrl,
          };
          const accountId =
            process.env.CLOUDFLARE_ACCOUNT_ID ||
            envNow.CLOUDFLARE_ACCOUNT_ID ||
            this.engine.config.cloudflareAccountId;
          const cachedForProv = this.lastListedModels
            .filter((m) => String(m.provider || '').toLowerCase() === providerId)
            .map((m) => ({
              id: m.id,
              name: m.name || m.id,
              outputModalities: m.outputModalities,
              supportsImageGen: m.supportsImageGen,
              isMoe: m.isMoe,
              source: 'catalog' as const,
            }));
          const cachedImg = cachedForProv.filter((m) => m.supportsImageGen === true);
          if (cachedImg.length > 0) {
            return {
              provider: providerId,
              imageModels: cachedImg,
              allModels: cachedForProv,
              catalogChecked: true,
            };
          }
          const fetched = await fetchImageModelsFromProvider({
            provider: providerId,
            apiKey: keyByProvider[providerId],
            baseUrl: baseByProvider[providerId],
            accountId,
          });
          if (fetched.allModels.length > 0) return fetched;
          return {
            provider: providerId,
            imageModels: cachedImg,
            allModels: cachedForProv,
            catalogChecked: fetched.catalogChecked || cachedForProv.length > 0,
            catalogError: fetched.catalogError,
          };
        },
        // Ctrl-C must stop a running subagent, not just the parent turn.
        signal: this.turnAbort.signal,
        diagnostics: mobile || this.chatOnly ? false : diagnosticsEnabledFromEnv(),
        lspEnabled: mobile || this.chatOnly ? false : undefined,
        disabledTools,
        onSubagentTool: (mode, call) => {
          const args = (() => {
            try {
              const parsed = JSON.parse(call.arguments) as Record<string, unknown>;
              return parsed.description ? `: ${String(parsed.description).slice(0, 60)}` : '';
            } catch {
              return '';
            }
          })();
          this.io.write(`  ${dim(`└ [subagent·${mode}] ${call.name}`)}${args}\r\n`);
        },
      });
      // MCP client: merge configured servers' tools into the loop (soft failures).
      // The mobile profile has no child_process, so stdio MCP servers are skipped.
      // No-project chat mode skips MCP servers to stay lightweight and isolated.
      const mcp =
        mobile || this.chatOnly
          ? { tools: [], registry: {}, errors: [], servers: [], close: async () => {} }
          : await this.getMcpTools();
      const allTools = [...workspace.tools, ...mcp.tools];
      const allRegistry = { ...workspace.toolRegistry, ...mcp.registry };

      // Model-aware auto context compaction (unlimited turns & tokens by default;
      // automatically compacts older turns only when approaching the active model's contextWindow).
      const turnsForBudget: ConversationTurn[] = [];
      for (let i = 0; i < this.messageHistory.length; i += 2) {
        const u = this.messageHistory[i];
        const a = this.messageHistory[i + 1];
        if (u && a) {
          turnsForBudget.push({ prompt: u.content, response: a.content });
        }
      }
      const activeMod = this.getActiveModel();
      const isLlama =
        this.engine.config.provider === 'llamacpp' ||
        activeMod.endsWith('.gguf') ||
        this.isModelLocal(activeMod);
      const activeModelMeta = this.resolveModelMeta(activeMod);
      const modelContextWindow =
        activeModelMeta?.contextWindow ??
        this.engine.handoff.route(0, activeMod).contextWindow ??
        128_000;
      const rawBudget = getHistoryBudget();
      const cachedDigest =
        this.backgroundDigest &&
        path.resolve(this.backgroundDigest.workspace) === path.resolve(process.cwd())
          ? this.backgroundDigest
          : null;
      const budgeted = await autoCompactHistory(turnsForBudget, {
        contextWindow: modelContextWindow,
        explicitBudget: Number.isFinite(rawBudget) ? rawBudget : undefined,
        compactOlderTurns: true,
        summarize: cachedDigest
          ? async (evicted) =>
              evicted.length === cachedDigest.turnCount ? cachedDigest.summary : ''
          : undefined,
      });
      const budgetedHistory: ChatMessage[] = [];
      if (budgeted.compactedSummary) {
        budgetedHistory.push({ role: 'user', content: budgeted.compactedSummary });
        budgetedHistory.push({ role: 'assistant', content: '[acknowledged earlier context]' });
      }
      for (const t of budgeted.turns) {
        budgetedHistory.push({ role: 'user', content: t.prompt });
        budgetedHistory.push({ role: 'assistant', content: t.response });
      }

      const agentInstruction = this.chatOnly
        ? CHAT_ONLY_INSTRUCTION
        : this.mode === 'plan'
          ? PLAN_MODE_INSTRUCTION
          : ACT_MODE_INSTRUCTION;
      const identityBlock = buildRuntimeIdentityPrompt({
        modelId: activeMod,
        provider: this.engine.config.provider,
        developer: this.resolveModelMeta(activeMod)?.developer ?? inferModelDeveloper(activeMod),
        role: this.activeRole ?? 'assistant',
      });
      // Cache-aware prompt layering (T1): stable blocks stay byte-identical in
      // the provider's cached prefix; volatile data (date, top-level listing,
      // prompt-triggered skill bodies) travels as a late runtime-context message.
      // In no-project chat mode we skip all workspace/repo/skill context blocks.
      const workspaceStableBlock = this.chatOnly ? '' : buildStableEnvironmentContext(process.cwd());
      const skillsStableBlock = this.chatOnly ? '' : skillsContextBlock(process.cwd());
      // Repo map (T3): pinned per session/workspace so the cached prefix stays
      // byte-identical across turns and edits; only the code-graph revision is
      // checked each turn (no filesystem scan). Edits produce a compact update
      // note in the volatile runtime context instead of rewriting Layer 1.
      let repoMapBlock = '';
      let repoMapRefreshNote = '';
      if (!this.chatOnly && process.env.MUGIL_IDE_REPO_MAP !== '0') {
        try {
          const root = process.cwd();
          repoMapBlock = this.repoMapSession.getLayerText(root);
          repoMapRefreshNote = this.repoMapSession.refreshIfStale(root);
        } catch {
          repoMapBlock = '';
          repoMapRefreshNote = '';
        }
      }
      const volatileBlocks = this.chatOnly
        ? []
        : [
            buildVolatileEnvironmentContext(process.cwd()),
            // A prompt that matches a skill's declared triggers gets that skill's
            // instructions up front, so the obviously-relevant case costs no tool
            // call. Everything else still loads lazily through the skill tool.
            triggeredSkillsBlock(process.cwd(), prompt),
            repoMapRefreshNote,
          ].filter((b) => b.trim().length > 0);
      // Anthropic accepts at most 4 cache breakpoints: the last tool plus at
      // most 3 cacheable system blocks. Emit exactly 3 stable blocks (mode,
      // workspace-stable bundle, runtime identity last so a persona cannot
      // override the identity facts) so no layer loses its marker.
      const workspaceStableCombined = [workspaceStableBlock, repoMapBlock, skillsStableBlock]
        .filter((b) => b.trim().length > 0)
        .join('\n\n');
      const systemLayers = [
        { id: 'mode-instruction', text: agentInstruction, cache: true },
        { id: 'workspace-stable', text: workspaceStableCombined, cache: true },
        { id: 'runtime-identity', text: identityBlock, cache: true },
      ].filter((layer) => layer.text.trim().length > 0);
      // Legacy joined string kept for callers/tests that inspect systemPrompt.
      const contextBlocks = [...systemLayers.map((l) => l.text), ...volatileBlocks].join('\n\n');
      const volatileContext = volatileBlocks.join('\n\n');
      const cacheLayoutEnabled = process.env.MUGIL_IDE_CACHE_LAYOUT !== '0';

      // If dispatching with llamacpp or a .gguf local model, ensure llama-server is running.
      // The mobile profile cannot spawn llama-server; cloud/Ollama endpoints still work.
      if (isLlama && !mobile) {
        try {
          const mgr = llamacpp.LlamaServerManager.instance();
          if (!mgr.isRunning()) {
            const installed = await llamacpp.listInstalledModels();
            const target = installed.find((m) => m.file === activeMod) || installed[0];
            if (target) {
              this.io.write(
                `  ${dim('⚡ Auto-starting local llama-server for')} ${cyan(target.file)}...\r\n`,
              );
              const status = await mgr.start({ modelPath: target.path });
              const baseUrl = status.baseUrl || mgr.status().baseUrl || 'http://127.0.0.1:8080/v1';
              this.engine.reconfigure({
                ...this.engine.config,
                provider: 'llamacpp',
                llamacppBaseUrl: baseUrl,
              });
            }
          } else {
            const currentBaseUrl = mgr.status().baseUrl;
            if (currentBaseUrl && currentBaseUrl !== this.engine.config.llamacppBaseUrl) {
              this.engine.reconfigure({
                ...this.engine.config,
                provider: 'llamacpp',
                llamacppBaseUrl: currentBaseUrl,
              });
            }
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          this.io.write(`  ${red('⚠ Failed to auto-start local llama-server:')} ${msg}\r\n`);
        }
      }

      const result = await this.engine.pipeline.ask(prompt, {
        preferredModel: this.getActiveModel(),
        images,
        history: budgetedHistory,
        systemPrompt: contextBlocks,
        ...(cacheLayoutEnabled ? { systemLayers, volatileContext } : {}),
        tools: allTools,
        toolRegistry: allRegistry,
        topology: this.topology,
        workspaceDir: process.cwd(),
        llamaManager: llamacpp.LlamaServerManager.instance(),
        permission,
        maxToolIterations: getMaxToolIterations(),
        thinkingLevel: getThinkingLevel(),
        ponytail: true,
        signal: this.turnAbort.signal,
        onEvent: (event: PipelineEvent) => {
          if (event.type === 'stage') {
            if (event.stage === 'refine') {
              this.io.write(`  ${dim('⚡ Refining prompt tokens...')}\r\n`);
            } else if (event.stage === 'handoff') {
              const activeMod = this.getActiveModel();
              const isLocal = this.isModelLocal(activeMod);
              if (isLocal) {
                this.io.write(
                  `  ${green('💻 [Local Engine]')} ${dim('Dispatching to')} ${bold(cyan(activeMod))} ${dim('(offline · llama.cpp)')}...\r\n`,
                );
              } else {
                const prov = this.engine.config.provider || 'cloud';
                this.io.write(
                  `  ${magenta('☁️ [Online Cloud]')} ${dim('Dispatching to')} ${bold(cyan(activeMod))} ${dim(`(${prov} · online API)`)}...\r\n`,
                );
              }
            }
          } else if (event.type === 'compacted') {
            // Evicted content is no longer in the model's window: allow re-reads.
            this.readLedger.markAllEvicted();
            if (event.checkpoint) {
              this.lastCheckpointInfo = {
                text: event.checkpoint,
                removedCount: event.removedCount,
                savedTokens: event.savedTokens,
                at: Date.now(),
              };
            }
            this.io.write(
              `  ${cyan('⚡ Auto-compacted')} ${dim(`${event.scope} (${event.removedCount} older item(s), -${event.savedTokens} tok)`)}\r\n`,
            );
            this.io.onAgentEvent?.({
              type: 'compacted',
              scope: event.scope,
              removedCount: event.removedCount,
              savedTokens: event.savedTokens,
            });
          } else if (event.type === 'refined') {
            this.io.onAgentEvent?.({
              type: 'refined',
              originalTokens: event.refine.originalTokens,
              refinedTokens: event.refine.refinedTokens,
              savingsPct: event.refine.savingsPct,
            });
            if (event.refine.savingsPct > 0) {
              this.io.write(
                `  ${green('✓')} Token Refinement: ${event.refine.originalTokens} → ${event.refine.refinedTokens} tok ${green(`(-${event.refine.savingsPct}%)`)} [${event.refine.appliedStrategies.join(', ')}]\r\n`,
              );
            }
            if (event.refine.truncated) {
              // The model only saw the kept prefix — it is answering a shorter
              // question than the one asked. Say so rather than letting the
              // user wonder why the answer ignores the end of their input.
              this.io.write(
                `  ${yellow('⚠ Prompt truncated')} ${dim(`(${event.refine.truncatedTokens} tokens of your input were dropped to fit the budget — the tail was NOT sent.)`)}\r\n`,
              );
            }
          } else if (event.type === 'tool') {
            // If the model streamed conversational answer fragments before requesting
            // tools, label that provisional preamble as discarded so it doesn't splice
            // with the final answer. Internal thinking is normal planning before tools
            // and should not trigger a noisy yellow warning.
            const hasConversationalPreamble = streamed.trim().length > 0;
            const quietThinking = process.env.MUGIL_IDE_QUIET_TOOL_THINKING === '1';
            if (hasConversationalPreamble && !quietThinking) {
              this.io.write(
                `\r\n  ${yellow('⚠ Partial reasoning discarded — the model requested tools.')}\r\n`,
              );
            }
            streamed = '';
            streamedThinking = '';
            thinkingRegion = false;
            streamMarkdown.reset();
            let argsObj: Record<string, unknown> = {};
            if (event.args) {
              if (typeof event.args === 'string') {
                try {
                  argsObj = JSON.parse(event.args) as Record<string, unknown>;
                } catch {
                  argsObj = { _raw: event.args };
                }
              } else if (typeof event.args === 'object') {
                argsObj = event.args as Record<string, unknown>;
              }
            }
            toolsCalled.push({ name: event.name, args: argsObj });

            // Record modified files
            if (
              event.name === 'write_file' ||
              event.name === 'edit_file' ||
              event.name === 'apply_patch'
            ) {
              const targetPath =
                typeof argsObj.path === 'string'
                  ? argsObj.path
                  : typeof argsObj.file === 'string'
                    ? argsObj.file
                    : undefined;
              if (targetPath) {
                filesModifiedThisTurn.push(targetPath);
                this.stats.filesModified.add(targetPath);
              }
            }

            const argSummary = argsObj.path
              ? `path: "${argsObj.path}"`
              : argsObj.command
                ? `cmd: "${argsObj.command}"`
                : JSON.stringify(argsObj).slice(0, 60);

            this.io.onAgentEvent?.({
              type: 'tool_call',
              name: event.name,
              args: argsObj,
              summary: argSummary,
            });
            this.io.write(
              `\r\n  ${yellow('⚡ Tool Call:')} ${bold(yellow(event.name))}(${argSummary})\r\n`,
            );
          } else if (event.type === 'tool-result') {
            const last = toolsCalled[toolsCalled.length - 1];
            if (last) {
              last.ok = event.ok;
              last.result = event.result;
            }
            this.io.onAgentEvent?.({
              type: 'tool_result',
              name: last?.name ?? 'tool',
              ok: event.ok,
              result: String(event.result ?? ''),
            });
            if (event.ok) {
              const snippet = event.result ? event.result.split('\n')[0]?.slice(0, 80) : 'success';
              this.io.write(`  ${green('✓')} Tool Result: ${dim(snippet || 'done')}\r\n`);
            } else {
              this.io.write(`  ${red('✗')} Tool Error: ${red(event.result || 'failed')}\r\n`);
            }
          } else if (event.type === 'thinking') {
            if (event.streamed) {
              if (!thinkingRegion) {
                thinkingRegion = true;
                this.io.write(`\r\n${magenta('💭 Reasoning / Thinking:')}\r\n`);
              }
              streamedThinking += event.text;
              this.io.onAgentEvent?.({ type: 'thinking', text: event.text });
              this.io.write(dim(event.text.replace(/\r?\n/g, '\r\n')));
            }
          } else if (event.type === 'delta') {
            // A buffered whole-answer replay is not live output: ignore it, so
            // the formatted answer is printed below exactly as it was before
            // streaming existed.
            if (event.streamed) {
              if (thinkingRegion) {
                thinkingRegion = false;
                this.io.write('\r\n');
              }
              if (!streamedRegion) {
                // First fragment: take over the blank line under the header.
                streamedRegion = true;
                this.io.write(`\r\n${bold(cyan('Assistant:'))}\r\n`);
              }
              streamed += event.text;
              this.io.onAgentEvent?.({ type: 'delta', text: event.text });
              this.io.write(streamMarkdown.process(event.text));
            }
          }
        },
      });

      const elapsed = Date.now() - started;
      this.lastUsage = result.usage;

      // Update statistics
      this.stats.requests++;
      this.stats.promptTokens += result.usage.promptTokens;
      this.stats.completionTokens += result.usage.completionTokens;
      this.stats.totalTokens += result.usage.totalTokens;
      const modelMeta = await this.resolveModelMetaAsync(result.model);
      if (modelMeta && !modelMeta.isLocal) {
        // Prefer explicit provenance. An unknown cloud price is excluded from
        // the estimate and counted separately instead of being displayed as $0.
        const pricing = modelMeta.pricing;
        const pricingUnknown =
          pricing?.source === 'unknown' ||
          (!pricing &&
            !modelMeta.costPerMTokIn &&
            !modelMeta.costPerMTokOut &&
            modelMeta.costPerMTokCacheRead === undefined);
        if (pricingUnknown) {
          this.stats.unknownCostRequests = (this.stats.unknownCostRequests ?? 0) + 1;
        } else {
          const cachedToks = Math.min(result.usage.cachedTokens ?? 0, result.usage.promptTokens);
          const uncachedToks = Math.max(0, result.usage.promptTokens - cachedToks);
          const inRate = pricing ? (pricing.input ?? 0) : modelMeta.costPerMTokIn;
          const outRate = pricing ? (pricing.output ?? 0) : modelMeta.costPerMTokOut;
          // With provenance, do not invent a cache discount the provider did
          // not publish; bill cached input at the normal input rate instead.
          const cacheReadRate = pricing
            ? (pricing.cacheRead ?? inRate)
            : (modelMeta.costPerMTokCacheRead ??
              (modelMeta.costPerMTokIn > 0 ? modelMeta.costPerMTokIn * 0.1 : 0));
          const costIn = (uncachedToks * inRate + cachedToks * cacheReadRate) / 1_000_000;
          const costOut = (result.usage.completionTokens * outRate) / 1_000_000;
          this.stats.estimatedCost += costIn + costOut;
        }
      }
      if (result.cache.hit) this.stats.cacheHits++;
      // Input-side savings: what the modules removed, and what was still sent
      // after compression. The denominator excludes the fixed cost of system
      // prompt / tool schemas, which no module compresses — counting those is
      // what pinned the indicator at 0%.
      // A cache hit sends nothing, so the history that would have gone with it
      // counts as saved too (and leaves the denominator).
      const historySavings = result.cache.hit
        ? {
            savedTokens:
              budgeted.compressionSavings.savedTokens + budgeted.compressionSavings.keptTokens,
            keptTokens: 0,
            breakdown: {
              caveman: budgeted.compressionSavings.savedTokens,
              yagni: 0,
              cache: budgeted.compressionSavings.keptTokens,
              mcp: 0,
              toolPruning: 0,
              hybridRecon: 0,
            },
            optimisticSavedTokens:
              budgeted.compressionSavings.savedTokens + budgeted.compressionSavings.keptTokens,
          }
        : budgeted.compressionSavings;
      const turnTokensSaved = result.savings.savedTokens + historySavings.savedTokens;
      const turnCompressible = result.savings.keptTokens + historySavings.keptTokens;
      this.stats.tokensSaved += turnTokensSaved;
      this.stats.compressibleTokens += Math.max(0, turnCompressible);

      // Accumulate multi-level breakdown across Caveman, YAGNI, Cache, MCP, Tool Pruning, and Hybrid Recon
      const histBd = historySavings.breakdown ?? {
        caveman: historySavings.savedTokens,
        yagni: 0,
        cache: 0,
        mcp: 0,
        toolPruning: 0,
        hybridRecon: 0,
      };
      const resBd = result.savings.breakdown ?? {
        caveman: 0,
        yagni: 0,
        cache: 0,
        mcp: 0,
        toolPruning: 0,
        hybridRecon: 0,
      };
      this.stats.savingsBreakdown.caveman += (resBd.caveman ?? 0) + (histBd.caveman ?? 0);
      this.stats.savingsBreakdown.yagni += (resBd.yagni ?? 0) + (histBd.yagni ?? 0);
      this.stats.savingsBreakdown.cache += (resBd.cache ?? 0) + (histBd.cache ?? 0);
      this.stats.savingsBreakdown.mcp += (resBd.mcp ?? 0) + (histBd.mcp ?? 0);
      this.stats.savingsBreakdown.toolPruning =
        (this.stats.savingsBreakdown.toolPruning ?? 0) +
        (resBd.toolPruning ?? 0) +
        (histBd.toolPruning ?? 0);
      this.stats.savingsBreakdown.hybridRecon =
        (this.stats.savingsBreakdown.hybridRecon ?? 0) +
        (resBd.hybridRecon ?? 0) +
        (histBd.hybridRecon ?? 0);

      // Ponytail YAGNI minimal code avoidance (~50% of completion tokens generated)
      const ponytailAvoided = Math.floor(result.usage.completionTokens * 0.5);
      this.stats.savingsBreakdown.yagni += ponytailAvoided;

      this.stats.optimisticTokensSaved =
        this.stats.savingsBreakdown.caveman +
        this.stats.savingsBreakdown.yagni +
        this.stats.savingsBreakdown.cache +
        this.stats.savingsBreakdown.mcp +
        this.stats.savingsBreakdown.toolPruning +
        this.stats.savingsBreakdown.hybridRecon;

      // Add to multi-turn memory (unbounded — auto-compacted dynamically on model contextWindow)
      this.messageHistory.push({ role: 'user', content: prompt });
      this.messageHistory.push({ role: 'assistant', content: result.response });

      // Trigger non-blocking background compaction digest when history nears model contextWindow.
      this.maybeScheduleBackgroundCompaction(modelContextWindow);

      if (thinkingRegion) {
        thinkingRegion = false;
        this.io.write('\r\n');
      }

      // Thinking reasoning block if present. Suppressed when that exact text is
      // already in the streamed region or streamed thinking block.
      const thinking = result.thinking?.trim() ?? '';
      const alreadyOnScreen =
        streamedThinking.trim().length > 0 || (thinking.length > 0 && streamed.includes(thinking));
      if (result.thinking && !alreadyOnScreen) {
        this.io.write(`\r\n${magenta('💭 Reasoning / Thinking:')}\r\n`);
        const formattedThinking = result.thinking
          .split('\n')
          .map((l) => `  ${dim(l)}`)
          .join('\r\n');
        this.io.write(`${formattedThinking}\r\n`);
      }

      // Exactly one of the two paths below prints the answer. `streamed` holds only
      // fragments that arrived incrementally, so a non-empty `streamed` means
      // the region on screen IS the final answer; otherwise nothing was live
      // (buffered replay, kill switch) and the formatted text is the only copy.
      const streamedIsAnswer = streamed.trim().length > 0;
      if (streamedIsAnswer && streamed.trim() !== result.response.trim()) {
        // Post-processing runs on the AGGREGATE, long after the fragments are on
        // screen: a DeepSeek-R1 `<think>` block and an AI watermark are only
        // lifted from the aggregate, and a partial cache hit prefixes what the
        // cache already had. Say the screen and the store diverged — but do NOT
        // reprint the answer, which would duplicate it on screen.
        this.io.write(
          `\r\n  ${yellow('⚠ Streamed text is not what was stored')}${dim(' — post-processing (think blocks / watermarks) rewrote the answer; history, the session file and the cache hold the cleaned text.')}\r\n`,
        );
      }

      // Assistant Response (the header is already on screen if anything streamed)
      if (!streamedRegion) {
        this.io.write(`\r\n${bold(cyan('Assistant:'))}\r\n`);
      }
      if (!streamedIsAnswer) {
        this.io.write(`${formatMarkdown(result.response, { columns: this.terminalColumns })}\r\n`);
      } else {
        const trailing = streamMarkdown.flush();
        if (trailing) this.io.write(trailing);
        // Start a fresh line so the footer never lands on the last streamed one.
        this.io.write('\r\n');
      }

      // Summary of changes applied to disk
      if (filesModifiedThisTurn.length > 0) {
        this.io.write(
          `\r\n  ${green('📁 Files updated on disk:')} ${bold(filesModifiedThisTurn.join(', '))}\r\n`,
        );
      }

      // Turn Footer & Token Ledger
      const isLocal = this.isModelLocal(result.model);
      const engineTag = isLocal ? green('💻 Local') : magenta('☁️ Online');
      const elapsedSec = (elapsed / 1000).toFixed(1);
      const u = result.usage;
      const ledgerParts: string[] = [`${engineTag} (${result.model})`];
      let tokStr = `${u.totalTokens} tok`;
      if (u.promptTokens || u.completionTokens) {
        tokStr += ` (in:${u.promptTokens} out:${u.completionTokens}`;
        if (u.reasoningTokens) tokStr += ` reasoning:${u.reasoningTokens}`;
        if (u.cachedTokens) tokStr += ` cached:${u.cachedTokens}`;
        if (u.cacheWriteTokens) tokStr += ` cache_write:${u.cacheWriteTokens}`;
        tokStr += ')';
      }
      ledgerParts.push(tokStr);
      if (u.billingSource) {
        ledgerParts.push(`billing:${u.billingSource}`);
      }
      if (
        u.allowance &&
        (u.billingSource === 'go' || u.billingSource === 'go-plus' || u.billingSource === 'free')
      ) {
        ledgerParts.push(
          u.allowance.total
            ? `allowance:${u.allowance.used}/${u.allowance.total}`
            : `allowance:$${u.allowance.used.toFixed(6)}`,
        );
      } else if (u.cost !== undefined) {
        ledgerParts.push(`$${u.cost.toFixed(4)}`);
      } else if (u.allowance) {
        ledgerParts.push(
          u.allowance.total
            ? `allowance:${u.allowance.used}/${u.allowance.total}`
            : `allowance:$${u.allowance.used.toFixed(6)}`,
        );
      }
      ledgerParts.push(`${elapsedSec}s`);
      ledgerParts.push(`${toolsCalled.length} tools`);
      this.io.write(`\r\n${dim(`[${ledgerParts.join(' · ')}]`)}\r\n`);
      if (result.truncated) {
        this.io.write(
          `  ${yellow('⚠ Answer was cut off by the model output-token cap')} ${dim(`(finish_reason: ${result.finishReason}) — raise max_tokens or shorten the task.`)}\r\n`,
        );
      }
      this.io.write(`${ANSI.bold}${ANSI.cyan}` + '─'.repeat(64) + `${ANSI.reset}\r\n\r\n`);

      const turnObj: SessionTurn = {
        id: currentTurnId,
        prompt,
        response: result.response,
        model: result.model,
        timestamp: Date.now(),
        tokens: {
          prompt: result.usage.promptTokens,
          completion: result.usage.completionTokens,
          total: result.usage.totalTokens,
          saved: turnTokensSaved,
        },
        toolsCalled,
        filesModified: filesModifiedThisTurn,
        isLocal,
        mock: result.mock === true,
        provider: this.engine.config.provider,
        topology: this.topology,
      };

      this.turns.push(turnObj);
      if (this.io.onTurnComplete) {
        this.io.onTurnComplete(turnObj);
      }
      // Auto-save the conversation for next-launch resume (fire-and-forget).
      this.autoSaveSession();
    } catch (err) {
      // A user cancel is not a failure: report it as such and keep the session
      // usable. Anything else is a real error worth surfacing.
      if (this.turnAbort?.signal.aborted) {
        this.lastTurnAborted = true;
        // A partial answer is already on screen. Without a marker it reads like
        // a finished one — and it was never stored: nothing below the try ever
        // ran, so history, the session file and the cache do not have it.
        if (streamedRegion && streamed.trim().length > 0) {
          this.io.write(
            `\r\n  ${yellow('■ Turn cancelled.')} ${dim('The streamed text is an incomplete answer — it was NOT saved to history or the session file.')}\r\n`,
          );
        } else {
          this.io.write(`\r\n${yellow('■ Turn cancelled.')}\r\n\r\n`);
        }
      } else {
        const errMsg = err instanceof Error ? err.message : String(err);
        const isSecretLeak = err instanceof Error && err.name === 'SecretLeakError';
        const isTimeout = errMsg.toLowerCase().includes('timeout');
        if (isSecretLeak) {
          // A tool result or history entry surfaced a secret after the turn
          // started. Nothing crossed the network; offer the same
          // masked-continuation choice as the pre-turn gate and resume the
          // turn on consent. Just telling the user to "resend and choose" was
          // a dead end: the secret came from tool output, so a resent prompt
          // hit the same leak before any question was asked.
          await this.offerSecretPause(prompt, images, allowSecretRetry);
        } else {
          this.io.write(`\r\n${red('✗ Error executing request:')} ${errMsg}\r\n`);
          if (isTimeout) {
            this.io.write(
              `  ${yellow('💡 Laptop Performance Tip:')} ${dim('If running a local model on CPU, consider using a faster 1.5B or 3B model (3–10x faster) or increase timeout with MUGIL_IDE_COMPLETION_TIMEOUT_MS.')}\r\n`,
            );
          }
          this.io.write('\r\n');
        }
        this.io.onAgentEvent?.({
          type: 'turn_error',
          message: isSecretLeak ? 'Paused: secret detected' : isTimeout ? 'Request timed out' : errMsg,
          aborted: false,
        });
      }
      if (this.turnAbort?.signal.aborted) {
        this.io.onAgentEvent?.({ type: 'turn_error', message: 'Turn cancelled', aborted: true });
      }
    } finally {
      this.activeStreamMarkdown = undefined;
      this.turnAbort = null;
      this.isProcessing = false;
    }
  }
}
