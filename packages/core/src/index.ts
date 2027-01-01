import type { AppConfig } from './config.js';
import { SmartCache } from './modules/smart-cache/index.js';
import { createCacheBackend } from './modules/smart-cache/backends.js';
import { createEmbeddingProvider } from './modules/smart-cache/embeddings.js';
import { OpenRouterClient } from './modules/handoff/openRouter.js';
import { OpenAiClient } from './modules/handoff/openAi.js';
import { AnthropicClient } from './modules/handoff/anthropic.js';
import { VercelClient } from './modules/handoff/vercel.js';
import { CloudflareClient } from './modules/handoff/cloudflare.js';
import { TogetherClient } from './modules/handoff/together.js';
import { OpenCodeClient } from './modules/handoff/openCode.js';
import type { ProviderClient } from './modules/handoff/provider.js';
import { HandoffManager } from './modules/handoff/index.js';
import { Pipeline } from './pipeline.js';
import { installOverrideReader } from './modules/overridesNode.js';
import { globalSecretVault } from './modules/security/secretVault.js';

// --- Credited modules -------------------------------------------------------

// Caveman (inspired by JuliusBrussee/caveman)
export { cavemanStrategy } from './modules/caveman/index.js';

// RTK — Reduced Token Kernel (inspired by rtk-ai/rtk)
export {
  rtkStrategy,
  compressCommandOutput,
  compressGitDiff,
  filterTestBuildNoise,
  compressJson,
  DeltaCache,
  globalDeltaCache,
  applyDeltaMode,
} from './modules/rtk/index.js';
export type { CompressOutputOptions, DeltaStats, FailureItem } from './modules/rtk/index.js';

// Ponytail (inspired by DietrichGebert/ponytail)
export { ponytailInstruction, ponytailOutputBudget } from './modules/ponytail/index.js';
export type { PonytailOptions } from './modules/ponytail/index.js';

// Signature Remover (Anthropic / OpenAI formats; community de-AI tooling)
export { stripSignatures, stripCodeSignatures } from './modules/signature-remover/index.js';
export type { ProviderName, StripOptions } from './modules/signature-remover/index.js';

// Watermark Remover (inspired by guillaumemeyer/watermarks-remover)
export { stripWatermarks } from './modules/watermark-remover/index.js';
export type {
  StripWatermarkOptions,
  WatermarkProvider,
} from './modules/watermark-remover/index.js';

// Codegraph (inspired by colbymchenry/codegraph)
export {
  buildCodeGraph,
  collectSourceFiles,
  parseCodeFile,
  queryCodeGraph,
  languageFor,
  invalidateCodeGraphCache,
  getCodeGraphRevision,
} from './modules/codegraph/index.js';
export type {
  CodeGraph,
  CodeFile,
  CodeSymbol,
  ImportEdge,
  CallEdge,
  QueryResult,
  BuildCodeGraphOptions,
  CodeLanguage,
} from './modules/codegraph/index.js';

// Smart Cache (exact / partial / semantic; Redis backend)
export { SmartCache } from './modules/smart-cache/index.js';
export type { SmartCacheOptions, CacheMetrics } from './modules/smart-cache/index.js';
export {
  MemoryBackend,
  RedisBackend,
  FileBackend,
  createCacheBackend,
  exactKey,
  normalizePrompt,
} from './modules/smart-cache/backends.js';
export type { CacheBackend } from './modules/smart-cache/backends.js';
export {
  LexicalEmbedding,
  RemoteEmbedding,
  OnnxEmbeddingProvider,
  createEmbeddingProvider,
  cosineSimilarity,
} from './modules/smart-cache/embeddings.js';
export { ONNX_EMBEDDING_DIM } from './modules/smart-cache/onnxEmbedding.js';
export type { EmbeddingProvider } from './modules/smart-cache/embeddings.js';

