import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiConflictResponse,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';

import { ApiErrorResponseDto } from '../../common/types/api.types';
import type { SafeUserDto } from '../users/dto/safe-user.dto';
import { ACCESS_TOKEN_COOKIE, CSRF_TOKEN_COOKIE } from './auth.constants';
import { AuthService } from './auth.service';
import type { AuthenticatedRequest } from './auth.types';
import { CurrentSessionId, CurrentUser } from './decorators/current-user.decorator';
import {
  AuthResponseDto,
  ForgotPasswordDto,
  LoginDto,
  MessageResponseDto,
  RegisterDto,
  ResetPasswordDto,
  RevokeSessionsResponseDto,
  SessionDto,
} from './dto/auth.dto';
import { AuthGuard } from './guards/auth.guard';
import { AuthRateLimit, AuthRateLimitGuard } from './guards/auth-rate-limit.guard';
import { CsrfGuard } from './guards/csrf.guard';

@ApiTags('Auth')
@Controller('auth')
@UseGuards(AuthRateLimitGuard)
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @AuthRateLimit('register')
  @ApiOperation({ summary: 'Register a new user account and establish an authenticated session' })
  @ApiCreatedResponse({ type: AuthResponseDto })
  @ApiConflictResponse({
    description: 'Email or phone already registered',
    type: ApiErrorResponseDto,
  })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  register(
    @Body() dto: RegisterDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    return this.authService.register(dto, req, res);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimit('login')
  @ApiOperation({ summary: 'Authenticate using email or phone number and password' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  login(
    @Body() dto: LoginDto,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    return this.authService.login(dto, req, res);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimit('refresh')
  @ApiOperation({ summary: 'Rotate refresh token and issue a fresh cookie pair' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ description: 'Invalid or missing CSRF token', type: ApiErrorResponseDto })
  refresh(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponseDto> {
    return this.authService.refresh(req, res);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke the current session and clear authentication cookies' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiForbiddenResponse({ description: 'Invalid or missing CSRF token', type: ApiErrorResponseDto })
  logout(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MessageResponseDto> {
    return this.authService.logout(req, res);
  }

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiCookieAuth(ACCESS_TOKEN_COOKIE)
  @ApiOperation({ summary: 'Return the currently authenticated user profile' })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  me(
    @CurrentUser() user: SafeUserDto,
    @CurrentSessionId() sessionId: string,
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): AuthResponseDto {
    const csrfCookie = req.cookies?.[CSRF_TOKEN_COOKIE];
    if (typeof csrfCookie === 'string' && csrfCookie.trim()) {
      res.setHeader('X-CSRF-Token', csrfCookie.trim());
    }
    return { user, sessionId };
  }

  @Get('csrf')
  @UseGuards(AuthGuard)
  @ApiCookieAuth(ACCESS_TOKEN_COOKIE)
  @ApiOperation({ summary: 'Return the active session CSRF token for cross-origin clients' })
  @ApiOkResponse({ description: 'Active session CSRF token' })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  csrf(
    @Req() req: AuthenticatedRequest,
    @Res({ passthrough: true }) res: Response,
  ): { csrfToken: string | null } {
    res.setHeader('Cache-Control', 'no-store');
    const csrfCookie = req.cookies?.[CSRF_TOKEN_COOKIE];
    const token = typeof csrfCookie === 'string' && csrfCookie.trim() ? csrfCookie.trim() : null;
    if (token) {
      res.setHeader('X-CSRF-Token', token);
    }
    return { csrfToken: token };
  }

  @Get('sessions')
  @ApiTags('Sessions')
  @UseGuards(AuthGuard)
  @ApiCookieAuth(ACCESS_TOKEN_COOKIE)
  @ApiOperation({ summary: 'List active sessions belonging to the authenticated user' })
  @ApiOkResponse({ type: SessionDto, isArray: true })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  sessions(
    @CurrentUser() user: SafeUserDto,
    @CurrentSessionId() currentSessionId: string,
  ): Promise<SessionDto[]> {
    return this.authService.listSessions(user.id, currentSessionId);
  }

  @Delete('sessions/:sessionId')
  @ApiTags('Sessions')
  @UseGuards(AuthGuard, CsrfGuard)
  @ApiCookieAuth(ACCESS_TOKEN_COOKIE)
  @ApiOperation({ summary: 'Revoke a specific active session owned by the authenticated user' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiNotFoundResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  revokeSession(
    @CurrentUser() user: SafeUserDto,
    @CurrentSessionId() currentSessionId: string,
    @Param('sessionId') targetSessionId: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MessageResponseDto> {
    return this.authService.revokeSession(user.id, targetSessionId, currentSessionId, res);
  }

  @Delete('sessions')
  @ApiTags('Sessions')
  @UseGuards(AuthGuard, CsrfGuard)
  @ApiCookieAuth(ACCESS_TOKEN_COOKIE)
  @ApiOperation({
    summary:
      'Revoke all active sessions for the authenticated user (set keepCurrent=true to preserve the current session)',
  })
  @ApiQuery({ name: 'keepCurrent', required: false, type: Boolean })
  @ApiOkResponse({ type: RevokeSessionsResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  revokeAllSessions(
    @CurrentUser() user: SafeUserDto,
    @CurrentSessionId() currentSessionId: string,
    @Query('keepCurrent') keepCurrent: string | undefined,
    @Res({ passthrough: true }) res: Response,
  ): Promise<RevokeSessionsResponseDto> {
    return this.authService.revokeAllSessions(
      user.id,
      currentSessionId,
      keepCurrent === 'true',
      res,
    );
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimit('forgotPassword')
  @ApiOperation({ summary: 'Request a single-use password reset link (generic response)' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<MessageResponseDto> {
    return this.authService.forgotPassword(dto);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @AuthRateLimit('resetPassword')
  @ApiOperation({ summary: 'Reset password using a single-use reset token and revoke sessions' })
  @ApiOkResponse({ type: MessageResponseDto })
  @ApiTooManyRequestsResponse({ type: ApiErrorResponseDto })
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<MessageResponseDto> {
    return this.authService.resetPassword(dto, res);
  }
}
