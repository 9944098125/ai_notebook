import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import {
  resolveUserPreferences,
  type UserPreferences,
} from '../preferences/user-preferences.types';
import type { UserDocument, UserStatus } from '../schemas/user.schema';

export class SafeUserDto {
  @ApiProperty({ example: '676f1c2e9f8e4a0012345678' })
  id!: string;

  @ApiProperty({ example: 'Aarav' })
  firstName!: string;

  @ApiProperty({ example: 'Sharma' })
  lastName!: string;

  @ApiProperty({ example: 'aarav@example.com' })
  email!: string;

  @ApiPropertyOptional({ example: '+91', description: 'ISO calling country code' })
  countryCode?: string;

  @ApiProperty({ example: '9876543210', description: 'National phone number without country code' })
  phone!: string;

  @ApiPropertyOptional({ example: 'Computer science student and researcher' })
  bio?: string;

  @ApiPropertyOptional({ example: 'Student' })
  profession?: string;

  @ApiPropertyOptional({ example: 'https://res.cloudinary.com/demo/image/upload/avatar.webp' })
  avatar?: string;

  @ApiProperty({ enum: ['active', 'disabled'], example: 'active' })
  status!: UserStatus;

  @ApiProperty({
    description: 'User-persisted appearance, regional, editor, and notification preferences',
  })
  preferences!: UserPreferences;

  @ApiPropertyOptional({ example: '2026-12-29T16:33:27.563Z' })
  lastLoginAt?: string;

  @ApiProperty({ example: '2026-12-29T16:33:27.563Z' })
  createdAt!: string;

  @ApiProperty({ example: '2026-12-29T16:33:27.563Z' })
  updatedAt!: string;
}

export function toSafeUser(user: UserDocument): SafeUserDto {
  return {
    id: user._id.toString(),
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    countryCode: user.countryCode,
    phone: user.phone,
    bio: user.bio,
    profession: user.profession,
    avatar: user.avatar,
    status: user.status,
    preferences: resolveUserPreferences(user.preferences),
    lastLoginAt: user.lastLoginAt?.toISOString(),
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
  };
}
