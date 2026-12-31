import type { Request } from 'express';

export interface RateLimitOptions {
  ttlMs: number;
  maxRequests: number;
  maxEntries?: number;
}

export interface RateLimitDecision {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number;
  retryAfterSeconds: number;
  saturated: boolean;
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

export const DEFAULT_MAX_RATE_LIMIT_ENTRIES = 10_000;

/**
 * Safe client IP extraction. Ignores `X-Forwarded-For` unless proxy trust is
 * explicitly enabled on the Express application.
 */
export function resolveClientKey(req: Request, trustProxy: boolean): string {
  if (trustProxy) {
    return req.ip || req.socket?.remoteAddress || 'unknown';
  }
  return req.socket?.remoteAddress || req.ip || 'unknown';
}

/**
 * Bounded, single-instance in-memory fixed-window rate limiter.
 *
 * Limitations: State is local to one Node.js process and resets on restart.
 * Multi-instance production deployments should migrate this behind Redis.
 */
export class InMemoryRateLimiter {
  private readonly buckets = new Map<string, RateLimitBucket>();
  private readonly ttlMs: number;
  private readonly maxRequests: number;
  private readonly maxEntries: number;

  constructor(options: RateLimitOptions) {
    this.ttlMs = options.ttlMs;
    this.maxRequests = options.maxRequests;
    this.maxEntries = options.maxEntries ?? DEFAULT_MAX_RATE_LIMIT_ENTRIES;
  }

  consume(clientKey: string, now = Date.now()): RateLimitDecision {
    const existing = this.buckets.get(clientKey);

    if (existing && existing.resetAt > now) {
      existing.count += 1;
      const allowed = existing.count <= this.maxRequests;
      const remaining = Math.max(0, this.maxRequests - existing.count);
      const retryAfterSeconds = allowed
        ? 0
        : Math.max(1, Math.ceil((existing.resetAt - now) / 1000));

      return {
        allowed,
        limit: this.maxRequests,
        remaining,
        resetAt: existing.resetAt,
        retryAfterSeconds,
        saturated: false,
      };
    }

    if (existing && existing.resetAt <= now) {
      this.buckets.delete(clientKey);
    }

    if (this.buckets.size >= this.maxEntries) {
      this.cleanupExpired(now);
    }

    // Fail-safe under memory saturation: reject new untracked keys rather than
    // allowing unbounded growth or evicting active throttled keys.
    if (this.buckets.size >= this.maxEntries) {
      const retryAfterSeconds = Math.max(1, Math.ceil(this.ttlMs / 1000));
      return {
        allowed: false,
        limit: this.maxRequests,
        remaining: 0,
        resetAt: now + this.ttlMs,
        retryAfterSeconds,
        saturated: true,
      };
    }

    const resetAt = now + this.ttlMs;
    this.buckets.set(clientKey, { count: 1, resetAt });

    return {
      allowed: true,
      limit: this.maxRequests,
      remaining: Math.max(0, this.maxRequests - 1),
      resetAt,
      retryAfterSeconds: 0,
      saturated: false,
    };
  }

  cleanupExpired(now = Date.now()): number {
    let removed = 0;
    for (const [key, bucket] of this.buckets.entries()) {
      if (bucket.resetAt <= now) {
        this.buckets.delete(key);
        removed += 1;
      }
    }
    return removed;
  }

  get size(): number {
    return this.buckets.size;
  }
}
