import { z } from 'zod';

export const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;
export const PASSWORD_POLICY_HINT =
  '8-128 characters with uppercase, lowercase, number, and special character.';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters.')
  .max(128, 'Password must be at most 128 characters.')
  .regex(PASSWORD_POLICY_REGEX, PASSWORD_POLICY_HINT);

export const countryCodeSchema = z
  .string()
  .trim()
  .regex(/^\+\d{1,4}$/, 'Select a valid country code.');

export const localPhoneSchema = z
  .string()
  .trim()
  .refine(
    (value) => /^\d{4,14}$/.test(value.replace(/[\s().-]/g, '')),
    'Enter a valid phone number.',
  );

function isValidCombinedPhone(countryCode: string, phone: string): boolean {
  const codeDigits = countryCode.trim().replace(/\D/g, '');
  const phoneDigits = phone.trim().replace(/\D/g, '');
  const total = codeDigits.length + phoneDigits.length;
  return (
    /^\d{1,4}$/.test(codeDigits) && /^\d{4,14}$/.test(phoneDigits) && total >= 7 && total <= 15
  );
}

export const loginSchema = z
  .object({
    loginMode: z.enum(['email', 'phone']),
    identifier: z.string().trim().max(254, 'Identifier is too long.').optional(),
    countryCode: z.string().trim().max(8).optional(),
    phone: z.string().trim().max(24).optional(),
    password: z.string().min(1, 'Enter your password.').max(128),
    rememberMe: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.loginMode === 'email') {
      const value = data.identifier?.trim() ?? '';
      if (!value || !z.string().email().safeParse(value).success) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['identifier'],
          message: 'Enter a valid email address.',
        });
      }
      return;
    }

    if (!isValidCombinedPhone(data.countryCode ?? '', data.phone ?? '')) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Enter a valid country code and phone number (7-15 digits total).',
      });
    }
  });

export const registerSchema = z
  .object({
    firstName: z.string().trim().min(1, 'First name is required.').max(80),
    lastName: z.string().trim().min(1, 'Last name is required.').max(80),
    email: z.string().trim().email('Enter a valid email address.').max(254),
    countryCode: countryCodeSchema,
    phone: localPhoneSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your password.'),
    bio: z.string().trim().max(300).optional(),
    profession: z.string().trim().max(100).optional(),
  })
  .superRefine((data, ctx) => {
    if (!isValidCombinedPhone(data.countryCode, data.phone)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['phone'],
        message: 'Enter a valid phone number (7-15 digits including country code).',
      });
    }
    if (data.password !== data.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }
  });

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Confirm your new password.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export type LoginFormValues = z.infer<typeof loginSchema>;
export type RegisterFormValues = z.infer<typeof registerSchema>;
export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;
