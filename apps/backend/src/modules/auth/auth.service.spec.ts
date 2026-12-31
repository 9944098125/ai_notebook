import { HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Response } from 'express';
import { Types, type Model } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import type { MailSender } from '../../integrations/mail/mail.service';
import type { UserDocument } from '../users/schemas/user.schema';
import type { UsersService } from '../users/users.service';
import {
  CSRF_HEADER_NAME,
  CSRF_TOKEN_COOKIE,
  GENERIC_FORGOT_PASSWORD_MESSAGE,
  GENERIC_INVALID_CREDENTIALS_MESSAGE,
  REFRESH_TOKEN_COOKIE,
} from './auth.constants';
import type { AuthenticatedRequest } from './auth.types';
import { AuthService } from './auth.service';
import type { CsrfGuard } from './guards/csrf.guard';
import type { PasswordResetToken } from './schemas/password-reset-token.schema';
import type { CookieService } from './services/cookie.service';
import type { PasswordService } from './services/password.service';
import type { SessionService } from './services/session.service';
import type { TokenService } from './services/token.service';
import { hashToken } from './utils/auth-normalization.util';

function makeUserDoc(overrides: Partial<Record<string, unknown>> = {}): UserDocument {
  const now = new Date();
  return {
    _id: new Types.ObjectId('676f1c2e9f8e4a0012345678'),
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: 'aarav@example.com',
    normalizedEmail: 'aarav@example.com',
    countryCode: '+91',
    phone: '9876543210',
    normalizedPhone: '+919876543210',
    passwordHash: 'hashed-password',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as unknown as UserDocument;
}

function makeReq(overrides: Partial<AuthenticatedRequest> = {}): AuthenticatedRequest {
  return {
    headers: { 'user-agent': 'JestTestAgent/1.0' },
    cookies: {},
    socket: { remoteAddress: '127.0.0.1' },
    ...overrides,
  } as unknown as AuthenticatedRequest;
}

function createHarness() {
  const userDoc = makeUserDoc();
  const usersService = {
    createUser: jest.fn().mockResolvedValue(userDoc),
    findByEmailForAuth: jest.fn().mockResolvedValue(userDoc),
    findByPhoneForAuth: jest.fn().mockResolvedValue(userDoc),
    findByEmailSafe: jest.fn().mockResolvedValue(userDoc),
    findByIdSafe: jest.fn().mockResolvedValue(userDoc),
    updateLastLogin: jest.fn().mockResolvedValue(undefined),
    updatePasswordHash: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<UsersService>;

  const passwordService = {
    hash: jest.fn().mockResolvedValue('bcrypt-hash-new'),
    verify: jest.fn().mockResolvedValue(true),
    verifyDummy: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<PasswordService>;

  const tokenService = {
    accessTtlMs: 1800_000,
    refreshTtlMs: 604800_000,
    signAccessToken: jest.fn().mockReturnValue('access-jwt'),
    signRefreshToken: jest.fn().mockReturnValue('refresh-jwt'),
    verifyAccessToken: jest
      .fn()
      .mockReturnValue({ sub: userDoc._id.toString(), sid: 'sess-1', type: 'access' }),
    verifyRefreshToken: jest
      .fn()
      .mockReturnValue({ sub: userDoc._id.toString(), sid: 'sess-1', type: 'refresh' }),
    generateOpaqueToken: jest.fn().mockReturnValue('opaque-random-token'),
  } as unknown as jest.Mocked<TokenService>;

  const cookieService = {
    setAuthCookies: jest.fn(),
    clearAuthCookies: jest.fn(),
  } as unknown as jest.Mocked<CookieService>;

  const sessionService = {
    generateSessionId: jest.fn().mockReturnValue('sess-1'),
    createSession: jest.fn().mockResolvedValue(undefined),
    findActiveBySessionId: jest.fn().mockResolvedValue({
      sessionId: 'sess-1',
      userId: userDoc._id,
      csrfTokenHash: hashToken('valid-csrf'),
      rememberMe: false,
    }),
    rotateRefreshToken: jest.fn().mockResolvedValue({ status: 'rotated' }),
    revokeSessionById: jest.fn().mockResolvedValue(true),
    revokeUserSession: jest.fn().mockResolvedValue(true),
    revokeAllUserSessions: jest.fn().mockResolvedValue(2),
    listActiveUserSessions: jest.fn().mockResolvedValue([
      {
        sessionId: 'sess-1',
        createdAt: new Date(),
        lastUsedAt: new Date(),
        expiresAt: new Date(Date.now() + 60_000),
        userAgent: 'TestBrowser',
        ipAddress: '127.0.0.1',
        rememberMe: false,
      },
    ]),
  } as unknown as jest.Mocked<SessionService>;

  const csrfGuard = { validateOrigin: jest.fn() } as unknown as jest.Mocked<CsrfGuard>;

  const configService = {
    getOrThrow: jest.fn().mockReturnValue('http://localhost:3000'),
    get: jest.fn().mockReturnValue(false),
  } as unknown as ConfigService;

  const resetTokenModel = {
    updateMany: jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockResolvedValue({ modifiedCount: 0 }) }),
    create: jest.fn().mockResolvedValue(undefined),
    findOneAndUpdate: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue({ userId: userDoc._id }),
    }),
  } as unknown as Model<PasswordResetToken>;

  const mailSender = {
    sendPasswordResetEmail: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<MailSender>;

  const service = new AuthService(
    usersService,
    passwordService,
    tokenService,
    cookieService,
    sessionService,
    csrfGuard,
    configService,
    resetTokenModel,
    mailSender,
  );

  const res = {} as Response;

  return {
    service,
    usersService,
    passwordService,
    tokenService,
    cookieService,
    sessionService,
    resetTokenModel,
    mailSender,
    res,
    userDoc,
  };
}

