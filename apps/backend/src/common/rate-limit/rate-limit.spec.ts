import { HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';

import { ApiErrorCode } from '../exceptions/error-codes';
import { createRateLimitMiddleware } from './rate-limit.middleware';
import { InMemoryRateLimiter, resolveClientKey } from './rate-limit.service';

describe('InMemoryRateLimiter', () => {
  it('allows requests up to the configured limit and blocks excess requests', () => {
    const limiter = new InMemoryRateLimiter({ ttlMs: 1000, maxRequests: 2 });
    const now = 1_000_000;

    const first = limiter.consume('client-1', now);
    const second = limiter.consume('client-1', now + 10);
    const third = limiter.consume('client-1', now + 20);

    expect(first.allowed).toBe(true);
    expect(first.remaining).toBe(1);
    expect(second.allowed).toBe(true);
    expect(second.remaining).toBe(0);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it('resets after window expires and cleans up expired entries', () => {
    const limiter = new InMemoryRateLimiter({ ttlMs: 1000, maxRequests: 1 });
    const now = 1_000_000;

    expect(limiter.consume('client-a', now).allowed).toBe(true);
    expect(limiter.consume('client-a', now + 100).allowed).toBe(false);

    const removed = limiter.cleanupExpired(now + 1500);
    expect(removed).toBe(1);
    expect(limiter.size).toBe(0);
    expect(limiter.consume('client-a', now + 1500).allowed).toBe(true);
  });

  it('caps tracking entries and fails safe when capacity is saturated', () => {
    const limiter = new InMemoryRateLimiter({ ttlMs: 60_000, maxRequests: 5, maxEntries: 2 });
    const now = 1_000_000;

    expect(limiter.consume('c1', now).allowed).toBe(true);
    expect(limiter.consume('c2', now).allowed).toBe(true);
    const overflow = limiter.consume('c3', now);

    expect(overflow.allowed).toBe(false);
    expect(overflow.saturated).toBe(true);
    expect(limiter.size).toBe(2);
  });

  it('ignores forwarded headers when trustProxy is false', () => {
    const req = {
      ip: '203.0.113.99',
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as Request;

    expect(resolveClientKey(req, false)).toBe('127.0.0.1');
    expect(resolveClientKey(req, true)).toBe('203.0.113.99');
  });
});

describe('createRateLimitMiddleware', () => {
  const createRes = () => {
    const headers: Record<string, string> = {};
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const setHeader = jest.fn((key: string, value: string) => {
      headers[key] = value;
    });
    return {
      res: { setHeader, status } as unknown as Response,
      headers,
      status,
      json,
    };
  };

  it('sets rate-limit headers and returns 429 JSON error when exceeded', () => {
    const middleware = createRateLimitMiddleware({
      limiter: new InMemoryRateLimiter({ ttlMs: 60_000, maxRequests: 1 }),
      trustProxy: false,
      excludePaths: ['/api/health'],
    });
    const req = {
      originalUrl: '/api/items',
      url: '/api/items',
      socket: { remoteAddress: '127.0.0.1' },
      requestId: 'req-rate-1',
    } as unknown as Request;

    const first = createRes();
    const next1 = jest.fn();
    middleware(req, first.res, next1);
    expect(next1).toHaveBeenCalledTimes(1);
    expect(first.headers['X-RateLimit-Limit']).toBe('1');
    expect(first.headers['X-RateLimit-Remaining']).toBe('0');

    const second = createRes();
    const next2 = jest.fn();
    middleware(req, second.res, next2);
    expect(next2).not.toHaveBeenCalled();
    expect(second.status).toHaveBeenCalledWith(HttpStatus.TOO_MANY_REQUESTS);
    expect(second.headers['Retry-After']).toBeDefined();
    expect(second.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code: ApiErrorCode.RATE_LIMIT_EXCEEDED,
        requestId: 'req-rate-1',
      }),
    );
  });

  it('excludes configured paths such as health endpoints', () => {
    const middleware = createRateLimitMiddleware({
      limiter: new InMemoryRateLimiter({ ttlMs: 60_000, maxRequests: 0 }),
      trustProxy: false,
      excludePaths: ['/api/health'],
    });
    const req = {
      originalUrl: '/api/health/live',
      url: '/api/health/live',
      socket: { remoteAddress: '127.0.0.1' },
    } as unknown as Request;

    const { res } = createRes();
    const next = jest.fn();
    middleware(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
