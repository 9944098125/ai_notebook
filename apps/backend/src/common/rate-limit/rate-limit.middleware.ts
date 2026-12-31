import { HttpStatus } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

import type { RequestWithId } from '../decorators/request-id.decorator';
import { ApiErrorCode } from '../exceptions/error-codes';
import type { ApiErrorResponse } from '../types/api.types';
import { InMemoryRateLimiter, resolveClientKey } from './rate-limit.service';

export interface RateLimitMiddlewareConfig {
  limiter: InMemoryRateLimiter;
  trustProxy: boolean;
  excludePaths: string[];
}

export function createRateLimitMiddleware(config: RateLimitMiddlewareConfig) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const requestPath = (req.originalUrl ?? req.url).split('?')[0] ?? '/';
    const isExcluded = config.excludePaths.some(
      (prefix) => requestPath === prefix || requestPath.startsWith(`${prefix}/`),
    );

    if (isExcluded) {
      next();
      return;
    }

    const clientKey = resolveClientKey(req, config.trustProxy);
    const decision = config.limiter.consume(clientKey);

    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(decision.resetAt / 1000)));

    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      const payload: ApiErrorResponse = {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        code: ApiErrorCode.RATE_LIMIT_EXCEEDED,
        message: 'Too many requests. Please try again later.',
        error: 'Too Many Requests',
        requestId: (req as RequestWithId).requestId,
        timestamp: new Date().toISOString(),
        path: requestPath,
      };
      res.status(HttpStatus.TOO_MANY_REQUESTS).json(payload);
      return;
    }

    next();
  };
}
