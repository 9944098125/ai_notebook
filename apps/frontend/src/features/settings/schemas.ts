import { z } from 'zod';

const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;
const PASSWORD_POLICY_HINT =
  '8-128 characters with uppercase, lowercase, number, and special character.';

export const profileSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required.').max(80),
  lastName: z.string().trim().min(1, 'Last name is required.').max(80),
  profession: z.string().trim().max(100, 'Profession must be 100 characters or fewer.').optional(),
  bio: z.string().trim().max(300, 'Bio must be 300 characters or fewer.').optional(),
});

export const changeEmailSchema = z.object({
  newEmail: z.string().trim().email('Enter a valid email address.').max(254),
  currentPassword: z.string().min(1, 'Enter your current password to confirm.'),
});

export const changePhoneSchema = z
  .object({
    countryCode: z
      .string()
      .trim()
      .regex(/^\+\d{1,4}$/, 'Select a valid country code.'),
    phone: z
      .string()
      .trim()
      .refine(
        (value) => /^\d{4,14}$/.test(value.replace(/[\s().-]/g, '')),
        'Enter a valid phone number.',
      ),
    currentPassword: z.string().min(1, 'Enter your current password to confirm.'),
  })
  .superRefine((data, ctx) => {
    const total = data.countryCode.replace(/\D/g, '').length + data.phone.replace(/\D/g, '').length;
    if (total < 7 || total > 15) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Enter a valid phone number (7-15 digits including country code).',
      });
    }
  });

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters.')
      .max(128)
      .regex(PASSWORD_POLICY_REGEX, PASSWORD_POLICY_HINT),
    confirmNewPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmNewPassword, {
    path: ['confirmNewPassword'],
    message: 'New passwords do not match.',
  });

export const regionalSchema = z.object({
  timezone: z
    .string()
    .trim()
    .min(1, 'Select or enter a timezone.')
    .max(64)
    .refine((value) => {
      try {
        Intl.DateTimeFormat(undefined, { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }, 'Enter a valid IANA timezone identifier (e.g., Asia/Kolkata).'),
  language: z.enum(['en']),
  dateFormat: z.enum(['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'DD MMM YYYY']),
  timeFormat: z.enum(['12h', '24h']),
});

export function validateAvatarSelection(file: { type: string; size: number }): string | null {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    return 'Only JPEG, PNG, and WebP images are supported.';
  }
  if (file.size <= 0) {
    return 'Selected file is empty.';
  }
  if (file.size > 5 * 1024 * 1024) {
    return 'Avatar image must be 5 MB or smaller.';
  }
  return null;
}

export type ProfileFormValues = z.infer<typeof profileSchema>;
export type ChangeEmailFormValues = z.infer<typeof changeEmailSchema>;
export type ChangePhoneFormValues = z.infer<typeof changePhoneSchema>;
export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
export type RegionalFormValues = z.infer<typeof regionalSchema>;
