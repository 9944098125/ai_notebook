import { CanActivate, ExecutionContext, HttpStatus, Injectable, SetMetadata } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

import { ApiErrorCode, AppException } from '../../../common/exceptions/error-codes';
import {
  InMemoryRateLimiter,
  resolveClientKey,
} from '../../../common/rate-limit/rate-limit.service';
import { AUTH_RATE_LIMITS } from '../auth.constants';

export type AuthRateLimitBucketName = keyof typeof AUTH_RATE_LIMITS;

export const AUTH_RATE_LIMIT_KEY = 'authRateLimitBucket';
export const AuthRateLimit = (bucket: AuthRateLimitBucketName) =>
  SetMetadata(AUTH_RATE_LIMIT_KEY, bucket);

@Injectable()
export class AuthRateLimitGuard implements CanActivate {
  private readonly limiters = new Map<AuthRateLimitBucketName, InMemoryRateLimiter>();
  private readonly trustProxy: boolean;

  constructor(
    private readonly reflector: Reflector,
    private readonly configService: ConfigService,
  ) {
    this.trustProxy = this.configService.get<boolean>('security.trustProxy') ?? false;
    for (const [name, cfg] of Object.entries(AUTH_RATE_LIMITS)) {
      this.limiters.set(
        name as AuthRateLimitBucketName,
        new InMemoryRateLimiter({ ttlMs: cfg.ttlMs, maxRequests: cfg.maxRequests }),
      );
    }
  }

  canActivate(context: ExecutionContext): boolean {
    const bucket = this.reflector.getAllAndOverride<AuthRateLimitBucketName | undefined>(
      AUTH_RATE_LIMIT_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!bucket) {
      return true;
    }

    const limiter = this.limiters.get(bucket);
    if (!limiter) {
      return true;
    }

    const req = context.switchToHttp().getRequest<Request>();
    const res = context.switchToHttp().getResponse<Response>();
    const clientKey = resolveClientKey(req, this.trustProxy);
    const decision = limiter.consume(`${bucket}:${clientKey}`);

    res.setHeader('X-RateLimit-Limit', String(decision.limit));
    res.setHeader('X-RateLimit-Remaining', String(decision.remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(decision.resetAt / 1000)));

    if (!decision.allowed) {
      res.setHeader('Retry-After', String(decision.retryAfterSeconds));
      throw new AppException(
        ApiErrorCode.RATE_LIMIT_EXCEEDED,
        'Too many authentication attempts. Please try again later.',
        HttpStatus.TOO_MANY_REQUESTS,
        'Too Many Requests',
      );
    }

    return true;
  }
}
