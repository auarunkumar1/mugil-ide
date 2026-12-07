/**
 * Minimal Anthropic Messages-API client. System messages are sent in the
 * `system` field (Anthropic has no system role); `max_tokens` is required.
 * Without an API key it runs in mock mode so the pipeline is exercisable
 * offline.
 */
import type { ChatMessage, CompletionResult, ToolCall, ToolDefinition } from '../../types.js';
import { countTokens } from '../../token/tokenizer.js';
import {
  canonicalizeJson,
  estimateMessagesTokens,
  mockCompletion,
  ProviderError,
  requestSignal,
  type ProviderClient,
  type ProviderCompleteOptions,
} from './provider.js';
import { defaultAnthropicMaxTokens } from './maxTokens.js';
import { parseAnthropicSse, type StreamedCompletion, type StreamHandlers } from './stream.js';
import { sanitizeOutbound } from '../security/outboundGuard.js';

export interface AnthropicClientOptions {
  apiKey?: string;
  baseUrl?: string;
  headers?: Record<string, string>;
}

interface AnthropicResponse {
  model?: string;
  content?: Array<{
    type?: string;
    text?: string;
    thinking?: string;
    id?: string;
    name?: string;
    input?: unknown;
  }>;
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    cache_read_input_tokens?: number;
    cache_creation_input_tokens?: number;
  };
  stop_reason?: string;
}

/**
 * Neutral ChatMessage[] -> Anthropic wire messages. Each tool result becomes
 * its own user message with a single tool_result block (Anthropic forbids
 * merging tool_results); assistant tool calls become tool_use content blocks.
 */
function toAnthropicMessages(
  messages: ChatMessage[],
): Array<{ role: 'user' | 'assistant'; content: string | Array<Record<string, unknown>> }> {
  const out: Array<{
    role: 'user' | 'assistant';
    content: string | Array<Record<string, unknown>>;
  }> = [];
  for (const m of messages) {
    if (m.role === 'system') continue; // handled via top-level `system` field
    if (m.role === 'tool') {
      out.push({
        role: 'user',
        content: [{ type: 'tool_result', tool_use_id: m.toolCallId!, content: m.content }],
      });
      continue;
    }
    if (m.role === 'assistant' && m.toolCalls && m.toolCalls.length > 0) {
      const blocks: Array<Record<string, unknown>> = [];
      if (m.content) blocks.push({ type: 'text', text: m.content });
      for (const call of m.toolCalls) {
        let input: unknown = {};
        try {
          input = JSON.parse(call.arguments);
        } catch {
          input = {};
        }
        blocks.push({ type: 'tool_use', id: call.id, name: call.name, input });
      }
      out.push({ role: 'assistant', content: blocks });
      continue;
    }
    const content = m.images?.length
      ? [
          { type: 'text', text: m.content || '' },
          ...m.images.map((image) => ({
            type: 'image',
            source: { type: 'base64', media_type: image.mime, data: image.data },
          })),
        ]
      : m.content;
    out.push({ role: m.role === 'assistant' ? 'assistant' : 'user', content });
  }
  return out;
}

export class AnthropicClient implements ProviderClient {
  private readonly apiKey?: string;
  private readonly baseUrl: string;
  private readonly extraHeaders?: Record<string, string>;
  readonly mock: boolean;

  constructor(options: AnthropicClientOptions = {}) {
    this.apiKey = options.apiKey;
    this.baseUrl = options.baseUrl ?? 'https://api.anthropic.com';
    this.extraHeaders = options.headers;
    this.mock = !this.apiKey;
  }

