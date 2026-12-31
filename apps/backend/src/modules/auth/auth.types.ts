import type { RequestWithId } from '../../common/decorators/request-id.decorator';
import type { SafeUserDto } from '../users/dto/safe-user.dto';

export type TokenType = 'access' | 'refresh';

export interface AuthJwtPayload {
  sub: string;
  sid: string;
  type: TokenType;
  jti?: string;
  iat?: number;
  exp?: number;
  iss?: string;
  aud?: string;
}

export interface AuthContext {
  userId: string;
  sessionId: string;
  user: SafeUserDto;
  csrfTokenHash: string;
}

export interface AuthenticatedRequest extends RequestWithId {
  auth?: AuthContext;
  cookies: Record<string, string | undefined>;
}
