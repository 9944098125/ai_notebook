import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsEmail,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_POLICY_REGEX,
} from '../auth.constants';
import { SafeUserDto } from '../../users/dto/safe-user.dto';

export class RegisterDto {
  @ApiProperty({ example: 'Aarav', maxLength: 80 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName!: string;

  @ApiProperty({ example: 'Sharma', maxLength: 80 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName!: string;

  @ApiProperty({ example: 'aarav@example.com', maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @ApiProperty({ example: '+91', maxLength: 8, description: 'Calling country code' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(8)
  countryCode!: string;

  @ApiProperty({ example: '9876543210', maxLength: 24, description: 'National phone number' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(24)
  phone!: string;

  @ApiProperty({
    example: 'StrongP@ss1',
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
  })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_POLICY_REGEX, { message: PASSWORD_POLICY_MESSAGE })
  password!: string;

  @ApiProperty({ example: 'StrongP@ss1' })
  @IsString()
  @IsNotEmpty()
  confirmPassword!: string;

  @ApiPropertyOptional({ example: 'Computer science student', maxLength: 300 })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  bio?: string;

  @ApiPropertyOptional({ example: 'Student', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  profession?: string;

  @ApiPropertyOptional({ example: 'https://example.com/avatar.png', maxLength: 512 })
  @IsOptional()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true })
  @MaxLength(512)
  avatar?: string;
}

export class LoginDto {
  @ApiPropertyOptional({
    description: 'Registered email address (or legacy full phone number)',
    example: 'aarav@example.com',
  })
  @IsOptional()
  @IsString()
  @MaxLength(254)
  identifier?: string;

  @ApiPropertyOptional({
    description: 'Calling country code when signing in with phone',
    example: '+91',
    maxLength: 8,
  })
  @IsOptional()
  @IsString()
  @MaxLength(8)
  countryCode?: string;

  @ApiPropertyOptional({
    description: 'National phone number when signing in with phone',
    example: '9876543210',
    maxLength: 24,
  })
  @IsOptional()
  @IsString()
  @MaxLength(24)
  phone?: string;

  @ApiProperty({ example: 'StrongP@ss1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  password!: string;

  @ApiPropertyOptional({
    description:
      'When true, persists the refresh cookie across browser restarts up to the configured refresh TTL.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  rememberMe?: boolean;
}

export class ForgotPasswordDto {
  @ApiProperty({ example: 'aarav@example.com' })
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class ResetPasswordDto {
  @ApiProperty({ description: 'Single-use password reset token from the reset link' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(256)
  token!: string;

  @ApiProperty({
    example: 'NewStrongP@ss2',
    minLength: PASSWORD_MIN_LENGTH,
    maxLength: PASSWORD_MAX_LENGTH,
  })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_POLICY_REGEX, { message: PASSWORD_POLICY_MESSAGE })
  password!: string;

  @ApiProperty({ example: 'NewStrongP@ss2' })
  @IsString()
  @IsNotEmpty()
  confirmPassword!: string;
}

export class AuthResponseDto {
  @ApiProperty({ type: SafeUserDto })
  user!: SafeUserDto;

  @ApiProperty({ example: 'f3c7c8e0-1b2a-4c3d-9e8f-1234567890ab' })
  sessionId!: string;
}

export class SessionDto {
  @ApiProperty({ example: 'f3c7c8e0-1b2a-4c3d-9e8f-1234567890ab' })
  sessionId!: string;

  @ApiProperty({ example: true })
  isCurrent!: boolean;

  @ApiProperty({ example: '2026-12-29T16:33:27.563Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-12-29T16:40:00.000Z' })
  lastUsedAt!: string;

  @ApiProperty({ example: '2027-01-05T16:33:27.563Z' })
  expiresAt!: string;

  @ApiPropertyOptional({ example: 'Mozilla/5.0 ...' })
  userAgent?: string;

  @ApiPropertyOptional({ example: '127.0.0.1' })
  ipAddress?: string;

  @ApiProperty({ example: false })
  rememberMe!: boolean;
}

export class MessageResponseDto {
  @ApiProperty({ example: 'Operation completed successfully.' })
  message!: string;
}

export class RevokeSessionsResponseDto extends MessageResponseDto {
  @ApiProperty({ example: 2 })
  revokedCount!: number;
}