  /** System block, `max_tokens`, thinking config and tools with cache breakpoints. */
  private buildBody(
    messages: ChatMessage[],
    options: ProviderCompleteOptions,
  ): Record<string, unknown> {
    const system = messages
      .filter((m) => m.role === 'system')
      .map((m) => m.content)
      .join('\n\n');
    let chat = toAnthropicMessages(messages);
    if (chat.length === 0) {
      chat = [{ role: 'user', content: system || 'hello' }];
    }

    const thinkingLevel = options.thinkingLevel;
    let thinkingConfig: { type: 'enabled'; budget_tokens: number } | undefined;
    const defaultMaxTokens = defaultAnthropicMaxTokens(
      options.model,
      options.maxOutputTokens,
    );
    let maxTokens =
      options.maxTokens !== undefined && Number.isFinite(options.maxTokens)
        ? options.maxTokens
        : defaultMaxTokens;
    let temperature = options.temperature;

    if (thinkingLevel && thinkingLevel !== 'off') {
      const budgetMap = { low: 1024, medium: 4096, high: 16384 };
      const budget = options.thinkingBudgetTokens ?? budgetMap[thinkingLevel] ?? 2048;
      thinkingConfig = { type: 'enabled', budget_tokens: budget };
      maxTokens = Math.max(maxTokens, budget + 1024);
      temperature = undefined; // Anthropic requires temperature=1 or omitted with thinking
    }

    const systemBlocks: Array<{
      type: 'text';
      text: string;
      cache_control?: { type: 'ephemeral' };
    }> = [];
    if (system.trim().length > 0) {
      systemBlocks.push({
        type: 'text',
        text: system,
        cache_control: { type: 'ephemeral' },
      });
    }

    const body: Record<string, unknown> = {
      model: options.model,
      max_tokens: maxTokens,
      system: systemBlocks.length > 0 ? systemBlocks : undefined,
      messages: chat,
      temperature,
      thinking: thinkingConfig,
    };
    if (options.tools && options.tools.length > 0) {
      const stableTools = [...options.tools].sort((a, b) => a.name.localeCompare(b.name));
      body.tools = stableTools.map((t: ToolDefinition, idx: number) => {
        const toolDef: Record<string, unknown> = {
          name: t.name,
          description: t.description,
          input_schema: canonicalizeJson(t.parameters),
        };
        // Place cache breakpoint on the final tool to cache the full tools bundle
        if (idx === stableTools.length - 1) {
          toolDef.cache_control = { type: 'ephemeral' };
        }
        return toolDef;
      });
    }
    return body;
  }

