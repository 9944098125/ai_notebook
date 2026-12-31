import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import type { Model } from 'mongoose';

import { ACCESS_TOKEN_COOKIE, CSRF_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from '../auth.constants';
import type { Session } from '../schemas/session.schema';
import { CookieService } from './cookie.service';
import { PasswordService } from './password.service';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

function createConfigMock(overrides: Record<string, unknown> = {}) {
  const values: Record<string, unknown> = {
    'auth.jwtAccessSecret': 'access-secret-for-unit-tests-123456',
    'auth.jwtRefreshSecret': 'refresh-secret-for-unit-tests-654321',
    'auth.jwtAccessExpiresIn': '30m',
    'auth.jwtRefreshExpiresIn': '7d',
    'auth.cookieDomain': 'localhost',
    'auth.cookieSecure': false,
    'auth.cookieSameSite': 'lax',
    ...overrides,
  };
  return {
    getOrThrow: jest.fn((key: string) => {
      if (!(key in values)) throw new Error(`Missing config: ${key}`);
      return values[key];
    }),
  } as unknown as ConfigService;
}

describe('PasswordService', () => {
  it('hashes passwords securely and verifies matches', async () => {
    const service = new PasswordService();
    const hash = await service.hash('StrongP@ss1');

    expect(hash).not.toBe('StrongP@ss1');
    expect(hash.startsWith('$2')).toBe(true);
    expect(await service.verify('StrongP@ss1', hash)).toBe(true);
    expect(await service.verify('WrongP@ss1', hash)).toBe(false);
  });
});

describe('TokenService', () => {
  it('signs and verifies distinct access and refresh tokens', () => {
    const service = new TokenService(createConfigMock());
    const access = service.signAccessToken('user-1', 'session-1');
    const refresh = service.signRefreshToken('user-1', 'session-1');

    expect(service.verifyAccessToken(access)?.sub).toBe('user-1');
    expect(service.verifyRefreshToken(refresh)?.sid).toBe('session-1');
    // Cross-type verification must fail.
    expect(service.verifyAccessToken(refresh)).toBeNull();
    expect(service.verifyRefreshToken(access)).toBeNull();
  });

  it('rejects tampered tokens', () => {
    const service = new TokenService(createConfigMock());
    expect(service.verifyAccessToken('not.a.jwt')).toBeNull();
  });
});

describe('CookieService', () => {
  it('sets HTTP-only auth cookies and readable CSRF cookie with expected attributes', () => {
    const service = new CookieService(createConfigMock({ 'auth.cookieSecure': true }));
    const cookie = jest.fn();
    const clearCookie = jest.fn();
    const setHeader = jest.fn();
    const res = { cookie, clearCookie, setHeader } as unknown as Response;

    service.setAuthCookies(res, {
      accessToken: 'acc',
      refreshToken: 'ref',
      csrfToken: 'csrf',
      accessMaxAgeMs: 1800_000,
      refreshMaxAgeMs: 604800_000,
      rememberMe: true,
    });

    expect(cookie).toHaveBeenCalledWith(
      ACCESS_TOKEN_COOKIE,
      'acc',
      expect.objectContaining({ httpOnly: true, secure: true, sameSite: 'lax', path: '/' }),
    );
    expect(cookie).toHaveBeenCalledWith(
      REFRESH_TOKEN_COOKIE,
      'ref',
      expect.objectContaining({
        httpOnly: true,
        secure: true,
        sameSite: 'lax',
        path: '/api/auth',
        maxAge: 604800_000,
      }),
    );
    expect(cookie).toHaveBeenCalledWith(
      CSRF_TOKEN_COOKIE,
      'csrf',
      expect.objectContaining({ httpOnly: false, secure: true, sameSite: 'lax', path: '/' }),
    );
    expect(setHeader).toHaveBeenCalledWith('X-CSRF-Token', 'csrf');

    service.clearAuthCookies(res);
    expect(clearCookie).toHaveBeenCalledTimes(3);
  });

  it('omits maxAge on refresh cookie when rememberMe is false', () => {
    const service = new CookieService(createConfigMock());
    const cookie = jest.fn();
    const setHeader = jest.fn();
    service.setAuthCookies({ cookie, setHeader } as unknown as Response, {
      accessToken: 'acc',
      refreshToken: 'ref',
      csrfToken: 'csrf',
      accessMaxAgeMs: 1800_000,
      refreshMaxAgeMs: 86400_000,
      rememberMe: false,
    });

    const refreshCall = cookie.mock.calls.find((call) => call[0] === REFRESH_TOKEN_COOKIE);
    expect(refreshCall?.[2]).not.toHaveProperty('maxAge');
  });
});

describe('SessionService', () => {
  it('detects refresh token reuse and revokes the active session', async () => {
    const updateOne = jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }) });
    const findOneAndUpdate = jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });
    const findOne = jest.fn().mockReturnValue({
      select: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue({
          sessionId: 'sess-1',
          revokedAt: null,
          expiresAt: new Date(Date.now() + 60_000),
          refreshTokenHash: 'different-current-hash',
        }),
      }),
    });

    const model = { findOneAndUpdate, findOne, updateOne } as unknown as Model<Session>;
    const service = new SessionService(model);

    const result = await service.rotateRefreshToken(
      'sess-1',
      'old-reused-token',
      'new-token',
      'new-csrf',
      new Date(Date.now() + 60_000),
    );

    expect(result.status).toBe('reuse_detected');
    expect(updateOne).toHaveBeenCalledWith(
      { sessionId: 'sess-1', revokedAt: null },
      expect.objectContaining({
        $set: expect.objectContaining({ revokedReason: 'refresh_token_reuse' }),
      }),
    );
  });
});
