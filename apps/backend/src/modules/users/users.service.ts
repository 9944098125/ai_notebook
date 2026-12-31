import { HttpStatus, Inject, Injectable, Logger, Optional, forwardRef } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import type { Model } from 'mongoose';

import { ApiErrorCode, AppException } from '../../common/exceptions/error-codes';
import { MEDIA_STORAGE, type MediaStorage } from '../../integrations/cloudinary/cloudinary.service';
import { AssetsService } from '../assets/assets.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PasswordService } from '../auth/services/password.service';
import { SessionService } from '../auth/services/session.service';
import {
  isValidEmailFormat,
  normalizeEmail,
  normalizePhonePair,
} from '../auth/utils/auth-normalization.util';
import { toSafeUser, type SafeUserDto } from './dto/safe-user.dto';
import type {
  ChangeEmailDto,
  ChangePasswordDto,
  ChangePhoneDto,
  UpdatePreferencesDto,
  UpdateProfileDto,
} from './dto/users.dto';
import {
  isValidDashboardSectionOrder,
  isValidHiddenDashboardSections,
  isValidIanaTimezone,
  resolveUserPreferences,
  type UserPreferences,
} from './preferences/user-preferences.types';
import { User, type UserDocument } from './schemas/user.schema';
import { validateAvatarFile } from './utils/avatar-validation.util';

export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  normalizedEmail: string;
  countryCode: string;
  phone: string;
  normalizedPhone: string;
  passwordHash: string;
  bio?: string;
  profession?: string;
  avatar?: string;
}

function isDuplicateKeyError(error: unknown): error is {
  code: number;
  keyPattern?: Record<string, unknown>;
} {
  return (
    typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 11000
  );
}

