import { EnvConfig, parseCorsOrigins, validateEnv } from './env.schema';

export interface AppConfiguration {
  app: {
    nodeEnv: EnvConfig['NODE_ENV'];
    port: number;
    apiPrefix: string;
    frontendUrl: string;
  };
  database: {
    uri: string;
    serverSelectionTimeoutMs: number;
    connectTimeoutMs: number;
  };
  auth: {
    jwtAccessSecret: string;
    jwtRefreshSecret: string;
    jwtAccessExpiresIn: string;
    jwtRefreshExpiresIn: string;
    cookieSecret: string;
    cookieDomain: string;
    cookieSecure: boolean;
    cookieSameSite: EnvConfig['COOKIE_SAME_SITE'];
  };
  openRouter: {
    apiKey?: string;
    baseUrl?: string;
    model?: string;
  };
  openAi: {
    apiKey?: string;
    ttsModel?: string;
    ttsVoice?: string;
    sttModel?: string;
  };
  cloudinary: {
    cloudName?: string;
    uploadPreset?: string;
    apiKey?: string;
    secret?: string;
  };
  email: {
    enabled: boolean;
    provider?: string;
    smtpHost?: string;
    smtpPort?: number;
    smtpSecure: boolean;
    smtpUser?: string;
    smtpPass?: string;
    from?: string;
  };
  security: {
    corsOrigins: string[];
    rateLimitTtl: number;
    rateLimitMax: number;
    trustProxy: boolean;
  };
}

export const buildConfiguration = (env: EnvConfig): AppConfiguration => ({
  app: {
    nodeEnv: env.NODE_ENV,
    port: env.PORT,
    apiPrefix: env.API_PREFIX.replace(/^\/+|\/+$/g, ''),
    frontendUrl: env.FRONTEND_URL,
  },
  database: {
    uri: env.MONGODB_URI,
    serverSelectionTimeoutMs: 5000,
    connectTimeoutMs: 5000,
  },
  auth: {
    jwtAccessSecret: env.JWT_ACCESS_SECRET,
    jwtRefreshSecret: env.JWT_REFRESH_SECRET,
    jwtAccessExpiresIn: env.JWT_ACCESS_EXPIRES_IN,
    jwtRefreshExpiresIn: env.JWT_REFRESH_EXPIRES_IN,
    cookieSecret: env.COOKIE_SECRET,
    cookieDomain: env.COOKIE_DOMAIN,
    cookieSecure: env.COOKIE_SECURE,
    cookieSameSite: env.COOKIE_SAME_SITE,
  },
  openRouter: {
    apiKey: env.OPENROUTER_API_KEY,
    baseUrl: env.OPENROUTER_BASE_URL,
    model: env.OPENROUTER_MODEL,
  },
  openAi: {
    apiKey: env.OPENAI_API_KEY,
    ttsModel: env.OPENAI_TTS_MODEL,
    ttsVoice: env.OPENAI_TTS_VOICE,
    sttModel: env.OPENAI_STT_MODEL,
  },
  cloudinary: {
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    uploadPreset: env.CLOUDINARY_UPLOAD_PRESET,
    apiKey: env.CLOUDINARY_API_KEY,
    secret: env.CLOUDINARY_SECRET,
  },
  email: {
    enabled: env.EMAIL_PROVIDER_ENABLED,
    provider: env.EMAIL_PROVIDER,
    smtpHost: env.SMTP_HOST,
    smtpPort: env.SMTP_PORT,
    smtpSecure: env.SMTP_SECURE,
    smtpUser: env.SMTP_USER,
    smtpPass: env.SMTP_PASS,
    from: env.EMAIL_FROM,
  },
  security: {
    corsOrigins: parseCorsOrigins(env.CORS_ORIGINS || env.CORS_ORIGIN || 'http://localhost:3000'),
    rateLimitTtl: env.RATE_LIMIT_TTL,
    rateLimitMax: env.RATE_LIMIT_MAX,
    trustProxy: env.TRUST_PROXY,
  },
});

/**
 * Loads configuration through `validateEnv` so coerced types (numbers, booleans,
 * normalized URLs) are always stored in NestJS `ConfigService`.
 */
export function configuration(): AppConfiguration {
  return buildConfiguration(validateEnv(process.env));
}
