# Souvenir Backend Foundation (`apps/backend`)

This guide documents the backend foundation established in Prompts 1 and 2.

## 1. Architecture & Module Organization

The backend is a strict-TypeScript **NestJS 12** modular monolith running on **Express 5** with **MongoDB Atlas / Mongoose 9**.

```text
apps/backend/src/
├── common/
│   ├── constants/        # Shared constants (x-request-id, service name, body limits)
│   ├── decorators/       # @RequestId() parameter decorator
│   ├── exceptions/       # ApiErrorCode, AppException, Mongoose error mapper
│   ├── filters/          # AllExceptionsFilter (safe standardized JSON errors)
│   ├── guards/           # Reserved for future auth/authorization guards
│   ├── interceptors/     # LoggingInterceptor (structured HTTP access logs)
│   ├── middleware/       # requestIdMiddleware (correlation ID validation/generation)
│   ├── pipes/            # Global ValidationPipe (strict whitelist, no implicit coercion)
│   ├── rate-limit/       # Bounded in-memory rate limiter + Express middleware
│   ├── types/            # Pagination & ApiErrorResponse types / Swagger DTOs
│   └── utils/            # Recursive log redaction, log levels, JSON formatter
├── config/
│   ├── config.module.ts  # Global @nestjs/config wrapper
│   ├── configuration.ts  # Typed ConfigService factory (runs Zod validation)
│   ├── env.schema.ts     # Strict Zod environment validator
│   └── swagger.ts        # Centralized Swagger/OpenAPI setup
├── database/
│   └── database.module.ts # Centralized Mongoose connection & lifecycle hooks
├── health/
│   ├── health.module.ts
│   ├── health.controller.ts
│   └── health.service.ts
├── integrations/         # Reserved for external vendor adapters
├── jobs/                 # Reserved for background workers
├── modules/              # Reserved for future business domain modules
├── app.module.ts
└── main.ts
```

## 2. Local Startup, Port & API Prefix

- **Port**: `5050` (configured via `PORT` in `apps/backend/.env`)
- **API Prefix**: `/api` (configured via `API_PREFIX`)
- **Startup commands** (from repository root):
  - `pnpm dev:backend` — watch mode
  - `pnpm build:backend` — compile to `apps/backend/dist`
  - `pnpm --filter @souvenir/backend start:prod` — run compiled server

## 3. Environment Configuration

All variables are loaded from `apps/backend/.env` (gitignored, mode `0600`; template in `apps/backend/.env.example`) and validated at boot by `validateEnv()` in `src/config/env.schema.ts`. Validation errors report variable names and reasons without printing secret values.

| Category               | Variables                                                                                                                                                           |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Application            | `NODE_ENV`, `PORT`, `API_PREFIX`, `FRONTEND_URL`                                                                                                                    |
| Database               | `MONGODB_URI`                                                                                                                                                       |
| Auth (future)          | `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `COOKIE_SECRET`, `COOKIE_DOMAIN`, `COOKIE_SECURE`, `COOKIE_SAME_SITE` |
| OpenRouter (future)    | `OPENROUTER_API_KEY`, `OPENROUTER_BASE_URL`, `OPENROUTER_MODEL`                                                                                                     |
| OpenAI Speech (future) | `OPENAI_API_KEY`, `OPENAI_TTS_MODEL`, `OPENAI_TTS_VOICE`, `OPENAI_STT_MODEL`                                                                                        |
| Cloudinary (future)    | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET`, `CLOUDINARY_API_KEY`, `CLOUDINARY_SECRET`                                                                      |
| Email (future)         | `EMAIL_PROVIDER_ENABLED`, `EMAIL_PROVIDER`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`                                         |
| Security               | `CORS_ORIGINS`, `RATE_LIMIT_TTL`, `RATE_LIMIT_MAX`, `TRUST_PROXY`                                                                                                   |

Production validation enforces strong non-placeholder `COOKIE_SECRET`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET`, forbids wildcard `CORS_ORIGINS`, and requires `COOKIE_SECURE=true` when `COOKIE_SAME_SITE=none`.

Services must read typed config through `ConfigService` (not `process.env`). `configuration()` runs through `validateEnv()` so coerced numbers, booleans, and normalized origin URLs are stored directly.

## 4. MongoDB Connection & Conventions

