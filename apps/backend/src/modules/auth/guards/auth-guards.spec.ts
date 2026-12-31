import { ExecutionContext, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Response } from 'express';

import { ApiErrorCode } from '../../../common/exceptions/error-codes';
import type { UsersService } from '../../users/users.service';
import { ACCESS_TOKEN_COOKIE, CSRF_HEADER_NAME, CSRF_TOKEN_COOKIE } from '../auth.constants';
import type { AuthenticatedRequest } from '../auth.types';
import type { SessionService } from '../services/session.service';
import type { TokenService } from '../services/token.service';
import { hashToken } from '../utils/auth-normalization.util';
import { AuthGuard } from './auth.guard';
import { AuthRateLimitGuard } from './auth-rate-limit.guard';
import { CsrfGuard } from './csrf.guard';

function makeContext(
  req: Partial<AuthenticatedRequest>,
  res?: Partial<Response>,
): ExecutionContext {
  return {
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => res ?? { setHeader: jest.fn() },
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;
}

describe('AuthGuard', () => {
  it('rejects requests without an access cookie', async () => {
    const guard = new AuthGuard({} as TokenService, {} as SessionService, {} as UsersService);

    await expect(guard.canActivate(makeContext({ cookies: {} }))).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
    });
  });

  it('rejects requests when the session is revoked or missing', async () => {
    const tokenService = {
      verifyAccessToken: jest.fn().mockReturnValue({ sub: 'u1', sid: 's1', type: 'access' }),
    } as unknown as TokenService;
    const sessionService = {
      findActiveBySessionId: jest.fn().mockResolvedValue(null),
    } as unknown as SessionService;

    const guard = new AuthGuard(tokenService, sessionService, {} as UsersService);

    await expect(
      guard.canActivate(makeContext({ cookies: { [ACCESS_TOKEN_COOKIE]: 'tok' } })),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });
  });
});

describe('CsrfGuard', () => {
  const config = {
    getOrThrow: jest.fn((key: string) => {
      if (key === 'security.corsOrigins') return ['http://localhost:3000'];
      if (key === 'app.nodeEnv') return 'development';
      throw new Error(key);
    }),
  } as unknown as ConfigService;

  const guard = new CsrfGuard(config);

  it('allows safe GET requests without CSRF header', () => {
    expect(guard.canActivate(makeContext({ method: 'GET', headers: {}, cookies: {} }))).toBe(true);
  });

  it('rejects state-changing requests with missing or mismatched CSRF token', () => {
    expect(() =>
      guard.canActivate(
        makeContext({
          method: 'DELETE',
          headers: { origin: 'http://localhost:3000' },
          cookies: { [CSRF_TOKEN_COOKIE]: 'expected-token' },
        }),
      ),
    ).toThrow(/CSRF/);
  });

  it('rejects requests from unapproved origins', () => {
    expect(() =>
      guard.canActivate(
        makeContext({
          method: 'POST',
          headers: {
            origin: 'https://evil.example.com',
            [CSRF_HEADER_NAME]: 'tok',
          },
          cookies: { [CSRF_TOKEN_COOKIE]: 'tok' },
        }),
      ),
    ).toThrow(/origin/i);
  });

  it('accepts matching CSRF double-submit token bound to active session', () => {
    const token = 'valid-csrf-token-value';
    const result = guard.canActivate(
      makeContext({
        method: 'DELETE',
        headers: {
          origin: 'http://localhost:3000',
          [CSRF_HEADER_NAME]: token,
        },
        cookies: { [CSRF_TOKEN_COOKIE]: token },
        auth: {
          userId: 'u1',
          sessionId: 's1',
          user: {} as AuthenticatedRequest['auth'] extends { user: infer U } ? U : never,
          csrfTokenHash: hashToken(token),
        },
      }),
    );

    expect(result).toBe(true);
  });
});

describe('AuthRateLimitGuard', () => {
  it('throttles auth bucket after exceeding maxRequests', () => {
    const reflector = {
      getAllAndOverride: jest.fn().mockReturnValue('forgotPassword'),
    } as unknown as Reflector;
    const config = {
      get: jest.fn().mockReturnValue(false),
    } as unknown as ConfigService;

    const guard = new AuthRateLimitGuard(reflector, config);
    const req = { socket: { remoteAddress: '127.0.0.1' } } as unknown as AuthenticatedRequest;
    const setHeader = jest.fn();

    for (let i = 0; i < 5; i += 1) {
      expect(guard.canActivate(makeContext(req, { setHeader }))).toBe(true);
    }

    expect(() => guard.canActivate(makeContext(req, { setHeader }))).toThrow(
      expect.objectContaining({
        response: expect.objectContaining({ code: ApiErrorCode.RATE_LIMIT_EXCEEDED }),
      }),
    );
  });
});
