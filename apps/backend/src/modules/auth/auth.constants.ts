export const ACCESS_TOKEN_COOKIE = 'souvenir_access_token';
export const REFRESH_TOKEN_COOKIE = 'souvenir_refresh_token';
export const CSRF_TOKEN_COOKIE = 'souvenir_csrf_token';
export const CSRF_HEADER_NAME = 'x-csrf-token';

export const JWT_ISSUER = 'souvenir-api';
export const JWT_AUDIENCE = 'souvenir-web';
export const JWT_ALGORITHM = 'HS256' as const;

export const BCRYPT_SALT_ROUNDS = 12;

export const PASSWORD_MIN_LENGTH = 8;
export const PASSWORD_MAX_LENGTH = 128;
export const PASSWORD_POLICY_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).+$/;
export const PASSWORD_POLICY_MESSAGE =
  'Password must be 8-128 characters and include uppercase, lowercase, number, and special character.';

export const RESET_TOKEN_TTL_MINUTES = 30;
export const RESET_TOKEN_TTL_MS = RESET_TOKEN_TTL_MINUTES * 60 * 1000;
export const NON_REMEMBER_SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export const AUTH_RATE_LIMITS = {
  register: { ttlMs: 15 * 60 * 1000, maxRequests: 5 },
  login: { ttlMs: 15 * 60 * 1000, maxRequests: 10 },
  refresh: { ttlMs: 15 * 60 * 1000, maxRequests: 30 },
  forgotPassword: { ttlMs: 15 * 60 * 1000, maxRequests: 5 },
  resetPassword: { ttlMs: 15 * 60 * 1000, maxRequests: 10 },
} as const;

export const GENERIC_INVALID_CREDENTIALS_MESSAGE = 'Invalid credentials.';
export const GENERIC_FORGOT_PASSWORD_MESSAGE =
  'If an account exists for that email address, a password reset link has been sent.';
