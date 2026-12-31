# REPO_RULES.md — Souvenir Repository Rules

These rules apply equally to human contributors and coding agents.

## 1. Monorepo & Tooling

- Use `pnpm` exclusively. Do not mix `npm` or `yarn` lockfiles.
- Keep `apps/frontend` and `apps/backend` strictly decoupled.
- Do not create shared `packages/*` unless real, active code reuse justifies them.
- Do not add Docker or Docker Compose for local development.

## 2. Environment & Secrets

- Never commit `.env`, `.env.*` (except `.env.example`), or `inputs.txt`.
- Never delete or modify root `inputs.txt`.
- Never expose server credentials via `NEXT_PUBLIC_*`, API responses, logs, documentation, or error messages.
- Validate all environment variables with Zod at startup/config boundaries.
- Replace placeholder secrets (such as `COOKIE_SECRET` in `apps/backend/.env`) before enabling production or authentication workflows.

## 3. Code Quality

- TypeScript strict mode (`strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`) is mandatory.
- `@typescript-eslint/no-explicit-any` is an error.
- Avoid dead code, unused imports, and unjustified abstractions.
- Run Prettier formatting before finishing changes (`pnpm format:check`).

## 4. Architecture Conventions

- **Frontend**: Keep `src/app/` focused on routing and boundaries. Put UI primitives in `components/ui/`, layout chrome in `components/layout/`, reusable cross-feature helpers in `components/shared/`, and domain code in `features/<name>/`. Access env vars solely through `src/config/env.ts`.
- **Backend**: Keep cross-cutting concerns in `common/`, config in `config/`, database setup in `database/`, health monitoring in `health/`, vendor adapters in `integrations/`, background jobs in `jobs/`, and domain features in `modules/<name>/`. Never return raw stack traces or database URIs to clients.

## 5. Testing & Verification

- Write unit tests for critical configuration, validation, and service logic.
- Every phase must execute and honestly report: `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`, `pnpm format:check`, and `pnpm security:check-frontend-bundle`.
- Never mark a check as passed without running it.
