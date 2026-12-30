/**
 * Provider definitions + key-masking helpers, shared by the `keys` CLI
 * command, `GET /api/keys`, the desktop Accounts & Keys manager and the Android
 * Files/Keys sheet.
 */
export interface ProviderDef {
  id: string;
  label: string;
  keyVar: string;
  baseVar?: string;
  url: string;
  custom?: boolean;
  /** Endpoint shown as a placeholder/hint; blank means the engine default. */
  defaultBaseUrl?: string;
  /** OpenAI-compatible endpoint that accepts any Base URL. */
  openaiCompatible?: boolean;
  /** True for local loopback/LAN providers that do not need a key. */
  local?: boolean;
}

export const PROVIDERS: ProviderDef[] = [
  {
    id: 'custom',
    label: 'Custom provider (OpenAI-compatible — any Base URL)',
    keyVar: 'CUSTOM_API_KEY',
    baseVar: 'CUSTOM_BASE_URL',
    url: 'https://api.example.com/v1',
    custom: true,
    openaiCompatible: true,
    defaultBaseUrl: 'https://api.example.com/v1',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter (200+ models, cheap fallback)',
    keyVar: 'OPENROUTER_API_KEY',
    baseVar: 'OPENROUTER_BASE_URL',
    url: 'https://openrouter.ai/keys',
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
  },
  {
    id: 'openai',
    label: 'OpenAI (GPT models)',
    keyVar: 'OPENAI_API_KEY',
    baseVar: 'OPENAI_BASE_URL',
    url: 'https://platform.openai.com/api-keys',
    defaultBaseUrl: 'https://api.openai.com/v1',
  },
  {
    id: 'anthropic',
    label: 'Anthropic (Claude models)',
    keyVar: 'ANTHROPIC_API_KEY',
    baseVar: 'ANTHROPIC_BASE_URL',
    url: 'https://console.anthropic.com/settings/keys',
    defaultBaseUrl: 'https://api.anthropic.com',
  },
  {
    id: 'opencode',
    label: 'OpenCode Go / Zen (DeepSeek, Claude, Qwen, Kimi, Free models)',
    keyVar: 'OPENCODE_API_KEY',
    baseVar: 'OPENCODE_BASE_URL',
    url: 'https://opencode.ai/console',
    defaultBaseUrl: 'https://opencode.ai/inference/go',
  },
  {
    id: 'vercel',
    label: 'Vercel AI Gateway (GPT, Claude, Gemini, DeepSeek)',
    keyVar: 'VERCEL_API_KEY',
    baseVar: 'VERCEL_BASE_URL',
    url: 'https://vercel.com/dashboard/ai-gateway/api-keys',
    defaultBaseUrl: 'https://ai-gateway.vercel.sh/v1',
  },
  {
    id: 'together',
    label: 'Together AI (Llama, DeepSeek, Qwen)',
    keyVar: 'TOGETHER_API_KEY',
    baseVar: 'TOGETHER_BASE_URL',
    url: 'https://api.together.xyz/settings/api-keys',
    defaultBaseUrl: 'https://api.together.xyz/v1',
  },
  {
    id: 'cloudflare',
    label: 'Cloudflare Workers AI (Llama, Qwen, DeepSeek)',
    keyVar: 'CLOUDFLARE_API_KEY',
    baseVar: 'CLOUDFLARE_BASE_URL',
    url: 'https://dash.cloudflare.com/profile/api-tokens',
    defaultBaseUrl: 'https://api.cloudflare.com/client/v4',
  },
  {
    id: 'ollama',
    label: 'Ollama (local or LAN endpoint — no key required)',
    keyVar: 'OLLAMA_BASE_URL',
    baseVar: 'OLLAMA_BASE_URL',
    url: 'https://ollama.com',
    custom: true,
    local: true,
    openaiCompatible: true,
    defaultBaseUrl: 'http://localhost:11434/v1',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (local or LAN endpoint — no key required)',
    keyVar: 'LMSTUDIO_BASE_URL',
    baseVar: 'LMSTUDIO_BASE_URL',
    url: 'https://lmstudio.ai',
    custom: true,
    local: true,
    openaiCompatible: true,
    defaultBaseUrl: 'http://localhost:1234/v1',
  },
  {
    id: 'llamacpp',
    label: 'llama.cpp server (local or LAN endpoint — no key required)',
    keyVar: 'LLAMACPP_BASE_URL',
    baseVar: 'LLAMACPP_BASE_URL',
    url: 'https://github.com/ggml-org/llama.cpp',
    custom: true,
    local: true,
    openaiCompatible: true,
    defaultBaseUrl: 'http://127.0.0.1:8080/v1',
  },
];

export function providerById(id: string): ProviderDef | undefined {
  return PROVIDERS.find((p) => p.id === id);
}

export function maskKey(k: string): string {
  if (!k) return '(not set)';
  if (k.length <= 8) return '****';
  return k.slice(0, 4) + '…' + k.slice(-4);
}