// Tool Loop (agentic function calling)
export {
  ToolLoop,
  ToolError,
  parseToolArguments,
  StepDebugger,
  globalStepDebugger,
} from './modules/tool-loop/index.js';
export type {
  ToolRegistry,
  ToolExecutor,
  ToolLoopOptions,
  ToolLoopRunOptions,
  ToolLoopResult,
  StepAction,
  StepDecision,
  ToolBreakpoint,
} from './modules/tool-loop/index.js';
export {
  createWorkspaceTools,
  WORKSPACE_TOOL_DEFINITIONS,
  extractCodeSkeleton,
} from './modules/tools/workspaceTools.js';
export { findSymbolInContent, type LocatedSymbol } from './modules/tools/symbolReader.js';
export {
  createLazyMcpGateway,
  LAZY_MCP_TOOL_DEFINITIONS,
  type LazyMcpOptions,
} from './modules/mcp-client/lazyGateway.js';
export { WorktreeSquadManager, type WorktreeInfo } from './modules/squads/worktreeSquad.js';
export {
  UnifiedWireClient,
  createUnifiedWireClient,
  type UnifiedProviderKind,
  type UnifiedWireClientOptions,
} from './modules/handoff/unifiedWireClient.js';
export type { WorkspaceToolsOptions } from './modules/tools/workspaceTools.js';
export {
  generateImage,
  parseDimensions,
  dalle3Dimensions,
  wrapRasterInSvg,
  generateMockSvg,
  IMAGE_PROVIDERS,
} from './modules/tools/mediaTools.js';
export type {
  GenerateImageOptions,
  GenerateImageResult,
  ImageProviderOption,
  ImageModelOption,
} from './modules/tools/mediaTools.js';
export { fetchImageModelsFromProvider } from './modules/handoff/models.js';
export type {
  DiscoveredImageModel,
  ProviderImageCatalog,
  FetchImageModelsOptions,
} from './modules/handoff/models.js';
export { resolveInsideWorkspace } from './modules/tools/paths.js';
export {
  BrowserSessionManager,
  validateBrowserUrl,
  findBrowserExecutable,
  type CdpTransport,
  type BrowserDiagnostics,
  type BrowserActionArgs,
  type BrowserDriver,
  type BrowserDriverFactory,
  type BrowserFrame,
  type BrowserState,
  type BrowserSessionEvents,
} from './modules/tools/browserTool.js';
export { BlobStore, globalBlobStore } from './modules/tools/blobStore.js';
export type { BlobEntry } from './modules/tools/blobStore.js';

// Post-edit diagnostics (tsc --noEmit fed back to the model)
export {
  runDiagnostics,
  findNearestTsconfig,
  diagnosticsEnabledFromEnv,
} from './modules/tools/diagnostics.js';
export type { DiagnosticsOptions, DiagnosticsResult } from './modules/tools/diagnostics.js';

// Tool permissions (allow / ask / deny) + environment context injection
export {
  defaultPolicyForMode,
  resolveToolPermission,
  createPermissionCheck,
  applyPermissionOverrides,
  patternToRegExp,
  READ_TOOLS,
  WRITE_TOOLS,
  EXEC_TOOLS,
  MCP_GATEWAY_TOOLS,
} from './modules/tools/permissions.js';
export type {
  ToolPermissionAction,
  PermissionPolicy,
  BashRule,
  PermissionCheck,
} from './modules/tools/permissions.js';
export {
  buildEnvironmentContext,
  findProjectContextFiles,
  PROJECT_CONTEXT_FILES,
} from './modules/tools/context.js';
export type { ProjectContextFile } from './modules/tools/context.js';
export {
  buildStableEnvironmentContext,
  buildVolatileEnvironmentContext,
} from './modules/tools/context.js';

// Token-efficiency T1/T3: cache-aware prompt layout, read ledger, repo map, outline index
export {
  buildPromptLayout,
  hashPromptPart,
} from './modules/prompt-layout/index.js';
export type { PromptLayer, PromptLayout, PromptLayoutLayerInfo } from './modules/prompt-layout/index.js';
export {
  ReadLedger,
  hashFileContent,
  summarizeChangedRegions,
} from './modules/workspace-context/readLedger.js';
export type {
  ReadLedgerStats,
  LedgerEntry,
  DeliveredRange,
  RecordedRange,
  ReadPlan,
} from './modules/workspace-context/readLedger.js';
export { buildRepoMap } from './modules/workspace-context/repoMap.js';
export type { RepoMapOptions, RepoMapResult } from './modules/workspace-context/repoMap.js';
export { RepoMapSession } from './modules/workspace-context/repoMapSession.js';
export type {
  RepoMapSessionOptions,
  RepoMapSessionState,
} from './modules/workspace-context/repoMapSession.js';
export {
  OutlineIndex,
  getOutlineIndex,
  resetOutlineIndex,
  clearOutlineIndexCache,
  defaultCacheDir,
} from './modules/workspace-context/outlineIndex.js';
export {
  getTokenCacheStats,
  resetTokenCache,
} from './token/tokenizer.js';
export type { TokenCacheStats } from './token/tokenizer.js';
export type {
  OutlineIndexOptions,
  OutlineRecord,
  OutlineIndexStats,
} from './modules/workspace-context/outlineIndex.js';

