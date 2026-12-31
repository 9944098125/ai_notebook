import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  PASSWORD_POLICY_MESSAGE,
  PASSWORD_POLICY_REGEX,
} from '../../auth/auth.constants';
import {
  ACCENT_PRESETS,
  DASHBOARD_SECTION_IDS,
  DATE_FORMATS,
  EDITOR_THEMES,
  ONBOARDING_MAX_STEP,
  ONBOARDING_STATUSES,
  PAGE_BACKGROUNDS,
  PAGE_ORIENTATIONS,
  PAGE_SIZES,
  SUPPORTED_LANGUAGES,
  TEXT_SIZES,
  THEME_MODES,
  TIME_FORMATS,
  TOOLBAR_BEHAVIORS,
  type AccentPreset,
  type DashboardSectionId,
  type DateFormatOption,
  type EditorThemeOption,
  type OnboardingStatus,
  type PageBackgroundOption,
  type PageOrientationOption,
  type PageSizeOption,
  type SupportedLanguage,
  type TextSizeOption,
  type ThemeMode,
  type TimeFormatOption,
  type ToolbarBehaviorOption,
} from '../preferences/user-preferences.types';

export class UpdateProfileDto {
  @ApiPropertyOptional({ example: 'Aarav', maxLength: 80 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  firstName?: string;

  @ApiPropertyOptional({ example: 'Sharma', maxLength: 80 })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  lastName?: string;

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
}

export class ChangeEmailDto {
  @ApiProperty({ example: 'new.email@example.com', maxLength: 254 })
  @IsEmail()
  @MaxLength(254)
  newEmail!: string;

  @ApiProperty({ description: 'Current account password for security confirmation' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;
}

export class ChangePhoneDto {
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

  @ApiProperty({ description: 'Current account password for security confirmation' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ description: 'Current account password' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(PASSWORD_MAX_LENGTH)
  currentPassword!: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  @Matches(PASSWORD_POLICY_REGEX, { message: PASSWORD_POLICY_MESSAGE })
  newPassword!: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  confirmNewPassword!: string;
}

export class AppearancePreferencesDto {
  @ApiPropertyOptional({ enum: THEME_MODES })
  @IsOptional()
  @IsIn(THEME_MODES)
  theme?: ThemeMode;

  @ApiPropertyOptional({ enum: ACCENT_PRESETS })
  @IsOptional()
  @IsIn(ACCENT_PRESETS)
  accentColor?: AccentPreset;
}

export class RegionalPreferencesDto {
  @ApiPropertyOptional({ example: 'Asia/Kolkata' })
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  timezone?: string;

  @ApiPropertyOptional({ enum: SUPPORTED_LANGUAGES })
  @IsOptional()
  @IsIn(SUPPORTED_LANGUAGES)
  language?: SupportedLanguage;

  @ApiPropertyOptional({ enum: DATE_FORMATS })
  @IsOptional()
  @IsIn(DATE_FORMATS)
  dateFormat?: DateFormatOption;

  @ApiPropertyOptional({ enum: TIME_FORMATS })
  @IsOptional()
  @IsIn(TIME_FORMATS)
  timeFormat?: TimeFormatOption;
}

export class EditorPreferencesDto {
  @ApiPropertyOptional({ enum: PAGE_BACKGROUNDS })
  @IsOptional()
  @IsIn(PAGE_BACKGROUNDS)
  defaultPageBackground?: PageBackgroundOption;

  @ApiPropertyOptional({ enum: PAGE_SIZES })
  @IsOptional()
  @IsIn(PAGE_SIZES)
  defaultPageSize?: PageSizeOption;

  @ApiPropertyOptional({ enum: PAGE_ORIENTATIONS })
  @IsOptional()
  @IsIn(PAGE_ORIENTATIONS)
  defaultOrientation?: PageOrientationOption;

  @ApiPropertyOptional({ enum: EDITOR_THEMES })
  @IsOptional()
  @IsIn(EDITOR_THEMES)
  preferredEditorTheme?: EditorThemeOption;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  thumbnailSidebarVisible?: boolean;

  @ApiPropertyOptional({ enum: TEXT_SIZES })
  @IsOptional()
  @IsIn(TEXT_SIZES)
  preferredTextSize?: TextSizeOption;

  @ApiPropertyOptional({ enum: TOOLBAR_BEHAVIORS })
  @IsOptional()
  @IsIn(TOOLBAR_BEHAVIORS)
  preferredToolbarBehavior?: ToolbarBehaviorOption;
}

export class NotificationPreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  inAppEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  accountSecurityEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  productivityRemindersEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  studyRemindersEnabled?: boolean;
}

export class DashboardPreferencesDto {
  @ApiPropertyOptional({ enum: DASHBOARD_SECTION_IDS, isArray: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsIn(DASHBOARD_SECTION_IDS, { each: true })
  sectionOrder?: DashboardSectionId[];

  @ApiPropertyOptional({ enum: DASHBOARD_SECTION_IDS, isArray: true })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsIn(DASHBOARD_SECTION_IDS, { each: true })
  hiddenSections?: DashboardSectionId[];
}

export class OnboardingPreferencesDto {
  @ApiPropertyOptional({ enum: ONBOARDING_STATUSES })
  @IsOptional()
  @IsIn(ONBOARDING_STATUSES)
  status?: OnboardingStatus;

  @ApiPropertyOptional({ minimum: 0, maximum: ONBOARDING_MAX_STEP })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(ONBOARDING_MAX_STEP)
  currentStep?: number;
}

export class PrivacyPreferencesDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  aiEnabled?: boolean;
}

export class UpdatePreferencesDto {
  @ApiPropertyOptional({ type: AppearancePreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AppearancePreferencesDto)
  appearance?: AppearancePreferencesDto;

  @ApiPropertyOptional({ type: RegionalPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => RegionalPreferencesDto)
  regional?: RegionalPreferencesDto;

  @ApiPropertyOptional({ type: EditorPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => EditorPreferencesDto)
  editor?: EditorPreferencesDto;

  @ApiPropertyOptional({ type: NotificationPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => NotificationPreferencesDto)
  notifications?: NotificationPreferencesDto;

  @ApiPropertyOptional({ type: DashboardPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => DashboardPreferencesDto)
  dashboard?: DashboardPreferencesDto;

  @ApiPropertyOptional({ type: OnboardingPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => OnboardingPreferencesDto)
  onboarding?: OnboardingPreferencesDto;

  @ApiPropertyOptional({ type: PrivacyPreferencesDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => PrivacyPreferencesDto)
  privacy?: PrivacyPreferencesDto;
}

export class ContactUpdateResponseDto {
  @ApiProperty({ example: 'Email address updated successfully.' })
  message!: string;

  @ApiProperty({ example: 1 })
  revokedOtherSessions!: number;
}