- Single centralized Mongoose connection managed by `DatabaseModule`.
- Non-blocking initial connection attempt on startup (skipped when `NODE_ENV=test`) so the process still starts and reports degraded readiness if Atlas is temporarily unreachable.
- Lifecycle events (`connected`, `reconnected`, `disconnected`, `error`) are logged without credentials or URIs.
- **Model conventions for future phases**: explicit schemas, strict TypeScript types, schema-level validation, deliberate indexes, timestamps where relevant, consistent `ObjectId` references, `.lean()` for read paths, bounded pagination, and never leaking internal fields in API responses.

## 5. Health & Swagger Endpoints

- **`GET /api/health/live`** — Process liveness probe (`200 OK`). Independent of MongoDB state.
- **`GET /api/health`** — Readiness probe (`200 OK` when MongoDB `connected`, `503 Service Unavailable` when degraded). Never exposes URIs, hostnames, or credentials.
- **`GET /api/docs`** — Swagger UI (`persistAuthorization: false`).
- **`GET /api/docs-json`** — OpenAPI 3 JSON specification.

## 6. Error Response Conventions

`AllExceptionsFilter` formats all errors consistently:

```json
{
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Validation failed",
  "error": "Bad Request",
  "requestId": "d9b90a44-d219-4a44-ab44-62fb0b245900",
  "timestamp": "2026-12-29T16:33:27.563Z",
  "path": "/api/example"
}
```

Supported `ApiErrorCode` classifications: `VALIDATION_ERROR`, `UNAUTHENTICATED`, `FORBIDDEN`, `NOT_FOUND`, `DUPLICATE_RESOURCE`, `CONFLICT`, `RATE_LIMIT_EXCEEDED`, `DATABASE_UNAVAILABLE`, and `INTERNAL_ERROR`.

Known Mongoose errors (`11000` duplicate key, `ValidationError`, `CastError`, network/selection errors) are mapped safely without exposing raw database messages, values, or stack traces.

## 7. Logging & Redaction Rules

- Structured JSON logs include `timestamp`, `level`, `requestId`, `method`, `path`, `statusCode`, `durationMs`, and (on errors) `errorCode`/`errorName`.
- Verbosity adapts to `NODE_ENV`: `development` (`log`..`verbose`), `production` (`log`, `warn`, `error`), `test` (`error`).
- `redactSensitiveFields()` recursively redacts keys matching secrets, passwords, tokens, API keys, authorization, cookies, credentials, and URIs, handles arrays and circular references, and sanitizes `mongodb(+srv)://` and `Bearer` strings.

## 8. Security Middleware & Request Validation

- **Correlation IDs**: `requestIdMiddleware` validates incoming `x-request-id` headers against `^[a-zA-Z0-9._-]{1,128}$` or generates a UUID, echoing it in response headers.
- **Helmet**: Security headers enabled (CSP enabled in production, relaxed in dev so Swagger UI loads cleanly).
- **CORS**: Explicit allowlist callback from normalized `CORS_ORIGINS` with `credentials: true`; unapproved origins receive no CORS grant headers.
- **Body Limits**: `1mb` max for JSON and URL-encoded bodies.
- **ValidationPipe**: `whitelist: true`, `forbidNonWhitelisted: true`, `transform: true`, `enableImplicitConversion: false`.

## 9. Rate-Limiting Foundation & Limitations

- Bounded in-memory fixed-window limiter (`InMemoryRateLimiter`) wired through Express middleware using `RATE_LIMIT_TTL` and `RATE_LIMIT_MAX`.
- Health probes and Swagger routes are excluded.
- Sets `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, and `Retry-After` on HTTP `429`.
- Ignores `X-Forwarded-For` unless `TRUST_PROXY=true`.
- Caps tracked entries at `10,000` (sweeps expired entries first; fails safe by rejecting untracked new keys when saturated).
- **Limitation**: In-memory state is local to a single Node.js process and resets on restart. Multi-instance production deployments must replace or back this limiter with Redis.

## 10. Testing & Graceful Shutdown

- Unit tests: `pnpm --filter @souvenir/backend test` (runs Jest 30 with `--experimental-vm-modules` for NestJS 12 ESM compatibility; no live MongoDB Atlas required).
- `app.enableShutdownHooks()` plus `DatabaseModule.onApplicationShutdown()` ensure `SIGINT`/`SIGTERM` close the active MongoDB connection gracefully. Periodic rate-limit cleanup timers use `.unref()` so shutdown never hangs.