// Skills harness (Claude Code style SKILL.md discovery + lazy loading)
export {
  discoverSkills,
  loadSkill,
  skillsContextBlock,
  parseSkillFrontmatter,
  SKILL_DIRS,
  globalSkillsDir,
  builtinSkillsDir,
  listSkillAssets,
  setSkillEnabled,
  createSkill,
  matchSkillTriggers,
  triggeredSkillsBlock,
  // Gallery & Installer
  CURATED_GALLERY_SKILLS,
  installFromGallery,
  installFromRawContent,
  installFromUrl,
  installFromPath,
  resolveGitHubRawUrl,
  uninstallSkill,
  resolveSkillTargetDir,
  validateSkillName,
  // Credits & Attributions
  getCredits,
  parseAttributionsMarkdown,
} from './modules/skills/index.js';
export type {
  SkillInfo,
  SkillMetadata,
  SkillSource,
  SkillFrontmatter,
  GallerySkill,
  SkillCategory,
  SkillTarget,
  InstallSkillSourceType,
  InstallSkillOptions,
  InstallResult,
  CreditRecord,
  CreditsManifest,
} from './modules/skills/index.js';
// Secret protection (local vault + scanner)
export { scanSecrets, hasSecrets, shannonEntropy } from './modules/security/secretScanner.js';
export type { SecretMatch } from './modules/security/secretScanner.js';
export {
  classifyEndpoint,
  sanitizeOutbound,
  SecretLeakError,
  type EndpointClassification,
  type SanitizeOptions,
} from './modules/security/outboundGuard.js';
export {
  SecretVault,
  globalSecretVault,
  secretToken,
  tokenizeSecrets,
  resolveSecrets,
} from './modules/security/secretVault.js';
export type { TokenizeResult } from './modules/security/secretVault.js';
export {
  isNativePqSupported,
  generatePqId,
  pqWorkspaceTag,
  pqContentHash,
  createPqSessionAuthority,
  type PqSessionAuthority,
} from './modules/security/pqIds.js';

// Token-aware conversation history & automatic model-aware compaction
export {
  budgetConversationHistory,
  buildAutonomousCompaction,
  renderConversationForSummary,
  DEFAULT_HISTORY_BUDGET,
  getHistoryBudget,
  DEFAULT_MAX_HISTORY_TURNS,
  getMaxHistoryTurns,
} from './history.js';
export type { ConversationTurn, HistoryBudgetOptions, HistoryBudgetResult } from './history.js';
export {
  autoCompactHistory,
  compactToolLoopMessages,
  compactToolLoopMessagesV2,
  computeCompactionThreshold,
  DEFAULT_COMPACTION_RATIO,
  DEFAULT_CONTEXT_RESERVE_TOKENS,
  type AutoCompactHistoryOptions,
  type ToolLoopCompactResult,
  type ToolLoopCompactV2Options,
} from './modules/compaction/compactor.js';
export {
  CHECKPOINT_MARKER,
  emptyCheckpoint,
  renderCheckpoint,
  parseCheckpoint,
  mergeCheckpoints,
  fillEmptySections,
  deriveCheckpointFromSteps,
} from './modules/compaction/checkpoint.js';
export type { AnchorCheckpoint, AnchorFile, BlobSink } from './modules/compaction/checkpoint.js';

