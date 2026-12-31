import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { ApiErrorCode, AppException } from '../../../common/exceptions/error-codes';
import { CSRF_HEADER_NAME, CSRF_TOKEN_COOKIE } from '../auth.constants';
import type { AuthenticatedRequest } from '../auth.types';
import { hashToken, safeEqualString } from '../utils/auth-normalization.util';

const SAFE_HTTP_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

@Injectable()
export class CsrfGuard implements CanActivate {
  private readonly allowedOrigins: Set<string>;
  private readonly nodeEnv: string;

  constructor(private readonly configService: ConfigService) {
    this.allowedOrigins = new Set(this.configService.getOrThrow<string[]>('security.corsOrigins'));
    this.nodeEnv = this.configService.getOrThrow<string>('app.nodeEnv');
  }

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (SAFE_HTTP_METHODS.has(req.method.toUpperCase())) {
      return true;
    }

    this.validateOrigin(req.headers.origin);

    const headerRaw = req.headers[CSRF_HEADER_NAME];
    const headerToken = Array.isArray(headerRaw) ? headerRaw[0] : headerRaw;
    const cookieToken = req.cookies?.[CSRF_TOKEN_COOKIE];

    if (
      typeof headerToken !== 'string' ||
      !headerToken.trim() ||
      typeof cookieToken !== 'string' ||
      !cookieToken.trim() ||
      !safeEqualString(headerToken, cookieToken)
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Invalid or missing CSRF token.',
        HttpStatus.FORBIDDEN,
        'Forbidden',
      );
    }

    if (req.auth?.csrfTokenHash) {
      const presentedHash = hashToken(headerToken);
      if (!safeEqualString(presentedHash, req.auth.csrfTokenHash)) {
        throw new AppException(
          ApiErrorCode.FORBIDDEN,
          'CSRF token does not match the active session.',
          HttpStatus.FORBIDDEN,
          'Forbidden',
        );
      }
    }

    return true;
  }

  validateOrigin(originHeader: string | string[] | undefined): void {
    const origin = Array.isArray(originHeader) ? originHeader[0] : originHeader;
    if (!origin) {
      return;
    }

    let normalizedOrigin: string;
    try {
      normalizedOrigin = new URL(origin).origin;
    } catch {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Invalid request origin.',
        HttpStatus.FORBIDDEN,
        'Forbidden',
      );
    }

    if (
      !this.allowedOrigins.has(normalizedOrigin) &&
      !(this.nodeEnv !== 'production' && this.allowedOrigins.has('*'))
    ) {
      throw new AppException(
        ApiErrorCode.FORBIDDEN,
        'Request origin is not permitted.',
        HttpStatus.FORBIDDEN,
        'Forbidden',
      );
    }
  }
}
