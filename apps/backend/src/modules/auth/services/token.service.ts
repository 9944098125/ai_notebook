import { randomBytes, randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import jwt, { type SignOptions } from 'jsonwebtoken';

import { JWT_ALGORITHM, JWT_AUDIENCE, JWT_ISSUER } from '../auth.constants';
import type { AuthJwtPayload, TokenType } from '../auth.types';
import { parseDurationToMs } from '../utils/auth-normalization.util';

@Injectable()
export class TokenService {
  private readonly accessSecret: string;
  private readonly refreshSecret: string;
  private readonly accessExpiresIn: string;
  private readonly refreshExpiresIn: string;

  readonly accessTtlMs: number;
  readonly refreshTtlMs: number;

  constructor(private readonly configService: ConfigService) {
    this.accessSecret = this.configService.getOrThrow<string>('auth.jwtAccessSecret');
    this.refreshSecret = this.configService.getOrThrow<string>('auth.jwtRefreshSecret');
    this.accessExpiresIn = this.configService.getOrThrow<string>('auth.jwtAccessExpiresIn');
    this.refreshExpiresIn = this.configService.getOrThrow<string>('auth.jwtRefreshExpiresIn');

    this.accessTtlMs = parseDurationToMs(this.accessExpiresIn, 30 * 60 * 1000);
    this.refreshTtlMs = parseDurationToMs(this.refreshExpiresIn, 7 * 24 * 60 * 60 * 1000);
  }

  signAccessToken(userId: string, sessionId: string): string {
    const options: SignOptions = {
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: Math.floor(this.accessTtlMs / 1000),
      jwtid: randomUUID(),
    };
    return jwt.sign({ sub: userId, sid: sessionId, type: 'access' }, this.accessSecret, options);
  }

  signRefreshToken(userId: string, sessionId: string, ttlMs = this.refreshTtlMs): string {
    const options: SignOptions = {
      algorithm: JWT_ALGORITHM,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: Math.floor(ttlMs / 1000),
      jwtid: randomUUID(),
    };
    return jwt.sign({ sub: userId, sid: sessionId, type: 'refresh' }, this.refreshSecret, options);
  }

  verifyAccessToken(token: string): AuthJwtPayload | null {
    return this.verifyTypedToken(token, 'access', this.accessSecret);
  }

  verifyRefreshToken(token: string): AuthJwtPayload | null {
    return this.verifyTypedToken(token, 'refresh', this.refreshSecret);
  }

  generateOpaqueToken(): string {
    return randomBytes(32).toString('base64url');
  }

  private verifyTypedToken(
    token: string,
    expectedType: TokenType,
    secret: string,
  ): AuthJwtPayload | null {
    try {
      const decoded = jwt.verify(token, secret, {
        algorithms: [JWT_ALGORITHM],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });

      if (typeof decoded !== 'object' || decoded === null) {
        return null;
      }

      const payload = decoded as Partial<AuthJwtPayload>;
      if (
        payload.type !== expectedType ||
        typeof payload.sub !== 'string' ||
        !payload.sub ||
        typeof payload.sid !== 'string' ||
        !payload.sid
      ) {
        return null;
      }

      return payload as AuthJwtPayload;
    } catch {
      return null;
    }
  }
}