// TUI session persistence (save / restore / clear / named sessions)
export {
  sessionFilePath,
  removeLegacySessionFile,
  namedSessionPath,
  listSessions,
  clearNamedSession,
  saveSession,
  loadSession,
  loadSessionFile,
  clearSession,
  modeFilePath,
  loadMode,
  saveMode,
  GENERAL_CHAT_WORKSPACE_KEY,
  generalChatSessionFilePath,
  chatModeFilePath,
  loadChatOnly,
  saveChatOnly,
} from './modules/sessions.js';
export type { SessionEntry, SessionFile, SessionInfo, SessionStats } from './modules/sessions.js';

// Tool-edit undo/redo snapshots (write_file / edit_file / apply_patch)
export {
  captureFile,
  pushEdit,
  undoLast,
  redoLast,
  undoDepth,
  redoDepth,
  getRecordedEdits,
} from './modules/undo.js';
export type { FileState, UndoEdit, UndoResult } from './modules/undo.js';

// LSP client (language-server code intelligence)
export {
  getLspClient,
  closeLspClients,
  LanguageServerClient,
  formatLspLocations,
  hoverText,
  languageIdFor,
} from './modules/lsp/index.js';
export type { LspClient } from './modules/lsp/index.js';

// Webhook integrations (notify external endpoints about pipeline events)
export { parseWebhookConfigs, fireWebhooks, WEBHOOK_EVENTS } from './modules/webhooks.js';
export type { WebhookConfig, WebhookResult, WebhookEvent } from './modules/webhooks.js';

// MCP client (consume MCP servers as agent tools)
export {
  parseMcpServerConfigs,
  connectMcpServers,
  mcpToolName,
  mcpResultToString,
} from './modules/mcp-client/index.js';
export type {
  McpServerConfig,
  McpToolsBundle,
  McpConnection,
  McpConnector,
} from './modules/mcp-client/index.js';

// Auto Handoff (OpenRouter / OpenAI / Anthropic / Vercel / Cloudflare / Together / OpenCode providers)
export { OpenRouterClient, OpenRouterError } from './modules/handoff/openRouter.js';
export type {
  OpenRouterClientOptions,
  OpenRouterCompleteOptions,
} from './modules/handoff/openRouter.js';
export { OpenAiClient } from './modules/handoff/openAi.js';
export type { OpenAiClientOptions } from './modules/handoff/openAi.js';
export { AnthropicClient } from './modules/handoff/anthropic.js';
export type { AnthropicClientOptions } from './modules/handoff/anthropic.js';
export { VercelClient } from './modules/handoff/vercel.js';
export type { VercelClientOptions } from './modules/handoff/vercel.js';
export { CloudflareClient } from './modules/handoff/cloudflare.js';
export type { CloudflareClientOptions } from './modules/handoff/cloudflare.js';
export { TogetherClient } from './modules/handoff/together.js';
export type { TogetherClientOptions } from './modules/handoff/together.js';
export {
  ChatCompletionsAdapter,
  MessagesAdapter,
  ResponsesAdapter,
  type ProtocolAdapter,
} from './modules/handoff/protocols/index.js';
export {
  OpenCodeClient,
  fetchOpenCodeUsage,
  fetchOpenCodeProviderNames,
  parseOpenCodeProviderNames,
  resolveOpenCodePlan,
  clearOpenCodePlanCache,
} from './modules/handoff/openCode.js';
export type {
  OpenCodeClientOptions,
  OpenCodeUsageInfo,
  OpenCodePlanResult,
  OpenCodeProviderNames,
} from './modules/handoff/openCode.js';
export { ProviderError, mockCompletion } from './modules/handoff/provider.js';
export type { ProviderClient, ProviderCompleteOptions } from './modules/handoff/provider.js';
export { HandoffManager } from './modules/handoff/index.js';
export type { HandoffManagerOptions, HandoffResult } from './modules/handoff/index.js';

// Branding
export {
  BRAND,
  BRAND_SLUG,
  VERSION,
  BANNER_ART,
  LOGO_GRID,
  getBanner,
  getColoredBanner,
} from './branding.js';

// --- Composition layer ------------------------------------------------------

export { refinePrompt, truncateToBudget } from './refine.js';
export type { RefineOptions } from './refine.js';
export {
  inputSavingsPercent,
  defaultSavingsBreakdown,
  sumSavingsBreakdowns,
  optimisticSavingsTotal,
  optimisticSavingsPercent,
  calculateSessionEfficiency,
} from './savings.js';
export { getTokenizer, countTokens } from './token/tokenizer.js';
export type { Tokenizer } from './token/tokenizer.js';