describe('AuthService', () => {
  it('registers a new user, hashes password, creates session, and returns safe DTO', async () => {
    const h = createHarness();
    const result = await h.service.register(
      {
        firstName: 'Aarav',
        lastName: 'Sharma',
        email: '  Aarav@Example.com ',
        countryCode: '+91',
        phone: '98765 43210',
        password: 'StrongP@ss1',
        confirmPassword: 'StrongP@ss1',
      },
      makeReq(),
      h.res,
    );

    expect(h.passwordService.hash).toHaveBeenCalledWith('StrongP@ss1');
    expect(h.usersService.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        normalizedEmail: 'aarav@example.com',
        countryCode: '+91',
        phone: '9876543210',
        normalizedPhone: '+919876543210',
      }),
    );
    expect(h.sessionService.createSession).toHaveBeenCalledTimes(1);
    expect(h.cookieService.setAuthCookies).toHaveBeenCalledTimes(1);
    expect(result.user).not.toHaveProperty('passwordHash');
    expect(result.sessionId).toBe('sess-1');
  });

  it('rejects registration when passwords do not match or phone is invalid', async () => {
    const h = createHarness();
    await expect(
      h.service.register(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'a@example.com',
          countryCode: '+91',
          phone: '9876543210',
          password: 'StrongP@ss1',
          confirmPassword: 'DifferentP@ss1',
        },
        makeReq(),
        h.res,
      ),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await expect(
      h.service.register(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'a@example.com',
          countryCode: '+91',
          phone: '12',
          password: 'StrongP@ss1',
          confirmPassword: 'StrongP@ss1',
        },
        makeReq(),
        h.res,
      ),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('propagates duplicate email conflict from UsersService', async () => {
    const h = createHarness();
    h.usersService.createUser.mockRejectedValueOnce(
      new AppException(ApiErrorCode.DUPLICATE_RESOURCE, 'Duplicate email', HttpStatus.CONFLICT),
    );

    await expect(
      h.service.register(
        {
          firstName: 'A',
          lastName: 'B',
          email: 'aarav@example.com',
          countryCode: '+91',
          phone: '9876543210',
          password: 'StrongP@ss1',
          confirmPassword: 'StrongP@ss1',
        },
        makeReq(),
        h.res,
      ),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('logs in using email identifier, countryCode+phone pair, or legacy phone identifier', async () => {
    const h = createHarness();
    await h.service.login(
      { identifier: 'AARAV@example.com', password: 'StrongP@ss1' },
      makeReq(),
      h.res,
    );
    expect(h.usersService.findByEmailForAuth).toHaveBeenCalledWith('aarav@example.com');

    await h.service.login(
      { countryCode: '+91', phone: '98765 43210', password: 'StrongP@ss1' },
      makeReq(),
      h.res,
    );
    expect(h.usersService.findByPhoneForAuth).toHaveBeenCalledWith('+919876543210');

    await h.service.login(
      { identifier: '+91 98765 43210', password: 'StrongP@ss1' },
      makeReq(),
      h.res,
    );
    expect(h.usersService.findByPhoneForAuth).toHaveBeenCalledTimes(2);

    await expect(
      h.service.login({ phone: '9876543210', password: 'StrongP@ss1' }, makeReq(), h.res),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('returns identical generic error for unknown user and wrong password and calls dummy verify', async () => {
    const h = createHarness();
    h.usersService.findByEmailForAuth.mockResolvedValueOnce(null);

    await expect(
      h.service.login({ identifier: 'missing@example.com', password: 'wrong' }, makeReq(), h.res),
    ).rejects.toThrow(GENERIC_INVALID_CREDENTIALS_MESSAGE);
    expect(h.passwordService.verifyDummy).toHaveBeenCalledWith('wrong');

    h.passwordService.verify.mockResolvedValueOnce(false);
    await expect(
      h.service.login({ identifier: 'aarav@example.com', password: 'wrong' }, makeReq(), h.res),
    ).rejects.toThrow(GENERIC_INVALID_CREDENTIALS_MESSAGE);
  });

  it('rotates tokens on refresh and revokes cookies when reuse is detected', async () => {
    const h = createHarness();
    const req = makeReq({
      headers: { [CSRF_HEADER_NAME]: 'valid-csrf' },
      cookies: { [REFRESH_TOKEN_COOKIE]: 'old-refresh', [CSRF_TOKEN_COOKIE]: 'valid-csrf' },
    });

    await h.service.refresh(req, h.res);
    expect(h.sessionService.rotateRefreshToken).toHaveBeenCalledTimes(1);
    expect(h.cookieService.setAuthCookies).toHaveBeenCalledTimes(1);

    h.sessionService.rotateRefreshToken.mockResolvedValueOnce({ status: 'reuse_detected' });
    await expect(h.service.refresh(req, h.res)).rejects.toMatchObject({
      status: HttpStatus.UNAUTHORIZED,
    });
    expect(h.cookieService.clearAuthCookies).toHaveBeenCalled();
  });

  it('handles repeated logout calls safely and clears cookies', async () => {
    const h = createHarness();
    const result = await h.service.logout(makeReq({ cookies: {} }), h.res);
    expect(result.message).toMatch(/logged out/i);
    expect(h.cookieService.clearAuthCookies).toHaveBeenCalledTimes(1);
  });

  it('lists active sessions and enforces ownership on individual revocation', async () => {
    const h = createHarness();
    const list = await h.service.listSessions(h.userDoc._id.toString(), 'sess-1');
    expect(list[0]?.isCurrent).toBe(true);

    h.sessionService.revokeUserSession.mockResolvedValueOnce(false);
    await expect(
      h.service.revokeSession(h.userDoc._id.toString(), 'other-users-sess', 'sess-1', h.res),
    ).rejects.toMatchObject({ status: HttpStatus.NOT_FOUND });

    const allRes = await h.service.revokeAllSessions(
      h.userDoc._id.toString(),
      'sess-1',
      false,
      h.res,
    );
    expect(allRes.revokedCount).toBe(2);
    expect(h.cookieService.clearAuthCookies).toHaveBeenCalled();
  });

  it('returns identical generic forgot-password response and sends reset email only for active users', async () => {
    const h = createHarness();
    const existingRes = await h.service.forgotPassword({ email: 'aarav@example.com' });
    expect(existingRes.message).toBe(GENERIC_FORGOT_PASSWORD_MESSAGE);
    expect(h.mailSender.sendPasswordResetEmail).toHaveBeenCalledTimes(1);

    h.usersService.findByEmailSafe.mockResolvedValueOnce(null);
    const missingRes = await h.service.forgotPassword({ email: 'unknown@example.com' });
    expect(missingRes.message).toBe(GENERIC_FORGOT_PASSWORD_MESSAGE);
    expect(h.mailSender.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
  });

  it('resets password atomically and revokes all user sessions', async () => {
    const h = createHarness();
    await h.service.resetPassword(
      { token: 'reset-tok', password: 'NewStrongP@ss2', confirmPassword: 'NewStrongP@ss2' },
      h.res,
    );
    expect(h.usersService.updatePasswordHash).toHaveBeenCalledWith(
      h.userDoc._id.toString(),
      'bcrypt-hash-new',
    );
    expect(h.sessionService.revokeAllUserSessions).toHaveBeenCalledWith(
      h.userDoc._id.toString(),
      'password_reset',
    );
    expect(h.cookieService.clearAuthCookies).toHaveBeenCalled();

    (h.resetTokenModel.findOneAndUpdate as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(null),
    });
    await expect(
      h.service.resetPassword(
        {
          token: 'reused-or-expired',
          password: 'NewStrongP@ss2',
          confirmPassword: 'NewStrongP@ss2',
        },
        h.res,
      ),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });
});
