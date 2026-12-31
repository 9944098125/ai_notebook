# Backend Architecture (`apps/backend`)

Souvenir's backend follows a modular-monolith NestJS 12 architecture on Express 5.

## 1. Directory Responsibilities

- `src/main.ts`: Bootstrap, `trust proxy`, `helmet`, JSON/URL-encoded body limits, `cookieParser`, global `/api` prefix, explicit `CORS_ORIGINS`/`CORS_ORIGIN` validation, Swagger (`/api/docs`), and graceful shutdown.
- `src/config/`: `AppConfigModule`, Zod `env.schema.ts` validation, and typed `configuration.ts`.
- `src/common/`: `ErrorCodes` (`AppException`), `AllExceptionsFilter`, `mongoose-error.mapper.ts`, `RequestIdMiddleware`, `LoggingInterceptor`, `ValidationPipe`, `RateLimitService`/`RateLimitMiddleware`, and structured logger.
- `src/database/`: Mongoose connection (`DatabaseModule`) with MongoDB Atlas readiness checks.
- `src/health/`: `/api/health/live` and `/api/health`.
- `src/integrations/`: Isolated external provider adapters (`cloudinary/`, `mail/`, `openai/`, `openrouter/`).
- `src/jobs/`: Scheduled background tasks (`assets-cleanup.job.ts`).
- `src/modules/`: Domain modules (`auth`, `users`, `topics`, `notebooks`, `pages`, `page-objects`, `reusable-blocks`, `handwriting`, `assets`, `search`, `ai`).

## 2. Module Boundary Rules

- Domain modules MUST NOT call third-party SDKs or HTTP APIs directly; all external calls MUST go through `src/integrations/`.
- Avoid circular dependencies between modules; use `forwardRef()` only when strictly necessary for bidirectional domain cleanup or shared services.
- Never create empty placeholder modules.