// Pipeline
export {
  Pipeline,
  DEFAULT_MAX_OUTPUT_TOKENS,
  MIN_MAX_OUTPUT_TOKENS,
  DEFAULT_MAX_TOOL_ITERATIONS,
  getMaxOutputTokens,
  getMaxToolIterations,
} from './pipeline.js';
export type { PipelineOptions, AskOptions } from './pipeline.js';

// Auto Update Manager + rules override store
export { UpdateManager } from './update/updateManager.js';
export type {
  UpdateManagerOptions,
  CheckResult,
  ModuleUpdateInfo,
  NpmUpdateInfo,
  RemoteRegistry,
} from './update/updateManager.js';
// The fs-backed override reader must be installed before any module loads
// its rules, so Node callers get override support (browsers simply skip it).
export { installOverrideReader } from './modules/overridesNode.js';
export {
  loadRulesSync,
  clearRulesCache,
  currentRevision,
  setOverrideReader,
} from './modules/overrides.js';
export { overrideDir, readOverrideSync, writeOverrideSync } from './modules/overridesNode.js';

// User env file (API-key storage)
export {
  userEnvPath,
  parseEnvFile,
  readUserEnv,
  loadUserEnvIntoProcess,
  serializeEnvFile,
  writeUserEnv,
  deleteUserEnvKeys,
} from './env.js';

// Config + types
export {
  loadConfig,
  isLocalUrl,
  modelSupportsThinking,
  getThinkingLevel,
  modelSupportsTools,
  fetchRemoteModels,
  DEFAULT_OPENROUTER_MODELS,
  DEFAULT_OPENAI_MODELS,
  DEFAULT_ANTHROPIC_MODELS,
  DEFAULT_OLLAMA_MODELS,
  DEFAULT_LMSTUDIO_MODELS,
  DEFAULT_LOCAL_MODELS,
  DEFAULT_LLAMACPP_MODELS,
  DEFAULT_VERCEL_MODELS,
  DEFAULT_CLOUDFLARE_MODELS,
  DEFAULT_TOGETHER_MODELS,
  DEFAULT_OPENCODE_MODELS,
} from './config.js';
export * as llamacpp from './modules/llamacpp/index.js';
export * as hybrid from './modules/hybrid/index.js';
export {
  fetchProviderModels,
  detectOpenCodeSubscription,
  clearSubscriptionCache,
} from './modules/handoff/models.js';
export type { FetchModelsOptions } from './modules/handoff/models.js';
export {
  providerDisplayName,
  inferModelDeveloper,
  modelSupportsImagesByFamily,
  parseRate,
  makeModelPricing,
  localModelPricing,
  legacyPricing,
  withModelMetadata,
  buildRuntimeIdentityPrompt,
  type RuntimeIdentityInput,
} from './modules/handoff/modelMetadata.js';
export { resolveFileContext, type ResolveContextResult } from './contextResolver.js';
export type { AppConfig, CompletionProvider } from './config.js';
export type {
  Usage,
  ImageAttachment,
  ChatMessage,
  ToolDefinition,
  ToolCall,
  ModelSpec,
  ModelPricing,
  ModelPricingSource,
  ModelTier,
  ThinkingLevel,
  CompletionResult,
  HandoffOptions,
  RefineResult,
  InputSavings,
  SavingsBreakdown,
  StrategyResult,
  CacheHitKind,
  CacheLookupResult,
  CacheEntry,
  AskResult,
  PipelineEvent,
  ExecutionTopology,
} from './types.js';

import {
  createUnifiedWireClient,
  type UnifiedProviderKind,
} from './modules/handoff/unifiedWireClient.js';

