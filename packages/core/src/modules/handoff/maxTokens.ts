/**
 * Anthropic `max_tokens` defaults
 * ================================
 * The Messages API requires a concrete `max_tokens`, so an "unlimited" output
 * budget still needs a number. Prefer the catalog's per-model output ceiling;
 * otherwise infer it from the model id, erring low: an over-large value is a
 * hard 400 from the API, while a lower one only shortens a single reply.
 */

/** Resolves the `max_tokens` default for an Anthropic-family model. */
export function defaultAnthropicMaxTokens(
  model: string,
  catalogMaxOutputTokens?: number,
): number {
  if (
    typeof catalogMaxOutputTokens === 'number' &&
    Number.isFinite(catalogMaxOutputTokens) &&
    catalogMaxOutputTokens > 0
  ) {
    return Math.floor(catalogMaxOutputTokens);
  }

  const id = model.toLowerCase();
  // Claude 3.5 family: 8,192 output tokens.
  if (/3[.-]5/.test(id)) return 8192;
  // Claude 4.x Haiku: 8,192 output tokens.
  if (/haiku-4/.test(id)) return 8192;
  // Claude 3.7 and 4.x Opus/Sonnet: 32,768 fits inside every model's ceiling.
  if (/3[.-]7|claude-4|(?:opus|sonnet)-4/.test(id)) return 32_768;
  // Claude 3 (original), 2.x, and unknown ids: the conservative 4,096 floor.
  return 4096;
}
