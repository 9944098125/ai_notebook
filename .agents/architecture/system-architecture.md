# System Architecture

Souvenir is a `pnpm` workspace monorepo with strictly decoupled frontend and backend applications.

## 1. Monorepo Layout

- `apps/frontend`: Next.js 16 (App Router), React 19, TypeScript strict, Tailwind CSS v4, deployed to **Vercel**.
- `apps/backend`: NestJS 12, Express 5, TypeScript strict, MongoDB Atlas + Mongoose 9, deployed to **Railway**.
- `tools/`: Repository utility scripts (e.g., `tools/check-secrets.mjs`).
- `docs/`: Technical reference documentation (`architecture.md`, `auth.md`, `backend.md`, `pages.md`, `notebooks.md`, `topics.md`, `profile-settings.md`, `workspace-shell.md`).
- `.husky/`: Git pre-commit verification hook running format, typecheck, lint, test, build, and bundle secret scans.

Agents MUST NOT introduce shared `packages/*` unless justified by active multi-app code reuse, and MUST NOT introduce Docker/Docker Compose for local development.

## 2. Separation of Concerns

- **Frontend (`apps/frontend`)**:
  - Renders UI, manages client/editor state, and communicates with the backend exclusively over REST/SSE via `src/lib/api-client.ts` and feature `api.ts` modules.
  - MUST NOT access MongoDB directly, import backend modules, or embed backend secrets.
- **Backend (`apps/backend`)**:
  - Owns authentication (`AuthGuard`), CSRF protection (`CsrfGuard`), rate limiting, input validation, business rules, authorization, database persistence, and external provider calls.
  - Controllers MUST remain thin HTTP adapters; services MUST own business logic and ownership enforcement.
  - Database schemas MUST NOT be treated as a substitute for domain-level authorization.

## 3. Core Data & Request Flow

1. Browser requests target the NestJS `/api` prefix (`NEXT_PUBLIC_API_URL`) with `credentials: 'include'` and `X-CSRF-Token` on state-changing requests.
2. Backend middleware/filters apply `requestIdMiddleware`, `helmet`, `cookieParser`, `RateLimitMiddleware`, `ValidationPipe` (`whitelist: true`, `forbidNonWhitelisted: true`), and `AllExceptionsFilter`.
3. Authenticated routes resolve `@CurrentUser()` from HTTP-only JWT cookies via `AuthGuard`.
4. Services enforce `ownerId` scoping on every MongoDB query/mutation and delegate external APIs to `src/integrations/`.