function registerConfiguredSecrets(cfg: AppConfig): void {
  if (cfg.opencodeApiKey) globalSecretVault.registerKnownSecret('OPENCODE_API_KEY', cfg.opencodeApiKey);
  if (cfg.openRouterApiKey) globalSecretVault.registerKnownSecret('OPENROUTER_API_KEY', cfg.openRouterApiKey);
  if (cfg.openaiApiKey) globalSecretVault.registerKnownSecret('OPENAI_API_KEY', cfg.openaiApiKey);
  if (cfg.anthropicApiKey) globalSecretVault.registerKnownSecret('ANTHROPIC_API_KEY', cfg.anthropicApiKey);
  if (cfg.vercelApiKey) globalSecretVault.registerKnownSecret('VERCEL_API_KEY', cfg.vercelApiKey);
  if (cfg.cloudflareApiKey) globalSecretVault.registerKnownSecret('CLOUDFLARE_API_KEY', cfg.cloudflareApiKey);
  if (cfg.togetherApiKey) globalSecretVault.registerKnownSecret('TOGETHER_API_KEY', cfg.togetherApiKey);
}

/** Builds a fully-wired engine from the environment. */
export function createEngine(config: AppConfig) {
  installOverrideReader();
  let currentConfig = config;

  // Register configured provider keys into SecretVault as exact known secrets
  registerConfiguredSecrets(currentConfig);

  const cacheBackend = createCacheBackend({
    redisUrl: currentConfig.redisUrl,
    redisClusterUrls: currentConfig.redisClusterUrls,
    cacheDir: currentConfig.cacheDir,
  });
  const embedding = createEmbeddingProvider(currentConfig.embedding);
  const cache = new SmartCache({
    backend: cacheBackend,
    ttlSeconds: currentConfig.cacheTtlSeconds,
    embedding,
    // Semantic (embedding similarity) hits are opt-in: embedding on every
    // lookup/store has a cost, so the engine enables the layer only when the
    // operator asks for it (the spec documents the default as off).
    semanticEnabled: process.env.MUGIL_IDE_SEMANTIC_CACHE === '1',
    // Scope cached answers to the workspace directory so the same question in
    // two different projects never serves the other project's answer. Resolve
    // the directory per operation: workspace switching calls process.chdir().
    namespace: () => process.cwd(),
  });
  let client = createClient(currentConfig);
  const handoff = new HandoffManager({
    client,
    models: currentConfig.models,
    secretPolicy: currentConfig.secretPolicy,
    sensitivePolicy: currentConfig.sensitivePolicy,
    localEndpointsPolicy: currentConfig.localEndpointsPolicy,
    providerV2: currentConfig.providerV2,
  });
  const pipeline = new Pipeline({
    cache,
    handoff,
    tokenBudget: currentConfig.tokenBudget,
  });

  const engine = {
    cache,
    handoff,
    pipeline,
    get client() {
      return client;
    },
    get config() {
      return currentConfig;
    },
    backend: cacheBackend,
    reconfigure(newConfig: AppConfig) {
      currentConfig = newConfig;
      registerConfiguredSecrets(newConfig);
      client = createClient(newConfig);
      handoff.setClient(client);
      handoff.setModels(newConfig.models);
      handoff.setSecretPolicy(newConfig.secretPolicy);
      handoff.setSensitivePolicy(newConfig.sensitivePolicy);
      handoff.setLocalEndpointsPolicy(newConfig.localEndpointsPolicy);
      handoff.setProviderV2(newConfig.providerV2);
      pipeline.tokenBudget = newConfig.tokenBudget;
      return engine;
    },
  };

  return engine;
}

export type Engine = ReturnType<typeof createEngine>;

