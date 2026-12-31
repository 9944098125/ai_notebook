import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';
import type { Response } from 'express';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { resolveClientKey } from '../../common/rate-limit/rate-limit.service';
import { MAIL_SENDER, type MailSender } from '../../integrations/mail/mail.service';
import { toSafeUser } from '../users/dto/safe-user.dto';
import { UsersService } from '../users/users.service';
import {
  ACCESS_TOKEN_COOKIE,
  CSRF_HEADER_NAME,
  CSRF_TOKEN_COOKIE,
  GENERIC_FORGOT_PASSWORD_MESSAGE,
  GENERIC_INVALID_CREDENTIALS_MESSAGE,
  NON_REMEMBER_SESSION_TTL_MS,
  REFRESH_TOKEN_COOKIE,
  RESET_TOKEN_TTL_MINUTES,
  RESET_TOKEN_TTL_MS,
} from './auth.constants';
import type { AuthenticatedRequest } from './auth.types';
import type {
  AuthResponseDto,
  ForgotPasswordDto,
  LoginDto,
  MessageResponseDto,
  RegisterDto,
  ResetPasswordDto,
  RevokeSessionsResponseDto,
  SessionDto,
} from './dto/auth.dto';
import { CsrfGuard } from './guards/csrf.guard';
import { PasswordResetToken } from './schemas/password-reset-token.schema';
import { CookieService } from './services/cookie.service';
import { PasswordService } from './services/password.service';
import { SessionService } from './services/session.service';
import { TokenService } from './services/token.service';
import {
  detectLoginIdentifier,
  hashToken,
  isValidEmailFormat,
  normalizeEmail,
  normalizePhone,
  normalizePhonePair,
  safeEqualString,
  sanitizeUserAgent,
} from './utils/auth-normalization.util';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly frontendUrl: string;
  private readonly trustProxy: boolean;

  constructor(
    private readonly usersService: UsersService,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly cookieService: CookieService,
    private readonly sessionService: SessionService,
    private readonly csrfGuard: CsrfGuard,
    private readonly configService: ConfigService,
    @InjectModel(PasswordResetToken.name)
    private readonly resetTokenModel: Model<PasswordResetToken>,
    @Inject(MAIL_SENDER) private readonly mailSender: MailSender,
  ) {
    this.frontendUrl = this.configService.getOrThrow<string>('app.frontendUrl').replace(/\/+$/, '');
    this.trustProxy = this.configService.get<boolean>('security.trustProxy') ?? false;
  }

  async register(
    dto: RegisterDto,
    req: AuthenticatedRequest,
    res: Response,
  ): Promise<AuthResponseDto> {
    if (dto.password !== dto.confirmPassword) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Password and confirm password must match.',
        HttpStatus.BAD_REQUEST,
        'Bad Request',
      );
    }

    const normalizedEmail = normalizeEmail(dto.email);
    if (!isValidEmailFormat(normalizedEmail)) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please provide a valid email address.',
        HttpStatus.BAD_REQUEST,
        'Bad Request',
      );
    }

    const phonePair = normalizePhonePair(dto.countryCode, dto.phone);
    if (!phonePair) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please provide a valid country code and phone number (7-15 digits total).',
        HttpStatus.BAD_REQUEST,
        'Bad Request',
      );
    }

    const passwordHash = await this.passwordService.hash(dto.password);

    const user = await this.usersService.createUser({
      firstName: dto.firstName.trim(),
      lastName: dto.lastName.trim(),
      email: dto.email.trim(),
      normalizedEmail,
      countryCode: phonePair.countryCode,
      phone: phonePair.phone,
      normalizedPhone: phonePair.normalizedPhone,
      passwordHash,
      bio: dto.bio?.trim() || undefined,
      profession: dto.profession?.trim() || undefined,
      avatar: dto.avatar?.trim() || undefined,
    });

    const sessionId = await this.issueSessionAndCookies(user._id.toString(), req, res, false);
    return {
      user: toSafeUser(user),
      sessionId,
    };
  }

  async login(dto: LoginDto, req: AuthenticatedRequest, res: Response): Promise<AuthResponseDto> {
    const rawIdentifier = dto.identifier?.trim() ?? '';
    const hasPhonePair = Boolean(dto.countryCode?.trim() || dto.phone?.trim());

    let user = null;
    if (hasPhonePair) {
      const pair = normalizePhonePair(dto.countryCode ?? '', dto.phone ?? '');
      if (!pair) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Please provide both a valid country code and phone number.',
          HttpStatus.BAD_REQUEST,
          'Bad Request',
        );
      }
      user = await this.usersService.findByPhoneForAuth(pair.normalizedPhone);
    } else if (rawIdentifier) {
      const kind = detectLoginIdentifier(rawIdentifier);
      if (kind === 'email') {
        const normalized = normalizeEmail(rawIdentifier);
        if (isValidEmailFormat(normalized)) {
          user = await this.usersService.findByEmailForAuth(normalized);
        }
      } else {
        const normalized = normalizePhone(rawIdentifier);
        if (normalized) {
          user = await this.usersService.findByPhoneForAuth(normalized);
        }
      }
    } else {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Provide your email address or country code and phone number.',
        HttpStatus.BAD_REQUEST,
        'Bad Request',
      );
    }

    if (!user || user.status !== 'active') {
      await this.passwordService.verifyDummy(dto.password);
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        GENERIC_INVALID_CREDENTIALS_MESSAGE,
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    const isMatch = await this.passwordService.verify(dto.password, user.passwordHash);
    if (!isMatch) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        GENERIC_INVALID_CREDENTIALS_MESSAGE,
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    await this.usersService.updateLastLogin(user._id.toString());
    const rememberMe = Boolean(dto.rememberMe);
    const sessionId = await this.issueSessionAndCookies(user._id.toString(), req, res, rememberMe);

    const refreshedUser = (await this.usersService.findByIdSafe(user._id.toString())) ?? user;
    return {
      user: toSafeUser(refreshedUser),
      sessionId,
    };
  }

  async refresh(req: AuthenticatedRequest, res: Response): Promise<AuthResponseDto> {
    this.csrfGuard.validateOrigin(req.headers.origin);

    const refreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE];
    if (!refreshToken || typeof refreshToken !== 'string') {
      this.cookieService.clearAuthCookies(res);
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Refresh token is missing.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    const payload = this.tokenService.verifyRefreshToken(refreshToken);
    if (!payload) {
      this.cookieService.clearAuthCookies(res);
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Invalid or expired refresh token.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    const activeSession = await this.sessionService.findActiveBySessionId(payload.sid);
    if (activeSession && activeSession.userId.toString() === payload.sub) {
      this.assertCsrfMatchesSession(req, activeSession.csrfTokenHash);
    }

    const user = await this.usersService.findByIdSafe(payload.sub);
    if (!user || user.status !== 'active') {
      await this.sessionService.revokeSessionById(payload.sid, 'user_unavailable');
      this.cookieService.clearAuthCookies(res);
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Account is unavailable.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    const rememberMe = activeSession?.rememberMe ?? false;
    const refreshTtlMs = rememberMe
      ? this.tokenService.refreshTtlMs
      : Math.min(this.tokenService.refreshTtlMs, NON_REMEMBER_SESSION_TTL_MS);

    const nextAccessToken = this.tokenService.signAccessToken(payload.sub, payload.sid);
    const nextRefreshToken = this.tokenService.signRefreshToken(
      payload.sub,
      payload.sid,
      refreshTtlMs,
    );
    const nextCsrfToken = this.tokenService.generateOpaqueToken();
    const nextExpiresAt = new Date(Date.now() + refreshTtlMs);

    const rotation = await this.sessionService.rotateRefreshToken(
      payload.sid,
      refreshToken,
      nextRefreshToken,
      nextCsrfToken,
      nextExpiresAt,
    );

    if (rotation.status === 'reuse_detected') {
      this.logger.warn(`Refresh token reuse detected; session revoked (sessionId=${payload.sid})`);
      this.cookieService.clearAuthCookies(res);
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Session invalidated due to token reuse. Please sign in again.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    if (rotation.status !== 'rotated') {
      this.cookieService.clearAuthCookies(res);
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Session is invalid or has expired.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    this.cookieService.setAuthCookies(res, {
      accessToken: nextAccessToken,
      refreshToken: nextRefreshToken,
      csrfToken: nextCsrfToken,
      accessMaxAgeMs: this.tokenService.accessTtlMs,
      refreshMaxAgeMs: refreshTtlMs,
      rememberMe,
    });

    return {
      user: toSafeUser(user),
      sessionId: payload.sid,
    };
  }

  async logout(req: AuthenticatedRequest, res: Response): Promise<MessageResponseDto> {
    this.csrfGuard.validateOrigin(req.headers.origin);

    const accessToken = req.cookies?.[ACCESS_TOKEN_COOKIE];
    const refreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE];

    const accessPayload =
      typeof accessToken === 'string' ? this.tokenService.verifyAccessToken(accessToken) : null;
    const refreshPayload =
      typeof refreshToken === 'string' ? this.tokenService.verifyRefreshToken(refreshToken) : null;

    const sessionId = accessPayload?.sid ?? refreshPayload?.sid;
    if (sessionId) {
      const activeSession = await this.sessionService.findActiveBySessionId(sessionId);
      if (activeSession) {
        this.assertCsrfMatchesSession(req, activeSession.csrfTokenHash);
        await this.sessionService.revokeSessionById(sessionId, 'logout');
      }
    }

    this.cookieService.clearAuthCookies(res);
    return { message: 'Logged out successfully.' };
  }

  async listSessions(userId: string, currentSessionId: string): Promise<SessionDto[]> {
    const sessions = await this.sessionService.listActiveUserSessions(userId);
    return sessions.map((session) => ({
      sessionId: session.sessionId,
      isCurrent: session.sessionId === currentSessionId,
      createdAt: session.createdAt.toISOString(),
      lastUsedAt: session.lastUsedAt.toISOString(),
      expiresAt: session.expiresAt.toISOString(),
      userAgent: session.userAgent,
      ipAddress: session.ipAddress,
      rememberMe: session.rememberMe,
    }));
  }

  async revokeSession(
    userId: string,
    targetSessionId: string,
    currentSessionId: string,
    res: Response,
  ): Promise<MessageResponseDto> {
    const revoked = await this.sessionService.revokeUserSession(
      userId,
      targetSessionId,
      'user_revoked',
    );
    if (!revoked) {
      throw new AppException(
        ApiErrorCode.NOT_FOUND,
        'Active session not found.',
        HttpStatus.NOT_FOUND,
        'Not Found',
      );
    }

    if (targetSessionId === currentSessionId) {
      this.cookieService.clearAuthCookies(res);
    }

    return { message: 'Session revoked successfully.' };
  }

  async revokeAllSessions(
    userId: string,
    currentSessionId: string,
    keepCurrent: boolean,
    res: Response,
  ): Promise<RevokeSessionsResponseDto> {
    const revokedCount = await this.sessionService.revokeAllUserSessions(
      userId,
      keepCurrent ? 'revoke_other_sessions' : 'revoke_all_sessions',
      keepCurrent ? currentSessionId : undefined,
    );

    if (!keepCurrent) {
      this.cookieService.clearAuthCookies(res);
    }

    return {
      message: keepCurrent
        ? 'All other sessions have been revoked.'
        : 'All sessions have been revoked.',
      revokedCount,
    };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    const normalizedEmail = normalizeEmail(dto.email);
    const user = await this.usersService.findByEmailSafe(normalizedEmail);

    if (user && user.status === 'active') {
      const now = new Date();
      // Invalidate previous unused reset tokens for this user so only the latest link is valid.
      await this.resetTokenModel
        .updateMany({ userId: user._id, usedAt: null }, { $set: { usedAt: now } })
        .exec();

      const rawToken = this.tokenService.generateOpaqueToken();
      await this.resetTokenModel.create({
        userId: user._id,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS),
        usedAt: null,
      });

      const resetUrl = `${this.frontendUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
      try {
        await this.mailSender.sendPasswordResetEmail({
          to: user.email,
          firstName: user.firstName,
          resetUrl,
          expiresInMinutes: RESET_TOKEN_TTL_MINUTES,
        });
      } catch (error: unknown) {
        const errorName = error instanceof Error ? error.name : 'MailError';
        this.logger.error(`Failed to send password reset email (${errorName}).`);
      }
    }

    return { message: GENERIC_FORGOT_PASSWORD_MESSAGE };
  }

  async resetPassword(dto: ResetPasswordDto, res: Response): Promise<MessageResponseDto> {
    if (dto.password !== dto.confirmPassword) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Password and confirm password must match.',
        HttpStatus.BAD_REQUEST,
        'Bad Request',
      );
    }

    const now = new Date();
    const tokenHash = hashToken(dto.token.trim());

    // Atomic single-use token claim prevents concurrent reuse of the same reset link.
    const claimed = await this.resetTokenModel
      .findOneAndUpdate(
        {
          tokenHash,
          usedAt: null,
          expiresAt: { $gt: now },
        },
        { $set: { usedAt: now } },
        { new: true },
      )
      .exec();

    if (!claimed) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'This password reset link is invalid or has expired.',
        HttpStatus.BAD_REQUEST,
        'Bad Request',
      );
    }

    const userId = claimed.userId.toString();
    const newPasswordHash = await this.passwordService.hash(dto.password);
    await this.usersService.updatePasswordHash(userId, newPasswordHash);
    await this.sessionService.revokeAllUserSessions(userId, 'password_reset');
    this.cookieService.clearAuthCookies(res);

    return { message: 'Password reset successfully. Please sign in with your new password.' };
  }

  private async issueSessionAndCookies(
    userId: string,
    req: AuthenticatedRequest,
    res: Response,
    rememberMe: boolean,
  ): Promise<string> {
    const sessionId = this.sessionService.generateSessionId();
    const refreshTtlMs = rememberMe
      ? this.tokenService.refreshTtlMs
      : Math.min(this.tokenService.refreshTtlMs, NON_REMEMBER_SESSION_TTL_MS);

    const accessToken = this.tokenService.signAccessToken(userId, sessionId);
    const refreshToken = this.tokenService.signRefreshToken(userId, sessionId, refreshTtlMs);
    const csrfToken = this.tokenService.generateOpaqueToken();

    await this.sessionService.createSession(sessionId, {
      userId,
      refreshToken,
      csrfToken,
      expiresAt: new Date(Date.now() + refreshTtlMs),
      rememberMe,
      userAgent: sanitizeUserAgent(req.headers['user-agent']),
      ipAddress: resolveClientKey(req, this.trustProxy),
    });

    this.cookieService.setAuthCookies(res, {
      accessToken,
      refreshToken,
      csrfToken,
      accessMaxAgeMs: this.tokenService.accessTtlMs,
      refreshMaxAgeMs: refreshTtlMs,
      rememberMe,
    });

    return sessionId;
  }

  private assertCsrfMatchesSession(req: AuthenticatedRequest, expectedHash: string): void {
    const headerRaw = req.headers[CSRF_HEADER_NAME];
    const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
    const cookieToken = req.cookies?.[CSRF_TOKEN_COOKIE];

    if (
      typeof headerToken !== 'string' ||
      !headerToken.trim() ||
      typeof cookieToken !== 'string' ||
      !cookieToken.trim() ||
      !safeEqualString(headerToken, cookieToken) ||
      !safeEqualString(hashToken(headerToken), expectedHash)
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Invalid or missing CSRF token.',
        HttpStatus.FORBIDDEN,
        'Forbidden',
      );
    }
  }
}