function mapDuplicateKeyException(error: { keyPattern?: Record<string, unknown> }): AppException {
  const keyPattern = error.keyPattern ?? {};
  if ('normalizedEmail' in keyPattern) {
    return new AppException(
      ApiErrorCode.DUPLICATE_RESOURCE,
      'An account with this email address already exists.',
      HttpStatus.CONFLICT,
      'Conflict',
    );
  }
  if ('normalizedPhone' in keyPattern) {
    return new AppException(
      ApiErrorCode.DUPLICATE_RESOURCE,
      'An account with this phone number already exists.',
      HttpStatus.CONFLICT,
      'Conflict',
    );
  }
  return new AppException(
    ApiErrorCode.DUPLICATE_RESOURCE,
    'An account with the provided email or phone number already exists.',
    HttpStatus.CONFLICT,
    'Conflict',
  );
}

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(
    @InjectModel(User.name) private readonly userModel: Model<User>,
    @Inject(forwardRef(() => PasswordService))
    private readonly passwordService: PasswordService,
    @Inject(forwardRef(() => SessionService))
    private readonly sessionService: SessionService,
    @Inject(MEDIA_STORAGE) private readonly mediaStorage: MediaStorage,
    @Optional()
    @Inject(forwardRef(() => AssetsService))
    private readonly assetsService?: AssetsService,
    @Optional()
    private readonly notificationsService?: NotificationsService,
  ) {}

  async createUser(input: CreateUserInput): Promise<UserDocument> {
    try {
      return await this.userModel.create({
        ...input,
        status: 'active',
        lastLoginAt: new Date(),
      });
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        throw mapDuplicateKeyException(error);
      }
      throw error;
    }
  }

  findByEmailForAuth(normalizedEmail: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ normalizedEmail }).select('+passwordHash').exec();
  }

  findByPhoneForAuth(normalizedPhone: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ normalizedPhone }).select('+passwordHash').exec();
  }

  findByEmailSafe(normalizedEmail: string): Promise<UserDocument | null> {
    return this.userModel.findOne({ normalizedEmail }).exec();
  }

  findByIdSafe(id: string): Promise<UserDocument | null> {
    return this.userModel.findById(id).exec();
  }

  async updateLastLogin(id: string): Promise<void> {
    await this.userModel.updateOne({ _id: id }, { $set: { lastLoginAt: new Date() } }).exec();
  }

  async updatePasswordHash(id: string, passwordHash: string): Promise<void> {
    await this.userModel.updateOne({ _id: id }, { $set: { passwordHash } }).exec();
  }

  async getProfile(userId: string): Promise<SafeUserDto> {
    const user = await this.userModel.findById(userId).exec();
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }
    return toSafeUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<SafeUserDto> {
    const updates: Record<string, string | undefined> = {};

    if (dto.firstName !== undefined) {
      const normalized = dto.firstName.trim();
      if (!normalized) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'First name cannot be empty.',
          HttpStatus.BAD_REQUEST,
        );
      }
      updates.firstName = normalized;
    }
    if (dto.lastName !== undefined) {
      const normalized = dto.lastName.trim();
      if (!normalized) {
        throw new AppException(
          ApiErrorCode.VALIDATION_ERROR,
          'Last name cannot be empty.',
          HttpStatus.BAD_REQUEST,
        );
      }
      updates.lastName = normalized;
    }
    if (dto.bio !== undefined) {
      updates.bio = dto.bio.trim();
    }
    if (dto.profession !== undefined) {
      updates.profession = dto.profession.trim();
    }

    if (Object.keys(updates).length === 0) {
      return this.getProfile(userId);
    }

    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: updates }, { new: true, runValidators: true })
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }

    return toSafeUser(updated);
  }

  async changeEmail(
    userId: string,
    currentSessionId: string,
    dto: ChangeEmailDto,
  ): Promise<{ user: SafeUserDto; revokedOtherSessions: number }> {
    const user = await this.assertCurrentPassword(userId, dto.currentPassword);
    const normalizedEmail = normalizeEmail(dto.newEmail);

    if (!isValidEmailFormat(normalizedEmail)) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please provide a valid email address.',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (user.normalizedEmail === normalizedEmail) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'The new email address must be different from your current email address.',
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const updated = await this.userModel
        .findByIdAndUpdate(
          userId,
          { $set: { email: dto.newEmail.trim(), normalizedEmail } },
          { new: true, runValidators: true },
        )
        .exec();

      if (!updated) {
        throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
      }

      const revokedOtherSessions = await this.sessionService.revokeAllUserSessions(
        userId,
        'email_changed',
        currentSessionId,
      );

      await this.notificationsService?.createSafe({
        ownerId: userId,
        category: 'account_security',
        type: 'email_changed',
        title: 'Email address updated',
        message: 'Your account email address was changed. Other sessions were signed out.',
        href: '/settings?section=account',
      });

      return { user: toSafeUser(updated), revokedOtherSessions };
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        throw mapDuplicateKeyException(error);
      }
      throw error;
    }
  }

  async changePhone(
    userId: string,
    currentSessionId: string,
    dto: ChangePhoneDto,
  ): Promise<{ user: SafeUserDto; revokedOtherSessions: number }> {
    const user = await this.assertCurrentPassword(userId, dto.currentPassword);
    const phonePair = normalizePhonePair(dto.countryCode, dto.phone);

    if (!phonePair) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'Please provide a valid country code and phone number (7-15 digits total).',
        HttpStatus.BAD_REQUEST,
      );
    }

    if (user.normalizedPhone === phonePair.normalizedPhone) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'The new phone number must be different from your current phone number.',
        HttpStatus.BAD_REQUEST,
      );
    }

    try {
      const updated = await this.userModel
        .findByIdAndUpdate(
          userId,
          {
            $set: {
              countryCode: phonePair.countryCode,
              phone: phonePair.phone,
              normalizedPhone: phonePair.normalizedPhone,
            },
          },
          { new: true, runValidators: true },
        )
        .exec();

      if (!updated) {
        throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
      }

      const revokedOtherSessions = await this.sessionService.revokeAllUserSessions(
        userId,
        'phone_changed',
        currentSessionId,
      );

      await this.notificationsService?.createSafe({
        ownerId: userId,
        category: 'account_security',
        type: 'phone_changed',
        title: 'Phone number updated',
        message: 'Your account phone number was changed. Other sessions were signed out.',
        href: '/settings?section=account',
      });

      return { user: toSafeUser(updated), revokedOtherSessions };
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        throw mapDuplicateKeyException(error);
      }
      throw error;
    }
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    dto: ChangePasswordDto,
  ): Promise<{ revokedOtherSessions: number }> {
    if (dto.newPassword !== dto.confirmNewPassword) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'New password and confirmation must match.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const user = await this.assertCurrentPassword(userId, dto.currentPassword);
    const sameAsCurrent = await this.passwordService.verify(dto.newPassword, user.passwordHash);
    if (sameAsCurrent) {
      throw new AppException(
        ApiErrorCode.VALIDATION_ERROR,
        'New password must be different from your current password.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const newHash = await this.passwordService.hash(dto.newPassword);
    await this.updatePasswordHash(userId, newHash);

    const revokedOtherSessions = await this.sessionService.revokeAllUserSessions(
      userId,
      'password_changed',
      currentSessionId,
    );

    await this.notificationsService?.createSafe({
      ownerId: userId,
      category: 'account_security',
      type: 'password_changed',
      title: 'Password changed',
      message: 'Your password was updated and other active sessions were revoked.',
      href: '/settings?section=security',
    });

    return { revokedOtherSessions };
  }

  async getPreferences(userId: string): Promise<UserPreferences> {
    const user = await this.userModel.findById(userId).select('preferences').exec();
    if (!user) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }
    return resolveUserPreferences(user.preferences);
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto): Promise<UserPreferences> {
    const setFields: Record<string, unknown> = {};

    if (dto.appearance) {
      for (const [key, value] of Object.entries(dto.appearance)) {
        if (value !== undefined) {
          setFields[`preferences.appearance.${key}`] = value;
        }
      }
    }

    if (dto.regional) {
      if (dto.regional.timezone !== undefined) {
        const tz = dto.regional.timezone.trim();
        if (!isValidIanaTimezone(tz)) {
          throw new AppException(
            ApiErrorCode.VALIDATION_ERROR,
            'Please provide a valid IANA timezone identifier.',
            HttpStatus.BAD_REQUEST,
          );
        }
        setFields['preferences.regional.timezone'] = tz;
      }
      if (dto.regional.language !== undefined) {
        setFields['preferences.regional.language'] = dto.regional.language;
      }
      if (dto.regional.dateFormat !== undefined) {
        setFields['preferences.regional.dateFormat'] = dto.regional.dateFormat;
      }
      if (dto.regional.timeFormat !== undefined) {
        setFields['preferences.regional.timeFormat'] = dto.regional.timeFormat;
      }
    }

    if (dto.editor) {
      for (const [key, value] of Object.entries(dto.editor)) {
        if (value !== undefined) {
          setFields[`preferences.editor.${key}`] = value;
        }
      }
    }

    if (dto.notifications) {
      for (const [key, value] of Object.entries(dto.notifications)) {
        if (value !== undefined) {
          setFields[`preferences.notifications.${key}`] = value;
        }
      }
    }

    if (dto.dashboard) {
      if (dto.dashboard.sectionOrder !== undefined) {
        if (!isValidDashboardSectionOrder(dto.dashboard.sectionOrder)) {
          throw new AppException(
            ApiErrorCode.VALIDATION_ERROR,
            'Dashboard sectionOrder must contain each supported section ID exactly once.',
            HttpStatus.BAD_REQUEST,
          );
        }
        setFields['preferences.dashboard.sectionOrder'] = dto.dashboard.sectionOrder;
      }
      if (dto.dashboard.hiddenSections !== undefined) {
        if (!isValidHiddenDashboardSections(dto.dashboard.hiddenSections)) {
          throw new AppException(
            ApiErrorCode.VALIDATION_ERROR,
            'Dashboard hiddenSections must contain unique supported section IDs.',
            HttpStatus.BAD_REQUEST,
          );
        }
        setFields['preferences.dashboard.hiddenSections'] = dto.dashboard.hiddenSections;
      }
    }

    if (dto.onboarding) {
      if (dto.onboarding.status !== undefined) {
        setFields['preferences.onboarding.status'] = dto.onboarding.status;
        if (dto.onboarding.status === 'completed') {
          setFields['preferences.onboarding.completedAt'] = new Date().toISOString();
        } else if (dto.onboarding.status === 'not_started') {
          setFields['preferences.onboarding.completedAt'] = null;
        }
      }
      if (dto.onboarding.currentStep !== undefined) {
        setFields['preferences.onboarding.currentStep'] = dto.onboarding.currentStep;
      }
    }

    if (dto.privacy) {
      if (dto.privacy.aiEnabled !== undefined) {
        setFields['preferences.privacy.aiEnabled'] = dto.privacy.aiEnabled;
      }
    }

    if (Object.keys(setFields).length === 0) {
      return this.getPreferences(userId);
    }

    const updated = await this.userModel
      .findByIdAndUpdate(userId, { $set: setFields }, { new: true, runValidators: true })
      .select('preferences')
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }

    return resolveUserPreferences(updated.preferences);
  }

  async uploadAvatar(userId: string, file: Express.Multer.File | undefined): Promise<SafeUserDto> {
    const existing = await this.userModel
      .findById(userId)
      .select('+avatarPublicId +avatarAssetId')
      .exec();
    if (!existing) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }
    const previousPublicId = existing.avatarPublicId;
    const previousAssetId = existing.avatarAssetId;

    if (this.assetsService) {
      const uploaded = await this.assetsService.uploadForOwner(userId, file, {
        context: 'avatar',
        initialRefCount: 1,
      });

      const updated = await this.userModel
        .findByIdAndUpdate(
          userId,
          {
            $set: {
              avatar: uploaded.asset.secureUrl,
              avatarPublicId: uploaded.asset.publicId,
              avatarAssetId: uploaded.asset._id,
            },
          },
          { new: true },
        )
        .exec();

      if (!updated) {
        await this.assetsService.removeReference(userId, uploaded.asset._id).catch(() => undefined);
        throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
      }

      if (previousAssetId && !previousAssetId.equals(uploaded.asset._id)) {
        await this.assetsService.removeReference(userId, previousAssetId).catch(() => undefined);
      } else if (
        !previousAssetId &&
        previousPublicId &&
        previousPublicId !== uploaded.asset.publicId
      ) {
        await this.safeDeleteAsset(previousPublicId);
      }

      return toSafeUser(updated);
    }

    const validated = validateAvatarFile(file);
    const uploaded = await this.mediaStorage.uploadAvatar({
      buffer: validated.buffer,
      mimeType: validated.mimetype,
      fileName: validated.originalname || 'avatar',
      userId,
    });

    const updated = await this.userModel
      .findByIdAndUpdate(
        userId,
        {
          $set: {
            avatar: uploaded.secureUrl,
            avatarPublicId: uploaded.publicId,
          },
        },
        { new: true },
      )
      .exec();

    if (!updated) {
      // Best-effort cleanup if the user disappeared mid-upload.
      await this.safeDeleteAsset(uploaded.publicId);
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }

    // Delete old asset only after the new avatar has persisted successfully.
    if (previousPublicId && previousPublicId !== uploaded.publicId) {
      await this.safeDeleteAsset(previousPublicId);
    }

    return toSafeUser(updated);
  }

  async deleteAvatar(userId: string): Promise<SafeUserDto> {
    const existing = await this.userModel
      .findById(userId)
      .select('+avatarPublicId +avatarAssetId')
      .exec();
    if (!existing) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }

    const previousPublicId = existing.avatarPublicId;
    const previousAssetId = existing.avatarAssetId;

    const updated = await this.userModel
      .findByIdAndUpdate(
        userId,
        { $unset: { avatar: 1, avatarPublicId: 1, avatarAssetId: 1 } },
        { new: true },
      )
      .exec();

    if (!updated) {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }

    if (this.assetsService && previousAssetId) {
      await this.assetsService.removeReference(userId, previousAssetId).catch(() => undefined);
    } else if (previousPublicId) {
      await this.safeDeleteAsset(previousPublicId);
    }

    return toSafeUser(updated);
  }

  private async assertCurrentPassword(
    userId: string,
    currentPassword: string,
  ): Promise<UserDocument> {
    const user = await this.userModel.findById(userId).select('+passwordHash').exec();
    if (!user || user.status !== 'active') {
      throw new AppException(ApiErrorCode.NOT_FOUND, 'User not found.', HttpStatus.NOT_FOUND);
    }

    const matches = await this.passwordService.verify(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppException(
        ApiErrorCode.UNAUTHENTICATED,
        'Current password is incorrect.',
        HttpStatus.UNAUTHORIZED,
        'Unauthorized',
      );
    }

    return user;
  }

  private async safeDeleteAsset(publicId: string): Promise<void> {
    try {
      await this.mediaStorage.deleteAsset(publicId);
    } catch (error: unknown) {
      const errorName = error instanceof Error ? error.name : 'MediaDeleteError';
      this.logger.warn(`Could not remove previous avatar asset (${errorName}).`);
    }
  }
}