/** Picks the completion client for the configured provider. */
function createClient(config: AppConfig): ProviderClient {
  if (config.providerV2) {
    if (config.provider === 'opencode') {
      return new OpenCodeClient({ apiKey: config.opencodeApiKey, baseUrl: config.opencodeBaseUrl });
    }
    if (config.provider === 'anthropic') {
      return new AnthropicClient({
        apiKey: config.anthropicApiKey,
        baseUrl: config.anthropicBaseUrl,
      });
    }
    if (config.provider === 'openrouter') {
      return new OpenRouterClient({
        apiKey: config.openRouterApiKey,
        baseUrl: config.openRouterBaseUrl,
      });
    }
    if (config.provider === 'cloudflare') {
      return new CloudflareClient({
        apiKey: config.cloudflareApiKey,
        accountId: config.cloudflareAccountId,
        gatewayId: config.cloudflareGatewayId,
        baseUrl: config.cloudflareBaseUrl,
      });
    }
    if (config.provider === 'together') {
      return new TogetherClient({
        apiKey: config.togetherApiKey,
        baseUrl: config.togetherBaseUrl,
      });
    }
    if (config.provider === 'vercel') {
      return new VercelClient({
        apiKey: config.vercelApiKey,
        baseUrl: config.vercelBaseUrl,
      });
    }
    if (config.provider === 'custom') {
      return new OpenAiClient({
        apiKey: config.customApiKey || 'custom',
        baseUrl: config.customBaseUrl || 'http://127.0.0.1:9/v1',
        providerName: 'custom',
      });
    }
    const kind = (config.provider === 'local' ? 'custom' : config.provider) as UnifiedProviderKind;
    const baseUrls: Partial<Record<string, string>> = {
      custom: config.customBaseUrl,
      llamacpp: config.llamacppBaseUrl,
      ollama: config.ollamaBaseUrl,
      lmstudio: config.lmstudioBaseUrl,
      local: config.localBaseUrl,
      openai: config.openaiBaseUrl,
      openrouter: config.openRouterBaseUrl,
      vercel: config.vercelBaseUrl,
      cloudflare: config.cloudflareBaseUrl,
      together: config.togetherBaseUrl,
    };
    const apiKeys: Partial<Record<string, string>> = {
      custom: config.customApiKey,
      openai: config.openaiApiKey,
      openrouter: config.openRouterApiKey,
      vercel: config.vercelApiKey,
      cloudflare: config.cloudflareApiKey,
      together: config.togetherApiKey,
      llamacpp: 'llamacpp',
      ollama: 'ollama',
      lmstudio: 'lm-studio',
      local: 'local',
    };
    try {
      return createUnifiedWireClient({
        provider: kind,
        apiKey: apiKeys[config.provider],
        baseUrl: baseUrls[config.provider],
      });
    } catch {
      // fall through to legacy clients if provider is unknown to unified client
    }
  }

  // Legacy provider client v1 path
  if (config.provider === 'custom') {
    return new OpenAiClient({
      apiKey: config.customApiKey || 'custom',
      baseUrl: config.customBaseUrl || 'http://127.0.0.1:9/v1',
      providerName: 'custom',
    });
  }
  if (config.provider === 'llamacpp') {
    return new OpenAiClient({
      apiKey: 'llamacpp',
      baseUrl: config.llamacppBaseUrl || 'http://127.0.0.1:8080/v1',
      providerName: 'llamacpp',
    });
  }
  if (config.provider === 'ollama') {
    return new OpenAiClient({ apiKey: 'ollama', baseUrl: config.ollamaBaseUrl, providerName: 'ollama' });
  }
  if (config.provider === 'lmstudio') {
    return new OpenAiClient({ apiKey: 'lm-studio', baseUrl: config.lmstudioBaseUrl, providerName: 'lmstudio' });
  }
  if (config.provider === 'local') {
    return new OpenAiClient({ apiKey: 'local', baseUrl: config.localBaseUrl, providerName: 'local' });
  }
  if (config.provider === 'openai') {
    return new OpenAiClient({ apiKey: config.openaiApiKey, baseUrl: config.openaiBaseUrl, providerName: 'openai' });
  }
  if (config.provider === 'anthropic') {
    return new AnthropicClient({
      apiKey: config.anthropicApiKey,
      baseUrl: config.anthropicBaseUrl,
    });
  }
  if (config.provider === 'vercel') {
    return new VercelClient({ apiKey: config.vercelApiKey, baseUrl: config.vercelBaseUrl });
  }
  if (config.provider === 'cloudflare') {
    return new CloudflareClient({
      apiKey: config.cloudflareApiKey,
      accountId: config.cloudflareAccountId,
      gatewayId: config.cloudflareGatewayId,
      baseUrl: config.cloudflareBaseUrl,
    });
  }
  if (config.provider === 'together') {
    return new TogetherClient({ apiKey: config.togetherApiKey, baseUrl: config.togetherBaseUrl });
  }
  if (config.provider === 'opencode') {
    return new OpenCodeClient({ apiKey: config.opencodeApiKey, baseUrl: config.opencodeBaseUrl });
  }
  return new OpenRouterClient({
    apiKey: config.openRouterApiKey,
    baseUrl: config.openRouterBaseUrl,
  });
}
