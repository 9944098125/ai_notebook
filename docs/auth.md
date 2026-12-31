# Souvenir Authentication System

This document describes the cookie-based authentication, session management, CSRF protection, and password recovery system added in **Prompt 3**.

## 1. Endpoints

| Method   | Path                                         | Protection                                  | Purpose                                                              |
| -------- | -------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------- |
| `POST`   | `/api/auth/register`                         | Rate limit (`5 / 15m`)                      | Create account, normalize email/phone, start session                 |
| `POST`   | `/api/auth/login`                            | Rate limit (`10 / 15m`)                     | Sign in via email or phone identifier                                |
| `POST`   | `/api/auth/refresh`                          | Rate limit (`30 / 15m`), Origin + CSRF      | Atomically rotate refresh & CSRF tokens                              |
| `POST`   | `/api/auth/logout`                           | Origin + CSRF (when session cookie present) | Revoke active session, clear cookies (idempotent)                    |
| `GET`    | `/api/auth/me`                               | `AuthGuard`                                 | Return safe authenticated user profile                               |
| `GET`    | `/api/auth/sessions`                         | `AuthGuard`                                 | List active sessions for current user                                |
| `DELETE` | `/api/auth/sessions/:sessionId`              | `AuthGuard`, `CsrfGuard`                    | Revoke one session owned by current user                             |
| `DELETE` | `/api/auth/sessions?keepCurrent=true\|false` | `AuthGuard`, `CsrfGuard`                    | Revoke all sessions (or all others when `keepCurrent=true`)          |
| `POST`   | `/api/auth/forgot-password`                  | Rate limit (`5 / 15m`)                      | Always returns generic response; sends single-use link               |
| `POST`   | `/api/auth/reset-password`                   | Rate limit (`10 / 15m`)                     | Atomically consume reset token, update password, revoke all sessions |

All endpoints are documented in Swagger at `http://localhost:5050/api/docs`.

## 2. User & Session Schemas

- **`users` collection**: `firstName`, `lastName`, `email`, `normalizedEmail` (unique index), `countryCode` (e.g., `+91`), `phone` (national digits), `normalizedPhone` (unique E.164 index), `passwordHash` (`select: false`), optional `bio`, `profession`, `avatar`, `status` (`active`/`disabled`), `lastLoginAt`, timestamps. JSON/object transforms strip `passwordHash` and `__v`.
- **Phone input standard**: All frontend phone fields use the shared `PhoneField` wrapper over `react-phone-input-2` (`apps/frontend/src/components/ui/phone-field.tsx`), submitting separate `countryCode` and `phone` values. `POST /api/auth/register` requires both `countryCode` and `phone`. `POST /api/auth/login` supports either email `identifier` (or legacy phone string) or the `{ countryCode, phone }` pair.
- **`sessions` collection**: `sessionId` (unique UUID), `userId` (`ObjectId` ref `User`), `refreshTokenHash` (`select: false`, SHA-256), `csrfTokenHash` (`select: false`, SHA-256), `expiresAt` (MongoDB TTL index), `lastUsedAt`, `revokedAt`, `revokedReason`, `userAgent` (truncated), `ipAddress`, `rememberMe`, timestamps.
- **`password_reset_tokens` collection**: `userId`, `tokenHash` (unique, `select: false`, SHA-256), `expiresAt` (30m TTL index), `usedAt`, timestamps.

## 3. Password & Token Security

- Passwords hashed with `bcryptjs` (cost factor `12`). Policy: 8–128 chars with uppercase, lowercase, number, and special character. Unknown-user logins run a dummy bcrypt check to equalize timing.
- Access & refresh tokens use separate secrets (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`), strict `HS256`, issuer `souvenir-api`, audience `souvenir-web`, unique `jti`, and explicit `type` claim (`access` vs `refresh`).
- Only SHA-256 digests of refresh tokens, CSRF tokens, and reset tokens are stored in MongoDB.

## 4. Cookies & CSRF Protection

| Cookie                   | HttpOnly | Path        | Lifetime                                                                    | Purpose                                               |
| ------------------------ | -------- | ----------- | --------------------------------------------------------------------------- | ----------------------------------------------------- |
| `souvenir_access_token`  | `true`   | `/`         | `JWT_ACCESS_EXPIRES_IN` (30m)                                               | Short-lived access JWT                                |
| `souvenir_refresh_token` | `true`   | `/api/auth` | Session cookie (default) or `JWT_REFRESH_EXPIRES_IN` (7d) with `rememberMe` | Narrowly scoped refresh JWT                           |
| `souvenir_csrf_token`    | `false`  | `/`         | Matches refresh cookie                                                      | Double-submit CSRF token bound server-side to session |

- State-changing authenticated routes (`DELETE /sessions*`, `POST /refresh`, `POST /logout`) validate:
  1. `Origin` header (when present) matches `CORS_ORIGINS`.
  2. `X-CSRF-Token` header equals `souvenir_csrf_token` cookie (constant-time).
  3. SHA-256 of the CSRF token matches the active session's `csrfTokenHash` (constant-time).
- No auth tokens are ever stored in `localStorage`, `sessionStorage`, `IndexedDB`, or Zustand.

## 5. Refresh Rotation & Reuse Detection

`SessionService.rotateRefreshToken()` performs an atomic `findOneAndUpdate` matching `sessionId`, current `refreshTokenHash`, `revokedAt: null`, and unexpired `expiresAt`. If the session is active but the presented token hash no longer matches, the session is immediately revoked with reason `refresh_token_reuse`. The frontend API client (`src/lib/api-client.ts`) deduplicates concurrent refresh requests via a shared in-flight promise.

## 6. Password Recovery

- Uses `MailService` (`src/integrations/mail/`) backed by `nodemailer` and the existing SMTP configuration.
- `forgot-password` invalidates prior unused reset tokens for the user, stores only a SHA-256 hash of a 32-byte random token (30m expiry), and returns an identical generic message whether the account exists or not.
- Raw reset tokens and reset URLs are never logged.
- `reset-password` claims the token atomically (`usedAt: null`), updates the password hash, revokes all active user sessions, and clears auth cookies.

## 7. Frontend Integration

- Pages: `/login`, `/register`, `/forgot-password`, `/reset-password`, and protected `/account` (profile + active session management).
- Server-side protection uses both `src/proxy.ts` (returns HTTP `307` before streaming any HTML or loading shell) and `src/app/(protected)/layout.tsx` (redirects visitors without `souvenir_access_token` or `souvenir_csrf_token` to `/login?next=/account`).
- `useAuthStore` holds only non-sensitive `user`, `sessionId`, and `status` in memory.

## 8. Local Verification Notes

- Never send real SMTP mail in automated tests — `AuthService` accepts the `MAIL_SENDER` DI token for mocked transport.
- Auth rate limits reuse the single-instance bounded `InMemoryRateLimiter`; multi-instance production deployments should move rate-limiting behind Redis.
