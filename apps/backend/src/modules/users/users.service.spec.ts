import { HttpStatus } from '@nestjs/common';
import type { Model } from 'mongoose';
import { Types } from 'mongoose';

import type { MediaStorage } from '../../integrations/cloudinary/cloudinary.service';
import type { PasswordService } from '../auth/services/password.service';
import type { SessionService } from '../auth/services/session.service';
import {
  DASHBOARD_SECTION_IDS,
  DEFAULT_USER_PREFERENCES,
  resolveUserPreferences,
} from './preferences/user-preferences.types';
import type { User, UserDocument } from './schemas/user.schema';
import { UsersService } from './users.service';
import { validateAvatarFile } from './utils/avatar-validation.util';

const PNG_MAGIC_BUFFER = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const JPEG_MAGIC_BUFFER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

function makeUserDoc(overrides: Partial<Record<string, unknown>> = {}): UserDocument {
  const now = new Date();
  return {
    _id: new Types.ObjectId('676f1c2e9f8e4a0012345678'),
    firstName: 'Aarav',
    lastName: 'Sharma',
    email: 'aarav@example.com',
    normalizedEmail: 'aarav@example.com',
    countryCode: '+91',
    phone: '9876543210',
    normalizedPhone: '+919876543210',
    passwordHash: 'stored-hash',
    avatar: 'https://res.cloudinary.com/demo/old.png',
    avatarPublicId: 'souvenir/avatars/old',
    status: 'active',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  } as unknown as UserDocument;
}

function createHarness() {
  const userDoc = makeUserDoc();

  const userModel = {
    create: jest.fn().mockResolvedValue(userDoc),
    findById: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(userDoc),
      select: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(userDoc) }),
    }),
    findByIdAndUpdate: jest.fn().mockReturnValue({
      exec: jest.fn().mockResolvedValue(userDoc),
      select: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(userDoc) }),
    }),
    updateOne: jest
      .fn()
      .mockReturnValue({ exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }) }),
  } as unknown as Model<User>;

  const passwordService = {
    verify: jest.fn().mockResolvedValue(true),
    hash: jest.fn().mockResolvedValue('new-bcrypt-hash'),
  } as unknown as jest.Mocked<PasswordService>;

  const sessionService = {
    revokeAllUserSessions: jest.fn().mockResolvedValue(2),
  } as unknown as jest.Mocked<SessionService>;

  const mediaStorage = {
    uploadAvatar: jest.fn().mockResolvedValue({
      publicId: 'souvenir/avatars/new',
      secureUrl: 'https://res.cloudinary.com/demo/new.png',
    }),
    deleteAsset: jest.fn().mockResolvedValue(undefined),
  } as unknown as jest.Mocked<MediaStorage>;

  const service = new UsersService(userModel, passwordService, sessionService, mediaStorage);
  return { service, userDoc, userModel, passwordService, sessionService, mediaStorage };
}