  /**
   * Streaming variant of `complete()`. Anthropic reports usage in
   * `message_start` / `message_delta`, so no `stream_options` is sent — it would
   * be rejected as an unknown field.
   */
  async stream(
    messages: ChatMessage[],
    options: ProviderCompleteOptions,
    handlers: StreamHandlers = {},
  ): Promise<CompletionResult> {
    if (this.mock) {
      const result = mockCompletion(messages, options, 'ANTHROPIC_API_KEY');
      if (result.content.length > 0) handlers.onDelta?.(result.content);
      if (result.thinking && result.thinking.length > 0) handlers.onThinking?.(result.thinking);
      return result;
    }
    const requestBody = sanitizeOutbound(
      { ...this.buildBody(messages, options), stream: true },
      {
        destinationUrl: `${this.baseUrl}/v1/messages`,
        expectedProviderKey: this.apiKey,
      },
    );
    const res = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey!,
        'anthropic-version': '2023-06-01',
        ...this.extraHeaders,
      },
      body: JSON.stringify(requestBody),
      signal: requestSignal(options),
    });
    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      throw new ProviderError(
        `Anthropic ${res.status} ${res.statusText}: ${(await res.text()).slice(0, 300)}`,
        res.status,
        retryable,
      );
    }
    if (!res.body)
      throw new ProviderError('Anthropic returned no body to stream', res.status, true);
    const streamed = await parseAnthropicSse(res.body, handlers);
    return this.finalize(messages, options, streamed);
  }

  /** Turns aggregated stream output into the standard CompletionResult shape. */
  private finalize(
    messages: ChatMessage[],
    options: ProviderCompleteOptions,
    streamed: StreamedCompletion,
  ): CompletionResult {
    let content = streamed.content;
    const thinking = streamed.thinking;
    // Thinking-only replies (max_tokens exhausted mid-reasoning) contain no
    // text block; surface the reasoning rather than a blank response.
    if (
      content.trim().length === 0 &&
      streamed.toolCalls.length === 0 &&
      thinking.trim().length > 0
    ) {
      content = thinking;
    }
    const promptTokens =
      streamed.usage?.promptTokens ?? estimateMessagesTokens(messages, options.tools);
    const completionTokens = streamed.usage?.completionTokens ?? countTokens(content);
    return {
      provider: 'anthropic',
      model: streamed.model ?? options.model,
      content,
      usage: {
        promptTokens,
        completionTokens,
        totalTokens: streamed.usage?.totalTokens ?? promptTokens + completionTokens,
        ...(streamed.usage?.cachedTokens !== undefined
          ? { cachedTokens: streamed.usage.cachedTokens }
          : {}),
        ...(streamed.usage?.cacheWriteTokens !== undefined
          ? { cacheWriteTokens: streamed.usage.cacheWriteTokens }
          : {}),
      },
      finishReason: streamed.finishReason,
      toolCalls: streamed.toolCalls.length > 0 ? streamed.toolCalls : undefined,
      thinking: thinking.length > 0 ? thinking : undefined,
    };
  }

  async complete(
    messages: ChatMessage[],
    options: ProviderCompleteOptions,
  ): Promise<CompletionResult> {
    if (this.mock) return mockCompletion(messages, options, 'ANTHROPIC_API_KEY');
    const requestBody = sanitizeOutbound(this.buildBody(messages, options), {
      destinationUrl: `${this.baseUrl}/v1/messages`,
      expectedProviderKey: this.apiKey,
    });
    const res = await fetch(`${this.baseUrl}/v1/messages`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': this.apiKey!,
        'anthropic-version': '2023-06-01',
        ...this.extraHeaders,
      },
      body: JSON.stringify(requestBody),
      signal: requestSignal(options),
    });

    if (!res.ok) {
      const retryable = res.status === 429 || res.status >= 500;
      throw new ProviderError(
        `Anthropic ${res.status} ${res.statusText}: ${(await res.text()).slice(0, 300)}`,
        res.status,
        retryable,
      );
    }

    const data = (await res.json()) as AnthropicResponse;
    const blocks = data.content ?? [];
    let content = blocks
      .filter((block) => block.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text!)
      .join('');
    const thinking = blocks
      .filter((block) => block.type === 'thinking' && typeof block.thinking === 'string')
      .map((block) => block.thinking!)
      .join('');
    const toolCalls: ToolCall[] = blocks
      .filter(
        (b) => b.type === 'tool_use' && typeof b.id === 'string' && typeof b.name === 'string',
      )
      .map((b) => ({ id: b.id!, name: b.name!, arguments: JSON.stringify(b.input ?? {}) }));
    // Thinking-only replies (max_tokens exhausted mid-reasoning) contain no
    // text block; surface the reasoning rather than a blank response.
    if (content.trim().length === 0 && toolCalls.length === 0 && thinking.trim().length > 0) {
      content = thinking;
    }
    const promptTokens =
      data.usage?.input_tokens ?? estimateMessagesTokens(messages, options.tools);
    const completionTokens = data.usage?.output_tokens ?? countTokens(content);
    const cachedTokens = data.usage?.cache_read_input_tokens;
    const cacheWriteTokens = data.usage?.cache_creation_input_tokens;
    const usage = {
      promptTokens,
      completionTokens,
      totalTokens: promptTokens + completionTokens,
      ...(cachedTokens !== undefined ? { cachedTokens } : {}),
      ...(cacheWriteTokens !== undefined ? { cacheWriteTokens } : {}),
    };
    return {
      provider: 'anthropic',
      model: data.model ?? options.model,
      content,
      usage,
      finishReason: data.stop_reason,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      thinking: thinking.length > 0 ? thinking : undefined,
    };
  }
}
