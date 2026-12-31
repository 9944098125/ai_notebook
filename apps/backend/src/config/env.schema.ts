import { z } from 'zod';

const booleanString = z
  .enum(['true', 'false'])
  .transform((value) => value === 'true')
  .or(z.boolean());

const optionalUrl = z
  .string()
  .trim()
  .url()
  .optional()
  .or(z.literal('').transform(() => undefined));

const httpUrlSchema = z
  .string()
  .trim()
  .url()
  .refine((value) => value.startsWith('http://') || value.startsWith('https://'), {
    message: 'Must use http:// or https:// protocol',
  });

const mongoUriSchema = z
  .string()
  .trim()
  .min(1, 'MONGODB_URI is required')
  .refine(
    (uri) => uri.startsWith('mongodb://') || uri.startsWith('mongodb+srv://'),
    'MONGODB_URI must start with mongodb:// or mongodb+srv://',
  );

const PLACEHOLDER_COOKIE_SECRET = 'REPLACE_WITH_STRONG_RANDOM_SECRET';

export function isPlaceholderSecret(secret: string): boolean {
  const normalized = secret.trim().toLowerCase();
  return (
    secret === PLACEHOLDER_COOKIE_SECRET ||
    normalized.startsWith('replace-with-') ||
    normalized.startsWith('replace_with_') ||
    normalized.startsWith('changeme')
  );
}

export function isCookieSecretPlaceholder(secret: string): boolean {
  return isPlaceholderSecret(secret);
}

export function parseCorsOrigins(raw: string): string[] {
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      if (origin === '*') {
        return origin;
      }
      return new URL(origin).origin;
    });
}

export const envSchema = z
  .object({
    // Application
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5050),
    API_PREFIX: z
      .string()
      .trim()
      .min(1)
      .regex(/^[a-zA-Z0-9/_-]+$/, 'API_PREFIX contains invalid characters')
      .default('api'),
    FRONTEND_URL: httpUrlSchema.default('http://localhost:3000'),

    // Database
    MONGODB_URI: mongoUriSchema,

    // Authentication (configured now; auth workflows arrive in a later phase)
    JWT_ACCESS_SECRET: z.string().trim().min(16, 'JWT_ACCESS_SECRET must be at least 16 chars'),
    JWT_REFRESH_SECRET: z.string().trim().min(16, 'JWT_REFRESH_SECRET must be at least 16 chars'),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('30m'),
    JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default('7d'),
    COOKIE_SECRET: z.string().trim().min(1).default(PLACEHOLDER_COOKIE_SECRET),
    COOKIE_DOMAIN: z.string().trim().min(1).default('localhost'),
    COOKIE_SECURE: booleanString.default(false),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),

    // AI - OpenRouter
    OPENROUTER_API_KEY: z.string().trim().optional(),
    OPENROUTER_BASE_URL: optionalUrl.default('https://openrouter.ai/api/v1'),
    OPENROUTER_MODEL: z.string().trim().optional(),

    // AI - Direct OpenAI (speech)
    OPENAI_API_KEY: z.string().trim().optional(),
    OPENAI_TTS_MODEL: z.string().trim().optional(),
    OPENAI_TTS_VOICE: z.string().trim().optional(),
    OPENAI_STT_MODEL: z.string().trim().optional(),

    // Cloudinary
    CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
    CLOUDINARY_UPLOAD_PRESET: z.string().trim().optional(),
    CLOUDINARY_API_KEY: z.string().trim().optional(),
    CLOUDINARY_SECRET: z.string().trim().optional(),

    // Email (optional initially)
    EMAIL_PROVIDER_ENABLED: booleanString.default(false),
    EMAIL_PROVIDER: z.string().trim().optional(),
    SMTP_HOST: z.string().trim().optional(),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).optional(),
    SMTP_SECURE: booleanString.default(false),
    SMTP_USER: z.string().trim().optional(),
    SMTP_PASS: z.string().trim().optional(),
    EMAIL_FROM: z.string().trim().optional(),

    // Security
    CORS_ORIGINS: z.string().trim().optional(),
    CORS_ORIGIN: z.string().trim().optional(),
    RATE_LIMIT_TTL: z.coerce.number().int().positive().default(60000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(100),
    TRUST_PROXY: booleanString.default(false),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production') {
      if (isPlaceholderSecret(data.COOKIE_SECRET) || data.COOKIE_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['COOKIE_SECRET'],
          message:
            'COOKIE_SECRET must be replaced with a strong secret (min 32 chars) in production',
        });
      }

      if (isPlaceholderSecret(data.JWT_ACCESS_SECRET) || data.JWT_ACCESS_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_ACCESS_SECRET'],
          message:
            'JWT_ACCESS_SECRET must be a non-placeholder secret (min 32 chars) in production',
        });
      }

      if (isPlaceholderSecret(data.JWT_REFRESH_SECRET) || data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_REFRESH_SECRET'],
          message:
            'JWT_REFRESH_SECRET must be a non-placeholder secret (min 32 chars) in production',
        });
      }

      if (data.COOKIE_SAME_SITE === 'none' && !data.COOKIE_SECURE) {
        ctx.addIssue({
          code: 'custom',
          path: ['COOKIE_SECURE'],
          message: 'COOKIE_SECURE must be true when COOKIE_SAME_SITE is "none" in production',
        });
      }
    }

    const rawCorsOrigins = data.CORS_ORIGINS || data.CORS_ORIGIN || 'http://localhost:3000';
    const origins = rawCorsOrigins
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);

    if (origins.length === 0) {
      ctx.addIssue({
        code: 'custom',
        path: ['CORS_ORIGINS'],
        message: 'CORS_ORIGINS must specify at least one origin',
      });
      return;
    }

    for (const origin of origins) {
      if (origin === '*') {
        if (data.NODE_ENV === 'production') {
          ctx.addIssue({
            code: 'custom',
            path: ['CORS_ORIGINS'],
            message: 'Wildcard CORS origin is not permitted in production',
          });
        }
        continue;
      }

      const parsed = httpUrlSchema.safeParse(origin);
      if (!parsed.success) {
        ctx.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS'],
          message: 'CORS_ORIGINS must contain valid comma-separated http(s) URLs',
        });
        break;
      }
    }
  });

export type EnvConfig = z.infer<typeof envSchema>;

/**
 * Validates raw environment variables without ever printing secret values.
 */
export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid backend environment configuration:\n${details}`);
  }

  return result.data;
}