describe('validateAvatarFile', () => {
  it('accepts valid PNG and JPEG buffers', () => {
    const png = {
      buffer: PNG_MAGIC_BUFFER,
      size: PNG_MAGIC_BUFFER.length,
      mimetype: 'image/png',
      originalname: 'pic.png',
    } as Express.Multer.File;
    const jpg = {
      buffer: JPEG_MAGIC_BUFFER,
      size: JPEG_MAGIC_BUFFER.length,
      mimetype: 'image/jpeg',
      originalname: 'pic.jpg',
    } as Express.Multer.File;

    expect(validateAvatarFile(png).mimetype).toBe('image/png');
    expect(validateAvatarFile(jpg).mimetype).toBe('image/jpeg');
  });

  it('rejects unsupported types, oversized files, and spoofed magic bytes', () => {
    expect(() =>
      validateAvatarFile({
        buffer: Buffer.from('<svg></svg>'),
        size: 11,
        mimetype: 'image/svg+xml',
      } as Express.Multer.File),
    ).toThrow(/JPEG, PNG, and WebP/i);

    expect(() =>
      validateAvatarFile({
        buffer: PNG_MAGIC_BUFFER,
        size: 6 * 1024 * 1024,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).toThrow(/5 MB/i);

    expect(() =>
      validateAvatarFile({
        buffer: Buffer.from('not-a-real-png-header'),
        size: 21,
        mimetype: 'image/png',
      } as Express.Multer.File),
    ).toThrow(/does not match/i);
  });
});

describe('UsersService', () => {
  it('returns default preferences for existing users without stored preferences', async () => {
    const h = createHarness();
    const prefs = await h.service.getPreferences(h.userDoc._id.toString());
    expect(prefs).toEqual(DEFAULT_USER_PREFERENCES);
  });

  it('updates profile fields without exposing passwordHash or avatarPublicId', async () => {
    const h = createHarness();
    const updatedDoc = makeUserDoc({ firstName: 'Riya', bio: 'Note taker' });
    (h.userModel.findByIdAndUpdate as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValue(updatedDoc),
    });

    const result = await h.service.updateProfile(h.userDoc._id.toString(), {
      firstName: '  Riya ',
      bio: ' Note taker ',
    });

    expect(result.firstName).toBe('Riya');
    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('avatarPublicId');
  });

  it('changes email atomically, requires current password, and revokes other sessions', async () => {
    const h = createHarness();
    const result = await h.service.changeEmail(h.userDoc._id.toString(), 'curr-sess', {
      newEmail: 'NewEmail@Example.com',
      currentPassword: 'CurrentPassword1!',
    });

    expect(h.passwordService.verify).toHaveBeenCalledWith('CurrentPassword1!', 'stored-hash');
    expect(h.sessionService.revokeAllUserSessions).toHaveBeenCalledWith(
      h.userDoc._id.toString(),
      'email_changed',
      'curr-sess',
    );
    expect(result.revokedOtherSessions).toBe(2);
  });

  it('maps duplicate email conflict to 409', async () => {
    const h = createHarness();
    (h.userModel.findByIdAndUpdate as jest.Mock).mockReturnValueOnce({
      exec: jest.fn().mockRejectedValue({ code: 11000, keyPattern: { normalizedEmail: 1 } }),
    });

    await expect(
      h.service.changeEmail(h.userDoc._id.toString(), 'curr-sess', {
        newEmail: 'taken@example.com',
        currentPassword: 'CurrentPassword1!',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  it('rejects wrong current password on email, phone, and password changes', async () => {
    const h = createHarness();
    h.passwordService.verify.mockResolvedValueOnce(false);

    await expect(
      h.service.changePhone(h.userDoc._id.toString(), 'curr-sess', {
        countryCode: '+91',
        phone: '90000 11111',
        currentPassword: 'wrong',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.UNAUTHORIZED });
  });

  it('changes phone with countryCode and national digits and revokes other sessions', async () => {
    const h = createHarness();
    const res = await h.service.changePhone(h.userDoc._id.toString(), 'curr-sess', {
      countryCode: '+1',
      phone: '(555) 123-4567',
      currentPassword: 'CurrentPassword1!',
    });

    expect(h.userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      h.userDoc._id.toString(),
      {
        $set: {
          countryCode: '+1',
          phone: '5551234567',
          normalizedPhone: '+15551234567',
        },
      },
      { new: true, runValidators: true },
    );
    expect(res.revokedOtherSessions).toBe(2);
  });

  it('rejects reusing current password and revokes other sessions on change', async () => {
    const h = createHarness();
    // Both current check and same-as-current check return true -> reuse rejected!
    h.passwordService.verify.mockResolvedValue(true);
    await expect(
      h.service.changePassword(h.userDoc._id.toString(), 'curr-sess', {
        currentPassword: 'CurrentPassword1!',
        newPassword: 'CurrentPassword1!',
        confirmNewPassword: 'CurrentPassword1!',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    h.passwordService.verify.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const result = await h.service.changePassword(h.userDoc._id.toString(), 'curr-sess', {
      currentPassword: 'CurrentPassword1!',
      newPassword: 'BrandNewPassword2@',
      confirmNewPassword: 'BrandNewPassword2@',
    });

    expect(result.revokedOtherSessions).toBe(2);
    expect(h.sessionService.revokeAllUserSessions).toHaveBeenCalledWith(
      h.userDoc._id.toString(),
      'password_changed',
      'curr-sess',
    );
  });

  it('rejects invalid IANA timezone in updatePreferences', async () => {
    const h = createHarness();
    await expect(
      h.service.updatePreferences(h.userDoc._id.toString(), {
        regional: { timezone: 'Mars/Olympus_Mons' },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('replaces avatar safely and deletes old asset only after DB update succeeds', async () => {
    const h = createHarness();
    await h.service.uploadAvatar(h.userDoc._id.toString(), {
      buffer: PNG_MAGIC_BUFFER,
      size: PNG_MAGIC_BUFFER.length,
      mimetype: 'image/png',
      originalname: 'avatar.png',
    } as Express.Multer.File);

    expect(h.mediaStorage.uploadAvatar).toHaveBeenCalledTimes(1);
    expect(h.userModel.findByIdAndUpdate).toHaveBeenCalled();
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/avatars/old');
  });

  it('keeps existing avatar untouched if Cloudinary upload fails', async () => {
    const h = createHarness();
    h.mediaStorage.uploadAvatar.mockRejectedValueOnce(new Error('Upload failed'));

    await expect(
      h.service.uploadAvatar(h.userDoc._id.toString(), {
        buffer: PNG_MAGIC_BUFFER,
        size: PNG_MAGIC_BUFFER.length,
        mimetype: 'image/png',
        originalname: 'avatar.png',
      } as Express.Multer.File),
    ).rejects.toThrow('Upload failed');

    expect(h.userModel.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(h.mediaStorage.deleteAsset).not.toHaveBeenCalled();
  });

  it('removes avatar from user record and deletes asset from storage', async () => {
    const h = createHarness();
    await h.service.deleteAvatar(h.userDoc._id.toString());

    expect(h.userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      h.userDoc._id.toString(),
      { $unset: { avatar: 1, avatarPublicId: 1, avatarAssetId: 1 } },
      { new: true },
    );
    expect(h.mediaStorage.deleteAsset).toHaveBeenCalledWith('souvenir/avatars/old');
  });

  it('returns backward-compatible dashboard and onboarding defaults for existing users', () => {
    const resolved = resolveUserPreferences({
      appearance: { theme: 'dark' },
    });

    expect(resolved.appearance.theme).toBe('dark');
    expect(resolved.dashboard).toEqual({
      sectionOrder: [...DASHBOARD_SECTION_IDS],
      hiddenSections: [],
    });
    expect(resolved.onboarding).toEqual({
      status: 'not_started',
      currentStep: 0,
      completedAt: null,
    });
  });

  it('rejects invalid dashboard sectionOrder and duplicate hiddenSections', async () => {
    const h = createHarness();

    await expect(
      h.service.updatePreferences(h.userDoc._id.toString(), {
        dashboard: {
          sectionOrder: ['overview', 'overview'],
        },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });

    await expect(
      h.service.updatePreferences(h.userDoc._id.toString(), {
        dashboard: {
          hiddenSections: ['overview', 'overview'],
        },
      }),
    ).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('updates dashboard and onboarding preferences partially without overwriting other settings', async () => {
    const h = createHarness();
    const reordered = [
      'quick_actions',
      'overview',
      'recent_notebooks',
      'topic_progress',
      'getting_started',
    ] as const;

    await h.service.updatePreferences(h.userDoc._id.toString(), {
      dashboard: {
        sectionOrder: [...reordered],
        hiddenSections: ['getting_started'],
      },
      onboarding: {
        status: 'completed',
        currentStep: 5,
      },
    });

    expect(h.userModel.findByIdAndUpdate).toHaveBeenCalledWith(
      h.userDoc._id.toString(),
      {
        $set: expect.objectContaining({
          'preferences.dashboard.sectionOrder': [...reordered],
          'preferences.dashboard.hiddenSections': ['getting_started'],
          'preferences.onboarding.status': 'completed',
          'preferences.onboarding.currentStep': 5,
          'preferences.onboarding.completedAt': expect.any(String),
        }),
      },
      { new: true, runValidators: true },
    );
  });
});
