import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { type Model, Types } from 'mongoose';

import { Session, type SessionDocument } from '../schemas/session.schema';
import { hashToken } from '../utils/auth-normalization.util';

export interface CreateSessionInput {
  userId: string;
  refreshToken: string;
  csrfToken: string;
  expiresAt: Date;
  rememberMe: boolean;
  userAgent?: string;
  ipAddress?: string;
}

export interface RotateSessionResult {
  status: 'rotated' | 'reuse_detected' | 'invalid';
  session?: SessionDocument;
}

@Injectable()
export class SessionService {
  constructor(@InjectModel(Session.name) private readonly sessionModel: Model<Session>) {}

  generateSessionId(): string {
    return randomUUID();
  }

  async createSession(sessionId: string, input: CreateSessionInput): Promise<SessionDocument> {
    const now = new Date();
    return this.sessionModel.create({
      sessionId,
      userId: new Types.ObjectId(input.userId),
      refreshTokenHash: hashToken(input.refreshToken),
      csrfTokenHash: hashToken(input.csrfToken),
      expiresAt: input.expiresAt,
      lastUsedAt: now,
      revokedAt: null,
      rememberMe: input.rememberMe,
      userAgent: input.userAgent,
      ipAddress: input.ipAddress,
    });
  }

  findActiveBySessionId(sessionId: string): Promise<SessionDocument | null> {
    return this.sessionModel
      .findOne({
        sessionId,
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .select('+refreshTokenHash +csrfTokenHash')
      .exec();
  }

  /**
   * Atomically rotates a refresh token for an active session.
   * If the session exists and is active but the presented refresh token hash
   * does not match, treats the attempt as token reuse and revokes the session.
   */
  async rotateRefreshToken(
    sessionId: string,
    presentedRefreshToken: string,
    nextRefreshToken: string,
    nextCsrfToken: string,
    nextExpiresAt: Date,
  ): Promise<RotateSessionResult> {
    const now = new Date();
    const presentedHash = hashToken(presentedRefreshToken);

    const updated = await this.sessionModel
      .findOneAndUpdate(
        {
          sessionId,
          refreshTokenHash: presentedHash,
          revokedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            refreshTokenHash: hashToken(nextRefreshToken),
            csrfTokenHash: hashToken(nextCsrfToken),
            lastUsedAt: now,
            expiresAt: nextExpiresAt,
          },
        },
        { new: true },
      )
      .exec();

    if (updated) {
      return { status: 'rotated', session: updated };
    }

    const existing = await this.sessionModel
      .findOne({ sessionId })
      .select('+refreshTokenHash')
      .exec();

    if (!existing) {
      return { status: 'invalid' };
    }

    if (existing.revokedAt !== null || existing.expiresAt <= now) {
      return { status: 'invalid' };
    }

    // Active session exists with a different current token hash -> reuse detected!
    await this.revokeSessionById(sessionId, 'refresh_token_reuse');
    return { status: 'reuse_detected' };
  }

  async revokeSessionById(sessionId: string, reason = 'logout'): Promise<boolean> {
    const result = await this.sessionModel
      .updateOne(
        { sessionId, revokedAt: null },
        { $set: { revokedAt: new Date(), revokedReason: reason } },
      )
      .exec();
    return result.modifiedCount > 0;
  }

  async revokeUserSession(
    userId: string,
    sessionId: string,
    reason = 'user_revoked',
  ): Promise<boolean> {
    const result = await this.sessionModel
      .updateOne(
        {
          sessionId,
          userId: new Types.ObjectId(userId),
          revokedAt: null,
        },
        { $set: { revokedAt: new Date(), revokedReason: reason } },
      )
      .exec();
    return result.modifiedCount > 0;
  }

  async revokeAllUserSessions(
    userId: string,
    reason = 'logout_all',
    exceptSessionId?: string,
  ): Promise<number> {
    const filter: Record<string, unknown> = {
      userId: new Types.ObjectId(userId),
      revokedAt: null,
    };
    if (exceptSessionId) {
      filter.sessionId = { $ne: exceptSessionId };
    }

    const result = await this.sessionModel
      .updateMany(filter, { $set: { revokedAt: new Date(), revokedReason: reason } })
      .exec();
    return result.modifiedCount;
  }

  listActiveUserSessions(userId: string): Promise<SessionDocument[]> {
    return this.sessionModel
      .find({
        userId: new Types.ObjectId(userId),
        revokedAt: null,
        expiresAt: { $gt: new Date() },
      })
      .sort({ lastUsedAt: -1 })
      .limit(50)
      .exec();
  }
}
