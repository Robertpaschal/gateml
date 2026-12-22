import { createHash } from 'crypto';

/**
 * Response-cache key for a chat completion, or null when the request is not
 * cacheable (streaming, or a non-zero temperature).
 *
 * The key is scoped to the customer: two customers sending identical
 * messages never share a cached answer, because a cached body can carry
 * whatever the first caller's prompt contained.
 */
export function buildResponseCacheKey(req: Record<string, unknown>, userId: string): string | null {
  // Never cache streaming responses — they're delivered as SSE, not JSON
  if (req.stream === true) return null;

  // Only cache deterministic requests (temperature 0 or not set)
  const temp = req.temperature as number | undefined | null;
  if (temp !== undefined && temp !== null && temp !== 0) return null;

  const fingerprint = JSON.stringify({
    model:      req.model,
    messages:   req.messages,
    max_tokens: req.max_tokens ?? null,
    top_p:      req.top_p ?? null,
    system:     req.system ?? null,
  });

  const hash = createHash('sha256').update(fingerprint).digest('hex');
  return `gateml:resp:v2:${userId}:${hash}`;
}
