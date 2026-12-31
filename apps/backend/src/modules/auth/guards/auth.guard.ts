import { CanActivate, ExecutionContext, HttpStatus, Injectable } from '@nestjs/common';

import { ApiErrorCode, AppException } from '../../../common/exceptions/error-codes';
import { toSafeUser } from '../../users/dto/safe-user.dto';
import { UsersService } from '../../users/users.service';
import { ACCESS_TOKEN_COOKIE } from '../auth.constants';
import type { AuthenticatedRequest } from '../auth.types';
import { SessionService } from '../services/session.service';
import { TokenService } from '../services/token.service';

@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly tokenService: TokenService,
    private readonly sessionService: SessionService,
    private readonly usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const accessToken = req.cookies?.[ACCESS_TOKEN_COOKIE];

    if (!accessToken || typeof accessToken !== 'string') {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Authentication required.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    const payload = this.tokenService.verifyAccessToken(accessToken);
    if (!payload) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Invalid or expired authentication token.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    const session = await this.sessionService.findActiveBySessionId(payload.sid);
    if (!session || session.userId.toString() !== payload.sub) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Session is invalid or has expired.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    const user = await this.usersService.findByIdSafe(payload.sub);
    if (!user || user.status !== 'active') {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Account is unavailable.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    req.auth = {
      userId: user._id.toString(),
      sessionId: session.sessionId,
      user: toSafeUser(user),
      csrfTokenHash: session.csrfTokenHash,
    };

    return true;
  }
}
