import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';

import { ApiErrorResponseDto } from '../../common/types/api.types';
import { ACCESS_TOKEN_COOKIE } from '../auth/auth.constants';
import { CurrentSessionId, CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthGuard } from '../auth/guards/auth.guard';
import { CsrfGuard } from '../auth/guards/csrf.guard';
import { SafeUserDto } from './dto/safe-user.dto';
import {
  ChangeEmailDto,
  ChangePasswordDto,
  ChangePhoneDto,
  ContactUpdateResponseDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
} from './dto/users.dto';
import type { UserPreferences } from './preferences/user-preferences.types';
import { UsersService } from './users.service';
import { AVATAR_MAX_BYTES } from './utils/avatar-validation.util';

@ApiTags('Users')
@ApiCookieAuth(ACCESS_TOKEN_COOKIE)
@Controller('users/me')
@UseGuards(AuthGuard)
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve the authenticated user profile and preferences' })
  @ApiOkResponse({ type: SafeUserDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  getProfile(@CurrentUser() user: SafeUserDto): Promise<SafeUserDto> {
    return this.usersService.getProfile(user.id);
  }

  @Patch()
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Update profile fields (firstName, lastName, bio, profession)' })
  @ApiOkResponse({ type: SafeUserDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  updateProfile(
    @CurrentUser() user: SafeUserDto,
    @Body() dto: UpdateProfileDto,
  ): Promise<SafeUserDto> {
    return this.usersService.updateProfile(user.id, dto);
  }

  @Patch('email')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Change account email address (requires current password)' })
  @ApiOkResponse({ type: ContactUpdateResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  async changeEmail(
    @CurrentUser() user: SafeUserDto,
    @CurrentSessionId() sessionId: string,
    @Body() dto: ChangeEmailDto,
  ): Promise<{ user: SafeUserDto; message: string; revokedOtherSessions: number }> {
    const result = await this.usersService.changeEmail(user.id, sessionId, dto);
    return {
      user: result.user,
      message: 'Email address updated successfully.',
      revokedOtherSessions: result.revokedOtherSessions,
    };
  }

  @Patch('phone')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Change account phone number (requires current password)' })
  @ApiOkResponse({ type: ContactUpdateResponseDto })
  @ApiConflictResponse({ type: ApiErrorResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  async changePhone(
    @CurrentUser() user: SafeUserDto,
    @CurrentSessionId() sessionId: string,
    @Body() dto: ChangePhoneDto,
  ): Promise<{ user: SafeUserDto; message: string; revokedOtherSessions: number }> {
    const result = await this.usersService.changePhone(user.id, sessionId, dto);
    return {
      user: result.user,
      message: 'Phone number updated successfully.',
      revokedOtherSessions: result.revokedOtherSessions,
    };
  }

  @Patch('password')
  @UseGuards(CsrfGuard)
  @ApiOperation({
    summary:
      'Change account password and revoke all other active sessions (current session stays active)',
  })
  @ApiOkResponse({ type: ContactUpdateResponseDto })
  @ApiUnauthorizedResponse({ type: ApiErrorResponseDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  async changePassword(
    @CurrentUser() user: SafeUserDto,
    @CurrentSessionId() sessionId: string,
    @Body() dto: ChangePasswordDto,
  ): Promise<ContactUpdateResponseDto> {
    const result = await this.usersService.changePassword(user.id, sessionId, dto);
    return {
      message: 'Password updated successfully. Other active sessions have been signed out.',
      revokedOtherSessions: result.revokedOtherSessions,
    };
  }

  @Get('preferences')
  @ApiOperation({
    summary: 'Retrieve persisted appearance, regional, editor, and notification preferences',
  })
  @ApiOkResponse({ description: 'User preferences object with defaults applied' })
  getPreferences(@CurrentUser() user: SafeUserDto): Promise<UserPreferences> {
    return this.usersService.getPreferences(user.id);
  }

  @Patch('preferences')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Update one or more user preference categories' })
  @ApiOkResponse({ description: 'Updated user preferences' })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  updatePreferences(
    @CurrentUser() user: SafeUserDto,
    @Body() dto: UpdatePreferencesDto,
  ): Promise<UserPreferences> {
    return this.usersService.updatePreferences(user.id, dto);
  }

  @Post('avatar')
  @UseGuards(CsrfGuard)
  @UseInterceptors(FileInterceptor('avatar', { limits: { fileSize: AVATAR_MAX_BYTES } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        avatar: { type: 'string', format: 'binary' },
      },
      required: ['avatar'],
    },
  })
  @ApiOperation({ summary: 'Upload or replace profile avatar (JPEG, PNG, WebP, max 5 MB)' })
  @ApiOkResponse({ type: SafeUserDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  uploadAvatar(
    @CurrentUser() user: SafeUserDto,
    @UploadedFile() file: Express.Multer.File | undefined,
  ): Promise<SafeUserDto> {
    return this.usersService.uploadAvatar(user.id, file);
  }

  @Delete('avatar')
  @UseGuards(CsrfGuard)
  @ApiOperation({ summary: 'Remove the current user profile avatar' })
  @ApiOkResponse({ type: SafeUserDto })
  @ApiForbiddenResponse({ type: ApiErrorResponseDto })
  deleteAvatar(@CurrentUser() user: SafeUserDto): Promise<SafeUserDto> {
    return this.usersService.deleteAvatar(user.id);
  }
}
